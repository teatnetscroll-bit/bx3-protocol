// v26: bozze cifrate del modulo (vedi _lib/drafts.js). Il server non ha mai la chiave: vede solo testo illeggibile.
//   POST /api/draft  { iv, ct }   -> { ok: true, id, ttl }   salva per 15 minuti una bozza GIÀ cifrata dal browser
//   GET  /api/draft?id=CODICE     -> { ok: true, iv, ct }    la restituisce una volta sola e la cancella
import { httpError } from './_lib/token.js';
import { putDraft, takeDraft, DRAFT_TTL } from './_lib/drafts.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'POST') {
      let body;
      try {
        body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      } catch {
        throw httpError(400, 'bad request');
      }
      if (!body || typeof body !== 'object') throw httpError(400, 'bad request');
      const id = await putDraft(body.iv, body.ct);
      return res.status(200).json({ ok: true, id, ttl: DRAFT_TTL });
    }
    if (req.method === 'GET') {
      let id = '';
      try {
        id = new URL(String(req.url || '/'), 'http://localhost').searchParams.get('id') || '';
      } catch {
        // indirizzo non leggibile: codice vuoto, quindi 400
      }
      const d = await takeDraft(id);
      return res.status(200).json({ ok: true, iv: d.iv, ct: d.ct });
    }
    return res.status(405).json({ ok: false });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500 && e.message !== 'database not configured') console.error('[draft]', e.message);
    return res.status(status).json({ ok: false, error: e.status ? e.message : 'server error' });
  }
}
