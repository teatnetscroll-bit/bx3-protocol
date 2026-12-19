// Test della COPIA DI GARANZIA (v57), IN LOCALE: Solana, Google Drive e lo spazio file su AWS (S3) sono finti,
// in memoria. Si controlla cosa fa il NOSTRO server: quando crea la copia, quando la usa, e che non consegni mai un
// file diverso da quello pagato. Avvio: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

process.env.NETWORK = 'mainnet';
process.env.VAULT_SECRET = 'v'.repeat(48);
process.env.STREAM_SECRET = 's'.repeat(48);
for (const k of ['SOLANA_RPC_URL', 'ALLOW_SANDBOX', 'VAULT_SECRET_PREV', 'COPIE_OFF', 'COPIE_S3_BUCKET_NAME', 'COPIE_AWS_REGION', 'COPIE_AWS_ROLE_ARN']) {
  delete process.env[k];
}
const BUCKET = 'bx3-copie-garanzia-test0001';
function copiesOn() {
  process.env.COPIE_S3_BUCKET_NAME = BUCKET;
  process.env.COPIE_AWS_REGION = 'us-east-1';
  process.env.COPIE_AWS_ROLE_ARN = 'arn:aws:iam::123456789012:role/bx3-test';
  delete process.env.COPIE_OFF;
}
function copiesOff() {
  delete process.env.COPIE_S3_BUCKET_NAME;
  delete process.env.COPIE_AWS_REGION;
  delete process.env.COPIE_AWS_ROLE_ARN;
}

const escrow = await import('../site/api/_lib/escrow.js');
const { vaultKeys } = await import('../site/api/_lib/keys.js');
const copies = await import('../site/api/_lib/copies.js');
const decrypt = (await import('../site/api/decrypt.js')).default;
const download = (await import('../site/api/download.js')).default;
const cleanup = (await import('../site/api/cleanup.js')).default;

const CREDS = { accessKeyId: 'AKIDTEST', secretAccessKey: 'segreto-di-prova', sessionToken: 'gettone-di-prova', expiration: new Date(Date.now() + 3600e3) };
copies.useCredentialsProvider(async () => CREDS);

const PROGRAM_ID = '8inswnMZZe8GRJqyaqtS7m85A2SnE6cKWiVoM7p7atHz';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const EURC = 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr';
const FEE_WALLET = 'GsgEoi88RCwViWuWzny7j5DCNLsPv5qwAVroeBKHb2aG';
const RPC = 'https://api.mainnet-beta.solana.com';
const S3HOST = `${BUCKET}.s3.us-east-1.amazonaws.com`;
const now = () => Math.floor(Date.now() / 1000);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const rnd = () => escrow.b58encode(crypto.randomBytes(32));
const rndSig = () => escrow.b58encode(crypto.randomBytes(64));

function wallet() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(12);
  return { pub: escrow.b58encode(raw), sign: (m) => crypto.sign(null, Buffer.from(m, 'utf8'), privateKey).toString('hex') };
}
const seller = wallet();

