// Test di sicurezza del sito (v55): attacchi del compratore e del venditore truffatore, simulati IN LOCALE.
// Nessuna rete e nessuna transazione vera: Solana (RPC) e Google Drive sono finti, in memoria.
// Si controlla cosa risponde il NOSTRO server. Avvio: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

process.env.NETWORK = 'mainnet';
process.env.VAULT_SECRET = 'v'.repeat(48);
process.env.STREAM_SECRET = 's'.repeat(48);
delete process.env.SOLANA_RPC_URL;
delete process.env.ALLOW_SANDBOX;
delete process.env.ALLOW_EXECUTABLES;
delete process.env.PREVIEW_PAGE_PERCENT;
delete process.env.MAX_VIEWABLE_PAGES;

const escrow = await import('../site/api/_lib/escrow.js');
const { vaultKeys } = await import('../site/api/_lib/keys.js');
const { issueToken } = await import('../site/api/_lib/token.js');
const { sanitizeName, stripBidi } = await import('../site/api/_lib/drive.js');
const { scanFile } = await import('../site/api/_lib/scan.js');
const decryptMod = await import('../site/api/decrypt.js');
const streamMod = await import('../site/api/stream.js');
const download = (await import('../site/api/download.js')).default;
const decrypt = decryptMod.default;
const stream = streamMod.default;

const PROGRAM_ID = '8inswnMZZe8GRJqyaqtS7m85A2SnE6cKWiVoM7p7atHz';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const EURC = 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const FEE_WALLET = 'GsgEoi88RCwViWuWzny7j5DCNLsPv5qwAVroeBKHb2aG';
const RPC = 'https://api.mainnet-beta.solana.com';
const now = () => Math.floor(Date.now() / 1000);
const rnd = () => escrow.b58encode(crypto.randomBytes(32));
const rndSig = () => escrow.b58encode(crypto.randomBytes(64));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function wallet() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(12);
  return { pub: escrow.b58encode(raw), sign: (m) => crypto.sign(null, Buffer.from(m, 'utf8'), privateKey).toString('hex') };
}
const seller = wallet();

