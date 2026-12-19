// Controlli sul file PRIMA di creare il link. Nessun servizio esterno: lavora sui byte già scaricati dal server.
//
// NON è un antivirus. Ferma i casi evidenti e segnala all'acquirente i rischi tipici:
//   - blocca: file di prova EICAR, eseguibili diretti (.exe, script...), PDF che lanciano programmi,
//             ZIP con percorsi pericolosi, file/wallet in blocklist
//   - segnala (l'acquirente lo legge PRIMA di pagare): ZIP con eseguibili (anche in ZIP annidati), ZIP cifrato/non ispezionabile,
//             ZIP "bomba", PDF/Office con script, macro o file incorporati
//
// Variabili d'ambiente opzionali su Vercel:
//   BLOCKED_SHA256   impronte (SHA-256) di file da vietare, separate da virgola/spazio/a capo
//   BLOCKED_WALLETS  wallet venditore da vietare, separati da virgola/spazio/a capo
//   ALLOW_EXECUTABLES=1  consente gli eseguibili diretti (restano segnalati all'acquirente)
import { zipSummary, extOf, EXEC_EXTS, OPAQUE_ARCHIVES } from './zipdir.js';

// Stringa di prova standard degli antivirus (innocua). Costruita a pezzi per non farla scambiare
// per un file infetto mentre si scarica o si carica questo codice.
const EICAR = Buffer.from(
  ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!', '$H+H*'].join(''),
  'latin1'
);
const DOS_STUB = Buffer.from('This program cannot be run in DOS mode', 'latin1');
const OLE_MAGIC = Buffer.from('d0cf11e0a1b11ae1', 'hex');
const VBA_PROJECT = Buffer.from('_VBA_PROJECT', 'utf16le');

const GIB = 1024 * 1024 * 1024;
const MIB = 1024 * 1024;

function listFromEnv(name, lower) {
  return new Set(
    String(process.env[name] || '')
      .split(/[\s,;]+/)
      .map((s) => (lower ? s.trim().toLowerCase() : s.trim()))
      .filter(Boolean)
  );
}

// Blocklist manuale: impronte di file e wallet venditori vietati.
export function isBlocked({ sha256, wallet }) {
  if (sha256 && listFromEnv('BLOCKED_SHA256', true).has(String(sha256).toLowerCase())) return true;
  if (wallet && listFromEnv('BLOCKED_WALLETS', false).has(String(wallet))) return true;
  return false;
}

// Il file inizia come un programma eseguibile? (Windows, Linux, macOS, script con #!, collegamenti .lnk)
function execMagic(b) {
  if (b.length >= 2 && b[0] === 0x4d && b[1] === 0x5a) return true; // MZ: .exe .dll .scr .sys
  if (b.length >= 4 && b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) return true; // ELF
  if (b.length >= 4) {
    const m = b.readUInt32BE(0);
    if (m === 0xfeedface || m === 0xfeedfacf || m === 0xcefaedfe || m === 0xcffaedfe) return true; // Mach-O
  }
  if (b.length >= 2 && b[0] === 0x23 && b[1] === 0x21) return true; // #! script
  if (b.length >= 8 && b.readUInt32LE(0) === 0x4c && b.readUInt32LE(4) === 0x00021401) return true; // .lnk
  return false;
}

// Cerca un "nome" PDF (es. /JavaScript) controllando che non sia il prefisso di un altro nome.
function hasPdfName(buf, name) {
  const n = Buffer.from(name, 'latin1');
  let i = 0;
  while ((i = buf.indexOf(n, i)) !== -1) {
    const c = buf[i + n.length];
    const letter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
    if (!letter) return true;
    i += n.length;
  }
  return false;
}

