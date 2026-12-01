// Anteprima audio: estratto breve, mono, bassa qualità, con segnale acustico periodico.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { httpError } from './token.js';

async function ffmpegBin() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    const m = await import('ffmpeg-static');
    if (m.default) return m.default;
  } catch {}
  return 'ffmpeg';
}

export async function makeExcerpt(buf, seconds = 30) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bx3-'));
  const inp = path.join(dir, 'in.bin');
  const out = path.join(dir, 'out.mp3');
  try {
    await fs.writeFile(inp, buf);
    const bin = await ffmpegBin();
    const beep = `aevalsrc='0.05*sin(2*PI*1500*t)*lt(mod(t,7),0.25)':s=22050:d=${seconds}`;
    const args = [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-t', String(seconds), '-i', inp,
      '-f', 'lavfi', '-i', beep,
      '-filter_complex', '[0:a]aresample=22050,aformat=channel_layouts=mono[a0];[a0][1:a]amix=inputs=2:duration=first[o]',
      '-map', '[o]', '-t', String(seconds),
      '-c:a', 'libmp3lame', '-b:a', '40k', out
    ];
    await new Promise((resolve, reject) => {
      const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      const t = setTimeout(() => { p.kill('SIGKILL'); reject(httpError(504, 'excerpt timeout')); }, 20000);
      p.on('error', () => { clearTimeout(t); reject(httpError(501, 'audio preview unavailable')); });
      p.on('close', (code) => {
        clearTimeout(t);
        if (code === 0) resolve();
        else { console.error('[ffmpeg]', err.slice(0, 400)); reject(httpError(415, 'unsupported audio')); }
      });
    });
    return await fs.readFile(out);
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
