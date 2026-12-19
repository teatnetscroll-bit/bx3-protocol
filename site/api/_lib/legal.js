// Testi legali per chi crea un link (v20): condizioni d'uso + informativa privacy.
//
// Testi approvati dal legale (comunicato dal titolare il 29 novembre 2026). Rispetto al testo provvisorio della v20: tolti i
// segnalini provvisori, i segnaposto (titolare, e-mail, foro, verifiche) e la frase sull'e-mail dei diritti; "10 anni" resta.
// Poi, su richiesta del titolare (non visti dal legale): il fornitore del database è AWS e, dalla v23 (1 dicembre 2026), il punto 7
// dice che si usa la mainnet con token reali. Questi testi vanno riletti dal legale.
// Versione 2026-12-01-2: nell'informativa (italiano e inglese) aggiunta la riga sulle statistiche di visita anonime
// (Vercel Web Analytics, senza cookie), testo comunicato come approvato dal titolare il 1 dicembre 2026.
// Versione 2026-12-19-1 (v57, copia di garanzia del file): nelle condizioni, in fondo al punto 2, la frase con cui il
// Venditore autorizza la copia cifrata per al massimo 7 giorni; nell'informativa la copia tra i dati trattati, la sua
// durata e AWS come fornitore anche delle copie. Testo comunicato come approvato dal titolare il 19 dicembre 2026.
//
// Regola d'oro: se cambi anche una sola parola, cambia TERMS_VERSION. La versione e l'impronta (hash) di questi
// testi finiscono nel messaggio che il venditore firma con il wallet e nel registro delle accettazioni: serve a
// dimostrare QUALE testo è stato accettato. Conserva ogni versione (per esempio tenendo gli zip di ogni rilascio).
//
// Il testo di riferimento è l'italiano; l'inglese è una traduzione di cortesia. L'impronta copre tutti i testi.
import crypto from 'node:crypto';

export const TERMS_VERSION = '2026-12-19-1';
export const LEGAL_LANGS = ['it', 'en'];

// Rete in cui gira il sito (scritta anche nel messaggio firmato).
export const termsNetwork = () => (process.env.NETWORK === 'mainnet' ? 'mainnet' : 'devnet');

const IT_TERMS = `CONDIZIONI D'USO PER CHI CREA UN LINK

1. Che cos'è BEEXTREE
BEEXTREE (B*3) è un software che facilita lo scambio sicuro di file digitali tra due persone: chi crea il link («Venditore») e chi paga («Acquirente»). BEEXTREE non è venditore, acquirente, intermediario, agente, depositario o garante dello scambio e non è parte del contratto tra Venditore e Acquirente.

2. Responsabilità di chi crea il link
Chi crea il link è l'unico responsabile: (a) del file e dei suoi contenuti, della loro liceità e dei diritti necessari per venderli (diritto d'autore, licenze, dati personali di terzi); (b) della descrizione, dell'anteprima e del prezzo; (c) di quanto promette all'Acquirente: consegna, reclami, rimborsi, imposte, fatturazione e obblighi verso i consumatori; (d) dell'esattezza dell'indirizzo del wallet su cui riceve il pagamento. La responsabilità dei beni scambiati ricade interamente su di lui. Creando il link, il Venditore autorizza BEEXTREE a fare e conservare per al massimo 7 giorni una copia cifrata del file, al solo scopo di consegnarla all'Acquirente che ha pagato.

3. Fondi e regole del pagamento
I pagamenti avvengono sulla blockchain Solana, tra wallet, tramite un contratto pubblico (smart contract). BEEXTREE non custodisce fondi e non può spostarli, bloccarli, annullarli o restituirli. Il contratto applica queste regole: l'Acquirente blocca nel contratto l'importo più la commissione di protocollo (0,01); può annullare e riavere l'importo, meno la commissione, solo entro 90 secondi; poi il pagamento va al Venditore quando l'Acquirente lo conferma o, comunque, dopo 15 minuti. Non esiste un arbitro né un servizio che possa annullare o rimborsare un pagamento: le operazioni sulla blockchain sono definitive.

4. Esclusione di responsabilità
Nei limiti consentiti dalla legge, BEEXTREE non risponde: della qualità, dell'esistenza, della titolarità, della liceità o della consegna dei beni e dei contenuti scambiati; delle controversie tra Venditore e Acquirente; delle perdite dovute a errori di indirizzo, perdita di chiavi o di accesso al wallet, congestione o malfunzionamenti della blockchain, di Phantom, di Google Drive o di altri servizi di terzi; delle interruzioni del servizio. Resta ferma la responsabilità che la legge non permette di escludere (dolo, colpa grave, diritti inderogabili dei consumatori).

5. Manleva
Il Venditore tiene indenne BEEXTREE da richieste, danni e spese che derivino da pretese di terzi o dell'Acquirente legate ai contenuti venduti o al comportamento del Venditore.

6. Contenuti vietati e blocchi
È vietato vendere file illeciti, che violano diritti altrui, che contengono virus o codice dannoso o che sfruttano minori. BEEXTREE può bloccare link, file o wallet dopo una segnalazione o un controllo di sicurezza e può comunicare dati alle autorità quando la legge lo richiede.

7. Rete
Il servizio funziona sulla rete principale di Solana (mainnet): i pagamenti usano token reali (EURC o USDC) e sono definitivi.

8. Firma e registro
Collegando il wallet e firmando il messaggio, il Venditore dichiara di aver letto e di accettare queste condizioni. La firma è gratuita: non sposta fondi e non è un pagamento. BEEXTREE registra l'accettazione per poterla dimostrare: indirizzo del wallet, firma, data e ora, versione e impronta (hash) di questi testi, impronta dei dati del link (vedi l'Informativa privacy).

9. Legge e foro
Si applica la legge italiana. Restano ferme le norme inderogabili a tutela dei consumatori.`;

