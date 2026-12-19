// POST /api/decrypt  { action: "seal" | "inspect" | "unlock" | "verify" | "download", ... }
// Tutta la cifratura avviene qui, lato server. Il client non vede mai l'URL del file originale
// finché il rilascio non è confermato on-chain.
import crypto from 'node:crypto';
import { httpError, issueToken, openToken } from './_lib/token.js';
import {
  fetchEscrowData, assertEscrowMatchesDeal, assertEscrowBoundToDeal, assertReleaseTx, findRelease,
  escrowCreatedAt, dealSeed, dealStateAddress, b58decode32, payTerms, ESCROW_DURATION, PREVIEW_MAX_AGE
} from './_lib/escrow.js';
import { fingerprint, sanitizeName, stripBidi } from './_lib/drive.js';
import { vaultKeys } from './_lib/keys.js';
import { isKnownMalware } from './_lib/virus.js';
import { scanFile, isBlocked } from './_lib/scan.js';
import { verifyAcceptance, recordAcceptance } from './_lib/terms.js';
import { copiesEnabled, hasCopy, saveCopy } from './_lib/copies.js';

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Scadenza dei link, scelta dal venditore alla creazione (in secondi; 0 = nessuna scadenza).
// Il valore è dentro il pacchetto cifrato: nessuno può allungarlo.
const TTL_CHOICES = new Set([3600, 86400, 604800, 2592000, 0]);
const DEFAULT_TTL = 604800; // 7 giorni
// v27: link senza anteprima pubblica (facoltativa). Nel pacchetto resta questo segno; al compratore arriva "".
const NO_PREVIEW = '-';

// Tetto al prezzo di un singolo link (nella valuta del token: EURC ≈ euro, USDC ≈ dollari). Limita il danno
// massimo se un giorno si scoprisse un difetto. Vale per i link NUOVI: quelli già creati non cambiano.
//  - su Vercel: MAX_PRICE (numero da 0.1 a 100000) lo decide; un valore non valido ferma la creazione dei link;
//  - se manca: su mainnet 25, su devnet 100000 (cioè nessun limite pratico per le prove).
const HARD_MAX_PRICE = 100000;
const MAINNET_DEFAULT_MAX_PRICE = 25;
function maxPrice() {
  const raw = process.env.MAX_PRICE;
  if (raw !== undefined && String(raw).trim() !== '') {
    const n = Number(String(raw).trim().replace(',', '.'));
    if (!Number.isFinite(n) || n < 0.1 || n > HARD_MAX_PRICE) throw httpError(500, 'server misconfigured');
    return n;
  }
  return process.env.NETWORK === 'mainnet' ? MAINNET_DEFAULT_MAX_PRICE : HARD_MAX_PRICE;
}
// Errore 400 che porta con sé il tetto, così il sito può scrivere "il massimo è 25".
const priceTooHigh = (max) => Object.assign(httpError(400, 'price too high'), { extra: { max } });

// Chi ha già avviato il pagamento poco prima della scadenza non viene penalizzato.
const EXPIRY_GRACE = 300;
// Chi ha pagato può recuperare il download (anche dopo aver ricaricato la pagina) per 7 giorni dal rilascio.
const RECOVERY_WINDOW = 7 * 86400;
const nowSec = () => Math.floor(Date.now() / 1000);

// La modalità "sandbox" (prove senza wallet) esiste solo per i test e MAI sulla mainnet,
// anche se per errore la variabile ALLOW_SANDBOX fosse attiva su Vercel.
const sandboxAllowed = () => process.env.ALLOW_SANDBOX === '1' && process.env.NETWORK !== 'mainnet';

