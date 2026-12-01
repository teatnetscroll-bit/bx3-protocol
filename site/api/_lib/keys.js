// Segreti del server: VAULT_SECRET (cifra i link bx3) e STREAM_SECRET (cifra i gettoni di anteprima e download).
//
// NESSUN valore di riserva: se la variabile manca o ha meno di 32 caratteri il server rifiuta di lavorare
// (errore 500 "server misconfigured") invece di ripiegare su una chiave che non è segreta.
//
// ROTAZIONE (cambiare chiave senza rompere i link già creati):
//   1. su Vercel: VAULT_SECRET_PREV = il VECCHIO valore di VAULT_SECRET; VAULT_SECRET = il valore nuovo; Redeploy.
//   2. i link nuovi sono cifrati con la chiave nuova; quelli vecchi si aprono ancora (si prova prima la nuova, poi la PREV).
//   3. quando i link vecchi sono scaduti (o non ti servono più) cancelli VAULT_SECRET_PREV e fai Redeploy.
// Lo stesso vale per STREAM_SECRET / STREAM_SECRET_PREV (i gettoni durano pochi minuti: basta qualche minuto).
import crypto from 'node:crypto';

const MIN_LEN = 32;

function misconfigured() {
  const e = new Error('server misconfigured');
  e.status = 500;
  return e;
}

// [attuale] oppure [attuale, precedente]. Per cifrare si usa SEMPRE la prima; per leggere si prova in ordine.
function secrets(currentName, prevName) {
  const cur = process.env[currentName];
  if (typeof cur !== 'string' || cur.length < MIN_LEN) throw misconfigured();
  const list = [cur];
  const prev = process.env[prevName];
  if (prev !== undefined && prev !== '') {
    // Valore troncato o sbagliato: meglio fermarsi che accettare in silenzio una chiave debole.
    if (typeof prev !== 'string' || prev.length < MIN_LEN) throw misconfigured();
    if (prev !== cur) list.push(prev);
  }
  return list;
}

// v28: le versioni di prova (rete di prova "devnet": anteprime su Vercel, prove) ricavano chiavi DIVERSE da quelle
// del sito vero, anche se su Vercel i segreti sono gli stessi. Così una versione di prova, dove i soldi sono finti,
// non può aprire i link veri né i loro gettoni. Sul sito vero (NETWORK=mainnet) le chiavi sono identiche a prima:
// i link già creati si aprono come sempre.
const netTag = () => (process.env.NETWORK === 'mainnet' ? '' : 'devnet:');

export const vaultKeys = () =>
  secrets('VAULT_SECRET', 'VAULT_SECRET_PREV').map((s) => crypto.createHash('sha256').update('bx3-vault:' + netTag() + s).digest());

export const streamKeys = () =>
  secrets('STREAM_SECRET', 'STREAM_SECRET_PREV').map((s) => crypto.createHash('sha256').update(netTag() + s).digest());
