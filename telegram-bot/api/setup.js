// Collega il bot a Telegram (da aprire UNA volta dopo la pubblicazione, e dopo ogni cambio di token o di indirizzo):
//   https://<il-tuo-progetto>.vercel.app/api/setup?key=<CRON_SECRET>
// Imposta: indirizzo del webhook (con segreto), comandi in italiano e inglese, descrizioni del bot.
import { tg, same, webhookSecret } from '../lib/tg.js';

const CMDS = {
  it: [['start', 'Menu principale'], ['come', 'Come funziona'], ['perchi', 'Per chi è'], ['guida', 'Guida in 5 passi'], ['faq', 'Domande frequenti'], ['english', 'English']],
  en: [['start', 'Main menu'], ['how', 'How it works'], ['who', "Who it's for"], ['guide', '5-step guide'], ['faq', 'FAQ'], ['italiano', 'Italiano']]
};
const DESC = {
  it: ['Vendi file digitali con un link e fatti pagare in modo sicuro: il file si sblocca solo dopo il pagamento. Commissione 0,01. Premi Avvia per scoprire come funziona.', 'Vendi file digitali con un link. Pagamento sicuro su Solana.'],
  en: ['Sell digital files with a link and get paid safely: the file unlocks only after payment. 0.01 fee. Tap Start to see how it works.', 'Sell digital files with a link. Safe payment on Solana.']
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  const url = new URL(String(req.url || '/'), 'http://localhost');
  if (!secret || !same(url.searchParams.get('key') || '', secret)) return res.status(401).json({ ok: false });
  if (!process.env.TELEGRAM_BOT_TOKEN) return res.status(503).json({ ok: false, error: 'TELEGRAM_BOT_TOKEN mancante' });
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const out = {};
  const w = await tg('setWebhook', {
    url: 'https://' + host + '/api/telegram',
    secret_token: webhookSecret(),
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true
  });
  out.webhook = !!w.ok;
  for (const lang of ['it', 'en']) {
    const commands = CMDS[lang].map(([command, description]) => ({ command, description }));
    out['commands_' + lang] = !!(await tg('setMyCommands', lang === 'en' ? { commands } : { commands, language_code: lang })).ok;
    const d = lang === 'en' ? {} : { language_code: lang };
    out['description_' + lang] = !!(await tg('setMyDescription', { description: DESC[lang][0], ...d })).ok;
    out['short_' + lang] = !!(await tg('setMyShortDescription', { short_description: DESC[lang][1], ...d })).ok;
  }
  const me = await tg('getMe', {});
  out.bot = me.ok ? '@' + me.result.username : null;
  out.ok = Object.values(out).every((v) => v !== false);
  return res.status(out.ok ? 200 : 502).json(out);
}
