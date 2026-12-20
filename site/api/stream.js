// GET /api/stream?token=...&meta=1      -> descrizione dell'anteprima (tipo, pagine, elenco file...)
// GET /api/stream?token=...&page=N      -> PDF: JPEG della pagina N con watermark
// GET /api/stream?token=...&excerpt=1   -> audio: estratto breve a bassa qualità con segnale acustico
// GET /api/stream?token=...&media=1     -> audio completo (SOLO se il venditore ha scelto "anteprima completa")
// GET /api/stream?token=...&clip=1      -> v58: video: i primi 15 secondi a bassa qualità con filigrana
// Il client non riceve mai l'URL del file originale.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';
import { openToken, httpError } from './_lib/token.js';
import { fetchEscrowData, assertEscrowMatchesDeal } from './_lib/escrow.js';
import { openDriveFile, fingerprint, hasVideoTrack, MAX_BYTES } from './_lib/drive.js';
import { listZip } from './_lib/zipdir.js';
import { makeExcerpt } from './_lib/audio.js';
import { loadCanvas, fontFamily, FONT_DIR } from './_lib/canvas.js';
import { makeVideoExcerpt, CLIP_SECONDS } from './_lib/video.js';

const MAX_VIEW = parseInt(process.env.MAX_VIEWABLE_PAGES, 10) || 40;
// v55: del PDF si mostrano solo le PRIME pagine, come dicono i testi del sito ("solo le prime pagine"): il 30%
// (almeno 1, al massimo MAX_VIEW). Prima un PDF fino a 40 pagine si vedeva tutto: chi paga, guarda tutto e annulla
// entro 90 secondi si teneva il contenuto per 0,01. PREVIEW_PAGE_PERCENT su Vercel (1-100) cambia la quota.
const PAGE_PERCENT = Math.min(100, Math.max(1, parseInt(process.env.PREVIEW_PAGE_PERCENT, 10) || 30));
export function previewPageLimit(total, max = MAX_VIEW, percent = PAGE_PERCENT) {
  const n = Math.floor(Number(total) || 0);
  if (n < 1) return 0;
  return Math.max(1, Math.min(max, Math.ceil((n * percent) / 100)));
}

// cache brevi in memoria (per istanza) per non riscaricare a ogni richiesta
const cache = new Map(); // chiave -> { t, v }
function cget(k, ttl = 120000) {
  const h = cache.get(k);
  return h && Date.now() - h.t < ttl ? h.v : null;
}
function cset(k, v) {
  cache.set(k, { t: Date.now(), v });
  if (cache.size > 6) cache.delete(cache.keys().next().value);
}

async function wholeFile(claims) {
  const key = 'f:' + claims.x.h;
  let v = cget(key);
  if (!v) {
    const f = await fingerprint(claims.u, true);
    // L'anteprima deve mostrare ESATTAMENTE il file impegnato dal venditore, non uno cambiato dopo.
    if (f.sha256 !== claims.x.h) throw httpError(409, 'file changed');
    v = f.buffer;
    cset(key, v);
  }
  return v;
}

// v58: è un video? Dalla v58 il tipo "video" arriva dal link. Nei link creati prima, gli MP4 erano "audio" (audio/mp4):
// per quelli si guarda nel file se c'è una traccia video.
async function isVideo(claims, x) {
  if (x.k === 'video') return true;
  if (x.k !== 'audio' || x.mime !== 'audio/mp4') return false;
  return hasVideoTrack(await wholeFile(claims));
}

function watermark(ctx, w, h, label) {
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#000';
  ctx.font = `bold ${Math.max(14, Math.round(w / 22))}px ${fontFamily()}`; // v58: carattere registrato (vedi _lib/canvas.js)
  ctx.textAlign = 'center';
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 6);
  const step = Math.round(w / 4);
  for (let y = -h; y <= h; y += step) ctx.fillText(label, 0, y);
  ctx.restore();
}

async function openPdf(bytes) {
  await loadCanvas();
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  try {
    const require = createRequire(import.meta.url);
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')).href;
  } catch {}
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    standardFontDataUrl: FONT_DIR,
    disableFontFace: true,
    isEvalSupported: false,
    useSystemFonts: false
  });
  const d = await task.promise;
  d.__task = task; // per chiudere correttamente a fine richiesta, qualunque versione di pdfjs
  return d;
}

// v55: striscia SOTTO la pagina (non copre nulla) con quante pagine ha il PDF: chi vede "1 / 3" deve sapere che
// il file ne ha 10, e non pensare che sia incompleto. Se non si riesce a disegnarla, la pagina esce comunque.
function pageNote(ctx, w, y, band, text) {
  try {
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, y, w, band);
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(11, Math.round(band * 0.45))}px ${fontFamily()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, y + band / 2);
    ctx.restore();
  } catch {}
}