const IT_PRIVACY = `INFORMATIVA PRIVACY (art. 13 GDPR)

Quali dati trattiamo
- Indirizzo pubblico del wallet del Venditore e, per ogni link creato, la firma di accettazione, la data e l'ora, la versione e l'impronta (hash) dei testi accettati e l'impronta dei dati del link.
- Il pacchetto del link (descrizione, importo, wallet, indirizzo del file), conservato in forma cifrata dentro il link e, se si usa il link corto, nel database.
- Una copia cifrata del file acquistato, fatta poco prima che l'Acquirente confermi il pagamento al Venditore, per consegnargli il file anche se il Venditore lo toglie o lo cambia su Google Drive.
- Dati tecnici (indirizzo IP, orari, errori) nei registri dei server, per sicurezza e funzionamento.
- Statistiche di visita anonime (pagine viste, sito di provenienza, paese, tipo di dispositivo), raccolte da Vercel Web Analytics senza cookie, per capire come viene usato il sito (art. 6.1.f GDPR).
- Le operazioni sulla blockchain Solana sono pubbliche e non dipendono da BEEXTREE.
Non chiediamo nome, documenti o e-mail a chi usa il servizio.

Perché e su quale base
- Fornire il servizio richiesto: creare il link e consentire il pagamento (art. 6.1.b GDPR).
- Conservare la prova dell'accettazione delle condizioni e difendere diritti in giudizio (art. 6.1.f).
- Sicurezza, prevenzione di abusi e frodi, blocco di contenuti vietati (art. 6.1.f).
- Obblighi di legge (art. 6.1.c).
Il conferimento dei dati è necessario per creare il link: senza la firma non si può procedere.

Per quanto tempo
- Registro delle accettazioni: 10 anni.
- Link corto nel database: fino alla scadenza del link più 7 giorni (al massimo un anno per i link senza scadenza).
- Copia cifrata del file acquistato: al massimo 7 giorni, poi viene cancellata automaticamente.
- Registri tecnici: per il tempo previsto dal fornitore dell'hosting.
I dati scritti sulla blockchain sono pubblici e non si possono cancellare.

Chi li riceve
Fornitori tecnici che trattano i dati per nostro conto: Vercel Inc. (hosting), Amazon Web Services (database e copie temporanee cifrate dei file acquistati), Google (Drive, dove il Venditore conserva il file) e il fornitore del collegamento alla rete Solana. Alcuni hanno sede fuori dall'Unione europea: i trasferimenti avvengono con le garanzie previste dalla legge. Autorità, se la legge lo richiede.

I tuoi diritti
Puoi chiedere accesso, rettifica, cancellazione, limitazione, opposizione e portabilità. La cancellazione può essere limitata quando i dati servono a far valere o difendere un diritto o per obbligo di legge, e non è possibile per i dati scritti sulla blockchain. Puoi proporre reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).`;

