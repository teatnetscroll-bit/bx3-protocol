// v58: anteprima VIDEO (MP4/MOV/M4V con traccia video): i primi CLIP_SECONDS secondi, a bassa qualità (al massimo
// 640 pixel per lato, 24 fotogrammi al secondo, audio mono), con la filigrana del pagamento su tutto il video.
// Il file intero non lascia mai il server: chi compra riceve solo questo spezzone.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { httpError } from './token.js';
import { loadCanvas, fontFamily } from './canvas.js';

export const CLIP_SECONDS = 15;
const SIDE = 640; // lato massimo dello spezzone
const TIMEOUT_MS = 40000;

async function ffmpegBin() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    const m = await import('ffmpeg-static');
    if (m.default) return m.default;
  } catch {}
  return 'ffmpeg';
}

// Filigrana: immagine trasparente SIDE x SIDE con l'etichetta del pagamento ripetuta in diagonale (come nelle pagine
// dei PDF), bianca con bordo scuro così si vede su ogni sfondo. ffmpeg la mette al centro: quello che esce dal
// fotogramma viene tagliato.
export async function watermarkPng(label) {
  const cv = await loadCanvas();
  const c = cv.createCanvas(SIDE, SIDE);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, SIDE, SIDE);
  ctx.translate(SIDE / 2, SIDE / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = `bold 28px ${fontFamily()}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  const text = 'BX3 PREVIEW  ' + label;
  for (let y = -SIDE; y <= SIDE; y += 105) {
    ctx.strokeText(text, 0, y);
    ctx.fillText(text, 0, y);
  }
  return c.encode('png');
}

let makeWatermark = watermarkPng;
// Solo per i test (dove la libreria di disegno non c'è): un'altra funzione che produce la filigrana PNG.
export function useWatermarkMaker(fn) {
  makeWatermark = fn || watermarkPng;
}

// I primi `seconds` secondi del video, ricodificati piccoli e con filigrana. Restituisce un MP4 (H.264 + AAC).
export async function makeVideoExcerpt(buf, label, seconds = CLIP_SECONDS) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bx3v-'));
  const inp = path.join(dir, 'in.bin');
  const wm = path.join(dir, 'wm.png');
  const out = path.join(dir, 'out.mp4');
  try {
    await fs.writeFile(inp, buf);
    await fs.writeFile(wm, await makeWatermark(label));
    const bin = await ffmpegBin();
    const graph =
      `[0:v:0]scale=${SIDE}:${SIDE}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=24,format=yuv420p[v];` +
      '[v][1:v]overlay=(W-w)/2:(H-h)/2,format=yuv420p[o]';
    const args = [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-t', String(seconds), '-i', inp,
      '-i', wm,
      '-filter_complex', graph,
      '-map', '[o]', '-map', '0:a:0?', '-t', String(seconds),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-maxrate', '800k', '-bufsize', '1600k',
      '-c:a', 'aac', '-b:a', '64k', '-ac', '1',
      '-movflags', '+faststart', '-f', 'mp4', out
    ];
    await new Promise((resolve, reject) => {
      const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      const t = setTimeout(() => {
        p.kill('SIGKILL');
        reject(httpError(504, 'video preview timeout'));
      }, TIMEOUT_MS);
      p.on('error', () => {
        clearTimeout(t);
        reject(httpError(501, 'video preview unavailable'));
      });
      p.on('close', (code) => {
        clearTimeout(t);
        if (code === 0) resolve();
        else {
          console.error('[ffmpeg video]', err.slice(0, 400));
          reject(httpError(415, 'unsupported video'));
        }
      });
    });
    const clip = await fs.readFile(out);
    if (clip.length < 1000) throw httpError(415, 'unsupported video');
    return clip;
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
