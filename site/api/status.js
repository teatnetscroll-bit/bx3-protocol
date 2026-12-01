// v27: stato della rete Solana per il pallino in alto nel sito.
//   GET /api/status -> { ok: true, state, net, lagSec, slotMs, tps, page, t }
//   state: "ok" (verde) | "slow" (giallo: rete rallentata) | "maintenance" | "down" (rosso) | "unknown" (grigio)
//
// Due fonti, si prende la peggiore:
//  1) il fornitore RPC del sito (SOLANA_RPC_URL): da quanti secondi è stato prodotto l'ultimo blocco definitivo
//     e quanto durano gli slot (di solito circa 0,4 secondi);
//  2) la pagina ufficiale status.solana.com: guasti e manutenzioni annunciati.
// La risposta resta in cache sulla rete di Vercel per 45 secondi: tanti visitatori, pochissime richieste all'RPC.
// Nessun dato dei visitatori: è solo una lettura pubblica della rete.

const NETWORK = process.env.NETWORK === 'mainnet' ? 'mainnet' : 'devnet';
const RPC =
  process.env.SOLANA_RPC_URL ||
  process.env.SOLANA_RPC_URL_BROWSER ||
  (NETWORK === 'mainnet' ? 'https://api.mainnet-beta.solana.com' : 'https://api.devnet.solana.com');
const STATUS_PAGE = process.env.SOLANA_STATUS_PAGE || 'https://status.solana.com/api/v2/summary.json';
const TIMEOUT_MS = 3500;

// Soglie (secondi / millisecondi). Un blocco "definitivo" è normalmente indietro di 13-20 secondi.
const LAG_SLOW = 45;
const LAG_DOWN = 120;
const SLOT_SLOW_MS = 750;

const RANK = { unknown: 0, ok: 0, slow: 1, maintenance: 2, down: 3 };
const worst = (a, b) => (RANK[b] > RANK[a] ? b : a);

async function getJson(url, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

async function rpc(method, params = []) {
  const j = await getJson(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  if (!j || j.error) throw new Error('rpc ' + method);
  return j.result;
}

// Lettura della rete dal nostro RPC.
export async function fromRpc(now = Date.now()) {
  const [slot, samples] = await Promise.all([
    rpc('getSlot', [{ commitment: 'finalized' }]),
    rpc('getRecentPerformanceSamples', [3])
  ]);
  let lagSec = null;
  try {
    const bt = await rpc('getBlockTime', [slot]);
    if (Number.isFinite(bt)) lagSec = Math.max(0, Math.round(now / 1000 - bt));
  } catch {
    lagSec = null; // blocco senza orario: si giudica solo dagli slot
  }
  let slotMs = null;
  let tps = null;
  const list = Array.isArray(samples) ? samples.filter((s) => s && Number(s.samplePeriodSecs) > 0) : [];
  if (list.length) {
    const recent = list.slice(0, 2);
    const secs = recent.reduce((a, s) => a + Number(s.samplePeriodSecs), 0);
    const slots = recent.reduce((a, s) => a + Number(s.numSlots || 0), 0);
    const txs = recent.reduce((a, s) => a + Number(s.numTransactions || 0), 0);
    slotMs = slots > 0 ? Math.round((secs * 1000) / slots) : Infinity;
    tps = Math.round(txs / secs);
  }
  let state = 'ok';
  if (lagSec !== null && lagSec > LAG_DOWN) state = 'down';
  else if (slotMs === Infinity) state = 'down';
  else if ((lagSec !== null && lagSec > LAG_SLOW) || (slotMs !== null && slotMs > SLOT_SLOW_MS)) state = 'slow';
  return { state, lagSec, slotMs: slotMs === Infinity ? null : slotMs, tps };
}

// Pagina ufficiale (formato Statuspage): componenti della rete principale (mainnet) e manutenzioni in corso.
export async function fromStatusPage() {
  const j = await getJson(STATUS_PAGE, { headers: { accept: 'application/json' } });
  const mine = new RegExp(NETWORK === 'mainnet' ? 'mainnet' : 'devnet', 'i');
  const comps = (Array.isArray(j && j.components) ? j.components : []).filter((c) => c && mine.test(String(c.name || '')));
  const st = comps.map((c) => String(c.status || ''));
  const maint = (Array.isArray(j && j.scheduled_maintenances) ? j.scheduled_maintenances : []).some(
    (m) => m && m.status === 'in_progress' && (!Array.isArray(m.components) || !m.components.length || m.components.some((c) => c && mine.test(String(c.name || ''))))
  );
  if (st.includes('major_outage')) return 'down';
  if (maint || st.includes('under_maintenance')) return 'maintenance';
  if (st.includes('partial_outage') || st.includes('degraded_performance')) return 'slow';
  return 'ok';
}

export function combine(rpcRes, pageState) {
  if (!rpcRes) return pageState && pageState !== 'ok' ? pageState : 'unknown'; // senza RPC non si dice "tutto ok"
  return pageState ? worst(rpcRes.state, pageState) : rpcRes.state;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ ok: false });
  }
  const [r, p] = await Promise.allSettled([fromRpc(), fromStatusPage()]);
  const rpcRes = r.status === 'fulfilled' ? r.value : null;
  const page = p.status === 'fulfilled' ? p.value : null;
  if (!rpcRes) console.error('[status] RPC non raggiungibile');
  const state = combine(rpcRes, page);
  // In cache sulla rete di Vercel (non nel browser): 45 s, poi si può ancora usare per 2 minuti mentre si aggiorna.
  res.setHeader('Cache-Control', state === 'unknown' ? 'public, max-age=0, s-maxage=15' : 'public, max-age=0, s-maxage=45, stale-while-revalidate=120');
  return res.status(200).json({
    ok: true,
    state,
    net: NETWORK,
    lagSec: rpcRes ? rpcRes.lagSec : null,
    slotMs: rpcRes ? rpcRes.slotMs : null,
    tps: rpcRes ? rpcRes.tps : null,
    page,
    t: Math.floor(Date.now() / 1000)
  });
}