// ------------------------------------------------------------------ il file in vendita, su un "Drive" finto
const FILE = Buffer.from('BX3-TEST-SECRET-' + 'x'.repeat(5000));
const deal = {
  id: '424242', w: seller.pub, amt: '25.00', tok: 'EURC', desc: 'Guida', prev: '-',
  u: 'https://drive.google.com/file/d/AbCdEfGhIjKlMnOp1234/view',
  h: crypto.createHash('sha256').update(FILE).digest('hex'), sz: FILE.length, k: 'other',
  mime: 'application/octet-stream', fn: 'guida.bin', fp: false, fl: [], iat: now() - 3600, exp: 0
};
function seal(d) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', vaultKeys()[0], iv);
  const ct = Buffer.concat([c.update(JSON.stringify(d), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('hex');
}
const bx3 = seal(deal);

// ------------------------------------------------------------------ Solana finta
const chain = { accounts: new Map(), sigsFor: new Map(), txs: new Map() };
function stateData({ payer, recipient, units, createdAt, mint = EURC }) {
  const d = Buffer.alloc(113);
  d[0] = 1;
  escrow.b58decode32(payer).copy(d, 1);
  escrow.b58decode32(recipient).copy(d, 33);
  escrow.b58decode32(mint).copy(d, 65);
  d.writeBigUInt64LE(BigInt(units), 97);
  d.writeBigInt64LE(BigInt(createdAt + 900), 105);
  return d;
}
const openEscrow = (state, f) =>
  chain.accounts.set(state, { owner: PROGRAM_ID, data: [stateData(f).toString('base64'), 'base64'], lamports: 1800000 });
const closeEscrow = (state) => chain.accounts.delete(state);
function addSig(addr, signature, blockTime) {
  const l = chain.sigsFor.get(addr) || [];
  l.unshift({ signature, err: null, blockTime, slot: 1 });
  chain.sigsFor.set(addr, l);
}

// Transazione di rilascio come la restituisce l'RPC (jsonParsed), con la forma del sito:
// [crea conto token venditore, crea conto token commissione, RELEASE]. `units` = quanto arriva al destinatario.
// Il conto che riceve è l'ATA di `recipientOwner` (come fa il sito), salvo `destAddr` (un conto qualsiasi).
function releaseTx({ caller, payer, state, recipientOwner, units, mint = EURC, newDest = false, extra = [], destAddr = '' }) {
  const vault = rnd(), feeAta = rnd(), pda = rnd();
  const dest = destAddr || escrow.ataAddress(recipientOwner, mint);
  const keys = [caller, dest, feeAta, state, vault, pda, TOKEN, PROGRAM_ID];
  if (payer !== caller) keys.push(payer);
  const at = (k) => keys.indexOf(k);
  const release = { programId: PROGRAM_ID, accounts: [caller, payer, state, vault, dest, feeAta, pda, TOKEN], data: '2', stackHeight: null };
  const ata = (a) => ({ program: 'spl-associated-token-account', programId: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', parsed: { type: 'createIdempotent', info: { account: a } }, stackHeight: null });
  const pre = [
    { accountIndex: at(vault), mint, owner: pda, programId: TOKEN, uiTokenAmount: { amount: String(BigInt(units) + 10000n), decimals: 6 } },
    { accountIndex: at(feeAta), mint, owner: FEE_WALLET, programId: TOKEN, uiTokenAmount: { amount: '0', decimals: 6 } }
  ];
  if (!newDest) pre.push({ accountIndex: at(dest), mint, owner: recipientOwner, programId: TOKEN, uiTokenAmount: { amount: '0', decimals: 6 } });
  return {
    blockTime: now() - 20,
    meta: {
      err: null,
      innerInstructions: [
        ...(newDest ? [{ index: 0, instructions: [{ program: 'system', programId: '11111111111111111111111111111111', parsed: { type: 'createAccount', info: {} }, stackHeight: 2 }] }] : []),
        {
          index: 2,
          instructions: [
            { program: 'spl-token', programId: TOKEN, parsed: { type: 'transfer', info: { source: vault, destination: dest, authority: pda, amount: String(units) } }, stackHeight: 2 },
            { program: 'spl-token', programId: TOKEN, parsed: { type: 'transfer', info: { source: vault, destination: feeAta, authority: pda, amount: '10000' } }, stackHeight: 2 },
            { program: 'spl-token', programId: TOKEN, parsed: { type: 'closeAccount', info: { account: vault, destination: payer, owner: pda } }, stackHeight: 2 }
          ]
        },
        ...extra
      ],
      preTokenBalances: pre,
      postTokenBalances: [
        { accountIndex: at(dest), mint, owner: recipientOwner, programId: TOKEN, uiTokenAmount: { amount: String(units), decimals: 6 } },
        { accountIndex: at(feeAta), mint, owner: FEE_WALLET, programId: TOKEN, uiTokenAmount: { amount: '10000', decimals: 6 } }
      ]
    },
    transaction: {
      message: {
        accountKeys: keys.map((pubkey) => ({ pubkey, signer: pubkey === caller, writable: true, source: 'transaction' })),
        instructions: [ata(dest), ata(feeAta), release]
      }
    },
    _keys: { vault, dest, feeAta, pda }
  };
}
// Alcuni nodi RPC non indicano il proprietario nei saldi token: il server lo deve leggere dal conto.
function withoutOwners(tx) {
  for (const b of [...tx.meta.preTokenBalances, ...tx.meta.postTokenBalances]) delete b.owner;
  return tx;
}

function initTx({ payer, state, recipient }) {
  return {
    blockTime: now() - 60,
    meta: { err: null, innerInstructions: [], preTokenBalances: [], postTokenBalances: [] },
    transaction: { message: { accountKeys: [], instructions: [{ programId: PROGRAM_ID, accounts: [payer, rnd(), recipient, state, rnd(), TOKEN], data: '1' + 'x'.repeat(11) }] } }
  };
}

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://drive.usercontent.google.com/download')) {
    return new Response(FILE, { status: 200, headers: { 'content-type': 'application/octet-stream', 'content-length': String(FILE.length), 'content-disposition': 'attachment; filename="guida.bin"' } });
  }
  if (u === RPC) {
    const { method, params } = JSON.parse(opts.body);
    let result = null;
    if (method === 'getAccountInfo') {
      const a = chain.accounts.get(params[0]);
      result = { context: { slot: 1 }, value: a ? { ...a, executable: false, rentEpoch: 0, space: 113 } : null };
    } else if (method === 'getSignaturesForAddress') {
      result = (chain.sigsFor.get(params[0]) || []).slice(0, (params[1] && params[1].limit) || 1000);
    } else if (method === 'getTransaction') {
      result = chain.txs.get(params[0]) || null;
    }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }), { status: 200 });
  }
  throw new Error('rete non prevista nel test: ' + u);
};

