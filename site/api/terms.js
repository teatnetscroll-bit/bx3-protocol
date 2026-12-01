// Testi legali e versione corrente. Non usa il database: risponde anche se il registro è fermo.
//   GET /api/terms              -> { ok, version, hash, net, now, langs }            versione e impronta dei testi + ora del server
//   GET /api/terms?lang=it|en   -> in più { lang, terms, privacy }                   i testi interi in quella lingua
// "now" serve al sito per firmare con l'ora del server anche se l'orologio del dispositivo è sbagliato.
import { LEGAL, LEGAL_LANGS, TERMS_VERSION, TERMS_HASH, termsNetwork } from './_lib/legal.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false });
  let lang = '';
  try {
    lang = new URL(String(req.url || '/'), 'http://localhost').searchParams.get('lang') || '';
  } catch {
    lang = '';
  }
  const out = {
    ok: true,
    version: TERMS_VERSION,
    hash: TERMS_HASH,
    net: termsNetwork(),
    now: Math.floor(Date.now() / 1000),
    langs: LEGAL_LANGS
  };
  if (lang) {
    if (!LEGAL_LANGS.includes(lang)) return res.status(400).json({ ok: false, error: 'unknown language' });
    out.lang = lang;
    out.terms = LEGAL[lang].terms;
    out.privacy = LEGAL[lang].privacy;
  }
  return res.status(200).json(out);
}
