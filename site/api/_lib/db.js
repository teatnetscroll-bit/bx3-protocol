// Database su AWS (v21): Amazon Aurora DSQL (compatibile con PostgreSQL), collegato a Vercel con l'integrazione "AWS".
// Ci stanno i link corti (links.js) e il registro delle accettazioni (terms.js).
//
// Nessuna password salvata da nessuna parte. Ad ogni richiesta Vercel dà alla funzione un gettone OIDC firmato;
// con quello AWS rilascia credenziali temporanee per il ruolo scelto dall'integrazione, e con queste il database
// rilascia un gettone di accesso che vale pochi minuti e si usa al posto della password. La connessione è sempre
// cifrata (TLS) e il database cifra i dati a riposo.
//
// Variabili d'ambiente (le crea da sola l'integrazione AWS di Vercel, per Production e Preview):
//   PGHOST (indirizzo del cluster), PGPORT, PGUSER (admin), PGDATABASE (postgres), AWS_REGION, AWS_ROLE_ARN.
//   Altre variabili dell'integrazione (AWS_RESOURCE_ARN, AWS_ACCOUNT_ID, PGSSLMODE) qui non servono.
//
// Le tabelle si creano da sole al primo uso (vedi SCHEMA): non c'è nessun passaggio manuale.
// Particolarità di DSQL gestite qui sotto: nessuna sequenza e nessuna chiave esterna; una sola istruzione di struttura
// (CREATE) per transazione, mai insieme ai dati; gli indici si creano con ASYNC; se due scritture si pestano i piedi
// il database risponde "riprova" (codice 40001, OC000/OC001) e si riprova da soli poche volte.
import { httpError } from './token.js';

// Tempo massimo (ms) per ottenere il gettone, per collegarsi e per ogni istruzione. Oltre: errore pulito, mai un blocco.
const timeoutMs = () => Number(process.env.DB_TIMEOUT_MS) || 4000;
const TOKEN_KEEP_MS = 5 * 60 * 1000; // il gettone di DSQL vale 15 minuti: lo si riusa al massimo 5
const MAX_RETRIES = 5;

export const SCHEMA = {
  tables: [
    // link corti: code = 12 caratteri, pack = pacchetto cifrato (esadecimale), expires_at = scadenza (secondi Unix)
    'CREATE TABLE IF NOT EXISTS bx3_links (code text PRIMARY KEY, pack text NOT NULL, expires_at bigint NOT NULL)',
    // registro delle accettazioni: una riga per link creato, verificabile da sola (chiave pubblica = wallet, messaggio, firma)
    'CREATE TABLE IF NOT EXISTS bx3_acceptances (id text PRIMARY KEY, created_at bigint NOT NULL, wallet text NOT NULL, ' +
      'terms_version text NOT NULL, terms_hash text NOT NULL, link_digest text NOT NULL, bx3_sha256 text NOT NULL, ' +
      'network text NOT NULL, message text NOT NULL, signature text NOT NULL)'
  ],
  indexes: [
    'CREATE INDEX ASYNC IF NOT EXISTS bx3_links_expires ON bx3_links (expires_at)',
    'CREATE INDEX ASYNC IF NOT EXISTS bx3_acceptances_wallet ON bx3_acceptances (wallet, created_at)'
  ]
};

export function dbConfig() {
  const e = process.env;
  const host = String(e.PGHOST || '').trim();
  const region = String(e.AWS_REGION || '').trim();
  const roleArn = String(e.AWS_ROLE_ARN || '').trim();
  if (!host || !region || !roleArn) return null;
  return { host, region, roleArn, port: Number(e.PGPORT) || 5432, user: String(e.PGUSER || 'admin').trim(), database: String(e.PGDATABASE || 'postgres').trim() };
}

export const dbConfigured = () => dbConfig() !== null;

const cleanMsg = (e) => ('(' + ((e && e.code) || '-') + ') ' + String((e && e.message) || e)).replace(/\s+/g, ' ').slice(0, 200);
const pause = (i) => new Promise((r) => setTimeout(r, 25 * 2 ** i + Math.floor(Math.random() * 25)));