class Res extends EventEmitter {
  constructor() { super(); this.code = 200; this.chunks = []; this.headers = {}; this.headersSent = false; this.destroyed = false; this.ended = false; }
  status(c) { this.code = c; return this; }
  setHeader(k, v) { this.headers[k.toLowerCase()] = v; }
  json(o) { this.body = o; this.headersSent = this.ended = true; return this; }
  write(c) { this.headersSent = true; this.chunks.push(Buffer.from(c)); return true; }
  end(c) { if (c) this.chunks.push(Buffer.from(c)); this.headersSent = this.ended = true; return this; }
  destroy() { this.destroyed = true; this.emit('close'); return this; }
}
async function post(body) {
  const res = new Res();
  await decrypt({ method: 'POST', body, headers: {} }, res);
  return { code: res.code, body: res.body || {} };
}
async function get(handler, query) {
  const res = new Res();
  await handler({ method: 'GET', query, headers: {} }, res);
  return { code: res.code, body: res.body || {}, bytes: Buffer.concat(res.chunks), ok: res.ended && !res.destroyed };
}
// true se con il link consegnato arrivano DAVVERO i byte del file venduto
async function gotFile(r) {
  if (r.code !== 200 || !r.body.downloadUrl) return false;
  const t = new URL(r.body.downloadUrl, 'https://bx3.space').searchParams.get('t');
  const d = await get(download, { t });
  return d.ok && d.bytes.equals(FILE);
}
async function unlockLegit(w) {
  const state = escrow.dealStateAddress(w.pub, deal);
  openEscrow(state, { payer: w.pub, recipient: seller.pub, units: 25000000, createdAt: now() - 5 });
  const ts = now();
  const u = await post({ action: 'unlock', bx3, escrowState: state, ts, sig: w.sign(`BX3-unlock:${state}:${ts}`) });
  assert.equal(u.code, 200, 'lo sblocco onesto deve funzionare');
  return { state, ...u.body };
}
async function recover(w, state) {
  const ts = now();
  return post({ action: 'download', bx3, buyer: w.pub, ts, sig: w.sign(`BX3-recover:${state}:${ts}`) });
}

// =================================================================== COMPRATORE TRUFFATORE
test('A. «Recupera» con un escrow creato e rilasciato a sé stesso (0,10) NON dà il file', async () => {
  const thief = wallet(), thief2 = wallet();
  const state = escrow.dealStateAddress(thief.pub, deal);
  const sI = rndSig(), sR = rndSig();
  chain.txs.set(sI, initTx({ payer: thief.pub, state, recipient: thief2.pub }));
  chain.txs.set(sR, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: thief2.pub, units: 100000 }));
  addSig(state, sI, now() - 60);
  addSig(state, sR, now() - 30);
  const r = await recover(thief, state);
  assert.equal(r.code, 404);
  assert.equal(await gotFile(r), false);
});

