// Test dei VIDEO (v58), IN LOCALE: Google Drive è finto; i video di prova li crea ffmpeg (se non c'è, i test si saltano).
// Si controlla: riconoscimento degli MP4 con traccia video (prima presi per audio), spezzone dei primi 15 secondi a
// bassa qualità, niente file intero come «anteprima completa» per i video. Avvio: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';

process.env.NETWORK = 'devnet';
process.env.ALLOW_SANDBOX = '1';
process.env.VAULT_SECRET = 'v'.repeat(48);
process.env.STREAM_SECRET = 's'.repeat(48);
delete process.env.FFMPEG_PATH;

const HAS_FFMPEG = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const skip = HAS_FFMPEG ? false : 'ffmpeg non disponibile';

const drive = await import('../site/api/_lib/drive.js');
const video = await import('../site/api/_lib/video.js');
const { issueToken } = await import('../site/api/_lib/token.js');
const stream = (await import('../site/api/stream.js')).default;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bx3-video-test-'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function make(name, args) {
  const out = path.join(tmp, name);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args, out]);
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr);
  return fs.readFileSync(out);
}
function probe(buf) {
  const f = path.join(tmp, 'probe-' + crypto.randomBytes(4).toString('hex') + '.mp4');
  fs.writeFileSync(f, buf);
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', f]);
  return JSON.parse(r.stdout);
}