function within(promise, ms, what) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(what + ': nessuna risposta in ' + ms + ' ms')), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// Le tre librerie si caricano solo quando serve davvero il database (le altre funzioni non ne pagano il costo di avvio).
let mods = null;
async function loadModules() {
  if (mods) return mods;
  const [pgm, signer, oidc] = await Promise.all([
    import('pg'),
    import('@aws-sdk/dsql-signer'),
    import('@vercel/oidc-aws-credentials-provider')
  ]);
  const Client = pgm.Client || (pgm.default && pgm.default.Client);
  if (!Client || !signer.DsqlSigner || !oidc.awsCredentialsProvider) throw new Error('librerie del database incomplete');
  mods = { Client, DsqlSigner: signer.DsqlSigner, awsCredentialsProvider: oidc.awsCredentialsProvider };
  return mods;
}

let tokenCache = null; // { key, token, until }
async function accessToken(c, m) {
  const key = [c.host, c.region, c.roleArn, c.user].join('|');
  if (tokenCache && tokenCache.key === key && tokenCache.until > Date.now()) return tokenCache.token;
  const signer = new m.DsqlSigner({ hostname: c.host, region: c.region, credentials: m.awsCredentialsProvider({ roleArn: c.roleArn }) });
  const token = await signer.getDbConnectAdminAuthToken(); // l'utente dell'integrazione è "admin"
  tokenCache = { key, token, until: Date.now() + TOKEN_KEEP_MS };
  return token;
}

async function connect() {
  const c = dbConfig();
  if (!c) throw httpError(503, 'database not configured');
  let client = null;
  try {
    const m = await loadModules();
    const password = await within(accessToken(c, m), timeoutMs(), 'gettone di accesso');
    client = new m.Client({
      host: c.host,
      port: c.port,
      user: c.user,
      database: c.database,
      password,
      ssl: true, // sempre cifrato, con controllo del certificato
      connectionTimeoutMillis: timeoutMs(),
      query_timeout: timeoutMs()
    });
    client.on('error', () => {}); // un errore sulla connessione già chiusa non deve mai fermare la funzione
    await client.connect();
    return client;
  } catch (e) {
    tokenCache = null; // al prossimo giro si chiede un gettone nuovo
    if (client) await closeQuiet(client);
    console.error('[db] connessione non riuscita:', cleanMsg(e));
    throw httpError(503, 'database unreachable');
  }
}

async function closeQuiet(client) {
  try {
    await within(client.end(), 1000, 'chiusura');
  } catch {
    // chiusa comunque: la funzione finisce subito dopo
  }
}

const isConflict = (e) => !!e && (e.code === '40001' || e.code === '40P01' || /\bOC00[01]\b/.test(String(e.message || '')));

// Struttura: una istruzione alla volta (DSQL non vuole struttura e dati insieme). "Esiste già" = va bene
// (può succedere se due istanze creano le tabelle nello stesso momento).
async function ddl(client, sql) {
  for (let i = 0; ; i++) {
    try {
      await client.query(sql);
      return;
    } catch (e) {
      if (e && (e.code === '42P07' || e.code === '42710')) return;
      if (isConflict(e) && i < MAX_RETRIES) {
        await pause(i);
        continue;
      }
      throw e;
    }
  }
}

export async function ensureSchema(client) {
  for (const s of SCHEMA.tables) await ddl(client, s);
  for (const s of SCHEMA.indexes) {
    try {
      await ddl(client, s);
    } catch (e) {
      console.error('[db] indice non creato (si va avanti senza):', cleanMsg(e)); // l'indice serve solo a velocizzare
    }
  }
}

// Una istruzione, con due aiuti: se la tabella non esiste ancora (primo uso) si crea la struttura e si riprova;
// se la scrittura è in conflitto con un'altra si riprova da soli poche volte.
async function runQuery(client, text, params) {
  let created = false;
  for (let i = 0; ; i++) {
    try {
      return await client.query(text, params);
    } catch (e) {
      if (e && e.code === '42P01' && !created) {
        created = true;
        await ensureSchema(client);
        continue;
      }
      if (isConflict(e) && i < MAX_RETRIES) {
        await pause(i);
        continue;
      }
      throw e;
    }
  }
}

// Apre la connessione, esegue fn(q) e la chiude sempre. q(testo, parametri) -> { rows, rowCount }.
// Errori: 503 "database not configured" | 503 "database unreachable" | 503 "database error".
export async function withDb(fn) {
  const client = await connect();
  try {
    return await fn((text, params) => runQuery(client, text, params));
  } catch (e) {
    if (e && e.status) throw e;
    console.error('[db] errore:', cleanMsg(e));
    throw httpError(503, 'database error');
  } finally {
    await closeQuiet(client);
  }
}

export const dbQuery = (text, params) => withDb((q) => q(text, params));
