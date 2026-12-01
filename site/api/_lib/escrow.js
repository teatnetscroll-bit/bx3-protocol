// Verifica on-chain dello stato dell'escrow (lettura via JSON-RPC, nessuna dipendenza).
import crypto from 'node:crypto';
import { httpError } from './token.js';

const PROGRAM_ID = process.env.PROGRAM_ID || '8inswnMZZe8GRJqyaqtS7m85A2SnE6cKWiVoM7p7atHz';
const RPC =
  process.env.SOLANA_RPC_URL ||
  (process.env.NETWORK === 'mainnet'
    ? 'https://api.mainnet-beta.solana.com'
    : 'https://api.devnet.solana.com');

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{60,100}$/;
const cache = new Map(); // piccola cache per non martellare l'RPC a ogni pagina

// Chiamata JSON-RPC in sola lettura. Errori di rete o dell'RPC -> 502.
async function rpcCall(method, params) {
  const r = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw httpError(502, 'chain unavailable');
  const j = await r.json();
  if (j.error) throw httpError(502, 'chain unavailable');
  return j.result;
}

export async function fetchEscrowData(escrowState) {
  if (!B58.test(escrowState || '')) throw httpError(400, 'invalid escrow');

  const hit = cache.get(escrowState);
  if (hit && Date.now() - hit.t < 4000) return hit.data;

  const r = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getAccountInfo',
      params: [escrowState, { encoding: 'base64', commitment: 'confirmed' }]
    }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw httpError(502, 'chain unavailable');
  const j = await r.json();
  if (j.error) throw httpError(502, 'chain unavailable');

  const v = j.result && j.result.value;
  // Account chiuso (rilascio o rimborso) o mai esistito -> niente streaming.
  if (!v) throw httpError(403, 'escrow not open');
  if (v.owner !== PROGRAM_ID) throw httpError(403, 'invalid escrow');

  const data = Buffer.from(v.data[0], 'base64');
  // Chiunque può creare un account "di proprietà" del programma senza chiamare init_escrow:
  // un account vuoto (tutti zeri) NON è un escrow valido.
  if (data.length < 113 || data.every((b) => b === 0)) {
    throw httpError(403, 'escrow not initialized');
  }

  cache.set(escrowState, { t: Date.now(), data });
  if (cache.size > 200) cache.clear();
  return data;
}

// Controllo ESATTO dello stato dell'escrow, secondo il layout del programma (113 byte):
//   [0] flag=1 | [1..33] payer | [33..65] recipient | [65..97] mint | [97..105] importo netto u64 LE | [105..113] unlock i64 LE
// Impedisce: pagare con un token finto, pagare un importo minore, pagare un altro destinatario,
// riusare un escrow vecchio.
const NETWORK = process.env.NETWORK === 'mainnet' ? 'mainnet' : 'devnet';
const MINTS = {
  devnet: {
    EURC: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr',
    USDC: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
  },
  mainnet: {
    EURC: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr',
    USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  }
};
export const ESCROW_DURATION = 900; // deve coincidere con ESCROW_DURATION_SECONDS del contratto
// Oltre questa età (rimborso on-chain 90s + margine) l'anteprima non viene più concessa; l'escrow resta valido:
// con lo sblocco legato al file un escrow vecchio non può servire per altri file, e chi ha ricaricato la pagina
// deve poter comunque verificare e rilasciare.
export const PREVIEW_MAX_AGE = 120;