const files = {};
if (HAS_FFMPEG) {
  const src = ['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=20', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=20'];
  files.mp4 = make('video.mp4', [...src, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest']); // indice in fondo
  files.fast = make('fast.mp4', [...src, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '-movflags', '+faststart']);
  files.mov = make('video.mov', [...src, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest']);
  files.portrait = make('portrait.mp4', ['-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=4', '-c:v', 'libx264', '-preset', 'ultrafast']);
  files.m4a = make('audio.m4a', ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=5', '-c:a', 'aac']);
  files.wm = make('wm.png', ['-f', 'lavfi', '-i', 'color=c=white@0.0:s=640x640,format=rgba,drawbox=x=0:y=300:w=640:h=40:color=white@0.6:t=fill', '-frames:v', '1']);
  video.useWatermarkMaker(async () => files.wm);
}

// ------------------------------------------------------------------ Drive finto
let DRIVE = null;
globalThis.fetch = async (url) => {
  if (String(url).startsWith('https://drive.usercontent.google.com/download')) {
    return new Response(DRIVE, { status: 200, headers: { 'content-type': 'application/octet-stream', 'content-length': String(DRIVE.length) } });
  }
  throw new Error('rete non prevista nel test: ' + url);
};
const U = 'https://drive.google.com/file/d/ViDeOpRoVa000000001/view';

class Res extends EventEmitter {
  constructor() { super(); this.code = 200; this.chunks = []; this.headers = {}; this.headersSent = false; }
  status(c) { this.code = c; return this; }
  setHeader(k, v) { this.headers[k.toLowerCase()] = v; }
  json(o) { this.body = o; this.headersSent = true; return this; }
  write(c) { this.chunks.push(Buffer.from(c)); return true; }
  end(c) { if (c) this.chunks.push(Buffer.from(c)); this.headersSent = true; return this; }
  pipe() { return this; }
}
async function get(query) {
  const res = new Res();
  await stream({ method: 'GET', query, headers: {} }, res);
  return { code: res.code, body: res.body || {}, bytes: Buffer.concat(res.chunks), type: res.headers['content-type'] };
}
const token = (buf, x) => issueToken({ secretUrl: U, escrowState: 'SANDBOX', label: '424242-SANDBO', ttlSec: 90, extra: { h: sha(buf), sz: buf.length, ...x } });

// =================================================================== riconoscimento
test('R1. MP4 e MOV con video: riconosciuti come video (anche con l\'indice in fondo al file)', { skip }, () => {
  for (const k of ['mp4', 'fast', 'mov', 'portrait']) assert.equal(drive.hasVideoTrack(files[k]), true, k);
});

test('R2. Audio M4A e file non video: NON sono video', { skip }, () => {
  assert.equal(drive.hasVideoTrack(files.m4a), false);
  assert.equal(drive.hasVideoTrack(Buffer.from('%PDF-1.7 ...')), false);
  assert.equal(drive.hasVideoTrack(crypto.randomBytes(5000)), false);
  // file rotti o troncati: nessun errore, solo "no"
  assert.equal(drive.hasVideoTrack(files.mp4.subarray(0, 200)), false);
  const broken = Buffer.from(files.fast);
  broken.writeUInt32BE(0xfffffff0, 32); // dimensione assurda di una scatola
  assert.doesNotThrow(() => drive.hasVideoTrack(broken));
});

test('R3. Alla creazione del link: MP4 = "video", MOV = "video", M4A resta "audio"', { skip }, async () => {
  for (const [k, kind, mime] of [['mp4', 'video', 'video/mp4'], ['mov', 'video', 'video/quicktime'], ['m4a', 'audio', 'audio/mp4']]) {
    DRIVE = files[k];
    const f = await drive.fingerprint(U, true);
    assert.equal(f.kind, kind, k);
    assert.equal(f.mime, mime, k);
  }
});

// =================================================================== anteprima
test('A1. Video: i primi 15 secondi, piccoli (al massimo 640 px), con audio', { skip }, async () => {
  DRIVE = files.mp4;
  const tk = token(files.mp4, { k: 'video', mime: 'video/mp4', fp: false });
  const m = await get({ token: tk, meta: '1' });
  assert.equal(m.code, 200);
  assert.deepEqual([m.body.kind, m.body.seconds], ['video', 15]);
  const c = await get({ token: tk, clip: '1' });
  assert.equal(c.code, 200);
  assert.equal(c.type, 'video/mp4');
  const p = probe(c.bytes);
  const v = p.streams.find((s) => s.codec_type === 'video');
  assert.ok(v && v.width <= 640 && v.height <= 640, 'lato massimo 640');
  assert.ok(p.streams.some((s) => s.codec_type === 'audio'), 'con audio');
  assert.ok(Math.abs(Number(p.format.duration) - 15) < 0.6, 'circa 15 secondi: ' + p.format.duration);
  assert.ok(c.bytes.length < files.mp4.length && c.bytes.length < 3e6, 'molto più piccolo del file');
  fs.writeFileSync(path.join(tmp, 'clip.mp4'), c.bytes);
});

test('A2. Video verticale: resta verticale (360 x 640)', { skip }, async () => {
  DRIVE = files.portrait;
  const c = await get({ token: token(files.portrait, { k: 'video', mime: 'video/mp4' }), clip: '1' });
  assert.equal(c.code, 200);
  const v = probe(c.bytes).streams.find((s) => s.codec_type === 'video');
  assert.deepEqual([v.width, v.height], [360, 640]);
});

test('A3. Link creati prima della v58 (MP4 registrato come audio): anteprima video, mai il file intero', { skip }, async () => {
  DRIVE = files.mp4;
  const tk = token(files.mp4, { k: 'audio', mime: 'audio/mp4', fp: true }); // il venditore aveva scelto "anteprima completa"
  assert.equal((await get({ token: tk, meta: '1' })).body.kind, 'video');
  assert.equal((await get({ token: tk, media: '1' })).code, 403, 'niente video intero');
  assert.equal((await get({ token: tk, clip: '1' })).code, 200);
});

test('A4. Un vero audio M4A con anteprima completa scelta dal venditore funziona come prima', { skip }, async () => {
  DRIVE = files.m4a;
  const tk = token(files.m4a, { k: 'audio', mime: 'audio/mp4', fp: true });
  const m = await get({ token: tk, meta: '1' });
  assert.deepEqual([m.body.kind, m.body.mode], ['audio', 'full']);
  assert.equal((await get({ token: tk, clip: '1' })).code, 400, 'non è un video');
  const full = await get({ token: tk, media: '1' });
  assert.notEqual(full.code, 403);
});

test('A5. File cambiato sul Drive: niente anteprima (409)', { skip }, async () => {
  DRIVE = files.fast; // il link ha l'impronta di files.mov (mai letto prima da questo server: niente cache)
  const c = await get({ token: token(files.mov, { k: 'video', mime: 'video/quicktime' }), clip: '1' });
  assert.equal(c.code, 409);
});
