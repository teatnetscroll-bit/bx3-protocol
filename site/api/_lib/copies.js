// v57: COPIA DI GARANZIA del file venduto.
//
// Il problema: dopo che l'acquirente ha rilasciato il pagamento, il venditore potrebbe togliere o cambiare il file su
// Google Drive, e l'acquirente non riuscirebbe più a scaricare quello che ha pagato.
// La soluzione: un attimo PRIMA del rilascio (azione "verify" di /api/decrypt) il server legge il file da Drive,
// controlla che sia ESATTAMENTE quello impegnato alla creazione del link (impronta SHA-256) e ne salva una copia
// CIFRATA nello spazio file su AWS (Amazon S3, "bx3-copie-garanzia", stesso account AWS del database).
// Il download usa la copia; Drive serve solo se la copia non c'è.
//
// - Cifratura: AES-256-GCM con una chiave ricavata dal segreto del server (VAULT_SECRET, vedi keys.js) e legata a
//   QUEL pagamento (indirizzo dell'escrow + impronta del file). Su AWS c'è solo un blocco illeggibile, e anche il nome
//   dell'oggetto è un'impronta: non dice né il file né il wallet.
// - Durata: al massimo COPY_MAX_AGE_SEC (6 giorni). La cancella AWS da solo (regola "cancella-copie-dopo-6-giorni"
//   sul bucket) e, in più, la pulizia giornaliera (api/cleanup.js). Una copia più vecchia non si usa mai.
// - Si CREA solo con il codice di sblocco, cioè entro pochi minuti dal pagamento; il recupero del download fatto
//   giorni dopo la usa solo se c'è già.
// - Collegamento ad AWS senza password, come il database (db.js): gettone OIDC di Vercel + ruolo creato
//   dall'integrazione AWS. Variabili (le crea l'integrazione, con il prefisso COPIE_): COPIE_S3_BUCKET_NAME,
//   COPIE_AWS_REGION, COPIE_AWS_ROLE_ARN. Se mancano, o se COPIE_OFF=1, le copie sono spente e tutto funziona
//   come nella v56.
// - Le richieste ad S3 sono firmate qui (AWS Signature Version 4, provata nei test con gli esempi ufficiali di AWS):
//   nessuna libreria in più da installare.
// - Ogni errore di AWS lascia le cose come prima: si usa Drive. La copia è una garanzia in più, mai un blocco.
import crypto from 'node:crypto';
import { vaultKeys } from './keys.js';
import { MAX_BYTES } from './drive.js';

export const COPY_MAX_AGE_SEC = 6 * 86400;
const MAGIC = Buffer.from('BX3C1', 'latin1'); // formato della copia, versione 1
const TIMEOUT_MS = 25000;
const HEX64 = /^[0-9a-f]{64}$/;

const sha256hex = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hmac = (key, s) => crypto.createHmac('sha256', key).update(s, 'utf8').digest();
export const EMPTY_SHA256 = sha256hex('');

export function copyConfig() {
  const e = process.env;
  if (String(e.COPIE_OFF || '').trim() === '1') return null;
  const bucket = String(e.COPIE_S3_BUCKET_NAME || '').trim();
  const region = String(e.COPIE_AWS_REGION || '').trim();
  const roleArn = String(e.COPIE_AWS_ROLE_ARN || '').trim();
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) return null; // niente punti: il certificato TLS non li copre
  if (!/^[a-z]{2}(-[a-z]+)+-\d$/.test(region)) return null;
  if (!roleArn.startsWith('arn:aws:iam::')) return null;
  return { bucket, region, roleArn, host: `${bucket}.s3.${region}.amazonaws.com` };
}
export const copiesEnabled = () => copyConfig() !== null;

const usable = (es, h) => typeof es === 'string' && es.length >= 32 && es.length <= 44 && es !== 'SANDBOX' && HEX64.test(String(h || ''));
const netTag = () => (process.env.NETWORK === 'mainnet' ? 'main' : 'dev');

// Nome dell'oggetto su S3: un'impronta, uguale solo per lo stesso pagamento dello stesso file sulla stessa rete.
export function copyKey(es, h) {
  return `copie/${netTag()}/` + sha256hex(`bx3-copia|${netTag()}|${es}|${h}`);
}

// ---------------------------------------------------------------------------------------------- cifratura
function dataKey(vaultKey, es, h) {
  return Buffer.from(crypto.hkdfSync('sha256', vaultKey, Buffer.from('bx3-copia-v1'), Buffer.from(`${es}|${h}`), 32));
}
const aad = (es, h) => Buffer.from(`bx3-copia|${es}|${h}`);