const ALPHA = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58decode32(str) {
  let n = 0n;
  for (const c of String(str)) {
    const i = ALPHA.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  let lead = 0;
  for (const c of String(str)) { if (c === '1') lead++; else break; }
  const buf = Buffer.concat([Buffer.alloc(lead), Buffer.from(hex === '00' ? '' : hex, 'hex')]);
  return buf.length === 32 ? buf : null;
}

export function b58encode(buf) {
  const bytes = Buffer.from(buf);
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) { out = ALPHA[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b === 0) out = '1' + out; else break; }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Escrow LEGATO AL FILE.
// L'indirizzo dello stato non è casuale: è derivato da (wallet acquirente, seme del deal) come fa
// PublicKey.createWithSeed di web3.js = SHA-256(base || seme || programId). Il contratto non cambia
// (non richiede che lo stato sia una chiave a sé). Così un pagamento vale per UN solo file:
// lo stesso escrow non può sbloccare un altro deal, nemmeno dello stesso venditore e allo stesso prezzo.
// ---------------------------------------------------------------------------------------------
export function createWithSeed(baseBytes, seed, ownerBytes) {
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from(baseBytes), Buffer.from(seed, 'utf8'), Buffer.from(ownerBytes)]))
    .digest();
}

// Seme (massimo 32 byte): id del deal + inizio dell'impronta del file. Lo calcola il server e lo
// passa al client, che lo usa per creare l'account; l'id lo genera il server, il client non lo sceglie.
export function dealSeed(deal) {
  return `bx3:${deal.id}:${String(deal.h || '').slice(0, 16)}`.slice(0, 32);
}

// Indirizzo (base58) dello stato dell'escrow dell'acquirente `payer` (byte o base58) per questo deal.
export function dealStateAddress(payer, deal) {
  const base = Buffer.isBuffer(payer) ? payer : b58decode32(payer);
  const program = b58decode32(PROGRAM_ID);
  if (!base || base.length !== 32 || !program) throw httpError(400, 'invalid buyer');
  return b58encode(createWithSeed(base, dealSeed(deal), program));
}

export function assertEscrowBoundToDeal(data, escrowState, deal) {
  if (dealStateAddress(data.subarray(1, 33), deal) !== escrowState) throw httpError(403, 'escrow not for this deal');
}

// Quando è stato creato l'escrow (secondi unix), dal timestamp di sblocco salvato nello stato.
export function escrowCreatedAt(data) {
  return Number(data.readBigInt64LE(105)) - ESCROW_DURATION;
}

export function assertEscrowMatchesDeal(data, deal, nowSec = Math.floor(Date.now() / 1000)) {
  if (data.length < 113 || data[0] !== 1) throw httpError(403, 'escrow not initialized');

  const recipient = b58decode32(deal.w);
  if (!recipient || !data.subarray(33, 65).equals(recipient)) throw httpError(403, 'recipient mismatch');

  const mintB58 = MINTS[NETWORK][deal.tok];
  const mint = mintB58 && b58decode32(mintB58);
  if (!mint || !data.subarray(65, 97).equals(mint)) throw httpError(403, 'token mismatch');

  const net = BigInt(Math.round(parseFloat(deal.amt) * 1_000_000));
  if (data.readBigUInt64LE(97) !== net) throw httpError(403, 'amount mismatch');

  const created = Number(data.readBigInt64LE(105)) - ESCROW_DURATION;
  if (created - nowSec > 60) throw httpError(403, 'escrow invalid time');
}

// ---------------------------------------------------------------------------------------------
// Prova di pagamento = rilascio riuscito di QUELLO escrow.
// Account della release (vedi lib.rs): [caller, PAYER, STATO, vault, recipient_token, protocol_token, pda, token_program].
// L'escrow deve stare ESATTAMENTE nella posizione dello STATO: il programma ignora gli account in più, quindi
// un semplice "è citato" accetterebbe come prova il rilascio di un altro escrow che nomina quello pagato
// come account di troppo, mentre quello vero viene annullato e rimborsato.
// ---------------------------------------------------------------------------------------------
const RELEASE_PAYER_INDEX = 1;
const RELEASE_STATE_INDEX = 2;
const RELEASE_MIN_ACCOUNTS = 8;