// v55: file venduti DA SOLI (non dentro uno ZIP).
// - Scorciatoie e file di installazione che fanno partire altro: bloccati come gli eseguibili.
const DIRECT_BLOCK_EXTS = new Set(['url', 'website', 'inf']);
// - Script per il browser o per Windows (.js si apre con un doppio clic): l'acquirente viene avvisato ("contenuti attivi").
const DIRECT_SCRIPT_EXTS = new Set(['js', 'mjs']);
// - Pagine web e SVG: avviso solo se dentro ci sono davvero script, eventi o reindirizzamenti.
const DIRECT_PAGE_EXTS = new Set(['html', 'htm', 'xhtml', 'shtml', 'svg', 'mht', 'mhtml']);
const ACTIVE_PAGE =
  /<script|javascript:|<iframe|<object|<embed|http-equiv\s*=\s*["']?refresh|\son(?:load|error|click|dblclick|mouse\w+|pointer\w+|key\w+|focus\w*|blur|submit|change|input|touch\w+|animation\w+|transition\w+|begin|toggle|wheel|drag\w*|drop|copy|paste|beforeunload|unload|pageshow|hashchange|message|resize|scroll|show|play\w*)\s*=/i;

// Archivi e immagini disco che il server non sa aprire, riconosciuti dai primi byte (anche se il nome dice ".pdf").
function opaqueArchiveMagic(b) {
  if (b.length >= 6 && b.subarray(0, 6).toString('latin1') === 'Rar!\x1a\x07') return true; // RAR
  if (b.length >= 6 && b[0] === 0x37 && b[1] === 0x7a && b[2] === 0xbc && b[3] === 0xaf && b[4] === 0x27 && b[5] === 0x1c) return true; // 7z
  if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) return true; // gzip
  if (b.length >= 6 && b[0] === 0xfd && b.subarray(1, 6).toString('latin1') === '7zXZ\x00') return true; // xz
  if (b.length >= 3 && b.subarray(0, 3).toString('latin1') === 'BZh') return true; // bzip2
  if (b.length >= 4 && b.subarray(0, 4).toString('latin1') === 'MSCF') return true; // cab
  if (b.length >= 4 && b.readUInt32LE(0) === 0xfd2fb528) return true; // zstd
  if (b.length >= 0x8006 && b.subarray(0x8001, 0x8006).toString('latin1') === 'CD001') return true; // ISO
  if (b.length >= 8 && b.subarray(0, 8).toString('latin1') === 'vhdxfile') return true; // VHDX
  return false;
}

// Restituisce { block: null | 'malware' | 'executable', flags: ['exe'|'enc'|'bomb'|'act', ...] }
export function scanFile({ buf, kind, name, sha256 }) {
  if (buf.indexOf(EICAR) !== -1) return { block: 'malware', flags: [] };
  if (isBlocked({ sha256 })) return { block: 'blocked', flags: [] };

  const flags = new Set();

  if (kind !== 'zip') {
    // Eseguibile diretto: dal contenuto, dal nome o dal tipico "stub" DOS nascosto dentro altri file.
    const ext = extOf(name);
    const isExec = execMagic(buf) || EXEC_EXTS.has(ext) || DIRECT_BLOCK_EXTS.has(ext) || buf.indexOf(DOS_STUB) !== -1;
    if (isExec) {
      if (process.env.ALLOW_EXECUTABLES !== '1') return { block: 'executable', flags: [] };
      flags.add('exe');
    }
    if (kind === 'other') {
      if (DIRECT_SCRIPT_EXTS.has(ext)) flags.add('act');
      if (DIRECT_PAGE_EXTS.has(ext) && ACTIVE_PAGE.test(buf.subarray(0, 2 * MIB).toString('latin1'))) flags.add('act');
      // Archivio o immagine disco venduti da soli: il contenuto non si può vedere, l'acquirente lo sa prima di pagare.
      if (OPAQUE_ARCHIVES.has(ext) || opaqueArchiveMagic(buf)) flags.add('enc');
    }
  }

  if (kind === 'pdf') {
    if (hasPdfName(buf, '/Launch')) return { block: 'malware', flags: [] }; // lancia programmi
    if (
      hasPdfName(buf, '/JavaScript') || hasPdfName(buf, '/JS') ||
      hasPdfName(buf, '/EmbeddedFile') || hasPdfName(buf, '/RichMedia')
    ) flags.add('act');
  }

  if (kind === 'zip') {
    const z = zipSummary(buf);
    if (!z || z.broken) {
      flags.add('enc'); // non ispezionabile: lo diciamo all'acquirente
    } else {
      if (z.traversal) return { block: 'malware', flags: [] };
      if (z.encrypted || z.opaque) flags.add('enc'); // password, o archivio che non abbiamo potuto aprire
      if (z.exec.length || z.dosStub || buf.indexOf(DOS_STUB) !== -1) flags.add('exe');
      if (z.macro) flags.add('act');
      if (z.uncompressed > 2 * GIB || (z.uncompressed > 100 * MIB && z.uncompressed / buf.length > 200)) {
        flags.add('bomb');
      }
    }
  }

  // Documenti Office "vecchio stile" (.doc, .xls) con macro VBA.
  if (buf.length > 8 && buf.subarray(0, 8).equals(OLE_MAGIC) && buf.indexOf(VBA_PROJECT) !== -1) {
    flags.add('act');
  }

  return { block: null, flags: [...flags] };
}