// Il pacchetto bx3 è l'intero deal cifrato con AES-256-GCM (esadecimale): iv|tag|ciphertext.
// Le chiavi (e la rotazione con VAULT_SECRET_PREV) sono in _lib/keys.js: senza segreto il server non lavora.
function sealDeal(deal) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', vaultKeys()[0], iv); // si cifra sempre con la chiave attuale
  const ct = Buffer.concat([c.update(JSON.stringify(deal), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('hex');
}

function openDeal(bx3, { allowExpired = false } = {}) {
  if (typeof bx3 !== 'string' || bx3.length < 80 || bx3.length > 6000 || !/^[0-9a-f]+$/i.test(bx3)) {
    throw httpError(400, 'tampered');
  }
  try {
    const raw = Buffer.from(bx3, 'hex');
    let plain = null;
    for (const key of vaultKeys()) { // chiave attuale, poi (se esiste) quella precedente
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
        d.setAuthTag(raw.subarray(12, 28));
        plain = Buffer.concat([d.update(raw.subarray(28)), d.final()]);
        break;
      } catch {
        // chiave diversa o pacchetto alterato: si prova la successiva
      }
    }
    if (!plain) throw httpError(400, 'tampered');
    const deal = JSON.parse(plain.toString('utf8'));
    if (!deal || !deal.id || !deal.w || !deal.amt || !deal.tok || !deal.prev || !deal.u) throw new Error('shape');
    // Blocklist manuale: vale anche per i link già creati (BLOCKED_SHA256 / BLOCKED_WALLETS su Vercel).
    if (isBlocked({ sha256: deal.h, wallet: deal.w })) throw httpError(403, 'blocked');
    // Link scaduto: nessun nuovo pagamento. (unlock controlla la scadenza in base a QUANDO è stato pagato.)
    if (!allowExpired && deal.exp && nowSec() > deal.exp) throw httpError(410, 'expired');
    return deal;
  } catch (e) {
    if (e.status) throw e;
    throw httpError(400, 'tampered'); // GCM: qualsiasi carattere cambiato fa fallire l'autenticazione
  }
}

// Verifica che `message` sia stato firmato col wallet `pubBytes` (ed25519, senza costi né transazioni).
function assertWalletSignature(pubBytes, message, ts, sigHex) {
  if (!Number.isInteger(ts) || Math.abs(nowSec() - ts) > 300) throw httpError(401, 'signature expired');
  if (typeof sigHex !== 'string' || !/^[0-9a-f]{128}$/i.test(sigHex)) throw httpError(401, 'signature required');
  const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(pubBytes)]);
  const key = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
  if (!crypto.verify(null, Buffer.from(message, 'utf8'), key, Buffer.from(sigHex, 'hex'))) {
    throw httpError(401, 'wrong buyer');
  }
}

// Sblocco: chi chiede deve essere l'acquirente salvato nello stato on-chain dell'escrow.
function assertBuyerSignature(escrowData, escrowState, ts, sigHex) {
  assertWalletSignature(Buffer.from(escrowData).subarray(1, 33), `BX3-unlock:${escrowState}:${ts}`, ts, sigHex);
}

// Il link di anteprima pubblica è cliccabile dall'acquirente PRIMA di pagare: lo limitiamo a siti noti
// (altrimenti un venditore potrebbe mettere un sito di phishing). Modificabile con PREVIEW_HOSTS su Vercel.
const PREVIEW_HOSTS = (process.env.PREVIEW_HOSTS ||
  'drive.google.com,docs.google.com,youtube.com,youtu.be,soundcloud.com,vimeo.com,dropbox.com,imgur.com')
  .split(/[\s,;]+/).map((h) => h.trim().toLowerCase()).filter(Boolean);

// v55: pagine di "reindirizzamento" degli host ammessi, che portano a un sito QUALSIASI
// (es. docs.google.com/url?q=https://sito-falso, youtube.com/redirect?q=...): mai ammesse.
function redirectPage(h, pathname) {
  const first = String(pathname || '').split('/')[1] || '';
  const f = first.toLowerCase();
  if ((h === 'google.com' || h.endsWith('.google.com')) && f === 'url') return true;
  if ((h === 'youtube.com' || h.endsWith('.youtube.com')) && (f === 'redirect' || f === 'attribution_link')) return true;
  return false;
}

export function previewAllowed(href) {
  try {
    const u = new URL(href);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    // Google Forms: moduli interattivi (il modo più comune per fare phishing con un link "di Google"): mai ammessi.
    if (h === 'docs.google.com' && /^\/(a\/[^/]+\/)?forms(\/|$)/i.test(u.pathname)) return false;
    if (redirectPage(h, u.pathname)) return false;
    return PREVIEW_HOSTS.some((a) => h === a || h.endsWith('.' + a));
  } catch {
    return false;
  }
}

