// GET /api/download?t=...  -> il file originale, passando dal server (il link di Drive non arriva mai al browser).
// Il token "fdl" lo emette /api/decrypt (azione download) solo dopo aver verificato il rilascio on-chain
// E che il file sia ancora quello impegnato dal venditore.
//
// Il file viene verificato anche MENTRE scarica: l'impronta SHA-256 dei byte inviati deve coincidere con quella
// registrata alla creazione del link. L'ULTIMO pezzo si trattiene fino alla fine: se l'impronta non coincide la
// connessione viene interrotta, il browser segna il download come fallito e un file diverso non arriva mai completo.
import crypto from 'node:crypto';
import { openToken, httpError } from './_lib/token.js';
import { openDriveFile, sanitizeName, MAX_BYTES } from './_lib/drive.js';

// Aspetta che il buffer di scrittura si svuoti (o che la connessione si chiuda).
function drained(res) {
  return new Promise((resolve) => {
    const done = () => {
      res.off('drain', done);
      res.off('close', done);
      resolve();
    };
    res.once('drain', done);
    res.once('close', done);
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });
  try {
    const claims = openToken(req.query.t, 'fdl');
    const x = claims.x || {};
    if (!x.h) throw httpError(401, 'invalid token');
    const upstream = await openDriveFile(claims.u);
    const name = sanitizeName(x.fn || 'file'); // v55: niente caratteri invisibili o che invertono il nome
    res.status(200);
    res.setHeader('Content-Type', 'application/octet-stream');
    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`
    );

    const hash = crypto.createHash('sha256');
    let held = null; // l'ultimo pezzo letto, non ancora inviato
    let total = 0;
    for await (const chunk of upstream.body) {
      if (res.destroyed) return; // il browser ha chiuso la connessione
      total += chunk.length;
      if (total > MAX_BYTES) return res.destroy(); // più grande di quanto consentito: non è più quello
      hash.update(chunk);
      if (held && !res.write(held)) await drained(res);
      held = chunk;
    }
    if (res.destroyed) return;
    if (!held || hash.digest('hex') !== x.h) return res.destroy(); // file cambiato: download interrotto
    return res.end(held);
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('[download]', e);
    // Se l'invio era già iniziato non si chiude "pulito": un file troncato non deve sembrare completo.
    if (res.headersSent) return res.destroy();
    return res.status(status).json({ error: e.status ? e.message : 'server error' });
  }
}
