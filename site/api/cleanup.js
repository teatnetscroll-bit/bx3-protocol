// Pulizia giornaliera (la chiama Vercel da solo, vedi "crons" in vercel.json): cancella dal database AWS i link corti
// già scaduti e (v26) le bozze cifrate scadute. Non tocca MAI il registro delle accettazioni (si conserva a lungo).
//   GET /api/cleanup  -> { ok: true, deleted: <link corti cancellati>, drafts: <bozze cancellate> }
// Se nel progetto esiste la variabile CRON_SECRET, Vercel la manda nell'intestazione Authorization e qui viene controllata.
// Anche senza, chiamarla è innocuo: cancella solo righe che nessuno può più leggere.
import crypto from 'node:crypto';
import { cleanupLinks } from './_lib/links.js';
import { cleanupDrafts } from './_lib/drafts.js';

const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ ok: false });
  const secret = process.env.CRON_SECRET;
  if (secret && !same((req.headers && req.headers.authorization) || '', 'Bearer ' + secret)) return res.status(401).json({ ok: false });
  try {
    const deleted = await cleanupLinks();
    let drafts = 0;
    try {
      drafts = await cleanupDrafts();
    } catch (e) {
      console.error('[cleanup] bozze:', e.message); // le bozze scadute non si leggono comunque più
    }
    console.log('[cleanup] link corti scaduti cancellati:', deleted, '- bozze scadute cancellate:', drafts);
    return res.status(200).json({ ok: true, deleted, drafts });
  } catch (e) {
    console.error('[cleanup]', e.message);
    return res.status(e.status || 500).json({ ok: false, error: e.status ? e.message : 'server error' });
  }
}