function httpsUrl(s, max = 2000) {
  try {
    const u = new URL(String(s).trim());
    if (u.protocol !== 'https:' || String(s).length > max) return null;
    return u.href;
  } catch {
    return null;
  }
}

// v29: codice del file su Google Drive/Docs (…/d/CODICE/… oppure ?id=CODICE), "" se non è un link di Google.
// Serve a impedire che l'anteprima pubblica sia lo stesso file venduto: chiunque potrebbe scaricarlo gratis.
function driveFileId(href) {
  try {
    const u = new URL(href);
    if (!/(^|\.)google\.com$/i.test(u.hostname)) return '';
    const m = /\/d\/([A-Za-z0-9_-]{10,})/.exec(u.pathname);
    const id = (m && m[1]) || u.searchParams.get('id') || '';
    return /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

// `seed`: il client lo usa per creare l'account dell'escrow a un indirizzo legato a questo file.
// v55: la descrizione arriva senza i caratteri che invertono il testo; un'anteprima che oggi non sarebbe più ammessa
// (host tolto dall'elenco, pagina di reindirizzamento) non si mostra, anche nei link creati prima.
function publicDeal(d) {
  const prev = d.prev === NO_PREVIEW || !previewAllowed(d.prev) ? '' : d.prev;
  return {
    id: d.id, w: d.w, amt: d.amt, tok: d.tok, desc: stripBidi(d.desc), prev, k: d.k, sz: d.sz, fp: !!d.fp,
    fl: Array.isArray(d.fl) ? d.fl : [], exp: d.exp || 0, seed: dealSeed(d)
  };
}

// Il file su Drive è ancora quello impegnato dal venditore alla creazione del link?
const intactCache = new Map();
async function isIntact(deal) {
  const hit = intactCache.get(deal.id);
  if (hit && Date.now() - hit.t < 300000) return hit.v;
  let v = false;
  try {
    v = (await fingerprint(deal.u)).sha256 === deal.h;
  } catch {
    v = false;
  }
  intactCache.set(deal.id, { t: Date.now(), v });
  if (intactCache.size > 200) intactCache.clear();
  return v;
}

// Controllo FRESCO (senza cache): il file su Drive coincide ancora con l'impronta impegnata dal venditore?
// 409 = è stato cambiato; 502 = al momento non si riesce a leggerlo (Drive non risponde, condivisione tolta...).
// Il risultato si ricorda per pochi secondi: "verifica prima del rilascio" e "download" ravvicinati non
// rileggono due volte tutto il file, e chi ripete la richiesta in massa non martella Drive. (Il download
// ricontrolla comunque l'impronta mentre scarica, vedi download.js.)
const FRESH_TTL = 15000;
const freshCache = new Map(); // `${hash}|${url}` -> { t, ok }
function remember(url, hash, ok) {
  freshCache.set(hash + '|' + url, { t: Date.now(), ok });
  if (freshCache.size > 100) freshCache.clear();
}
// v57: legge il file FRESCO da Drive e ne controlla l'impronta. `keep` = restituisce anche i byte (per la copia).
async function freshRead(url, hash, keep) {
  let f;
  try {
    f = await fingerprint(url, keep);
  } catch (e) {
    if (e && e.status === 413) f = { sha256: '' }; // ora è molto più grande: non è più quello
    else throw httpError(502, 'file unavailable'); // errore passeggero: non si ricorda
  }
  const ok = f.sha256 === hash;
  remember(url, hash, ok);
  if (!ok) throw httpError(409, 'file changed');
  return f.buffer;
}
async function assertFileUnchanged(url, hash) {
  if (!hash) throw httpError(401, 'invalid token');
  const hit = freshCache.get(hash + '|' + url);
  if (hit && Date.now() - hit.t < FRESH_TTL) {
    if (!hit.ok) throw httpError(409, 'file changed');
    return;
  }
  await freshRead(url, hash, false);
}

// v57: COPIA DI GARANZIA (vedi _lib/copies.js). true = per questo pagamento c'è una copia cifrata del file giusto:
// il download non dipende più da Drive (il venditore non può più togliere o cambiare il file dopo il rilascio).
// La copia si CREA solo da qui, cioè con il codice di sblocco: pochi minuti dopo il pagamento, mai giorni dopo.
// Se il file su Drive non è più quello impegnato: 409, come prima. Se AWS non risponde: false, e si va avanti come
// prima della v57 (controllo su Drive).
async function ensureCopy(es, url, hash) {
  if (!hash) throw httpError(401, 'invalid token');
  if (!copiesEnabled() || !es || es === 'SANDBOX') return false;
  if (await hasCopy(es, hash)) return true;
  const bytes = await freshRead(url, hash, true);
  return saveCopy(es, hash, bytes);
}

// v55: `pay` = venditore, prezzo e token del deal. Sta dentro i codici di sblocco (cifrati: il client non li può
// cambiare) e serve a controllare che la prova di pagamento abbia pagato PROPRIO questo venditore, almeno questo prezzo.
function tokenExtra(d) {
  return { h: d.h, sz: d.sz, k: d.k, mime: d.mime, fp: !!d.fp, fn: sanitizeName(d.fn || 'file'), pay: payTerms(d) };
}

// Recupero del download senza il codice di sblocco (pagina ricaricata, telefono cambiato...).
//  - identità: l'acquirente firma col wallet `BX3-recover:<stato>:<ts>`; lo stato è l'indirizzo
//    derivato da (wallet, file), quindi la firma vale per QUEL file e per QUEL wallet;
//  - pagamento: il server cerca sulla chain il rilascio riuscito di quell'escrow fatto da quel wallet.
async function recoverPurchase(body) {
  const deal = openDeal(body.bx3, { allowExpired: true });
  const buyer = String(body.buyer || '');
  const buyerBytes = B58.test(buyer) ? b58decode32(buyer) : null;
  if (!buyerBytes) throw httpError(400, 'invalid buyer');
  const state = dealStateAddress(buyerBytes, deal);
  const ts = Number(body.ts);
  assertWalletSignature(buyerBytes, `BX3-recover:${state}:${ts}`, ts, body.sig);
  const rel = await findRelease(state, buyer, payTerms(deal)); // v55: solo un rilascio che ha pagato il venditore
  if (nowSec() - rel.blockTime > RECOVERY_WINDOW) throw httpError(410, 'recovery window closed');
  // Link con scadenza: conta il momento del PAGAMENTO (come allo sblocco). Se la creazione dell'escrow non si
  // vede nella cronologia si ripiega sul rilascio, che di norma la segue di pochi minuti.
  if (deal.exp) {
    const late = rel.createdAt
      ? rel.createdAt > deal.exp + EXPIRY_GRACE
      : rel.blockTime > deal.exp + EXPIRY_GRACE + ESCROW_DURATION + 60;
    if (late) throw httpError(410, 'expired');
  }
  return { u: deal.u, es: state, wm: `${deal.id}-${state.slice(0, 6)}`, x: tokenExtra(deal) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-BX3-Version', 'v57'); // per controllare dall'esterno quale versione del server risponde
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { action } = body;

    if (action === 'seal') {
      const amt = Number(body.amt);
      // v27: descrizione e anteprima pubblica sono facoltative (stringa vuota). Senza descrizione si usa il nome del file.
      const prev = typeof body.prev === 'string' && body.prev.trim() === '' ? NO_PREVIEW : httpsUrl(body.prev);
      const u = httpsUrl(body.secret);
      const ok =
        B58.test(String(body.w || '')) &&
        Number.isFinite(amt) && amt >= 0.1 &&
        (body.tok === 'EURC' || body.tok === 'USDC') &&
        typeof body.desc === 'string' && body.desc.length <= 120 &&
        prev && u && /^https:\/\/(drive|docs)\.google\.com\//.test(u);
      if (!ok) throw httpError(400, 'invalid fields');
      const ttl = body.ttl === undefined ? DEFAULT_TTL : typeof body.ttl === 'number' ? body.ttl : NaN;
      if (!TTL_CHOICES.has(ttl)) throw httpError(400, 'invalid fields');
      // Tetto al prezzo: controllo sul valore che verrà davvero registrato (2 decimali), PRIMA di leggere il file.
      const max = maxPrice();
      if (Number(amt.toFixed(2)) > max) throw priceTooHigh(max);
      if (isBlocked({ wallet: body.w })) throw httpError(403, 'blocked');
      if (prev !== NO_PREVIEW && !previewAllowed(prev)) throw httpError(400, 'preview host');
      if (prev !== NO_PREVIEW && driveFileId(prev) && driveFileId(prev) === driveFileId(u)) throw httpError(400, 'preview same');
      // v20: chi crea il link deve aver accettato le condizioni firmando col wallet che incassa (vedi _lib/terms.js).
      // Si controlla PRIMA di leggere il file: senza firma valida non si spende tempo né si tocca Drive.
      const acceptance = verifyAcceptance(body);

      // L'ID del deal lo genera il server: non è modificabile dal client.
      const id = String(crypto.randomInt(100000, 1000000));

      // Hash di impegno: il server legge il file ora e ne registra impronta, tipo e dimensione.
      // Se il venditore lo cambia dopo, l'acquirente viene avvisato prima di pagare.
      let f;
      try {
        f = await fingerprint(u, true); // teniamo i byte in memoria per i controlli di sicurezza
      } catch (e) {
        throw httpError(e.status === 413 ? 413 : 422, e.status === 413 ? 'file too large' : 'file not readable');
      }
      // Controlli di sicurezza sul contenuto (vedi _lib/scan.js): blocca i casi evidenti, segnala i rischi.
      const scan = scanFile({ buf: f.buffer, kind: f.kind, name: f.name, sha256: f.sha256 });
      f.buffer = undefined;
      if (scan.block === 'executable') throw httpError(422, 'executable');
      if (scan.block === 'blocked') throw httpError(403, 'blocked');
      if (scan.block) throw httpError(422, 'malware');
      if (await isKnownMalware(f.sha256)) throw httpError(422, 'malware'); // attivo solo con VT_API_KEY
      // Anteprima completa dell'audio: solo se il venditore la sceglie esplicitamente.
      const fullPreview = body.fullPreview === true && f.kind === 'audio';
      const bx3 = sealDeal({
        id, w: body.w, amt: amt.toFixed(2), tok: body.tok, desc: body.desc.trim() || sanitizeName(f.name).slice(0, 120), prev, u,
        h: f.sha256, sz: f.size, k: f.kind, mime: f.mime, fn: sanitizeName(f.name), fp: fullPreview, fl: scan.flags,
        iat: nowSec(), exp: ttl ? nowSec() + ttl : 0
      });
      // v20: l'accettazione va nel registro PRIMA di consegnare il link; se il registro non risponde, nessun link (503).
      await recordAcceptance(acceptance, { w: body.w, bx3 });
      return res.status(200).json({ ok: true, bx3 });
    }

    if (action === 'inspect') {
      const deal = openDeal(body.bx3);
      return res.status(200).json({ ok: true, deal: publicDeal(deal), intact: await isIntact(deal), now: nowSec() });
    }

    if (action === 'unlock') {
      const deal = openDeal(body.bx3, { allowExpired: true });
      // `sandbox` dal client conta SOLO se il server lo ha abilitato (mai in produzione).
      const sandbox = sandboxAllowed() && body.sandbox === true;
      let escrowState = 'SANDBOX';
      let ageSec = 0; // da quanti secondi è stato pagato (0 in sandbox)
      if (!sandbox) {
        escrowState = String(body.escrowState || '');
        const data = await fetchEscrowData(escrowState); // aperto, inizializzato, del nostro programma
        assertEscrowMatchesDeal(data, deal);             // importo e destinatario coincidono
        assertEscrowBoundToDeal(data, escrowState, deal); // pagato PER QUESTO file, non per un altro
        assertBuyerSignature(data, escrowState, Number(body.ts), body.sig); // è proprio l'acquirente
        // Vale il momento del PAGAMENTO: chi ha pagato prima della scadenza (+ tolleranza) riceve il file.
        if (deal.exp && escrowCreatedAt(data) > deal.exp + EXPIRY_GRACE) throw httpError(410, 'expired');
        ageSec = Math.max(0, nowSec() - escrowCreatedAt(data));
      } else if (deal.exp && nowSec() > deal.exp) {
        throw httpError(410, 'expired');
      }
      if (!(await isIntact(deal))) throw httpError(409, 'file changed'); // il file non è più quello verificato
      const label = `${deal.id}-${escrowState.slice(0, 6)}`;
      const extra = tokenExtra(deal);
      // Anteprima solo nella finestra di rimborso (chi ricarica la pagina dopo vede solo "verifica e rilascia").
      const previewOpen = sandbox || ageSec <= PREVIEW_MAX_AGE;
      const streamToken = previewOpen ? issueToken({ secretUrl: deal.u, escrowState, label, ttlSec: 90, extra }) : '';
      const dlToken = issueToken({ secretUrl: deal.u, escrowState, label, ttlSec: 1800, purpose: 'dl', extra });
      return res.status(200).json({ ok: true, streamToken, dlToken, kind: deal.k, ageSec }); // niente secretUrl
    }

    if (action === 'verify') {
      // Poco prima di rilasciare il pagamento: il file è ancora quello che hai verificato? (controllo fresco)
      // Serve il codice di sblocco: lo ha solo chi ha pagato, quindi non è usabile per martellare Drive.
      const claims = openToken(body.dlToken, 'dl');
      const hash = claims.x && claims.x.h;
      // v57: è l'ultimo momento prima del rilascio: qui si fa la copia di garanzia (una volta sola).
      const copy = await ensureCopy(claims.es, claims.u, hash);
      if (!copy) await assertFileUnchanged(claims.u, hash);
      return res.status(200).json({ ok: true, copy });
    }

    if (action === 'download') {
      let src; // { u, es, wm, x }
      let withToken = false;
      if (typeof body.dlToken === 'string' && body.dlToken) {
        const claims = openToken(body.dlToken, 'dl');
        if (!(claims.es === 'SANDBOX' && sandboxAllowed())) {
          // v55: il rilascio deve aver pagato il venditore di questo deal (dati cifrati nel codice di sblocco).
          await assertReleaseTx(String(body.signature || ''), claims.es, claims.x && claims.x.pay);
        }
        src = { u: claims.u, es: claims.es, wm: claims.wm, x: claims.x };
        withToken = true;
      } else {
        src = await recoverPurchase(body); // senza codice di sblocco: pagamento on-chain + firma del wallet
      }
      const hash = src.x && src.x.h;
      // v57: se c'è la copia di garanzia il file arriva da lì, anche se su Drive è stato tolto o cambiato.
      // Con il codice di sblocco (pochi minuti dopo il pagamento) la copia si crea se manca; col recupero si usa solo se c'è.
      const copy = withToken ? await ensureCopy(src.es, src.u, hash) : await hasCopy(src.es, hash);
      // Senza copia: mai consegnare un file diverso da quello verificato (ricontrollato anche mentre scarica, vedi download.js).
      if (!copy) await assertFileUnchanged(src.u, hash);
      // Il file passa dal nostro server: il link di Drive non arriva mai al browser.
      const fileToken = issueToken({
        // v29: 10 minuti, così dal browser di Phantom (che non scarica file) si fa in tempo ad aprirlo in Chrome/Safari
        secretUrl: src.u, escrowState: src.es, label: src.wm, ttlSec: 600, purpose: 'fdl', extra: copy ? { ...src.x, c: 1 } : src.x
      });
      return res.status(200).json({ ok: true, downloadUrl: '/api/download?t=' + encodeURIComponent(fileToken), fileName: sanitizeName(src.x.fn || 'file') });
    }

    throw httpError(400, 'unknown action');
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('[decrypt]', e);
    return res.status(status).json({
      ok: false, tampered: e.message === 'tampered', error: e.status ? e.message : 'server error', ...(e.extra || {})
    });
  }
}
