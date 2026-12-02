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
      '• Commissione fissa: <b>0,01</b> a scambio\n' +
      '• Niente account, niente registrazione: basta un wallet\n\n' +
      'Scegli cosa vuoi sapere 👇' + testNote.it(),
    how: () =>
      '⚙️ <b>Come funziona</b>\n\n' +
      '1️⃣ Il venditore crea un link: file su Google Drive, prezzo in <b>EURC o USDC</b>, anteprima.\n' +
      '2️⃣ Condivide il link dove vuole: chat, social, sito.\n' +
      '3️⃣ Il compratore apre il link e paga con <b>Phantom</b>. I soldi vanno in una <b>cassaforte automatica</b> (uno smart contract su Solana), non a noi.\n' +
      '4️⃣ Il file si sblocca subito e il compratore lo scarica.\n' +
      '5️⃣ Il compratore ha <b>90 secondi</b> per annullare. Poi il pagamento va al venditore quando il compratore conferma, o comunque dopo <b>15 minuti</b>.\n\n' +
      '🔐 BEEXTREE non tocca mai i soldi: le regole sono scritte nel contratto e nessuno le può cambiare a metà scambio.' + testNote.it(),
    who: () =>
      '🎯 <b>Per chi è</b>\n\n' +
      'Per chi vende <b>qualsiasi file digitale</b>:\n' +
      '📚 ebook, guide e PDF\n🎵 beat, musica e campioni\n🎮 mod, mappe e asset per videogiochi\n🎨 grafiche, template, preset e foto\n🎓 corsi e materiali didattici\n💻 script, codice e plugin\n\n' +
      'È perfetto se vendi in chat (Telegram, Discord, Instagram) e sei stanco di «prima paga tu / no, prima mandi tu». Con BEEXTREE <b>nessuno dei due deve fidarsi dell\'altro</b>.',
    guide: () =>
      '🧭 <b>Guida in 5 passi</b>\n\n' +
      '1. Installa <b>Phantom</b> (app o estensione) e crea un wallet.\n' +
      '2. Carica il file su <b>Google Drive</b> e copia il link di condivisione.\n' +
      '3. Vai su <a href="' + SITE + '">bx3.space</a>, inserisci link del file, prezzo e descrizione.\n' +
      '4. Premi <b>Genera link</b>, leggi e accetta le condizioni, firma con Phantom (gratis, non sposta soldi).\n' +
      '5. Condividi il link: quando qualcuno paga, i soldi arrivano sul tuo wallet.\n\n' +
      'Per comprare: apri il link, collega Phantom, paga, scarica. Fine. ✅' + testNote.it(),
    faq: () =>
      '❓ <b>Domande frequenti</b>\n\n' +
      '<b>Quanto costa?</b>\nSolo 0,01 a scambio (più una minima commissione della rete Solana).\n\n' +
      '<b>BEEXTREE può tenersi i miei soldi?</b>\nNo. I soldi passano dal contratto su Solana al venditore: BEEXTREE non li custodisce e non li può spostare.\n\n' +
      '<b>E se il file non è quello promesso?</b>\nIl compratore ha 90 secondi per annullare e riavere l\'importo (meno la commissione). Per questo c\'è l\'anteprima.\n\n' +
      '<b>Il compratore può avere il file senza pagare?</b>\nNo: il link del file è cifrato e si apre solo dopo il pagamento.\n\n' +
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
      '• Flat fee: <b>0.01</b> per trade\n' +
      '• No account, no sign-up: just a wallet\n\n' +
      'Pick what you want to know 👇' + testNote.en(),
    how: () =>
      '⚙️ <b>How it works</b>\n\n' +
      '1️⃣ The seller creates a link: file on Google Drive, price in <b>EURC or USDC</b>, preview.\n' +
      '2️⃣ They share the link anywhere: chats, socials, website.\n' +
      '3️⃣ The buyer opens the link and pays with <b>Phantom</b>. The money goes into an <b>automatic safe</b> (a smart contract on Solana), not to us.\n' +
      '4️⃣ The file unlocks right away and the buyer downloads it.\n' +
      '5️⃣ The buyer has <b>90 seconds</b> to cancel. After that the payment goes to the seller when the buyer confirms, or anyway after <b>15 minutes</b>.\n\n' +
      '🔐 BEEXTREE never touches the money: the rules are written in the contract and nobody can change them mid-trade.' + testNote.en(),
    who: () =>
      '🎯 <b>Who it\'s for</b>\n\n' +
      'Anyone selling <b>any digital file</b>:\n' +
      '📚 ebooks, guides and PDFs\n🎵 beats, music and samples\n🎮 game mods, maps and assets\n🎨 graphics, templates, presets and photos\n🎓 courses and study material\n💻 scripts, code and plugins\n\n' +
      'Perfect if you sell in chats (Telegram, Discord, Instagram) and you\'re tired of «you pay first / no, you send first». With BEEXTREE <b>nobody has to trust the other side</b>.',
    guide: () =>
      '🧭 <b>5-step guide</b>\n\n' +
      '1. Install <b>Phantom</b> (app or extension) and create a wallet.\n' +
      '2. Upload your file to <b>Google Drive</b> and copy the share link.\n' +
      '3. Go to <a href="' + SITE + '">bx3.space</a>, enter the file link, price and description.\n' +
      '4. Tap <b>Generate link</b>, read and accept the terms, sign with Phantom (free, moves no money).\n' +
      '5. Share the link: when someone pays, the money lands in your wallet.\n\n' +
      'To buy: open the link, connect Phantom, pay, download. Done. ✅' + testNote.en(),
    faq: () =>
      '❓ <b>FAQ</b>\n\n' +
      '<b>How much does it cost?</b>\nJust 0.01 per trade (plus a tiny Solana network fee).\n\n' +
      '<b>Can BEEXTREE keep my money?</b>\nNo. Money goes from the Solana contract to the seller: BEEXTREE doesn\'t hold it and can\'t move it.\n\n' +
      '<b>What if the file isn\'t what was promised?</b>\nThe buyer has 90 seconds to cancel and get the amount back (minus the fee). That\'s what the preview is for.\n\n' +
      '<b>Can the buyer get the file without paying?</b>\nNo: the file link is encrypted and opens only after payment.\n\n' +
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
  ['🔐 <b>Nessuno tocca i tuoi soldi</b>\nNemmeno noi. Il pagamento passa da uno smart contract su Solana con regole fisse: 90 secondi per annullare, poi il venditore incassa.',
   '🔐 <b>Nobody touches your money</b>\nNot even us. Payment goes through a Solana smart contract with fixed rules: 90 seconds to cancel, then the seller gets paid.'],
  ['🎮 <b>Mod e asset per videogiochi</b>\nHai creato una mod? Mettila su Drive, crea il link BEEXTREE e condividilo su Discord. Chi paga scarica subito.',
   '🎮 <b>Game mods and assets</b>\nMade a mod? Put it on Drive, create a BEEXTREE link and share it on Discord. Whoever pays downloads right away.'],
  ['⏱️ <b>Un link in meno di un minuto</b>\nFile, prezzo, descrizione, firma con Phantom. Fatto: il tuo negozio è un link.',
   '⏱️ <b>A link in under a minute</b>\nFile, price, description, sign with Phantom. Done: your shop is a link.'],
  ['📚 <b>Ebook e guide in PDF</b>\nVendi le tue guide senza piattaforme che si prendono una fetta: il compratore paga, il PDF si sblocca.',
   '📚 <b>Ebooks and PDF guides</b>\nSell your guides without platforms taking a cut: the buyer pays, the PDF unlocks.'],
  ['🙅 <b>Niente account</b>\nNé per chi vende né per chi compra. Basta un wallet Phantom.',
   '🙅 <b>No accounts</b>\nNot for sellers, not for buyers. A Phantom wallet is all you need.'],
  ['👀 <b>Anteprima prima di pagare</b>\nOgni link può avere un\'anteprima: il compratore vede cosa compra, il file vero resta chiuso fino al pagamento.',
   '👀 <b>Preview before paying</b>\nEvery link can have a preview: the buyer sees what they\'re buying, the real file stays locked until payment.'],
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
