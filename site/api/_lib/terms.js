// Accettazione delle condizioni (v20, registro su AWS dalla v21): chi crea un link firma con il wallet che incassa; il server verifica la firma
// e la scrive in un registro. Senza firma valida e senza registrazione il link NON viene creato.
//
// Cosa firma il venditore (testo identico lato sito e lato server, vedi acceptanceMessage):
//   versione e impronta (SHA-256) dei testi legali, il suo wallet, l'impronta dei dati del link, la rete e l'ora.
// Il server non si fida di ciò che dice il sito: ricostruisce il messaggio dai PROPRI valori (versione, impronta, rete),
// controlla la firma ed25519 con la chiave pubblica del wallet del venditore (cioè del wallet che incassa) e solo dopo registra.
//
// Registro: tabella bx3_acceptances nel database AWS dei link corti (Amazon Aurora DSQL, vedi db.js), una riga per link creato:
//   id = identificativo casuale, created_at = ora di registrazione (secondi Unix), wallet,
//   terms_version = versione dei testi, terms_hash = impronta SHA-256 dei testi,
//   link_digest = impronta dei dati del link, bx3_sha256 = impronta SHA-256 del pacchetto bx3 (lega l'accettazione a quel link),
//   network = rete, message = messaggio firmato per intero, signature = firma (esadecimale).
// Ogni riga è verificabile da sola: chiave pubblica = il wallet, messaggio = message, firma = signature.
// Le righe non si cancellano mai da qui (la pulizia giornaliera tocca solo i link corti scaduti).
// Non si registrano indirizzi IP, né il file, né il suo indirizzo, né la descrizione (solo la loro impronta).
//
// Il registro è obbligatorio: se non si riesce a scriverlo (database non collegato, spento, pieno) il server risponde 503
// "registry unavailable" e il link non viene consegnato. I link già creati e i pagamenti non ne risentono.
import crypto from 'node:crypto';
import { httpError } from './token.js';
import { b58decode32 } from './escrow.js';
import { TERMS_VERSION, TERMS_HASH, termsNetwork } from './legal.js';
import { dbQuery } from './db.js';

const MAX_SKEW = 300; // secondi di differenza ammessi tra l'ora firmata e quella del server (come per le altre firme)
const NL = String.fromCharCode(10);
const nowSec = () => Math.floor(Date.now() / 1000);

// Impronta dei dati del link che si sta creando. NON include il file segreto (resta cifrato nel pacchetto).
export function linkDigest({ w, amt, tok, desc, prev }) {
  return crypto.createHash('sha256').update(JSON.stringify(['BX3-LINK', w, amt, tok, desc, prev]), 'utf8').digest('hex');
}

// Il messaggio che Phantom mostra e il venditore firma. Solo ASCII: nessun problema di codifica tra sito e server.
export function acceptanceMessage({ version, hash, wallet, digest, net, ts }) {
  const when = new Date(ts * 1000).toISOString().slice(0, 19) + 'Z';
  return [
    'BEEXTREE - Terms acceptance / Accettazione condizioni',
    'I have read and accept the BEEXTREE terms. I am solely responsible for the goods and content sold through the link I create.',
    "Ho letto e accetto le condizioni BEEXTREE. Sono l'unico responsabile dei beni e dei contenuti venduti con il link che creo.",
    'Version: ' + version,
    'Text SHA-256: ' + hash,
    'Wallet: ' + wallet,
    'Link SHA-256: ' + digest,
    'Network: ' + net,
    'Time (UTC): ' + when,
    'Timestamp: ' + ts
  ].join(NL);
}

// Controlla l'accettazione allegata alla richiesta di creazione ("seal"). Non scrive nulla.
// Errori: 400 terms required | 409 terms outdated | 401 signature expired | 401 terms signature.
export function verifyAcceptance(body) {
  const t = body && body.terms;
  if (!t || typeof t !== 'object' || Array.isArray(t)) throw httpError(400, 'terms required');
  if (t.v !== TERMS_VERSION || t.h !== TERMS_HASH) throw httpError(409, 'terms outdated');
  if (!Number.isInteger(t.ts) || Math.abs(nowSec() - t.ts) > MAX_SKEW) throw httpError(401, 'signature expired');
  if (typeof t.sig !== 'string' || !/^[0-9a-f]{128}$/i.test(t.sig)) throw httpError(401, 'terms signature');
  const pub = b58decode32(body.w);
  if (!pub) throw httpError(400, 'invalid fields');
  const net = termsNetwork();
  const digest = linkDigest(body);
  const message = acceptanceMessage({ version: TERMS_VERSION, hash: TERMS_HASH, wallet: body.w, digest, net, ts: t.ts });
  let ok = false;
  try {
    const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pub]);
    const key = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
    ok = crypto.verify(null, Buffer.from(message, 'utf8'), key, Buffer.from(t.sig, 'hex'));
  } catch {
    ok = false;
  }
  if (!ok) throw httpError(401, 'terms signature');
  return { message, sig: t.sig.toLowerCase(), digest, version: TERMS_VERSION, hash: TERMS_HASH, net };
}

// Scrive l'accettazione nel registro (dopo che il pacchetto è stato creato, prima di consegnarlo).
// Se non si riesce: 503 "registry unavailable" e il link non viene consegnato.
export async function recordAcceptance(acc, { w, bx3 }) {
  try {
    await dbQuery(
      'INSERT INTO bx3_acceptances (id, created_at, wallet, terms_version, terms_hash, link_digest, bx3_sha256, network, message, signature) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [
        crypto.randomUUID(),
        nowSec(),
        w,
        acc.version,
        acc.hash,
        acc.digest,
        crypto.createHash('sha256').update(String(bx3), 'utf8').digest('hex'),
        acc.net,
        acc.message,
        acc.sig
      ]
    );
  } catch (e) {
    console.error('[terms] registro non scritto:', e.message);
    throw httpError(503, 'registry unavailable');
  }
}
