// Disegno lato server (@napi-rs/canvas) per le anteprime: pagine dei PDF e filigrana dei video.
//
// v58: il carattere della filigrana viene dal pacchetto pdfjs-dist (LiberationSans Bold, già incluso nella funzione
// /api/stream). Sui server di Vercel non ci sono caratteri di sistema garantiti: senza un carattere registrato il
// testo della filigrana potrebbe non comparire.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// La cartella si cerca in più posti e vale solo se il carattere c'è davvero: su Vercel ogni funzione ha i suoi file,
// e in alcune manca il package.json di pdfjs-dist (require.resolve fallisce) anche se i caratteri ci sono
// (vercel.json, includeFiles).
function findFontDir() {
  const dirs = [];
  try {
    const require = createRequire(import.meta.url);
    dirs.push(path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts'));
  } catch {}
  const rel = path.join('node_modules', 'pdfjs-dist', 'standard_fonts');
  try {
    dirs.push(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', rel));
  } catch {}
  dirs.push(path.join(process.cwd(), rel));
  for (const d of dirs) {
    try {
      if (fs.existsSync(path.join(d, 'LiberationSans-Bold.ttf'))) return path.resolve(d) + path.sep;
    } catch {}
  }
  return undefined;
}

// Cartella dei caratteri standard di pdfjs (serve anche a pdfjs per disegnare i PDF).
export const FONT_DIR = findFontDir();

let fontOk = null; // null = non ancora provato
// Nome del carattere da usare nei testi disegnati (con riserva sul carattere di sistema).
export const fontFamily = () => (fontOk ? 'BX3Sans, sans-serif' : 'sans-serif');

// pdfjs deve usare le STESSE classi canvas con cui disegniamo (Path2D, DOMMatrix, ImageData),
// altrimenti i caratteri dei font standard falliscono con "Value is none of these types".
export async function loadCanvas() {
  const cv = await import('@napi-rs/canvas');
  for (const k of ['Path2D', 'DOMMatrix', 'ImageData']) {
    if (cv[k]) globalThis[k] = cv[k];
  }
  if (fontOk === null) {
    fontOk = false;
    try {
      if (FONT_DIR && cv.GlobalFonts) fontOk = !!cv.GlobalFonts.registerFromPath(FONT_DIR + 'LiberationSans-Bold.ttf', 'BX3Sans');
    } catch {
      fontOk = false;
    }
  }
  return cv;
}
