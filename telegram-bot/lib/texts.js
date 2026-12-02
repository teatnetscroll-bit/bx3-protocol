// Tutti i testi del bot, in italiano e in inglese (HTML di Telegram: solo <b>, <i>, <a>).
// Per cambiare una frase basta modificarla qui e ripubblicare.

export const SITE = process.env.SITE_URL || 'https://www.bx3.space';

// "devnet" finché il contratto non è su mainnet: i testi lo dicono chiaramente (onestà prima di tutto).
// Quando passi a mainnet: in Vercel metti BX3_NETWORK = mainnet e ripubblica.
export const isTest = () => (process.env.BX3_NETWORK || 'devnet') !== 'mainnet';

const testNote = {
  it: () => (isTest() ? '\n\n🧪 <i>Ora BEEXTREE gira sulla rete di prova di Solana (devnet): puoi provarlo gratis, i token di prova non hanno valore.</i>' : ''),
  en: () => (isTest() ? '\n\n🧪 <i>BEEXTREE currently runs on the Solana test network (devnet): try it for free, test tokens have no value.</i>' : '')
};

export const T = {
  it: {
    welcome: () =>
      '🐝 <b>Benvenuto in BEEXTREE</b>\n\n' +
      'Vendi i tuoi file digitali con un <b>link</b> e fatti pagare in modo <b>sicuro</b>, senza piattaforme che trattengono il 30%.\n\n' +
      '• Il compratore paga → il file si sblocca <b>solo dopo il pagamento</b>\n' +
      '• Commissione fissa di <b>0,01</b>, la paga chi compra\n' +
      '• Niente account, niente registrazione: basta un wallet\n\n' +
      'Scegli cosa vuoi sapere 👇' + testNote.it(),
    how: () =>
      '⚙️ <b>Come funziona</b>\n\n' +
      '1️⃣ Chi vende incolla il link del file su Google Drive, sceglie <b>EURC o USDC</b>, il prezzo e quanto dura il link, accetta le condizioni e firma con <b>Phantom</b>. Il link è pronto.\n' +
      '2️⃣ Lo condivide dove vuole: chat, social, sito.\n' +
      '3️⃣ Chi compra apre il link e con Phantom blocca il pagamento (prezzo + 0,01 di commissione) in una <b>cassaforte automatica</b>: uno smart contract su Solana, non noi.\n' +
      '4️⃣ Per <b>60 secondi</b> guarda il file senza poterlo scaricare: pagine del PDF, estratto audio, elenco dei file di uno ZIP. Se non va, chiede il rimborso e riavrà il prezzo (la commissione di 0,01 resta).\n' +
      '5️⃣ Se va bene, conferma: chi vende incassa il prezzo pieno e chi compra scarica il file. Senza conferma, dopo <b>15 minuti</b> chi vende può incassare lo stesso dal sito.\n\n' +
      '🔐 BEEXTREE non tocca mai i soldi: le regole sono scritte nel contratto e nessuno le può cambiare a metà scambio.' + testNote.it(),
    who: () =>
      '🎯 <b>Per chi è</b>\n\n' +
      'Per chi vende <b>qualsiasi file digitale</b>:\n' +
      '📚 ebook, guide e PDF\n🎵 beat, musica e campioni\n🎮 mod, mappe e asset per videogiochi\n🎨 grafiche, template, preset e foto\n🎓 corsi e materiali didattici\n💻 script, codice e plugin\n\n' +
      'È perfetto se vendi in chat (Telegram, Discord, Instagram) e sei stanco di «prima paga tu / no, prima mandi tu». Con BEEXTREE <b>nessuno dei due deve fidarsi dell\'altro</b>.',
    guide: () =>
      '🧭 <b>Guida in 5 passi</b>\n\n' +
      '1. Installa <b>Phantom</b> (app o estensione) e crea un wallet.\n' +
      '2. Carica il file su <b>Google Drive</b> (max 50 MB), condividilo con «Chiunque abbia il link» e copia il link.\n' +
      '3. Vai su <a href="' + SITE + '">bx3.space</a>, incolla il link e scegli token, prezzo e durata del link.\n' +
      '4. Spunta le condizioni e premi <b>Accetta e firma con Phantom</b> (gratis, non sposta soldi).\n' +
      '5. Condividi il link: quando chi compra conferma, il prezzo pieno arriva sul tuo wallet.\n\n' +
      'Per comprare: apri il link, blocca il pagamento con Phantom, guarda il file per 60 secondi, conferma e scarica. ✅' + testNote.it(),
    faq: () =>
      '❓ <b>Domande frequenti</b>\n\n' +
      '<b>Quanto costa?</b>\nChi vende incassa il prezzo pieno: la commissione di BEEXTREE, 0,01 a scambio, la paga chi compra (più una minima commissione della rete Solana).\n\n' +
      '<b>BEEXTREE può tenersi i miei soldi?</b>\nNo. I soldi passano dal contratto su Solana al venditore: BEEXTREE non li custodisce e non li può spostare.\n\n' +
      '<b>E se il file non è quello promesso?</b>\nChi compra ha 60 secondi per guardarlo prima di confermare. Se non va, chiede il rimborso e riavrà il prezzo (la commissione di 0,01 resta).\n\n' +
      '<b>Chi compra può avere il file senza pagare?</b>\nNo: nei 60 secondi il file si vede soltanto, non si scarica. Il download si sblocca solo dopo la conferma del pagamento.\n\n' +
      '<b>Serve registrarsi?</b>\nNo, basta un wallet Phantom.\n\n' +
      '<b>Chi è responsabile di ciò che si vende?</b>\nChi crea il link. BEEXTREE è un software che rende lo scambio sicuro.',
    lang: '🌍 Language: English',
    btn: { how: '⚙️ Come funziona', who: '🎯 Per chi è', guide: '🧭 Guida', faq: '❓ Domande', site: '🚀 Apri bx3.space', menu: '⬅️ Menu', lang: '🇬🇧 English' },
    unknown: 'Non ho capito 🙂 Usa i pulsanti qui sotto.',
    help: 'Comandi: /start menu • /come come funziona • /perchi per chi è • /guida guida • /faq domande • /english'
  },
  en: {
    welcome: () =>
      '🐝 <b>Welcome to BEEXTREE</b>\n\n' +
      'Sell your digital files with a <b>link</b> and get paid <b>safely</b> — no platform taking 30%.\n\n' +
      '• The buyer pays → the file unlocks <b>only after payment</b>\n' +
      '• Flat <b>0.01</b> fee, paid by the buyer\n' +
      '• No account, no sign-up: just a wallet\n\n' +
      'Pick what you want to know 👇' + testNote.en(),
    how: () =>
      '⚙️ <b>How it works</b>\n\n' +
      '1️⃣ The seller pastes the Google Drive link of the file, picks <b>EURC or USDC</b>, the price and how long the link lasts, accepts the terms and signs with <b>Phantom</b>. The link is ready.\n' +
      '2️⃣ They share it anywhere: chats, socials, website.\n' +
      '3️⃣ The buyer opens the link and, with Phantom, locks the payment (price + 0.01 fee) in an <b>automatic safe</b>: a smart contract on Solana, not us.\n' +
      '4️⃣ For <b>60 seconds</b> they view the file without being able to download it: PDF pages, an audio excerpt, the file list of a ZIP. If it\'s not right, they ask for a refund and get the price back (the 0.01 fee is kept).\n' +
      '5️⃣ If it\'s fine, they confirm: the seller gets the full price and the buyer downloads the file. Without a confirmation, after <b>15 minutes</b> the seller can still collect the payment from the site.\n\n' +
      '🔐 BEEXTREE never touches the money: the rules are written in the contract and nobody can change them mid-trade.' + testNote.en(),
    who: () =>
      '🎯 <b>Who it\'s for</b>\n\n' +
      'Anyone selling <b>any digital file</b>:\n' +
      '📚 ebooks, guides and PDFs\n🎵 beats, music and samples\n🎮 game mods, maps and assets\n🎨 graphics, templates, presets and photos\n🎓 courses and study material\n💻 scripts, code and plugins\n\n' +
      'Perfect if you sell in chats (Telegram, Discord, Instagram) and you\'re tired of «you pay first / no, you send first». With BEEXTREE <b>nobody has to trust the other side</b>.',
    guide: () =>
      '🧭 <b>5-step guide</b>\n\n' +
      '1. Install <b>Phantom</b> (app or extension) and create a wallet.\n' +
      '2. Upload your file to <b>Google Drive</b> (max 50 MB), share it with «Anyone with the link» and copy the link.\n' +
      '3. Go to <a href="' + SITE + '">bx3.space</a>, paste the link and pick token, price and link duration.\n' +
      '4. Tick the terms and tap <b>Accept and sign with Phantom</b> (free, moves no money).\n' +
      '5. Share the link: when the buyer confirms, the full price lands in your wallet.\n\n' +
      'To buy: open the link, lock the payment with Phantom, view the file for 60 seconds, confirm and download. ✅' + testNote.en(),
    faq: () =>
      '❓ <b>FAQ</b>\n\n' +
      '<b>How much does it cost?</b>\nSellers get the full price: BEEXTREE\'s 0.01 fee per trade is paid by the buyer (plus a tiny Solana network fee).\n\n' +
      '<b>Can BEEXTREE keep my money?</b>\nNo. Money goes from the Solana contract to the seller: BEEXTREE doesn\'t hold it and can\'t move it.\n\n' +
      '<b>What if the file isn\'t what was promised?</b>\nThe buyer has 60 seconds to view it before confirming. If it\'s not right, they ask for a refund and get the price back (the 0.01 fee is kept).\n\n' +
      '<b>Can the buyer get the file without paying?</b>\nNo: during the 60 seconds the file can only be viewed, not downloaded. The download unlocks only after the payment is confirmed.\n\n' +
      '<b>Do I need to sign up?</b>\nNo, a Phantom wallet is enough.\n\n' +
      '<b>Who is responsible for what is sold?</b>\nWhoever creates the link. BEEXTREE is software that makes the trade safe.',
    lang: '🌍 Lingua: italiano',
    btn: { how: '⚙️ How it works', who: '🎯 Who it\'s for', guide: '🧭 Guide', faq: '❓ FAQ', site: '🚀 Open bx3.space', menu: '⬅️ Menu', lang: '🇮🇹 Italiano' },
    unknown: 'I didn\'t get that 🙂 Use the buttons below.',
    help: 'Commands: /start menu • /how how it works • /who who it\'s for • /guide guide • /faq questions • /italiano'
  }
};

