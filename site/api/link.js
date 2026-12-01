// Link corti. Il database è su AWS (Aurora DSQL, vedi _lib/db.js). Se non risponde, il sito usa il link lungo di sempre.
//   POST /api/link  { action: "put", bx3 }   -> { ok: true, code }   crea (o ritrova) il link corto di un pacchetto bx3 valido
//   POST /api/link  { action: "get", code }  -> { ok: true, bx3 }    restituisce il pacchetto cifrato di quel link corto
//   GET  /api/link                           -> { ok: true, db: "configured" | "missing" }   (non tocca il database)
//   GET  /api/link?ping=1                    -> { ok: true, db: "ok" | "down" }              (una sola interrogazione, SELECT 1)
import { httpError } from './_lib/token.js';
import { putShort, getShort, linkStoreConfigured, pingStore } from './_lib/links.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      let ping = false;
      try {
        ping = new URL(String(req.url || '/'), 'http://localhost').searchParams.get('ping') === '1';
      } catch {
        // indirizzo non leggibile: risposta semplice
      }
      if (ping) return res.status(200).json({ ok: true, db: (await pingStore()) ? 'ok' : 'down' });
      return res.status(200).json({ ok: true, db: linkStoreConfigured() ? 'configured' : 'missing' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });

    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    } catch {
      throw httpError(400, 'bad request');
    }
    if (!body || typeof body !== 'object') throw httpError(400, 'bad request');

    if (body.action === 'put') return res.status(200).json({ ok: true, code: await putShort(body.bx3) });
    if (body.action === 'get') return res.status(200).json({ ok: true, bx3: await getShort(body.code) });
    throw httpError(400, 'unknown action');
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500 && e.message !== 'database not configured') console.error('[link]', e.message);
    return res.status(status).json({ ok: false, error: e.status ? e.message : 'server error' });
  }
}