test('A2. «Recupera» con rilascio al venditore ma di soli 0,10 NON dà il file', async () => {
  const thief = wallet();
  const state = escrow.dealStateAddress(thief.pub, deal);
  const sR = rndSig();
  chain.txs.set(sR, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: seller.pub, units: 100000 }));
  addSig(state, sR, now() - 30);
  assert.equal((await recover(thief, state)).code, 404);
});

test('A3. «Recupera» con 25 pagati al venditore ma in USDC invece di EURC NON dà il file', async () => {
  const thief = wallet();
  const state = escrow.dealStateAddress(thief.pub, deal);
  const sR = rndSig();
  chain.txs.set(sR, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: seller.pub, units: 25000000, mint: USDC }));
  addSig(state, sR, now() - 30);
  assert.equal((await recover(thief, state)).code, 404);
});

test('B. Paga, prende il codice di sblocco, annulla, ricrea lo stesso escrow a sé stesso: niente file, niente anteprima', async () => {
  const thief = wallet();
  const { state, dlToken, streamToken } = await unlockLegit(thief);
  closeEscrow(state); // rimborso
  openEscrow(state, { payer: thief.pub, recipient: thief.pub, units: 100000, createdAt: now() }); // ricreato
  await sleep(4200); // la piccola cache del server sullo stato dell'escrow dura 4 secondi
  const m = await get(stream, { token: streamToken, meta: '1' });
  assert.equal(m.code, 403, 'anteprima chiusa dopo il rimborso');

  closeEscrow(state);
  const fake = rndSig();
  chain.txs.set(fake, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: thief.pub, units: 100000 }));
  const r = await post({ action: 'download', dlToken, signature: fake });
  assert.equal(r.code, 403);
  assert.equal(await gotFile(r), false);

  const low = rndSig();
  chain.txs.set(low, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: seller.pub, units: 100000 }));
  assert.equal((await post({ action: 'download', dlToken, signature: low })).code, 403);
});

test('B2. Un rilascio onesto di UN ALTRO escrow nella stessa transazione non vale come prova', async () => {
  const thief = wallet();
  const { state, dlToken } = await unlockLegit(thief);
  closeEscrow(state);
  const sellerAta = escrow.ataAddress(seller.pub, EURC);
  for (const fakeTo of [thief.pub, seller.pub]) {
    // rilascio finto (0,10) del SUO escrow + rilascio onesto (25 al venditore) di un altro escrow, insieme
    const tx = releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: fakeTo, units: 100000 });
    const other = rnd(), v2 = rnd();
    tx.transaction.message.instructions.push({ programId: PROGRAM_ID, accounts: [thief.pub, thief.pub, other, v2, sellerAta, tx._keys.feeAta, rnd(), TOKEN], data: '2' });
    tx.meta.innerInstructions.push({ index: 3, instructions: [{ program: 'spl-token', programId: TOKEN, parsed: { type: 'transfer', info: { source: v2, destination: sellerAta, authority: rnd(), amount: '25000000' } } }] });
    const sig = rndSig();
    chain.txs.set(sig, tx);
    assert.equal((await post({ action: 'download', dlToken, signature: sig })).code, 403, 'finto verso ' + (fakeTo === seller.pub ? 'venditore' : 'sé stesso'));
  }
});

test('B3. Un codice di sblocco di prima della correzione (senza dati di pagamento) non scarica: si usa «Recupera»', async () => {
  const thief = wallet();
  const state = escrow.dealStateAddress(thief.pub, deal);
  const old = issueToken({
    secretUrl: deal.u, escrowState: state, label: 'x', ttlSec: 600, purpose: 'dl',
    extra: { h: deal.h, sz: deal.sz, k: deal.k, mime: deal.mime, fp: false, fn: deal.fn }
  });
  const fake = rndSig();
  chain.txs.set(fake, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: thief.pub, units: 100000 }));
  const r = await post({ action: 'download', dlToken: old, signature: fake });
  assert.equal(r.code, 401);
  assert.equal(r.body.error, 'invalid token');
});

