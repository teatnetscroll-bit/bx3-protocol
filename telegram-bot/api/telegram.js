// Webhook del bot: Telegram chiama questo indirizzo ogni volta che qualcuno scrive al bot o preme un pulsante.
// Risponde sempre 200 (altrimenti Telegram ripete l'invio) e accetta solo chiamate con il segreto giusto.
import { T, SITE } from '../lib/texts.js';
import { X_URL, X_BTN } from '../lib/social.js';
import { tg, same, webhookSecret } from '../lib/tg.js';

const SECTIONS = ['welcome', 'how', 'who', 'guide', 'faq'];

const langOf = (code) => (String(code || '').toLowerCase().startsWith('it') ? 'it' : 'en');

function keyboard(lang, current) {
  const b = T[lang].btn;
  const other = lang === 'it' ? 'en' : 'it';
  const row = (ids) => ids.filter((id) => id !== current).map((id) => ({ text: b[id], callback_data: lang + ':' + id }));
  const rows = [row(['how', 'who']), row(['guide', 'faq'])].filter((r) => r.length);
  if (current !== 'welcome') rows.push([{ text: b.menu, callback_data: lang + ':welcome' }]);
  rows.push([{ text: b.site, url: SITE }, { text: X_BTN[lang], url: X_URL }]);
  rows.push([{ text: b.lang, callback_data: other + ':' + (current || 'welcome') }]);
  return { inline_keyboard: rows };
}

const view = (lang, section) => ({
  text: T[lang][section](),
  parse_mode: 'HTML',
  disable_web_page_preview: true,
  reply_markup: keyboard(lang, section)
});

const COMMANDS = {
  '/start': ['auto', 'welcome'], '/menu': ['auto', 'welcome'],
  '/come': ['it', 'how'], '/perchi': ['it', 'who'], '/guida': ['it', 'guide'], '/italiano': ['it', 'welcome'],
  '/how': ['en', 'how'], '/who': ['en', 'who'], '/guide': ['en', 'guide'], '/english': ['en', 'welcome'],
  '/faq': ['auto', 'faq']
};

export async function handleUpdate(u) {
  if (u.callback_query) {
    const q = u.callback_query;
    const [lang, section] = String(q.data || '').split(':');
    await tg('answerCallbackQuery', { callback_query_id: q.id });
    if (!T[lang] || !SECTIONS.includes(section) || !q.message) return;
    await tg('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, ...view(lang, section) });
    return;
  }
  const m = u.message;
  if (!m || !m.chat || m.chat.type !== 'private') return; // risponde solo in chat privata
  const lang = langOf(m.from && m.from.language_code);
  const cmd = String(m.text || '').trim().split(/[\s@]/)[0].toLowerCase();
  if (cmd === '/help' || cmd === '/aiuto') return tg('sendMessage', { chat_id: m.chat.id, text: T[lang].help, reply_markup: keyboard(lang, 'welcome') });
  const c = COMMANDS[cmd];
  if (c) return tg('sendMessage', { chat_id: m.chat.id, ...view(c[0] === 'auto' ? lang : c[0], c[1]) });
  return tg('sendMessage', { chat_id: m.chat.id, text: T[lang].unknown, reply_markup: keyboard(lang, 'welcome') });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const got = (req.headers && req.headers['x-telegram-bot-api-secret-token']) || '';
  if (!process.env.TELEGRAM_BOT_TOKEN || !same(got, webhookSecret())) return res.status(401).json({ ok: false });
  try {
    const u = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    await handleUpdate(u);
  } catch (e) {
    console.error('[bot]', e.message);
  }
  return res.status(200).json({ ok: true });
}
