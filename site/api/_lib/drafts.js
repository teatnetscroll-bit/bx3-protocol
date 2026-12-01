// v26: bozze cifrate. Servono a passare i dati del modulo del venditore dal browser del telefono (WhatsApp, Chrome...)
// all'app Phantom, dove si firma: i due browser sono separati e da soli non si passano nulla.
//
// Il browser cifra i dati PRIMA di mandarli (AES-256-GCM, chiave casuale creata sul telefono). La chiave resta nel pezzo
// del link dopo "#", che il browser non manda mai al server: qui arriva e si salva solo testo illeggibile.
// Una bozza vale 15 minuti e si legge UNA volta sola: chi la legge la cancella.
//
// Tabella bx3_drafts (si crea da sola al primo uso):
//   id = 22 caratteri casuali (128 bit) | iv, ct = cifratura fatta dal browser | expires_at = scadenza (secondi Unix)
import crypto from 'node:crypto';
import { httpError } from './token.js';
import { withDb } from './db.js';

export const DRAFT_TTL = 15 * 60;
export const DRAFT_ID_RE = /^[A-Za-z0-9_-]{22}$/;
const IV_RE = /^[A-Za-z0-9_-]{16}$/; // 12 byte
const CT_RE = /^[A-Za-z0-9_-]{24,6000}$/; // il modulo cifrato occupa circa 1-2 KB
const TABLE = 'CREATE TABLE IF NOT EXISTS bx3_drafts (id text PRIMARY KEY, iv text NOT NULL, ct text NOT NULL, expires_at bigint NOT NULL)';

const nowSec = () => Math.floor(Date.now() / 1000);

// Come q(), ma se la tabella delle bozze non c'è ancora (primo uso) la crea e riprova una volta.
async function run(q, text, params) {
  try {
    return await q(text, params);
  } catch (e) {
    if (!e || e.code !== '42P01') throw e;
    await q(TABLE);
    return q(text, params);
  }
}

// Salva una bozza già cifrata e restituisce il suo codice.
export async function putDraft(iv, ct) {
  if (typeof iv !== 'string' || !IV_RE.test(iv) || typeof ct !== 'string' || !CT_RE.test(ct)) throw httpError(400, 'bad draft');
  const id = crypto.randomBytes(16).toString('base64url');
  await withDb(async (q) => {
    await run(q, 'INSERT INTO bx3_drafts (id, iv, ct, expires_at) VALUES ($1, $2, $3, $4)', [id, iv, ct, nowSec() + DRAFT_TTL]);
    try {
      // pulizia leggera ad ogni nuova bozza: via quelle scadute
      await q('DELETE FROM bx3_drafts WHERE id IN (SELECT id FROM bx3_drafts WHERE expires_at < $1 LIMIT 200)', [nowSec()]);
    } catch {
      // non importa: ci pensa anche la pulizia giornaliera
    }
  });
  return id;
}

// Restituisce la bozza UNA volta sola e la cancella. Scaduta, già letta o mai esistita: 404.
export async function takeDraft(id) {
  if (typeof id !== 'string' || !DRAFT_ID_RE.test(id)) throw httpError(400, 'bad id');
  const row = await withDb(async (q) => {
    const r = await run(q, 'SELECT iv, ct FROM bx3_drafts WHERE id = $1 AND expires_at > $2', [id, nowSec()]);
    await q('DELETE FROM bx3_drafts WHERE id = $1', [id]);
    return r.rows && r.rows[0];
  });
  if (!row || typeof row.iv !== 'string' || typeof row.ct !== 'string') throw httpError(404, 'not found');
  return { iv: row.iv, ct: row.ct };
}

// Pulizia giornaliera (api/cleanup.js): cancella le bozze scadute, a gruppi.
export async function cleanupDrafts({ batch = 500, maxBatches = 20 } = {}) {
  return withDb(async (q) => {
    let total = 0;
    for (let i = 0; i < maxBatches; i++) {
      const r = await run(q, 'DELETE FROM bx3_drafts WHERE id IN (SELECT id FROM bx3_drafts WHERE expires_at < $1 LIMIT $2)', [nowSec(), batch]);
      const n = r.rowCount || 0;
      total += n;
      if (n < batch) break;
    }
    return total;
  });
}