// Istruzioni "release" riuscite del nostro programma dentro una transazione: [{ state, payer }].
// data in base58: il byte 0x01 si scrive "2" (release), 0x02 si scrive "3" (cancel, che non conta).
function releasesIn(tx) {
  if (!tx || !tx.meta || tx.meta.err !== null) return [];
  const ixs = (tx.transaction && tx.transaction.message && tx.transaction.message.instructions) || [];
  return ixs
    .filter(
      (ix) =>
        ix.programId === PROGRAM_ID &&
        ix.data === '2' &&
        Array.isArray(ix.accounts) &&
        ix.accounts.length >= RELEASE_MIN_ACCOUNTS
    )
    .map((ix) => ({ state: ix.accounts[RELEASE_STATE_INDEX], payer: ix.accounts[RELEASE_PAYER_INDEX] }));
}

const TX_OPTS = { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 };

// Verifica che `signature` sia una tx riuscita che ha eseguito "release_tokens" su QUESTO escrow.
export async function assertReleaseTx(signature, escrowState) {
  if (!SIG_RE.test(signature || '')) throw httpError(400, 'invalid signature');

  let tx = null;
  for (let i = 0; i < 4 && !tx; i++) {
    tx = await rpcCall('getTransaction', [signature, TX_OPTS]);
    if (!tx && i < 3) await new Promise((res) => setTimeout(res, 1000));
  }
  if (!releasesIn(tx).some((r) => r.state === escrowState)) throw httpError(403, 'release not confirmed');
}

// Istruzioni "init_escrow" riuscite del nostro programma dentro una transazione: [stato].
// Il dato è 0x00 + importo (u64): in base58 il primo byte 0x00 si scrive "1". Account:
// [payer, payer_token, recipient, STATO, vault, token_program].
function initsIn(tx) {
  if (!tx || !tx.meta || tx.meta.err !== null) return [];
  const ixs = (tx.transaction && tx.transaction.message && tx.transaction.message.instructions) || [];
  return ixs
    .filter(
      (ix) =>
        ix.programId === PROGRAM_ID &&
        typeof ix.data === 'string' &&
        ix.data.startsWith('1') &&
        Array.isArray(ix.accounts) &&
        ix.accounts.length >= 6
    )
    .map((ix) => ix.accounts[3]);
}

// Recupero dell'acquisto (senza il codice di sblocco): cerca sulla chain il rilascio dell'escrow
// `escrowState` fatto dall'acquirente `buyer`. Lo stato è già chiuso, ma le transazioni che lo hanno
// toccato restano nella cronologia. Restituisce { signature, blockTime, createdAt }:
//  - blockTime = quando è avvenuto il rilascio;
//  - createdAt = quando è stato PAGATO (la creazione dell'escrow che precede quel rilascio), oppure null se
//    nella cronologia non si vede. Serve per le scadenze: conta il momento del pagamento, non del rilascio
//    (l'acquirente può rilasciare dopo un po', o il venditore incassare più tardi).
export async function findRelease(escrowState, buyer) {
  const sigs = await rpcCall('getSignaturesForAddress', [escrowState, { limit: 10, commitment: 'confirmed' }]);
  const candidates = (Array.isArray(sigs) ? sigs : [])
    .filter((s) => s && s.err === null && typeof s.signature === 'string' && SIG_RE.test(s.signature))
    .slice(0, 5); // dalla più recente: il rilascio viene dopo la creazione
  let release = null;
  for (const s of candidates) {
    const tx = await rpcCall('getTransaction', [s.signature, TX_OPTS]);
    const when = Number(tx && tx.blockTime) || Number(s.blockTime) || 0;
    if (!release) {
      if (releasesIn(tx).some((r) => r.state === escrowState && r.payer === buyer)) {
        release = { signature: s.signature, blockTime: when || Math.floor(Date.now() / 1000), createdAt: null };
      }
    } else if (initsIn(tx).includes(escrowState)) {
      release.createdAt = when || null; // la prima creazione PRECEDENTE a quel rilascio
      break;
    }
  }
  if (!release) throw httpError(404, 'no payment found');
  return release;
}