async function renderPage(doc, n, label, note = '') {
  const { createCanvas } = await loadCanvas();
  const page = await doc.getPage(n);
  try {
    const base = page.getViewport({ scale: 1 });
    let scale = Math.min(1.5, 900 / base.width);
    if (base.width * base.height * scale * scale > 3_000_000) scale = Math.sqrt(3_000_000 / (base.width * base.height));
    const vp = page.getViewport({ scale });
    const w = Math.ceil(vp.width);
    const h = Math.ceil(vp.height);
    const band = note ? Math.max(24, Math.round(w / 28)) : 0;
    const canvas = createCanvas(w, h + band);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h + band);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    watermark(ctx, w, h, label);
    if (band) pageNote(ctx, w, h, band, note);
    return await canvas.encode('jpeg', 60);
  } finally {
    page.cleanup();
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });

  let doc;
  try {
    const claims = openToken(req.query.token); // 401 se manomesso o scaduto
    const x = claims.x || {};
    if (!x.h || !x.k) throw httpError(401, 'invalid token');

    // Escrow ancora aperto e valido on-chain? (si interrompe subito dopo un rimborso)
    // (la modalità sandbox non esiste mai sulla mainnet, anche se ALLOW_SANDBOX fosse attiva per errore)
    if (!(claims.es === 'SANDBOX' && process.env.ALLOW_SANDBOX === '1' && process.env.NETWORK !== 'mainnet')) {
      const data = await fetchEscrowData(claims.es);
      // v55: l'escrow deve essere ANCORA quello pagato per questo deal (venditore, importo, token). Chi annulla e
      // ricrea lo stesso indirizzo con 0.10 verso sé stesso perde subito l'anteprima.
      if (x.pay) assertEscrowMatchesDeal(data, x.pay);
    }

    const label = String(claims.wm || 'BX3').replace(/[^\w.\- ]/g, '').slice(0, 40) || 'BX3';

    // ---- descrizione dell'anteprima
    if (req.query.meta) {
      if (x.k === 'pdf') {
        doc = await openPdf(await wholeFile(claims));
        return res.status(200).json({ kind: 'pdf', pages: previewPageLimit(doc.numPages), total: doc.numPages });
      }
      if (x.k === 'zip') {
        const l = listZip(await wholeFile(claims));
        return res.status(200).json({ kind: 'zip', size: x.sz, list: l });
      }
      if (await isVideo(claims, x)) {
        return res.status(200).json({ kind: 'video', seconds: CLIP_SECONDS, size: x.sz });
      }
      if (x.k === 'audio') {
        return res.status(200).json({ kind: 'audio', mode: x.fp ? 'full' : 'excerpt', size: x.sz });
      }
      return res.status(200).json({ kind: 'other', size: x.sz, sha256: String(x.h).slice(0, 16) });
    }

    // ---- PDF: pagine come immagini
    if (req.query.page) {
      if (x.k !== 'pdf') throw httpError(400, 'not a pdf');
      doc = await openPdf(await wholeFile(claims));
      const limit = previewPageLimit(doc.numPages);
      const n = Number.parseInt(req.query.page, 10);
      if (!Number.isInteger(n) || n < 1 || n > limit) throw httpError(400, 'invalid page');
      const note = doc.numPages > limit ? `PREVIEW: FIRST ${limit} OF ${doc.numPages} PAGES` : '';
      const jpg = await renderPage(doc, n, label, note);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Length', jpg.length);
      return res.status(200).end(jpg);
    }

    // ---- audio: estratto breve
    if (req.query.excerpt) {
      if (x.k !== 'audio') throw httpError(400, 'not audio');
      let mp3 = cget('x:' + x.h);
      if (!mp3) {
        mp3 = await makeExcerpt(await wholeFile(claims), 30);
        cset('x:' + x.h, mp3);
      }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', mp3.length);
      return res.status(200).end(mp3);
    }

    // ---- v58: video, i primi CLIP_SECONDS secondi a bassa qualità con la filigrana di questo pagamento
    if (req.query.clip) {
      if (!(await isVideo(claims, x))) throw httpError(400, 'not a video');
      const key = 'v:' + x.h + ':' + label;
      let mp4 = cget(key);
      if (!mp4) {
        mp4 = await makeVideoExcerpt(await wholeFile(claims), label);
        cset(key, mp4);
      }
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', mp4.length);
      return res.status(200).end(mp4);
    }

    // ---- audio completo (scelta esplicita del venditore: il compratore potrebbe copiarlo)
    if (req.query.media) {
      if (x.k !== 'audio' || !x.fp) throw httpError(403, 'full preview not enabled');
      // v58: mai il file intero di un video (i link creati prima della v58 avevano gli MP4 come "audio")
      if (await isVideo(claims, x)) throw httpError(403, 'full preview not enabled');
      const upstream = await openDriveFile(claims.u, req.headers.range);
      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', x.mime || 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');
      for (const h of ['content-length', 'content-range']) {
        const v = upstream.headers.get(h);
        if (v) res.setHeader(h, v);
      }
      return Readable.fromWeb(upstream.body).pipe(res);
    }

    throw httpError(400, 'bad request');
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('[stream]', e);
    if (res.headersSent) return res.end();
    return res.status(status).json({ error: e.status ? e.message : 'server error' });
  } finally {
    if (doc) {
      try {
        Promise.resolve(doc.__task ? doc.__task.destroy() : doc.destroy && doc.destroy()).catch(() => {});
      } catch {}
    }
  }
}