// =================================================================== COMPRATORE ONESTO (non deve rompersi nulla)
test('C. Compratore onesto: anteprima, rilascio, download e recupero funzionano', async () => {
  const buyer = wallet();
  const { state, dlToken, streamToken } = await unlockLegit(buyer);
  const m = await get(stream, { token: streamToken, meta: '1' });
  assert.equal(m.code, 200);
  closeEscrow(state);
  const sI = rndSig(), sR = rndSig();
  chain.txs.set(sI, initTx({ payer: buyer.pub, state, recipient: seller.pub }));
  chain.txs.set(sR, releaseTx({ caller: buyer.pub, payer: buyer.pub, state, recipientOwner: seller.pub, units: 25000000, newDest: true }));
  addSig(state, sI, now() - 60);
  addSig(state, sR, now() - 20);
  assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sR })), true, 'download dopo il rilascio');
  assert.equal(await gotFile(await recover(buyer, state)), true, 'recupero dopo il rilascio');
});

test('C2. Il venditore incassa da solo dopo 15 minuti: il compratore recupera il file', async () => {
  const buyer = wallet();
  const state = escrow.dealStateAddress(buyer.pub, deal);
  const sI = rndSig(), sR = rndSig();
  chain.txs.set(sI, initTx({ payer: buyer.pub, state, recipient: seller.pub }));
  chain.txs.set(sR, releaseTx({ caller: seller.pub, payer: buyer.pub, state, recipientOwner: seller.pub, units: 25000000 }));
  addSig(state, sI, now() - 1200);
  addSig(state, sR, now() - 200);
  assert.equal(await gotFile(await recover(buyer, state)), true);
});

test('C3. Chi paga più del prezzo (token in più nel vault) riceve comunque il file', async () => {
  const buyer = wallet();
  const { state, dlToken } = await unlockLegit(buyer);
  closeEscrow(state);
  const sR = rndSig();
  chain.txs.set(sR, releaseTx({ caller: buyer.pub, payer: buyer.pub, state, recipientOwner: seller.pub, units: 26000000 }));
  assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sR })), true);
});

test('C4. Nodo RPC senza proprietario nei saldi: conta l\'indirizzo ATA (onesto sì, truffatore no)', async () => {
  const buyer = wallet();
  const { state, dlToken } = await unlockLegit(buyer);
  closeEscrow(state);
  const sG = rndSig();
  chain.txs.set(sG, withoutOwners(releaseTx({ caller: buyer.pub, payer: buyer.pub, state, recipientOwner: seller.pub, units: 25000000 })));
  assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sG })), true);

  const thief = wallet();
  const t = await unlockLegit(thief);
  closeEscrow(t.state);
  const sB = rndSig();
  chain.txs.set(sB, withoutOwners(releaseTx({ caller: thief.pub, payer: thief.pub, state: t.state, recipientOwner: thief.pub, units: 25000000 })));
  assert.equal((await post({ action: 'download', dlToken: t.dlToken, signature: sB })).code, 403);
});

test('B4. Trucco del conto "intestato dopo": pagamento a un conto suo, poi girato al venditore a fine transazione', async () => {
  const thief = wallet();
  const { state, dlToken } = await unlockLegit(thief);
  closeEscrow(state);
  // I saldi dicono "proprietario = venditore", ma il conto NON è l'ATA del venditore: lo controllava il truffatore.
  const sig = rndSig();
  chain.txs.set(sig, releaseTx({ caller: thief.pub, payer: thief.pub, state, recipientOwner: seller.pub, units: 25000000, destAddr: rnd() }));
  assert.equal((await post({ action: 'download', dlToken, signature: sig })).code, 403);
  const ts = now();
  addSig(state, sig, now() - 10);
  assert.equal((await post({ action: 'download', bx3, buyer: thief.pub, ts, sig: thief.sign(`BX3-recover:${state}:${ts}`) })).code, 404);
});

