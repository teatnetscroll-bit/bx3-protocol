// Legge l'elenco dei file di uno ZIP (directory centrale). Il contenuto non viene mai scritto su disco
// né eseguito; solo gli ZIP annidati vengono decompressi IN MEMORIA, con limiti, per controllarli.
import zlib from 'node:zlib';

function clean(s) {
  return s.replace(/[\u0000-\u001f\u007f]/g, '?').slice(0, 120);
}

// Trova la directory centrale. null = non è uno ZIP leggibile (o è ZIP64, non supportato).
function locate(buf) {
  if (buf.length < 22) return null;
  const min = Math.max(0, buf.length - 22 - 65535);
  let e = -1;
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      e = i;
      break;
    }
  }
  if (e < 0) return null;
  const total = buf.readUInt16LE(e + 10);
  const cdOff = buf.readUInt32LE(e + 16);
  if (cdOff === 0xffffffff || total === 0xffff) return null; // ZIP64: non supportato, niente elenco
  return { total, cdOff };
}

export function listZip(buf, maxEntries = 200) {
  const loc = locate(buf);
  if (!loc) return null;
  const { total, cdOff } = loc;

  const entries = [];
  let p = cdOff;
  for (let i = 0; i < total && p + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const flags = buf.readUInt16LE(p + 8);
    const size = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    if (p + 46 + nlen > buf.length) break;
    if (entries.length < maxEntries) {
      entries.push({ name: clean(buf.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nlen)), size });
    }
    p += 46 + nlen + xlen + clen;
  }
  return { count: total, entries, truncated: total > entries.length };
}

// Estensioni di file eseguibili o di script che girano da soli sul computer.
// v55: in più i formati che su Windows/macOS/Linux eseguono o installano qualcosa con un doppio clic e che si usano
// per diffondere virus (console MMC, comandi di Esplora risorse, guide .chm, script .jse/.wsc, pacchetti di installazione
// moderni come .msi già bloccato: .msix/.appx/.appinstaller, ClickOnce, .pkg di macOS, AppImage di Linux).
export const EXEC_EXTS = new Set([
  'exe', 'dll', 'scr', 'com', 'bat', 'cmd', 'msi', 'msp', 'ps1', 'psm1',
  'vbs', 'vbe', 'wsf', 'wsh', 'hta', 'pif', 'cpl', 'lnk', 'reg',
  'msc', 'scf', 'chm', 'jse', 'wsc', 'gadget', 'application',
  'msix', 'msixbundle', 'appx', 'appxbundle', 'appinstaller', 'pkg', 'mpkg', 'appimage'
]);

// v55: estensioni fino a 16 caratteri (prima 8: ".appinstaller" o ".msixbundle" sfuggivano al controllo).
export function extOf(name) {
  const m = /\.([A-Za-z0-9]{1,16})\s*$/.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

// Archivi che non sappiamo aprire: se ce n'è uno dentro lo ZIP, diciamo all'acquirente che non è ispezionabile.
// v55: anche le immagini disco .vhd, .vhdx e .dmg, usate per far arrivare programmi senza i controlli del sistema
// (.img no: molte mod di giochi contengono file .img che sono semplici archivi di dati).
export const OPAQUE_ARCHIVES = new Set([
  'rar', '7z', 'gz', 'tgz', 'tar', 'bz2', 'xz', 'zst', 'cab', 'iso', 'lzh', 'ace', 'vhd', 'vhdx', 'dmg'
]);
const DOS_STUB = Buffer.from('This program cannot be run in DOS mode', 'latin1');

const NEST_MAX_DEPTH = 2;             // ZIP dentro ZIP dentro ZIP: oltre, "non ispezionabile"
const NEST_MAX_ENTRY = 30 * 1024 * 1024; // un singolo ZIP annidato: max 30 MB decompressi
const NEST_MAX_TOTAL = 100 * 1024 * 1024; // in totale per file: max 100 MB decompressi
const NEST_MAX_COUNT = 20;            // al massimo 20 ZIP annidati

// Legge (in memoria) i dati di una voce dello ZIP. null se non è possibile (metodo ignoto, troppo grande...).
function readEntry(buf, off, method, csize, cap) {
  if (off + 30 > buf.length || buf.readUInt32LE(off) !== 0x04034b50) return null;
  const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
  if (start + csize > buf.length) return null;
  const raw = buf.subarray(start, start + csize);
  if (method === 0) return raw.length <= cap ? raw : null;
  if (method === 8) {
    try {
      return zlib.inflateRawSync(raw, { maxOutputLength: cap });
    } catch {
      return null;
    }
  }
  return null;
}

// Riepilogo di sicurezza di TUTTE le voci dello ZIP (non solo le prime 200) e degli ZIP annidati.
// null = non analizzabile (non ZIP o ZIP64). broken = la directory è troncata o incoerente.
// opaque = dentro c'è qualcosa che non abbiamo potuto aprire (archivio ignoto, troppo grande o troppo annidato).
export function zipSummary(buf, depth = 0, budget = { bytes: NEST_MAX_TOTAL, count: NEST_MAX_COUNT }) {
  const loc = locate(buf);
  if (!loc) return null;
  const { total, cdOff } = loc;
  const out = {
    count: total, uncompressed: 0, encrypted: false, exec: [], traversal: false,
    macro: false, broken: false, opaque: false, dosStub: false
  };
  const seen = new Set();
  const nested = [];
  let p = cdOff;
  let i = 0;
  for (; i < total; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    if (p + 46 + nlen > buf.length) break;
    const name = buf.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nlen);
    out.uncompressed += size;
    if (flags & 1) out.encrypted = true;
    const ext = extOf(name);
    if (EXEC_EXTS.has(ext) && !seen.has(ext)) {
      seen.add(ext);
      out.exec.push(ext);
    }
    // Percorsi che escono dalla cartella di estrazione (Zip Slip) o assoluti.
    if (/(^|[\\/])\.\.([\\/]|$)/.test(name) || /^([\\/]|[A-Za-z]:)/.test(name)) out.traversal = true;
    if (/vbaProject\.bin$/i.test(name)) out.macro = true;
    if (OPAQUE_ARCHIVES.has(ext)) out.opaque = true;
    if (ext === 'zip' && !(flags & 1) && size > 0) nested.push({ off, method, csize, size });
    p += 46 + nlen + xlen + clen;
  }
  if (i < total) out.broken = true;

  // ZIP dentro lo ZIP: li apriamo in memoria (con limiti) e ne uniamo i risultati.
  for (const e of nested) {
    if (depth >= NEST_MAX_DEPTH || budget.count <= 0 || e.size > NEST_MAX_ENTRY || budget.bytes < e.size) {
      out.opaque = true;
      continue;
    }
    budget.count--;
    budget.bytes -= e.size;
    const inner = readEntry(buf, e.off, e.method, e.csize, NEST_MAX_ENTRY);
    const s = inner && zipSummary(inner, depth + 1, budget);
    if (!s || s.broken) {
      out.opaque = true;
      continue;
    }
    if (inner.indexOf(DOS_STUB) !== -1) out.dosStub = true;
    out.uncompressed += s.uncompressed;
    out.encrypted = out.encrypted || s.encrypted;
    out.traversal = out.traversal || s.traversal;
    out.macro = out.macro || s.macro;
    out.opaque = out.opaque || s.opaque;
    out.dosStub = out.dosStub || s.dosStub;
    for (const x of s.exec) {
      if (!seen.has(x)) {
        seen.add(x);
        out.exec.push(x);
      }
    }
  }
  return out;
}