// Post del canale: uno al giorno, a rotazione. Ogni post contiene italiano + inglese.
export const POSTS = [
  ['🤝 <b>«Prima paghi tu» / «No, prima mandi tu»</b>\nCon BEEXTREE la discussione finisce: il compratore paga in una cassaforte automatica e il file si sblocca solo dopo il pagamento.',
   '🤝 <b>«You pay first» / «No, you send first»</b>\nWith BEEXTREE that argument is over: the buyer pays into an automatic safe and the file unlocks only after payment.'],
  ['💸 <b>Commissione: 0,01. Punto.</b>\nChi vende incassa il prezzo pieno: la commissione fissa di 0,01 la paga chi compra. Che il file costi 2 o 20, resta 0,01.',
   '💸 <b>Fee: 0.01. That\'s it.</b>\nSellers get the full price: the buyer pays a flat 0.01 fee on top. Whether the file costs 2 or 20, it stays 0.01.'],
  ['🎵 <b>Producer?</b>\nVendi beat e campioni direttamente nei tuoi gruppi: un link, un pagamento, il file consegnato. Senza intermediari.',
   '🎵 <b>Producer?</b>\nSell beats and samples straight in your groups: one link, one payment, file delivered. No middlemen.'],
  ['🔐 <b>Nessuno tocca i tuoi soldi</b>\nNemmeno noi. Il pagamento passa da uno smart contract su Solana con regole fisse: chi compra ha 60 secondi per controllare il file e chiedere il rimborso, poi il venditore incassa.',
   '🔐 <b>Nobody touches your money</b>\nNot even us. Payment goes through a Solana smart contract with fixed rules: the buyer has 60 seconds to check the file and ask for a refund, then the seller gets paid.'],
  ['🎮 <b>Mod e asset per videogiochi</b>\nHai creato una mod? Mettila su Drive, crea il link BEEXTREE e condividilo su Discord. Chi paga scarica subito.',
   '🎮 <b>Game mods and assets</b>\nMade a mod? Put it on Drive, create a BEEXTREE link and share it on Discord. Whoever pays downloads right away.'],
  ['⏱️ <b>Un link in meno di un minuto</b>\nFile, prezzo, descrizione, firma con Phantom. Fatto: il tuo negozio è un link.',
   '⏱️ <b>A link in under a minute</b>\nFile, price, description, sign with Phantom. Done: your shop is a link.'],
  ['📚 <b>Ebook e guide in PDF</b>\nVendi le tue guide senza piattaforme che si prendono una fetta: il compratore paga, il PDF si sblocca.',
   '📚 <b>Ebooks and PDF guides</b>\nSell your guides without platforms taking a cut: the buyer pays, the PDF unlocks.'],
  ['🙅 <b>Niente account</b>\nNé per chi vende né per chi compra. Basta un wallet Phantom.',
   '🙅 <b>No accounts</b>\nNot for sellers, not for buyers. A Phantom wallet is all you need.'],
  ['👀 <b>Anteprima prima di pagare</b>\nChi compra guarda il file per 60 secondi prima di confermare (pagine del PDF, estratto audio, elenco dei file): il download resta chiuso fino al pagamento.',
   '👀 <b>Preview before paying</b>\nThe buyer views the file for 60 seconds before confirming (PDF pages, audio excerpt, file list): the download stays locked until payment.'],
  ['🌍 <b>Vendi a chiunque, ovunque</b>\nPagamenti in EURC o USDC su Solana: niente bonifici esteri, niente attese di giorni.',
   '🌍 <b>Sell to anyone, anywhere</b>\nPayments in EURC or USDC on Solana: no international transfers, no waiting days.'],
  ['🎨 <b>Grafici e fotografi</b>\nPreset, template, foto ad alta risoluzione: condividi il link dove sono i tuoi clienti e lascia che il file si consegni da solo.',
   '🎨 <b>Designers and photographers</b>\nPresets, templates, high-res photos: share the link where your clients are and let the file deliver itself.'],
  ['🧠 <b>Come funziona in 3 righe</b>\n1. Crei il link. 2. Il compratore paga nella cassaforte automatica. 3. Il file si sblocca e tu incassi.',
   '🧠 <b>How it works in 3 lines</b>\n1. You create the link. 2. The buyer pays into the automatic safe. 3. The file unlocks and you get paid.'],
  ['🛡️ <b>Il file è cifrato</b>\nIl link del tuo file è chiuso a chiave dentro il link BEEXTREE: nessuno lo vede senza aver pagato.',
   '🛡️ <b>Your file is encrypted</b>\nYour file\'s link is locked inside the BEEXTREE link: nobody sees it without paying.'],
  ['💻 <b>Sviluppatori</b>\nScript, plugin, template di codice: vendili con un link e consegna automatica.',
   '💻 <b>Developers</b>\nScripts, plugins, code templates: sell them with a link and automatic delivery.']
];

// Note che vengono aggiunte in fondo ai post del canale.
export const postFooter = () =>
  (isTest() ? '\n\n🧪 <i>Prova gratis sulla rete di test (devnet) • Try it free on devnet</i>' : '');
