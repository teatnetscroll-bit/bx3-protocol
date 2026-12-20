// Accesso ai file su Google Drive SOLO dal server, con allowlist (niente SSRF).
import crypto from 'node:crypto';
import { httpError } from './token.js';

export const MAX_BYTES = (parseInt(process.env.MAX_FILE_MB, 10) || 50) * 1024 * 1024;

const ALLOWED_HOSTS = new Set(['drive.google.com', 'drive.usercontent.google.com', 'docs.google.com']);

export function driveId(u) {
  const s = String(u);
  const m =
    s.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})/) ||
    s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

async function safeFetch(url, headers = {}, hops = 0) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname)) throw httpError(403, 'host not allowed');
  const r = await fetch(url, { redirect: 'manual', headers, signal: AbortSignal.timeout(25000) });
  if (r.status >= 300 && r.status < 400) {
    if (hops >= 3 || !r.headers.get('location')) throw httpError(502, 'bad redirect');
    return safeFetch(new URL(r.headers.get('location'), url).href, headers, hops + 1);
  }
  return r;
}

// Risposta HTTP grezza del file (stream). `range` opzionale, es. "bytes=0-1023".
export async function openDriveFile(secretUrl, range) {
  const id = driveId(secretUrl);
  if (!id) throw httpError(415, 'unsupported source');
  const r = await safeFetch(
    `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
    range ? { Range: range } : {}
  );
  if (!r.ok) throw httpError(502, 'file unavailable');
  if ((r.headers.get('content-type') || '').toLowerCase().includes('text/html')) {
    throw httpError(502, 'file unavailable'); // pagina di avviso Drive / link non pubblico
  }
  if (Number(r.headers.get('content-length') || 0) > MAX_BYTES && !range) throw httpError(413, 'file too large');
  return r;
}

export function fileNameFrom(r) {
  const cd = r.headers.get('content-disposition') || '';
  let m = cd.match(/filename\*=UTF-8''([^;]+)/i);
  let name = null;
  try {
    if (m) name = decodeURIComponent(m[1]);
  } catch {}
  if (!name) {
    m = cd.match(/filename="?([^";]+)"?/i);
    if (m) name = m[1];
  }
  return sanitizeName(name || 'file');
}

// v55: caratteri che invertono la direzione del testo (es. "fattura" + U+202E + "fdp.exe" si legge "fatturaexe.pdf").
// Si tolgono dai testi mostrati all'acquirente. Lettere arabe, ebraiche ed emoji restano come sono.
const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069]/g;
export function stripBidi(s) {
  return String(s == null ? '' : s).replace(BIDI_CONTROLS, '');
}

// Nei nomi dei file via anche i caratteri invisibili (spazi a larghezza zero, segni di direzione, trattino morbido,
// caratteri "tag"): servono solo a far sembrare un file diverso da quello che è.
const INVISIBLE_IN_NAMES = /[\u00ad\u061c\u180e\u200b-\u200f\u2060-\u2064\ufeff\u{e0000}-\u{e007f}]/gu;

export function sanitizeName(n) {
  const s = stripBidi(n)
    .replace(INVISIBLE_IN_NAMES, '')
    .replace(/[\u0000-\u001f\u007f"\\/:*?<>|]/g, '_')
    .trim()
    .slice(0, 100);
  return s || 'file';
}

// Tipo di file dai primi byte (non ci si fida del Content-Type).
export function sniff(b) {
  if (b.length >= 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return { kind: 'pdf', mime: 'application/pdf' };
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5)) return { kind: 'zip', mime: 'application/zip' };
  const head = b.subarray(0, 12).toString('latin1');
  if (head.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { kind: 'audio', mime: 'audio/mpeg' };
  if (head.startsWith('OggS')) return { kind: 'audio', mime: 'audio/ogg' };
  if (head.startsWith('fLaC')) return { kind: 'audio', mime: 'audio/flac' };
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WAVE') return { kind: 'audio', mime: 'audio/wav' };
  if (head.slice(4, 8) === 'ftyp') return { kind: 'audio', mime: 'audio/mp4' }; // m4a/mp4
  return { kind: 'other', mime: 'application/octet-stream' };
}

// v58: MP4, MOV e M4V usano lo stesso contenitore (ISO BMFF, scatola «ftyp»): fino alla v57 erano tutti «audio».
// È un VIDEO se dentro c'è una traccia video: moov > trak > mdia > hdlr di tipo «vide». Serve il file intero,
// perché l'indice (moov) può stare in fondo al file.
function eachBox(buf, start, end, fn) {
  let p = start;
  while (p + 8 <= end) {
    let size = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    let head = 8;
    if (size === 1) {
      if (p + 16 > end) return;
      const big = buf.readBigUInt64BE(p + 8);
      if (big > BigInt(end - p)) return;
      size = Number(big);
      head = 16;
    } else if (size === 0) {
      size = end - p; // fino alla fine del file
    }
    if (size < head || p + size > end) return; // scatola rotta: ci si ferma
    if (fn(type, p + head, p + size) === false) return;
    p += size;
  }
}

export function hasVideoTrack(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16 || buf.toString('latin1', 4, 8) !== 'ftyp') return false;
  let video = false;
  eachBox(buf, 0, buf.length, (type, s, e) => {
    if (type !== 'moov') return true;
    eachBox(buf, s, e, (t2, s2, e2) => {
      if (t2 !== 'trak') return true;
      eachBox(buf, s2, e2, (t3, s3, e3) => {
        if (t3 !== 'mdia') return true;
        eachBox(buf, s3, e3, (t4, s4, e4) => {
          // hdlr: versione e flag (4 byte), pre_defined (4), tipo del gestore (4)
          if (t4 === 'hdlr' && e4 - s4 >= 12 && buf.toString('latin1', s4 + 8, s4 + 12) === 'vide') video = true;
          return !video;
        });
        return !video;
      });
      return !video;
    });
    return false; // c'è un solo moov
  });
  return video;
}

// Scarica (con tetto di dimensione) e restituisce impronta + metadati. Usato per l'hash di impegno.
export async function fingerprint(secretUrl, keepBuffer = false) {
  const r = await openDriveFile(secretUrl);
  const hash = crypto.createHash('sha256');
  const chunks = [];
  let size = 0;
  let first = null;
  for await (const c of r.body) {
    size += c.length;
    if (size > MAX_BYTES) throw httpError(413, 'file too large');
    if (!first) first = Buffer.from(c.subarray(0, 16));
    hash.update(c);
    if (keepBuffer) chunks.push(c);
  }
  if (size === 0) throw httpError(502, 'file unavailable');
  let info = sniff(first);
  const buffer = keepBuffer ? Buffer.concat(chunks) : undefined;
  // v58: un MP4/MOV con traccia video è un video, non un audio.
  if (buffer && info.kind === 'audio' && first.toString('latin1', 4, 8) === 'ftyp' && hasVideoTrack(buffer)) {
    info = { kind: 'video', mime: first.toString('latin1', 8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4' };
  }
  return {
    sha256: hash.digest('hex'),
    size,
    kind: info.kind,
    mime: info.mime,
    name: fileNameFrom(r),
    buffer
  };
}