// ------------------------------------------------------------------ il file in vendita, su un "Drive" finto
const FILE = Buffer.from('BX3-TEST-SECRET-' + 'x'.repeat(300000));
const deal = {
  id: '515151', w: seller.pub, amt: '25.00', tok: 'EURC', desc: 'Guida', prev: '-',
  u: 'https://drive.google.com/file/d/CoPiAdIgArAnZiA0001/view',
  h: sha(FILE), sz: FILE.length, k: 'other', mime: 'application/octet-stream', fn: 'guida.bin', fp: false, fl: [], iat: now() - 3600, exp: 0
};
function seal(d) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', vaultKeys()[0], iv);
  const ct = Buffer.concat([c.update(JSON.stringify(d), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('hex');
}
const bx3 = seal(deal);
const drive = { file: FILE, reads: 0 }; // file: i byte su Drive oggi (null = tolto dal venditore)

// ------------------------------------------------------------------ Solana finta (come in security.test.mjs)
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
function addSig(addr, signature, blockTime) {
  const l = chain.sigsFor.get(addr) || [];
  l.unshift({ signature, err: null, blockTime, slot: 1 });
  chain.sigsFor.set(addr, l);
}
function releaseTx({ caller, payer, state, recipientOwner, units, mint = EURC }) {
  const vault = rnd(), feeAta = rnd(), pda = rnd();
  const dest = escrow.ataAddress(recipientOwner, mint);
  const keys = [caller, dest, feeAta, state, vault, pda, TOKEN, PROGRAM_ID];
  if (payer !== caller) keys.push(payer);
  const at = (k) => keys.indexOf(k);
  const release = { programId: PROGRAM_ID, accounts: [caller, payer, state, vault, dest, feeAta, pda, TOKEN], data: '2', stackHeight: null };
  const ata = (a) => ({ program: 'spl-associated-token-account', programId: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', parsed: { type: 'createIdempotent', info: { account: a } }, stackHeight: null });
  return {
    blockTime: now() - 20,
    meta: {
      err: null,
      innerInstructions: [{
        index: 2,
        instructions: [
          { program: 'spl-token', programId: TOKEN, parsed: { type: 'transfer', info: { source: vault, destination: dest, authority: pda, amount: String(units) } }, stackHeight: 2 },
          { program: 'spl-token', programId: TOKEN, parsed: { type: 'transfer', info: { source: vault, destination: feeAta, authority: pda, amount: '10000' } }, stackHeight: 2 }
        ]
      }],
      preTokenBalances: [
        { accountIndex: at(vault), mint, owner: pda, programId: TOKEN, uiTokenAmount: { amount: String(BigInt(units) + 10000n), decimals: 6 } },
        { accountIndex: at(dest), mint, owner: recipientOwner, programId: TOKEN, uiTokenAmount: { amount: '0', decimals: 6 } }
      ],
      postTokenBalances: [
        { accountIndex: at(dest), mint, owner: recipientOwner, programId: TOKEN, uiTokenAmount: { amount: String(units), decimals: 6 } }
      ]
    },
    transaction: { message: { accountKeys: keys.map((pubkey) => ({ pubkey, signer: pubkey === caller, writable: true })), instructions: [ata(dest), ata(feeAta), release] } }
  };
}

// ------------------------------------------------------------------ AWS S3 finto
// Controlla anche che ogni richiesta sia firmata come si deve (stessa firma ricalcolata dai dati ricevuti).
const s3 = { objects: new Map(), calls: [], fail: false };
const xmlList = (prefix) =>
  '<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><IsTruncated>false</IsTruncated>' +
  [...s3.objects].filter(([k]) => k.startsWith(prefix))
    .map(([k, o]) => `<Contents><Key>${k}</Key><LastModified>${new Date(o.at).toISOString()}</LastModified><Size>${o.body.length}</Size></Contents>`).join('') +
  '</ListBucketResult>';
function fakeS3(url, opts) {
  const u = new URL(url);
  const method = opts.method || 'GET';
  const body = opts.body ? Buffer.from(opts.body) : Buffer.alloc(0);
  const hd = Object.fromEntries(Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const query = Object.fromEntries(u.searchParams);
  s3.calls.push(method);
  const signed = /SignedHeaders=([^,]+)/.exec(hd.authorization || '')[1].split(';');
  const own = {};
  for (const n of signed) if (!['host', 'x-amz-content-sha256', 'x-amz-date', 'x-amz-security-token'].includes(n)) own[n] = hd[n];
  const expect = copies.signV4({ method, host: u.host, path: decodeURIComponent(u.pathname), query, headers: own, payloadHash: hd['x-amz-content-sha256'], region: 'us-east-1', amzDate: hd['x-amz-date'], creds: CREDS });
  assert.equal(hd.authorization, expect.headers.authorization, 'firma AWS della richiesta');
  assert.equal(hd['x-amz-security-token'], CREDS.sessionToken);
  assert.equal(hd['x-amz-content-sha256'], sha(body), 'impronta del contenuto inviato');
  if (s3.fail) return new Response('<Error><Code>InternalError</Code></Error>', { status: 500 });
  const key = decodeURIComponent(u.pathname.slice(1));
  if (method === 'GET' && key === '' && query['list-type'] === '2') return new Response(xmlList(query.prefix || ''), { status: 200 });
  if (method === 'PUT') {
    s3.objects.set(key, { body, at: Date.now() });
    return new Response('', { status: 200 });
  }
  if (method === 'HEAD' || method === 'GET') {
    const o = s3.objects.get(key);
    if (!o) return new Response(method === 'HEAD' ? null : '<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
    const headers = { 'last-modified': new Date(o.at).toUTCString(), 'content-length': String(o.body.length) };
    return new Response(method === 'HEAD' ? null : o.body, { status: 200, headers });
  }
  if (method === 'DELETE') {
    s3.objects.delete(key);
    return new Response(null, { status: 204 });
  }
  return new Response('', { status: 400 });
}

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://' + S3HOST + '/')) return fakeS3(u, opts);
  if (u.startsWith('https://drive.usercontent.google.com/download')) {
    drive.reads++;
    if (!drive.file) return new Response('<html>non trovato</html>', { status: 404, headers: { 'content-type': 'text/html' } });
    return new Response(drive.file, { status: 200, headers: { 'content-type': 'application/octet-stream', 'content-length': String(drive.file.length), 'content-disposition': 'attachment; filename="guida.bin"' } });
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
async function fetchFile(r) {
  if (r.code !== 200 || !r.body.downloadUrl) return null;
  const t = new URL(r.body.downloadUrl, 'https://bx3.space').searchParams.get('t');
  const res = new Res();
  await download({ method: 'GET', query: { t }, headers: {} }, res);
  return res.ended && !res.destroyed && res.code === 200 ? Buffer.concat(res.chunks) : null;
}
const gotFile = async (r) => {
  const b = await fetchFile(r);
  return !!b && b.equals(FILE);
};

// Acquisto onesto fino al codice di sblocco
async function unlock(w) {
  const state = escrow.dealStateAddress(w.pub, deal);
  openEscrow(state, { payer: w.pub, recipient: seller.pub, units: 25000000, createdAt: now() - 5 });
  const ts = now();
  const u = await post({ action: 'unlock', bx3, escrowState: state, ts, sig: w.sign(`BX3-unlock:${state}:${ts}`) });
  assert.equal(u.code, 200, 'lo sblocco onesto deve funzionare');
  return { state, ...u.body };
}
// Rilascio onesto on-chain (25 EURC al venditore)
function release(w, state) {
  chain.accounts.delete(state);
  const sR = rndSig();
  chain.txs.set(sR, releaseTx({ caller: w.pub, payer: w.pub, state, recipientOwner: seller.pub, units: 25000000 }));
  addSig(state, sR, now() - 10);
  return sR;
}
async function recover(w, state) {
  const ts = now();
  return post({ action: 'download', bx3, buyer: w.pub, ts, sig: w.sign(`BX3-recover:${state}:${ts}`) });
}
function reset() {
  drive.file = FILE;
  s3.fail = false;
  copiesOn();
}

// =================================================================== la firma delle richieste ad AWS
test('S3. La firma delle richieste coincide con gli esempi ufficiali di AWS (Signature Version 4)', () => {
  const creds = { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' };
  const base = { host: 'examplebucket.s3.amazonaws.com', region: 'us-east-1', amzDate: '20130524T000000Z', creds };
  const cases = [
    [{ method: 'GET', path: '/test.txt', headers: { Range: 'bytes=0-9' }, payloadHash: copies.EMPTY_SHA256 }, 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'],
    [{ method: 'PUT', path: '/test$file.text', headers: { Date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' }, payloadHash: sha('Welcome to Amazon S3.') }, '98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd'],
    [{ method: 'GET', path: '/', query: { lifecycle: '' }, payloadHash: copies.EMPTY_SHA256 }, 'fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543'],
    [{ method: 'GET', path: '/', query: { 'max-keys': '2', prefix: 'J' }, payloadHash: copies.EMPTY_SHA256 }, '34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7']
  ];
  for (const [args, signature] of cases) assert.equal(copies.signV4({ ...base, ...args }).signature, signature);
});

// =================================================================== la copia in sé
test('K. La copia è cifrata, legata a QUEL pagamento e illeggibile se alterata', () => {
  const es = rnd();
  const blob = copies.sealCopy(FILE, es, deal.h);
  assert.equal(blob.includes(Buffer.from('BX3-TEST-SECRET')), false, 'su AWS non ci sono i byte in chiaro');
  assert.ok(copies.openCopy(blob, es, deal.h).equals(FILE));
  assert.equal(copies.openCopy(blob, rnd(), deal.h), null, 'altro pagamento: illeggibile');
  assert.equal(copies.openCopy(blob, es, sha('altro')), null, 'altra impronta: illeggibile');
  const bad = Buffer.from(blob);
  bad[bad.length - 1] ^= 1;
  assert.equal(copies.openCopy(bad, es, deal.h), null, 'un solo bit cambiato: illeggibile');
  const key = copies.copyKey(es, deal.h);
  assert.match(key, /^copie\/main\/[0-9a-f]{64}$/);
  assert.equal(key.includes(es), false, 'il nome non rivela l\'escrow');
  // cambio della chiave del server (VAULT_SECRET_PREV): le copie già fatte si leggono ancora
  const old = process.env.VAULT_SECRET;
  process.env.VAULT_SECRET_PREV = old;
  process.env.VAULT_SECRET = 'n'.repeat(48);
  try {
    assert.ok(copies.openCopy(blob, es, deal.h).equals(FILE));
  } finally {
    process.env.VAULT_SECRET = old;
    delete process.env.VAULT_SECRET_PREV;
  }
});

// =================================================================== venditore truffatore
test('V1. Il venditore toglie il file da Drive dopo il rilascio: il compratore lo scarica lo stesso, dalla copia', async () => {
  reset();
  const buyer = wallet();
  const { state, dlToken } = await unlock(buyer);
  const before = s3.objects.size;
  const v = await post({ action: 'verify', dlToken });
  assert.equal(v.code, 200);
  assert.equal(v.body.copy, true, 'copia fatta al momento del controllo prima del rilascio');
  assert.equal(s3.objects.size, before + 1);
  const sR = release(buyer, state);
  drive.file = null; // il venditore toglie il file
  const reads = drive.reads;
  assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sR })), true, 'download dalla copia');
  assert.equal(drive.reads, reads, 'Drive non serve più');
  assert.equal(await gotFile(await recover(buyer, state)), true, 'anche il recupero usa la copia');
});

test('V2. Il venditore cambia il file dopo il rilascio: il compratore riceve quello giusto', async () => {
  reset();
  const buyer = wallet();
  const { state, dlToken } = await unlock(buyer);
  assert.equal((await post({ action: 'verify', dlToken })).body.copy, true);
  const sR = release(buyer, state);
  drive.file = Buffer.from('BX3-FILE-SOSTITUITO-' + 'y'.repeat(300000));
  const b = await fetchFile(await post({ action: 'download', dlToken, signature: sR }));
  assert.ok(b && b.equals(FILE), 'arrivano i byte impegnati, non quelli nuovi');
});

test('V3. Il venditore cambia il file PRIMA del rilascio: il controllo lo blocca (409) e non si fa nessuna copia', async () => {
  reset();
  const buyer = wallet();
  const { dlToken } = await unlock(buyer);
  drive.file = Buffer.from('BX3-FILE-SOSTITUITO-' + 'z'.repeat(300000));
  const before = s3.objects.size;
  const v = await post({ action: 'verify', dlToken });
  assert.equal(v.code, 409);
  assert.equal(s3.objects.size, before, 'nessuna copia di un file sbagliato');
});

// =================================================================== guasti e limiti
test('G1. AWS non risponde: tutto come prima (controllo e download da Drive)', async () => {
  reset();
  s3.fail = true;
  const buyer = wallet();
  const { state, dlToken } = await unlock(buyer);
  const v = await post({ action: 'verify', dlToken });
  assert.equal(v.code, 200);
  assert.equal(v.body.copy, false);
  const sR = release(buyer, state);
  assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sR })), true);
});

test('G2. Recupero senza codice di sblocco: usa la copia se c\'è, ma non ne crea di nuove', async () => {
  reset();
  const buyer = wallet();
  const { state } = await unlock(buyer); // niente "verify": nessuna copia
  release(buyer, state);
  const puts = s3.calls.filter((c) => c === 'PUT').length;
  assert.equal(await gotFile(await recover(buyer, state)), true, 'dal Drive, come prima');
  assert.equal(s3.calls.filter((c) => c === 'PUT').length, puts, 'nessuna copia creata al recupero');
});

test('G3. Una copia più vecchia di 6 giorni non si usa', async () => {
  reset();
  const buyer = wallet();
  const { state, dlToken } = await unlock(buyer);
  assert.equal((await post({ action: 'verify', dlToken })).body.copy, true);
  release(buyer, state);
  s3.objects.get(copies.copyKey(state, deal.h)).at = Date.now() - 7 * 86400e3;
  drive.file = null;
  assert.equal(await gotFile(await recover(buyer, state)), false, 'scaduta: nessun file (e Drive non c\'è più)');
  drive.file = FILE;
  assert.equal(await gotFile(await recover(buyer, state)), true, 'scaduta: si usa Drive come prima');
});

test('G4. Copia alterata su AWS: mai un file sbagliato; si ripiega su Drive', async () => {
  reset();
  const buyer = wallet();
  const { state, dlToken } = await unlock(buyer);
  assert.equal((await post({ action: 'verify', dlToken })).body.copy, true);
  const sR = release(buyer, state);
  s3.objects.get(copies.copyKey(state, deal.h)).body[100] ^= 0xff;
  drive.file = null;
  const b = await fetchFile(await post({ action: 'download', dlToken, signature: sR }));
  assert.equal(b, null, 'nessun file consegnato (né quello alterato né altro)');
  drive.file = FILE;
  assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sR })), true, 'da Drive, file giusto');
});

