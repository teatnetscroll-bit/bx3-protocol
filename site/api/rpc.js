// POST /api/rpc  ->  "porta" verso il fornitore RPC di Solana.
//
// Il sito (nel browser) parla con QUESTO indirizzo invece che direttamente col fornitore: la chiave del fornitore
// sta solo qui, nelle variabili di Vercel, e nel codice della pagina non compare mai.
//
// NON è un RPC aperto a tutti. Inoltra soltanto le poche operazioni di LETTURA che servono al sito, con parametri
// controllati: indirizzi validi, quantità limitate e, per getProgramAccounts, solo il nostro programma e solo
// l'elenco degli escrow di un venditore. Le transazioni le invia il wallet (Phantom) con il suo RPC: qui non passano.
// Controlla anche: richiesta dal nostro stesso sito (Origin), dimensione e numero di richieste per indirizzo IP.
//
// Variabili su Vercel (tutte facoltative):
//   SOLANA_RPC_URL_BROWSER  fornitore RPC usato da questa porta (consigliata: una chiave SOLO per il sito)
//   SOLANA_RPC_URL          altrimenti si usa questa (è quella che usa anche il server per verificare i pagamenti)
//                           altrimenti l'RPC pubblico di Solana per la rete scelta
//   RPC_ALLOWED_HOSTS       altri domini ammessi oltre a quello da cui arriva la richiesta (separati da virgola)
//   RPC_MAX_PER_MIN         richieste al minuto per indirizzo IP (predefinito 120)

const NETWORK = process.env.NETWORK === 'mainnet' ? 'mainnet' : 'devnet';
const PROGRAM_ID = process.env.PROGRAM_ID || '8inswnMZZe8GRJqyaqtS7m85A2SnE6cKWiVoM7p7atHz';
const UPSTREAM =
  process.env.SOLANA_RPC_URL_BROWSER ||
  process.env.SOLANA_RPC_URL ||
  (NETWORK === 'mainnet' ? 'https://api.mainnet-beta.solana.com' : 'https://api.devnet.solana.com');
const EXTRA_HOSTS = (process.env.RPC_ALLOWED_HOSTS || '')
  .split(/[\s,;]+/)
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);
const MAX_PER_MIN = parseInt(process.env.RPC_MAX_PER_MIN, 10) || 120;
const MAX_BODY = 4096; // byte, a richiesta decodificata
const MAX_BATCH = 5;
const STATE_SIZE = 113; // dimensione dello stato dell'escrow (contratto v2)

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const COMMITMENTS = ['processed', 'confirmed', 'finalized'];

const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
// `o` assente (anche null), oppure un oggetto che contiene solo chiavi ammesse (e un commitment valido)
const optsOk = (o, allowed) =>
  o === undefined || o === null ||
  (isObj(o) &&
    Object.keys(o).every((k) => allowed.includes(k)) &&
    (o.commitment === undefined || COMMITMENTS.includes(o.commitment)));

function memcmpOk(m) {
  return (
    isObj(m) &&
    Object.keys(m).every((k) => ['offset', 'bytes', 'encoding'].includes(k)) &&
    Number.isInteger(m.offset) && m.offset >= 0 && m.offset <= STATE_SIZE - 32 &&
    typeof m.bytes === 'string' && B58.test(m.bytes) &&
    (m.encoding === undefined || m.encoding === 'base58')
  );
}

// Operazioni ammesse e controllo dei parametri (con la forma che usa @solana/web3.js).
const RULES = {
  getLatestBlockhash: (p) => p.length <= 1 && optsOk(p[0], ['commitment', 'minContextSlot']),
  getBlockHeight: (p) => p.length <= 1 && optsOk(p[0], ['commitment', 'minContextSlot']),
  getMinimumBalanceForRentExemption: (p) =>
    p.length >= 1 && p.length <= 2 && Number.isInteger(p[0]) && p[0] >= 0 && p[0] <= 1024 && optsOk(p[1], ['commitment']),
  getAccountInfo: (p) =>
    p.length >= 1 && p.length <= 2 &&
    typeof p[0] === 'string' && B58.test(p[0]) &&
    optsOk(p[1], ['commitment', 'encoding', 'minContextSlot']) &&
    (!p[1] || p[1].encoding === undefined || p[1].encoding === 'base64'),
  getSignaturesForAddress: (p) =>
    p.length >= 1 && p.length <= 2 &&
    typeof p[0] === 'string' && B58.test(p[0]) &&
    optsOk(p[1], ['commitment', 'limit']) &&
    (!p[1] || p[1].limit === undefined || (Number.isInteger(p[1].limit) && p[1].limit >= 1 && p[1].limit <= 20)),
  getSignatureStatuses: (p) =>
    p.length >= 1 && p.length <= 2 &&
    Array.isArray(p[0]) && p[0].length >= 1 && p[0].length <= 5 &&
    p[0].every((s) => typeof s === 'string' && SIG.test(s)) &&
    (p[1] === undefined || p[1] === null ||
      (isObj(p[1]) &&
        Object.keys(p[1]).every((k) => k === 'searchTransactionHistory') &&
        (p[1].searchTransactionHistory === undefined || typeof p[1].searchTransactionHistory === 'boolean'))),
  // v40 (cassa POS): leggere UNA transazione già fatta, per controllare importo e destinatario dell'incasso.
  getTransaction: (p) =>
    p.length === 2 &&
    typeof p[0] === 'string' && SIG.test(p[0]) &&
    isObj(p[1]) &&
    Object.keys(p[1]).every((k) => ['commitment', 'encoding', 'maxSupportedTransactionVersion'].includes(k)) &&
    p[1].encoding === 'jsonParsed' &&
    p[1].maxSupportedTransactionVersion === 0 &&
    (p[1].commitment === undefined || p[1].commitment === 'confirmed' || p[1].commitment === 'finalized'),
  // Solo l'elenco degli escrow di un venditore: nostro programma + dimensione 113 + un filtro sul portafoglio.
  getProgramAccounts: (p) => {
    if (p.length !== 2 || p[0] !== PROGRAM_ID || !isObj(p[1])) return false;
    const o = p[1];
    if (!Object.keys(o).every((k) => ['commitment', 'encoding', 'filters'].includes(k))) return false;
    if (o.commitment !== undefined && !COMMITMENTS.includes(o.commitment)) return false;
    if (o.encoding !== undefined && o.encoding !== 'base64') return false;
    if (!Array.isArray(o.filters) || o.filters.length !== 2) return false;
    const sizes = o.filters.filter((x) => isObj(x) && Object.keys(x).length === 1 && x.dataSize === STATE_SIZE);
    const cmps = o.filters.filter((x) => isObj(x) && Object.keys(x).length === 1 && memcmpOk(x.memcmp));
    return sizes.length === 1 && cmps.length === 1;
  }
};

