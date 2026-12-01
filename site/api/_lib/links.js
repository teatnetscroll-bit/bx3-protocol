// Link corti: bx3.space/p/CODICE (12 caratteri) -> pacchetto bx3 cifrato, salvato nel database AWS
// (Amazon Aurora DSQL, collegato da Vercel con l'integrazione "AWS": vedi db.js).
//
// Il database contiene SOLO il pacchetto bx3, già cifrato con AES-256-GCM: senza VAULT_SECRET non rivela nulla.
// Il link lungo continua a funzionare da solo: se il database manca, è pieno o non risponde, il sito usa il link lungo
// e i pagamenti non ne risentono.
//
// Tabella bx3_links (si crea da sola al primo uso):
//   code = il codice di 12 caratteri | pack = il pacchetto cifrato (esadecimale) | expires_at = scadenza (secondi Unix).
//   Le righe scadute non si leggono più (getShort le ignora) e si cancellano una volta al giorno (api/cleanup.js).
//
// Il codice NON è casuale: è un HMAC del pacchetto con una chiave segreta del server, quindi
//   - non si può indovinare (circa 70 bit) né calcolare senza il segreto;
//   - lo stesso pacchetto dà sempre lo stesso codice: chiamare "put" mille volte non riempie il database.
// Per creare un link corto serve un pacchetto bx3 VALIDO (lo crea solo il server con l'azione "seal"):
// il database non accetta dati scelti da chi chiama.
import crypto from 'node:crypto';
import { httpError } from './token.js';
import { vaultKeys } from './keys.js';
import { isBlocked } from './scan.js';
import { dbConfigured, dbQuery, withDb } from './db.js';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; // base58: niente 0 O I l
const CODE_LEN = 12;
export const CODE_RE = /^[1-9A-HJ-NP-Za-km-z]{12}$/;

// Stessi valori di decrypt.js: tolleranza sulla scadenza e finestra di recupero del download dopo il pagamento.
const EXPIRY_GRACE = 300;
const RECOVERY_WINDOW = 7 * 86400;
// Link "senza scadenza": il link corto vale comunque al massimo un anno (il link lungo resta valido).
const NO_EXPIRY_TTL = 365 * 86400;

const nowSec = () => Math.floor(Date.now() / 1000);

// ---------------------------------------------------------------- pacchetto bx3
// Apre il pacchetto con le stesse chiavi di decrypt.js (attuale, poi la precedente se c'è la rotazione).
export function openSealed(bx3) {
  if (typeof bx3 !== 'string' || bx3.length < 80 || bx3.length > 6000 || !/^[0-9a-f]+$/i.test(bx3)) {
    throw httpError(400, 'tampered');
  }
  const raw = Buffer.from(bx3, 'hex');
  let plain = null;
  for (const key of vaultKeys()) {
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
  let deal;
  try {
    deal = JSON.parse(plain.toString('utf8'));
  } catch {
    throw httpError(400, 'tampered');
  }
  if (!deal || !deal.id || !deal.w || !deal.amt || !deal.tok || !deal.prev || !deal.u) throw httpError(400, 'tampered');
  return deal;
}

// 12 caratteri base58 ricavati da un HMAC del pacchetto (chiave: la chiave attuale del server).
export function shortCodeFor(bx3) {
  const mac = crypto.createHmac('sha256', vaultKeys()[0]).update('bx3-short-link:' + bx3).digest();
  let n = BigInt('0x' + mac.subarray(0, 16).toString('hex')) % 58n ** BigInt(CODE_LEN);
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) {
    s = ALPHABET[Number(n % 58n)] + s;
    n /= 58n;
  }
  return s;
}

// ---------------------------------------------------------------- database
export const linkStoreConfigured = () => dbConfigured();

export async function pingStore() {
  try {
    const r = await dbQuery('SELECT 1 AS ok');
    return !!r.rows && r.rows.length === 1 && Number(r.rows[0].ok) === 1;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- operazioni
// Crea (o ritrova) il link corto di un pacchetto valido. Dura quanto il link + la finestra di recupero.
export async function putShort(bx3) {
  const deal = openSealed(bx3);
  if (isBlocked({ sha256: deal.h, wallet: deal.w })) throw httpError(403, 'blocked');
  let ttl = NO_EXPIRY_TTL;
  if (deal.exp) {
    const end = deal.exp + RECOVERY_WINDOW + EXPIRY_GRACE;
    if (nowSec() > end) throw httpError(410, 'expired');
    ttl = Math.max(60, end - nowSec());
  }
  const pack = bx3.toLowerCase();
  const code = shortCodeFor(pack);
  await dbQuery(
    'INSERT INTO bx3_links (code, pack, expires_at) VALUES ($1, $2, $3) ' +
      'ON CONFLICT (code) DO UPDATE SET pack = EXCLUDED.pack, expires_at = EXCLUDED.expires_at',
    [code, pack, nowSec() + ttl]
  );
  return code;
}

// Restituisce il pacchetto cifrato del link corto. Il formato si controlla prima di toccare il database.
export async function getShort(code) {
  if (typeof code !== 'string' || !CODE_RE.test(code)) throw httpError(400, 'bad code');
  const r = await dbQuery('SELECT pack FROM bx3_links WHERE code = $1 AND expires_at > $2', [code, nowSec()]);
  const v = r.rows && r.rows[0] && r.rows[0].pack;
  if (typeof v !== 'string' || v.length < 80) throw httpError(404, 'not found');
  return v;
}

// Pulizia (la chiama api/cleanup.js una volta al giorno): cancella i link corti scaduti, a gruppi di 500 per volta
// (DSQL accetta al massimo 3.000 righe per transazione). Non tocca MAI il registro delle accettazioni.
export async function cleanupLinks({ batch = 500, maxBatches = 20 } = {}) {
  return withDb(async (q) => {
    let total = 0;
    for (let i = 0; i < maxBatches; i++) {
      const r = await q('DELETE FROM bx3_links WHERE code IN (SELECT code FROM bx3_links WHERE expires_at < $1 LIMIT $2)', [nowSec(), batch]);
      const n = r.rowCount || 0;
      total += n;
      if (n < batch) break;
    }
    return total;
  });
}