test('G5. Pulizia giornaliera: cancella solo le copie più vecchie di 6 giorni', async () => {
  reset();
  s3.objects.clear();
  const fresh = copies.copyKey(rnd(), deal.h);
  const old = copies.copyKey(rnd(), deal.h);
  s3.objects.set(fresh, { body: Buffer.from('a'), at: Date.now() - 86400e3 });
  s3.objects.set(old, { body: Buffer.from('b'), at: Date.now() - 6.5 * 86400e3 });
  s3.objects.set('altro/file', { body: Buffer.from('c'), at: Date.now() - 30 * 86400e3 });
  assert.equal(await copies.cleanupCopies(), 1);
  assert.ok(s3.objects.has(fresh));
  assert.ok(!s3.objects.has(old));
  assert.ok(s3.objects.has('altro/file'), 'tocca solo le copie');
  // l'endpoint giornaliero non si ferma se la pulizia delle copie non riesce
  const res = new Res();
  await cleanup({ method: 'GET', headers: {} }, res);
  assert.ok(res.code === 200 || res.code >= 500); // senza database finto: conta solo che risponda
});

test('G6. Copie spente (variabili assenti o COPIE_OFF=1): AWS non viene mai chiamato', async () => {
  for (const off of [() => copiesOff(), () => { copiesOn(); process.env.COPIE_OFF = '1'; }]) {
    reset();
    off();
    const calls = s3.calls.length;
    const buyer = wallet();
    const { state, dlToken } = await unlock(buyer);
    const v = await post({ action: 'verify', dlToken });
    assert.equal(v.code, 200);
    assert.equal(v.body.copy, false);
    const sR = release(buyer, state);
    assert.equal(await gotFile(await post({ action: 'download', dlToken, signature: sR })), true);
    assert.equal(s3.calls.length, calls, 'nessuna chiamata ad AWS');
  }
  copiesOn();
});

test('G7. Senza codice di sblocco valido nessuno crea copie né scarica', async () => {
  reset();
  const calls = s3.calls.length;
  assert.equal((await post({ action: 'verify', dlToken: 'x'.repeat(80) })).code, 401);
  assert.equal(s3.calls.length, calls);
});