const EN_TERMS = `TERMS OF USE FOR WHOEVER CREATES A LINK

The Italian text is the reference version; this English text is a courtesy translation.

1. What BEEXTREE is
BEEXTREE (B*3) is software that makes the secure exchange of digital files between two people easier: the person who creates the link (the "Seller") and the person who pays (the "Buyer"). BEEXTREE is not a seller, buyer, broker, agent, custodian or guarantor of the exchange and is not a party to the contract between Seller and Buyer.

2. Responsibility of whoever creates the link
The person who creates the link is solely responsible for: (a) the file and its contents, their lawfulness and the rights needed to sell them (copyright, licences, third-party personal data); (b) the description, the preview and the price; (c) what is promised to the Buyer: delivery, complaints, refunds, taxes, invoicing and consumer obligations; (d) the accuracy of the wallet address that receives the payment. Responsibility for the goods exchanged rests entirely with the Seller. By creating the link, the Seller authorizes BEEXTREE to make and keep, for no more than 7 days, an encrypted copy of the file, for the sole purpose of delivering it to the Buyer who has paid.

3. Funds and payment rules
Payments take place on the Solana blockchain, wallet to wallet, through a public contract (smart contract). BEEXTREE does not hold funds and cannot move, freeze, cancel or return them. The contract applies these rules: the Buyer locks the amount plus the protocol fee (0.01) in the contract; the Buyer can cancel and get the amount back, minus the fee, only within 90 seconds; after that the payment goes to the Seller when the Buyer confirms it or, in any case, after 15 minutes. There is no arbiter and no service that can cancel or refund a payment: blockchain operations are final.

4. Exclusion of liability
To the extent permitted by law, BEEXTREE is not liable for: the quality, existence, ownership, lawfulness or delivery of the goods and contents exchanged; disputes between Seller and Buyer; losses caused by address errors, loss of keys or of access to the wallet, congestion or failures of the blockchain, of Phantom, of Google Drive or of other third-party services; service interruptions. Liability that the law does not allow to be excluded remains (wilful misconduct, gross negligence, mandatory consumer rights).

5. Indemnity
The Seller holds BEEXTREE harmless from claims, damages and costs arising from claims by third parties or by the Buyer relating to the contents sold or to the Seller's conduct.

6. Prohibited contents and blocking
It is forbidden to sell unlawful files, files that infringe the rights of others, files containing viruses or harmful code, or material that exploits minors. BEEXTREE may block links, files or wallets after a report or a security check and may disclose data to the authorities when the law requires it.

7. Network
The service runs on the Solana main network (mainnet): payments use real tokens (EURC or USDC) and are final.

8. Signature and register
By connecting the wallet and signing the message, the Seller declares to have read and to accept these terms. The signature is free: it does not move funds and is not a payment. BEEXTREE records the acceptance in order to prove it: wallet address, signature, date and time, version and hash of these texts, hash of the link data (see the Privacy notice).

9. Law and jurisdiction
Italian law applies. Mandatory consumer protection rules remain unaffected.`;

const EN_PRIVACY = `PRIVACY NOTICE (Art. 13 GDPR)

The Italian text is the reference version.

What data we process
- The public wallet address of the Seller and, for each link created, the acceptance signature, date and time, version and hash of the accepted texts and the hash of the link data.
- The link package (description, amount, wallet, file address), kept in encrypted form inside the link and, if the short link is used, in the database.
- An encrypted copy of the purchased file, made shortly before the Buyer confirms the payment to the Seller, so that the file can be delivered even if the Seller removes or changes it on Google Drive.
- Technical data (IP address, times, errors) in the server logs, for security and operation.
- Anonymous visit statistics (pages viewed, referring site, country, device type), collected by Vercel Web Analytics without cookies, to understand how the site is used (Art. 6.1.f GDPR).
- Operations on the Solana blockchain are public and do not depend on BEEXTREE.
We do not ask users for their name, documents or e-mail.

Why and on what legal basis
- To provide the requested service: creating the link and allowing the payment (Art. 6.1.b GDPR).
- To keep proof that the terms were accepted and to defend legal claims (Art. 6.1.f).
- Security, prevention of abuse and fraud, blocking of prohibited contents (Art. 6.1.f).
- Legal obligations (Art. 6.1.c).
Providing the data is necessary to create the link: without the signature it is not possible to proceed.

For how long
- Register of acceptances: 10 years.
- Short link in the database: until the link expires plus 7 days (at most one year for links without an expiry).
- Encrypted copy of the purchased file: 7 days at most, then it is deleted automatically.
- Technical logs: for the period set by the hosting provider.
Data written on the blockchain is public and cannot be deleted.

Who receives it
Technical providers that process data on our behalf: Vercel Inc. (hosting), Amazon Web Services (database and temporary encrypted copies of purchased files), Google (Drive, where the Seller keeps the file) and the provider of the connection to the Solana network. Some are based outside the European Union: transfers take place with the safeguards required by law. Authorities, where the law requires it.

Your rights
You may request access, rectification, erasure, restriction, objection and portability. Erasure may be limited where the data is needed to establish or defend a legal claim or to meet a legal obligation, and it is not possible for data written on the blockchain. You may lodge a complaint with the Italian data protection authority (www.garanteprivacy.it).`;

export const LEGAL = {
  it: { terms: IT_TERMS, privacy: IT_PRIVACY },
  en: { terms: EN_TERMS, privacy: EN_PRIVACY }
};

// Impronta SHA-256 di versione + tutti i testi (separati da "---" su righe a sé).
const NL = String.fromCharCode(10);
export const TERMS_HASH = crypto
  .createHash('sha256')
  .update(
    ['BX3-LEGAL', TERMS_VERSION, 'it/terms', IT_TERMS, 'it/privacy', IT_PRIVACY, 'en/terms', EN_TERMS, 'en/privacy', EN_PRIVACY].join(NL + '---' + NL),
    'utf8'
  )
  .digest('hex');