test('B5. Indirizzo ATA calcolato come Solana (esempio della documentazione ufficiale)', () => {
  assert.deepEqual(escrow.findProgramAddress([Buffer.from('helloWorld')], '11111111111111111111111111111111'), ['46GZzzetjCURsdFPb7rcnspbEMnCBXe9kpjrsZAkKb6X', 254]);
  let on = 0;
  for (let i = 0; i < 50; i++) if (escrow.isOnCurve(escrow.b58decode32(wallet().pub))) on++;
  assert.equal(on, 50, 'le chiavi dei wallet sono sulla curva');
});

// =================================================================== ANTEPRIMA PDF: solo le prime pagine
test('D. PDF: si vedono solo le prime pagine (30%, almeno 1, al massimo 40)', () => {
  const f = streamMod.previewPageLimit;
  assert.deepEqual([1, 2, 3, 4, 7, 10, 20, 40, 100, 134, 500].map((n) => f(n)), [1, 1, 1, 2, 3, 3, 6, 12, 30, 40, 40]);
  assert.equal(f(0), 0);
  assert.equal(f(10, 40, 100), 10);
});

// =================================================================== VENDITORE TRUFFATORE
const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'; // emoji con unioni invisibili: devono restare
test('E. Nomi dei file e descrizioni: via i caratteri che invertono il testo', () => {
  assert.equal(sanitizeName('fattura\u202Efdp.exe'), 'fatturafdp.exe');
  assert.equal(sanitizeName('a\u200Bb\u2066c\u2069.pdf'), 'abc.pdf');
  assert.equal(sanitizeName('mio file.pdf'), 'mio file.pdf');
  assert.equal(stripBidi('Prezzo \u202E01.0'), 'Prezzo 01.0');
  assert.equal(stripBidi('שלום ' + FAMILY), 'שלום ' + FAMILY);
});

test('F. Anteprima pubblica: niente pagine di reindirizzamento verso siti qualsiasi', () => {
  const ok = decryptMod.previewAllowed;
  assert.equal(ok('https://docs.google.com/url?q=https://phantom-verify.example'), false);
  assert.equal(ok('https://www.youtube.com/redirect?q=https://evil.example'), false);
  assert.equal(ok('https://www.youtube.com/attribution_link?u=/watch?v=x'), false);
  assert.equal(ok('https://docs.google.com/forms/d/e/x/viewform'), false);
  assert.equal(ok('https://docs.google.com/document/d/abc/edit'), true);
  assert.equal(ok('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(ok('https://drive.google.com/file/d/abc/view'), true);
});

test('G. File venduti da soli: scorciatoie e installer bloccati, script e archivi segnalati', () => {
  const scan = (name, buf, kind = 'other') => scanFile({ buf: Buffer.from(buf), kind, name, sha256: '0'.repeat(64) });
  assert.equal(scan('premio.url', '[InternetShortcut]\nURL=file://x').block, 'executable');
  assert.equal(scan('setup.appinstaller', '<AppInstaller/>').block, 'executable');
  assert.equal(scan('guida.chm', 'ITSF').block, 'executable');
  assert.equal(scan('fattura.exe', 'MZ\x90\x00').block, 'executable');
  assert.deepEqual(scan('plugin.js', 'alert(1)').flags, ['act']);
  assert.deepEqual(scan('pagina.html', '<html><script>x()</script>').flags, ['act']);
  assert.deepEqual(scan('pagina.html', '<html><p>ciao</p></html>').flags, []);
  assert.deepEqual(scan('mod.rar', 'Rar!\x1a\x07\x00rest').flags, ['enc']);
  assert.deepEqual(scan('documento.pdf', 'Rar!\x1a\x07\x01\x00rest').flags, ['enc'], 'un RAR travestito da PDF');
  assert.deepEqual(scan('immagine.png', '\x89PNG\r\n').flags, []);
});