export function sealCopy(buf, es, h) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', dataKey(vaultKeys()[0], es, h), iv); // sempre la chiave attuale
  c.setAAD(aad(es, h));
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), ct]);
}

// I byte originali, oppure null (formato sconosciuto, alterata, chiave sbagliata, impronta diversa).
export function openCopy(blob, es, h) {
  if (!Buffer.isBuffer(blob) || blob.length < MAGIC.length + 28 || !blob.subarray(0, MAGIC.length).equals(MAGIC)) return null;
  const iv = blob.subarray(5, 17);
  const tag = blob.subarray(17, 33);
  const ct = blob.subarray(33);
  for (const key of vaultKeys()) { // chiave attuale, poi (se esiste) quella precedente
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', dataKey(key, es, h), iv);
      d.setAAD(aad(es, h));
      d.setAuthTag(tag);
      const plain = Buffer.concat([d.update(ct), d.final()]);
      return sha256hex(plain) === h ? plain : null;
    } catch {
      // chiave diversa: si prova la successiva
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------- firma delle richieste (SigV4)
function rfc3986(s) {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
const canonicalPath = (path) => path.split('/').map(rfc3986).join('/');
const canonicalQuery = (query) =>
  Object.keys(query).sort().map((k) => `${rfc3986(k)}=${rfc3986(String(query[k]))}`).join('&');

// Firma AWS Signature Version 4 (intestazione Authorization). Restituisce le intestazioni da inviare.
export function signV4({ method, host, path, query = {}, headers = {}, payloadHash, region, service = 's3', amzDate, creds }) {
  const date = amzDate.slice(0, 8);
  const h = {};
  for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = String(v).trim().replace(/\s+/g, ' ');
  h.host = host;
  h['x-amz-content-sha256'] = payloadHash;
  h['x-amz-date'] = amzDate;
  if (creds.sessionToken) h['x-amz-security-token'] = creds.sessionToken;
  const names = Object.keys(h).sort();
  const canonicalHeaders = names.map((n) => `${n}:${h[n]}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalRequest = [method, canonicalPath(path), canonicalQuery(query), canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${date}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac('AWS4' + creds.secretAccessKey, date), region), service), 'aws4_request');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
  h.authorization = `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { headers: h, canonicalRequest, stringToSign, signature };
}

// ------------------------------------------------------------------------------------------- credenziali AWS
let providerOverride = null;
let credsCache = null; // { key, creds, until }

// Solo per i test: credenziali finte al posto del gettone OIDC di Vercel.
export function useCredentialsProvider(fn) {
  providerOverride = fn;
  credsCache = null;
}

async function credentials(cfg) {
  const key = cfg.roleArn + '|' + cfg.region;
  if (credsCache && credsCache.key === key && credsCache.until > Date.now()) return credsCache.creds;
  let provider = providerOverride;
  if (!provider) {
    const m = await import('@vercel/oidc-aws-credentials-provider');
    provider = m.awsCredentialsProvider({ roleArn: cfg.roleArn, clientConfig: { region: cfg.region } });
  }
  const c = await provider();
  if (!c || !c.accessKeyId || !c.secretAccessKey) throw new Error('credenziali AWS mancanti');
  const exp = c.expiration ? new Date(c.expiration).getTime() : NaN;
  const until = Number.isFinite(exp) ? exp - 5 * 60000 : Date.now() + 10 * 60000;
  credsCache = { key, creds: c, until: Math.min(until, Date.now() + 50 * 60000) };
  return c;
}

async function s3(cfg, method, key, { body, query = {}, headers = {} } = {}) {
  const creds = await credentials(cfg);
  const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const path = '/' + key;
  const signed = signV4({
    method, host: cfg.host, path, query, headers, payloadHash: body ? sha256hex(body) : EMPTY_SHA256, region: cfg.region, amzDate, creds
  }).headers;
  delete signed.host; // la mette fetch, identica
  const qs = canonicalQuery(query);
  const url = `https://${cfg.host}${canonicalPath(path)}${qs ? '?' + qs : ''}`;
  return fetch(url, { method, headers: signed, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
}

const discard = async (r) => {
  try {
    await r.arrayBuffer();
  } catch {}
};
const young = (lastModified) => {
  const t = Date.parse(lastModified || '');
  return Number.isFinite(t) && Date.now() - t < COPY_MAX_AGE_SEC * 1000;
};

// ------------------------------------------------------------------------------------------------ operazioni
// C'è una copia valida (non troppo vecchia) per questo pagamento? Ogni errore vale "no".
export async function hasCopy(es, h) {
  const cfg = copyConfig();
  if (!cfg || !usable(es, h)) return false;
  try {
    const r = await s3(cfg, 'HEAD', copyKey(es, h));
    await discard(r);
    if (r.status === 200) return young(r.headers.get('last-modified'));
    if (r.status !== 404) console.error('[copie] HEAD', r.status);
    return false;
  } catch (e) {
    console.error('[copie] HEAD', e.message);
    return false;
  }
}

// Salva la copia cifrata. true = salvata. I byte devono avere l'impronta giusta, altrimenti non si salva nulla.
export async function saveCopy(es, h, buf) {
  const cfg = copyConfig();
  if (!cfg || !usable(es, h) || !Buffer.isBuffer(buf) || buf.length === 0 || buf.length > MAX_BYTES) return false;
  if (sha256hex(buf) !== h) return false;
  try {
    const body = sealCopy(buf, es, h);
    const r = await s3(cfg, 'PUT', copyKey(es, h), { body, headers: { 'content-type': 'application/octet-stream' } });
    const text = await r.text().catch(() => '');
    if (r.status === 200) return true;
    console.error('[copie] PUT', r.status, text.replace(/\s+/g, ' ').slice(0, 200));
    return false;
  } catch (e) {
    console.error('[copie] PUT', e.message);
    return false;
  }
}

// I byte originali dalla copia (già controllati: cifratura intatta e impronta giusta), oppure null.
export async function readCopy(es, h) {
  const cfg = copyConfig();
  if (!cfg || !usable(es, h)) return null;
  try {
    const r = await s3(cfg, 'GET', copyKey(es, h));
    if (r.status !== 200) {
      if (r.status !== 404) console.error('[copie] GET', r.status);
      await discard(r);
      return null;
    }
    const len = Number(r.headers.get('content-length') || 0);
    if (!young(r.headers.get('last-modified')) || len > MAX_BYTES + 64) {
      await discard(r);
      return null;
    }
    const plain = openCopy(Buffer.from(await r.arrayBuffer()), es, h);
    if (!plain) console.error('[copie] copia illeggibile o diversa');
    return plain;
  } catch (e) {
    console.error('[copie] GET', e.message);
    return null;
  }
}

// Cancella la copia di questo pagamento (se c'è). true = cancellata o già assente.
export async function deleteCopy(es, h) {
  const cfg = copyConfig();
  if (!cfg || !usable(es, h)) return false;
  try {
    const r = await s3(cfg, 'DELETE', copyKey(es, h));
    await discard(r);
    return r.status === 204 || r.status === 200 || r.status === 404;
  } catch (e) {
    console.error('[copie] DELETE', e.message);
    return false;
  }
}

const xmlTag = (s, name) => {
  const m = new RegExp(`<${name}>([^<]*)</${name}>`).exec(s);
  return m ? m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : '';
};

// Pulizia giornaliera (in più alla regola di AWS): cancella le copie più vecchie di COPY_MAX_AGE_SEC.
// Restituisce quante ne ha cancellate. Senza configurazione non fa nulla.
export async function cleanupCopies({ maxDeletes = 400 } = {}) {
  const cfg = copyConfig();
  if (!cfg) return 0;
  let deleted = 0;
  let token = '';
  for (let page = 0; page < 10 && deleted < maxDeletes; page++) {
    const query = { 'list-type': '2', prefix: 'copie/', 'max-keys': '1000' };
    if (token) query['continuation-token'] = token;
    const r = await s3(cfg, 'GET', '', { query });
    const xml = await r.text();
    if (r.status !== 200) throw new Error('elenco delle copie: ' + r.status);
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      if (deleted >= maxDeletes) break;
      const key = xmlTag(m[1], 'Key');
      if (!/^copie\/[a-z]+\/[0-9a-f]{64}$/.test(key) || young(xmlTag(m[1], 'LastModified'))) continue;
      const d = await s3(cfg, 'DELETE', key);
      await discard(d);
      if (d.status === 204 || d.status === 200) deleted++;
      else console.error('[copie] DELETE', d.status);
    }
    if (xmlTag(xml, 'IsTruncated') !== 'true') break;
    token = xmlTag(xml, 'NextContinuationToken');
    if (!token) break;
  }
  return deleted;
}
