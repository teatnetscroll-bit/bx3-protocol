// Chiamate a Telegram (nessuna libreria esterna). Il token sta SOLO nella variabile TELEGRAM_BOT_TOKEN di Vercel.
import crypto from 'node:crypto';

export async function tg(method, body) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN mancante');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: ctrl.signal
    });
    const j = await r.json().catch(() => ({ ok: false, description: 'risposta non leggibile' }));
    if (!j.ok) console.error('[tg]', method, j.error_code || r.status, String(j.description || '').slice(0, 160));
    return j;
  } finally {
    clearTimeout(timer);
  }
}

// Confronto a tempo costante (per i segreti).
export const same = (a, b) =>
  crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

// Segreto che Telegram rimanda in ogni chiamata al webhook: ricavato dal token, così non serve un'altra variabile.
// Solo lettere, numeri, _ e - (regola di Telegram), massimo 256 caratteri.
export const webhookSecret = () =>
  crypto.createHmac('sha256', String(process.env.TELEGRAM_BOT_TOKEN || '')).update('bx3-webhook').digest('hex');