function validRequest(r) {
  if (!isObj(r) || r.jsonrpc !== '2.0') return false;
  const idOk = typeof r.id === 'number' ? Number.isFinite(r.id) : typeof r.id === 'string' && r.id.length <= 64;
  if (!idOk || typeof r.method !== 'string' || !Array.isArray(r.params)) return false;
  if (!Object.prototype.hasOwnProperty.call(RULES, r.method)) return false;
  return RULES[r.method](r.params) === true;
}

function fail(res, status, code, message) {
  return res.status(status).json({ jsonrpc: '2.0', id: null, error: { code, message } });
}

// Frequenza: finestra di un minuto per indirizzo IP (in memoria dell'istanza: è una difesa di base,
// la protezione vera è la regola del Firewall di Vercel).
const hits = new Map(); // ip -> { t, n }
function tooMany(ip) {
  const now = Date.now();
  let h = hits.get(ip);
  if (!h || now - h.t > 60000) {
    h = { t: now, n: 0 };
    hits.set(ip, h);
  }
  h.n++;
  if (hits.size > 5000) hits.clear();
  return h.n > MAX_PER_MIN;
}

// La richiesta deve arrivare dalla nostra stessa pagina. (Un programma può falsificare l'intestazione:
// non è una protezione completa, ferma chi usa la porta da un altro sito.)
function sameSite(req) {
  const origin = String((req.headers && req.headers.origin) || '');
  if (!origin) return false;
  try {
    const host = new URL(origin).host.toLowerCase();
    return host === String((req.headers && req.headers.host) || '').toLowerCase() || EXTRA_HOSTS.includes(host);
  } catch {
    return false;
  }
}

// Della risposta del fornitore si rimandano al sito solo jsonrpc, id e result/error (messaggio accorciato).
function cleanItem(j) {
  if (!isObj(j)) return null;
  const out = { jsonrpc: '2.0', id: j.id };
  if (j.error !== undefined) {
    out.error = {
      code: Number(j.error && j.error.code) || -32603,
      message: String((j.error && j.error.message) || 'error').slice(0, 300)
    };
  } else {
    out.result = j.result;
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') return fail(res, 405, -32600, 'method not allowed');
  if (!sameSite(req)) return fail(res, 403, -32600, 'forbidden');

  const ip = String((req.headers && req.headers['x-forwarded-for']) || (req.socket && req.socket.remoteAddress) || 'unknown')
    .split(',')[0]
    .trim();
  if (tooMany(ip)) {
    res.setHeader('Retry-After', '10');
    return fail(res, 429, -32005, 'too many requests');
  }

  let body = req.body;
  try {
    if (typeof body === 'string') body = JSON.parse(body);
  } catch {
    return fail(res, 400, -32700, 'parse error');
  }
  let size = 0;
  try {
    size = JSON.stringify(body).length;
  } catch {
    return fail(res, 400, -32600, 'invalid request');
  }
  if (size > MAX_BODY) return fail(res, 413, -32600, 'request too large');

  const batch = Array.isArray(body);
  const list = batch ? body : [body];
  if (list.length < 1 || list.length > MAX_BATCH || !list.every(validRequest)) {
    return fail(res, 400, -32601, 'method or parameters not allowed');
  }
  const forward = list.map((r) => ({ jsonrpc: '2.0', id: r.id, method: r.method, params: r.params }));

  let upstream;
  try {
    upstream = await fetch(UPSTREAM, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch ? forward : forward[0]),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    console.error('[rpc] provider unreachable'); // senza dettagli: potrebbero contenere l'indirizzo con la chiave
    return fail(res, 502, -32603, 'upstream unavailable');
  }
  if (upstream.status === 429) {
    res.setHeader('Retry-After', '2'); // web3.js aspetta e riprova da solo
    return fail(res, 429, -32005, 'rate limited');
  }
  if (!upstream.ok) return fail(res, 502, -32603, 'upstream error');

  let parsed;
  try {
    parsed = JSON.parse(await upstream.text());
  } catch {
    return fail(res, 502, -32603, 'bad upstream response');
  }
  const out = batch ? (Array.isArray(parsed) ? parsed.map(cleanItem) : null) : cleanItem(parsed);
  if (batch ? !out || out.some((x) => x === null) : out === null) return fail(res, 502, -32603, 'bad upstream response');
  return res.status(200).json(out);
}
