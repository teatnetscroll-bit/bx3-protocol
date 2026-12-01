// Post giornaliero nel canale (lo avvia Vercel da solo, vedi "crons" in vercel.json).
// Sceglie il post del giorno a rotazione e lo pubblica nel canale TELEGRAM_CHANNEL (per esempio @beextree).
// Per una prova a mano: /api/post?key=<CRON_SECRET>&i=3  (pubblica il post numero 3).
import { POSTS, SITE, postFooter } from '../lib/texts.js';
import { X_URL } from '../lib/social.js';
import { tg, same } from '../lib/tg.js';

export const postText = (i) => {
  const [it, en] = POSTS[((i % POSTS.length) + POSTS.length) % POSTS.length];
  return '🇮🇹 ' + it + '\n\n🇬🇧 ' + en + postFooter();
};

export const dayIndex = (now = Date.now()) => Math.floor(now / 86400000);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ ok: false });
  const secret = process.env.CRON_SECRET;
  const url = new URL(String(req.url || '/'), 'http://localhost');
  const auth = (req.headers && req.headers.authorization) || '';
  const key = url.searchParams.get('key') || '';
  if (!secret || !(same(auth, 'Bearer ' + secret) || same(key, secret))) return res.status(401).json({ ok: false });
  const channel = process.env.TELEGRAM_CHANNEL;
  if (!channel) return res.status(503).json({ ok: false, error: 'TELEGRAM_CHANNEL mancante' });
  const iParam = url.searchParams.get('i');
  const i = iParam !== null && /^\d{1,3}$/.test(iParam) ? Number(iParam) : dayIndex();
  const r = await tg('sendMessage', {
    chat_id: channel,
    text: postText(i),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: '🚀 bx3.space', url: SITE }, { text: '📣 X @beextree', url: X_URL }]] }
  });
  console.log('[post] post', i % POSTS.length, r.ok ? 'pubblicato' : 'NON pubblicato');
  return res.status(r.ok ? 200 : 502).json({ ok: !!r.ok, post: i % POSTS.length });
}
