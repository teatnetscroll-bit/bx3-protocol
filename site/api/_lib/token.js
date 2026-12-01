// Token di streaming: opaco, autenticato (AES-256-GCM) e a scadenza breve.
// Contiene l'URL del file originale CIFRATO con una chiave che il client non ha mai:
// il browser dell'acquirente non vede mai l'URL in chiaro.
import crypto from 'node:crypto';
import { streamKeys } from './keys.js';

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// Da chiamare SOLO lato server (es. in /api/decrypt, azione "unlock"),
// dopo aver verificato il lock on-chain.
export function issueToken({ secretUrl, escrowState, label, ttlSec = 90, purpose = 'stream', extra = {} }) {
  const payload = JSON.stringify({
    p: purpose,
    x: extra,
    u: secretUrl,
    es: escrowState,
    wm: label,
    exp: Math.floor(Date.now() / 1000) + ttlSec
  });
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', streamKeys()[0], iv); // si cifra sempre con la chiave attuale
  const ct = Buffer.concat([c.update(payload, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url');
}

export function openToken(token, purpose = 'stream') {
  if (typeof token !== 'string' || token.length < 40 || token.length > 4000) {
    throw httpError(401, 'invalid token');
  }
  try {
    const raw = Buffer.from(token, 'base64url');
    let plain = null;
    for (const key of streamKeys()) { // chiave attuale, poi (se esiste) quella precedente
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
        d.setAuthTag(raw.subarray(12, 28));
        plain = Buffer.concat([d.update(raw.subarray(28)), d.final()]);
        break;
      } catch {
        // chiave diversa o gettone alterato: si prova la successiva
      }
    }
    if (!plain) throw httpError(401, 'invalid token');
    const claims = JSON.parse(plain.toString('utf8'));
    if (claims.p !== purpose) throw httpError(401, 'invalid token');
    if (!claims.exp || claims.exp < Date.now() / 1000) throw httpError(401, 'token expired');
    return claims;
  } catch (e) {
    if (e.status) throw e;
    throw httpError(401, 'invalid token');
  }
}
