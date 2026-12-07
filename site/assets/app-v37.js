  // ============================================================================
  // SOLANA SMART CONTRACT CONFIGURATION (DEVNET / MAINNET SWITCH)
  // ============================================================================
  const NETWORK_MODE = "mainnet"; // Change to "mainnet" when deploying on Solana Mainnet
  const PROGRAM_ID = "8inswnMZZe8GRJqyaqtS7m85A2SnE6cKWiVoM7p7atHz";
  const APP_VERSION = "v36";
  const PROTOCOL_FEE_WALLET = "GsgEoi88RCwViWuWzny7j5DCNLsPv5qwAVroeBKHb2aG";

  const NETWORK_CONFIG = {
    devnet: {
      rpc: "https://api.devnet.solana.com",
      mints: {
        EURC: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
        USDC: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"
      }
    },
    mainnet: {
      rpc: "https://api.mainnet-beta.solana.com",
      mints: {
        EURC: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
        USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
      }
    }
  };

  // ============================================================================
  // CONNESSIONE ALLA BLOCKCHAIN (v15)
  // ============================================================================
  // true  = il sito parla con la "porta" /api/rpc sul nostro server: la chiave del fornitore RPC resta
  //         nelle variabili di Vercel e non compare mai in questa pagina (che chiunque può leggere).
  // false = torna all'RPC pubblico scritto in NETWORK_CONFIG (interruttore di emergenza: basta cambiare questa riga).
  const USE_RPC_PROXY = true;

  function rpcEndpoint() {
    // web3.js vuole un indirizzo assoluto http(s): se la pagina è aperta da file (origin "null") si usa l'RPC pubblico.
    if (USE_RPC_PROXY && /^https?:\/\//.test(window.location.origin)) return window.location.origin + "/api/rpc";
    return NETWORK_CONFIG[NETWORK_MODE].rpc;
  }

  function makeConnection() {
    return new solanaWeb3.Connection(rpcEndpoint(), "confirmed");
  }

  // Attende che una transazione sia confermata SENZA WebSocket (la porta del server non può inoltrarli):
  // ogni secondo chiede lo stato; ogni 3 giri controlla anche che la transazione non sia scaduta.
  // Esce senza errori quando è "confirmed"/"finalized". Lancia un errore se la transazione fallisce on-chain,
  // se scade (blockhash non più valido), se la rete dà 5 errori di fila o dopo 90 secondi.
  // Un errore di rete isolato non interrompe l'attesa: il pagamento potrebbe essere già partito.
  async function confirmTx(connection, signature, lastValidBlockHeight) {
    const isDone = (st) => !!st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized");
    const started = Date.now();
    let loops = 0;
    let hiccups = 0; // errori di rete consecutivi
    for (;;) {
      loops++;
      let verdict = "wait"; // "wait" | "ok" | "expired" | { failed: <errore on-chain> }
      try {
        const res = await connection.getSignatureStatuses([signature]);
        const st = res && res.value && res.value[0];
        if (st && st.err) verdict = { failed: st.err };
        else if (isDone(st)) verdict = "ok";
        else if (loops % 3 === 0) {
          const height = await connection.getBlockHeight("confirmed");
          if (height > lastValidBlockHeight) {
            // Ultima verifica, anche nella cronologia: potrebbe essere entrata proprio all'ultimo blocco utile.
            const last = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
            const st2 = last && last.value && last.value[0];
            verdict = st2 && st2.err ? { failed: st2.err } : isDone(st2) ? "ok" : "expired";
          }
        }
        hiccups = 0;
      } catch (e) {
        if (++hiccups >= 5) throw e;
      }
      if (verdict === "ok") return;
      if (verdict === "expired") throw new Error("Transaction expired before confirmation");
      if (verdict !== "wait") throw new Error("Transaction failed on-chain: " + JSON.stringify(verdict.failed));
      if (Date.now() - started > 90000) throw new Error("Timed out waiting for confirmation");
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  // ============================================================================
  // TRANSLATION DICTIONARY (10 LANGUAGES — 100% COVERAGE)
  // ============================================================================
  const T = {
    en: {
      tamper_title: "CORRUPTED OR TAMPERED ESCROW LINK",
      tamper_desc: "One or more characters in this encrypted B*3 link were deleted or modified. For your security, the protocol has blocked this transaction because the cryptographic integrity seal does not match.",
      tamper_status: "TRANSACTION BLOCKED BY PROTOCOL",
      tamper_btn: "← Return to BEEXTREE Generator",
      hero_title: "Decentralized P2P Protocol for Digital Files.",
      hero_motto: "Generate, share, collect.",
      hero_sub1: "Direct P2P escrow for e-books, game mods, 3D assets, audio, and digital files.",
      hero_sub2: "Non-custodial escrow infrastructure powered by Solana Smart Contracts with optional public preview and 60-second Armored Glass verification.",
      gen_header: "P2P EXCHANGE LINK GENERATOR",
      lbl_wallet: "1. RECIPIENT (YOUR SOLANA WALLET)",
      lbl_sel_token: "SELECT PAYOUT TOKEN (LOCKED FOR BUYER)",
      lbl_amount: "2. NET VALUE",
      lbl_desc: "3. FILE REFERENCE",
      lbl_preview: "4. PUBLIC PREVIEW LINK (Visible before payment)",
      hint_preview: "Allows the buyer to verify a sample, demo, or watermarked preview before locking tokens.",
      lbl_secret: "5. ORIGINAL FILE LINK (Streamed in 60s & unlocked after)",
      hint_secret: "Encrypted server-side (AES-256-GCM). PDF: watermarked page images. Audio: 30s low-quality excerpt. ZIP/mods: file list. Download unlocks only after the on-chain release. Drive link 'Anyone with the link', max 50 MB.",
      err_server: "Server error: could not create the link. Please try again.",
      err_price: "The maximum price per link is {max} for now. Lower the price and try again.",
      warn_changed: "WARNING: this file changed after the link was created. Do not pay: ask the seller for a new link.",
      err_file: "Cannot read the file. Share it on Google Drive as 'Anyone with the link' (max 50 MB) and try again.",
      lbl_ttl: "LINK VALIDITY (after that, no one can pay through it)",
      ttl_never: "No expiry",
      lbl_valid: "Valid until",
      expired_desc: "This link has expired. Ask the seller for a new one.",
      rec_hint: "Already paid for this file? You can recover the download with the same wallet, even after reloading the page or on another device.",
      rec_btn: "Already paid? Recover your download",
      rec_none: "No payment found for this file with this wallet. If you paid with a different wallet, connect that one.",
      rec_open: "Payment found and still open. Resuming...",
      rec_used: "This wallet already has a payment record for this file. If you already paid, press «Recover your download» instead. To pay again, press the pay button once more.",
      rec_old: "This purchase is more than 7 days old, so the download can no longer be recovered here. Contact the seller.",
      rec_sent_err: "The payment may have gone through even though the page lost track of it. Press «Recover your download» to check before paying again.",
      err_changed_pre: "WARNING: the seller changed the file after you paid. Do NOT release the payment. If the refund window is still open, use the refund button.",
      err_changed_post: "The seller changed this file after the link was created, so the download was blocked to protect you. Contact the seller.",
      err_unlock: "The security vault could not confirm your on-chain payment for this file. If the refund window is still open, you can cancel and get your tokens back.",
      err_temp: "Temporary problem (network, Solana or Google Drive). Wait a minute and try again.",
      err_session: "Session expired. Press «Recover your download» to continue.",
      err_notyet: "The release is not visible to the server yet. Wait a few seconds and press the button again.",
      err_exec: "Direct executable files (.exe, .bat, scripts…) cannot be sold here. Share mods as a ZIP archive instead.",
      blocked_desc: "This content was blocked by the protocol after a report or a security check.",
      err_prev: "The public preview link must be on Google Drive, YouTube, SoundCloud, Vimeo, Dropbox or Imgur.",
      fl_exe: "⚠ This archive contains executable files (.exe, .dll, scripts). Only open it if you trust the seller.",
      fl_enc: "⚠ This archive is password-protected or could not be inspected, so its content is unknown.",
      fl_bomb: "⚠ This archive expands to a very large size when extracted.",
      fl_act: "⚠ This file contains active content (scripts, macros or embedded files).",
      warn_av: "This file comes from a third-party seller. Scan it with an antivirus before opening it.",
      err_malware: "This file was flagged as malicious by antivirus engines. The link was not created.",
      opt_full: "Audio only: allow the FULL audio as preview during the 60s check (the buyer could record or copy it). Off = 30s low-quality excerpt.",
      btn_gen: "Generate Encrypted Exchange Link →",
      lbl_ready: "Encrypted Exchange Link Ready:",
      btn_copy: "Copy",
      btn_prev_screen: "Preview Counterparty Screen →",
      how_title: "PROTOCOL ARCHITECTURE & OPERATIONAL GUIDE",
      how_s1_t: "01. One Step for the Seller: File Link, Price, Signature",
      how_s1_d: "Paste the Google Drive link of the file, choose the token (EURC or USDC), the net price you want to receive and how long the link stays valid, tick the terms and press “Accept and sign with Phantom”. The money goes to the wallet you sign with: no address to copy. Description and public preview are optional. The server encrypts the file link with AES-256-GCM. On a phone, your details reach the Phantom app encrypted, where you just approve (it is free and moves no funds). Then share the link, on WhatsApp too.",
      how_s2_t: "02. Buyer: Check the Link and Lock the Funds (15-Minute Escrow)",
      how_s2_d: "The buyer opens the link: the tamper check is automatic and, if the seller added one, the public preview can be viewed. The pay button locks exactly the token and amount set by the seller in the Smart Contract for 15 minutes. On a phone, one tap opens Phantom and the payment starts on its own: the buyer only confirms it.",
      how_s3_t: "03. 60-Second Armored Glass Streaming Inspection",
      how_s3_d: "Once the server verifies the token lock on Solana, a 60-second verification window starts. The server shows the file without ever sending it: PDFs as watermarked page images (first pages only), audio as a 30-second low-quality excerpt (or in full, if the seller allows it), ZIP files and mods as the list of files inside. If the file is incomplete or does not match, the buyer can cancel for an immediate refund (the 0.01 fee is not refunded).",
      how_s4_t: "04. Final Settlement & Direct Download Unlock",
      how_s4_d: "When the buyer clicks Confirm, the release transaction is signed on Solana, the refund option is closed, and the server unlocks the direct download only after it verifies that release on-chain. The locked tokens go to the seller's wallet.",
      faq_title: "FREQUENTLY ASKED QUESTIONS (FAQ)",
      faq_q1: "Which tokens and network does the protocol accept?",
      faq_a1: "The protocol operates exclusively on the Solana blockchain and accepts native EURC and USDC stablecoins. The payout token is selected by the seller and locked for the buyer.",
      faq_q2: "How does Armored Glass prevent fraud for both parties?",
      faq_a2: "The original file URL is encrypted server-side with AES-256-GCM and only unlocked after on-chain verification. During the 60-second window, the buyer inspects the file inside the read-only streaming box while the download button remains locked until confirmation.",
      faq_q3: "How are funds custody and payouts managed?",
      faq_a3: "The protocol is strictly non-custodial. Tokens are held by the Solana Smart Contract during the 15-minute escrow window and transferred directly to the recipient wallet address upon confirmation or expiration.",
      faq_q4: "Which digital assets are permitted on the protocol?",
      faq_a4: "The protocol is designed exclusively for digital files (e-books, game mods, 3D models, audio tracks, software, and graphics). Physical goods, gift cards, and financial vouchers are strictly prohibited.",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "REFERENCE:",
      b_lbl_seller: "RECIPIENT:",
      b_lbl_token: "REQUIRED TOKEN:",
      b_lbl_net: "NET VALUE:",
      b_lbl_fee: "TECH FEE:",
      b_lbl_tot: "TOTAL:",
      b_prev_title: "PUBLIC PREVIEW (Inspect before locking funds):",
      b_btn_pay: "Connect Wallet (Phantom) & Lock Tokens",
      b_armored_title: "ARMORED GLASS STREAMING (60s):",
      b_dl_locked: "DOWNLOAD LOCKED",
      b_shield_tag: "READ-ONLY",
      b_armored_desc: "Scroll the pages below to check the original PDF (first pages only, watermarked). Download stays locked until the payment is released on-chain.",
      b_unlocked_title: "UNLOCKED ORIGINAL FILE (DOWNLOAD READY):",
      b_btn_dl_file: "Download Complete Original File →",
      b_viral_q: "Do you sell digital files, mods, or e-books?",
      b_viral_cta: "Create your own exchange link →",
      btn_copy_long: "Copy the long link (backup)",
      unavail_desc: "The link service is temporarily unavailable. Please try again in a minute.",
      terms_title: "Before you create the link",
      terms_intro: "Read and accept. Then your wallet asks you to sign: it is free and moves no funds.",
      terms_p1: "BEEXTREE is only software that makes the secure exchange of digital files easier. It is not the seller, a broker or a guarantor, and it is not a party to the exchange.",
      terms_p2: "You alone are responsible for the file, its lawfulness, the description, the price and whatever you promise the buyer.",
      terms_p3: "Funds move through a smart contract on Solana. BEEXTREE does not hold them and cannot cancel or refund a payment. There is no arbiter.",
      terms_p4: "BEEXTREE is not liable for the goods exchanged or for disputes between you and the buyer, and may block prohibited links.",
      terms_p5: "We record your wallet, your signature, the date and the version of these terms, as proof of your acceptance.",
      terms_read_full: "Read the full terms",
      terms_read_privacy: "Privacy notice",
      terms_check: "I have read and accept the terms: responsibility for the goods exchanged rests entirely with me, who creates the link.",
      terms_sign: "Accept and sign with Phantom",
      terms_cancel: "Cancel",
      terms_wait: "Confirm the signature in the Phantom window…",
      terms_err_mismatch: "The connected wallet is not the payout wallet entered in the form. Connect the same wallet, or correct the address.",
      terms_err_rejected: "Signature cancelled. Without it the link is not created.",
      terms_err_registry: "The acceptance register is not responding, so the link was not created. Please try again in a minute.",
      terms_err_generic: "Could not complete the signature or the registration. Please try again.",
      terms_err_nophantom: "Phantom was not found. Open or install Phantom and try again.",
      b_rules: "By paying, you lock the amount in a smart contract. You can cancel and get it back (minus the 0.01 fee) only within the first 90 seconds. After that it goes to the seller when you confirm or, at the latest, after 15 minutes. There is no arbiter. BEEXTREE is only software and is not liable for the goods: the link creator is.",
      b_rules_link: "Full terms",
      footer_legal: "Terms & privacy",
      b_status_locked: "TOKENS LOCKED IN SMART CONTRACT (15 MIN)",
      b_status_released: "TOKENS RELEASED TO RECIPIENT",
      b_btn_release: "Confirm File & Unlock Download Immediately",
      b_btn_completed: "EXCHANGE COMPLETED",
      b_verify_title: "VERIFICATION WINDOW (60 SEC):",
      b_verify_desc: "If the streamed file is incomplete or does not match expectations, request an immediate refund before the 60-second timer expires.",
      b_btn_cancel: "Abort Transaction — Cancel & Refund",
      b_confirm_cancel_desc: "Confirm cancellation? Locked tokens will be refunded immediately to your wallet.",
      b_btn_confirm_refund: "Confirm Immediate Refund",
      b_btn_back: "Back",
      b_expired_msg: "60-second verification completed. Refund disabled. Confirm below to release the payment and unlock the download.",
      b_refund_alert: "Exchange cancelled within the 60-second verification window. Funds have been refunded to the buyer.",
      ph_wallet: "Ex. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Ex. 3D Asset / E-book",
      ph_preview: "Ex. https://drive.google.com/... (Sample / Demo)",
      ph_secret: "Ex. https://drive.google.com/file/d/.../view"
    },
    it: {
      tamper_title: "LINK ESCROW CORROTTO O MANOMESSO",
      tamper_desc: "Uno o più caratteri di questo link crittografato B*3 sono stati cancellati o modificati. Per la tua sicurezza, il protocollo ha bloccato la transazione perché il sigillo crittografico di integrità non corrisponde.",
      tamper_status: "TRANSAZIONE BLOCCATA DAL PROTOCOLLO",
      tamper_btn: "← Torna al Generatore BEEXTREE",
      hero_title: "Protocollo P2P Decentralizzato per File Digitali.",
      hero_motto: "Genera, condividi, incassa.",
      hero_sub1: "Escrow P2P diretto per e-book, mod di gioco, modelli 3D, audio e file digitali.",
      hero_sub2: "Infrastruttura escrow non-custodial basata su Smart Contract Solana con anteprima pubblica facoltativa e verifica Vetro Blindato di 60 secondi.",
      gen_header: "GENERATORE LINK DI SCAMBIO P2P",
      lbl_wallet: "1. DESTINATARIO (IL TUO WALLET SOLANA)",
      lbl_sel_token: "SELEZIONA TOKEN DI INCASSO (BLOCCATO PER L'ACQUIRENTE)",
      lbl_amount: "2. VALORE NETTO",
      lbl_desc: "3. RIFERIMENTO FILE",
      lbl_preview: "4. LINK ANTEPRIMA PUBBLICA (Visibile prima di pagare)",
      hint_preview: "Permette all'acquirente di verificare un estratto, demo o anteprima prima di vincolare i token.",
      lbl_secret: "5. LINK FILE ORIGINALE (In streaming nei 60s e scaricabile dopo)",
      hint_secret: "Cifrato lato server (AES-256-GCM). PDF: immagini delle pagine con watermark. Audio: estratto di 30s a bassa qualità. ZIP/mod: elenco dei file. Il download si sblocca solo dopo il rilascio on-chain. Link Drive 'Chiunque abbia il link', max 50 MB.",
      err_server: "Errore del server: impossibile creare il link. Riprova.",
      err_price: "Per ora il prezzo massimo per link è {max}. Abbassa il prezzo e riprova.",
      warn_changed: "ATTENZIONE: questo file è cambiato dopo la creazione del link. Non pagare: chiedi un nuovo link al venditore.",
      err_file: "Impossibile leggere il file. Condividilo su Google Drive come 'Chiunque abbia il link' (max 50 MB) e riprova.",
      lbl_ttl: "VALIDITÀ DEL LINK (dopo, nessuno può più pagare)",
      ttl_never: "Nessuna scadenza",
      lbl_valid: "Valido fino al",
      expired_desc: "Questo link è scaduto. Chiedi al venditore un link nuovo.",
      rec_hint: "Hai già pagato questo file? Puoi recuperare il download con lo stesso wallet, anche dopo aver ricaricato la pagina o da un altro dispositivo.",
      rec_btn: "Hai già pagato? Recupera il download",
      rec_none: "Nessun pagamento trovato per questo file con questo wallet. Se hai pagato con un altro wallet, collega quello.",
      rec_open: "Pagamento trovato e ancora aperto. Riprendo...",
      rec_used: "Questo wallet ha già un pagamento registrato per questo file. Se hai già pagato, premi invece «Recupera il download». Per pagare di nuovo, premi ancora il tasto di pagamento.",
      rec_old: "Questo acquisto risale a più di 7 giorni fa: qui non è più possibile recuperare il download. Contatta il venditore.",
      rec_sent_err: "Il pagamento potrebbe essere andato a buon fine anche se la pagina non lo ha registrato. Prima di pagare di nuovo, premi «Recupera il download» per controllare.",
      err_changed_pre: "ATTENZIONE: il venditore ha cambiato il file dopo il tuo pagamento. NON rilasciare il pagamento. Se la finestra di rimborso è ancora aperta, usa il tasto di rimborso.",
      err_changed_post: "Il venditore ha cambiato questo file dopo la creazione del link, quindi il download è stato bloccato per proteggerti. Contatta il venditore.",
      err_unlock: "Il sistema non è riuscito a confermare il tuo pagamento on-chain per questo file. Se la finestra di rimborso è ancora aperta, puoi annullare e riavere i token.",
      err_temp: "Problema temporaneo (rete, Solana o Google Drive). Aspetta un minuto e riprova.",
      err_session: "Sessione scaduta. Premi «Recupera il download» per continuare.",
      err_notyet: "Il rilascio non è ancora visibile al server. Aspetta qualche secondo e premi di nuovo il tasto.",
      err_exec: "I file eseguibili diretti (.exe, .bat, script…) non possono essere venduti qui. Condividi le mod in un archivio ZIP.",
      blocked_desc: "Questo contenuto è stato bloccato dal protocollo dopo una segnalazione o un controllo di sicurezza.",
      err_prev: "Il link dell'anteprima pubblica deve essere su Google Drive, YouTube, SoundCloud, Vimeo, Dropbox o Imgur.",
      fl_exe: "⚠ Questo archivio contiene file eseguibili (.exe, .dll, script). Aprilo solo se ti fidi del venditore.",
      fl_enc: "⚠ Questo archivio è protetto da password o non è stato possibile ispezionarlo: il contenuto è sconosciuto.",
      fl_bomb: "⚠ Questo archivio, una volta estratto, occupa uno spazio molto grande.",
      fl_act: "⚠ Questo file contiene contenuti attivi (script, macro o file incorporati).",
      warn_av: "Questo file è di un venditore terzo. Controllalo con un antivirus prima di aprirlo.",
      err_malware: "Questo file è stato segnalato come malevolo dagli antivirus. Il link non è stato creato.",
      opt_full: "Solo audio: consenti l'audio COMPLETO come anteprima nei 60s di verifica (il compratore potrebbe registrarlo o copiarlo). Spento = estratto di 30s a bassa qualità.",
      btn_gen: "Genera Link di Scambio Cifrato →",
      lbl_ready: "Link di Scambio Cifrato Pronto:",
      btn_copy: "Copia",
      btn_prev_screen: "Anteprima Schermata Controparte →",
      how_title: "ARCHITETTURA DEL PROTOCOLLO E GUIDA OPERATIVA",
      how_s1_t: "01. Un solo passaggio per il venditore: link del file, prezzo, firma",
      how_s1_d: "Incolla il link del file su Google Drive, scegli il token (EURC o USDC), il prezzo netto che vuoi ricevere e quanto dura il link, spunta le condizioni e premi «Accetta e firma con Phantom». I soldi arrivano al wallet con cui firmi: nessun indirizzo da copiare. Descrizione e anteprima pubblica sono facoltative. Il server cifra il link del file con AES-256-GCM. Dal telefono i dati arrivano cifrati nell'app Phantom, dove basta approvare (è gratis e non sposta fondi). Poi condividi il link, anche su WhatsApp.",
      how_s2_t: "02. L'acquirente controlla il link e blocca i fondi (escrow di 15 minuti)",
      how_s2_d: "L'acquirente apre il link: il controllo anti-manomissione è automatico e, se il venditore l'ha aggiunta, può guardare l'anteprima pubblica. Il pulsante di pagamento blocca nello Smart Contract, per 15 minuti, esattamente il token e l'importo scelti dal venditore. Dal telefono un tocco apre Phantom e il pagamento parte da solo: basta confermarlo.",
      how_s3_t: "03. Ispezione in Streaming di 60 Secondi con Vetro Blindato",
      how_s3_d: "Quando il server ha verificato il blocco dei token su Solana, parte la finestra di verifica di 60 secondi. Il server mostra il file senza mai inviarlo: i PDF come immagini delle pagine con watermark (solo le prime pagine), l'audio come estratto di 30 secondi a bassa qualità (o completo, se il venditore lo consente), gli ZIP e le mod come elenco dei file contenuti. Se il file è incompleto o non corrisponde, l'acquirente può annullare e riavere subito l'importo (la commissione di 0,01 non viene rimborsata).",
      how_s4_t: "04. Regolamento Finale e Sblocco del Download Diretto",
      how_s4_d: "Quando l'acquirente clicca Conferma, la transazione di rilascio viene firmata su Solana, il rimborso si chiude e il server sblocca il download diretto solo dopo aver verificato quel rilascio on-chain. I token vincolati vanno al wallet del venditore.",
      faq_title: "DOMANDE FREQUENTI (FAQ)",
      faq_q1: "Quali token e quale rete accetta il protocollo?",
      faq_a1: "Il protocollo opera esclusivamente sulla blockchain Solana e accetta le stablecoin native EURC e USDC. Il token viene scelto dal venditore e bloccato per l'acquirente.",
      faq_q2: "Come fa il Vetro Blindato a prevenire le truffe per entrambe le parti?",
      faq_a2: "L'URL del file originale è cifrato lato server con AES-256-GCM e viene sbloccato solo dopo la verifica on-chain. Durante i 60 secondi l'acquirente ispeziona il file in sola lettura, mentre il download resta bloccato fino alla conferma.",
      faq_q3: "Come vengono gestiti la custodia dei fondi e i pagamenti?",
      faq_a3: "Il protocollo è interamente non-custodial. I token sono custoditi dallo Smart Contract su Solana durante i 15 minuti di escrow e trasferiti direttamente all'indirizzo wallet del destinatario alla conferma o alla scadenza.",
      faq_q4: "Quali beni digitali sono consentiti sul protocollo?",
      faq_a4: "Il protocollo è progettato esclusivamente per file digitali (e-book, mod di gioco, modelli 3D, tracce audio, software e grafica). Beni fisici, gift card e buoni finanziari sono severamente vietati.",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "RIFERIMENTO:",
      b_lbl_seller: "DESTINATARIO:",
      b_lbl_token: "TOKEN RICHIESTO:",
      b_lbl_net: "VALORE NETTO:",
      b_lbl_fee: "COSTO TECNOLOGIA:",
      b_lbl_tot: "TOTALE:",
      b_prev_title: "ANTEPRIMA PUBBLICA (Ispeziona prima di vincolare i fondi):",
      b_btn_pay: "Connetti Wallet (Phantom) e Vincola Token",
      b_armored_title: "STREAMING VETRO BLINDATO (60s):",
      b_dl_locked: "DOWNLOAD BLOCCATO",
      b_shield_tag: "SOLA LETTURA",
      b_armored_desc: "Scorri le pagine qui sotto per verificare il PDF originale (solo le prime pagine, con watermark). Il download resta bloccato finché il pagamento non viene rilasciato on-chain.",
      b_unlocked_title: "FILE ORIGINALE SBLOCCATO (PRONTO PER IL DOWNLOAD):",
      b_btn_dl_file: "Scarica File Originale Completo →",
      b_viral_q: "Vendi file digitali, mod di gioco o e-book?",
      b_viral_cta: "Crea anche tu un link di scambio →",
      btn_copy_long: "Copia il link lungo (di riserva)",
      unavail_desc: "Il servizio dei link è momentaneamente non disponibile. Riprova tra un minuto.",
      terms_title: "Prima di creare il link",
      terms_intro: "Leggi e accetta. Poi il wallet ti chiede di firmare: è gratis e non sposta fondi.",
      terms_p1: "BEEXTREE è solo un software che facilita lo scambio sicuro di file digitali. Non è venditore, intermediario né garante e non è parte dello scambio.",
      terms_p2: "Sei tu l'unico responsabile del file, della sua liceità, della descrizione, del prezzo e di ciò che prometti all'acquirente.",
      terms_p3: "I fondi passano da uno smart contract su Solana: BEEXTREE non li custodisce e non può annullare o rimborsare un pagamento. Non c'è un arbitro.",
      terms_p4: "BEEXTREE non risponde dei beni scambiati né delle controversie tra te e l'acquirente e può bloccare i link vietati.",
      terms_p5: "Registriamo il tuo wallet, la tua firma, la data e la versione di queste condizioni, come prova della tua accettazione.",
      terms_read_full: "Leggi le condizioni complete",
      terms_read_privacy: "Informativa privacy",
      terms_check: "Ho letto e accetto le condizioni: la responsabilità dei beni scambiati ricade interamente su di me, che creo il link.",
      terms_sign: "Accetta e firma con Phantom",
      terms_cancel: "Annulla",
      terms_wait: "Conferma la firma nella finestra di Phantom…",
      terms_err_mismatch: "Il wallet collegato non è quello di incasso scritto nel modulo. Collega lo stesso wallet o correggi l'indirizzo.",
      terms_err_rejected: "Firma annullata: senza la firma il link non viene creato.",
      terms_err_registry: "Il registro delle accettazioni non risponde, quindi il link non è stato creato. Riprova tra un minuto.",
      terms_err_generic: "Non è stato possibile completare la firma o la registrazione. Riprova.",
      terms_err_nophantom: "Phantom non è stato trovato. Aprilo o installalo e riprova.",
      b_rules: "Pagando, blocchi l'importo in uno smart contract. Puoi annullare e riavere i fondi (meno la commissione di 0,01) solo entro i primi 90 secondi. Dopo, vanno al venditore quando confermi o, al più tardi, dopo 15 minuti. Non c'è un arbitro. BEEXTREE è solo un software e non risponde dei beni scambiati: ne risponde chi ha creato il link.",
      b_rules_link: "Condizioni complete",
      footer_legal: "Condizioni e privacy",
      b_status_locked: "TOKEN VINCOLATI NELLO SMART CONTRACT (15 MIN)",
      b_status_released: "TOKEN RILASCIATI AL DESTINATARIO",
      b_btn_release: "Conferma File e Sblocca Subito il Download",
      b_btn_completed: "SCAMBIO COMPLETATO",
      b_verify_title: "FINESTRA DI VERIFICA (60 SEC):",
      b_verify_desc: "Se il file mostrato in streaming è incompleto o non corrisponde, richiedi il rimborso immediato prima dello scadere dei 60 secondi.",
      b_btn_cancel: "Interrompi Transazione — Annulla e Rimborsa",
      b_confirm_cancel_desc: "Confermi l'annullamento? I token vincolati verranno rimborsati immediatamente sul tuo wallet.",
      b_btn_confirm_refund: "Conferma Rimborso Immediato",
      b_btn_back: "Indietro",
      b_expired_msg: "Verifica di 60 secondi completata. Rimborso disabilitato. Conferma qui sotto per rilasciare il pagamento e sbloccare il download.",
      b_refund_alert: "Scambio annullato entro la finestra di verifica di 60 secondi. I fondi sono stati rimborsati all'acquirente.",
      ph_wallet: "Es. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Es. Modello 3D / E-book / Audio",
      ph_preview: "Es. https://drive.google.com/... (Campione / Demo)",
      ph_secret: "Es. https://drive.google.com/file/d/.../view"
    },
    es: {
      tamper_title: "ENLACE ESCROW CORRUPTO O MANIPULADO",
      tamper_desc: "Uno o más caracteres de este enlace cifrado B*3 fueron eliminados o modificados. Por tu seguridad, el protocolo ha bloqueado esta transacción porque el sello criptográfico no coincide.",
      tamper_status: "TRANSACCIÓN BLOQUEADA POR EL PROTOCOLO",
      tamper_btn: "← Volver al Generador BEEXTREE",
      hero_title: "Protocolo P2P Descentralizado para Archivos Digitales.",
      hero_motto: "Genera, comparte, cobra.",
      hero_sub1: "Escrow P2P directo para e-books, mods de juegos, modelos 3D, audio y archivos digitales.",
      hero_sub2: "Infraestructura escrow no custodial impulsada por Smart Contracts en Solana con vista previa pública opcional y verificación de Vidrio Blindado de 60 segundos.",
      gen_header: "GENERADOR DE ENLACES P2P",
      lbl_wallet: "1. DESTINATARIO (TU CARTERA SOLANA)",
      lbl_sel_token: "SELECCIONAR TOKEN DE COBRO (BLOQUEADO PARA COMPRADOR)",
      lbl_amount: "2. VALOR NETO",
      lbl_desc: "3. REFERENCIA DEL ARCHIVO",
      lbl_preview: "4. ENLACE DE VISTA PREVIA PÚBLICA (Visible antes de pagar)",
      hint_preview: "Permite al comprador verificar una muestra o demo antes de bloquear los tokens.",
      lbl_secret: "5. ENLACE DEL ARCHIVO ORIGINAL (Streaming en 60s y descarga después)",
      hint_secret: "Cifrado en el servidor (AES-256-GCM). PDF: imágenes de páginas con marca de agua. Audio: extracto de 30s de baja calidad. ZIP/mods: lista de archivos. La descarga se desbloquea solo tras la liberación on-chain. Enlace Drive 'Cualquiera con el enlace', máx. 50 MB.",
      err_server: "Error del servidor: no se pudo crear el enlace. Inténtalo de nuevo.",
      err_price: "Por ahora el precio máximo por enlace es {max}. Baja el precio e inténtalo de nuevo.",
      warn_changed: "ATENCIÓN: este archivo cambió después de crear el enlace. No pagues: pide un enlace nuevo al vendedor.",
      err_file: "No se puede leer el archivo. Compártelo en Google Drive como 'Cualquiera con el enlace' (máx. 50 MB) e inténtalo de nuevo.",
      lbl_ttl: "VALIDEZ DEL ENLACE (después, nadie podrá pagar)",
      ttl_never: "Sin caducidad",
      lbl_valid: "Válido hasta",
      expired_desc: "Este enlace ha caducado. Pide al vendedor uno nuevo.",
      rec_hint: "¿Ya pagaste este archivo? Puedes recuperar la descarga con la misma wallet, incluso tras recargar la página o desde otro dispositivo.",
      rec_btn: "¿Ya pagaste? Recupera tu descarga",
      rec_none: "No se encontró ningún pago de este archivo con esta wallet. Si pagaste con otra wallet, conecta esa.",
      rec_open: "Pago encontrado y aún abierto. Reanudando...",
      rec_used: "Esta wallet ya tiene un pago registrado para este archivo. Si ya pagaste, pulsa en su lugar «Recupera tu descarga». Para pagar de nuevo, pulsa otra vez el botón de pago.",
      rec_old: "Esta compra tiene más de 7 días, así que ya no se puede recuperar la descarga aquí. Contacta al vendedor.",
      rec_sent_err: "Puede que el pago se haya realizado aunque la página no lo registrara. Antes de pagar de nuevo, pulsa «Recupera tu descarga» para comprobarlo.",
      err_changed_pre: "ATENCIÓN: el vendedor cambió el archivo después de tu pago. NO liberes el pago. Si la ventana de reembolso sigue abierta, usa el botón de reembolso.",
      err_changed_post: "El vendedor cambió este archivo después de crear el enlace, por lo que la descarga se bloqueó para protegerte. Contacta al vendedor.",
      err_unlock: "El sistema no pudo confirmar tu pago on-chain para este archivo. Si la ventana de reembolso sigue abierta, puedes cancelar y recuperar tus tokens.",
      err_temp: "Problema temporal (red, Solana o Google Drive). Espera un minuto e inténtalo de nuevo.",
      err_session: "Sesión caducada. Pulsa «Recupera tu descarga» para continuar.",
      err_notyet: "El servidor todavía no ve la liberación. Espera unos segundos y pulsa el botón de nuevo.",
      err_exec: "Los archivos ejecutables directos (.exe, .bat, scripts…) no se pueden vender aquí. Comparte los mods en un archivo ZIP.",
      blocked_desc: "Este contenido fue bloqueado por el protocolo tras una denuncia o un control de seguridad.",
      err_prev: "El enlace de vista previa pública debe estar en Google Drive, YouTube, SoundCloud, Vimeo, Dropbox o Imgur.",
      fl_exe: "⚠ Este archivo comprimido contiene archivos ejecutables (.exe, .dll, scripts). Ábrelo solo si confías en el vendedor.",
      fl_enc: "⚠ Este archivo comprimido tiene contraseña o no se pudo inspeccionar, por lo que su contenido es desconocido.",
      fl_bomb: "⚠ Este archivo comprimido ocupa un tamaño muy grande al extraerse.",
      fl_act: "⚠ Este archivo contiene contenido activo (scripts, macros o archivos incrustados).",
      warn_av: "Este archivo es de un vendedor externo. Analízalo con un antivirus antes de abrirlo.",
      err_malware: "Este archivo fue marcado como malicioso por los antivirus. No se creó el enlace.",
      opt_full: "Solo audio: permitir el audio COMPLETO como vista previa durante los 60s (el comprador podría grabarlo o copiarlo). Apagado = extracto de 30s de baja calidad.",
      btn_gen: "Generar Enlace Cifrado →",
      lbl_ready: "Enlace de Intercambio Listo:",
      btn_copy: "Copiar",
      btn_prev_screen: "Vista Previa de Contraparte →",
      how_title: "ARQUITECTURA DEL PROTOCOLO Y GUÍA OPERATIVA",
      how_s1_t: "01. Un solo paso para el vendedor: enlace del archivo, precio, firma",
      how_s1_d: "Pega el enlace de Google Drive del archivo, elige el token (EURC o USDC), el precio neto que quieres recibir y cuánto dura el enlace, marca las condiciones y pulsa «Aceptar y firmar con Phantom». El dinero llega a la wallet con la que firmas: no hay que copiar ninguna dirección. La descripción y la vista previa pública son opcionales. El servidor cifra el enlace del archivo con AES-256-GCM. Desde el móvil, tus datos llegan cifrados a la app Phantom, donde solo tienes que aprobar (es gratis y no mueve fondos). Después comparte el enlace, también por WhatsApp.",
      how_s2_t: "02. El comprador revisa el enlace y bloquea los fondos (escrow de 15 minutos)",
      how_s2_d: "El comprador abre el enlace: la comprobación antimanipulación es automática y, si el vendedor la añadió, puede ver la vista previa pública. El botón de pago bloquea en el Smart Contract, durante 15 minutos, exactamente el token y el importe fijados por el vendedor. Desde el móvil, un toque abre Phantom y el pago se inicia solo: basta con confirmarlo.",
      how_s3_t: "03. Inspección en Streaming de 60 Segundos con Vidrio Blindado",
      how_s3_d: "Cuando el servidor verifica el bloqueo de los tokens en Solana, empieza la ventana de verificación de 60 segundos. El servidor muestra el archivo sin enviarlo nunca: los PDF como imágenes de las páginas con marca de agua (solo las primeras), el audio como un extracto de 30 segundos de baja calidad (o completo, si el vendedor lo permite), los ZIP y mods como la lista de archivos que contienen. Si el archivo está incompleto o no corresponde, el comprador puede cancelar y recuperar el importe al instante (la comisión de 0,01 no se reembolsa).",
      how_s4_t: "04. Liquidación Final y Desbloqueo de Descarga",
      how_s4_d: "Cuando el comprador pulsa Confirmar, la transacción de liberación se firma en Solana, se cierra el reembolso y el servidor desbloquea la descarga directa solo tras verificar esa liberación on-chain. Los tokens bloqueados van a la cartera del vendedor.",
      faq_title: "PREGUNTAS FRECUENTES (FAQ)",
      faq_q1: "¿Qué tokens y red acepta el protocolo?",
      faq_a1: "El protocolo opera exclusivamente en la red Solana y acepta las stablecoins nativas EURC y USDC. El vendedor fija la moneda.",
      faq_q2: "¿Cómo previene el fraude el sistema de Vidrio Blindado?",
      faq_a2: "La URL del archivo original se cifra en el servidor con AES-256-GCM y solo se desbloquea tras la verificación on-chain. Durante los 60 segundos, el comprador revisa el archivo en la ventana de solo lectura, mientras la descarga sigue bloqueada hasta que confirma.",
      faq_q3: "¿Cómo se gestionan los fondos y los pagos?",
      faq_a3: "El protocolo es no custodial. Los tokens permanecen en el Smart Contract de Solana durante el escrow de 15 minutos y van directo a la cartera del vendedor.",
      faq_q4: "¿Qué activos digitales están permitidos?",
      faq_a4: "Exclusivamente archivos digitales (e-books, mods de juegos, modelos 3D, audio, software y gráficos).",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "REFERENCIA:",
      b_lbl_seller: "DESTINATARIO:",
      b_lbl_token: "TOKEN REQUERIDO:",
      b_lbl_net: "VALOR NETO:",
      b_lbl_fee: "TARIFA TÉCNICA:",
      b_lbl_tot: "TOTAL:",
      b_prev_title: "VISTA PREVIA PÚBLICA (Inspeccionar antes de bloquear fondos):",
      b_btn_pay: "Conectar Cartera (Phantom) y Bloquear Tokens",
      b_armored_title: "STREAMING VIDRIO BLINDADO (60s):",
      b_dl_locked: "DESCARGA BLOQUEADA",
      b_shield_tag: "SOLO LECTURA",
      b_armored_desc: "Desplázate por las páginas para revisar el PDF original (solo las primeras, con marca de agua). La descarga sigue bloqueada hasta que el pago se libere on-chain.",
      b_unlocked_title: "ARCHIVO ORIGINAL DESBLOQUEADO:",
      b_btn_dl_file: "Descargar Archivo Original Completo →",
      b_viral_q: "¿Vendes archivos digitales, mods o e-books?",
      b_viral_cta: "Crea tú también un enlace de intercambio →",
      btn_copy_long: "Copiar el enlace largo (de reserva)",
      unavail_desc: "El servicio de enlaces no está disponible temporalmente. Inténtalo de nuevo en un minuto.",
      terms_title: "Antes de crear el enlace",
      terms_intro: "Lee y acepta. Después tu cartera te pedirá firmar: es gratis y no mueve fondos.",
      terms_p1: "BEEXTREE es solo un software que facilita el intercambio seguro de archivos digitales. No es vendedor, intermediario ni garante, y no es parte del intercambio.",
      terms_p2: "Eres el único responsable del archivo, de su licitud, de la descripción, del precio y de lo que prometas al comprador.",
      terms_p3: "Los fondos pasan por un contrato inteligente en Solana: BEEXTREE no los custodia y no puede anular ni reembolsar un pago. No hay árbitro.",
      terms_p4: "BEEXTREE no responde de los bienes intercambiados ni de las disputas entre tú y el comprador, y puede bloquear enlaces prohibidos.",
      terms_p5: "Registramos tu cartera, tu firma, la fecha y la versión de estas condiciones, como prueba de tu aceptación.",
      terms_read_full: "Leer las condiciones completas",
      terms_read_privacy: "Política de privacidad",
      terms_check: "He leído y acepto las condiciones: la responsabilidad de los bienes intercambiados recae por completo en mí, que creo el enlace.",
      terms_sign: "Aceptar y firmar con Phantom",
      terms_cancel: "Cancelar",
      terms_wait: "Confirma la firma en la ventana de Phantom…",
      terms_err_mismatch: "La cartera conectada no es la de cobro indicada en el formulario. Conecta la misma cartera o corrige la dirección.",
      terms_err_rejected: "Firma cancelada: sin la firma no se crea el enlace.",
      terms_err_registry: "El registro de aceptaciones no responde, por lo que el enlace no se ha creado. Inténtalo de nuevo en un minuto.",
      terms_err_generic: "No se pudo completar la firma o el registro. Inténtalo de nuevo.",
      terms_err_nophantom: "No se encontró Phantom. Ábrelo o instálalo e inténtalo de nuevo.",
      b_rules: "Al pagar, bloqueas el importe en un contrato inteligente. Puedes cancelar y recuperarlo (menos la comisión de 0,01) solo en los primeros 90 segundos. Después va al vendedor cuando confirmes o, como máximo, tras 15 minutos. No hay árbitro. BEEXTREE es solo un software y no responde de los bienes intercambiados: responde quien creó el enlace.",
      b_rules_link: "Condiciones completas",
      footer_legal: "Condiciones y privacidad",
      b_status_locked: "TOKENS BLOQUEADOS EN SMART CONTRACT (15 MIN)",
      b_status_released: "TOKENS LIBERADOS AL DESTINATARIO",
      b_btn_release: "Confirmar Archivo y Desbloquear Descarga",
      b_btn_completed: "INTERCAMBIO COMPLETADO",
      b_verify_title: "VENTANA DE VERIFICACIÓN (60 SEG):",
      b_verify_desc: "Si el archivo está incompleto, solicita un reembolso inmediato antes de que expiren los 60 segundos.",
      b_btn_cancel: "Abortar Transacción — Anular y Reembolsar",
      b_confirm_cancel_desc: "¿Confirmas la anulación? Los tokens bloqueados serán reembolsados inmediatamente.",
      b_btn_confirm_refund: "Confirmar Reembolso Inmediato",
      b_btn_back: "Atrás",
      b_expired_msg: "Verificación de 60 segundos completada. Reembolso desactivado. Confirma abajo para liberar el pago y desbloquear la descarga.",
      b_refund_alert: "Intercambio cancelado dentro de los 60 segundos. Los fondos han sido reembolsados.",
      ph_wallet: "Ej. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Ej. Modelo 3D / E-book",
      ph_preview: "Ej. https://drive.google.com/... (Muestra / Demo)",
      ph_secret: "Ej. https://drive.google.com/file/d/.../view"
    },
    fr: {
      tamper_title: "LIEN ESCROW CORROMPU OU ALTÉRÉ",
      tamper_desc: "Un ou plusieurs caractères de ce lien chiffré B*3 ont été supprimés ou modifiés. Pour votre sécurité, le protocole a bloqué cette transaction car le sceau cryptographique est invalide.",
      tamper_status: "TRANSACTION BLOQUÉE PAR LE PROTOCOLE",
      tamper_btn: "← Retour au Générateur BEEXTREE",
      hero_title: "Protocole P2P Décentralisé pour Fichiers Numériques.",
      hero_motto: "Générez, partagez, encaissez.",
      hero_sub1: "Escrow P2P direct pour e-books, mods de jeux, modèles 3D, audio et fichiers numériques.",
      hero_sub2: "Infrastructure escrow non-custodiale sur Solana par Smart Contract avec aperçu public facultatif et vérification Verre Blindé de 60 secondes.",
      gen_header: "GÉNÉRATEUR DE LIENS P2P",
      lbl_wallet: "1. DESTINATAIRE (VOTRE WALLET SOLANA)",
      lbl_sel_token: "CHOISIR LE TOKEN DE PAIEMENT (VERROUILLÉ POUR L'ACHETEUR)",
      lbl_amount: "2. VALEUR NETTE",
      lbl_desc: "3. RÉFÉRENCE DU FICHIER",
      lbl_preview: "4. LIEN D'APERÇU PUBLIC (Visible avant paiement)",
      hint_preview: "Permet à l'acheteur de vérifier un extrait ou une démo avant de bloquer les tokens.",
      lbl_secret: "5. LIEN DU FICHIER ORIGINAL (Streaming 60s et téléchargement après)",
      hint_secret: "Chiffré côté serveur (AES-256-GCM). PDF : images de pages filigranées. Audio : extrait de 30s en basse qualité. ZIP/mods : liste des fichiers. Le téléchargement ne se débloque qu'après la libération on-chain. Lien Drive 'Toute personne avec le lien', max 50 Mo.",
      err_server: "Erreur serveur : impossible de créer le lien. Réessayez.",
      err_price: "Pour l'instant, le prix maximum par lien est de {max}. Baissez le prix et réessayez.",
      warn_changed: "ATTENTION : ce fichier a changé après la création du lien. Ne payez pas : demandez un nouveau lien au vendeur.",
      err_file: "Impossible de lire le fichier. Partagez-le sur Google Drive en 'Toute personne avec le lien' (max 50 Mo) et réessayez.",
      lbl_ttl: "VALIDITÉ DU LIEN (ensuite, plus personne ne peut payer)",
      ttl_never: "Sans expiration",
      lbl_valid: "Valable jusqu'au",
      expired_desc: "Ce lien a expiré. Demandez-en un nouveau au vendeur.",
      rec_hint: "Vous avez déjà payé ce fichier ? Vous pouvez récupérer le téléchargement avec le même wallet, même après avoir rechargé la page ou depuis un autre appareil.",
      rec_btn: "Déjà payé ? Récupérer le téléchargement",
      rec_none: "Aucun paiement trouvé pour ce fichier avec ce wallet. Si vous avez payé avec un autre wallet, connectez celui-là.",
      rec_open: "Paiement trouvé et encore ouvert. Reprise...",
      rec_used: "Ce wallet a déjà un paiement enregistré pour ce fichier. Si vous avez déjà payé, appuyez plutôt sur « Récupérer le téléchargement ». Pour payer à nouveau, appuyez encore sur le bouton de paiement.",
      rec_old: "Cet achat date de plus de 7 jours : le téléchargement ne peut plus être récupéré ici. Contactez le vendeur.",
      rec_sent_err: "Le paiement a peut-être abouti même si la page ne l'a pas enregistré. Avant de payer à nouveau, appuyez sur « Récupérer le téléchargement » pour vérifier.",
      err_changed_pre: "ATTENTION : le vendeur a modifié le fichier après votre paiement. Ne libérez PAS le paiement. Si la fenêtre de remboursement est encore ouverte, utilisez le bouton de remboursement.",
      err_changed_post: "Le vendeur a modifié ce fichier après la création du lien : le téléchargement a été bloqué pour vous protéger. Contactez le vendeur.",
      err_unlock: "Le système n'a pas pu confirmer votre paiement on-chain pour ce fichier. Si la fenêtre de remboursement est encore ouverte, vous pouvez annuler et récupérer vos tokens.",
      err_temp: "Problème temporaire (réseau, Solana ou Google Drive). Attendez une minute et réessayez.",
      err_session: "Session expirée. Appuyez sur « Récupérer le téléchargement » pour continuer.",
      err_notyet: "Le serveur ne voit pas encore la libération. Attendez quelques secondes et appuyez de nouveau sur le bouton.",
      err_exec: "Les fichiers exécutables directs (.exe, .bat, scripts…) ne peuvent pas être vendus ici. Partagez les mods dans une archive ZIP.",
      blocked_desc: "Ce contenu a été bloqué par le protocole à la suite d'un signalement ou d'un contrôle de sécurité.",
      err_prev: "Le lien d'aperçu public doit être hébergé sur Google Drive, YouTube, SoundCloud, Vimeo, Dropbox ou Imgur.",
      fl_exe: "⚠ Cette archive contient des fichiers exécutables (.exe, .dll, scripts). Ne l'ouvrez que si vous faites confiance au vendeur.",
      fl_enc: "⚠ Cette archive est protégée par mot de passe ou n'a pas pu être inspectée : son contenu est inconnu.",
      fl_bomb: "⚠ Cette archive occupe une taille très importante une fois extraite.",
      fl_act: "⚠ Ce fichier contient du contenu actif (scripts, macros ou fichiers intégrés).",
      warn_av: "Ce fichier provient d'un vendeur tiers. Analysez-le avec un antivirus avant de l'ouvrir.",
      err_malware: "Ce fichier a été signalé comme malveillant par des antivirus. Le lien n'a pas été créé.",
      opt_full: "Audio uniquement : autoriser l'audio COMPLET en aperçu pendant les 60s (l'acheteur pourrait l'enregistrer ou le copier). Désactivé = extrait de 30s en basse qualité.",
      btn_gen: "Générer le Lien Chiffré →",
      lbl_ready: "Lien d'Échange Prêt :",
      btn_copy: "Copier",
      btn_prev_screen: "Aperçu Écran Contrepartie →",
      how_title: "ARCHITECTURE DU PROTOCOLE ET GUIDE OPÉRATIONNEL",
      how_s1_t: "01. Une seule étape pour le vendeur : lien du fichier, prix, signature",
      how_s1_d: "Collez le lien Google Drive du fichier, choisissez le token (EURC ou USDC), le prix net que vous voulez recevoir et la durée du lien, cochez les conditions et appuyez sur « Accepter et signer avec Phantom ». L'argent arrive sur le wallet avec lequel vous signez : aucune adresse à copier. La description et l'aperçu public sont facultatifs. Le serveur chiffre le lien du fichier en AES-256-GCM. Depuis un téléphone, vos données arrivent chiffrées dans l'app Phantom, où il suffit d'approuver (c'est gratuit et aucun fonds ne bouge). Partagez ensuite le lien, y compris sur WhatsApp.",
      how_s2_t: "02. L'acheteur vérifie le lien et bloque les fonds (escrow de 15 minutes)",
      how_s2_d: "L'acheteur ouvre le lien : le contrôle anti-manipulation est automatique et, si le vendeur en a ajouté un, il peut consulter l'aperçu public. Le bouton de paiement bloque dans le Smart Contract, pendant 15 minutes, exactement le token et le montant fixés par le vendeur. Sur téléphone, un appui ouvre Phantom et le paiement démarre tout seul : il suffit de le confirmer.",
      how_s3_t: "03. Inspection en Streaming de 60 Secondes avec Verre Blindé",
      how_s3_d: "Une fois le blocage des tokens vérifié sur Solana par le serveur, la fenêtre de vérification de 60 secondes démarre. Le serveur montre le fichier sans jamais l'envoyer : les PDF sous forme d'images de pages filigranées (premières pages seulement), l'audio sous forme d'extrait de 30 secondes en basse qualité (ou en entier, si le vendeur l'autorise), les ZIP et mods sous forme de liste des fichiers contenus. Si le fichier est incomplet ou ne correspond pas, l'acheteur peut annuler et récupérer aussitôt le montant (les frais de 0,01 ne sont pas remboursés).",
      how_s4_t: "04. Règlement Final et Déblocage du Téléchargement",
      how_s4_d: "Lorsque l'acheteur confirme, la transaction de libération est signée sur Solana, le remboursement est fermé et le serveur ne débloque le téléchargement direct qu'après avoir vérifié cette libération on-chain. Les tokens bloqués vont au wallet du vendeur.",
      faq_title: "QUESTIONS FRÉQUENTES (FAQ)",
      faq_q1: "Quels tokens et quel réseau le protocole accepte-t-il ?",
      faq_a1: "Le protocole fonctionne exclusivement sur Solana et accepte EURC et USDC. Le token est défini par le vendeur.",
      faq_q2: "Comment le Verre Blindé empêche-t-il la fraude ?",
      faq_a2: "L'URL du fichier original est chiffrée côté serveur en AES-256-GCM et n'est débloquée qu'après la vérification on-chain. Pendant les 60 secondes, l'acheteur examine le fichier dans la fenêtre en lecture seule, tandis que le téléchargement reste bloqué jusqu'à la confirmation.",
      faq_q3: "Comment sont gérés les fonds ?",
      faq_a3: "Le protocole est strictement non-custodial via Smart Contract Solana.",
      faq_q4: "Quels actifs numériques sont autorisés ?",
      faq_a4: "Exclusivement les fichiers numériques (e-books, mods, 3D, audio, logiciels).",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "RÉFÉRENCE :",
      b_lbl_seller: "DESTINATAIRE :",
      b_lbl_token: "TOKEN REQUIS :",
      b_lbl_net: "VALEUR NETTE :",
      b_lbl_fee: "FRAIS TECH :",
      b_lbl_tot: "TOTAL :",
      b_prev_title: "APERÇU PUBLIC (Inspecter avant de bloquer les fonds) :",
      b_btn_pay: "Connecter Wallet (Phantom) et Bloquer les Tokens",
      b_armored_title: "STREAMING VERRE BLINDÉ (60s) :",
      b_dl_locked: "TÉLÉCHARGEMENT BLOQUÉ",
      b_shield_tag: "LECTURE SEULE",
      b_armored_desc: "Parcourez les pages ci-dessous pour vérifier le PDF original (premières pages seulement, avec filigrane). Le téléchargement reste bloqué jusqu'à la libération du paiement on-chain.",
      b_unlocked_title: "FICHIER ORIGINAL DÉBLOQUÉ :",
      b_btn_dl_file: "Télécharger le Fichier Original Complet →",
      b_viral_q: "Vous vendez des fichiers numériques, mods ou e-books ?",
      b_viral_cta: "Créez vous aussi un lien d'échange →",
      btn_copy_long: "Copier le lien long (de secours)",
      unavail_desc: "Le service de liens est temporairement indisponible. Réessayez dans une minute.",
      terms_title: "Avant de créer le lien",
      terms_intro: "Lisez et acceptez. Ensuite votre wallet vous demandera de signer : c'est gratuit et cela ne déplace aucun fonds.",
      terms_p1: "BEEXTREE est seulement un logiciel qui facilite l'échange sécurisé de fichiers numériques. Ce n'est ni le vendeur, ni un intermédiaire, ni un garant, et il n'est pas partie à l'échange.",
      terms_p2: "Vous êtes seul responsable du fichier, de sa licéité, de la description, du prix et de ce que vous promettez à l'acheteur.",
      terms_p3: "Les fonds transitent par un contrat intelligent sur Solana : BEEXTREE ne les détient pas et ne peut ni annuler ni rembourser un paiement. Il n'y a pas d'arbitre.",
      terms_p4: "BEEXTREE n'est pas responsable des biens échangés ni des litiges entre vous et l'acheteur, et peut bloquer les liens interdits.",
      terms_p5: "Nous enregistrons votre wallet, votre signature, la date et la version de ces conditions, comme preuve de votre acceptation.",
      terms_read_full: "Lire les conditions complètes",
      terms_read_privacy: "Politique de confidentialité",
      terms_check: "J'ai lu et j'accepte les conditions : la responsabilité des biens échangés m'incombe entièrement, à moi qui crée le lien.",
      terms_sign: "Accepter et signer avec Phantom",
      terms_cancel: "Annuler",
      terms_wait: "Confirmez la signature dans la fenêtre de Phantom…",
      terms_err_mismatch: "Le wallet connecté n'est pas celui d'encaissement indiqué dans le formulaire. Connectez le même wallet ou corrigez l'adresse.",
      terms_err_rejected: "Signature annulée : sans signature, le lien n'est pas créé.",
      terms_err_registry: "Le registre des acceptations ne répond pas, le lien n'a donc pas été créé. Réessayez dans une minute.",
      terms_err_generic: "Impossible de terminer la signature ou l'enregistrement. Réessayez.",
      terms_err_nophantom: "Phantom est introuvable. Ouvrez-le ou installez-le, puis réessayez.",
      b_rules: "En payant, vous bloquez le montant dans un contrat intelligent. Vous pouvez annuler et le récupérer (moins les frais de 0,01) seulement pendant les 90 premières secondes. Ensuite il va au vendeur quand vous confirmez ou, au plus tard, après 15 minutes. Il n'y a pas d'arbitre. BEEXTREE n'est qu'un logiciel et n'est pas responsable des biens : c'est le créateur du lien qui l'est.",
      b_rules_link: "Conditions complètes",
      footer_legal: "Conditions et confidentialité",
      b_status_locked: "TOKENS BLOQUÉS DANS LE SMART CONTRACT (15 MIN)",
      b_status_released: "TOKENS LIBÉRÉS AU DESTINATAIRE",
      b_btn_release: "Confirmer le Fichier et Débloquer le Téléchargement",
      b_btn_completed: "ÉCHANGE TERMINÉ",
      b_verify_title: "FENÊTRE DE VÉRIFICATION (60 SEC) :",
      b_verify_desc: "Si le fichier est incomplet, demandez un remboursement immédiat avant l'expiration des 60 secondes.",
      b_btn_cancel: "Interrompre la Transaction — Annuler et Rembourser",
      b_confirm_cancel_desc: "Confirmez-vous l'annulation ? Les tokens seront remboursés immédiatement.",
      b_btn_confirm_refund: "Confirmer le Remboursement Immédiat",
      b_btn_back: "Retour",
      b_expired_msg: "Vérification de 60 secondes terminée. Remboursement désactivé. Confirmez ci-dessous pour libérer le paiement et débloquer le téléchargement.",
      b_refund_alert: "Échange annulé dans la fenêtre de 60 secondes. Les fonds ont été remboursés.",
      ph_wallet: "Ex. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Ex. Modèle 3D / E-book",
      ph_preview: "Ex. https://drive.google.com/... (Extrait / Démo)",
      ph_secret: "Ex. https://drive.google.com/file/d/.../view"
    },
    de: {
      tamper_title: "BESCHÄDIGTER ODER MANIPULIERTER ESCROW-LINK",
      tamper_desc: "Ein oder mehrere Zeichen in diesem verschlüsselten B*3-Link wurden gelöscht oder geändert. Zu Ihrer Sicherheit hat das Protokoll diese Transaktion blockiert.",
      tamper_status: "TRANSAKTION VOM PROTOKOLL BLOCKIERT",
      tamper_btn: "← Zurück zum BEEXTREE Generator",
      hero_title: "Dezentrales P2P-Protokoll für Digitale Dateien.",
      hero_motto: "Generieren, teilen, kassieren.",
      hero_sub1: "Direktes P2P-Escrow für E-Books, Game-Mods, 3D-Assets, Audio und digitale Dateien.",
      hero_sub2: "Non-Custodial Escrow-Infrastruktur auf Solana Smart Contracts mit optionaler öffentlicher Vorschau und 60-Sekunden-Panzerglas-Verifizierung.",
      gen_header: "P2P-LINK-GENERATOR",
      lbl_wallet: "1. EMPFÄNGER (IHR SOLANA WALLET)",
      lbl_sel_token: "AUSZAHLUNGS-TOKEN WÄHLEN (FÜR KÄUFER GESPERRT)",
      lbl_amount: "2. NETTOWERT",
      lbl_desc: "3. DATEIREFERENZ",
      lbl_preview: "4. ÖFFENTLICHER VORSCHAU-LINK (Vor Zahlung sichtbar)",
      hint_preview: "Ermöglicht dem Käufer die Prüfung einer Vorschau vor dem Sperren der Token.",
      lbl_secret: "5. ORIGINALDATEI-LINK (60s-Streaming & Download danach)",
      hint_secret: "Serverseitig verschlüsselt (AES-256-GCM). PDF: Seitenbilder mit Wasserzeichen. Audio: 30-s-Ausschnitt in niedriger Qualität. ZIP/Mods: Dateiliste. Der Download wird erst nach der On-Chain-Freigabe entsperrt. Drive-Link 'Jeder mit dem Link', max. 50 MB.",
      err_server: "Serverfehler: Link konnte nicht erstellt werden. Bitte erneut versuchen.",
      err_price: "Der Höchstpreis pro Link beträgt derzeit {max}. Senke den Preis und versuche es erneut.",
      warn_changed: "ACHTUNG: Diese Datei wurde nach der Link-Erstellung geändert. Nicht bezahlen: Fordern Sie beim Verkäufer einen neuen Link an.",
      err_file: "Die Datei kann nicht gelesen werden. Teilen Sie sie in Google Drive mit 'Jeder mit dem Link' (max. 50 MB) und versuchen Sie es erneut.",
      lbl_ttl: "GÜLTIGKEIT DES LINKS (danach kann niemand mehr zahlen)",
      ttl_never: "Unbegrenzt",
      lbl_valid: "Gültig bis",
      expired_desc: "Dieser Link ist abgelaufen. Bitten Sie den Verkäufer um einen neuen.",
      rec_hint: "Diese Datei schon bezahlt? Sie können den Download mit demselben Wallet wiederherstellen, auch nach dem Neuladen der Seite oder auf einem anderen Gerät.",
      rec_btn: "Schon bezahlt? Download wiederherstellen",
      rec_none: "Für diese Datei wurde mit diesem Wallet keine Zahlung gefunden. Falls Sie mit einem anderen Wallet bezahlt haben, verbinden Sie dieses.",
      rec_open: "Zahlung gefunden und noch offen. Wird fortgesetzt...",
      rec_used: "Dieses Wallet hat bereits eine Zahlung für diese Datei. Wenn Sie schon bezahlt haben, drücken Sie stattdessen «Download wiederherstellen». Um erneut zu zahlen, drücken Sie den Zahlen-Button noch einmal.",
      rec_old: "Dieser Kauf ist älter als 7 Tage, der Download kann hier nicht mehr wiederhergestellt werden. Wenden Sie sich an den Verkäufer.",
      rec_sent_err: "Die Zahlung ist möglicherweise durchgegangen, auch wenn die Seite sie nicht erfasst hat. Drücken Sie vor einer erneuten Zahlung «Download wiederherstellen», um das zu prüfen.",
      err_changed_pre: "ACHTUNG: Der Verkäufer hat die Datei nach Ihrer Zahlung geändert. Geben Sie die Zahlung NICHT frei. Wenn das Rückerstattungsfenster noch offen ist, nutzen Sie die Rückerstattung.",
      err_changed_post: "Der Verkäufer hat diese Datei nach Erstellung des Links geändert, daher wurde der Download zu Ihrem Schutz gesperrt. Wenden Sie sich an den Verkäufer.",
      err_unlock: "Das System konnte Ihre On-Chain-Zahlung für diese Datei nicht bestätigen. Wenn das Rückerstattungsfenster noch offen ist, können Sie abbrechen und Ihre Token zurückerhalten.",
      err_temp: "Vorübergehendes Problem (Netzwerk, Solana oder Google Drive). Warten Sie eine Minute und versuchen Sie es erneut.",
      err_session: "Sitzung abgelaufen. Drücken Sie «Download wiederherstellen», um fortzufahren.",
      err_notyet: "Die Freigabe ist für den Server noch nicht sichtbar. Warten Sie einige Sekunden und drücken Sie den Button erneut.",
      err_exec: "Direkt ausführbare Dateien (.exe, .bat, Skripte …) dürfen hier nicht verkauft werden. Teilen Sie Mods als ZIP-Archiv.",
      blocked_desc: "Dieser Inhalt wurde vom Protokoll nach einer Meldung oder Sicherheitsprüfung blockiert.",
      err_prev: "Der öffentliche Vorschau-Link muss bei Google Drive, YouTube, SoundCloud, Vimeo, Dropbox oder Imgur liegen.",
      fl_exe: "⚠ Dieses Archiv enthält ausführbare Dateien (.exe, .dll, Skripte). Öffnen Sie es nur, wenn Sie dem Verkäufer vertrauen.",
      fl_enc: "⚠ Dieses Archiv ist passwortgeschützt oder konnte nicht geprüft werden – der Inhalt ist unbekannt.",
      fl_bomb: "⚠ Dieses Archiv belegt entpackt sehr viel Speicherplatz.",
      fl_act: "⚠ Diese Datei enthält aktive Inhalte (Skripte, Makros oder eingebettete Dateien).",
      warn_av: "Diese Datei stammt von einem Drittanbieter. Prüfen Sie sie vor dem Öffnen mit einem Virenscanner.",
      err_malware: "Diese Datei wurde von Virenscannern als schädlich gemeldet. Der Link wurde nicht erstellt.",
      opt_full: "Nur Audio: vollständiges Audio als Vorschau in den 60s erlauben (der Käufer könnte es aufnehmen oder kopieren). Aus = 30-s-Ausschnitt in niedriger Qualität.",
      btn_gen: "Verschlüsselten Link Generieren →",
      lbl_ready: "Austausch-Link Bereit:",
      btn_copy: "Kopieren",
      btn_prev_screen: "Gegenpartei-Ansicht Vorschau →",
      how_title: "PROTOKOLL-ARCHITEKTUR & BEDIENUNGSANLEITUNG",
      how_s1_t: "01. Ein Schritt für den Verkäufer: Dateilink, Preis, Signatur",
      how_s1_d: "Fügen Sie den Google-Drive-Link der Datei ein, wählen Sie den Token (EURC oder USDC), den Nettopreis, den Sie erhalten möchten, und wie lange der Link gilt, setzen Sie den Haken bei den Bedingungen und tippen Sie auf „Akzeptieren und mit Phantom signieren“. Das Geld geht an das Wallet, mit dem Sie signieren: Sie müssen keine Adresse kopieren. Beschreibung und öffentliche Vorschau sind optional. Der Server verschlüsselt den Dateilink mit AES-256-GCM. Am Handy kommen Ihre Daten verschlüsselt in der Phantom-App an, wo Sie nur noch bestätigen (kostenlos, es wird kein Geld bewegt). Danach teilen Sie den Link, auch per WhatsApp.",
      how_s2_t: "02. Der Käufer prüft den Link und sperrt die Mittel (15-Minuten-Escrow)",
      how_s2_d: "Der Käufer öffnet den Link: Die Prüfung auf Manipulation läuft automatisch, und falls der Verkäufer eine öffentliche Vorschau hinzugefügt hat, kann er sie ansehen. Der Zahlungsbutton sperrt genau den vom Verkäufer festgelegten Token und Betrag für 15 Minuten im Smart Contract. Am Handy öffnet ein Tippen Phantom, und die Zahlung startet von selbst: Sie muss nur bestätigt werden.",
      how_s3_t: "03. 60-Sekunden-Streaming-Prüfung mit Panzerglas",
      how_s3_d: "Sobald der Server die Token-Sperre auf Solana geprüft hat, startet das 60-Sekunden-Prüffenster. Der Server zeigt die Datei, ohne sie je zu senden: PDFs als Seitenbilder mit Wasserzeichen (nur die ersten Seiten), Audio als 30-Sekunden-Ausschnitt in niedriger Qualität (oder vollständig, wenn der Verkäufer es erlaubt), ZIP-Dateien und Mods als Liste der enthaltenen Dateien. Ist die Datei unvollständig oder passt sie nicht, kann der Käufer abbrechen und erhält den Betrag sofort zurück (die Gebühr von 0,01 wird nicht erstattet).",
      how_s4_t: "04. Endgültige Abrechnung & Download-Freischaltung",
      how_s4_d: "Wenn der Käufer bestätigt, wird die Freigabe-Transaktion auf Solana signiert, die Rückerstattung geschlossen und der Server schaltet den Download erst frei, nachdem er die Freigabe on-chain geprüft hat. Die gesperrten Token gehen an die Wallet des Verkäufers.",
      faq_title: "HÄUFIG GESTELLTE FRAGEN (FAQ)",
      faq_q1: "Welche Token akzeptiert das Protokoll?",
      faq_a1: "Ausschließlich native EURC und USDC auf Solana. Der Verkäufer legt den Token verbindlich fest.",
      faq_q2: "Wie schützt Panzerglas beide Parteien?",
      faq_a2: "Die URL der Originaldatei wird serverseitig mit AES-256-GCM verschlüsselt und erst nach der On-Chain-Prüfung freigegeben. Während der 60 Sekunden prüft der Käufer die Datei im Nur-Lese-Fenster, während der Download bis zur Bestätigung gesperrt bleibt.",
      faq_q3: "Wie werden Auszahlungen verwaltet?",
      faq_a3: "Vollständig non-custodial über den Solana Smart Contract.",
      faq_q4: "Welche digitalen Güter sind zulässig?",
      faq_a4: "Ausschließlich digitale Dateien (E-Books, Mods, 3D-Modelle, Audio, Software).",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "REFERENZ:",
      b_lbl_seller: "EMPFÄNGER:",
      b_lbl_token: "ERFORDERLICHER TOKEN:",
      b_lbl_net: "NETTOWERT:",
      b_lbl_fee: "TECH-GEBÜHR:",
      b_lbl_tot: "GESAMT:",
      b_prev_title: "ÖFFENTLICHE VORSCHAU (Vor dem Sperren prüfen):",
      b_btn_pay: "Wallet Verbinden (Phantom) & Token Sperren",
      b_armored_title: "PANZERGLAS-STREAMING (60s):",
      b_dl_locked: "DOWNLOAD GESPERRT",
      b_shield_tag: "SCHREIBGESCHÜTZT",
      b_armored_desc: "Blättern Sie durch die Seiten, um das Original-PDF zu prüfen (nur die ersten Seiten, mit Wasserzeichen). Der Download bleibt gesperrt, bis die Zahlung on-chain freigegeben ist.",
      b_unlocked_title: "FREIGESCHALTETE ORIGINALDATEI:",
      b_btn_dl_file: "Vollständige Originaldatei Herunterladen →",
      b_viral_q: "Verkaufen Sie digitale Dateien, Mods oder E-Books?",
      b_viral_cta: "Erstellen Sie auch einen Tauschlink →",
      btn_copy_long: "Langen Link kopieren (Reserve)",
      unavail_desc: "Der Link-Dienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es in einer Minute erneut.",
      terms_title: "Bevor Sie den Link erstellen",
      terms_intro: "Lesen und akzeptieren Sie. Danach bittet Ihr Wallet um eine Signatur: Sie ist kostenlos und bewegt kein Geld.",
      terms_p1: "BEEXTREE ist nur eine Software, die den sicheren Austausch digitaler Dateien erleichtert. Es ist weder Verkäufer noch Vermittler oder Garant und nicht Partei des Austauschs.",
      terms_p2: "Sie allein sind verantwortlich für die Datei, ihre Rechtmäßigkeit, die Beschreibung, den Preis und das, was Sie dem Käufer versprechen.",
      terms_p3: "Das Geld läuft über einen Smart Contract auf Solana: BEEXTREE verwahrt es nicht und kann keine Zahlung stornieren oder erstatten. Es gibt keinen Schiedsrichter.",
      terms_p4: "BEEXTREE haftet weder für die ausgetauschten Güter noch für Streitigkeiten zwischen Ihnen und dem Käufer und kann verbotene Links sperren.",
      terms_p5: "Wir speichern Ihr Wallet, Ihre Signatur, das Datum und die Version dieser Bedingungen als Nachweis Ihrer Zustimmung.",
      terms_read_full: "Vollständige Bedingungen lesen",
      terms_read_privacy: "Datenschutzerklärung",
      terms_check: "Ich habe die Bedingungen gelesen und akzeptiere sie: Die Verantwortung für die ausgetauschten Güter liegt vollständig bei mir, der den Link erstellt.",
      terms_sign: "Akzeptieren und mit Phantom signieren",
      terms_cancel: "Abbrechen",
      terms_wait: "Bestätigen Sie die Signatur im Phantom-Fenster…",
      terms_err_mismatch: "Das verbundene Wallet ist nicht das im Formular angegebene Empfangs-Wallet. Verbinden Sie dasselbe Wallet oder korrigieren Sie die Adresse.",
      terms_err_rejected: "Signatur abgebrochen: Ohne Signatur wird der Link nicht erstellt.",
      terms_err_registry: "Das Zustimmungsregister antwortet nicht, daher wurde der Link nicht erstellt. Bitte in einer Minute erneut versuchen.",
      terms_err_generic: "Signatur oder Registrierung konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
      terms_err_nophantom: "Phantom wurde nicht gefunden. Öffnen oder installieren Sie Phantom und versuchen Sie es erneut.",
      b_rules: "Mit der Zahlung sperren Sie den Betrag in einem Smart Contract. Sie können nur in den ersten 90 Sekunden stornieren und ihn zurückerhalten (abzüglich der Gebühr von 0,01). Danach geht er an den Verkäufer, wenn Sie bestätigen oder spätestens nach 15 Minuten. Es gibt keinen Schiedsrichter. BEEXTREE ist nur Software und haftet nicht für die Güter: Dafür haftet, wer den Link erstellt hat.",
      b_rules_link: "Vollständige Bedingungen",
      footer_legal: "Bedingungen & Datenschutz",
      b_status_locked: "TOKEN IM SMART CONTRACT GESPERRT (15 MIN)",
      b_status_released: "TOKEN AN EMPFÄNGER FREIGEGEBEN",
      b_btn_release: "Datei Bestätigen & Download Freischalten",
      b_btn_completed: "AUSTAUSCH ABGESCHLOSSEN",
      b_verify_title: "VERIFIZIERUNGSFENSTER (60 SEK):",
      b_verify_desc: "Falls die Datei unvollständig ist, fordern Sie vor Ablauf der 60 Sekunden eine Rückerstattung an.",
      b_btn_cancel: "Transaktion Abbrechen — Stornieren & Rückerstatten",
      b_confirm_cancel_desc: "Stornierung bestätigen? Gesperrte Token werden sofort zurückerstattet.",
      b_btn_confirm_refund: "Sofortige Rückerstattung Bestätigen",
      b_btn_back: "Zurück",
      b_expired_msg: "60-Sekunden-Prüfung abgeschlossen. Rückerstattung deaktiviert. Bestätigen Sie unten, um die Zahlung freizugeben und den Download freizuschalten.",
      b_refund_alert: "Austausch innerhalb des 60-Sekunden-Fensters abgebrochen. Mittel wurden zurückerstattet.",
      ph_wallet: "Bsp. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Bsp. 3D-Modell / E-Book",
      ph_preview: "Bsp. https://drive.google.com/... (Muster / Demo)",
      ph_secret: "Bsp. https://drive.google.com/file/d/.../view"
    },
    pt: {
      tamper_title: "LINK ESCROW CORROMPIDO OU ADULTERADO",
      tamper_desc: "Um ou mais caracteres neste link criptografado B*3 foram excluídos ou modificados. Para sua segurança, o protocolo bloqueou esta transação porque o selo criptográfico não corresponde.",
      tamper_status: "TRANSAÇÃO BLOQUEADA PELO PROTOCOLO",
      tamper_btn: "← Voltar ao Gerador BEEXTREE",
      hero_title: "Protocolo P2P Descentralizado para Arquivos Digitais.",
      hero_motto: "Gere, compartilhe, receba.",
      hero_sub1: "Escrow P2P direto para e-books, mods de jogos, modelos 3D, áudio e arquivos digitais.",
      hero_sub2: "Infraestrutura escrow não-custodial baseada em Smart Contracts na Solana com pré-visualização pública opcional e verificação de Vidro Blindado de 60 segundos.",
      gen_header: "GERADOR DE LINKS P2P",
      lbl_wallet: "1. DESTINATÁRIO (SUA CARTEIRA SOLANA)",
      lbl_sel_token: "SELECIONE O TOKEN DE RECEBIMENTO (BLOQUEADO PARA COMPRADOR)",
      lbl_amount: "2. VALOR LÍQUIDO",
      lbl_desc: "3. REFERÊNCIA DO ARQUIVO",
      lbl_preview: "4. LINK DE PRÉ-VISUALIZAÇÃO PÚBLICA (Visível antes de pagar)",
      hint_preview: "Permite ao comprador verificar uma amostra antes de bloquear os tokens.",
      lbl_secret: "5. LINK DO ARQUIVO ORIGINAL (Streaming em 60s e download após)",
      hint_secret: "Criptografado no servidor (AES-256-GCM). PDF: imagens das páginas com marca d'água. Áudio: trecho de 30s em baixa qualidade. ZIP/mods: lista de arquivos. O download só é liberado após a liberação on-chain. Link do Drive 'Qualquer pessoa com o link', máx. 50 MB.",
      err_server: "Erro do servidor: não foi possível criar o link. Tente novamente.",
      err_price: "Por enquanto, o preço máximo por link é {max}. Reduza o preço e tente novamente.",
      warn_changed: "ATENÇÃO: este arquivo mudou depois da criação do link. Não pague: peça um novo link ao vendedor.",
      err_file: "Não foi possível ler o arquivo. Compartilhe no Google Drive como 'Qualquer pessoa com o link' (máx. 50 MB) e tente de novo.",
      lbl_ttl: "VALIDADE DO LINK (depois, ninguém poderá pagar)",
      ttl_never: "Sem expiração",
      lbl_valid: "Válido até",
      expired_desc: "Este link expirou. Peça um novo ao vendedor.",
      rec_hint: "Já pagou este arquivo? Você pode recuperar o download com a mesma wallet, mesmo depois de recarregar a página ou em outro dispositivo.",
      rec_btn: "Já pagou? Recupere o download",
      rec_none: "Nenhum pagamento encontrado para este arquivo com esta wallet. Se pagou com outra wallet, conecte essa.",
      rec_open: "Pagamento encontrado e ainda aberto. Retomando...",
      rec_used: "Esta wallet já tem um pagamento registrado para este arquivo. Se já pagou, pressione «Recupere o download». Para pagar de novo, pressione o botão de pagamento mais uma vez.",
      rec_old: "Esta compra tem mais de 7 dias, então o download não pode mais ser recuperado aqui. Fale com o vendedor.",
      rec_sent_err: "O pagamento pode ter sido concluído mesmo que a página não o tenha registrado. Antes de pagar de novo, pressione «Recupere o download» para verificar.",
      err_changed_pre: "ATENÇÃO: o vendedor alterou o arquivo depois do seu pagamento. NÃO libere o pagamento. Se a janela de reembolso ainda estiver aberta, use o botão de reembolso.",
      err_changed_post: "O vendedor alterou este arquivo depois da criação do link, por isso o download foi bloqueado para proteger você. Fale com o vendedor.",
      err_unlock: "O sistema não conseguiu confirmar seu pagamento on-chain para este arquivo. Se a janela de reembolso ainda estiver aberta, você pode cancelar e receber seus tokens de volta.",
      err_temp: "Problema temporário (rede, Solana ou Google Drive). Espere um minuto e tente de novo.",
      err_session: "Sessão expirada. Pressione «Recupere o download» para continuar.",
      err_notyet: "O servidor ainda não vê a liberação. Espere alguns segundos e pressione o botão de novo.",
      err_exec: "Arquivos executáveis diretos (.exe, .bat, scripts…) não podem ser vendidos aqui. Compartilhe os mods em um arquivo ZIP.",
      blocked_desc: "Este conteúdo foi bloqueado pelo protocolo após uma denúncia ou verificação de segurança.",
      err_prev: "O link da pré-visualização pública deve estar no Google Drive, YouTube, SoundCloud, Vimeo, Dropbox ou Imgur.",
      fl_exe: "⚠ Este arquivo compactado contém arquivos executáveis (.exe, .dll, scripts). Abra-o somente se confiar no vendedor.",
      fl_enc: "⚠ Este arquivo compactado tem senha ou não pôde ser inspecionado, então o conteúdo é desconhecido.",
      fl_bomb: "⚠ Este arquivo compactado ocupa um tamanho muito grande quando extraído.",
      fl_act: "⚠ Este arquivo contém conteúdo ativo (scripts, macros ou arquivos incorporados).",
      warn_av: "Este arquivo é de um vendedor terceiro. Verifique-o com um antivírus antes de abri-lo.",
      err_malware: "Este arquivo foi marcado como malicioso por antivírus. O link não foi criado.",
      opt_full: "Somente áudio: permitir o áudio COMPLETO como prévia nos 60s (o comprador poderia gravá-lo ou copiá-lo). Desligado = trecho de 30s em baixa qualidade.",
      btn_gen: "Gerar Link Criptografado →",
      lbl_ready: "Link de Troca Pronto:",
      btn_copy: "Copiar",
      btn_prev_screen: "Pré-visualizar Tela da Contraparte →",
      how_title: "ARQUITETURA DO PROTOCOLO E GUIA OPERACIONAL",
      how_s1_t: "01. Um só passo para o vendedor: link do arquivo, preço, assinatura",
      how_s1_d: "Cole o link do Google Drive do arquivo, escolha o token (EURC ou USDC), o preço líquido que você quer receber e quanto tempo o link vale, marque as condições e toque em “Aceitar e assinar com a Phantom”. O dinheiro vai para a carteira com que você assina: nenhum endereço para copiar. A descrição e a pré-visualização pública são opcionais. O servidor criptografa o link do arquivo com AES-256-GCM. No celular, seus dados chegam criptografados ao app Phantom, onde basta aprovar (é grátis e não move fundos). Depois compartilhe o link, também pelo WhatsApp.",
      how_s2_t: "02. O comprador confere o link e bloqueia os fundos (escrow de 15 minutos)",
      how_s2_d: "O comprador abre o link: a verificação contra adulteração é automática e, se o vendedor a adicionou, pode ver a pré-visualização pública. O botão de pagamento bloqueia no Smart Contract, por 15 minutos, exatamente o token e o valor definidos pelo vendedor. No celular, um toque abre o app Phantom e o pagamento começa sozinho: basta confirmá-lo.",
      how_s3_t: "03. Inspeção em Streaming de 60 Segundos com Vidro Blindado",
      how_s3_d: "Quando o servidor verifica o bloqueio dos tokens na Solana, começa a janela de verificação de 60 segundos. O servidor mostra o arquivo sem nunca enviá-lo: os PDFs como imagens das páginas com marca d'água (apenas as primeiras), o áudio como um trecho de 30 segundos em baixa qualidade (ou completo, se o vendedor permitir), os ZIPs e mods como a lista dos arquivos contidos. Se o arquivo estiver incompleto ou não corresponder, o comprador pode cancelar e receber o valor de volta na hora (a taxa de 0,01 não é reembolsada).",
      how_s4_t: "04. Liquidação Final e Desbloqueio de Download",
      how_s4_d: "Quando o comprador clica em Confirmar, a transação de liberação é assinada na Solana, o reembolso é encerrado e o servidor só libera o download direto depois de verificar essa liberação on-chain. Os tokens bloqueados vão para a carteira do vendedor.",
      faq_title: "PERGUNTAS FREQUENTES (FAQ)",
      faq_q1: "Quais tokens o protocolo aceita?",
      faq_a1: "Exclusivamente EURC e USDC nativos na rede Solana. O vendedor escolhe o token de recebimento.",
      faq_q2: "Como o Vidro Blindado evita fraudes?",
      faq_a2: "A URL do arquivo original é criptografada no servidor com AES-256-GCM e só é liberada após a verificação on-chain. Durante os 60 segundos, o comprador inspeciona o arquivo na janela somente leitura, enquanto o download continua bloqueado até a confirmação.",
      faq_q3: "Como são gerenciados os pagamentos?",
      faq_a3: "Estritamente não-custodial via Smart Contract na Solana.",
      faq_q4: "Quais ativos digitais são permitidos?",
      faq_a4: "Exclusivamente arquivos digitais (e-books, mods, modelos 3D, áudio, software).",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "REFERÊNCIA:",
      b_lbl_seller: "DESTINATÁRIO:",
      b_lbl_token: "TOKEN EXIGIDO:",
      b_lbl_net: "VALOR LÍQUIDO:",
      b_lbl_fee: "TAXA TÉCNICA:",
      b_lbl_tot: "TOTAL:",
      b_prev_title: "PRÉ-VISUALIZAÇÃO PÚBLICA (Inspecione antes de bloquear):",
      b_btn_pay: "Conectar Carteira (Phantom) e Bloquear Tokens",
      b_armored_title: "STREAMING VIDRO BLINDADO (60s):",
      b_dl_locked: "DOWNLOAD BLOQUEADO",
      b_shield_tag: "SOMENTE LEITURA",
      b_armored_desc: "Role as páginas abaixo para verificar o PDF original (apenas as primeiras, com marca d'água). O download fica bloqueado até o pagamento ser liberado on-chain.",
      b_unlocked_title: "ARQUIVO ORIGINAL DESBLOQUEADO:",
      b_btn_dl_file: "Baixar Arquivo Original Completo →",
      b_viral_q: "Você vende arquivos digitais, mods ou e-books?",
      b_viral_cta: "Crie você também um link de troca →",
      btn_copy_long: "Copiar o link longo (reserva)",
      unavail_desc: "O serviço de links está temporariamente indisponível. Tente novamente em um minuto.",
      terms_title: "Antes de criar o link",
      terms_intro: "Leia e aceite. Depois a sua carteira pedirá uma assinatura: é grátis e não move fundos.",
      terms_p1: "A BEEXTREE é apenas um software que facilita a troca segura de arquivos digitais. Não é vendedora, intermediária nem garantidora e não é parte da troca.",
      terms_p2: "Você é o único responsável pelo arquivo, pela sua licitude, pela descrição, pelo preço e pelo que promete ao comprador.",
      terms_p3: "Os fundos passam por um contrato inteligente na Solana: a BEEXTREE não os custodia e não pode cancelar nem reembolsar um pagamento. Não há árbitro.",
      terms_p4: "A BEEXTREE não responde pelos bens trocados nem pelas disputas entre você e o comprador, e pode bloquear links proibidos.",
      terms_p5: "Registramos a sua carteira, a sua assinatura, a data e a versão destas condições, como prova da sua aceitação.",
      terms_read_full: "Ler as condições completas",
      terms_read_privacy: "Política de privacidade",
      terms_check: "Li e aceito as condições: a responsabilidade pelos bens trocados recai inteiramente sobre mim, que crio o link.",
      terms_sign: "Aceitar e assinar com a Phantom",
      terms_cancel: "Cancelar",
      terms_wait: "Confirme a assinatura na janela da Phantom…",
      terms_err_mismatch: "A carteira conectada não é a de recebimento informada no formulário. Conecte a mesma carteira ou corrija o endereço.",
      terms_err_rejected: "Assinatura cancelada: sem a assinatura o link não é criado.",
      terms_err_registry: "O registro de aceitações não responde, então o link não foi criado. Tente novamente em um minuto.",
      terms_err_generic: "Não foi possível concluir a assinatura ou o registro. Tente novamente.",
      terms_err_nophantom: "A Phantom não foi encontrada. Abra ou instale a Phantom e tente novamente.",
      b_rules: "Ao pagar, você bloqueia o valor em um contrato inteligente. Pode cancelar e recuperá-lo (menos a taxa de 0,01) somente nos primeiros 90 segundos. Depois, ele vai para o vendedor quando você confirmar ou, no máximo, após 15 minutos. Não há árbitro. A BEEXTREE é apenas um software e não responde pelos bens: responde quem criou o link.",
      b_rules_link: "Condições completas",
      footer_legal: "Condições e privacidade",
      b_status_locked: "TOKENS BLOQUEADOS NO SMART CONTRACT (15 MIN)",
      b_status_released: "TOKENS LIBERADOS AO DESTINATÁRIO",
      b_btn_release: "Confirmar Arquivo e Liberar Download",
      b_btn_completed: "TROCA CONCLUÍDA",
      b_verify_title: "JANELA DE VERIFICAÇÃO (60 SEG):",
      b_verify_desc: "Se o arquivo estiver incompleto, solicite reembolso imediato antes que os 60 segundos expirem.",
      b_btn_cancel: "Abortar Transação — Cancelar e Reembolsar",
      b_confirm_cancel_desc: "Confirma o cancelamento? Os tokens bloqueados serão reembolsados imediatamente.",
      b_btn_confirm_refund: "Confirmar Reembolso Imediato",
      b_btn_back: "Voltar",
      b_expired_msg: "Verificação de 60 segundos concluída. Reembolso desativado. Confirme abaixo para liberar o pagamento e desbloquear o download.",
      b_refund_alert: "Troca cancelada dentro da janela de 60 segundos. Os fundos foram reembolsados.",
      ph_wallet: "Ex. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Ex. Modelo 3D / E-book",
      ph_preview: "Ex. https://drive.google.com/... (Amostra / Demo)",
      ph_secret: "Ex. https://drive.google.com/file/d/.../view"
    },
    ru: {
      tamper_title: "ПОВРЕЖДЕННАЯ ИЛИ ИЗМЕНЕННАЯ ССЫЛКА",
      tamper_desc: "Один или несколько символов в этой зашифрованной ссылке B*3 были удалены или изменены. В целях безопасности протокол заблокировал транзакцию.",
      tamper_status: "ТРАНЗАКЦИЯ ЗАБЛОКИРОВАНА ПРОТОКОЛОМ",
      tamper_btn: "← Вернуться к генератору BEEXTREE",
      hero_title: "Децентрализованный P2P-протокол для цифровых файлов.",
      hero_motto: "Создавай, делись, получай.",
      hero_sub1: "Прямой P2P-эскроу для электронных книг, игровых модов, 3D-моделей, аудио и цифровых файлов.",
      hero_sub2: "Некастодиальная эскроу-инфраструктура на базе смарт-контрактов Solana с необязательным публичным предпросмотром и 60-секундной защитой «Бронированное стекло».",
      gen_header: "ГЕНЕРАТОР P2P-ССЫЛОК",
      lbl_wallet: "1. ПОЛУЧАТЕЛЬ (ВАШ КОШЕЛЕК SOLANA)",
      lbl_sel_token: "ВЫБЕРИТЕ ТОКЕН ПОЛУЧЕНИЯ (ФИКСИРУЕТСЯ ДЛЯ ПОКУПАТЕЛЯ)",
      lbl_amount: "2. СУММА (НЕТТО)",
      lbl_desc: "3. ОПИСАНИЕ ФАЙЛА",
      lbl_preview: "4. ПУБЛИЧНАЯ ССЫЛКА ПРЕДПРОСМОТРА (Видна до оплаты)",
      hint_preview: "Позволяет покупателю проверить образец перед блокировкой токенов.",
      lbl_secret: "5. ССЫЛКА НА ОРИГИНАЛЬНЫЙ ФАЙЛ (Поток 60с и скачивание после)",
      hint_secret: "Шифруется на сервере (AES-256-GCM). PDF: страницы-изображения с водяным знаком. Аудио: фрагмент 30с низкого качества. ZIP/моды: список файлов. Скачивание открывается только после выпуска платежа on-chain. Ссылка Drive 'Все, у кого есть ссылка', макс. 50 МБ.",
      err_server: "Ошибка сервера: не удалось создать ссылку. Повторите попытку.",
      err_price: "Пока максимальная цена за ссылку — {max}. Снизьте цену и повторите попытку.",
      warn_changed: "ВНИМАНИЕ: файл изменился после создания ссылки. Не платите: попросите у продавца новую ссылку.",
      err_file: "Не удалось прочитать файл. Откройте доступ в Google Drive 'Всем, у кого есть ссылка' (макс. 50 МБ) и повторите.",
      lbl_ttl: "СРОК ДЕЙСТВИЯ ССЫЛКИ (после этого оплатить нельзя)",
      ttl_never: "Без срока",
      lbl_valid: "Действует до",
      expired_desc: "Срок действия ссылки истёк. Попросите у продавца новую.",
      rec_hint: "Уже оплатили этот файл? Вы можете восстановить скачивание с тем же кошельком, даже после перезагрузки страницы или на другом устройстве.",
      rec_btn: "Уже оплатили? Восстановить скачивание",
      rec_none: "Для этого файла с этим кошельком платёж не найден. Если вы платили другим кошельком, подключите его.",
      rec_open: "Платёж найден и ещё открыт. Продолжаем...",
      rec_used: "У этого кошелька уже есть платёж за этот файл. Если вы уже оплатили, нажмите вместо этого «Восстановить скачивание». Чтобы заплатить снова, нажмите кнопку оплаты ещё раз.",
      rec_old: "Этой покупке больше 7 дней, поэтому скачивание здесь восстановить нельзя. Свяжитесь с продавцом.",
      rec_sent_err: "Платёж мог пройти, даже если страница его не зафиксировала. Прежде чем платить снова, нажмите «Восстановить скачивание» для проверки.",
      err_changed_pre: "ВНИМАНИЕ: продавец изменил файл после вашей оплаты. НЕ подтверждайте выплату. Если окно возврата ещё открыто, воспользуйтесь кнопкой возврата.",
      err_changed_post: "Продавец изменил этот файл после создания ссылки, поэтому скачивание заблокировано для вашей защиты. Свяжитесь с продавцом.",
      err_unlock: "Система не смогла подтвердить ваш ончейн-платёж за этот файл. Если окно возврата ещё открыто, вы можете отменить операцию и вернуть токены.",
      err_temp: "Временная проблема (сеть, Solana или Google Drive). Подождите минуту и повторите.",
      err_session: "Сессия истекла. Нажмите «Восстановить скачивание», чтобы продолжить.",
      err_notyet: "Сервер пока не видит выплату. Подождите несколько секунд и нажмите кнопку снова.",
      err_exec: "Исполняемые файлы (.exe, .bat, скрипты…) здесь продавать нельзя. Передавайте моды в ZIP-архиве.",
      blocked_desc: "Этот контент заблокирован протоколом после жалобы или проверки безопасности.",
      err_prev: "Ссылка на публичный предпросмотр должна вести на Google Drive, YouTube, SoundCloud, Vimeo, Dropbox или Imgur.",
      fl_exe: "⚠ Этот архив содержит исполняемые файлы (.exe, .dll, скрипты). Открывайте его, только если доверяете продавцу.",
      fl_enc: "⚠ Архив защищён паролем или его не удалось проверить, поэтому содержимое неизвестно.",
      fl_bomb: "⚠ После распаковки этот архив занимает очень много места.",
      fl_act: "⚠ Этот файл содержит активное содержимое (скрипты, макросы или вложенные файлы).",
      warn_av: "Этот файл предоставлен сторонним продавцом. Проверьте его антивирусом перед открытием.",
      err_malware: "Этот файл помечен антивирусами как вредоносный. Ссылка не создана.",
      opt_full: "Только аудио: разрешить ПОЛНОЕ аудио в предпросмотре в течение 60с (покупатель может записать или скопировать). Выкл. = фрагмент 30с низкого качества.",
      btn_gen: "Создать зашифрованную ссылку →",
      lbl_ready: "Ссылка обмена готова:",
      btn_copy: "Копировать",
      btn_prev_screen: "Предпросмотр экрана покупателя →",
      how_title: "АРХИТЕКТУРА ПРОТОКОЛА И РУКОВОДСТВО ПО ИСПОЛЬЗОВАНИЮ",
      how_s1_t: "01. Один шаг для продавца: ссылка на файл, цена, подпись",
      how_s1_d: "Вставьте ссылку Google Drive на файл, выберите токен (EURC или USDC), чистую сумму, которую хотите получить, и срок действия ссылки, отметьте согласие с условиями и нажмите «Принять и подписать в Phantom». Деньги поступают на кошелёк, которым вы подписываете: копировать адрес не нужно. Описание и публичный предпросмотр — по желанию. Сервер шифрует ссылку на файл алгоритмом AES-256-GCM. С телефона данные приходят в приложение Phantom в зашифрованном виде, и там остаётся только подтвердить (бесплатно, средства не перемещаются). Затем поделитесь ссылкой, в том числе в WhatsApp.",
      how_s2_t: "02. Покупатель проверяет ссылку и блокирует средства (эскроу на 15 минут)",
      how_s2_d: "Покупатель открывает ссылку: проверка на подделку проходит автоматически, а если продавец добавил публичный предпросмотр, его можно посмотреть. Кнопка оплаты блокирует в смарт-контракте на 15 минут ровно тот токен и ту сумму, которые указал продавец. На телефоне одно касание открывает Phantom, и оплата запускается сама: остаётся только подтвердить её.",
      how_s3_t: "03. 60-секундный потоковый просмотр «Бронированное стекло»",
      how_s3_d: "Когда сервер проверит блокировку токенов в Solana, начинается 60-секундное окно проверки. Сервер показывает файл, никогда не передавая его: PDF — как изображения страниц с водяным знаком (только первые страницы), аудио — как 30-секундный фрагмент низкого качества (или целиком, если продавец это разрешил), ZIP и моды — как список содержащихся файлов. Если файл неполный или не соответствует описанию, покупатель может отменить сделку и сразу получить сумму обратно (комиссия 0,01 не возвращается).",
      how_s4_t: "04. Финальный расчет и разблокировка скачивания",
      how_s4_d: "Когда покупатель нажимает «Подтвердить», транзакция выпуска подписывается в Solana, возврат закрывается, а сервер открывает прямое скачивание только после проверки этого выпуска on-chain. Заблокированные токены уходят на кошелек продавца.",
      faq_title: "ЧАСТО ЗАДАВАЕМЫЕ ВОПРОСЫ (FAQ)",
      faq_q1: "Какие токены поддерживает протокол?",
      faq_a1: "Нативные стейблкоины EURC и USDC в сети Solana. Валюту жестко задает продавец.",
      faq_q2: "Как «Бронированное стекло» защищает обе стороны?",
      faq_a2: "Ссылка на оригинальный файл шифруется на сервере алгоритмом AES-256-GCM и открывается только после проверки on-chain. В течение 60 секунд покупатель проверяет файл в окне только для чтения, а скачивание остаётся заблокированным до подтверждения.",
      faq_q3: "Как осуществляются выплаты?",
      faq_a3: "Полностью некастодиально через смарт-контракт Solana.",
      faq_q4: "Какие цифровые товары разрешены?",
      faq_a4: "Исключительно цифровые файлы (книги, моды, 3D-модели, аудио, ПО).",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "ОПИСАНИЕ:",
      b_lbl_seller: "ПОЛУЧАТЕЛЬ:",
      b_lbl_token: "ТОКЕН ОПЛАТЫ:",
      b_lbl_net: "ЧИСТАЯ СУММА:",
      b_lbl_fee: "ТЕХ. СБОР:",
      b_lbl_tot: "ИТОГО:",
      b_prev_title: "ПУБЛИЧНЫЙ ПРЕДПРОСМОТР (Проверьте перед блокировкой):",
      b_btn_pay: "Подключить кошелек (Phantom) и заблокировать токены",
      b_armored_title: "ПОТОКОВЫЙ ПРОСМОТР (60с):",
      b_dl_locked: "СКАЧИВАНИЕ ЗАБЛОКИРОВАНО",
      b_shield_tag: "ТОЛЬКО ЧТЕНИЕ",
      b_armored_desc: "Листайте страницы ниже, чтобы проверить оригинальный PDF (только первые страницы, с водяным знаком). Скачивание заблокировано, пока платеж не будет выпущен on-chain.",
      b_unlocked_title: "ОРИГИНАЛЬНЫЙ ФАЙЛ РАЗБЛОКИРОВАН:",
      b_btn_dl_file: "Скачать Полный Оригинальный Файл →",
      b_viral_q: "Продаете цифровые файлы, моды или книги?",
      b_viral_cta: "Создайте и вы ссылку для обмена →",
      btn_copy_long: "Скопировать длинную ссылку (запасная)",
      unavail_desc: "Сервис ссылок временно недоступен. Попробуйте снова через минуту.",
      terms_title: "Перед созданием ссылки",
      terms_intro: "Прочитайте и примите условия. Затем кошелёк попросит подписать сообщение: это бесплатно и не переводит средства.",
      terms_p1: "BEEXTREE — это лишь программа, облегчающая безопасный обмен цифровыми файлами. Она не является продавцом, посредником или гарантом и не является стороной обмена.",
      terms_p2: "Только вы отвечаете за файл, его законность, описание, цену и всё, что обещаете покупателю.",
      terms_p3: "Средства проходят через смарт-контракт в Solana: BEEXTREE их не хранит и не может отменить или вернуть платёж. Арбитра нет.",
      terms_p4: "BEEXTREE не отвечает за обмениваемые товары и за споры между вами и покупателем и может блокировать запрещённые ссылки.",
      terms_p5: "Мы записываем ваш кошелёк, вашу подпись, дату и версию этих условий как доказательство вашего согласия.",
      terms_read_full: "Читать полные условия",
      terms_read_privacy: "Политика конфиденциальности",
      terms_check: "Я прочитал(а) и принимаю условия: ответственность за обмениваемые товары полностью лежит на мне, создающем ссылку.",
      terms_sign: "Принять и подписать в Phantom",
      terms_cancel: "Отмена",
      terms_wait: "Подтвердите подпись в окне Phantom…",
      terms_err_mismatch: "Подключённый кошелёк не совпадает с кошельком получения, указанным в форме. Подключите тот же кошелёк или исправьте адрес.",
      terms_err_rejected: "Подпись отменена: без неё ссылка не создаётся.",
      terms_err_registry: "Реестр согласий не отвечает, поэтому ссылка не создана. Повторите через минуту.",
      terms_err_generic: "Не удалось завершить подпись или регистрацию. Повторите попытку.",
      terms_err_nophantom: "Phantom не найден. Откройте или установите Phantom и повторите.",
      b_rules: "Оплачивая, вы блокируете сумму в смарт-контракте. Отменить и вернуть её (за вычетом комиссии 0,01) можно только в первые 90 секунд. Затем она уходит продавцу, когда вы подтвердите, или не позднее чем через 15 минут. Арбитра нет. BEEXTREE — лишь программа и не отвечает за товар: отвечает создатель ссылки.",
      b_rules_link: "Полные условия",
      footer_legal: "Условия и конфиденциальность",
      b_status_locked: "ТОКЕНЫ ЗАБЛОКИРОВАНЫ В СМАРТ-КОНТРАКТЕ (15 МИН)",
      b_status_released: "ТОКЕНЫ ПЕРЕВЕДЕНЫ ПОЛУЧАТЕЛЮ",
      b_btn_release: "Подтвердить файл и разблокировать скачивание",
      b_btn_completed: "ОБМЕН ЗАВЕРШЕН",
      b_verify_title: "ОКНО ПРОВЕРКИ (60 СЕК):",
      b_verify_desc: "Если файл неполный, запросите мгновенный возврат до истечения 60 секунд.",
      b_btn_cancel: "Прервать транзакцию — Отменить и вернуть средства",
      b_confirm_cancel_desc: "Подтверждаете отмену? Заблокированные токены будут мгновенно возвращены.",
      b_btn_confirm_refund: "Подтвердить мгновенный возврат",
      b_btn_back: "Назад",
      b_expired_msg: "60-секундная проверка завершена. Возврат отключен. Подтвердите ниже, чтобы выплатить средства и разблокировать скачивание.",
      b_refund_alert: "Обмен отменен в течение 60-секундного окна. Средства возвращены покупателю.",
      ph_wallet: "Напр. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "Напр. 3D-модель / Книга",
      ph_preview: "Напр. https://drive.google.com/... (Образец / Демо)",
      ph_secret: "Напр. https://drive.google.com/file/d/.../view"
    },
    zh: {
      tamper_title: "托管链接已损坏或被篡改",
      tamper_desc: "此加密 B*3 链接中的一个或多个字符已被删除或修改。为了您的安全，由于加密完整性封条不匹配，协议已拦截此交易。",
      tamper_status: "交易已被协议拦截",
      tamper_btn: "← 返回 BEEXTREE 生成器",
      hero_title: "去中心化数字文件 P2P 托管协议。",
      hero_motto: "生成，分享，收款。",
      hero_sub1: "专为电子书、游戏模组、3D 资产、音频和数字文件打造的直接 P2P 托管协议。",
      hero_sub2: "基于 Solana 智能合约的非托管基础设施，支持可选的公开预览与 60 秒防弹玻璃验证机制。",
      gen_header: "P2P 交易链接生成器",
      lbl_wallet: "1. 收款方 (您的 SOLANA 钱包地址)",
      lbl_sel_token: "选择收款代币 (买家端已锁定)",
      lbl_amount: "2. 请求净额",
      lbl_desc: "3. 文件参考名称",
      lbl_preview: "4. 公开预览链接 (付款前可见)",
      hint_preview: "允许买家在锁定代币前验证样本。",
      lbl_secret: "5. 原始文件链接 (60秒内只读流式预览，确认后解锁下载)",
      hint_secret: "服务端加密（AES-256-GCM）。PDF：带水印的页面图片；音频：30 秒低音质片段；ZIP/模组：文件列表。链上释放付款后才解锁下载。Drive 链接需为“知道链接的任何人”，最大 50 MB。",
      err_server: "服务器错误：无法生成链接，请重试。",
      err_price: "目前每个链接的最高价格为 {max}。请降低价格后重试。",
      warn_changed: "警告：该文件在链接创建后已被更改。请勿付款，请向卖家索取新链接。",
      err_file: "无法读取文件。请在 Google Drive 中设为“知道链接的任何人”（最大 50 MB）后重试。",
      lbl_ttl: "链接有效期（过期后无法再付款）",
      ttl_never: "永不过期",
      lbl_valid: "有效期至",
      expired_desc: "此链接已过期。请向卖家索取新链接。",
      rec_hint: "已经为此文件付款？使用同一个钱包即可找回下载，即使刷新了页面或换了设备。",
      rec_btn: "已付款？找回下载",
      rec_none: "未找到此钱包为该文件的付款记录。如果您用的是其他钱包，请连接那个钱包。",
      rec_open: "已找到付款，且仍未结算。正在继续...",
      rec_used: "此钱包已有该文件的付款记录。如果您已付款，请改点「找回下载」。如需再次付款，请再点一次付款按钮。",
      rec_old: "此次购买已超过 7 天，无法在此找回下载。请联系卖家。",
      rec_sent_err: "即使页面没有记录，付款也可能已经成功。再次付款前，请先点「找回下载」确认。",
      err_changed_pre: "警告：卖家在您付款后更改了文件。请勿释放付款。如果退款窗口仍然开放，请使用退款按钮。",
      err_changed_post: "卖家在链接创建后更改了此文件，为保护您，下载已被阻止。请联系卖家。",
      err_unlock: "系统无法确认您为该文件完成的链上付款。如果退款窗口仍然开放，您可以取消并取回代币。",
      err_temp: "暂时性问题（网络、Solana 或 Google Drive）。请稍等一分钟再试。",
      err_session: "会话已过期。请点「找回下载」继续。",
      err_notyet: "服务器暂时还看不到释放交易。请等待几秒后再点按钮。",
      err_exec: "此处不能直接出售可执行文件（.exe、.bat、脚本等）。请将模组打包为 ZIP 压缩包。",
      blocked_desc: "该内容在举报或安全检查后已被协议屏蔽。",
      err_prev: "公开预览链接必须来自 Google Drive、YouTube、SoundCloud、Vimeo、Dropbox 或 Imgur。",
      fl_exe: "⚠ 此压缩包包含可执行文件（.exe、.dll、脚本）。仅在信任卖家时打开。",
      fl_enc: "⚠ 此压缩包有密码保护或无法检查，内容未知。",
      fl_bomb: "⚠ 此压缩包解压后体积非常大。",
      fl_act: "⚠ 此文件包含活动内容（脚本、宏或嵌入文件）。",
      warn_av: "此文件来自第三方卖家。打开前请先用杀毒软件扫描。",
      err_malware: "此文件被杀毒引擎标记为恶意文件，未创建链接。",
      opt_full: "仅音频：允许在 60 秒验证期内试听完整音频（买家可能录音或复制）。关闭 = 30 秒低音质片段。",
      btn_gen: "生成加密交易链接 →",
      lbl_ready: "加密交易链接已就绪：",
      btn_copy: "复制",
      btn_prev_screen: "预览买家端界面 →",
      how_title: "协议架构与操作指南",
      how_s1_t: "01. 卖家一步完成：文件链接、价格、签名",
      how_s1_d: "粘贴文件的 Google Drive 链接，选择代币（EURC 或 USDC）、希望收到的净价和链接有效期，勾选条款，然后点击“接受并用 Phantom 签名”。收款钱包就是你签名所用的钱包，无需复制任何地址。描述和公开预览均为可选。服务器使用 AES-256-GCM 加密文件链接。在手机上，你的数据会加密传到 Phantom 应用，你只需在其中确认（免费，不会转移任何资金）。之后即可分享链接，也可以通过 WhatsApp 发送。",
      how_s2_t: "02. 买家检查链接并锁定资金（15 分钟托管）",
      how_s2_d: "买家打开链接后，防篡改检查会自动完成；如果卖家添加了公开预览，也可以查看。付款按钮会将卖家指定的代币和金额原样锁定在智能合约中 15 分钟。在手机上，轻点一下即可打开 Phantom，付款会自动发起，买家只需确认。",
      how_s3_t: "03. 60 秒防弹玻璃只读流式验证",
      how_s3_d: "服务器在 Solana 上确认代币已锁定后，60 秒验证窗口随即开始。服务器展示文件但从不发送文件本身：PDF 显示为带水印的页面图片（仅前几页），音频为 30 秒低音质片段（若卖家允许则为完整音频），ZIP 和模组显示其中的文件列表。如果文件不完整或与描述不符，买家可以取消并立即退回款项（0.01 手续费不退）。",
      how_s4_t: "04. 最终结算与解锁下载",
      how_s4_d: "买家点击确认后，释放交易将在 Solana 上签名，退款通道关闭，服务器在链上验证该释放交易后才解锁直接下载。锁定的代币将转入卖家钱包。",
      faq_title: "常见问题解答 (FAQ)",
      faq_q1: "协议支持哪些代币？",
      faq_a1: "仅接受 Solana 网络上的原生 EURC 和 USDC，结算币种由卖家锁定。",
      faq_q2: "防弹玻璃机制如何防止欺诈？",
      faq_a2: "原始文件链接在服务端使用 AES-256-GCM 加密，只有在链上验证后才会解锁。在 60 秒内，买家在只读窗口中检查文件，而下载在确认前始终处于锁定状态。",
      faq_q3: "资金托管如何管理？",
      faq_a3: "纯非托管模式，由 Solana 智能合约自动执行。",
      faq_q4: "允许交易哪些数字资产？",
      faq_a4: "专用于数字文件（电子书、游戏模组、3D 模型、音频、软件）。",
      b_header: "P2P 智能合约托管",
      b_lbl_ref: "参考名称：",
      b_lbl_seller: "收款方：",
      b_lbl_token: "指定代币：",
      b_lbl_net: "净额：",
      b_lbl_fee: "技术费：",
      b_lbl_tot: "总计：",
      b_prev_title: "公开预览 (锁定资金前请先检查)：",
      b_btn_pay: "连接钱包 (Phantom) 并锁定代币",
      b_armored_title: "防弹玻璃流式预览 (60秒)：",
      b_dl_locked: "下载已锁定",
      b_shield_tag: "只读模式",
      b_armored_desc: "请在下方翻页核对原始 PDF（仅前几页，带水印）。在链上释放付款之前，下载保持锁定。",
      b_unlocked_title: "已解锁的原始文件：",
      b_btn_dl_file: "下载完整原始文件 →",
      b_viral_q: "您也出售数字文件、游戏模组或电子书吗？",
      b_viral_cta: "您也来创建一个交换链接 →",
      btn_copy_long: "复制长链接（备用）",
      unavail_desc: "链接服务暂时不可用，请一分钟后重试。",
      terms_title: "创建链接之前",
      terms_intro: "请阅读并接受。随后钱包会请你签名：免费，不会转移任何资金。",
      terms_p1: "BEEXTREE 只是便利数字文件安全交换的软件。它不是卖方、中介或担保人，也不是交换的一方。",
      terms_p2: "文件、其合法性、描述、价格以及你向买方作出的承诺，均由你本人全权负责。",
      terms_p3: "资金通过 Solana 上的智能合约流转：BEEXTREE 不托管资金，也无法取消或退还付款。没有仲裁人。",
      terms_p4: "BEEXTREE 不对所交换的商品负责，也不对你与买方之间的纠纷负责，并可封禁违规链接。",
      terms_p5: "我们会记录你的钱包、签名、日期和本条款的版本，作为你已接受的证明。",
      terms_read_full: "阅读完整条款",
      terms_read_privacy: "隐私声明",
      terms_check: "我已阅读并接受条款：所交换商品的责任完全由创建链接的我承担。",
      terms_sign: "接受并用 Phantom 签名",
      terms_cancel: "取消",
      terms_wait: "请在 Phantom 窗口中确认签名…",
      terms_err_mismatch: "已连接的钱包不是表单中填写的收款钱包。请连接同一个钱包或更正地址。",
      terms_err_rejected: "签名已取消：没有签名就不会创建链接。",
      terms_err_registry: "接受记录库没有响应，因此链接未创建。请一分钟后重试。",
      terms_err_generic: "无法完成签名或登记。请重试。",
      terms_err_nophantom: "未找到 Phantom。请打开或安装 Phantom 后重试。",
      b_rules: "付款时，金额会被锁定在智能合约中。只有在最初 90 秒内才能取消并取回（扣除 0.01 手续费）。之后，在你确认时或最迟 15 分钟后，款项将转给卖方。没有仲裁人。BEEXTREE 只是软件，不对商品负责：由链接创建者负责。",
      b_rules_link: "完整条款",
      footer_legal: "条款与隐私",
      b_status_locked: "代币已锁定于智能合约中 (15 分钟)",
      b_status_released: "代币已释放给收款方",
      b_btn_release: "确认文件并立即解锁下载",
      b_btn_completed: "交易已完成",
      b_verify_title: "验证窗口 (60 秒)：",
      b_verify_desc: "如果流式预览中的文件不完整，请在 60 秒倒计时结束前申请即时退款。",
      b_btn_cancel: "中止交易 — 取消并退款",
      b_confirm_cancel_desc: "确认取消交易？锁定的代币将立即退回至您的钱包。",
      b_btn_confirm_refund: "确认立即退款",
      b_btn_back: "返回",
      b_expired_msg: "60 秒验证已完成，退款已禁用。请在下方确认以释放付款并解锁下载。",
      b_refund_alert: "交易已在 60 秒验证窗口内取消，资金已退回买家钱包。",
      ph_wallet: "例如 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "例如 3D 模型 / 电子书",
      ph_preview: "例如 https://drive.google.com/... (样本 / 演示)",
      ph_secret: "例如 https://drive.google.com/file/d/.../view"
    },
    ja: {
      tamper_title: "破損または改ざんされたエスクローリンク",
      tamper_desc: "この暗号化された B*3 リンクの1文字以上が削除または変更されました。セキュリティ保護のため、暗号シールが一致しないこの取引はブロックされました。",
      tamper_status: "プロトコルにより取引ブロック済み",
      tamper_btn: "← BEEXTREE ジェネレーターに戻る",
      hero_title: "デジタルファイル専用 分散型P2Pプロトコル。",
      hero_motto: "生成、共有、回収。",
      hero_sub1: "電子書籍、ゲームMOD、3Dアセット、音声、デジタルファイルのための直接P2Pエスクロー。",
      hero_sub2: "Solanaスマートコントラクトによるノンカストディアル基盤。任意の公開プレビューと60秒間の防弾ガラス検証機能を搭載。",
      gen_header: "P2P交換リンクジェネレーター",
      lbl_wallet: "1. 受取人 (あなたのSOLANAウォレット)",
      lbl_sel_token: "受取トークンを選択 (購入者側は変更不可)",
      lbl_amount: "2. 請求金額 (純額)",
      lbl_desc: "3. ファイル参照名",
      lbl_preview: "4. 公開プレビューリンク (支払い前に表示)",
      hint_preview: "購入者がトークンをロックする前にサンプルを確認できるようにします。",
      lbl_secret: "5. オリジナルファイルリンク (60秒間ストリーミング・確認後に解除)",
      hint_secret: "サーバー側で暗号化（AES-256-GCM）。PDF：透かし入りのページ画像、音声：30秒の低音質抜粋、ZIP/MOD：ファイル一覧。オンチェーンで支払いが解放された後にダウンロードが解除されます。ドライブのリンクは「リンクを知っている全員」、最大50MB。",
      err_server: "サーバーエラー：リンクを作成できませんでした。もう一度お試しください。",
      err_price: "現在、1リンクあたりの上限価格は {max} です。価格を下げてもう一度お試しください。",
      warn_changed: "警告：このファイルはリンク作成後に変更されました。支払わず、販売者に新しいリンクを依頼してください。",
      err_file: "ファイルを読み取れません。Googleドライブで「リンクを知っている全員」に共有し（最大50MB）、もう一度お試しください。",
      lbl_ttl: "リンクの有効期限（期限後は支払い不可）",
      ttl_never: "無期限",
      lbl_valid: "有効期限",
      expired_desc: "このリンクは有効期限が切れています。販売者に新しいリンクを依頼してください。",
      rec_hint: "このファイルをすでに支払い済みですか？同じウォレットで、ページを再読み込みした後や別の端末からでもダウンロードを復元できます。",
      rec_btn: "支払い済み？ダウンロードを復元",
      rec_none: "このウォレットでこのファイルの支払いは見つかりませんでした。別のウォレットで支払った場合は、そちらを接続してください。",
      rec_open: "支払いが見つかり、まだ有効です。再開します...",
      rec_used: "このウォレットにはこのファイルの支払い記録がすでにあります。支払い済みの場合は、代わりに「ダウンロードを復元」を押してください。もう一度支払う場合は、支払いボタンをもう一度押してください。",
      rec_old: "この購入は7日以上前のため、ここではダウンロードを復元できません。販売者に連絡してください。",
      rec_sent_err: "ページに記録されなくても、支払いは完了している可能性があります。再度支払う前に「ダウンロードを復元」を押して確認してください。",
      err_changed_pre: "警告：支払い後に販売者がファイルを変更しました。支払いを確定しないでください。返金期間がまだ有効なら、返金ボタンを使ってください。",
      err_changed_post: "リンク作成後に販売者がこのファイルを変更したため、保護のためダウンロードをブロックしました。販売者に連絡してください。",
      err_unlock: "システムはこのファイルのオンチェーン支払いを確認できませんでした。返金期間がまだ有効なら、キャンセルしてトークンを取り戻せます。",
      err_temp: "一時的な問題（ネットワーク、Solana、Google Drive）。1分ほど待ってからやり直してください。",
      err_session: "セッションの有効期限が切れました。「ダウンロードを復元」を押して続けてください。",
      err_notyet: "サーバーにはまだ解除が見えていません。数秒待ってからもう一度ボタンを押してください。",
      err_exec: "実行ファイル（.exe、.bat、スクリプトなど）は直接販売できません。MODはZIPアーカイブで共有してください。",
      blocked_desc: "このコンテンツは、報告またはセキュリティチェックの後にプロトコルによってブロックされました。",
      err_prev: "公開プレビューのリンクは、Google ドライブ、YouTube、SoundCloud、Vimeo、Dropbox、Imgur のいずれかである必要があります。",
      fl_exe: "⚠ このアーカイブには実行ファイル（.exe、.dll、スクリプト）が含まれています。販売者を信頼できる場合のみ開いてください。",
      fl_enc: "⚠ このアーカイブはパスワード保護されているか検査できなかったため、内容は不明です。",
      fl_bomb: "⚠ このアーカイブは展開すると非常に大きなサイズになります。",
      fl_act: "⚠ このファイルにはアクティブコンテンツ（スクリプト、マクロ、埋め込みファイル）が含まれています。",
      warn_av: "このファイルは第三者の販売者によるものです。開く前にウイルス対策ソフトでスキャンしてください。",
      err_malware: "このファイルはウイルス対策エンジンにより悪意あるものと判定されました。リンクは作成されませんでした。",
      opt_full: "音声のみ：60秒の検証中に音声の全体をプレビューとして許可します（購入者が録音・コピーする可能性があります）。オフ＝30秒の低音質抜粋。",
      btn_gen: "暗号化交換リンクを生成 →",
      lbl_ready: "暗号化交換リンク準備完了:",
      btn_copy: "コピー",
      btn_prev_screen: "購入者画面をプレビュー →",
      how_title: "プロトコル構造と操作ガイド",
      how_s1_t: "01. 販売者は1ステップ：ファイルのリンク、価格、署名",
      how_s1_d: "ファイルの Google ドライブのリンクを貼り付け、トークン（EURC または USDC）、受け取りたい正味の価格、リンクの有効期限を選び、利用条件にチェックを入れて「同意して Phantom で署名」を押します。代金は署名に使ったウォレットに届くので、アドレスをコピーする必要はありません。説明と公開プレビューは任意です。サーバーはファイルのリンクを AES-256-GCM で暗号化します。スマホからはデータが暗号化されたまま Phantom アプリに届き、そこで承認するだけです（無料で、資金は動きません）。その後、WhatsApp などでリンクを共有できます。",
      how_s2_t: "02. 購入者はリンクを確認して資金をロック（15分間のエスクロー）",
      how_s2_d: "購入者がリンクを開くと改ざんチェックが自動で行われ、販売者が追加していれば公開プレビューも見られます。支払いボタンを押すと、販売者が指定したトークンと金額がそのままスマートコントラクトに15分間ロックされます。スマホでは1回のタップで Phantom が開き、支払いが自動で始まるので、確認するだけです。",
      how_s3_t: "03. 60秒間の防弾ガラス・ストリーミング検証",
      how_s3_d: "サーバーが Solana 上でトークンのロックを確認すると、60秒間の検証ウィンドウが始まります。サーバーはファイルそのものを送らずに中身を見せます。PDF は透かし入りのページ画像（最初の数ページのみ）、音声は30秒の低音質の抜粋（販売者が許可した場合は全編）、ZIP や MOD は中のファイル一覧です。ファイルが不完全だったり内容が違ったりした場合、購入者は取り消して代金をすぐに返金してもらえます（手数料0.01は返金されません）。",
      how_s4_t: "04. 最終決済とダウンロード解除",
      how_s4_d: "購入者が確認をクリックすると、Solana上で解放トランザクションが署名され、返金は締め切られ、サーバーがそのオンチェーン解放を検証した後にのみ直接ダウンロードが解除されます。ロックされたトークンは販売者のウォレットに送られます。",
      faq_title: "よくある質問 (FAQ)",
      faq_q1: "どのトークンに対応していますか？",
      faq_a1: "Solana上のネイティブEURCおよびUSDCのみを受け付けます。トークンは販売者が指定します。",
      faq_q2: "防弾ガラス機能はどのように詐欺を防ぎますか？",
      faq_a2: "元ファイルのURLはサーバー側で AES-256-GCM により暗号化され、オンチェーンでの確認後にのみ解除されます。60秒の間、購入者は読み取り専用の画面でファイルを確認し、ダウンロードは確定するまでロックされたままです。",
      faq_q3: "資金の管理はどのように行われますか？",
      faq_a3: "完全なノンカストディアル方式です。",
      faq_q4: "どのようなデジタル資産が許可されていますか？",
      faq_a4: "デジタルファイル（電子書籍、MOD、3Dモデル、音声、ソフトウェア）専用です。",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "参照名:",
      b_lbl_seller: "受取人:",
      b_lbl_token: "指定トークン:",
      b_lbl_net: "純額:",
      b_lbl_fee: "技術手数料:",
      b_lbl_tot: "合計:",
      b_prev_title: "公開プレビュー (ロック前に確認してください):",
      b_btn_pay: "ウォレット接続 (Phantom) & トークンをロック",
      b_armored_title: "防弾ガラス・ストリーミング (60秒):",
      b_dl_locked: "ダウンロードロック中",
      b_shield_tag: "読み取り専用",
      b_armored_desc: "下のページをめくって元のPDFを確認してください（最初の数ページのみ、透かし入り）。オンチェーンで支払いが解放されるまでダウンロードはロックされます。",
      b_unlocked_title: "ロック解除されたオリジナルファイル:",
      b_btn_dl_file: "完全なオリジナルファイルをダウンロード →",
      b_viral_q: "デジタルファイル、MOD、電子書籍を販売していますか？",
      b_viral_cta: "あなたも交換リンクを作成 →",
      btn_copy_long: "長いリンクをコピー（予備）",
      unavail_desc: "リンクサービスは一時的にご利用いただけません。1分後にもう一度お試しください。",
      terms_title: "リンクを作成する前に",
      terms_intro: "内容を読んで同意してください。次にウォレットが署名を求めます。無料で、資金は動きません。",
      terms_p1: "BEEXTREE はデジタルファイルの安全な取引を容易にするソフトウェアにすぎません。販売者・仲介者・保証人ではなく、取引の当事者でもありません。",
      terms_p2: "ファイル、その適法性、説明、価格、そして購入者への約束については、すべてあなたのみが責任を負います。",
      terms_p3: "資金は Solana のスマートコントラクトを通ります。BEEXTREE は資金を保管せず、支払いの取消しや返金もできません。仲裁人はいません。",
      terms_p4: "BEEXTREE は取引される商品やあなたと購入者との紛争について責任を負わず、禁止されたリンクをブロックすることがあります。",
      terms_p5: "同意の証拠として、あなたのウォレット、署名、日付、この規約のバージョンを記録します。",
      terms_read_full: "規約全文を読む",
      terms_read_privacy: "プライバシー通知",
      terms_check: "規約を読み、同意します。取引される商品の責任は、リンクを作成する私がすべて負います。",
      terms_sign: "同意して Phantom で署名",
      terms_cancel: "キャンセル",
      terms_wait: "Phantom のウィンドウで署名を承認してください…",
      terms_err_mismatch: "接続されたウォレットは、フォームに入力した受取ウォレットと一致しません。同じウォレットを接続するか、アドレスを修正してください。",
      terms_err_rejected: "署名がキャンセルされました。署名がないとリンクは作成されません。",
      terms_err_registry: "同意の記録先が応答しないため、リンクは作成されませんでした。1分後にもう一度お試しください。",
      terms_err_generic: "署名または記録を完了できませんでした。もう一度お試しください。",
      terms_err_nophantom: "Phantom が見つかりません。Phantom を開くかインストールして、もう一度お試しください。",
      b_rules: "支払うと、金額はスマートコントラクトにロックされます。最初の90秒以内に限り、キャンセルして返金を受けられます（手数料0.01を除く）。その後は、あなたが承認したとき、遅くとも15分後に販売者へ渡ります。仲裁人はいません。BEEXTREE はソフトウェアにすぎず、商品について責任を負いません。責任を負うのはリンクの作成者です。",
      b_rules_link: "規約全文",
      footer_legal: "規約とプライバシー",
      b_status_locked: "スマートコントラクトにロック中 (15分)",
      b_status_released: "受取人へトークン解放済み",
      b_btn_release: "ファイルを確認してダウンロードを即時解除",
      b_btn_completed: "交換完了",
      b_verify_title: "検証ウィンドウ (60秒):",
      b_verify_desc: "ファイルが不完全な場合は、60秒が経過する前に即時返金を申請してください。",
      b_btn_cancel: "取引中止 — キャンセルして返金",
      b_confirm_cancel_desc: "キャンセルを確定しますか？ロックされたトークンは即座に返金されます。",
      b_btn_confirm_refund: "即時返金を確定",
      b_btn_back: "戻る",
      b_expired_msg: "60秒の検証が完了しました。返金は無効です。下の確認ボタンで支払いを確定し、ダウンロードを解除してください。",
      b_refund_alert: "60秒の検証ウィンドウ内に取引がキャンセルされました。資金は返金されました。",
      ph_wallet: "例: 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "例: 3Dモデル / 電子書籍",
      ph_preview: "例: https://drive.google.com/... (サンプル / デモ)",
      ph_secret: "例: https://drive.google.com/file/d/.../view"
    },
    ar: {
      tamper_title: "رابط ضمان تالف أو تم التلاعب به",
      tamper_desc: "تم حذف أو تعديل حرف واحد أو أكثر في رابط B*3 المشفر هذا. لأمانك، قام البروتوكول بحظر هذه المعاملة لأن ختم النزاهة التشفيري غير متطابق.",
      tamper_status: "تم حظر المعاملة بواسطة البروتوكول",
      tamper_btn: "→ العودة إلى منشئ BEEXTREE",
      hero_title: "بروتوكول P2P لامركزي للملفات الرقمية.",
      hero_motto: "أنشئ، شارك، حصّل.",
      hero_sub1: "ضمان P2P مباشر للكتب الإلكترونية، تعديلات الألعاب، النماذج ثلاثية الأبعاد، الصوتيات والملفات الرقمية.",
      hero_sub2: "بنية ضمان غير وصائية مدعومة بعقود سولانا الذكية مع معاينة عامة اختيارية وتحقق بالزجاج المدرع لمدة 60 ثانية.",
      gen_header: "منشئ روابط التبادل P2P",
      lbl_wallet: "1. المستلم (محفظة سولانا الخاصة بك)",
      lbl_sel_token: "اختر عملة الاستلام (مقفلة للمشتري)",
      lbl_amount: "2. القيمة الصافية",
      lbl_desc: "3. مرجع الملف",
      lbl_preview: "4. رابط المعاينة العامة (مرئي قبل الدفع)",
      hint_preview: "يتيح للمشتري فحص عينة قبل قفل الرموز.",
      lbl_secret: "5. رابط الملف الأصلي (معاينة بث خلال 60 ثانية وتحميل بعدها)",
      hint_secret: "مشفّر على الخادم (AES-256-GCM). PDF: صور صفحات بعلامة مائية. الصوت: مقتطف 30 ثانية بجودة منخفضة. ZIP/مودات: قائمة الملفات. لا يُفتح التحميل إلا بعد التحرير على السلسلة. رابط Drive 'أي شخص لديه الرابط'، الحد الأقصى 50 ميغابايت.",
      err_server: "خطأ في الخادم: تعذر إنشاء الرابط. حاول مرة أخرى.",
      err_price: "الحد الأقصى للسعر لكل رابط حاليًا هو {max}. خفّض السعر وحاول مرة أخرى.",
      warn_changed: "تحذير: تغيّر هذا الملف بعد إنشاء الرابط. لا تدفع واطلب من البائع رابطاً جديداً.",
      err_file: "تعذر قراءة الملف. شاركه على Google Drive لـ 'أي شخص لديه الرابط' (الحد الأقصى 50 ميغابايت) وحاول مرة أخرى.",
      lbl_ttl: "مدة صلاحية الرابط (بعدها لا يمكن الدفع)",
      ttl_never: "بدون انتهاء",
      lbl_valid: "صالح حتى",
      expired_desc: "انتهت صلاحية هذا الرابط. اطلب من البائع رابطًا جديدًا.",
      rec_hint: "هل دفعت مقابل هذا الملف؟ يمكنك استعادة التحميل بالمحفظة نفسها، حتى بعد إعادة تحميل الصفحة أو من جهاز آخر.",
      rec_btn: "دفعت بالفعل؟ استعد التحميل",
      rec_none: "لم يُعثر على دفعة لهذا الملف بهذه المحفظة. إذا دفعت بمحفظة أخرى فقم بتوصيلها.",
      rec_open: "تم العثور على الدفعة وما زالت مفتوحة. جارٍ المتابعة...",
      rec_used: "لدى هذه المحفظة دفعة مسجلة لهذا الملف. إذا كنت قد دفعت بالفعل فاضغط «استعد التحميل» بدلاً من ذلك. وللدفع مرة أخرى اضغط زر الدفع مرة ثانية.",
      rec_old: "مضى على هذه العملية أكثر من 7 أيام، ولم يعد من الممكن استعادة التحميل هنا. تواصل مع البائع.",
      rec_sent_err: "ربما تمت الدفعة رغم أن الصفحة لم تسجلها. قبل الدفع مرة أخرى اضغط «استعد التحميل» للتحقق.",
      err_changed_pre: "تحذير: غيّر البائع الملف بعد دفعك. لا تحرر الدفعة. إذا كانت نافذة الاسترداد ما زالت مفتوحة فاستخدم زر الاسترداد.",
      err_changed_post: "غيّر البائع هذا الملف بعد إنشاء الرابط، لذلك تم حظر التحميل لحمايتك. تواصل مع البائع.",
      err_unlock: "تعذر على النظام تأكيد دفعتك على السلسلة لهذا الملف. إذا كانت نافذة الاسترداد ما زالت مفتوحة يمكنك الإلغاء واسترجاع رموزك.",
      err_temp: "مشكلة مؤقتة (الشبكة أو Solana أو Google Drive). انتظر دقيقة ثم حاول مرة أخرى.",
      err_session: "انتهت الجلسة. اضغط «استعد التحميل» للمتابعة.",
      err_notyet: "الخادم لا يرى التحرير بعد. انتظر بضع ثوانٍ ثم اضغط الزر مرة أخرى.",
      err_exec: "لا يمكن بيع الملفات التنفيذية المباشرة (.exe و.bat والسكربتات…) هنا. شارك التعديلات (mods) كأرشيف ZIP.",
      blocked_desc: "تم حظر هذا المحتوى بواسطة البروتوكول بعد بلاغ أو فحص أمني.",
      err_prev: "يجب أن يكون رابط المعاينة العامة على Google Drive أو YouTube أو SoundCloud أو Vimeo أو Dropbox أو Imgur.",
      fl_exe: "⚠ يحتوي هذا الأرشيف على ملفات تنفيذية (.exe و.dll وسكربتات). لا تفتحه إلا إذا كنت تثق بالبائع.",
      fl_enc: "⚠ هذا الأرشيف محمي بكلمة مرور أو تعذّر فحصه، لذا فمحتواه غير معروف.",
      fl_bomb: "⚠ يصبح حجم هذا الأرشيف كبيرًا جدًا عند فك الضغط.",
      fl_act: "⚠ يحتوي هذا الملف على محتوى نشط (سكربتات أو ماكرو أو ملفات مضمّنة).",
      warn_av: "هذا الملف من بائع خارجي. افحصه ببرنامج مكافحة الفيروسات قبل فتحه.",
      err_malware: "تم الإبلاغ عن هذا الملف على أنه ضار من قبل برامج مكافحة الفيروسات. لم يتم إنشاء الرابط.",
      opt_full: "للصوت فقط: السماح بالصوت الكامل كمعاينة خلال الـ 60 ثانية (قد يسجله المشتري أو ينسخه). إيقاف = مقتطف 30 ثانية بجودة منخفضة.",
      btn_gen: "إنشاء رابط التبادل المشفّر ←",
      lbl_ready: "رابط التبادل المشفّر جاهز:",
      btn_copy: "نسخ",
      btn_prev_screen: "معاينة شاشة الطرف الآخر ←",
      how_title: "هندسة البروتوكول ودليل التشغيل",
      how_s1_t: "01. خطوة واحدة للبائع: رابط الملف والسعر والتوقيع",
      how_s1_d: "الصق رابط الملف على Google Drive، واختر العملة (EURC أو USDC) والسعر الصافي الذي تريد استلامه ومدة صلاحية الرابط، وضع علامة على الشروط، ثم اضغط «موافقة وتوقيع عبر Phantom». يصل المال إلى المحفظة التي توقّع بها، فلا حاجة لنسخ أي عنوان. الوصف والمعاينة العامة اختياريان. يشفّر الخادم رابط الملف بخوارزمية AES-256-GCM. من الهاتف تصل بياناتك مشفّرة إلى تطبيق Phantom، حيث يكفي أن توافق (مجاناً ودون نقل أي أموال). بعد ذلك شارك الرابط، عبر WhatsApp أيضاً.",
      how_s2_t: "02. يتحقق المشتري من الرابط ويقفل الأموال (ضمان لمدة 15 دقيقة)",
      how_s2_d: "يفتح المشتري الرابط فيتم فحص التلاعب تلقائياً، وإذا أضاف البائع معاينة عامة يمكنه مشاهدتها. يقفل زر الدفع في العقد الذكي لمدة 15 دقيقة العملة والمبلغ اللذين حددهما البائع بالضبط. على الهاتف تفتح لمسة واحدة تطبيق Phantom ويبدأ الدفع تلقائياً، ويكفي تأكيده.",
      how_s3_t: "03. فحص البث بالزجاج المدرع لمدة 60 ثانية",
      how_s3_d: "بعد أن يتحقق الخادم من قفل الرموز على سولانا، تبدأ نافذة التحقق لمدة 60 ثانية. يعرض الخادم الملف دون أن يرسله أبداً: ملفات PDF كصور صفحات بعلامة مائية (الصفحات الأولى فقط)، والصوت كمقتطف مدته 30 ثانية بجودة منخفضة (أو كاملاً إذا سمح البائع بذلك)، وملفات ZIP والمودات كقائمة بالملفات التي تحتويها. إذا كان الملف ناقصاً أو غير مطابق، يمكن للمشتري الإلغاء واسترداد المبلغ فوراً (لا تُسترد رسوم 0.01).",
      how_s4_t: "04. التسوية النهائية وفتح التحميل المباشر",
      how_s4_d: "عندما يضغط المشتري على تأكيد، يتم توقيع معاملة التحرير على سولانا، ويُغلق الاسترداد، ولا يفتح الخادم التحميل المباشر إلا بعد التحقق من هذا التحرير على السلسلة. تنتقل الرموز المقفلة إلى محفظة البائع.",
      faq_title: "الأسئلة الشائعة (FAQ)",
      faq_q1: "ما هي العملات التي يقبلها البروتوكول؟",
      faq_a1: "يقبل حصرياً عملات EURC و USDC على شبكة سولانا، ويحددها البائع مسبقاً.",
      faq_q2: "كيف يمنع الزجاج المدرع الاحتيال؟",
      faq_a2: "يُشفَّر رابط الملف الأصلي على الخادم بخوارزمية AES-256-GCM ولا يُفتح إلا بعد التحقق على السلسلة. خلال الـ 60 ثانية يفحص المشتري الملف في نافذة للقراءة فقط، بينما يبقى التنزيل مقفلاً حتى التأكيد.",
      faq_q3: "كيف تتم إدارة المدفوعات؟",
      faq_a3: "البروتوكول غير وصائي بالكامل عبر عقد سولانا الذكي.",
      faq_q4: "ما هي الأصول المسموح بها؟",
      faq_a4: "مخصص حصرياً للملفات الرقمية.",
      b_header: "SMART CONTRACT ESCROW P2P",
      b_lbl_ref: "المرجع:",
      b_lbl_seller: "المستلم:",
      b_lbl_token: "العملة المطلوبة:",
      b_lbl_net: "القيمة الصافية:",
      b_lbl_fee: "الرسوم التقنية:",
      b_lbl_tot: "الإجمالي:",
      b_prev_title: "المعاينة العامة (افحص قبل قفل الأموال):",
      b_btn_pay: "توصيل المحفظة (Phantom) وقفل الرموز",
      b_armored_title: "بث الزجاج المدرع (60 ثانية):",
      b_dl_locked: "التحميل مقفل",
      b_shield_tag: "للقراءة فقط",
      b_armored_desc: "تصفح الصفحات أدناه للتحقق من ملف PDF الأصلي (الصفحات الأولى فقط، مع علامة مائية). يبقى التحميل مقفلاً حتى يتم تحرير الدفعة على السلسلة.",
      b_unlocked_title: "الملف الأصلي المفتوح:",
      b_btn_dl_file: "تحميل الملف الأصلي الكامل ←",
      b_viral_q: "هل تبيع ملفات رقمية أو تعديلات ألعاب أو كتباً؟",
      b_viral_cta: "أنشئ أنت أيضًا رابط تبادل ←",
      btn_copy_long: "نسخ الرابط الطويل (احتياطي)",
      unavail_desc: "خدمة الروابط غير متاحة مؤقتًا. حاول مرة أخرى بعد دقيقة.",
      terms_title: "قبل إنشاء الرابط",
      terms_intro: "اقرأ ووافق. بعد ذلك ستطلب منك المحفظة التوقيع: التوقيع مجاني ولا ينقل أي أموال.",
      terms_p1: "BEEXTREE مجرد برنامج يسهّل التبادل الآمن للملفات الرقمية. ليست بائعًا ولا وسيطًا ولا ضامنًا، وليست طرفًا في التبادل.",
      terms_p2: "أنت وحدك المسؤول عن الملف ومشروعيته والوصف والسعر وعن كل ما تعد به المشتري.",
      terms_p3: "تمر الأموال عبر عقد ذكي على Solana: لا تحتفظ بها BEEXTREE ولا تستطيع إلغاء أي دفعة أو استردادها. لا يوجد حَكَم.",
      terms_p4: "لا تتحمل BEEXTREE المسؤولية عن السلع المتبادلة ولا عن النزاعات بينك وبين المشتري، ويجوز لها حظر الروابط المحظورة.",
      terms_p5: "نسجّل محفظتك وتوقيعك والتاريخ ونسخة هذه الشروط كدليل على موافقتك.",
      terms_read_full: "اقرأ الشروط كاملة",
      terms_read_privacy: "إشعار الخصوصية",
      terms_check: "قرأت الشروط وأوافق عليها: المسؤولية عن السلع المتبادلة تقع بالكامل عليّ أنا الذي أنشئ الرابط.",
      terms_sign: "موافقة وتوقيع عبر Phantom",
      terms_cancel: "إلغاء",
      terms_wait: "أكّد التوقيع في نافذة Phantom…",
      terms_err_mismatch: "المحفظة المتصلة ليست محفظة الاستلام المكتوبة في النموذج. صِل المحفظة نفسها أو صحّح العنوان.",
      terms_err_rejected: "تم إلغاء التوقيع: بدون التوقيع لا يُنشأ الرابط.",
      terms_err_registry: "سجل الموافقات لا يستجيب، لذلك لم يُنشأ الرابط. حاول مرة أخرى بعد دقيقة.",
      terms_err_generic: "تعذّر إكمال التوقيع أو التسجيل. حاول مرة أخرى.",
      terms_err_nophantom: "لم يتم العثور على Phantom. افتحه أو ثبّته ثم حاول مرة أخرى.",
      b_rules: "عند الدفع تُقفل القيمة في عقد ذكي. يمكنك الإلغاء واستردادها (مطروحًا منها رسم 0.01) خلال أول 90 ثانية فقط. بعد ذلك تذهب إلى البائع عند تأكيدك أو بعد 15 دقيقة على الأكثر. لا يوجد حَكَم. BEEXTREE مجرد برنامج ولا تتحمل مسؤولية السلع: المسؤول هو منشئ الرابط.",
      b_rules_link: "الشروط كاملة",
      footer_legal: "الشروط والخصوصية",
      b_status_locked: "الرموز مقفلة في العقد الذكي (15 دقيقة)",
      b_status_released: "تم تحرير الرموز للمستلم",
      b_btn_release: "تأكيد الملف وفتح التحميل فوراً",
      b_btn_completed: "اكتمل التبادل",
      b_verify_title: "نافذة التحقق (60 ثانية):",
      b_verify_desc: "إذا كان الملف غير مكتمل، اطلب استرداداً فورياً قبل انتهاء الـ 60 ثانية.",
      b_btn_cancel: "إلغاء المعاملة — إلغاء واسترداد",
      b_confirm_cancel_desc: "تأكيد الإلغاء؟ ستتم إعادة الرموز المقفلة فوراً.",
      b_btn_confirm_refund: "تأكيد الاسترداد الفوري",
      b_btn_back: "رجوع",
      b_expired_msg: "اكتمل التحقق لمدة 60 ثانية. تم تعطيل الاسترداد. أكد أدناه لتحرير الدفعة وفتح التحميل.",
      b_refund_alert: "تم إلغاء التبادل خلال نافذة الـ 60 ثانية. تمت إعادة الأموال للمشتري.",
      ph_wallet: "مثال: 7xKXtg2CW87d97TXJSDpbD5jBkheTqA...",
      ph_desc: "مثال: نموذج ثلاثي الأبعاد / كتاب إلكتروني",
      ph_preview: "مثال: https://drive.google.com/... (عينة / عرض)",
      ph_secret: "مثال: https://drive.google.com/file/d/.../view"
    }
  };

  let currentLang = "en";
  let selectedToken = "EURC";
  let escrowState = "locked";
  let timerInterval = null;
  let secondsLeft = 15 * 60;
  let verifySecondsLeft = 60;
  let activeBx3Token = "";
  let unlockedRawSecretUrl = "";
  let streamToken = "";
  let activeDlToken = "";
  let pgNow = 1;
  let pgMax = 1;
  let storedPreviewLink = "";
  let currentSellerWalletRaw = "";
  let currentNetAmountValue = 0;
  let isPreviewSandboxMode = false;
  const blacklistedWallets = new Set();

  // v14
  let currentDealSeed = "";    // seme dell'indirizzo dell'escrow: lo decide il server (id del deal + impronta del file)
  let serverSkew = 0;          // secondi di differenza tra l'orologio del server e quello di questo dispositivo
  let currentEscrowState = ""; // indirizzo dell'escrow aperto in questa pagina (appena pagato o ripreso)
  let releasedSig = "";        // firma del rilascio già confermato, se il download non si è ancora sbloccato
  let busy = false;            // evita doppi click mentre un pagamento / rilascio / recupero è in corso
  let repayOkFor = "";         // indirizzo per cui l'utente ha già letto l'avviso "hai già usato questo file"
  const ESCROW_SECONDS = 15 * 60; // come ESCROW_DURATION_SECONDS del contratto
  const VERIFY_SECONDS = 60;      // finestra di verifica mostrata all'acquirente
  const REFUND_SECONDS = 90;      // dopo questo tempo il contratto non accetta più l'annullamento
  function serverNow() { return Math.floor(Date.now() / 1000) + serverSkew; }

  const langSel = document.getElementById("lang-sel");
  const logoBtn = document.getElementById("logo-btn");
  const tamperView = document.getElementById("tamper-view");
  const tamperHomeBtn = document.getElementById("tamper-home-btn");
  const creatorView = document.getElementById("creator-view");
  const buyerView = document.getElementById("buyer-view");

  const sellerWallet = document.getElementById("seller-wallet");
  const netAmount = document.getElementById("net-amount");
  const itemDesc = document.getElementById("item-desc");
  const previewLink = document.getElementById("preview-link");
  const secretLink = document.getElementById("secret-link");
  const sellerError = document.getElementById("seller-error");

  const genBtn = document.getElementById("gen-btn");
  const generatedBox = document.getElementById("generated-box");
  const shareUrl = document.getElementById("share-url");
  const copyBtn = document.getElementById("copy-btn");

  const bId = document.getElementById("b-id");
  const bDesc = document.getElementById("b-desc");
  const bSeller = document.getElementById("b-seller");
  const bToken = document.getElementById("b-token");
  const bNet = document.getElementById("b-net");
  const bFee = document.getElementById("b-fee");
  const bTot = document.getElementById("b-tot");
  const unlockedPreviewLink = document.getElementById("unlocked-preview-link");
  const armoredStreamFrame = document.getElementById("armored-stream-img");
  const protectedFileContainer = document.getElementById("protected-file-container");
  const unlockedFileContainer = document.getElementById("unlocked-file-container");
  const unlockedSecretLink = document.getElementById("unlocked-secret-link");
  const unlockedRawUrl = document.getElementById("unlocked-raw-url");
  const escrowStatusText = document.getElementById("escrow-status-text");
  const btnEurc = document.getElementById("btn-eurc");
  const btnUsdc = document.getElementById("btn-usdc");
  const payBtn = document.getElementById("pay-btn");
  const chainStatus = document.getElementById("chain-status");
  const timerBox = document.getElementById("timer-box");
  const clock = document.getElementById("clock");
  const verifyClock = document.getElementById("verify-clock");
  const relBtn = document.getElementById("rel-btn");
  const cancelSection = document.getElementById("cancel-section");
  const verifyExpiredMsg = document.getElementById("verify-expired-msg");
  const blacklistBtn = document.getElementById("blacklist-btn");
  const blacklistConfirmBox = document.getElementById("blacklist-confirm-box");
  const confirmBlBtn = document.getElementById("confirm-bl-btn");
  const cancelBlBtn = document.getElementById("cancel-bl-btn");
  const recoverBox = document.getElementById("recover-box");
  const recoverBtn = document.getElementById("recover-btn");
  const relBox = document.getElementById("rel-box");

  // kind: "" = link manomesso | "blocked" = disattivato dal protocollo | "expired" = scaduto
  function tamperKind(r) {
    return r && r.error === "blocked" ? "blocked" : r && r.error === "expired" ? "expired" : "";
  }

  function showTamperAlertScreen(kind) {
    if (timerInterval) clearInterval(timerInterval);
    creatorView.classList.add("hidden");
    buyerView.classList.add("hidden");
    tamperView.classList.remove("hidden");
    const mode = kind === "expired" ? "expired" : kind === "unavailable" ? "unavailable" : kind ? "blocked" : "";
    document.getElementById("tamper-banner").textContent =
      mode === "expired" ? "NOTICE • LINK EXPIRED"
      : mode === "unavailable" ? "NOTICE • TEMPORARILY UNAVAILABLE"
      : mode === "blocked" ? "SECURITY ALERT • CONTENT BLOCKED"
      : "SECURITY ALERT • CRYPTOGRAPHIC SEAL BROKEN";
    document.getElementById("tamper-title-el").classList.toggle("hidden", !!mode);
    document.getElementById("tamper-desc-el").setAttribute(
      "data-t", mode === "expired" ? "expired_desc" : mode === "unavailable" ? "unavail_desc" : mode === "blocked" ? "blocked_desc" : "tamper_desc"
    );
    applyLanguage(currentLang);
  }

  // Scadenza del link (scelta dal venditore): data visibile all'acquirente prima di pagare.
  let currentDealExp = 0;
  function renderValidity(exp) {
    currentDealExp = Number(exp) || 0;
    const box = document.getElementById("deal-valid");
    if (!currentDealExp) { box.classList.add("hidden"); return; }
    let txt;
    try {
      txt = new Date(currentDealExp * 1000).toLocaleString(currentLang, { dateStyle: "medium", timeStyle: "short" });
    } catch (e) {
      txt = new Date(currentDealExp * 1000).toLocaleString();
    }
    document.getElementById("deal-valid-date").textContent = txt;
    box.classList.remove("hidden");
  }

  // Segnalazioni di sicurezza sul file (exe nello ZIP, archivio cifrato, script...): visibili PRIMA di pagare.
  function renderFlags(flags) {
    const box = document.getElementById("deal-flags");
    box.textContent = "";
    const known = ["exe", "enc", "bomb", "act"];
    const list = (Array.isArray(flags) ? flags : []).filter((f) => known.indexOf(f) !== -1);
    list.forEach((f) => {
      const row = document.createElement("div");
      row.setAttribute("data-t", "fl_" + f);
      row.textContent = T[currentLang]["fl_" + f] || "";
      box.appendChild(row);
    });
    box.classList.toggle("hidden", list.length === 0);
  }

  function sealErrorText(code, max) {
    const t = T[currentLang];
    if (code === "malware") return t.err_malware;
    if (code === "executable") return t.err_exec;
    if (code === "blocked") return t.blocked_desc;
    if (code === "preview host") return t.err_prev;
    if (code === "file not readable" || code === "file too large") return t.err_file;
    if (code === "price too high" && max) return (t.err_price || T.en.err_price).replace("{max}", String(max));
    if (code === "registry unavailable") return t.terms_err_registry;
    if (code === "terms outdated" || code === "terms signature" || code === "signature expired" || code === "terms required") return t.terms_err_generic;
    return t.err_server;
  }

  function setChainLog(msg, isError = false) {
    if (!chainStatus) return;
    chainStatus.classList.remove("hidden");
    chainStatus.className = "mt-2.5 text-[11px] mono text-center " + (isError ? "text-red-400" : "text-emerald-400");
    chainStatus.textContent = msg;
  }

  function normalizeUrl(raw) {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "#";
    if (!/^https?:\/\//i.test(trimmed)) {
      return "https://" + trimmed;
    }
    return trimmed;
  }

  function extractDriveFileId(rawUrl) {
    const clean = normalizeUrl(rawUrl);
    const driveMatch = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (driveMatch && driveMatch[1]) return driveMatch[1];
    const idMatch = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
    if (idMatch && idMatch[1]) return idMatch[1];
    return null;
  }

  function toEmbedStreamUrl(rawUrl) {
    const clean = normalizeUrl(rawUrl);
    const driveId = extractDriveFileId(clean);
    if (driveId) {
      return "https://drive.google.com/file/d/" + driveId + "/preview";
    }
    const docsMatch = clean.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/i);
    if (docsMatch && docsMatch[1]) {
      return "https://docs.google.com/document/d/" + docsMatch[1] + "/preview";
    }
    if (/\.pdf(\?.*)?$/i.test(clean)) {
      return "https://docs.google.com/viewer?url=" + encodeURIComponent(clean) + "&embedded=true";
    }
    return clean;
  }

  function toDirectDownloadUrl(rawUrl) {
    const clean = normalizeUrl(rawUrl);
    const driveId = extractDriveFileId(clean);
    if (driveId) {
      return "https://drive.google.com/uc?export=download&id=" + driveId;
    }
    return clean;
  }

  // UN solo download. (Prima ne partivano due insieme, un iframe nascosto e un link: lo stesso file arrivava due volte.)
  // Se il browser blocca l'avvio automatico, resta il link visibile sotto.
  function triggerInstantAutoDownload(rawUrl) {
    const a = document.createElement("a");
    a.href = rawUrl;
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    } else {
      a.setAttribute("download", "");
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ============================================================================
  // VAULT API (tutta la cifratura e le verifiche sono lato server: /api/decrypt)
  // ============================================================================
  async function callVaultApi(payload) {
    try {
      const res = await fetch("/api/decrypt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (e) {
      return { ok: false };
    }
  }

  // Streaming a pagine (immagini con watermark) servito da /api/stream
  function clearStream() {
    streamToken = "";
    armoredStreamFrame.removeAttribute("src");
    const au = document.getElementById("audio-prev");
    try { au.pause(); } catch (e) {}
    if (au.dataset.blob) { URL.revokeObjectURL(au.dataset.blob); au.dataset.blob = ""; }
    au.removeAttribute("src");
    au.load();
    document.getElementById("file-list").textContent = "";
  }

  function fmtSize(n) {
    if (n > 1048576) return (n / 1048576).toFixed(1) + " MB";
    if (n > 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  }

  // Prepara l'anteprima in base al tipo di file deciso dal server (PDF, audio, ZIP, altro).
  async function setupPreview() {
    const au = document.getElementById("audio-prev");
    const list = document.getElementById("file-list");
    const nav = document.getElementById("pg-nav");
    [au, list, nav, armoredStreamFrame].forEach(el => el.classList.add("hidden"));
    const tk = encodeURIComponent(streamToken);

    let meta;
    try {
      const r = await fetch("/api/stream?token=" + tk + "&meta=1");
      meta = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(meta.error || ("HTTP " + r.status));
    } catch (e) {
      setChainLog("Preview unavailable (" + (e && e.message ? e.message : "error") + "). You can still refund within 60s.", true);
      return;
    }

    if (meta.kind === "pdf") {
      pgMax = meta.pages || 1;
      armoredStreamFrame.classList.remove("hidden");
      nav.classList.remove("hidden");
      showPage(1);
    } else if (meta.kind === "audio") {
      au.classList.remove("hidden");
      if (meta.mode === "full") {
        au.src = "/api/stream?token=" + tk + "&media=1";
      } else {
        setChainLog("Preparing a 30s low-quality excerpt...");
        try {
          const r = await fetch("/api/stream?token=" + tk + "&excerpt=1");
          if (!r.ok) throw new Error("excerpt");
          const url = URL.createObjectURL(await r.blob());
          au.dataset.blob = url;
          au.src = url;
          chainStatus.classList.add("hidden");
        } catch (e) {
          setChainLog("Audio excerpt unavailable. You can still refund within 60s.", true);
        }
      }
    } else {
      list.classList.remove("hidden");
      if (meta.kind === "zip" && meta.list && meta.list.entries) {
        list.textContent = "ARCHIVE (" + meta.list.count + " files, " + fmtSize(meta.size) + ")\n\n" +
          meta.list.entries.map(f => f.name + "   " + fmtSize(f.size)).join("\n") +
          (meta.list.truncated ? "\n..." : "");
      } else {
        list.textContent = "NO CONTENT PREVIEW FOR THIS FILE TYPE\n\nSize: " + fmtSize(meta.size || 0) +
          (meta.sha256 ? "\nFingerprint (SHA-256): " + meta.sha256 + "..." : "") +
          "\n\nThe server verified the file is the same one the seller committed to when creating the link.";
      }
    }
  }

  function showPage(n) {
    if (!streamToken) return;
    pgNow = Math.min(Math.max(1, n), pgMax);
    armoredStreamFrame.src = "/api/stream?token=" + encodeURIComponent(streamToken) + "&page=" + pgNow;
    document.getElementById("pg-label").textContent = pgNow + " / " + pgMax;
  }

  document.getElementById("pg-prev").addEventListener("click", () => showPage(pgNow - 1));
  document.getElementById("pg-next").addEventListener("click", () => showPage(pgNow + 1));
  armoredStreamFrame.addEventListener("error", () => {
    if (streamToken) setChainLog("Streaming unavailable (only PDF files can be previewed) or session expired.", true);
  });

  function renderBuyerSummary(w, netVal, tok, desc, escrowId, prevUrl) {
    selectedToken = (tok === "USDC" || tok === "EURC") ? tok : "EURC";
    currentSellerWalletRaw = w.trim();
    currentNetAmountValue = parseFloat(netVal) || 0;

    bId.textContent = escrowId;
    bDesc.textContent = desc || "—";
    const shortW = w.length > 10 ? w.slice(0, 4) + "..." + w.slice(-4) : w;
    bSeller.textContent = blacklistedWallets.has(w) ? `${shortW} (BLACKLIST)` : shortW;
    bToken.textContent = `${selectedToken} (SOLANA SPL)`;

    const tot = (currentNetAmountValue + 0.01).toFixed(2);
    bNet.textContent = `${currentNetAmountValue.toFixed(2)} ${selectedToken}`;
    bFee.textContent = `+ 0.01 ${selectedToken}`;
    bTot.textContent = `${tot} ${selectedToken}`;

    if (prevUrl) {
      unlockedPreviewLink.href = prevUrl;
      unlockedPreviewLink.textContent = prevUrl;
      storedPreviewLink = prevUrl;
    }
  }

  function applyLanguage(lang) {
    currentLang = T[lang] ? lang : "en";
    const dict = T[currentLang];
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";

    document.querySelectorAll("[data-t]").forEach(el => {
      const key = el.getAttribute("data-t");
      if (dict[key] !== undefined) {
        el.textContent = dict[key];
      }
    });

    document.querySelectorAll("[data-p]").forEach(el => {
      const key = el.getAttribute("data-p");
      if (dict[key] !== undefined) {
        el.setAttribute("placeholder", dict[key]);
      }
    });

    if (escrowState === "completed") {
      escrowStatusText.textContent = dict.b_status_released;
      relBtn.textContent = dict.b_btn_completed;
    } else {
      escrowStatusText.textContent = dict.b_status_locked;
      relBtn.textContent = dict.b_btn_release;
    }
  }

  langSel.addEventListener("change", (e) => applyLanguage(e.target.value));
  langSel.addEventListener("input", (e) => applyLanguage(e.target.value));

  window.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".faq-trigger").forEach(trigger => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".faq-item");
        item.classList.toggle("faq-open");
        const symbol = trigger.querySelector("span:last-child");
        symbol.textContent = item.classList.contains("faq-open") ? "−" : "+";
      });
    });

    applyLanguage(langSel.value || "en");
    const booted = checkUrlParams();
    restoreDraft();
    restoreIntent(booted);
    startNet();
  });

  // ============================================================================
  // LINK CORTI: /p/CODICE -> pacchetto cifrato salvato nel database (api/link.js).
  // Il database e' facoltativo: se manca o non risponde, il venditore usa il link lungo di sempre (che funziona da solo).
  // ============================================================================
  function shortCodeFromPath() {
    const p = window.location.pathname;
    if (p.indexOf("/p/") !== 0) return null;
    let c = p.slice(3);
    if (c.charAt(c.length - 1) === "/") c = c.slice(0, -1);
    return c;
  }

  async function callLinkApi(payload, ms) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    try {
      const res = await fetch("/api/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctl ? ctl.signal : undefined
      });
      let j = null;
      try { j = await res.json(); } catch (e) { j = null; }
      const out = j && typeof j === "object" ? j : {};
      out.status = res.status;
      return out;
    } catch (e) {
      return { ok: false, status: 0 };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Apre il link corto. Un solo nuovo tentativo se il servizio non risponde.
  // Esito: { ok: true, bx3 } oppure { ok: false, kind } con kind = "" (link non valido) | "expired" | "unavailable".
  async function resolveShortCode(code) {
    for (let i = 0; i < 2; i++) {
      const r = await callLinkApi({ action: "get", code: code }, 5000);
      if (r.ok && typeof r.bx3 === "string") return { ok: true, bx3: r.bx3 };
      if (r.status === 404 && r.error === "not found") return { ok: false, kind: "expired" };
      if (r.status === 400 && r.error === "bad code") return { ok: false, kind: "" };
      if (i === 0) await new Promise((done) => setTimeout(done, 700));
    }
    return { ok: false, kind: "unavailable" };
  }

  function copyTextOld(txt) {
    const ta = document.createElement("textarea");
    ta.value = txt;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  async function checkUrlParams() {
    try { await checkUrlParamsCore(); } finally { if (window.bx3SplashDone) window.bx3SplashDone(); }
  }

  async function checkUrlParamsCore() {
    const rawSearch = window.location.search;
    const pathCode = shortCodeFromPath();
    // v35: i parametri aggiunti da social e campagne (utm_*, fbclid, gclid...) si ignorano; contano solo gli altri
    const TRACK = window.bx3Track || /^utm_[a-z0-9_]+$/i;
    const params = new URLSearchParams(rawSearch);
    const extra = Array.from(params.keys()).filter((k) => k !== "bx3" && !TRACK.test(k));
    if (pathCode === null && !params.has("bx3") && !extra.length) return;

    let bx3Cipher = "";
    if (pathCode !== null) {
      // Link corto /p/CODICE: nessun altro parametro ammesso (tranne quelli dei social); il pacchetto cifrato si ritrova dal codice.
      if (params.has("bx3") || extra.length || !/^[1-9A-HJ-NP-Za-km-z]{12}$/.test(pathCode)) {
        showTamperAlertScreen();
        return;
      }
      const found = await resolveShortCode(pathCode);
      if (!found.ok) {
        showTamperAlertScreen(found.kind);
        return;
      }
      bx3Cipher = found.bx3;
    } else {
      bx3Cipher = params.get("bx3");
      if (!bx3Cipher || extra.length) {
        showTamperAlertScreen();
        return;
      }
    }

    try {
      const result = await callVaultApi({ action: "inspect", bx3: bx3Cipher });
      if (!result || !result.ok || !result.deal) {
        showTamperAlertScreen(tamperKind(result));
        return;
      }

      activeBx3Token = bx3Cipher;
      isPreviewSandboxMode = false;
      currentDealSeed = (result.deal && result.deal.seed) || "";
      syncClock(result.now);
      tamperView.classList.add("hidden");
      creatorView.classList.add("hidden");
      buyerView.classList.remove("hidden");

      const d = result.deal;
      renderBuyerSummary(d.w, d.amt, d.tok, d.desc, d.id, normalizeUrl(d.prev));
      unlockedPreviewLink.parentElement.style.display = d.prev ? "" : "none"; // v27: anteprima pubblica facoltativa
      renderFlags(d.fl);
      renderValidity(d.exp);
      if (result.intact === false) {
        setChainLog(T[currentLang].warn_changed, true);
        payBtn.disabled = true;
      } else {
        setupBuyerGo(String(d.id));
      }
    } catch (e) {
      showTamperAlertScreen();
    }
  }

  // Scelta del Token da parte del Venditore
  btnEurc.addEventListener("click", () => {
    selectedToken = "EURC";
    btnEurc.classList.add("tok-on");
    btnUsdc.classList.remove("tok-on");
  });

  btnUsdc.addEventListener("click", () => {
    selectedToken = "USDC";
    btnUsdc.classList.add("tok-on");
    btnEurc.classList.remove("tok-on");
  });

  // v20: "Genera link" controlla i campi e apre la finestra con le condizioni. Il link nasce solo dopo la firma (createLink).
  // v27: un solo passaggio. Servono solo il link del file e il prezzo (+ la casella delle condizioni):
  // il wallet che incassa è quello che firma; descrizione e anteprima pubblica sono facoltative.
  function sellerFields() {
    const val = parseFloat(netAmount.value);
    const prevRaw = previewLink.value.trim();
    const link = normalizeUrl(secretLink.value);
    if (isNaN(val) || val <= 0 || link === "#") return { err: "err_need" };
    if (!termsCheck.checked) return { err: "err_terms" };
    return { f: { w: sellerWallet.value.trim(), amt: val.toFixed(2), tok: selectedToken, desc: itemDesc.value.trim(), prev: prevRaw ? normalizeUrl(prevRaw) : "", secret: link } };
  }

  function showSellerMsg(key, info) {
    const V = V27[currentLang] || V27.en;
    sellerError.textContent = V[key] || T[currentLang][key] || T.en[key] || "";
    sellerError.style.color = info ? "#34d399" : "";
    sellerError.style.borderColor = info ? "#065f46" : "";
    sellerError.style.background = info ? "transparent" : "";
    sellerError.classList.remove("hidden");
  }

  function startSign(f) {
    if (termsBusy) return;
    termsPending = { fields: f, onDone: createLink };
    termsError.classList.add("hidden");
    termsSign.disabled = false;
    termsSign.click();
  }

  genBtn.addEventListener("click", () => {
    sellerError.classList.add("hidden");
    const r = sellerFields();
    if (r.err) {
      showSellerMsg(r.err);
      return;
    }
    startSign(r.f);
  });

  async function createLink(f, terms) {
    sellerError.classList.add("hidden");
    generatedBox.classList.add("hidden"); // un tentativo fallito non lascia in vista il link di quello precedente
    genBtn.disabled = true;
    let sealErr = "";
    let sealMax = 0;

    try {
      const res = await callVaultApi({
        action: "seal",
        w: f.w,
        amt: f.amt,
        tok: f.tok,
        desc: f.desc,
        prev: f.prev,
        secret: f.secret,
        fullPreview: document.getElementById("full-preview").checked,
        ttl: Number(document.getElementById("link-ttl").value),
        terms: terms
      });

      if (!res || !res.ok || !res.bx3) {
        sealErr = res && res.error;
        sealMax = res && res.max;
        throw new Error("Encryption failed");
      }

      const baseUrl = window.location.origin + "/pay/"; // i link per l'acquirente stanno su /pay/
      shareUrl.value = `${baseUrl}?bx3=${res.bx3}`;
      // Link corto /p/CODICE (se il database e' collegato). Se non risponde resta il link lungo, che funziona da solo.
      const longUrl = shareUrl.value;
      const copyLongBtn = document.getElementById("copy-long-btn");
      shareUrl.dataset.long = longUrl;
      copyLongBtn.classList.add("hidden");
      generatedBox.classList.add("hidden");
      let sh = await callLinkApi({ action: "put", bx3: res.bx3 }, 9000);
      if (!(sh.ok && typeof sh.code === "string" && sh.code.length === 12)) sh = await callLinkApi({ action: "put", bx3: res.bx3 }, 9000); // v27: un secondo tentativo
      if (sh.ok && typeof sh.code === "string" && sh.code.length === 12) {
        shareUrl.value = window.location.origin + "/p/" + sh.code;
        copyLongBtn.classList.remove("hidden");
      }
      generatedBox.classList.remove("hidden");
      showShare(shareUrl.value, f.w);
    } catch (err) {
      sellerError.textContent = sealErrorText(sealErr, sealMax ? sealMax + " " + selectedToken : "");
      sellerError.classList.remove("hidden");
    } finally {
      genBtn.disabled = false;
    }
  }

  // ===========================================================================
  // v20: condizioni d'uso, casella "accetto" e firma col wallet PRIMA di creare il link.
  // Il testo che si firma e l'impronta dei dati del link sono identici a quelli del server (api/_lib/terms.js):
  // il server li ricostruisce da solo e controlla la firma; senza firma valida (e senza registro) il link non nasce.
  // ===========================================================================
  const termsModal = document.getElementById("terms-modal");
  const termsCheck = document.getElementById("terms-check");
  const termsSign = document.getElementById("terms-sign");
  const termsCancel = document.getElementById("terms-cancel");
  const termsError = document.getElementById("terms-error");
  const termsWait = document.getElementById("terms-wait");
  let termsPending = null;
  let termsBusy = false;

  const termsFail = (key) => Object.assign(new Error(key), { termsKey: key });

  async function sha256Hex(text) {
    if (!(window.crypto && window.crypto.subtle)) throw termsFail("terms_err_generic");
    const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, "0")).join("");
  }

  function acceptanceMessage(m) {
    const when = new Date(m.ts * 1000).toISOString().slice(0, 19) + "Z";
    return [
      "BEEXTREE - Terms acceptance / Accettazione condizioni",
      "I have read and accept the BEEXTREE terms. I am solely responsible for the goods and content sold through the link I create.",
      "Ho letto e accetto le condizioni BEEXTREE. Sono l'unico responsabile dei beni e dei contenuti venduti con il link che creo.",
      "Version: " + m.version,
      "Text SHA-256: " + m.hash,
      "Wallet: " + m.wallet,
      "Link SHA-256: " + m.digest,
      "Network: " + m.net,
      "Time (UTC): " + when,
      "Timestamp: " + m.ts
    ].join(String.fromCharCode(10));
  }

  function closeTerms() {
    termsModal.classList.add("hidden");
    termsWait.classList.add("hidden"); // v27: l'attesa sta nel modulo
    termsPending = null;
    termsBusy = false;
  }

  function openTermsModal(fields, onDone) {
    const l = currentLang === "it" ? "it" : "en";
    document.getElementById("terms-link-full").setAttribute("href", "/legal/?lang=" + l + "#terms");
    document.getElementById("terms-link-privacy").setAttribute("href", "/legal/?lang=" + l + "#privacy");
    termsPending = { fields: fields, onDone: onDone };
    termsBusy = false;
    termsCheck.checked = false;
    termsSign.disabled = true;
    termsError.classList.add("hidden");
    termsWait.classList.add("hidden");
    termsModal.classList.remove("hidden");
    termsCheck.focus();
  }

  termsCheck.addEventListener("change", () => { termsSign.disabled = !termsCheck.checked || termsBusy; });
  termsCancel.addEventListener("click", closeTerms);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !termsModal.classList.contains("hidden")) closeTerms();
  });

  termsSign.addEventListener("click", async () => {
    if (!termsPending || termsBusy || !termsCheck.checked) return;
    const pending = termsPending;
    const f = pending.fields;
    const alive = () => termsPending === pending; // se nel frattempo si preme Annulla, si smette in silenzio
    termsBusy = true;
    termsSign.disabled = true;
    termsError.classList.add("hidden");
    termsWait.classList.remove("hidden");
    let terms = null;
    try {
      // 1) versione e impronta dei testi, rete e ora del server (cosi' un orologio sbagliato non rovina la firma)
      let meta = null;
      try {
        const mr = await fetch("/api/terms", { cache: "no-store" });
        meta = await mr.json();
      } catch (e) {
        meta = null;
      }
      if (!alive()) return;
      if (!meta || !meta.ok || typeof meta.version !== "string" || !/^[0-9a-f]{64}$/.test(meta.hash || "") || (meta.net !== "devnet" && meta.net !== "mainnet")) {
        throw termsFail("terms_err_generic");
      }
      syncClock(meta.now);
      // 2) il wallet deve essere quello di incasso scritto nel modulo
      let provider = null;
      try {
        provider = await connectPhantom();
      } catch (e) {
        throw termsFail("terms_err_nophantom");
      }
      if (!alive()) return;
      if (!provider) { // v26: su telefono compare "Apri in Phantom"; la finestra delle condizioni torna usabile
        termsWait.classList.add("hidden");
        termsBusy = false;
        termsSign.disabled = !termsCheck.checked;
        return;
      }
      const pk = provider.publicKey && provider.publicKey.toString ? provider.publicKey.toString() : "";
      if (!pk) throw termsFail("terms_err_generic");
      f.w = pk; // v27: il wallet di incasso è quello con cui si firma (niente indirizzo da copiare)
      sellerWallet.value = pk;
      // 3) messaggio e firma (gratis, nessuna transazione)
      const digest = await sha256Hex(JSON.stringify(["BX3-LINK", f.w, f.amt, f.tok, f.desc, f.prev]));
      const ts = serverNow();
      const text = acceptanceMessage({ version: meta.version, hash: meta.hash, wallet: pk, digest: digest, net: meta.net, ts: ts });
      let sig = "";
      try {
        sig = await signText(provider, text);
      } catch (e) {
        throw termsFail("terms_err_rejected");
      }
      if (!alive()) return;
      terms = { v: meta.version, h: meta.hash, ts: ts, sig: sig };
    } catch (e) {
      if (!alive()) return;
      termsWait.classList.add("hidden");
      const key = e && e.termsKey ? e.termsKey : "terms_err_generic";
      termsError.textContent = T[currentLang][key] || T.en[key];
      termsError.classList.remove("hidden");
      termsBusy = false;
      termsSign.disabled = !termsCheck.checked;
      return;
    }
    closeTerms();
    await pending.onDone(f, terms);
  });

  document.getElementById("copy-long-btn").addEventListener("click", () => {
    const longUrl = shareUrl.dataset.long || "";
    if (!longUrl) return;
    const btn = document.getElementById("copy-long-btn");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(longUrl).catch(() => copyTextOld(longUrl));
    } else {
      copyTextOld(longUrl);
    }
    btn.textContent = "OK";
    setTimeout(() => { btn.textContent = T[currentLang].btn_copy_long; }, 1200);
  });

  copyBtn.addEventListener("click", () => {
    shareUrl.select();
    navigator.clipboard ? navigator.clipboard.writeText(shareUrl.value) : document.execCommand("copy");
    copyBtn.textContent = "OK";
    setTimeout(() => { copyBtn.textContent = T[currentLang].btn_copy; }, 1200);
  });

  logoBtn.addEventListener("click", () => {
    if (timerInterval) clearInterval(timerInterval);
    window.location.href = window.location.pathname.indexOf("/it/") === 0 ? "/it/" : "/";
  });

  tamperHomeBtn.addEventListener("click", () => {
    if (timerInterval) clearInterval(timerInterval);
    window.location.href = window.location.pathname.indexOf("/it/") === 0 ? "/it/" : "/";
  });

  // ============================================================================
  // SOLANA SMART CONTRACT & MOBILE PHANTOM DEEP LINK
  // ============================================================================
  function getSolanaProgramIds() {
    return {
      TOKEN_PROGRAM_ID: new solanaWeb3.PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
      ASSOCIATED_TOKEN_PROGRAM_ID: new solanaWeb3.PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"),
      SYSVAR_RENT_PUBKEY: solanaWeb3.SYSVAR_RENT_PUBKEY
    };
  }

  function findAssociatedTokenAddress(ownerPubkey, mintPubkey) {
    const { TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID } = getSolanaProgramIds();
    return solanaWeb3.PublicKey.findProgramAddressSync(
      [ownerPubkey.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mintPubkey.toBuffer()],
      ASSOCIATED_TOKEN_PROGRAM_ID
    )[0];
  }

  function createAtaIdempotentInstruction(payer, ata, owner, mint) {
    const { TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID } = getSolanaProgramIds();
    return new solanaWeb3.TransactionInstruction({
      programId: ASSOCIATED_TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: payer, isSigner: true, isWritable: true },
        { pubkey: ata, isSigner: false, isWritable: true },
        { pubkey: owner, isSigner: false, isWritable: false },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: solanaWeb3.SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }
      ],
      data: new Uint8Array([1])
    });
  }

  // Il vault dell'escrow è sempre l'ATA del PDA (il contratto v2 lo impone).
  function deriveEscrowPda(statePubkey) {
    return solanaWeb3.PublicKey.findProgramAddressSync(
      [new TextEncoder().encode("beextree"), statePubkey.toBuffer()],
      new solanaWeb3.PublicKey(PROGRAM_ID)
    )[0];
  }

  function createInitVaultAccountInstruction(account, mint, owner) {
    const { TOKEN_PROGRAM_ID, SYSVAR_RENT_PUBKEY } = getSolanaProgramIds();
    return new solanaWeb3.TransactionInstruction({
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: account, isSigner: false, isWritable: true },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: owner, isSigner: false, isWritable: false },
        { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false }
      ],
      data: new Uint8Array([1])
    });
  }

  // Connessione Phantom con Deep Link automatico per Smartphone (iOS / Android)
  // v24: finestra "Apri in Phantom" (solo testo, niente HTML esterno)
  const PH_HELP = {
    en: ["Open in Phantom", "To sign, this page has to be opened inside the Phantom app.", "Open in Phantom", "Copy link", "Link copied ✓", "If the Phantom website opens instead: open the Phantom app, tap the browser icon (🌐), paste the link and open it.", "Close"],
    it: ["Apri in Phantom", "Per firmare, questa pagina va aperta dentro l'app Phantom.", "Apri in Phantom", "Copia link", "Link copiato ✓", "Se invece si apre il sito di Phantom: apri l'app Phantom, tocca l'icona del browser (🌐), incolla il link e aprilo.", "Chiudi"],
    es: ["Abrir en Phantom", "Para firmar, esta página debe abrirse dentro de la app Phantom.", "Abrir en Phantom", "Copiar enlace", "Enlace copiado ✓", "Si se abre la web de Phantom: abre la app Phantom, toca el icono del navegador (🌐), pega el enlace y ábrelo.", "Cerrar"],
    fr: ["Ouvrir dans Phantom", "Pour signer, cette page doit être ouverte dans l'application Phantom.", "Ouvrir dans Phantom", "Copier le lien", "Lien copié ✓", "Si le site de Phantom s'ouvre à la place : ouvrez l'application Phantom, touchez l'icône du navigateur (🌐), collez le lien et ouvrez-le.", "Fermer"],
    de: ["In Phantom öffnen", "Zum Signieren muss diese Seite in der Phantom-App geöffnet werden.", "In Phantom öffnen", "Link kopieren", "Link kopiert ✓", "Falls stattdessen die Phantom-Website öffnet: Öffne die Phantom-App, tippe auf das Browser-Symbol (🌐), füge den Link ein und öffne ihn.", "Schließen"],
    pt: ["Abrir no Phantom", "Para assinar, esta página precisa ser aberta dentro do app Phantom.", "Abrir no Phantom", "Copiar link", "Link copiado ✓", "Se abrir o site do Phantom: abra o app Phantom, toque no ícone do navegador (🌐), cole o link e abra.", "Fechar"],
    ru: ["Открыть в Phantom", "Чтобы подписать, откройте эту страницу в приложении Phantom.", "Открыть в Phantom", "Скопировать ссылку", "Ссылка скопирована ✓", "Если открылся сайт Phantom: откройте приложение Phantom, нажмите значок браузера (🌐), вставьте ссылку и откройте её.", "Закрыть"],
    zh: ["在 Phantom 中打开", "要签名，请在 Phantom 应用内打开此页面。", "在 Phantom 中打开", "复制链接", "链接已复制 ✓", "如果打开的是 Phantom 网站：请打开 Phantom 应用，点击浏览器图标（🌐），粘贴链接并打开。", "关闭"],
    ja: ["Phantomで開く", "署名するには、このページをPhantomアプリ内で開いてください。", "Phantomで開く", "リンクをコピー", "コピーしました ✓", "Phantomのウェブサイトが開いた場合：Phantomアプリを開き、ブラウザアイコン（🌐）をタップしてリンクを貼り付けて開いてください。", "閉じる"],
    ar: ["افتح في Phantom", "للتوقيع، يجب فتح هذه الصفحة داخل تطبيق Phantom.", "افتح في Phantom", "نسخ الرابط", "تم نسخ الرابط ✓", "إذا فُتح موقع Phantom بدلاً من ذلك: افتح تطبيق Phantom، واضغط على أيقونة المتصفح (🌐)، والصق الرابط وافتحه.", "إغلاق"]
  };
  // v26: bozza cifrata. I dati del modulo si cifrano QUI nel browser (AES-256-GCM, chiave casuale nuova ogni volta).
  // Al server (database AWS) va solo il testo cifrato, per 15 minuti e da leggere una volta sola.
  // La chiave viaggia solo nel pezzo del link dopo "#", che il browser non manda mai al server.
  const PH_DRAFT = {
    en: ["Saving what you typed…", "✓ Saved: in Phantom the form will already be filled in.", "Could not save what you typed: in Phantom you will have to fill in the form again.", "✓ Your details are back: check them and press the button again.", "This draft has expired or was already used: please fill in the form again."],
    it: ["Salvo i dati inseriti…", "✓ Dati salvati: in Phantom ritrovi il modulo già compilato.", "Non è stato possibile salvare i dati: in Phantom dovrai ricompilare il modulo.", "✓ Dati recuperati: controllali e premi di nuovo il pulsante.", "Bozza scaduta o già usata: ricompila il modulo."],
    es: ["Guardando los datos…", "✓ Datos guardados: en Phantom encontrarás el formulario ya rellenado.", "No se pudieron guardar los datos: en Phantom tendrás que rellenar el formulario de nuevo.", "✓ Datos recuperados: revísalos y pulsa de nuevo el botón.", "Borrador caducado o ya usado: rellena el formulario de nuevo."],
    fr: ["Enregistrement des données…", "✓ Données enregistrées : dans Phantom, le formulaire sera déjà rempli.", "Impossible d'enregistrer les données : dans Phantom, il faudra remplir le formulaire à nouveau.", "✓ Données récupérées : vérifiez-les et appuyez à nouveau sur le bouton.", "Brouillon expiré ou déjà utilisé : remplissez à nouveau le formulaire."],
    de: ["Daten werden gespeichert…", "✓ Gespeichert: In Phantom ist das Formular schon ausgefüllt.", "Daten konnten nicht gespeichert werden: In Phantom musst du das Formular neu ausfüllen.", "✓ Daten wiederhergestellt: Prüfe sie und tippe erneut auf den Button.", "Entwurf abgelaufen oder schon verwendet: Bitte fülle das Formular neu aus."],
    pt: ["Salvando os dados…", "✓ Dados salvos: no Phantom o formulário já estará preenchido.", "Não foi possível salvar os dados: no Phantom você terá que preencher o formulário de novo.", "✓ Dados recuperados: confira e toque de novo no botão.", "Rascunho expirado ou já usado: preencha o formulário de novo."],
    ru: ["Сохраняем данные…", "✓ Данные сохранены: в Phantom форма уже будет заполнена.", "Не удалось сохранить данные: в Phantom придётся заполнить форму заново.", "✓ Данные восстановлены: проверьте их и нажмите кнопку ещё раз.", "Черновик истёк или уже использован: заполните форму заново."],
    zh: ["正在保存已填写的内容…", "✓ 已保存：在 Phantom 中表单会自动填好。", "无法保存内容：在 Phantom 中需要重新填写表单。", "✓ 内容已恢复：请检查后再次点击按钮。", "草稿已过期或已使用：请重新填写表单。"],
    ja: ["入力内容を保存しています…", "✓ 保存しました：Phantomではフォームが入力済みになります。", "入力内容を保存できませんでした：Phantomでもう一度入力してください。", "✓ 入力内容を復元しました：確認してもう一度ボタンを押してください。", "下書きの期限が切れたか、すでに使用されています：もう一度入力してください。"],
    ar: ["جارٍ حفظ البيانات…", "✓ تم الحفظ: في Phantom سيكون النموذج معبأً مسبقاً.", "تعذّر حفظ البيانات: في Phantom ستحتاج إلى تعبئة النموذج من جديد.", "✓ تمت استعادة البيانات: تحقق منها واضغط الزر مرة أخرى.", "انتهت صلاحية المسودة أو استُخدمت: يرجى تعبئة النموذج من جديد."]
  };
  const b64uEnc = (buf) => {
    let s = "";
    new Uint8Array(buf).forEach((x) => { s += String.fromCharCode(x); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const b64uDec = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

  // I dati scritti nel modulo del venditore (null se il modulo non è in vista o è vuoto).
  function collectDraft() {
    if (!creatorView || creatorView.classList.contains("hidden")) return null;
    const d = {
      v: 1,
      w: sellerWallet.value,
      amt: netAmount.value,
      desc: itemDesc.value,
      prev: previewLink.value,
      secret: secretLink.value,
      tok: selectedToken,
      full: document.getElementById("full-preview").checked,
      ttl: document.getElementById("link-ttl").value,
      lang: currentLang
    };
    if (!(d.w.trim() || d.amt || d.desc.trim() || d.prev.trim() || d.secret.trim())) return null;
    return d;
  }

  // Cifra, salva la bozza e restituisce il link che la riapre: https://.../#bx3d=CODICE.CHIAVE
  async function saveDraft(d) {
    const c = window.crypto;
    if (!(c && c.subtle && c.getRandomValues)) throw new Error("no crypto");
    const key = c.getRandomValues(new Uint8Array(32));
    const iv = c.getRandomValues(new Uint8Array(12));
    const k = await c.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
    const ct = await c.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(JSON.stringify(d)));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let r = null;
    try {
      const resp = await fetch("/api/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ iv: b64uEnc(iv), ct: b64uEnc(ct) }), cache: "no-store", signal: ctrl.signal });
      r = await resp.json();
    } finally {
      clearTimeout(timer);
    }
    if (!r || !r.ok || typeof r.id !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(r.id)) throw new Error("draft not saved");
    return window.location.origin + "/#bx3d=" + r.id + "." + b64uEnc(key);
  }

  function phToast(msg, good) {
    const old = document.getElementById("ph-toast");
    if (old) old.remove();
    const t = document.createElement("div");
    t.id = "ph-toast";
    t.setAttribute("role", "status");
    if (currentLang === "ar") t.dir = "rtl";
    t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:2147483001;width:max-content;max-width:min(92vw,440px);background:#0a0a0a;border:2px solid " + (good ? "#34d399" : "#f87171") + ";color:#fff;padding:12px 16px;font:600 14px/1.4 Inter,Arial,sans-serif;text-align:center;";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 7000);
  }

  // Nel browser di Phantom: se il link porta una bozza, il modulo si riempie da solo.
  async function restoreDraft() {
    const m = /^#bx3d=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(window.location.hash || "");
    if (!m || window.location.search || (window.location.pathname !== "/" && window.location.pathname !== "/index.html")) return;
    const id = m[1];
    let data = null;
    try {
      const s = sessionStorage.getItem("bx3d:" + id); // la stessa scheda ricaricata: niente seconda lettura dal server
      if (s) data = JSON.parse(s);
    } catch (e) {
      data = null;
    }
    if (!data) {
      try {
        const r = await fetch("/api/draft?id=" + id, { cache: "no-store" }).then((x) => x.json());
        if (r && r.ok && typeof r.iv === "string" && typeof r.ct === "string") {
          const k = await window.crypto.subtle.importKey("raw", b64uDec(m[2]), "AES-GCM", false, ["decrypt"]);
          const pt = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: b64uDec(r.iv) }, k, b64uDec(r.ct));
          data = JSON.parse(new TextDecoder().decode(pt));
          try { sessionStorage.setItem("bx3d:" + id, JSON.stringify(data)); } catch (e) {}
        }
      } catch (e) {
        data = null;
      }
    }
    if (!data || data.v !== 1) {
      phToast((PH_DRAFT[currentLang] || PH_DRAFT.en)[4], false);
      return;
    }
    const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
    if (typeof data.lang === "string" && T[data.lang] && Array.from(langSel.options).some((o) => o.value === data.lang)) {
      langSel.value = data.lang;
      applyLanguage(data.lang);
    }
    sellerWallet.value = str(data.w, 200);
    netAmount.value = str(data.amt, 32);
    itemDesc.value = str(data.desc, 1000);
    previewLink.value = str(data.prev, 4000);
    secretLink.value = str(data.secret, 4000);
    (data.tok === "USDC" ? btnUsdc : btnEurc).click();
    document.getElementById("full-preview").checked = data.full === true;
    const ttlSel = document.getElementById("link-ttl");
    if (Array.from(ttlSel.options).some((o) => o.value === String(data.ttl))) ttlSel.value = String(data.ttl);
    try { genBtn.scrollIntoView({ block: "center" }); } catch (e) {}
    if (data.go === "sign" && data.accepted === true) {
      // v27: si arriva qui dal pulsante "Accetta e firma": la firma in Phantom parte da sola
      termsCheck.checked = true;
      try { history.replaceState(null, "", window.location.pathname); } catch (e) {}
      phToast((V27[currentLang] || V27.en).auto_sign, true);
      setTimeout(() => genBtn.click(), 500);
      return;
    }
    phToast((PH_DRAFT[currentLang] || PH_DRAFT.en)[3], true);
  }

  function showPhantomHelp() {
    const old = document.getElementById("ph-help");
    if (old) old.remove();
    const lang = (typeof currentLang === "string" && PH_HELP[currentLang]) ? currentLang : "en";
    const L = PH_HELP[lang];
    let pageUrl = window.location.href;
    const deepFor = (u) => "https://phantom.app/ul/browse/" + encodeURIComponent(u) + "?ref=" + encodeURIComponent(window.location.origin);
    const deepLink = deepFor(pageUrl);
    const el = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
    const wrap = el("div", "position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:16px;");
    wrap.id = "ph-help";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    if (lang === "ar") wrap.dir = "rtl";
    const box = el("div", "background:#0a0a0a;border:2px solid #fff;max-width:420px;width:100%;padding:20px;color:#fff;font-family:Inter,Arial,sans-serif;text-align:center;");
    box.appendChild(el("div", "font-weight:800;font-size:20px;margin-bottom:8px;", L[0]));
    box.appendChild(el("div", "font-size:14px;color:#d4d4d8;margin-bottom:16px;line-height:1.4;", L[1]));
    const open = el("a", "display:block;background:#ab9ff2;color:#000;font-weight:800;font-size:17px;padding:14px;text-decoration:none;margin-bottom:10px;", "👻 " + L[2]);
    open.href = deepLink;
    open.id = "ph-help-open";
    box.appendChild(open);
    const input = el("input", "width:100%;box-sizing:border-box;background:#18181b;color:#a1a1aa;border:1px solid #3f3f46;padding:8px;font-size:12px;margin-bottom:8px;");
    input.readOnly = true;
    input.value = pageUrl;
    input.id = "ph-help-url";
    box.appendChild(input);
    const copy = el("button", "display:block;width:100%;background:#fff;color:#000;font-weight:700;font-size:15px;padding:12px;border:0;margin-bottom:12px;cursor:pointer;", "📋 " + L[3]);
    copy.type = "button";
    copy.id = "ph-help-copy";
    copy.addEventListener("click", async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(pageUrl); ok = true; } catch (e) {}
      if (!ok) { try { input.focus(); input.select(); ok = document.execCommand("copy"); } catch (e) {} }
      if (ok) copy.textContent = L[4];
      else { input.focus(); input.select(); }
    });
    box.appendChild(copy);
    box.appendChild(el("div", "font-size:12px;color:#a1a1aa;margin-bottom:14px;line-height:1.4;", L[5]));
    const close = el("button", "background:transparent;color:#a1a1aa;border:1px solid #3f3f46;padding:8px 16px;font-size:13px;cursor:pointer;", L[6]);
    close.type = "button";
    close.id = "ph-help-close";
    close.addEventListener("click", () => wrap.remove());
    box.appendChild(close);
    // v26: se nel modulo del venditore ci sono dati, si salvano cifrati e il link per Phantom li porta con sé
    const draft = collectDraft();
    if (draft) {
      const DT = PH_DRAFT[lang] || PH_DRAFT.en;
      const st = el("div", "font-size:13px;color:#a1a1aa;margin:0 0 12px;line-height:1.4;", DT[0]);
      st.id = "ph-help-draft";
      box.insertBefore(st, open);
      open.style.opacity = ".45";
      open.style.pointerEvents = "none";
      copy.disabled = true;
      saveDraft(draft).then((u) => {
        pageUrl = u;
        open.href = deepFor(u);
        input.value = u;
        st.textContent = DT[1];
        st.style.color = "#34d399";
      }).catch(() => {
        st.textContent = DT[2];
        st.style.color = "#f87171";
      }).finally(() => {
        open.style.opacity = "";
        open.style.pointerEvents = "";
        copy.disabled = false;
      });
    }
    wrap.appendChild(box);
    document.body.appendChild(wrap);
  }

  async function connectPhantom() {
    const provider = (window.phantom && window.phantom.solana) ? window.phantom.solana : window.solana;
    if (provider && provider.isPhantom) {
      await provider.connect();
      return provider;
    }

    // v24: su telefono/tablet (anche iPad, che si presenta come Mac) la pagina va aperta DENTRO l'app Phantom.
    // Il browser interno di WhatsApp/Telegram non passa il link all'app, quindi mostriamo un aiuto con pulsante e "copia link".
    const ua = navigator.userAgent || "";
    const isIPadOS = /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
    const isMobile = isIPadOS || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    if (isMobile) {
      showPhantomHelp();
      return null;
    }

    window.open("https://phantom.app/", "_blank");
    throw new Error("Phantom Wallet not detected.");
  }

  // ===========================================================================
  // v14: ora del server, firma di messaggi, indirizzo dell'escrow legato al file
  // ===========================================================================
  const fmtClock = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");

  // L'ora del server arriva con "inspect": un orologio sbagliato su questo dispositivo non deve far rifiutare la firma.
  function syncClock(serverTime) {
    const n = Number(serverTime);
    if (Number.isFinite(n) && n > 1600000000) serverSkew = n - Math.floor(Date.now() / 1000);
  }

  // Firma un testo col wallet (nessun costo, nessuna transazione). Restituisce la firma in esadecimale.
  async function signText(provider, text) {
    if (!provider || !provider.signMessage) throw new Error("This wallet cannot sign messages.");
    const out = await provider.signMessage(new TextEncoder().encode(text), "utf8");
    return Array.from(out.signature || out).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // L'indirizzo dell'escrow non è casuale: è derivato da (il tuo wallet, il seme di QUESTO file), come fa
  // PublicKey.createWithSeed. Così un pagamento vale per un solo file e si può ritrovare dopo un ricaricamento.
  async function deriveEscrowKey(payerKey) {
    if (!currentDealSeed) throw new Error("Missing escrow seed: reload the page.");
    return solanaWeb3.PublicKey.createWithSeed(payerKey, currentDealSeed, new solanaWeb3.PublicKey(PROGRAM_ID));
  }

  // Cosa c'è all'indirizzo dell'escrow?
  //   open      = pagato e ancora aperto (con l'età in secondi)
  //   prefunded = qualcuno ci ha mandato dei lamport prima del pagamento (account vuoto del sistema)
  //   foreign   = c'è altro: non si usa
  //   none      = niente (used = in passato c'è già stata attività: pagamento rilasciato o annullato)
  async function readEscrowAccount(connection, stateKey) {
    const programKey = new solanaWeb3.PublicKey(PROGRAM_ID);
    const info = await connection.getAccountInfo(stateKey, "confirmed");
    if (!info) {
      let used = false;
      try {
        used = (await connection.getSignaturesForAddress(stateKey, { limit: 1 }, "confirmed")).length > 0;
      } catch (e) {
        used = false; // senza cronologia si procede: è solo un avviso
      }
      return { kind: "none", used };
    }
    if (info.owner.equals(programKey) && info.data.length >= 113 && info.data[0] === 1) {
      const dv = new DataView(info.data.buffer, info.data.byteOffset, info.data.byteLength);
      const created = Number(dv.getBigInt64(105, true)) - ESCROW_SECONDS;
      return { kind: "open", ageSec: Math.max(0, serverNow() - created) };
    }
    if (info.owner.equals(solanaWeb3.SystemProgram.programId) && info.data.length === 0) {
      return { kind: "prefunded", lamports: info.lamports };
    }
    return { kind: "foreign" };
  }

  // Messaggio (tradotto) per un errore del server. ctx: "unlock" | "release" | "download" | "recover"
  function vaultErrorText(res, ctx) {
    const t = T[currentLang];
    const e = res && res.error;
    if (e === "file changed") return ctx === "download" || ctx === "recover" ? t.err_changed_post : t.err_changed_pre;
    if (e === "expired") return t.expired_desc;
    if (e === "blocked") return t.blocked_desc;
    if (e === "invalid token") return t.err_session;
    if (e === "no payment found") return t.rec_none;
    if (e === "recovery window closed") return t.rec_old;
    if (e === "release not confirmed") return t.err_notyet;
    if (!res || !e || e === "file unavailable" || e === "chain unavailable" || e === "server error") return t.err_temp;
    return t.err_unlock;
  }

  // Cosa si vede nel riquadro sotto il pulsante di pagamento:
  //   "run"     = anteprima, conto alla rovescia e tasto di rilascio
  //   "blocked" = hai pagato ma il server non ha sbloccato nulla: restano il rimborso (se ancora possibile) e "Recupera"
  function setTimerBoxMode(mode) {
    const run = mode === "run";
    timerBox.classList.remove("hidden");
    protectedFileContainer.classList.toggle("hidden", !run);
    unlockedFileContainer.classList.add("hidden");
    verifyExpiredMsg.classList.add("hidden");
    blacklistConfirmBox.classList.add("hidden");
    [relBox, clock, escrowStatusText, verifyClock].forEach((el) => el.classList.toggle("hidden", !run));
  }

  // Hai già pagato ma il server non sblocca (file cambiato, errore di rete...): finché il contratto lo permette
  // resta il rimborso; "Recupera il download" riprova il controllo.
  function showBlockedPaidUI(ageSec) {
    if (timerInterval) clearInterval(timerInterval);
    clearStream();
    payBtn.classList.add("hidden");
    recoverBox.classList.remove("hidden");
    setTimerBoxMode("blocked");
    cancelSection.classList.toggle("hidden", ageSec >= REFUND_SECONDS);
  }

  // Sblocca l'anteprima e avvia i conti alla rovescia. `ageSec` = da quanti secondi è stato pagato
  // (0 appena pagato; più alto se la pagina è stata ricaricata e si riprende un escrow ancora aperto).
  // Restituisce true se lo sblocco è riuscito.
  async function startArmoredGlassUI(escrowStatePubkeyStr, isSandbox, provider, ageSec = 0) {
    setChainLog("Verifying token lock with B*3 security vault...");
    // Prova di identità: l'acquirente firma un messaggio col suo wallet (nessun costo, nessuna transazione).
    let buyerSig = "", buyerTs = 0;
    if (!isSandbox && provider && provider.signMessage) {
      buyerTs = serverNow();
      buyerSig = await signText(provider, `BX3-unlock:${escrowStatePubkeyStr}:${buyerTs}`);
    }
    const unlockRes = await callVaultApi({
      action: "unlock",
      bx3: activeBx3Token,
      escrowState: escrowStatePubkeyStr || "",
      network: NETWORK_MODE,
      sandbox: Boolean(isSandbox),
      ts: buyerTs,
      sig: buyerSig
    });

    if (!unlockRes || !unlockRes.ok || !unlockRes.dlToken) {
      setChainLog(vaultErrorText(unlockRes, "unlock"), true);
      if (!isSandbox) showBlockedPaidUI(ageSec); // i soldi sono già nel contratto: finché si può, resta il rimborso
      return false;
    }

    // L'età dell'escrow la conosce il server (la legge dalla chain): serve ai conti alla rovescia.
    if (typeof unlockRes.ageSec === "number") ageSec = unlockRes.ageSec;
    streamToken = unlockRes.streamToken || ""; // vuoto se la finestra di anteprima è già chiusa
    activeDlToken = unlockRes.dlToken;
    unlockedRawSecretUrl = "";
    chainStatus.classList.add("hidden");
    busy = false;

    escrowState = "locked";
    payBtn.classList.add("hidden");
    recoverBox.classList.add("hidden");
    setTimerBoxMode("run");
    cancelSection.classList.remove("hidden");

    secondsLeft = Math.max(1, ESCROW_SECONDS - ageSec);
    verifySecondsLeft = Math.max(0, VERIFY_SECONDS - ageSec);
    clock.textContent = fmtClock(secondsLeft);
    clock.className = "text-2xl font-bold mono my-1.5 text-white";
    verifyClock.textContent = fmtClock(verifySecondsLeft);
    escrowStatusText.className = "text-xs mono text-amber-400";
    applyLanguage(currentLang);

    pgNow = 1;
    pgMax = 1;
    if (streamToken && verifySecondsLeft > 0) {
      await setupPreview();
    } else {
      endVerificationWindow(); // pagina ricaricata dopo la finestra di verifica: niente anteprima, solo verifica e rilascio
    }

    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      secondsLeft--;
      if (secondsLeft <= 0) {
        clearInterval(timerInterval);
        clock.textContent = "00:00";
        endVerificationWindow();
        return;
      }
      clock.textContent = fmtClock(secondsLeft);

      if (verifySecondsLeft > 0) {
        verifySecondsLeft--;
        verifyClock.textContent = fmtClock(verifySecondsLeft);

        if (verifySecondsLeft === 0) {
          endVerificationWindow();
        }
      }
    }, 1000);
    return true;
  }

  // CLICK PAY BUTTON -> INSTRUCTION 0 (init_escrow)
  payBtn.addEventListener("click", async () => {
    if (isPreviewSandboxMode) {
      await startArmoredGlassUI("", true);
      return;
    }
    if (busy) return;
    // La pagina può essere rimasta aperta a lungo: se nel frattempo il link è scaduto, niente pagamento.
    if (currentDealExp && serverNow() > currentDealExp) {
      showTamperAlertScreen("expired");
      return;
    }

    busy = true;
    payBtn.disabled = true;
    let sent = false; // la transazione è partita: da qui in poi il pagamento potrebbe essere andato a buon fine
    try {
      const { TOKEN_PROGRAM_ID } = getSolanaProgramIds();
      setChainLog("Connecting to Phantom Wallet...");
      const provider = await connectPhantom();
      if (!provider) {
        setChainLog("Opening Phantom Wallet app...");
        return;
      }

      const payerPubkey = provider.publicKey;
      const cfg = NETWORK_CONFIG[NETWORK_MODE];
      const connection = makeConnection();

      const programPubkey = new solanaWeb3.PublicKey(PROGRAM_ID);
      const recipientPubkey = new solanaWeb3.PublicKey(currentSellerWalletRaw);
      const mintPubkey = new solanaWeb3.PublicKey(cfg.mints[selectedToken]);
      const payerAta = findAssociatedTokenAddress(payerPubkey, mintPubkey);

      // Indirizzo dell'escrow: dipende da (il tuo wallet, questo file). Prima di pagare si guarda cosa c'è già.
      const escrowStateKey = await deriveEscrowKey(payerPubkey);
      const statePubkeyStr = escrowStateKey.toBase58();
      setChainLog("Checking the blockchain...");
      const acc = await readEscrowAccount(connection, escrowStateKey);

      if (acc.kind === "open") {
        // Hai già pagato e l'escrow è ancora aperto (pagina ricaricata): si riprende, senza pagare due volte.
        setChainLog(T[currentLang].rec_open);
        currentEscrowState = statePubkeyStr;
        payBtn.classList.add("hidden");
        recoverBox.classList.add("hidden");
        await startArmoredGlassUI(statePubkeyStr, false, provider, acc.ageSec);
        return;
      }
      if (acc.kind === "foreign") {
        setChainLog(T[currentLang].err_unlock, true);
        return;
      }
      if (acc.kind === "none" && acc.used && repayOkFor !== statePubkeyStr) {
        // Questo wallet ha già usato questo file (pagato e rilasciato, o annullato): meglio un avviso che un doppio pagamento.
        repayOkFor = statePubkeyStr;
        setChainLog(T[currentLang].rec_used, true);
        recoverBox.classList.remove("hidden"); // il messaggio rimanda al tasto Recupera: va mostrato
        return;
      }

      const [pdaAuthority] = solanaWeb3.PublicKey.findProgramAddressSync(
        [new TextEncoder().encode("beextree"), escrowStateKey.toBuffer()],
        programPubkey
      );

      setChainLog("Building Smart Contract PDA Vault on Solana...");
      const rentState = await connection.getMinimumBalanceForRentExemption(113);

      const netAmountUnits = BigInt(Math.round(currentNetAmountValue * 1_000_000));
      const ixData = new Uint8Array(9);
      ixData[0] = 0; // Instruction 0 = init_escrow
      new DataView(ixData.buffer).setBigUint64(1, netAmountUnits, true);

      const tx = new solanaWeb3.Transaction();
      if (acc.kind === "prefunded") {
        // Qualcuno ha mandato dei lamport a questo indirizzo prima del pagamento: "createAccount" fallirebbe
        // ("già in uso"). Si completa la rent, poi si alloca l'account e lo si assegna al nostro programma.
        const missing = Math.max(0, rentState - acc.lamports);
        if (missing > 0) {
          // Trasferimento dei SOL mancanti scritto a mano (istruzione 2 del System Program, come fa SystemProgram.transfer):
          // nel browser SystemProgram.transfer di web3.js cerca "Buffer", che qui non esiste, e si fermava con un errore.
          const transferData = new Uint8Array(12);
          const transferView = new DataView(transferData.buffer);
          transferView.setUint32(0, 2, true);
          transferView.setBigUint64(4, BigInt(missing), true);
          tx.add(new solanaWeb3.TransactionInstruction({
            programId: solanaWeb3.SystemProgram.programId,
            keys: [
              { pubkey: payerPubkey, isSigner: true, isWritable: true },
              { pubkey: escrowStateKey, isSigner: false, isWritable: true }
            ],
            data: transferData
          }));
        }
        tx.add(solanaWeb3.SystemProgram.allocate({
          accountPubkey: escrowStateKey, basePubkey: payerPubkey, seed: currentDealSeed, space: 113, programId: programPubkey
        }));
        tx.add(solanaWeb3.SystemProgram.assign({
          accountPubkey: escrowStateKey, basePubkey: payerPubkey, seed: currentDealSeed, programId: programPubkey
        }));
      } else {
        // Account dello stato a un indirizzo derivato dal file: firma solo il pagatore (nessuna chiave casuale).
        tx.add(solanaWeb3.SystemProgram.createAccountWithSeed({
          fromPubkey: payerPubkey,
          newAccountPubkey: escrowStateKey,
          basePubkey: payerPubkey,
          seed: currentDealSeed,
          lamports: rentState,
          space: 113,
          programId: programPubkey
        }));
      }
      // Vault = ATA del PDA (creazione idempotente, pagata dall'acquirente, rent restituita alla chiusura)
      const vaultAta = findAssociatedTokenAddress(pdaAuthority, mintPubkey);
      tx.add(createAtaIdempotentInstruction(payerPubkey, vaultAta, pdaAuthority, mintPubkey));
      tx.add(new solanaWeb3.TransactionInstruction({
        programId: programPubkey,
        keys: [
          { pubkey: payerPubkey, isSigner: true, isWritable: true },
          { pubkey: payerAta, isSigner: false, isWritable: true },
          { pubkey: recipientPubkey, isSigner: false, isWritable: false },
          { pubkey: escrowStateKey, isSigner: false, isWritable: true },
          { pubkey: vaultAta, isSigner: false, isWritable: true },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }
        ],
        data: ixData
      }));

      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.feePayer = payerPubkey;

      setChainLog("Approve transaction in Phantom Wallet...");
      const signed = await provider.signAndSendTransaction(tx);
      sent = true;
      setChainLog("Confirming escrow lock on Solana...");
      await confirmTx(connection, signed.signature, lastValidBlockHeight);

      currentEscrowState = statePubkeyStr;
      payBtn.classList.add("hidden");
      recoverBox.classList.add("hidden");
      await startArmoredGlassUI(statePubkeyStr, false, provider, 0);
    } catch (err) {
      console.error(err);
      if (sent) {
        // Il pagamento potrebbe essere già on-chain: "Recupera" lo ritrova senza pagare di nuovo.
        payBtn.classList.remove("hidden");
        recoverBox.classList.remove("hidden");
        setChainLog(T[currentLang].rec_sent_err, true);
      } else {
        setChainLog("Make sure Phantom is on Solana Mainnet, with a little SOL for network fees and enough " + selectedToken + ".", true);
      }
    } finally {
      busy = false;
      payBtn.disabled = false;
    }
  });

  // Fine dei 60s: rimborso disabilitato e streaming chiuso. Il download NON si sblocca qui:
  // si sblocca solo dopo il rilascio on-chain (revealDownload).
  function endVerificationWindow() {
    cancelSection.classList.add("hidden");
    blacklistConfirmBox.classList.add("hidden");
    protectedFileContainer.classList.add("hidden");
    clearStream();
    verifyExpiredMsg.classList.remove("hidden");
  }

  // Mostra il download. Il link è del nostro server (mai quello di Drive) e vale pochi minuti.
  function showDownload(res) {
    unlockedRawSecretUrl = res.downloadUrl;
    payBtn.classList.add("hidden");
    recoverBox.classList.add("hidden");
    setTimerBoxMode("run");
    endVerificationWindow();
    verifyExpiredMsg.classList.add("hidden");
    unlockedFileContainer.classList.remove("hidden");
    unlockedSecretLink.href = res.downloadUrl;
    unlockedRawUrl.href = res.downloadUrl;
    unlockedRawUrl.textContent = res.fileName || "file";
    triggerInstantAutoDownload(res.downloadUrl);
  }

  // Chiede al server il file originale: lo consegna solo se il rilascio è confermato on-chain
  // e il file è ancora quello impegnato dal venditore.
  async function revealDownload(signature) {
    if (!activeDlToken) {
      setChainLog(T[currentLang].err_session, true);
      recoverBox.classList.remove("hidden");
      return false;
    }
    const res = await callVaultApi({ action: "download", dlToken: activeDlToken, signature: signature || "" });
    if (!res || !res.ok || !res.downloadUrl) {
      setChainLog(vaultErrorText(res, "download"), true);
      return false;
    }
    showDownload(res);
    return true;
  }

  function markCompleted() {
    if (timerInterval) clearInterval(timerInterval);
    escrowState = "completed";
    clock.textContent = "00:00";
    clock.className = "text-2xl font-bold mono my-1.5 text-emerald-400";
    escrowStatusText.textContent = T[currentLang].b_status_released;
    escrowStatusText.className = "text-xs mono text-emerald-400 font-bold";
    relBtn.textContent = T[currentLang].b_btn_completed;
    relBtn.className = "w-full bg-zinc-900 border border-emerald-500 text-emerald-400 font-bold py-2.5 text-xs mono uppercase cursor-default";
    relBtn.disabled = true;
  }

  // CLICK CONFIRM & RELEASE -> INSTRUCTION 1 (release_tokens)
  relBtn.addEventListener("click", async () => {
    if (busy) return;

    // Rilascio già confermato in precedenza ma download non ancora sbloccato: riprova solo quello.
    if (releasedSig) {
      busy = true;
      relBtn.disabled = true;
      try {
        if (await revealDownload(releasedSig)) {
          markCompleted();
          releasedSig = "";
        }
      } finally {
        busy = false;
        if (escrowState !== "completed") relBtn.disabled = false;
      }
      return;
    }

    if (!currentEscrowState) {
      if (isPreviewSandboxMode && (await revealDownload(""))) markCompleted();
      return;
    }

    busy = true;
    relBtn.disabled = true;
    try {
      // 1) Controllo FRESCO del file: se il venditore lo ha cambiato dopo il tuo pagamento, NON si rilascia.
      if (!activeDlToken) {
        setChainLog(T[currentLang].err_session, true);
        recoverBox.classList.remove("hidden");
        return;
      }
      setChainLog("Checking the file is unchanged before releasing the payment...");
      const chk = await callVaultApi({ action: "verify", dlToken: activeDlToken });
      if (!chk || !chk.ok) {
        setChainLog(vaultErrorText(chk, "release"), true);
        return;
      }

      // 2) Rilascio on-chain
      const { TOKEN_PROGRAM_ID } = getSolanaProgramIds();
      setChainLog("Releasing tokens on-chain...");
      const provider = await connectPhantom();
      if (!provider) return;

      const payerPubkey = provider.publicKey;
      const cfg = NETWORK_CONFIG[NETWORK_MODE];
      const connection = makeConnection();

      const programPubkey = new solanaWeb3.PublicKey(PROGRAM_ID);
      const escrowStatePubkey = new solanaWeb3.PublicKey(currentEscrowState);
      const recipientPubkey = new solanaWeb3.PublicKey(currentSellerWalletRaw);
      const protocolPubkey = new solanaWeb3.PublicKey(PROTOCOL_FEE_WALLET);
      const mintPubkey = new solanaWeb3.PublicKey(cfg.mints[selectedToken]);

      const recipientAta = findAssociatedTokenAddress(recipientPubkey, mintPubkey);
      const protocolAta = findAssociatedTokenAddress(protocolPubkey, mintPubkey);

      const pdaAuthority = deriveEscrowPda(escrowStatePubkey);
      const escrowVaultPubkey = findAssociatedTokenAddress(pdaAuthority, mintPubkey);

      const tx = new solanaWeb3.Transaction();
      tx.add(createAtaIdempotentInstruction(payerPubkey, recipientAta, recipientPubkey, mintPubkey));
      tx.add(createAtaIdempotentInstruction(payerPubkey, protocolAta, protocolPubkey, mintPubkey));
      tx.add(new solanaWeb3.TransactionInstruction({
        programId: programPubkey,
        keys: [
          { pubkey: payerPubkey, isSigner: true, isWritable: true },
          { pubkey: payerPubkey, isSigner: false, isWritable: true },
          { pubkey: escrowStatePubkey, isSigner: false, isWritable: true },
          { pubkey: escrowVaultPubkey, isSigner: false, isWritable: true },
          { pubkey: recipientAta, isSigner: false, isWritable: true },
          { pubkey: protocolAta, isSigner: false, isWritable: true },
          { pubkey: pdaAuthority, isSigner: false, isWritable: false },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }
        ],
        data: new Uint8Array([1])
      }));

      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.feePayer = payerPubkey;

      const signed = await provider.signAndSendTransaction(tx);
      await confirmTx(connection, signed.signature, lastValidBlockHeight);

      releasedSig = signed.signature;
      currentEscrowState = ""; // l'escrow è chiuso: non c'è più nulla da rimborsare
      cancelSection.classList.add("hidden");
      blacklistConfirmBox.classList.add("hidden");
      setChainLog("Release confirmed on Solana. Unlocking download...");
      if (await revealDownload(releasedSig)) {
        markCompleted();
        releasedSig = "";
        setChainLog("Escrow settled on Solana! Rent SOL returned.");
      }
    } catch (err) {
      console.error(err);
      setChainLog("Release error: " + (err.message || "Retry confirmation."), true);
    } finally {
      busy = false;
      if (escrowState !== "completed") relBtn.disabled = false;
    }
  });

  // "Hai già pagato? Recupera il download": stesso wallet, nessun nuovo pagamento.
  //  - escrow ancora aperto -> si riprende (anteprima se è presto, poi verifica e rilascio);
  //  - già rilasciato -> il server controlla la cronologia on-chain e, se il wallet ha davvero pagato, consegna il file.
  recoverBtn.addEventListener("click", async () => {
    if (busy || isPreviewSandboxMode) return;
    busy = true;
    recoverBtn.disabled = true;
    try {
      setChainLog("Connecting to Phantom Wallet...");
      const provider = await connectPhantom();
      if (!provider) return;

      const connection = makeConnection();
      const stateKey = await deriveEscrowKey(provider.publicKey);
      const stateStr = stateKey.toBase58();

      setChainLog("Checking the blockchain...");
      const acc = await readEscrowAccount(connection, stateKey);
      if (acc.kind === "open") {
        setChainLog(T[currentLang].rec_open);
        currentEscrowState = stateStr;
        payBtn.classList.add("hidden");
        recoverBox.classList.add("hidden");
        await startArmoredGlassUI(stateStr, false, provider, acc.ageSec);
        return;
      }

      const ts = serverNow();
      const sig = await signText(provider, `BX3-recover:${stateStr}:${ts}`);
      const res = await callVaultApi({
        action: "download",
        bx3: activeBx3Token,
        buyer: provider.publicKey.toBase58(),
        ts: ts,
        sig: sig
      });
      if (!res || !res.ok || !res.downloadUrl) {
        setChainLog(vaultErrorText(res, "recover"), true);
        return;
      }
      showDownload(res);
      markCompleted();
      setChainLog("Payment found on Solana. Your download is ready.");
    } catch (err) {
      console.error(err);
      setChainLog(T[currentLang].err_temp, true);
    } finally {
      busy = false;
      recoverBtn.disabled = false;
    }
  });

  blacklistBtn.addEventListener("click", () => {
    blacklistConfirmBox.classList.toggle("hidden");
  });

  cancelBlBtn.addEventListener("click", () => {
    blacklistConfirmBox.classList.add("hidden");
  });

  // CLICK CONFIRM REFUND -> INSTRUCTION 2 (cancel_escrow)
  confirmBlBtn.addEventListener("click", async () => {
    const stateAddr = currentEscrowState;

    if (!stateAddr) {
      if (!isPreviewSandboxMode) return; // nessun escrow aperto in questa pagina: non c'è nulla da rimborsare
      if (timerInterval) clearInterval(timerInterval);
      clearStream();
      blacklistConfirmBox.classList.add("hidden");
      alert(T[currentLang].b_refund_alert);
      window.location.reload();
      return;
    }

    try {
      const { TOKEN_PROGRAM_ID } = getSolanaProgramIds();
      setChainLog("Processing immediate on-chain refund (price minus 0.01 fee)...");
      const provider = await connectPhantom();
      if (!provider) return;

      const payerPubkey = provider.publicKey;
      const cfg = NETWORK_CONFIG[NETWORK_MODE];
      const connection = makeConnection();

      const programPubkey = new solanaWeb3.PublicKey(PROGRAM_ID);
      const escrowStatePubkey = new solanaWeb3.PublicKey(stateAddr);
      const mintPubkey = new solanaWeb3.PublicKey(cfg.mints[selectedToken]);
      const payerAta = findAssociatedTokenAddress(payerPubkey, mintPubkey);
      const protocolPubkey = new solanaWeb3.PublicKey(PROTOCOL_FEE_WALLET);
      const protocolAta = findAssociatedTokenAddress(protocolPubkey, mintPubkey);

      const pdaAuthority = deriveEscrowPda(escrowStatePubkey);
      const escrowVaultPubkey = findAssociatedTokenAddress(pdaAuthority, mintPubkey);

      const tx = new solanaWeb3.Transaction();
      tx.add(createAtaIdempotentInstruction(payerPubkey, protocolAta, protocolPubkey, mintPubkey));
      tx.add(
        new solanaWeb3.TransactionInstruction({
          programId: programPubkey,
          keys: [
            { pubkey: payerPubkey, isSigner: true, isWritable: true },
            { pubkey: escrowStatePubkey, isSigner: false, isWritable: true },
            { pubkey: escrowVaultPubkey, isSigner: false, isWritable: true },
            { pubkey: payerAta, isSigner: false, isWritable: true },
            { pubkey: pdaAuthority, isSigner: false, isWritable: false },
            { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
            { pubkey: protocolAta, isSigner: false, isWritable: true }
          ],
          data: new Uint8Array([2])
        })
      );

      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.feePayer = payerPubkey;

      const signed = await provider.signAndSendTransaction(tx);
      await confirmTx(connection, signed.signature, lastValidBlockHeight);

      currentEscrowState = "";

      if (timerInterval) clearInterval(timerInterval);
      clearStream();
      blacklistConfirmBox.classList.add("hidden");
      alert(T[currentLang].b_refund_alert);
      window.location.reload();
    } catch (err) {
      console.error(err);
      setChainLog("Refund error: " + (err.message || "60s window expired."), true);
    }
  });

  // ============================================================================
  // AREA VENDITORE: incassa gli escrow a tuo favore dopo i 15 minuti (istruzione 1, permissionless)
  // ============================================================================
  (function () {
    const L = {
      it: { title: "Venditore: i miei incassi", help: "Se un acquirente ha pagato ma non ha confermato, puoi incassare dopo il blocco di 15 minuti.", load: "Collega il wallet e controlla", none: "Nessun incasso in sospeso.", wait: "Disponibile tra", claim: "Incassa", busy: "Incasso in corso...", done: "Incassato! Controlla il tuo wallet.", err: "Errore: ", conn: "Connessione al wallet..." },
      en: { title: "Seller: my payouts", help: "If a buyer paid but did not confirm, you can collect after the 15-minute lock.", load: "Connect wallet and check", none: "No pending payouts.", wait: "Available in", claim: "Collect", busy: "Collecting...", done: "Collected! Check your wallet.", err: "Error: ", conn: "Connecting wallet..." }
    };
    const tx = () => L[currentLang === "it" ? "it" : "en"];
    const el = (id) => document.getElementById(id);

    function refreshLabels() {
      el("claim-title").textContent = tx().title;
      el("claim-help").textContent = tx().help;
      el("claim-load").textContent = tx().load;
    }
    refreshLabels();
    const _apply = window.applyLanguage || applyLanguage;
    applyLanguage = function (lang) { _apply(lang); refreshLabels(); };

    const log = (m) => { el("claim-log").textContent = m; };

    async function loadClaims() {
      const list = el("claim-list");
      list.innerHTML = "";
      try {
        log(tx().conn);
        const provider = await connectPhantom();
        if (!provider) return;
        const cfg = NETWORK_CONFIG[NETWORK_MODE];
        const connection = makeConnection();
        const programPubkey = new solanaWeb3.PublicKey(PROGRAM_ID);
        const me = provider.publicKey;
        const accs = await connection.getProgramAccounts(programPubkey, {
          filters: [
            { dataSize: 113 },
            { memcmp: { offset: 33, bytes: me.toBase58() } }
          ]
        });
        const mintName = {};
        Object.keys(cfg.mints).forEach((k) => (mintName[cfg.mints[k]] = k));
        const rows = [];
        for (const a of accs) {
          const d = a.account.data;
          if (d[0] !== 1) continue;
          const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
          const mint = new solanaWeb3.PublicKey(d.slice(65, 97));
          rows.push({
            state: a.pubkey,
            payer: new solanaWeb3.PublicKey(d.slice(1, 33)),
            mint,
            token: mintName[mint.toBase58()] || "?",
            amount: Number(dv.getBigUint64(97, true)) / 1e6,
            unlock: Number(dv.getBigInt64(105, true))
          });
        }
        log("");
        if (!rows.length) { log(tx().none); return; }
        rows.forEach((r) => {
          const box = document.createElement("div");
          box.className = "border border-zinc-800 p-2 text-[11px] mono flex items-center justify-between gap-2";
          const info = document.createElement("span");
          info.textContent = r.amount.toFixed(2) + " " + r.token;
          const btn = document.createElement("button");
          btn.className = "border border-emerald-500 text-emerald-400 px-2 py-1 uppercase";
          const tick = () => {
            const left = r.unlock - Math.floor(Date.now() / 1000);
            if (left > 0) {
              btn.disabled = true;
              btn.className = "border border-zinc-700 text-zinc-500 px-2 py-1";
              btn.textContent = tx().wait + " " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
              setTimeout(tick, 1000);
            } else {
              btn.disabled = false;
              btn.className = "border border-emerald-500 text-emerald-400 px-2 py-1 uppercase";
              btn.textContent = tx().claim;
            }
          };
          tick();
          btn.addEventListener("click", () => claim(provider, connection, r, btn));
          box.appendChild(info);
          box.appendChild(btn);
          list.appendChild(box);
        });
      } catch (err) {
        console.error(err);
        log(tx().err + (err.message || ""));
      }
    }

    async function claim(provider, connection, r, btn) {
      try {
        btn.disabled = true;
        log(tx().busy);
        const { TOKEN_PROGRAM_ID } = getSolanaProgramIds();
        const programPubkey = new solanaWeb3.PublicKey(PROGRAM_ID);
        const me = provider.publicKey;
        const protocolPubkey = new solanaWeb3.PublicKey(PROTOCOL_FEE_WALLET);
        const pda = deriveEscrowPda(r.state);
        const vault = findAssociatedTokenAddress(pda, r.mint);
        const sellerAta = findAssociatedTokenAddress(me, r.mint);
        const protocolAta = findAssociatedTokenAddress(protocolPubkey, r.mint);

        const t = new solanaWeb3.Transaction();
        t.add(createAtaIdempotentInstruction(me, sellerAta, me, r.mint));
        t.add(createAtaIdempotentInstruction(me, protocolAta, protocolPubkey, r.mint));
        t.add(new solanaWeb3.TransactionInstruction({
          programId: programPubkey,
          keys: [
            { pubkey: me, isSigner: true, isWritable: true },
            { pubkey: r.payer, isSigner: false, isWritable: true },
            { pubkey: r.state, isSigner: false, isWritable: true },
            { pubkey: vault, isSigner: false, isWritable: true },
            { pubkey: sellerAta, isSigner: false, isWritable: true },
            { pubkey: protocolAta, isSigner: false, isWritable: true },
            { pubkey: pda, isSigner: false, isWritable: false },
            { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }
          ],
          data: new Uint8Array([1])
        }));
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
        t.recentBlockhash = blockhash;
        t.feePayer = me;
        const signed = await provider.signAndSendTransaction(t);
        await confirmTx(connection, signed.signature, lastValidBlockHeight);
        log(tx().done);
        btn.parentElement.remove();
      } catch (err) {
        console.error(err);
        btn.disabled = false;
        log(tx().err + (err.message || ""));
      }
    }

    el("claim-load").addEventListener("click", loadClaims);
  })();

  // Footer: versione e rete (si aggiorna da solo quando NETWORK_MODE passa a "mainnet")
  (function () {
    const f = document.getElementById("footer-ver");
    if (f) f.textContent = "BEEXTREE • " + APP_VERSION + " • " + (NETWORK_MODE === "mainnet" ? "MAINNET" : "DEVNET");
  })();

  // Menù "validità del link": le durate sono scritte nella lingua dell'utente (Intl), senza tradurle a mano.
  function renderTtlOptions() {
    const sel = document.getElementById("link-ttl");
    if (!sel) return;
    const keep = sel.value || "604800";
    const nf = (n, unit) => {
      try {
        return new Intl.NumberFormat(currentLang, { style: "unit", unit: unit, unitDisplay: "long" }).format(n);
      } catch (e) {
        return n + " " + unit;
      }
    };
    const opts = [
      ["3600", nf(1, "hour")],
      ["86400", nf(24, "hour")],
      ["604800", nf(7, "day")],
      ["2592000", nf(30, "day")],
      ["0", T[currentLang].ttl_never]
    ];
    sel.textContent = "";
    opts.forEach(function (o) {
      const el = document.createElement("option");
      el.value = o[0];
      el.textContent = o[1];
      sel.appendChild(el);
    });
    sel.value = keep;
  }
  renderTtlOptions();
  (function () {
    const prevApply = applyLanguage;
    applyLanguage = function (lang) {
      prevApply(lang);
      renderTtlOptions();
      renderValidity(currentDealExp);
    };
  })();

  // ===========================================================================
  // v27: UN SOLO PASSAGGIO
  // Venditore: link Drive, prezzo, durata, casella delle condizioni, un pulsante. Il wallet è quello che firma.
  // Da telefono fuori da Phantom: i dati si salvano cifrati mentre si compila (bozza AWS, sostituita a ogni modifica)
  // e il pulsante è un vero link a Phantom: un tocco, Phantom si apre col modulo pieno e la firma parte da sola.
  // Compratore da telefono: "Blocca fondi" apre Phantom e il pagamento parte da solo (codice usa-e-getta, 15 minuti).
  // ===========================================================================
  const V27 = {
    en: {"opt_more": "More options (optional)", "desc_hint": "Optional: if empty we use the file name.", "terms_points": "Read the key points of the terms", "err_need": "Enter the Google Drive link of the file and the price.", "err_terms": "Tick “I have read and accept the terms” to continue.", "go_wait": "One moment: saving your details for Phantom…", "go_ready": "Ready: tap the button again to open Phantom.", "go_fail": "Could not save your details: check your connection and try again.", "auto_sign": "✓ Details recovered: confirm in Phantom (connect the wallet and sign, it is free).", "auto_pay": "Confirm the payment in the Phantom window.", "share": "Send on WhatsApp", "share_any": "Share the link", "payout": "Payout to:", "wallet_auto": "The wallet that receives the money is the one you sign with in Phantom."},
    it: {"opt_more": "Altre opzioni (facoltative)", "desc_hint": "Facoltativa: se la lasci vuota usiamo il nome del file.", "terms_points": "Leggi i punti principali delle condizioni", "err_need": "Inserisci il link del file su Google Drive e il prezzo.", "err_terms": "Spunta «Ho letto e accetto le condizioni» per continuare.", "go_wait": "Un attimo: salvo i dati per Phantom…", "go_ready": "Pronto: tocca di nuovo il pulsante per aprire Phantom.", "go_fail": "Non riesco a salvare i dati: controlla la connessione e riprova.", "auto_sign": "✓ Dati recuperati: conferma in Phantom (collega il wallet e firma, è gratis).", "auto_pay": "Conferma il pagamento nella finestra di Phantom.", "share": "Invia su WhatsApp", "share_any": "Condividi il link", "payout": "Incasso su:", "wallet_auto": "Il wallet che riceve i soldi è quello con cui firmi in Phantom."},
    es: {"opt_more": "Más opciones (opcionales)", "desc_hint": "Opcional: si la dejas vacía usamos el nombre del archivo.", "terms_points": "Lee los puntos principales de las condiciones", "err_need": "Introduce el enlace de Google Drive del archivo y el precio.", "err_terms": "Marca «He leído y acepto las condiciones» para continuar.", "go_wait": "Un momento: guardando tus datos para Phantom…", "go_ready": "Listo: toca de nuevo el botón para abrir Phantom.", "go_fail": "No se pudieron guardar los datos: revisa la conexión e inténtalo de nuevo.", "auto_sign": "✓ Datos recuperados: confirma en Phantom (conecta la wallet y firma, es gratis).", "auto_pay": "Confirma el pago en la ventana de Phantom.", "share": "Enviar por WhatsApp", "share_any": "Compartir el enlace", "payout": "Cobro en:", "wallet_auto": "La wallet que recibe el dinero es con la que firmas en Phantom."},
    fr: {"opt_more": "Plus d'options (facultatives)", "desc_hint": "Facultative : si elle est vide, nous utilisons le nom du fichier.", "terms_points": "Lire les points principaux des conditions", "err_need": "Saisissez le lien Google Drive du fichier et le prix.", "err_terms": "Cochez « J'ai lu et j'accepte les conditions » pour continuer.", "go_wait": "Un instant : enregistrement de vos données pour Phantom…", "go_ready": "Prêt : touchez à nouveau le bouton pour ouvrir Phantom.", "go_fail": "Impossible d'enregistrer vos données : vérifiez la connexion et réessayez.", "auto_sign": "✓ Données récupérées : confirmez dans Phantom (connectez le wallet et signez, c'est gratuit).", "auto_pay": "Confirmez le paiement dans la fenêtre de Phantom.", "share": "Envoyer sur WhatsApp", "share_any": "Partager le lien", "payout": "Paiement sur :", "wallet_auto": "Le wallet qui reçoit l'argent est celui avec lequel vous signez dans Phantom."},
    de: {"opt_more": "Weitere Optionen (freiwillig)", "desc_hint": "Freiwillig: Wenn leer, verwenden wir den Dateinamen.", "terms_points": "Die wichtigsten Punkte der Bedingungen lesen", "err_need": "Gib den Google-Drive-Link der Datei und den Preis ein.", "err_terms": "Setze den Haken bei „Ich habe die Bedingungen gelesen und akzeptiere sie“, um fortzufahren.", "go_wait": "Einen Moment: deine Daten werden für Phantom gespeichert…", "go_ready": "Bereit: Tippe erneut auf den Button, um Phantom zu öffnen.", "go_fail": "Daten konnten nicht gespeichert werden: Prüfe die Verbindung und versuche es erneut.", "auto_sign": "✓ Daten wiederhergestellt: Bestätige in Phantom (Wallet verbinden und signieren, kostenlos).", "auto_pay": "Bestätige die Zahlung im Phantom-Fenster.", "share": "Per WhatsApp senden", "share_any": "Link teilen", "payout": "Auszahlung an:", "wallet_auto": "Das Wallet, das das Geld erhält, ist das, mit dem du in Phantom signierst."},
    pt: {"opt_more": "Mais opções (opcionais)", "desc_hint": "Opcional: se ficar vazia, usamos o nome do arquivo.", "terms_points": "Leia os pontos principais das condições", "err_need": "Insira o link do Google Drive do arquivo e o preço.", "err_terms": "Marque “Li e aceito as condições” para continuar.", "go_wait": "Um momento: salvando seus dados para o Phantom…", "go_ready": "Pronto: toque de novo no botão para abrir o Phantom.", "go_fail": "Não foi possível salvar os dados: verifique a conexão e tente de novo.", "auto_sign": "✓ Dados recuperados: confirme no Phantom (conecte a carteira e assine, é grátis).", "auto_pay": "Confirme o pagamento na janela do Phantom.", "share": "Enviar pelo WhatsApp", "share_any": "Compartilhar o link", "payout": "Recebimento em:", "wallet_auto": "A carteira que recebe o dinheiro é aquela com que você assina no Phantom."},
    ru: {"opt_more": "Дополнительные параметры (необязательно)", "desc_hint": "Необязательно: если оставить пустым, используем имя файла.", "terms_points": "Прочитать основные пункты условий", "err_need": "Укажите ссылку Google Drive на файл и цену.", "err_terms": "Отметьте «Я прочитал(а) и принимаю условия», чтобы продолжить.", "go_wait": "Секунду: сохраняем данные для Phantom…", "go_ready": "Готово: нажмите кнопку ещё раз, чтобы открыть Phantom.", "go_fail": "Не удалось сохранить данные: проверьте подключение и попробуйте снова.", "auto_sign": "✓ Данные восстановлены: подтвердите в Phantom (подключите кошелёк и подпишите, бесплатно).", "auto_pay": "Подтвердите платёж в окне Phantom.", "share": "Отправить в WhatsApp", "share_any": "Поделиться ссылкой", "payout": "Выплата на:", "wallet_auto": "Деньги получает кошелёк, которым вы подписываете в Phantom."},
    zh: {"opt_more": "更多选项（可选）", "desc_hint": "可选：留空则使用文件名。", "terms_points": "阅读条款要点", "err_need": "请输入文件的 Google Drive 链接和价格。", "err_terms": "请勾选“我已阅读并接受条款”以继续。", "go_wait": "请稍候：正在为 Phantom 保存数据…", "go_ready": "已就绪：再次点击按钮打开 Phantom。", "go_fail": "无法保存数据：请检查网络后重试。", "auto_sign": "✓ 数据已恢复：请在 Phantom 中确认（连接钱包并签名，免费）。", "auto_pay": "请在 Phantom 窗口中确认付款。", "share": "通过 WhatsApp 发送", "share_any": "分享链接", "payout": "收款钱包：", "wallet_auto": "收款钱包就是你在 Phantom 中签名所用的钱包。"},
    ja: {"opt_more": "その他のオプション（任意）", "desc_hint": "任意：空欄の場合はファイル名を使います。", "terms_points": "利用条件の要点を読む", "err_need": "ファイルの Google ドライブのリンクと価格を入力してください。", "err_terms": "続けるには「利用条件を読み、同意します」にチェックしてください。", "go_wait": "少々お待ちください：Phantom 用にデータを保存しています…", "go_ready": "準備完了：もう一度ボタンを押して Phantom を開いてください。", "go_fail": "データを保存できませんでした：接続を確認して再試行してください。", "auto_sign": "✓ データを復元しました：Phantom で確認してください（ウォレットを接続して署名、無料）。", "auto_pay": "Phantom のウィンドウで支払いを確認してください。", "share": "WhatsApp で送る", "share_any": "リンクを共有", "payout": "受取先：", "wallet_auto": "代金を受け取るウォレットは、Phantom で署名するウォレットです。"},
    ar: {"opt_more": "خيارات إضافية (اختيارية)", "desc_hint": "اختياري: إذا تركته فارغاً نستخدم اسم الملف.", "terms_points": "اقرأ أهم بنود الشروط", "err_need": "أدخل رابط الملف على Google Drive والسعر.", "err_terms": "ضع علامة على «قرأت الشروط وأوافق عليها» للمتابعة.", "go_wait": "لحظة: جارٍ حفظ بياناتك لـ Phantom…", "go_ready": "جاهز: اضغط الزر مرة أخرى لفتح Phantom.", "go_fail": "تعذّر حفظ البيانات: تحقق من الاتصال وحاول مرة أخرى.", "auto_sign": "✓ تمت استعادة البيانات: أكّد في Phantom (اربط المحفظة ووقّع، مجاناً).", "auto_pay": "أكّد الدفع في نافذة Phantom.", "share": "إرسال عبر WhatsApp", "share_any": "مشاركة الرابط", "payout": "الاستلام على:", "wallet_auto": "المحفظة التي تستلم المال هي التي توقّع بها في Phantom."}
  };

  function isMobileNoPhantom() {
    const prov = (window.phantom && window.phantom.solana) ? window.phantom.solana : window.solana;
    if (prov && prov.isPhantom) return false;
    const ua = navigator.userAgent || "";
    return (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1) || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  }
  const deepLinkFor = (u) => "https://phantom.app/ul/browse/" + encodeURIComponent(u) + "?ref=" + encodeURIComponent(window.location.origin);

  // Cifra obj nel browser (chiave nuova, che non lascia mai il telefono se non nel link per Phantom) e lo salva su AWS.
  async function saveBlob(obj, replaceId) {
    const c = window.crypto;
    if (!(c && c.subtle && c.getRandomValues)) throw new Error("no crypto");
    const key = c.getRandomValues(new Uint8Array(32));
    const iv = c.getRandomValues(new Uint8Array(12));
    const k = await c.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
    const ct = await c.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    const body = { iv: b64uEnc(iv), ct: b64uEnc(ct) };
    if (replaceId) body.replace = replaceId;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let r = null;
    try {
      const resp = await fetch("/api/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: ctrl.signal });
      r = await resp.json();
    } finally {
      clearTimeout(timer);
    }
    if (!r || !r.ok || typeof r.id !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(r.id)) throw new Error("not saved");
    return { id: r.id, key: b64uEnc(key) };
  }

  // ---------------------------------------------------------------- modulo del venditore, più semplice
  function simplifySellerForm() {
    const walletBlock = sellerWallet.parentElement;
    const tokenBlock = btnEurc.parentElement && btnEurc.parentElement.parentElement;
    const amountBlock = netAmount.parentElement;
    const descBlock = itemDesc.parentElement;
    const grid = amountBlock && amountBlock.parentElement;
    const previewBlock = previewLink.parentElement;
    const secretBlock = secretLink.parentElement;
    const fullLabel = document.getElementById("full-preview").closest("label");
    const ttlBlock = document.getElementById("link-ttl").parentElement;
    const host = secretBlock && secretBlock.parentElement;
    if (!host || !walletBlock || !tokenBlock || !grid || !fullLabel || !ttlBlock || host.contains(document.getElementById("opt-box"))) return;
    walletBlock.style.display = "none";

    const opt = document.createElement("details");
    opt.id = "opt-box";
    opt.style.cssText = "border:1px solid #27272a;padding:10px 12px;";
    const sum = document.createElement("summary");
    sum.id = "opt-sum";
    sum.style.cssText = "cursor:pointer;font-size:11px;color:#a1a1aa;font-family:ui-monospace,monospace;";
    opt.appendChild(sum);
    const inner = document.createElement("div");
    inner.className = "space-y-3";
    inner.style.marginTop = "10px";
    const hint = document.createElement("span");
    hint.id = "desc-hint";
    hint.className = "text-[10px] text-zinc-500 mt-1 block";
    descBlock.appendChild(hint);
    inner.appendChild(descBlock);
    inner.appendChild(previewBlock);
    inner.appendChild(fullLabel);
    opt.appendChild(inner);

    const terms = document.createElement("div");
    terms.id = "terms-inline";
    terms.style.cssText = "border:1px solid #27272a;padding:10px 12px;";
    const list = termsModal.querySelector("ul");
    if (list) {
      const det = document.createElement("details");
      det.style.marginBottom = "8px";
      const s2 = document.createElement("summary");
      s2.id = "terms-sum";
      s2.style.cssText = "cursor:pointer;font-size:11px;color:#a1a1aa;font-family:ui-monospace,monospace;";
      det.appendChild(s2);
      list.style.marginTop = "8px";
      det.appendChild(list);
      terms.appendChild(det);
    }
    const links = document.getElementById("terms-link-full").parentElement;
    if (links) terms.appendChild(links);
    const checkLabel = termsCheck.closest("label");
    if (checkLabel) {
      checkLabel.style.marginBottom = "0";
      terms.appendChild(checkLabel);
    }
    const info = document.createElement("div");
    info.id = "wallet-auto";
    info.className = "text-[10px] mono text-zinc-500";

    [secretBlock, tokenBlock, amountBlock, ttlBlock, opt, terms, info].forEach((el) => host.insertBefore(el, sellerError));
    host.insertBefore(termsError, genBtn);
    host.insertBefore(termsWait, genBtn);
    if (!grid.children.length) grid.remove();
    genBtn.setAttribute("data-t", "terms_sign");
    sellerError.removeAttribute("data-t"); // il testo lo scrive showSellerMsg
  }

  function tidySellerForm() {
    const V = V27[currentLang] || V27.en;
    ["lbl_amount", "lbl_desc", "lbl_preview", "lbl_secret"].forEach((k) => {
      const el = document.querySelector('label[data-t="' + k + '"]');
      if (el) el.textContent = el.textContent.replace(/^\s*\d+\.\s*/, "");
    });
    const set = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    set("opt-sum", V.opt_more);
    set("desc-hint", V.desc_hint);
    set("terms-sum", V.terms_points);
    set("wallet-auto", V.wallet_auto);
    const l = currentLang === "it" ? "it" : "en";
    document.getElementById("terms-link-full").setAttribute("href", "/legal/?lang=" + l + "#terms");
    document.getElementById("terms-link-privacy").setAttribute("href", "/legal/?lang=" + l + "#privacy");
  }

  // ---------------------------------------------------------------- telefono: un tocco e si apre Phantom
  let sellerGo = null;
  let draftId = "";
  let draftTimer = 0;
  let draftSeq = 0;
  let draftReady = false;
  let goPending = false;

  function setGoReady(ok) {
    draftReady = ok;
    if (!sellerGo) return;
    sellerGo.style.opacity = ok ? "" : ".55";
    if (!ok) sellerGo.setAttribute("href", "#");
  }

  function scheduleDraft(ms) {
    if (!sellerGo) return;
    setGoReady(false);
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveSellerDraft, ms);
  }

  async function saveSellerDraft() {
    const r = sellerFields();
    if (r.err) return; // modulo incompleto: il pulsante aspetta
    const d = collectDraft();
    if (!d) return;
    d.go = "sign";
    d.accepted = true;
    const seq = ++draftSeq;
    try {
      const res = await saveBlob(d, draftId);
      if (seq !== draftSeq) return; // nel frattempo è cambiato qualcosa: vale il salvataggio successivo
      draftId = res.id;
      sellerGo.setAttribute("href", deepLinkFor(window.location.origin + "/#bx3d=" + res.id + "." + res.key));
      setGoReady(true);
      if (goPending) showSellerMsg("go_ready", true);
      else sellerError.classList.add("hidden");
      goPending = false;
    } catch (e) {
      if (seq === draftSeq) showSellerMsg("go_fail");
    }
  }

  function setupSellerGo() {
    if (sellerGo || !isMobileNoPhantom()) return;
    sellerGo = document.createElement("a");
    sellerGo.id = "seller-go";
    sellerGo.className = genBtn.className;
    sellerGo.setAttribute("data-t", "terms_sign");
    sellerGo.textContent = genBtn.textContent;
    sellerGo.style.display = "block";
    sellerGo.style.textAlign = "center";
    sellerGo.style.textDecoration = "none";
    genBtn.insertAdjacentElement("afterend", sellerGo);
    genBtn.style.display = "none";
    sellerGo.addEventListener("click", (e) => {
      if (draftReady) return; // link pronto: il telefono passa all'app Phantom
      e.preventDefault();
      const r = sellerFields();
      if (r.err) {
        showSellerMsg(r.err);
        return;
      }
      goPending = true;
      showSellerMsg("go_wait", true);
      scheduleDraft(0);
    });
    const form = secretLink.closest(".space-y-3") || document.body;
    form.addEventListener("input", () => scheduleDraft(700));
    form.addEventListener("change", () => scheduleDraft(300));
    btnEurc.addEventListener("click", () => scheduleDraft(300));
    btnUsdc.addEventListener("click", () => scheduleDraft(300));
    termsCheck.addEventListener("change", () => scheduleDraft(0));
    setGoReady(false);
  }

  // ---------------------------------------------------------------- compratore: "Blocca fondi" con un tocco
  let buyerGo = null;
  async function setupBuyerGo(dealId) {
    if (buyerGo || !isMobileNoPhantom()) return;
    buyerGo = document.createElement("a");
    buyerGo.id = "buyer-go";
    buyerGo.className = payBtn.className;
    buyerGo.setAttribute("data-t", "b_btn_pay");
    buyerGo.textContent = payBtn.textContent;
    buyerGo.setAttribute("href", "#");
    buyerGo.style.cssText = "display:block;text-align:center;text-decoration:none;opacity:.55;";
    payBtn.insertAdjacentElement("afterend", buyerGo);
    payBtn.style.display = "none";
    let ready = false;
    buyerGo.addEventListener("click", (e) => {
      if (ready) return;
      e.preventDefault();
      setChainLog((V27[currentLang] || V27.en).go_wait);
    });
    const base = window.location.href.split("#")[0];
    try {
      const res = await saveBlob({ v: 1, go: "lock", deal: dealId, t: Date.now() }, "");
      buyerGo.setAttribute("href", deepLinkFor(base + "#bx3i=" + res.id + "." + res.key));
    } catch (e) {
      buyerGo.setAttribute("href", deepLinkFor(base)); // senza codice: si apre Phantom sulla stessa pagina, si preme lì
    }
    ready = true;
    buyerGo.style.opacity = "";
  }

  // Nel browser di Phantom: il compratore arriva da "Blocca fondi" -> il pagamento parte da solo.
  async function restoreIntent(booted) {
    const m = /^#bx3i=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(window.location.hash || "");
    if (!m) return;
    try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
    try { await booted; } catch (e) {}
    if (buyerView.classList.contains("hidden") || payBtn.disabled) return;
    let data = null;
    try {
      const r = await fetch("/api/draft?id=" + m[1], { cache: "no-store" }).then((x) => x.json());
      if (r && r.ok && typeof r.iv === "string" && typeof r.ct === "string") {
        const k = await window.crypto.subtle.importKey("raw", b64uDec(m[2]), "AES-GCM", false, ["decrypt"]);
        const pt = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: b64uDec(r.iv) }, k, b64uDec(r.ct));
        data = JSON.parse(new TextDecoder().decode(pt));
      }
    } catch (e) {
      data = null;
    }
    if (!data || data.v !== 1 || data.go !== "lock" || String(data.deal) !== String(bId.textContent) || !(Date.now() - Number(data.t) < 15 * 60 * 1000)) return;
    phToast((V27[currentLang] || V27.en).auto_pay, true);
    setTimeout(() => payBtn.click(), 600);
  }

  // ---------------------------------------------------------------- dopo la creazione: condividi
  // v37: Telegram con pulsante. Il bot @BeextreeBot prepara un messaggio con il riquadro BEEXTREE e il solo pulsante
  // «Paga con BEEXTREE» (nessun link in vista): chi vende lo inoltra a chi deve pagare. Solo per i link corti /p/CODICE.
  const TG_BOT = "BeextreeBot";
  const V37 = {
    en: {"tg": "Telegram: send with button", "tg_hint": "Our bot prepares a message with just the BEEXTREE box and the “Pay with BEEXTREE” button, no link in sight: forward it to the buyer."},
    it: {"tg": "Telegram: invia con pulsante", "tg_hint": "Il nostro bot prepara un messaggio con il solo riquadro BEEXTREE e il pulsante «Paga con BEEXTREE», senza link in vista: inoltralo a chi deve pagare."},
    es: {"tg": "Telegram: enviar con botón", "tg_hint": "Nuestro bot prepara un mensaje con solo el recuadro BEEXTREE y el botón «Pagar con BEEXTREE», sin enlace a la vista: reenvíalo a quien debe pagar."},
    fr: {"tg": "Telegram : envoyer avec bouton", "tg_hint": "Notre bot prépare un message avec seulement le cadre BEEXTREE et le bouton « Payer avec BEEXTREE », sans lien visible : transférez-le à l’acheteur."},
    de: {"tg": "Telegram: mit Button senden", "tg_hint": "Unser Bot erstellt eine Nachricht nur mit dem BEEXTREE-Feld und dem Button „Mit BEEXTREE bezahlen“, ohne sichtbaren Link: Leite sie an den Käufer weiter."},
    pt: {"tg": "Telegram: enviar com botão", "tg_hint": "Nosso bot prepara uma mensagem só com o quadro BEEXTREE e o botão “Pagar com BEEXTREE”, sem link à vista: encaminhe-a para quem vai pagar."},
    ru: {"tg": "Telegram: отправить с кнопкой", "tg_hint": "Наш бот подготовит сообщение только с блоком BEEXTREE и кнопкой «Оплатить через BEEXTREE», без видимой ссылки: перешлите его покупателю."},
    zh: {"tg": "Telegram：带按钮发送", "tg_hint": "我们的机器人会生成一条只有 BEEXTREE 卡片和“用 BEEXTREE 付款”按钮的消息，不显示链接：把它转发给付款人。"},
    ja: {"tg": "Telegram：ボタン付きで送る", "tg_hint": "ボットが BEEXTREE の枠と「BEEXTREE で支払う」ボタンだけのメッセージを作ります（リンクは表示されません）。購入者に転送してください。"},
    ar: {"tg": "تيليغرام: إرسال مع زر", "tg_hint": "يُعدّ البوت رسالة فيها إطار BEEXTREE وزر «ادفع عبر BEEXTREE» فقط، دون رابط ظاهر: أعد توجيهها إلى من سيدفع."}
  };
  function shortCodeOf(url) {
    const m = /\/p\/([1-9A-HJ-NP-Za-km-z]{12})$/.exec(String(url || ""));
    return m ? m[1] : "";
  }

  function showShare(url, wallet) {
    let box = document.getElementById("share-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "share-box";
      box.style.marginTop = "10px";
      generatedBox.appendChild(box);
    }
    box.textContent = "";
    const V = V27[currentLang] || V27.en;
    const a = document.createElement("a");
    a.id = "share-go";
    a.href = "https://wa.me/?text=" + encodeURIComponent(url);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = navigator.share ? V.share_any : V.share;
    a.style.cssText = "display:block;text-align:center;background:#25d366;color:#000;font-weight:800;padding:12px;text-decoration:none;font-family:Inter,Arial,sans-serif;font-size:14px;";
    if (navigator.share) {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        navigator.share({ title: "BEEXTREE", url: url }).catch(() => {});
      });
    }
    box.appendChild(a);
    const code = shortCodeOf(url);
    if (code) {
      const W = V37[currentLang] || V37.en;
      const t = document.createElement("a");
      t.id = "share-tg";
      t.href = "https://t.me/" + TG_BOT + "?start=p_" + code + "_" + (V37[currentLang] ? currentLang : "en");
      t.target = "_blank";
      t.rel = "noopener noreferrer";
      t.textContent = W.tg;
      t.style.cssText = "display:block;margin-top:8px;text-align:center;background:#2aabee;color:#000;font-weight:800;padding:12px;text-decoration:none;font-family:Inter,Arial,sans-serif;font-size:14px;";
      box.appendChild(t);
      const h = document.createElement("div");
      h.id = "share-tg-hint";
      h.style.cssText = "margin-top:6px;font-size:12px;line-height:1.45;color:#a1a1aa;font-family:Inter,Arial,sans-serif;";
      h.textContent = W.tg_hint;
      box.appendChild(h);
    }
    if (wallet) {
      const p = document.createElement("div");
      p.id = "share-payout";
      p.style.cssText = "margin-top:6px;font-size:11px;color:#a1a1aa;font-family:ui-monospace,monospace;";
      p.textContent = V.payout + " " + wallet.slice(0, 4) + "…" + wallet.slice(-4);
      box.appendChild(p);
    }
  }

  // ---------------------------------------------------------------- pallino: stato della rete Solana
  const NET_LABEL = {
    en: { ok: "MAINNET • SOLANA OK", slow: "SOLANA SLOW", down: "SOLANA DOWN", maintenance: "SOLANA MAINTENANCE", unknown: "MAINNET • SOLANA" },
    it: { ok: "MAINNET • SOLANA OK", slow: "SOLANA RALLENTATA", down: "SOLANA FERMA", maintenance: "SOLANA IN MANUTENZIONE", unknown: "MAINNET • SOLANA" },
    es: { ok: "MAINNET • SOLANA OK", slow: "SOLANA LENTA", down: "SOLANA CAÍDA", maintenance: "SOLANA EN MANTENIMIENTO", unknown: "MAINNET • SOLANA" },
    fr: { ok: "MAINNET • SOLANA OK", slow: "SOLANA RALENTIE", down: "SOLANA EN PANNE", maintenance: "SOLANA EN MAINTENANCE", unknown: "MAINNET • SOLANA" },
    de: { ok: "MAINNET • SOLANA OK", slow: "SOLANA LANGSAM", down: "SOLANA AUSGEFALLEN", maintenance: "SOLANA WARTUNG", unknown: "MAINNET • SOLANA" },
    pt: { ok: "MAINNET • SOLANA OK", slow: "SOLANA LENTA", down: "SOLANA FORA DO AR", maintenance: "SOLANA EM MANUTENÇÃO", unknown: "MAINNET • SOLANA" },
    ru: { ok: "MAINNET • SOLANA OK", slow: "SOLANA ЗАМЕДЛЕНА", down: "SOLANA НЕ РАБОТАЕТ", maintenance: "SOLANA: ТЕХРАБОТЫ", unknown: "MAINNET • SOLANA" },
    zh: { ok: "MAINNET • SOLANA OK", slow: "SOLANA 变慢", down: "SOLANA 中断", maintenance: "SOLANA 维护中", unknown: "MAINNET • SOLANA" },
    ja: { ok: "MAINNET • SOLANA OK", slow: "SOLANA 遅延中", down: "SOLANA 停止中", maintenance: "SOLANA メンテナンス中", unknown: "MAINNET • SOLANA" },
    ar: { ok: "MAINNET • SOLANA OK", slow: "SOLANA بطيئة", down: "SOLANA متوقفة", maintenance: "SOLANA قيد الصيانة", unknown: "MAINNET • SOLANA" }
  };
  const NET_COLOR = { ok: "#34d399", slow: "#fbbf24", maintenance: "#f87171", down: "#f87171", unknown: "#71717a" };
  let netState = "unknown";
  let netInfo = null;
  let netTimer = 0;

  function renderNet() {
    const dot = document.getElementById("net-dot");
    const txt = document.getElementById("net-text");
    const badge = document.getElementById("net-badge");
    if (!dot || !txt) return;
    const L = NET_LABEL[currentLang] || NET_LABEL.en;
    const c = NET_COLOR[netState] || NET_COLOR.unknown;
    dot.style.backgroundColor = c;
    txt.style.color = c;
    txt.textContent = L[netState] || L.unknown;
    dot.classList.toggle("animate-pulse", netState === "ok");
    if (badge && netInfo) {
      const parts = [];
      if (Number.isFinite(netInfo.lagSec)) parts.push("⏱ " + netInfo.lagSec + " s");
      if (Number.isFinite(netInfo.slotMs)) parts.push(netInfo.slotMs + " ms/slot");
      if (Number.isFinite(netInfo.tps)) parts.push(netInfo.tps + " tx/s");
      badge.title = parts.join(" · ");
    }
  }

  async function refreshNet() {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch("/api/status", { signal: ctrl.signal }).then((x) => x.json());
      clearTimeout(t);
      if (r && r.ok && NET_COLOR[r.state]) {
        netState = r.state;
        netInfo = r;
      }
    } catch (e) {
      // si resta sull'ultimo stato noto
    }
    renderNet();
  }

  function startNet() {
    refreshNet();
    clearInterval(netTimer);
    netTimer = setInterval(() => {
      if (document.visibilityState === "visible") refreshNet();
    }, 60000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshNet();
    });
  }

  // v27: all'apertura la lingua è quella del telefono o del computer (si può sempre cambiare dal menù)
  (function () {
    try {
      const want = String((navigator.languages && navigator.languages[0]) || navigator.language || "").slice(0, 2).toLowerCase();
      if (want && T[want] && Array.from(langSel.options).some((o) => o.value === want)) langSel.value = want;
    } catch (e) {
      // resta l'inglese
    }
  })();

  simplifySellerForm();
  setupSellerGo();
  (function () {
    const prevApply2 = applyLanguage;
    applyLanguage = function (lang) {
      prevApply2(lang);
      tidySellerForm();
      renderNet();
    };
  })();

  // ===========================================================================
  // v29: (1) nell'app Phantom (telefono) i file non si possono scaricare ("File downloads are not supported"):
  //          niente download automatico; si apre il browser del telefono (Chrome/Safari) oppure si copia il link,
  //          che vale 10 minuti (il file passa sempre dal nostro server, mai il link di Drive);
  //      (2) i messaggi di stato del pagamento nella lingua scelta;
  //      (3) l'anteprima pubblica non può essere lo stesso file di Drive del file venduto (lo controlla anche il server).
  // ===========================================================================
  const V29 = {
    en: {"dl_phantom": "Phantom's built-in browser can't download files. Open the download in your phone's browser:", "dl_open_chrome": "Open in Chrome and download →", "dl_open_safari": "Open in Safari and download →", "dl_copy": "Copy the download link", "dl_copied": "✓ Link copied: paste it into Chrome or Safari.", "dl_copy_fail": "Could not copy: select the link below and copy it.", "dl_hint": "The link works for 10 minutes. If it expires, reload this page and tap “{rec}”. You can also open the same payment link on a computer with Phantom.", "err_same": "The public preview cannot be the original file: anyone could download it for free. Put only a sample in the preview."},
    it: {"dl_phantom": "Il browser di Phantom non può scaricare file. Apri il download nel browser del telefono:", "dl_open_chrome": "Apri in Chrome e scarica →", "dl_open_safari": "Apri in Safari e scarica →", "dl_copy": "Copia il link di download", "dl_copied": "✓ Link copiato: incollalo in Chrome o Safari.", "dl_copy_fail": "Copia non riuscita: seleziona il link qui sotto e copialo.", "dl_hint": "Il link vale 10 minuti. Se scade, ricarica questa pagina e tocca «{rec}». Puoi anche aprire lo stesso link di pagamento da un computer con Phantom.", "err_same": "L'anteprima pubblica non può essere il file originale: chiunque potrebbe scaricarlo gratis. Nell'anteprima metti solo un estratto."},
    es: {"dl_phantom": "El navegador de Phantom no puede descargar archivos. Abre la descarga en el navegador del móvil:", "dl_open_chrome": "Abrir en Chrome y descargar →", "dl_open_safari": "Abrir en Safari y descargar →", "dl_copy": "Copiar el enlace de descarga", "dl_copied": "✓ Enlace copiado: pégalo en Chrome o Safari.", "dl_copy_fail": "No se pudo copiar: selecciona el enlace de abajo y cópialo.", "dl_hint": "El enlace vale 10 minutos. Si caduca, recarga esta página y toca «{rec}». También puedes abrir el mismo enlace de pago en un ordenador con Phantom.", "err_same": "La vista previa pública no puede ser el archivo original: cualquiera podría descargarlo gratis. Pon solo un extracto en la vista previa."},
    fr: {"dl_phantom": "Le navigateur de Phantom ne peut pas télécharger de fichiers. Ouvrez le téléchargement dans le navigateur du téléphone :", "dl_open_chrome": "Ouvrir dans Chrome et télécharger →", "dl_open_safari": "Ouvrir dans Safari et télécharger →", "dl_copy": "Copier le lien de téléchargement", "dl_copied": "✓ Lien copié : collez-le dans Chrome ou Safari.", "dl_copy_fail": "Copie impossible : sélectionnez le lien ci-dessous et copiez-le.", "dl_hint": "Le lien est valable 10 minutes. S'il expire, rechargez cette page et appuyez sur « {rec} ». Vous pouvez aussi ouvrir le même lien de paiement sur un ordinateur avec Phantom.", "err_same": "L'aperçu public ne peut pas être le fichier original : n'importe qui pourrait le télécharger gratuitement. Mettez seulement un extrait dans l'aperçu."},
    de: {"dl_phantom": "Der Browser in Phantom kann keine Dateien herunterladen. Öffnen Sie den Download im Browser Ihres Handys:", "dl_open_chrome": "In Chrome öffnen und herunterladen →", "dl_open_safari": "In Safari öffnen und herunterladen →", "dl_copy": "Download-Link kopieren", "dl_copied": "✓ Link kopiert: Fügen Sie ihn in Chrome oder Safari ein.", "dl_copy_fail": "Kopieren fehlgeschlagen: Markieren Sie den Link unten und kopieren Sie ihn.", "dl_hint": "Der Link gilt 10 Minuten. Wenn er abläuft, laden Sie diese Seite neu und tippen Sie auf „{rec}“. Sie können denselben Zahlungslink auch an einem Computer mit Phantom öffnen.", "err_same": "Die öffentliche Vorschau darf nicht die Originaldatei sein: Jeder könnte sie kostenlos herunterladen. Verwenden Sie für die Vorschau nur einen Auszug."},
    pt: {"dl_phantom": "O navegador do Phantom não consegue baixar arquivos. Abra o download no navegador do celular:", "dl_open_chrome": "Abrir no Chrome e baixar →", "dl_open_safari": "Abrir no Safari e baixar →", "dl_copy": "Copiar o link de download", "dl_copied": "✓ Link copiado: cole-o no Chrome ou no Safari.", "dl_copy_fail": "Não foi possível copiar: selecione o link abaixo e copie-o.", "dl_hint": "O link vale 10 minutos. Se expirar, recarregue esta página e toque em “{rec}”. Você também pode abrir o mesmo link de pagamento em um computador com o Phantom.", "err_same": "A pré-visualização pública não pode ser o arquivo original: qualquer pessoa poderia baixá-lo de graça. Coloque na pré-visualização apenas um trecho."},
    ru: {"dl_phantom": "Встроенный браузер Phantom не умеет скачивать файлы. Откройте скачивание в браузере телефона:", "dl_open_chrome": "Открыть в Chrome и скачать →", "dl_open_safari": "Открыть в Safari и скачать →", "dl_copy": "Скопировать ссылку для скачивания", "dl_copied": "✓ Ссылка скопирована: вставьте её в Chrome или Safari.", "dl_copy_fail": "Не удалось скопировать: выделите ссылку ниже и скопируйте её.", "dl_hint": "Ссылка действует 10 минут. Если она истечёт, обновите эту страницу и нажмите «{rec}». Можно также открыть ту же ссылку на оплату на компьютере с Phantom.", "err_same": "Публичный предпросмотр не может быть оригинальным файлом: любой сможет скачать его бесплатно. Для предпросмотра укажите только фрагмент."},
    zh: {"dl_phantom": "Phantom 内置浏览器无法下载文件。请在手机浏览器中打开下载：", "dl_open_chrome": "在 Chrome 中打开并下载 →", "dl_open_safari": "在 Safari 中打开并下载 →", "dl_copy": "复制下载链接", "dl_copied": "✓ 链接已复制：请粘贴到 Chrome 或 Safari 中。", "dl_copy_fail": "复制失败：请选中下方链接并复制。", "dl_hint": "链接有效期为 10 分钟。若已过期，请刷新本页并点击“{rec}”。也可以在装有 Phantom 的电脑上打开同一个付款链接。", "err_same": "公开预览不能是原始文件：任何人都可以免费下载。预览中请只放一个片段。"},
    ja: {"dl_phantom": "Phantom の内蔵ブラウザではファイルをダウンロードできません。スマホのブラウザでダウンロードを開いてください：", "dl_open_chrome": "Chrome で開いてダウンロード →", "dl_open_safari": "Safari で開いてダウンロード →", "dl_copy": "ダウンロードリンクをコピー", "dl_copied": "✓ リンクをコピーしました。Chrome または Safari に貼り付けてください。", "dl_copy_fail": "コピーできませんでした。下のリンクを選択してコピーしてください。", "dl_hint": "リンクの有効期限は10分です。期限が切れたら、このページを再読み込みして「{rec}」を押してください。Phantom を入れたパソコンで同じ支払いリンクを開くこともできます。", "err_same": "公開プレビューに元のファイルは使えません。誰でも無料でダウンロードできてしまいます。プレビューには抜粋だけを入れてください。"},
    ar: {"dl_phantom": "متصفح Phantom المدمج لا يمكنه تنزيل الملفات. افتح التنزيل في متصفح الهاتف:", "dl_open_chrome": "افتح في Chrome ونزّل الملف ←", "dl_open_safari": "افتح في Safari ونزّل الملف ←", "dl_copy": "انسخ رابط التنزيل", "dl_copied": "✓ تم نسخ الرابط: الصقه في Chrome أو Safari.", "dl_copy_fail": "تعذّر النسخ: حدّد الرابط أدناه وانسخه.", "dl_hint": "الرابط صالح لمدة 10 دقائق. إذا انتهت صلاحيته، أعد تحميل هذه الصفحة واضغط «{rec}». يمكنك أيضاً فتح رابط الدفع نفسه على كمبيوتر مثبّت عليه Phantom.", "err_same": "لا يمكن أن تكون المعاينة العامة هي الملف الأصلي: يمكن لأي شخص تنزيله مجاناً. ضع في المعاينة مقتطفاً فقط."}
  };
  const CL = {
    en: {"connecting": "Connecting to Phantom Wallet...", "opening": "Opening Phantom Wallet app...", "checking_chain": "Checking the blockchain...", "building": "Building Smart Contract PDA Vault on Solana...", "approve": "Approve transaction in Phantom Wallet...", "confirming_lock": "Confirming escrow lock on Solana...", "need_funds": "Make sure Phantom is on Solana Mainnet, with a little SOL for network fees and enough {tok}.", "verifying_lock": "Verifying token lock with B*3 security vault...", "preview_err": "Preview unavailable ({why}). You can still refund within 60s.", "excerpt_prep": "Preparing a 30s low-quality excerpt...", "excerpt_err": "Audio excerpt unavailable. You can still refund within 60s.", "stream_err": "Preview unavailable or session expired.", "checking_file": "Checking the file is unchanged before releasing the payment...", "releasing": "Releasing tokens on-chain...", "release_ok": "Release confirmed on Solana. Unlocking download...", "settled": "Escrow settled on Solana! Rent SOL returned.", "release_err": "Release error: ", "refunding": "Processing immediate on-chain refund (price minus 0.01 fee)...", "found": "Payment found on Solana. Your download is ready."},
    it: {"connecting": "Collegamento a Phantom…", "opening": "Apertura dell'app Phantom…", "checking_chain": "Controllo sulla blockchain…", "building": "Preparo il deposito sicuro (escrow) su Solana…", "approve": "Approva la transazione in Phantom…", "confirming_lock": "Conferma del blocco dei fondi su Solana…", "need_funds": "Controlla che Phantom sia su Solana Mainnet, con un po' di SOL per le commissioni di rete e abbastanza {tok}.", "verifying_lock": "Verifica del blocco dei fondi con il server B*3…", "preview_err": "Anteprima non disponibile ({why}). Puoi ancora chiedere il rimborso entro 60 secondi.", "excerpt_prep": "Preparo un estratto audio di 30 secondi a bassa qualità…", "excerpt_err": "Estratto audio non disponibile. Puoi ancora chiedere il rimborso entro 60 secondi.", "stream_err": "Anteprima non disponibile o sessione scaduta.", "checking_file": "Controllo che il file non sia cambiato prima di rilasciare il pagamento…", "releasing": "Rilascio dei fondi su Solana…", "release_ok": "Rilascio confermato su Solana. Sblocco il download…", "settled": "Pagamento concluso su Solana! Il piccolo deposito in SOL ti è stato restituito.", "release_err": "Errore nel rilascio: ", "refunding": "Rimborso immediato in corso su Solana (prezzo meno la commissione di 0,01)…", "found": "Pagamento trovato su Solana. Il download è pronto."},
    es: {"connecting": "Conectando con Phantom…", "opening": "Abriendo la app Phantom…", "checking_chain": "Comprobando la blockchain…", "building": "Preparando el depósito seguro (escrow) en Solana…", "approve": "Aprueba la transacción en Phantom…", "confirming_lock": "Confirmando el bloqueo de fondos en Solana…", "need_funds": "Comprueba que Phantom esté en Solana Mainnet, con un poco de SOL para las comisiones de red y suficiente {tok}.", "verifying_lock": "Verificando el bloqueo de fondos con el servidor B*3…", "preview_err": "Vista previa no disponible ({why}). Aún puedes pedir el reembolso en 60 segundos.", "excerpt_prep": "Preparando un extracto de audio de 30 segundos en baja calidad…", "excerpt_err": "Extracto de audio no disponible. Aún puedes pedir el reembolso en 60 segundos.", "stream_err": "Vista previa no disponible o sesión caducada.", "checking_file": "Comprobando que el archivo no ha cambiado antes de liberar el pago…", "releasing": "Liberando los fondos en Solana…", "release_ok": "Liberación confirmada en Solana. Desbloqueando la descarga…", "settled": "¡Pago completado en Solana! Se te ha devuelto el pequeño depósito en SOL.", "release_err": "Error en la liberación: ", "refunding": "Reembolso inmediato en curso en Solana (precio menos la comisión de 0,01)…", "found": "Pago encontrado en Solana. La descarga está lista."},
    fr: {"connecting": "Connexion à Phantom…", "opening": "Ouverture de l'app Phantom…", "checking_chain": "Vérification sur la blockchain…", "building": "Préparation du dépôt sécurisé (escrow) sur Solana…", "approve": "Approuvez la transaction dans Phantom…", "confirming_lock": "Confirmation du blocage des fonds sur Solana…", "need_funds": "Vérifiez que Phantom est sur Solana Mainnet, avec un peu de SOL pour les frais de réseau et assez de {tok}.", "verifying_lock": "Vérification du blocage des fonds avec le serveur B*3…", "preview_err": "Aperçu indisponible ({why}). Vous pouvez encore demander le remboursement dans les 60 secondes.", "excerpt_prep": "Préparation d'un extrait audio de 30 secondes en basse qualité…", "excerpt_err": "Extrait audio indisponible. Vous pouvez encore demander le remboursement dans les 60 secondes.", "stream_err": "Aperçu indisponible ou session expirée.", "checking_file": "Vérification que le fichier n'a pas changé avant de libérer le paiement…", "releasing": "Libération des fonds sur Solana…", "release_ok": "Libération confirmée sur Solana. Déblocage du téléchargement…", "settled": "Paiement terminé sur Solana ! Le petit dépôt en SOL vous a été restitué.", "release_err": "Erreur de libération : ", "refunding": "Remboursement immédiat en cours sur Solana (prix moins les frais de 0,01)…", "found": "Paiement trouvé sur Solana. Le téléchargement est prêt."},
    de: {"connecting": "Verbindung mit Phantom…", "opening": "Phantom-App wird geöffnet…", "checking_chain": "Prüfung auf der Blockchain…", "building": "Sicheres Depot (Escrow) auf Solana wird vorbereitet…", "approve": "Bestätigen Sie die Transaktion in Phantom…", "confirming_lock": "Sperre der Mittel auf Solana wird bestätigt…", "need_funds": "Prüfen Sie, ob Phantom auf Solana Mainnet ist, mit etwas SOL für die Netzwerkgebühren und genug {tok}.", "verifying_lock": "Sperre der Mittel wird mit dem B*3-Server geprüft…", "preview_err": "Vorschau nicht verfügbar ({why}). Sie können innerhalb von 60 Sekunden noch eine Rückerstattung anfordern.", "excerpt_prep": "30-Sekunden-Audioausschnitt in niedriger Qualität wird vorbereitet…", "excerpt_err": "Audioausschnitt nicht verfügbar. Sie können innerhalb von 60 Sekunden noch eine Rückerstattung anfordern.", "stream_err": "Vorschau nicht verfügbar oder Sitzung abgelaufen.", "checking_file": "Es wird geprüft, ob die Datei unverändert ist, bevor die Zahlung freigegeben wird…", "releasing": "Mittel werden auf Solana freigegeben…", "release_ok": "Freigabe auf Solana bestätigt. Download wird entsperrt…", "settled": "Zahlung auf Solana abgeschlossen! Die kleine SOL-Kaution wurde Ihnen zurückerstattet.", "release_err": "Fehler bei der Freigabe: ", "refunding": "Sofortige Rückerstattung auf Solana läuft (Preis abzüglich der Gebühr von 0,01)…", "found": "Zahlung auf Solana gefunden. Der Download ist bereit."},
    pt: {"connecting": "Conectando ao Phantom…", "opening": "Abrindo o app Phantom…", "checking_chain": "Verificando a blockchain…", "building": "Preparando o depósito seguro (escrow) na Solana…", "approve": "Aprove a transação no Phantom…", "confirming_lock": "Confirmando o bloqueio dos fundos na Solana…", "need_funds": "Verifique se o Phantom está na Solana Mainnet, com um pouco de SOL para as taxas de rede e {tok} suficiente.", "verifying_lock": "Verificando o bloqueio dos fundos com o servidor B*3…", "preview_err": "Pré-visualização indisponível ({why}). Você ainda pode pedir o reembolso em até 60 segundos.", "excerpt_prep": "Preparando um trecho de áudio de 30 segundos em baixa qualidade…", "excerpt_err": "Trecho de áudio indisponível. Você ainda pode pedir o reembolso em até 60 segundos.", "stream_err": "Pré-visualização indisponível ou sessão expirada.", "checking_file": "Verificando se o arquivo não mudou antes de liberar o pagamento…", "releasing": "Liberando os fundos na Solana…", "release_ok": "Liberação confirmada na Solana. Desbloqueando o download…", "settled": "Pagamento concluído na Solana! O pequeno depósito em SOL foi devolvido a você.", "release_err": "Erro na liberação: ", "refunding": "Reembolso imediato em andamento na Solana (preço menos a taxa de 0,01)…", "found": "Pagamento encontrado na Solana. O download está pronto."},
    ru: {"connecting": "Подключение к Phantom…", "opening": "Открываем приложение Phantom…", "checking_chain": "Проверка в блокчейне…", "building": "Подготовка защищённого депозита (эскроу) в Solana…", "approve": "Подтвердите транзакцию в Phantom…", "confirming_lock": "Подтверждение блокировки средств в Solana…", "need_funds": "Убедитесь, что Phantom работает в Solana Mainnet, есть немного SOL на комиссии сети и достаточно {tok}.", "verifying_lock": "Проверка блокировки средств на сервере B*3…", "preview_err": "Предпросмотр недоступен ({why}). Вы ещё можете запросить возврат в течение 60 секунд.", "excerpt_prep": "Готовим 30-секундный аудиофрагмент низкого качества…", "excerpt_err": "Аудиофрагмент недоступен. Вы ещё можете запросить возврат в течение 60 секунд.", "stream_err": "Предпросмотр недоступен или сессия истекла.", "checking_file": "Проверяем, что файл не изменился, прежде чем выпустить платёж…", "releasing": "Выпуск средств в Solana…", "release_ok": "Выпуск подтверждён в Solana. Открываем скачивание…", "settled": "Оплата в Solana завершена! Небольшой депозит в SOL возвращён вам.", "release_err": "Ошибка выпуска: ", "refunding": "Мгновенный возврат в Solana (цена минус комиссия 0,01)…", "found": "Оплата найдена в Solana. Скачивание готово."},
    zh: {"connecting": "正在连接 Phantom…", "opening": "正在打开 Phantom 应用…", "checking_chain": "正在检查区块链…", "building": "正在 Solana 上准备安全托管…", "approve": "请在 Phantom 中批准交易…", "confirming_lock": "正在确认 Solana 上的资金锁定…", "need_funds": "请确认 Phantom 处于 Solana Mainnet，并有少量 SOL 支付网络费用以及足够的 {tok}。", "verifying_lock": "正在通过 B*3 服务器验证资金锁定…", "preview_err": "预览不可用（{why}）。你仍可在 60 秒内申请退款。", "excerpt_prep": "正在准备 30 秒低音质音频片段…", "excerpt_err": "音频片段不可用。你仍可在 60 秒内申请退款。", "stream_err": "预览不可用或会话已过期。", "checking_file": "放款前正在检查文件是否未被更改…", "releasing": "正在 Solana 上放款…", "release_ok": "Solana 已确认放款，正在解锁下载…", "settled": "Solana 上的付款已完成！少量 SOL 押金已退还给你。", "release_err": "放款错误：", "refunding": "正在 Solana 上立即退款（价格减去 0.01 手续费）…", "found": "已在 Solana 上找到付款。下载已就绪。"},
    ja: {"connecting": "Phantom に接続しています…", "opening": "Phantom アプリを開いています…", "checking_chain": "ブロックチェーンを確認しています…", "building": "Solana 上に安全なエスクローを準備しています…", "approve": "Phantom で取引を承認してください…", "confirming_lock": "Solana 上の資金ロックを確認しています…", "need_funds": "Phantom が Solana Mainnet になっていて、ネットワーク手数料用の少額の SOL と十分な {tok} があるか確認してください。", "verifying_lock": "B*3 サーバーで資金ロックを確認しています…", "preview_err": "プレビューを表示できません（{why}）。60秒以内なら返金を申請できます。", "excerpt_prep": "30秒の低音質の音声抜粋を準備しています…", "excerpt_err": "音声の抜粋を表示できません。60秒以内なら返金を申請できます。", "stream_err": "プレビューを表示できないか、セッションの有効期限が切れました。", "checking_file": "支払いを解放する前に、ファイルが変更されていないか確認しています…", "releasing": "Solana 上で資金を解放しています…", "release_ok": "Solana で解放が確認されました。ダウンロードを解除しています…", "settled": "Solana での支払いが完了しました！少額の SOL デポジットが返却されました。", "release_err": "解放エラー：", "refunding": "Solana で即時返金を処理しています（価格から手数料0.01を差し引き）…", "found": "Solana で支払いが見つかりました。ダウンロードの準備ができました。"},
    ar: {"connecting": "جارٍ الاتصال بـ Phantom…", "opening": "جارٍ فتح تطبيق Phantom…", "checking_chain": "جارٍ التحقق على البلوكشين…", "building": "جارٍ تجهيز الضمان الآمن على سولانا…", "approve": "وافق على المعاملة في Phantom…", "confirming_lock": "جارٍ تأكيد قفل الأموال على سولانا…", "need_funds": "تأكد من أن Phantom على شبكة Solana Mainnet، ولديك قليل من SOL لرسوم الشبكة وما يكفي من {tok}.", "verifying_lock": "جارٍ التحقق من قفل الأموال عبر خادم B*3…", "preview_err": "المعاينة غير متاحة ({why}). لا يزال بإمكانك طلب الاسترداد خلال 60 ثانية.", "excerpt_prep": "جارٍ تجهيز مقتطف صوتي مدته 30 ثانية بجودة منخفضة…", "excerpt_err": "المقتطف الصوتي غير متاح. لا يزال بإمكانك طلب الاسترداد خلال 60 ثانية.", "stream_err": "المعاينة غير متاحة أو انتهت الجلسة.", "checking_file": "جارٍ التحقق من أن الملف لم يتغير قبل تحرير الدفعة…", "releasing": "جارٍ تحرير الأموال على سولانا…", "release_ok": "تم تأكيد التحرير على سولانا. جارٍ فتح التنزيل…", "settled": "اكتمل الدفع على سولانا! أُعيد إليك مبلغ التأمين الصغير بعملة SOL.", "release_err": "خطأ في التحرير: ", "refunding": "جارٍ الاسترداد الفوري على سولانا (السعر ناقص رسوم 0.01)…", "found": "تم العثور على الدفعة على سولانا. التنزيل جاهز."}
  };
  const CHAIN_KEYS = {
      "Connecting to Phantom Wallet...": "connecting",
      "Opening Phantom Wallet app...": "opening",
      "Checking the blockchain...": "checking_chain",
      "Building Smart Contract PDA Vault on Solana...": "building",
      "Approve transaction in Phantom Wallet...": "approve",
      "Confirming escrow lock on Solana...": "confirming_lock",
      "Verifying token lock with B*3 security vault...": "verifying_lock",
      "Preparing a 30s low-quality excerpt...": "excerpt_prep",
      "Audio excerpt unavailable. You can still refund within 60s.": "excerpt_err",
      "Streaming unavailable (only PDF files can be previewed) or session expired.": "stream_err",
      "Checking the file is unchanged before releasing the payment...": "checking_file",
      "Releasing tokens on-chain...": "releasing",
      "Release confirmed on Solana. Unlocking download...": "release_ok",
      "Escrow settled on Solana! Rent SOL returned.": "settled",
      "Processing immediate on-chain refund (price minus 0.01 fee)...": "refunding",
      "Payment found on Solana. Your download is ready.": "found"
  };

  function trChain(msg) {
    const L = CL[currentLang] || CL.en;
    const pick = (k) => L[k] || CL.en[k];
    const k = CHAIN_KEYS[msg];
    if (k) return pick(k);
    let m = /^Make sure Phantom is on Solana Mainnet, with a little SOL for network fees and enough (.+)\.$/.exec(msg);
    if (m) return pick("need_funds").replace("{tok}", m[1]);
    m = /^Preview unavailable \((.*)\)\. You can still refund within 60s\.$/.exec(msg);
    if (m) return pick("preview_err").replace("{why}", m[1]);
    if (msg.indexOf("Release error: ") === 0) return pick("release_err") + msg.slice(15);
    return msg;
  }
  const setChainLog28 = setChainLog;
  setChainLog = function (msg, isError) {
    return setChainLog28(typeof msg === "string" ? trChain(msg) : msg, isError);
  };

  // ---------------------------------------------------------------- download dentro l'app Phantom
  function inPhantomApp() {
    const prov = (window.phantom && window.phantom.solana) ? window.phantom.solana : window.solana;
    const ua = navigator.userAgent || "";
    const mobile = (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1) || /Android|iPhone|iPad|iPod/i.test(ua);
    return !!(prov && prov.isPhantom) && mobile;
  }
  function isAppleMobile() {
    const ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  }
  // Indirizzo che chiede al telefono di aprire il browser vero, fuori da Phantom.
  const outsideUrl = (abs) => (isAppleMobile() ? "x-safari-" + abs : "googlechrome://navigate?url=" + encodeURIComponent(abs));

  async function copyText(s) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(s);
        return true;
      }
    } catch (e) {
      // si prova il metodo vecchio
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, s.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  let outsideAbs = "";
  function renderOutside() {
    const box = document.getElementById("dl-outside");
    if (!box || !outsideAbs) return;
    const V = V29[currentLang] || V29.en;
    const rec = (T[currentLang] && T[currentLang].rec_btn) || T.en.rec_btn || "";
    box.querySelector("#dl-msg").textContent = V.dl_phantom;
    box.querySelector("#dl-open").textContent = isAppleMobile() ? V.dl_open_safari : V.dl_open_chrome;
    const cp = box.querySelector("#dl-copy");
    if (!cp.dataset.done) cp.textContent = V.dl_copy;
    box.querySelector("#dl-hint").textContent = V.dl_hint.replace("{rec}", rec);
  }

  function showOutside(url) {
    outsideAbs = new URL(url, window.location.origin).href;
    const ext = outsideUrl(outsideAbs);
    // anche il pulsante grande e il nome del file aprono il browser: dentro Phantom scaricare non funziona
    [unlockedSecretLink, unlockedRawUrl].forEach((a) => {
      if (!a) return;
      a.href = ext;
      a.removeAttribute("download");
      a.removeAttribute("target");
    });
    let box = document.getElementById("dl-outside");
    if (!box) {
      box = document.createElement("div");
      box.id = "dl-outside";
      box.style.cssText = "margin-top:10px;border:1px solid #f59e0b;padding:10px 12px;font-family:ui-monospace,monospace;font-size:11px;line-height:1.5;color:#fcd34d;";
      const msg = document.createElement("div");
      msg.id = "dl-msg";
      const open = document.createElement("a");
      open.id = "dl-open";
      open.style.cssText = "display:block;text-align:center;margin-top:8px;padding:10px;background:#f59e0b;color:#000;font-weight:800;text-decoration:none;font-family:Inter,Arial,sans-serif;font-size:13px;";
      const field = document.createElement("input");
      field.id = "dl-field";
      field.readOnly = true;
      field.style.cssText = "display:none;width:100%;margin-top:6px;padding:6px;background:#09090b;border:1px solid #3f3f46;color:#e4e4e7;font-size:10px;";
      const copy = document.createElement("button");
      copy.id = "dl-copy";
      copy.type = "button";
      copy.style.cssText = "display:block;width:100%;margin-top:6px;padding:9px;border:1px solid #f59e0b;background:transparent;color:#fcd34d;font-family:inherit;font-size:12px;cursor:pointer;";
      copy.addEventListener("click", async () => {
        const ok = await copyText(outsideAbs);
        const V = V29[currentLang] || V29.en;
        copy.dataset.done = "1";
        copy.textContent = ok ? V.dl_copied : V.dl_copy_fail;
        if (!ok) {
          field.style.display = "block";
          try { field.focus(); field.select(); } catch (e) {}
        }
      });
      const hint = document.createElement("div");
      hint.id = "dl-hint";
      hint.style.cssText = "margin-top:8px;color:#a1a1aa;";
      [msg, open, copy, field, hint].forEach((el) => box.appendChild(el));
      if (unlockedSecretLink && unlockedSecretLink.parentElement) unlockedSecretLink.insertAdjacentElement("afterend", box);
      else unlockedFileContainer.appendChild(box);
    }
    box.querySelector("#dl-open").href = ext;
    box.querySelector("#dl-field").value = outsideAbs;
    delete box.querySelector("#dl-copy").dataset.done;
    renderOutside();
  }

  const triggerInstantAutoDownload28 = triggerInstantAutoDownload;
  triggerInstantAutoDownload = function (rawUrl) {
    if (inPhantomApp()) {
      showOutside(rawUrl); // niente download automatico: Phantom lo bloccherebbe
      return;
    }
    return triggerInstantAutoDownload28(rawUrl);
  };

  // ---------------------------------------------------------------- l'anteprima pubblica non è il file venduto
  function driveIdOf(href) {
    try {
      const u = new URL(href);
      if (!/(^|\.)google\.com$/i.test(u.hostname)) return "";
      const m = /\/d\/([A-Za-z0-9_-]{10,})/.exec(u.pathname);
      const id = (m && m[1]) || u.searchParams.get("id") || "";
      return /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : "";
    } catch (e) {
      return "";
    }
  }
  Object.keys(V27).forEach((L) => {
    V27[L].err_same = (V29[L] || V29.en).err_same;
  });
  const sellerFields28 = sellerFields;
  sellerFields = function () {
    const r = sellerFields28();
    if (r && r.f && r.f.prev) {
      const a = driveIdOf(r.f.prev);
      if (a && a === driveIdOf(r.f.secret)) return { err: "err_same" };
    }
    return r;
  };
  const sealErrorText28 = sealErrorText;
  sealErrorText = function (code, max) {
    if (code === "preview same") return (V29[currentLang] || V29.en).err_same;
    return sealErrorText28(code, max);
  };

  (function () {
    const prevApply3 = applyLanguage;
    applyLanguage = function (lang) {
      prevApply3(lang);
      renderOutside();
    };
  })();
  // ===========================================================================
  // v34: testi più semplici in 10 lingue; "Cosa ti serve", "Per chi è", "Sicurezza", 4 nuove domande frequenti;
  //      video di una vendita (si carica solo se lo apri); pulsante "I miei incassi" in alto;
  //      avviso più calmo per i link incompleti o scaduti. Stili nuovi in /assets/v34.css.
  //      Le condizioni, le regole del pagamento e la privacy NON cambiano.
  // ===========================================================================
  const V34 = {"en":{"hero_title":"Get paid for your files. Nobody has to go first.","hero_motto":"Create a link, share it, get paid.","hero_sub1":"The buyer's money waits in a smart contract on Solana while they check the file.","hero_sub2":"Beats, ebooks, PDFs, design files, mods and more. USDC or EURC, flat 0.01 fee paid by the buyer.","gen_header":"CREATE YOUR PAYMENT LINK","lbl_sel_token":"CURRENCY YOU RECEIVE","lbl_amount":"PRICE YOU RECEIVE","lbl_secret":"FILE LINK (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV or ZIP up to 50 MB, shared as 'Anyone with the link'. The link stays encrypted: the buyer can download only after the payment is released.","lbl_ttl":"LINK VALID FOR","how_title":"HOW IT WORKS","how_s1_t":"1. You create the link","how_s2_t":"2. The buyer locks the payment","how_s3_t":"3. 60 seconds to check the file","how_s4_t":"4. Confirmed: you get paid","faq_q2":"How does the 60-second check protect both sides?","b_header":"PROTECTED PAYMENT","b_lbl_seller":"SELLER:","b_lbl_token":"CURRENCY:","b_lbl_net":"PRICE:","b_lbl_fee":"FEE:","b_armored_title":"60-SECOND CHECK (STREAMING):","tamper_title":"THIS LINK LOOKS INCOMPLETE","tamper_desc":"Some characters are missing or changed, so this link can't be used and no payment can go through it. Ask the seller to send it again, copied in full.","v34_ban_tamper":"LINK CHECK","v34_ban_expired":"LINK EXPIRED","v34_ban_unavail":"TEMPORARILY UNAVAILABLE","v34_ban_blocked":"CONTENT BLOCKED","v34_payouts":"My payouts","v34_need_t":"WHAT YOU NEED","v34_need1":"Phantom, the Solana wallet (free app).","v34_need2":"Your file on Google Drive, shared as 'Anyone with the link'.","v34_need3":"Your buyer pays with USDC or EURC plus a little SOL for network fees.","v34_need_link":"Get Phantom","v34_video_t":"Watch a sale in 30 seconds","v34_for_t":"WHO IT'S FOR","v34_for1_t":"Music producers","v34_for1_d":"Sell beats in DMs without sending the file first.","v34_for2_t":"Freelancers","v34_for2_d":"Deliver the final files and get paid at delivery.","v34_for3_t":"PDF sellers","v34_for3_d":"Guides, ebooks, sheet music: the buyer sees the first pages before the payment is final.","v34_h1":"Paste the Drive link, set the price and sign with Phantom: free, no funds move.","v34_h2":"They open your link and lock the exact amount in the smart contract for 15 minutes.","v34_h3":"They see the first PDF pages with a watermark, 30 seconds of audio or the list of files in the ZIP. Wrong file? They cancel and get the price back.","v34_h4":"When they confirm, you get paid and their download unlocks. If they go quiet, you collect after 15 minutes.","v34_more":"Details","v34_sec_t":"SECURITY","v34_sec1":"The money is held by a smart contract on Solana, not by BEEXTREE.","v34_sec2":"Your file stays in your Google Drive and the link to it is encrypted.","v34_sec3":"We will never ask for your wallet's secret recovery phrase. Only use bx3.space.","v34_sec4":"The code of the site and of the smart contract is public on GitHub.","v34_sec_contract":"Contract on Solana:","v34_help":"Questions? Guide and FAQ on our Telegram bot","v34_bneed_t":"BEFORE YOU PAY","v34_bneed1":"Phantom, the Solana wallet (free app).","v34_bneed2":"The currency shown above, plus a little SOL for network fees.","v34_bneed3":"You can check the file before the payment is final.","v34_fq1":"Do I need to know crypto?","v34_fa1":"No. You need Phantom, a free app, to sign. The buyer pays with USDC or EURC (stablecoins tied to the dollar and the euro) plus a little SOL for network fees.","v34_fq2":"How much does it cost?","v34_fa2":"Creating a link is free. Each payment has a flat 0.01 fee in USDC or EURC, paid by the buyer: you receive the full price you set.","v34_fq3":"What if the buyer disappears after paying?","v34_fa3":"The payment stays locked in the smart contract. If they don't confirm, you can collect it after 15 minutes from “My payouts” (you need a little SOL for the network fee).","v34_fq4":"Can the buyer copy my file during the check?","v34_fa4":"They see a protected preview: the first PDF pages as watermarked images, a 30-second low-quality audio excerpt (unless you allow the full audio) or the list of files in a ZIP. The download unlocks only after the payment is released."},"it":{"hero_title":"Vendi file digitali senza farti fregare. Nessuno va per primo.","hero_motto":"Crei un link, lo condividi, incassi.","hero_sub1":"I soldi di chi compra aspettano in uno smart contract su Solana mentre controlla il file.","hero_sub2":"Beat, ebook, PDF, file grafici, mod e altro. USDC o EURC, commissione fissa di 0,01 pagata da chi compra.","gen_header":"CREA IL TUO LINK DI PAGAMENTO","lbl_sel_token":"MONETA CHE RICEVI","lbl_amount":"PREZZO CHE RICEVI","lbl_secret":"LINK DEL FILE (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV o ZIP fino a 50 MB, condiviso con 'Chiunque abbia il link'. Il link resta criptato: chi compra può scaricare solo dopo il rilascio del pagamento.","lbl_ttl":"LINK VALIDO PER","how_title":"COME FUNZIONA","how_s1_t":"1. Crei il link","how_s2_t":"2. Chi compra blocca il pagamento","how_s3_t":"3. 60 secondi per controllare il file","how_s4_t":"4. Confermato: sei pagato","faq_q2":"Come protegge entrambi il controllo di 60 secondi?","b_header":"PAGAMENTO PROTETTO","b_lbl_seller":"VENDITORE:","b_lbl_token":"MONETA:","b_lbl_net":"PREZZO:","b_lbl_fee":"COMMISSIONE:","b_armored_title":"CONTROLLO DI 60 SECONDI (STREAMING):","tamper_title":"QUESTO LINK SEMBRA INCOMPLETO","tamper_desc":"Mancano o sono cambiati dei caratteri: questo link non si può usare e non permette pagamenti. Chiedi al venditore di rimandartelo, copiato per intero.","v34_ban_tamper":"CONTROLLO DEL LINK","v34_ban_expired":"LINK SCADUTO","v34_ban_unavail":"MOMENTANEAMENTE NON DISPONIBILE","v34_ban_blocked":"CONTENUTO BLOCCATO","v34_payouts":"I miei incassi","v34_need_t":"COSA TI SERVE","v34_need1":"Phantom, il portafoglio di Solana (app gratuita).","v34_need2":"Il file su Google Drive, condiviso con 'Chiunque abbia il link'.","v34_need3":"Chi compra paga con USDC o EURC più un po' di SOL per le commissioni di rete.","v34_need_link":"Scarica Phantom","v34_video_t":"Guarda una vendita in 30 secondi","v34_for_t":"PER CHI È","v34_for1_t":"Producer musicali","v34_for1_d":"Vendi beat in DM senza mandare il file per primo.","v34_for2_t":"Freelance","v34_for2_d":"Consegni i file finali e incassi alla consegna.","v34_for3_t":"Chi vende PDF","v34_for3_d":"Guide, ebook, spartiti: chi compra vede le prime pagine prima che il pagamento sia definitivo.","v34_h1":"Incolli il link di Drive, scegli il prezzo e firmi con Phantom: gratis, senza muovere soldi.","v34_h2":"Apre il tuo link e blocca l'importo esatto nello smart contract per 15 minuti.","v34_h3":"Vede le prime pagine del PDF con filigrana, 30 secondi di audio o l'elenco dei file nello ZIP. File sbagliato? Annulla e riavrà il prezzo.","v34_h4":"Quando conferma, vieni pagato e il suo download si sblocca. Se sparisce, incassi tu dopo 15 minuti.","v34_more":"Dettagli","v34_sec_t":"SICUREZZA","v34_sec1":"I soldi li tiene uno smart contract su Solana, non BEEXTREE.","v34_sec2":"Il file resta nel tuo Google Drive e il link è criptato.","v34_sec3":"Non ti chiederemo mai la frase segreta del portafoglio. Usa solo bx3.space.","v34_sec4":"Il codice del sito e dello smart contract è pubblico su GitHub.","v34_sec_contract":"Contratto su Solana:","v34_help":"Dubbi? Guida e domande frequenti sul nostro bot Telegram","v34_bneed_t":"PRIMA DI PAGARE","v34_bneed1":"Phantom, il portafoglio di Solana (app gratuita).","v34_bneed2":"La moneta indicata sopra, più un po' di SOL per le commissioni di rete.","v34_bneed3":"Puoi controllare il file prima che il pagamento sia definitivo.","v34_fq1":"Devo capire di crypto?","v34_fa1":"No. Ti serve Phantom, un'app gratuita, per firmare. Chi compra paga con USDC o EURC (stablecoin legate a dollaro ed euro) più un po' di SOL per le commissioni di rete.","v34_fq2":"Quanto costa?","v34_fa2":"Creare un link è gratis. Ogni pagamento ha una commissione fissa di 0,01 in USDC o EURC, pagata da chi compra: tu ricevi il prezzo pieno che hai scelto.","v34_fq3":"E se chi compra sparisce dopo aver pagato?","v34_fa3":"Il pagamento resta bloccato nello smart contract. Se non conferma, puoi incassarlo dopo 15 minuti da “I miei incassi” (serve un po' di SOL per la commissione di rete).","v34_fq4":"Chi compra può copiare il file durante il controllo?","v34_fa4":"Vede un'anteprima protetta: le prime pagine del PDF come immagini con filigrana, un estratto audio di 30 secondi a bassa qualità (a meno che tu non permetta l'audio completo) o l'elenco dei file dello ZIP. Il download si sblocca solo dopo il rilascio del pagamento."},"es":{"hero_title":"Cobra por tus archivos. Nadie tiene que ir primero.","hero_motto":"Crea un enlace, compártelo, cobra.","hero_sub1":"El dinero del comprador espera en un smart contract de Solana mientras revisa el archivo.","hero_sub2":"Beats, ebooks, PDF, archivos de diseño, mods y más. USDC o EURC, comisión fija de 0,01 que paga el comprador.","gen_header":"CREA TU ENLACE DE PAGO","lbl_sel_token":"MONEDA QUE RECIBES","lbl_amount":"PRECIO QUE RECIBES","lbl_secret":"ENLACE DEL ARCHIVO (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV o ZIP de hasta 50 MB, compartido como 'Cualquiera con el enlace'. El enlace queda cifrado: el comprador solo puede descargar cuando se libera el pago.","lbl_ttl":"ENLACE VÁLIDO DURANTE","how_title":"CÓMO FUNCIONA","how_s1_t":"1. Creas el enlace","how_s2_t":"2. El comprador bloquea el pago","how_s3_t":"3. 60 segundos para revisar el archivo","how_s4_t":"4. Confirmado: cobras","faq_q2":"¿Cómo protege a ambos la revisión de 60 segundos?","b_header":"PAGO PROTEGIDO","b_lbl_seller":"VENDEDOR:","b_lbl_token":"MONEDA:","b_lbl_net":"PRECIO:","b_lbl_fee":"COMISIÓN:","b_armored_title":"REVISIÓN DE 60 SEGUNDOS (STREAMING):","tamper_title":"ESTE ENLACE PARECE INCOMPLETO","tamper_desc":"Faltan o cambiaron algunos caracteres: este enlace no se puede usar y no permite pagos. Pide al vendedor que te lo envíe de nuevo, copiado completo.","v34_ban_tamper":"REVISIÓN DEL ENLACE","v34_ban_expired":"ENLACE CADUCADO","v34_ban_unavail":"NO DISPONIBLE TEMPORALMENTE","v34_ban_blocked":"CONTENIDO BLOQUEADO","v34_payouts":"Mis cobros","v34_need_t":"QUÉ NECESITAS","v34_need1":"Phantom, la billetera de Solana (app gratuita).","v34_need2":"Tu archivo en Google Drive, compartido como 'Cualquiera con el enlace'.","v34_need3":"Tu comprador paga con USDC o EURC y un poco de SOL para las comisiones de red.","v34_need_link":"Descargar Phantom","v34_video_t":"Mira una venta en 30 segundos","v34_for_t":"PARA QUIÉN ES","v34_for1_t":"Productores musicales","v34_for1_d":"Vende beats por mensaje sin enviar el archivo primero.","v34_for2_t":"Freelancers","v34_for2_d":"Entrega los archivos finales y cobra al entregar.","v34_for3_t":"Quien vende PDF","v34_for3_d":"Guías, ebooks, partituras: el comprador ve las primeras páginas antes de que el pago sea definitivo.","v34_h1":"Pegas el enlace de Drive, eliges el precio y firmas con Phantom: gratis, sin mover dinero.","v34_h2":"Abre tu enlace y bloquea el importe exacto en el smart contract durante 15 minutos.","v34_h3":"Ve las primeras páginas del PDF con marca de agua, 30 segundos de audio o la lista de archivos del ZIP. ¿Archivo equivocado? Cancela y recupera el precio.","v34_h4":"Cuando confirma, cobras y se desbloquea su descarga. Si desaparece, cobras tú tras 15 minutos.","v34_more":"Detalles","v34_sec_t":"SEGURIDAD","v34_sec1":"El dinero lo guarda un smart contract de Solana, no BEEXTREE.","v34_sec2":"Tu archivo se queda en tu Google Drive y el enlace está cifrado.","v34_sec3":"Nunca te pediremos la frase secreta de tu billetera. Usa solo bx3.space.","v34_sec4":"El código del sitio y del smart contract es público en GitHub.","v34_sec_contract":"Contrato en Solana:","v34_help":"¿Dudas? Guía y preguntas frecuentes en nuestro bot de Telegram","v34_bneed_t":"ANTES DE PAGAR","v34_bneed1":"Phantom, la billetera de Solana (app gratuita).","v34_bneed2":"La moneda indicada arriba y un poco de SOL para las comisiones de red.","v34_bneed3":"Puedes revisar el archivo antes de que el pago sea definitivo.","v34_fq1":"¿Necesito saber de cripto?","v34_fa1":"No. Necesitas Phantom, una app gratuita, para firmar. El comprador paga con USDC o EURC (stablecoins ligadas al dólar y al euro) y un poco de SOL para las comisiones de red.","v34_fq2":"¿Cuánto cuesta?","v34_fa2":"Crear un enlace es gratis. Cada pago tiene una comisión fija de 0,01 en USDC o EURC, que paga el comprador: tú recibes el precio completo que fijaste.","v34_fq3":"¿Y si el comprador desaparece después de pagar?","v34_fa3":"El pago queda bloqueado en el smart contract. Si no confirma, puedes cobrarlo tras 15 minutos desde «Mis cobros» (necesitas un poco de SOL para la comisión de red).","v34_fq4":"¿Puede el comprador copiar mi archivo durante la revisión?","v34_fa4":"Ve una vista previa protegida: las primeras páginas del PDF como imágenes con marca de agua, un fragmento de audio de 30 segundos en baja calidad (salvo que permitas el audio completo) o la lista de archivos de un ZIP. La descarga se desbloquea solo cuando se libera el pago."},"fr":{"hero_title":"Faites-vous payer pour vos fichiers. Personne ne doit passer en premier.","hero_motto":"Créez un lien, partagez-le, encaissez.","hero_sub1":"L'argent de l'acheteur attend dans un smart contract sur Solana pendant qu'il vérifie le fichier.","hero_sub2":"Beats, ebooks, PDF, fichiers graphiques, mods et plus. USDC ou EURC, frais fixes de 0,01 payés par l'acheteur.","gen_header":"CRÉEZ VOTRE LIEN DE PAIEMENT","lbl_sel_token":"MONNAIE REÇUE","lbl_amount":"PRIX QUE VOUS RECEVEZ","lbl_secret":"LIEN DU FICHIER (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV ou ZIP jusqu'à 50 Mo, partagé avec 'Toute personne avec le lien'. Le lien reste chiffré : l'acheteur ne peut télécharger qu'après la libération du paiement.","lbl_ttl":"LIEN VALABLE PENDANT","how_title":"COMMENT ÇA MARCHE","how_s1_t":"1. Vous créez le lien","how_s2_t":"2. L'acheteur bloque le paiement","how_s3_t":"3. 60 secondes pour vérifier le fichier","how_s4_t":"4. Confirmé : vous êtes payé","faq_q2":"Comment la vérification de 60 secondes protège-t-elle les deux parties ?","b_header":"PAIEMENT PROTÉGÉ","b_lbl_seller":"VENDEUR :","b_lbl_token":"MONNAIE :","b_lbl_net":"PRIX :","b_lbl_fee":"FRAIS :","b_armored_title":"VÉRIFICATION DE 60 SECONDES (STREAMING) :","tamper_title":"CE LIEN SEMBLE INCOMPLET","tamper_desc":"Des caractères manquent ou ont changé : ce lien est inutilisable et ne permet aucun paiement. Demandez au vendeur de vous le renvoyer, copié en entier.","v34_ban_tamper":"VÉRIFICATION DU LIEN","v34_ban_expired":"LIEN EXPIRÉ","v34_ban_unavail":"TEMPORAIREMENT INDISPONIBLE","v34_ban_blocked":"CONTENU BLOQUÉ","v34_payouts":"Mes encaissements","v34_need_t":"CE QU'IL VOUS FAUT","v34_need1":"Phantom, le portefeuille Solana (app gratuite).","v34_need2":"Votre fichier sur Google Drive, partagé avec 'Toute personne avec le lien'.","v34_need3":"Votre acheteur paie en USDC ou EURC, avec un peu de SOL pour les frais de réseau.","v34_need_link":"Installer Phantom","v34_video_t":"Voir une vente en 30 secondes","v34_for_t":"POUR QUI","v34_for1_t":"Producteurs de musique","v34_for1_d":"Vendez vos beats en message privé sans envoyer le fichier d'abord.","v34_for2_t":"Freelances","v34_for2_d":"Livrez les fichiers finaux et soyez payé à la livraison.","v34_for3_t":"Vendeurs de PDF","v34_for3_d":"Guides, ebooks, partitions : l'acheteur voit les premières pages avant que le paiement soit définitif.","v34_h1":"Collez le lien Drive, fixez le prix et signez avec Phantom : gratuit, aucun mouvement d'argent.","v34_h2":"Il ouvre votre lien et bloque le montant exact dans le smart contract pendant 15 minutes.","v34_h3":"Il voit les premières pages du PDF avec filigrane, 30 secondes d'audio ou la liste des fichiers du ZIP. Mauvais fichier ? Il annule et récupère le prix.","v34_h4":"Quand il confirme, vous êtes payé et son téléchargement se débloque. S'il disparaît, vous encaissez après 15 minutes.","v34_more":"Détails","v34_sec_t":"SÉCURITÉ","v34_sec1":"L'argent est conservé par un smart contract sur Solana, pas par BEEXTREE.","v34_sec2":"Votre fichier reste dans votre Google Drive et son lien est chiffré.","v34_sec3":"Nous ne vous demanderons jamais la phrase secrète de votre portefeuille. Utilisez uniquement bx3.space.","v34_sec4":"Le code du site et du smart contract est public sur GitHub.","v34_sec_contract":"Contrat sur Solana :","v34_help":"Des questions ? Guide et FAQ sur notre bot Telegram","v34_bneed_t":"AVANT DE PAYER","v34_bneed1":"Phantom, le portefeuille Solana (app gratuite).","v34_bneed2":"La monnaie indiquée ci-dessus, plus un peu de SOL pour les frais de réseau.","v34_bneed3":"Vous pouvez vérifier le fichier avant que le paiement soit définitif.","v34_fq1":"Faut-il s'y connaître en crypto ?","v34_fa1":"Non. Il vous faut Phantom, une app gratuite, pour signer. L'acheteur paie en USDC ou EURC (des stablecoins liés au dollar et à l'euro) avec un peu de SOL pour les frais de réseau.","v34_fq2":"Combien ça coûte ?","v34_fa2":"Créer un lien est gratuit. Chaque paiement comporte des frais fixes de 0,01 en USDC ou EURC, payés par l'acheteur : vous recevez le prix complet que vous avez fixé.","v34_fq3":"Et si l'acheteur disparaît après avoir payé ?","v34_fa3":"Le paiement reste bloqué dans le smart contract. S'il ne confirme pas, vous pouvez l'encaisser après 15 minutes depuis « Mes encaissements » (il faut un peu de SOL pour les frais de réseau).","v34_fq4":"L'acheteur peut-il copier mon fichier pendant la vérification ?","v34_fa4":"Il voit un aperçu protégé : les premières pages du PDF en images avec filigrane, un extrait audio de 30 secondes en basse qualité (sauf si vous autorisez l'audio complet) ou la liste des fichiers d'un ZIP. Le téléchargement ne se débloque qu'après la libération du paiement."},"de":{"hero_title":"Lass dich für deine Dateien bezahlen. Niemand muss in Vorleistung gehen.","hero_motto":"Link erstellen, teilen, kassieren.","hero_sub1":"Das Geld des Käufers wartet in einem Smart Contract auf Solana, während er die Datei prüft.","hero_sub2":"Beats, E-Books, PDFs, Designdateien, Mods und mehr. USDC oder EURC, feste Gebühr von 0,01, die der Käufer zahlt.","gen_header":"ERSTELLE DEINEN ZAHLUNGSLINK","lbl_sel_token":"WÄHRUNG, DIE DU ERHÄLTST","lbl_amount":"PREIS, DEN DU ERHÄLTST","lbl_secret":"DATEI-LINK (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV oder ZIP bis 50 MB, freigegeben für 'Jeder mit dem Link'. Der Link bleibt verschlüsselt: Der Käufer kann erst herunterladen, wenn die Zahlung freigegeben ist.","lbl_ttl":"LINK GÜLTIG FÜR","how_title":"SO FUNKTIONIERT ES","how_s1_t":"1. Du erstellst den Link","how_s2_t":"2. Der Käufer sperrt die Zahlung","how_s3_t":"3. 60 Sekunden, um die Datei zu prüfen","how_s4_t":"4. Bestätigt: Du wirst bezahlt","faq_q2":"Wie schützt die 60-Sekunden-Prüfung beide Seiten?","b_header":"GESCHÜTZTE ZAHLUNG","b_lbl_seller":"VERKÄUFER:","b_lbl_token":"WÄHRUNG:","b_lbl_net":"PREIS:","b_lbl_fee":"GEBÜHR:","b_armored_title":"60-SEKUNDEN-PRÜFUNG (STREAMING):","tamper_title":"DIESER LINK SCHEINT UNVOLLSTÄNDIG","tamper_desc":"Einige Zeichen fehlen oder wurden geändert: Dieser Link ist nicht nutzbar, über ihn ist keine Zahlung möglich. Bitte den Verkäufer, ihn dir noch einmal vollständig zu schicken.","v34_ban_tamper":"LINK-PRÜFUNG","v34_ban_expired":"LINK ABGELAUFEN","v34_ban_unavail":"VORÜBERGEHEND NICHT VERFÜGBAR","v34_ban_blocked":"INHALT GESPERRT","v34_payouts":"Meine Auszahlungen","v34_need_t":"WAS DU BRAUCHST","v34_need1":"Phantom, die Solana-Wallet (kostenlose App).","v34_need2":"Deine Datei auf Google Drive, freigegeben für 'Jeder mit dem Link'.","v34_need3":"Dein Käufer zahlt mit USDC oder EURC und etwas SOL für die Netzwerkgebühren.","v34_need_link":"Phantom holen","v34_video_t":"Sieh dir einen Verkauf in 30 Sekunden an","v34_for_t":"FÜR WEN","v34_for1_t":"Musikproduzenten","v34_for1_d":"Verkaufe Beats per DM, ohne die Datei zuerst zu schicken.","v34_for2_t":"Freelancer","v34_for2_d":"Liefere die finalen Dateien und werde bei Lieferung bezahlt.","v34_for3_t":"PDF-Verkäufer","v34_for3_d":"Guides, E-Books, Noten: Der Käufer sieht die ersten Seiten, bevor die Zahlung endgültig ist.","v34_h1":"Drive-Link einfügen, Preis festlegen und mit Phantom signieren: kostenlos, ohne Geldbewegung.","v34_h2":"Er öffnet deinen Link und sperrt den genauen Betrag 15 Minuten lang im Smart Contract.","v34_h3":"Er sieht die ersten PDF-Seiten mit Wasserzeichen, 30 Sekunden Audio oder die Dateiliste des ZIP. Falsche Datei? Er bricht ab und bekommt den Preis zurück.","v34_h4":"Bestätigt er, wirst du bezahlt und sein Download wird freigeschaltet. Meldet er sich nicht, kassierst du nach 15 Minuten.","v34_more":"Details","v34_sec_t":"SICHERHEIT","v34_sec1":"Das Geld verwahrt ein Smart Contract auf Solana, nicht BEEXTREE.","v34_sec2":"Deine Datei bleibt in deinem Google Drive und der Link ist verschlüsselt.","v34_sec3":"Wir fragen niemals nach der geheimen Wiederherstellungsphrase deiner Wallet. Nutze nur bx3.space.","v34_sec4":"Der Code der Website und des Smart Contracts ist öffentlich auf GitHub.","v34_sec_contract":"Vertrag auf Solana:","v34_help":"Fragen? Anleitung und FAQ in unserem Telegram-Bot","v34_bneed_t":"VOR DEM BEZAHLEN","v34_bneed1":"Phantom, die Solana-Wallet (kostenlose App).","v34_bneed2":"Die oben angezeigte Währung und etwas SOL für die Netzwerkgebühren.","v34_bneed3":"Du kannst die Datei prüfen, bevor die Zahlung endgültig ist.","v34_fq1":"Muss ich mich mit Krypto auskennen?","v34_fa1":"Nein. Du brauchst Phantom, eine kostenlose App, zum Signieren. Der Käufer zahlt mit USDC oder EURC (an Dollar und Euro gekoppelte Stablecoins) und etwas SOL für die Netzwerkgebühren.","v34_fq2":"Was kostet es?","v34_fa2":"Einen Link zu erstellen ist kostenlos. Für jede Zahlung fällt eine feste Gebühr von 0,01 in USDC oder EURC an, die der Käufer zahlt: Du erhältst den vollen Preis, den du festgelegt hast.","v34_fq3":"Was ist, wenn der Käufer nach dem Bezahlen verschwindet?","v34_fa3":"Die Zahlung bleibt im Smart Contract gesperrt. Bestätigt er nicht, kannst du sie nach 15 Minuten unter „Meine Auszahlungen“ einziehen (du brauchst etwas SOL für die Netzwerkgebühr).","v34_fq4":"Kann der Käufer meine Datei während der Prüfung kopieren?","v34_fa4":"Er sieht eine geschützte Vorschau: die ersten PDF-Seiten als Bilder mit Wasserzeichen, einen 30-sekündigen Audioausschnitt in niedriger Qualität (außer du erlaubst das komplette Audio) oder die Dateiliste eines ZIP. Der Download wird erst freigeschaltet, wenn die Zahlung freigegeben ist."},"pt":{"hero_title":"Receba pelos seus arquivos. Ninguém precisa ir primeiro.","hero_motto":"Crie um link, compartilhe, receba.","hero_sub1":"O dinheiro do comprador espera num smart contract na Solana enquanto ele verifica o arquivo.","hero_sub2":"Beats, ebooks, PDFs, arquivos de design, mods e mais. USDC ou EURC, taxa fixa de 0,01 paga pelo comprador.","gen_header":"CRIE SEU LINK DE PAGAMENTO","lbl_sel_token":"MOEDA QUE VOCÊ RECEBE","lbl_amount":"PREÇO QUE VOCÊ RECEBE","lbl_secret":"LINK DO ARQUIVO (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV ou ZIP de até 50 MB, compartilhado como 'Qualquer pessoa com o link'. O link fica criptografado: o comprador só pode baixar depois que o pagamento é liberado.","lbl_ttl":"LINK VÁLIDO POR","how_title":"COMO FUNCIONA","how_s1_t":"1. Você cria o link","how_s2_t":"2. O comprador bloqueia o pagamento","how_s3_t":"3. 60 segundos para verificar o arquivo","how_s4_t":"4. Confirmado: você recebe","faq_q2":"Como a verificação de 60 segundos protege os dois lados?","b_header":"PAGAMENTO PROTEGIDO","b_lbl_seller":"VENDEDOR:","b_lbl_token":"MOEDA:","b_lbl_net":"PREÇO:","b_lbl_fee":"TAXA:","b_armored_title":"VERIFICAÇÃO DE 60 SEGUNDOS (STREAMING):","tamper_title":"ESTE LINK PARECE INCOMPLETO","tamper_desc":"Faltam ou mudaram alguns caracteres: este link não pode ser usado e não permite pagamentos. Peça ao vendedor que o envie de novo, copiado por inteiro.","v34_ban_tamper":"VERIFICAÇÃO DO LINK","v34_ban_expired":"LINK EXPIRADO","v34_ban_unavail":"TEMPORARIAMENTE INDISPONÍVEL","v34_ban_blocked":"CONTEÚDO BLOQUEADO","v34_payouts":"Meus recebimentos","v34_need_t":"DO QUE VOCÊ PRECISA","v34_need1":"Phantom, a carteira da Solana (app gratuito).","v34_need2":"Seu arquivo no Google Drive, compartilhado como 'Qualquer pessoa com o link'.","v34_need3":"Seu comprador paga com USDC ou EURC e um pouco de SOL para as taxas de rede.","v34_need_link":"Baixar o Phantom","v34_video_t":"Veja uma venda em 30 segundos","v34_for_t":"PARA QUEM É","v34_for1_t":"Produtores musicais","v34_for1_d":"Venda beats por DM sem mandar o arquivo primeiro.","v34_for2_t":"Freelancers","v34_for2_d":"Entregue os arquivos finais e receba na entrega.","v34_for3_t":"Quem vende PDF","v34_for3_d":"Guias, ebooks, partituras: o comprador vê as primeiras páginas antes de o pagamento ser definitivo.","v34_h1":"Cole o link do Drive, defina o preço e assine com o Phantom: grátis, sem mover dinheiro.","v34_h2":"Ele abre seu link e bloqueia o valor exato no smart contract por 15 minutos.","v34_h3":"Ele vê as primeiras páginas do PDF com marca d'água, 30 segundos de áudio ou a lista de arquivos do ZIP. Arquivo errado? Ele cancela e recebe o preço de volta.","v34_h4":"Quando ele confirma, você recebe e o download dele é liberado. Se ele sumir, você recebe depois de 15 minutos.","v34_more":"Detalhes","v34_sec_t":"SEGURANÇA","v34_sec1":"O dinheiro fica num smart contract na Solana, não com a BEEXTREE.","v34_sec2":"Seu arquivo fica no seu Google Drive e o link é criptografado.","v34_sec3":"Nunca vamos pedir a frase secreta da sua carteira. Use apenas bx3.space.","v34_sec4":"O código do site e do smart contract é público no GitHub.","v34_sec_contract":"Contrato na Solana:","v34_help":"Dúvidas? Guia e perguntas frequentes no nosso bot do Telegram","v34_bneed_t":"ANTES DE PAGAR","v34_bneed1":"Phantom, a carteira da Solana (app gratuito).","v34_bneed2":"A moeda indicada acima, mais um pouco de SOL para as taxas de rede.","v34_bneed3":"Você pode verificar o arquivo antes de o pagamento ser definitivo.","v34_fq1":"Preciso entender de cripto?","v34_fa1":"Não. Você precisa do Phantom, um app gratuito, para assinar. O comprador paga com USDC ou EURC (stablecoins atreladas ao dólar e ao euro) e um pouco de SOL para as taxas de rede.","v34_fq2":"Quanto custa?","v34_fa2":"Criar um link é grátis. Cada pagamento tem uma taxa fixa de 0,01 em USDC ou EURC, paga pelo comprador: você recebe o preço cheio que definiu.","v34_fq3":"E se o comprador sumir depois de pagar?","v34_fa3":"O pagamento fica bloqueado no smart contract. Se ele não confirmar, você pode receber depois de 15 minutos em “Meus recebimentos” (é preciso um pouco de SOL para a taxa de rede).","v34_fq4":"O comprador pode copiar meu arquivo durante a verificação?","v34_fa4":"Ele vê uma prévia protegida: as primeiras páginas do PDF como imagens com marca d'água, um trecho de áudio de 30 segundos em baixa qualidade (a menos que você permita o áudio completo) ou a lista de arquivos de um ZIP. O download só é liberado depois que o pagamento é liberado."},"ru":{"hero_title":"Получайте оплату за свои файлы. Никому не нужно рисковать первым.","hero_motto":"Создайте ссылку, поделитесь, получите оплату.","hero_sub1":"Деньги покупателя ждут в смарт-контракте Solana, пока он проверяет файл.","hero_sub2":"Биты, электронные книги, PDF, дизайн-файлы, моды и многое другое. USDC или EURC, фиксированная комиссия 0,01, которую платит покупатель.","gen_header":"СОЗДАЙТЕ ССЫЛКУ НА ОПЛАТУ","lbl_sel_token":"ВАЛЮТА, КОТОРУЮ ВЫ ПОЛУЧАЕТЕ","lbl_amount":"ЦЕНА, КОТОРУЮ ВЫ ПОЛУЧАЕТЕ","lbl_secret":"ССЫЛКА НА ФАЙЛ (GOOGLE DRIVE)","hint_secret":"PDF, MP3/WAV или ZIP до 50 МБ с доступом «Все, у кого есть ссылка». Ссылка остаётся зашифрованной: покупатель сможет скачать файл только после выпуска платежа.","lbl_ttl":"ССЫЛКА ДЕЙСТВУЕТ","how_title":"КАК ЭТО РАБОТАЕТ","how_s1_t":"1. Вы создаёте ссылку","how_s2_t":"2. Покупатель блокирует оплату","how_s3_t":"3. 60 секунд на проверку файла","how_s4_t":"4. Подтверждено: вы получаете оплату","faq_q2":"Как 60-секундная проверка защищает обе стороны?","b_header":"ЗАЩИЩЁННЫЙ ПЛАТЁЖ","b_lbl_seller":"ПРОДАВЕЦ:","b_lbl_token":"ВАЛЮТА:","b_lbl_net":"ЦЕНА:","b_lbl_fee":"КОМИССИЯ:","b_armored_title":"60-СЕКУНДНАЯ ПРОВЕРКА (ПОТОК):","tamper_title":"ПОХОЖЕ, ССЫЛКА НЕПОЛНАЯ","tamper_desc":"Некоторые символы отсутствуют или изменены: этой ссылкой нельзя воспользоваться, оплата через неё невозможна. Попросите продавца прислать её ещё раз целиком.","v34_ban_tamper":"ПРОВЕРКА ССЫЛКИ","v34_ban_expired":"СРОК ССЫЛКИ ИСТЁК","v34_ban_unavail":"ВРЕМЕННО НЕДОСТУПНО","v34_ban_blocked":"КОНТЕНТ ЗАБЛОКИРОВАН","v34_payouts":"Мои выплаты","v34_need_t":"ЧТО ПОНАДОБИТСЯ","v34_need1":"Phantom — кошелёк Solana (бесплатное приложение).","v34_need2":"Ваш файл на Google Drive с доступом «Все, у кого есть ссылка».","v34_need3":"Покупатель платит в USDC или EURC и немного SOL на комиссии сети.","v34_need_link":"Установить Phantom","v34_video_t":"Посмотрите продажу за 30 секунд","v34_for_t":"ДЛЯ КОГО","v34_for1_t":"Музыкальные продюсеры","v34_for1_d":"Продавайте биты в личных сообщениях, не отправляя файл первым.","v34_for2_t":"Фрилансеры","v34_for2_d":"Сдавайте финальные файлы и получайте оплату при сдаче.","v34_for3_t":"Продавцы PDF","v34_for3_d":"Руководства, книги, ноты: покупатель видит первые страницы до того, как платёж станет окончательным.","v34_h1":"Вставьте ссылку на Drive, укажите цену и подпишите в Phantom: бесплатно, без перевода денег.","v34_h2":"Он открывает вашу ссылку и блокирует точную сумму в смарт-контракте на 15 минут.","v34_h3":"Он видит первые страницы PDF с водяным знаком, 30 секунд аудио или список файлов в ZIP. Не тот файл? Он отменяет и получает цену обратно.","v34_h4":"Когда он подтверждает, вы получаете оплату, а его загрузка открывается. Если он пропал, вы забираете оплату через 15 минут.","v34_more":"Подробнее","v34_sec_t":"БЕЗОПАСНОСТЬ","v34_sec1":"Деньги хранит смарт-контракт в Solana, а не BEEXTREE.","v34_sec2":"Ваш файл остаётся в вашем Google Drive, а ссылка на него зашифрована.","v34_sec3":"Мы никогда не попросим секретную фразу вашего кошелька. Пользуйтесь только bx3.space.","v34_sec4":"Код сайта и смарт-контракта опубликован на GitHub.","v34_sec_contract":"Контракт в Solana:","v34_help":"Есть вопросы? Руководство и ответы — в нашем Telegram-боте","v34_bneed_t":"ПЕРЕД ОПЛАТОЙ","v34_bneed1":"Phantom — кошелёк Solana (бесплатное приложение).","v34_bneed2":"Валюта, указанная выше, и немного SOL на комиссии сети.","v34_bneed3":"Вы можете проверить файл до того, как платёж станет окончательным.","v34_fq1":"Нужно ли разбираться в криптовалюте?","v34_fa1":"Нет. Вам нужен Phantom — бесплатное приложение для подписи. Покупатель платит в USDC или EURC (стейблкоины, привязанные к доллару и евро) и немного SOL на комиссии сети.","v34_fq2":"Сколько это стоит?","v34_fa2":"Создать ссылку бесплатно. С каждого платежа берётся фиксированная комиссия 0,01 в USDC или EURC, её платит покупатель: вы получаете полную цену, которую указали.","v34_fq3":"Что если покупатель пропадёт после оплаты?","v34_fa3":"Платёж остаётся заблокированным в смарт-контракте. Если он не подтвердит, вы сможете забрать оплату через 15 минут в разделе «Мои выплаты» (понадобится немного SOL на комиссию сети).","v34_fq4":"Может ли покупатель скопировать мой файл во время проверки?","v34_fa4":"Он видит защищённый предпросмотр: первые страницы PDF в виде изображений с водяным знаком, 30-секундный фрагмент аудио в низком качестве (если вы не разрешили полное аудио) или список файлов в ZIP. Загрузка открывается только после выпуска платежа."},"zh":{"hero_title":"卖文件，安心收款。谁都不用先冒险。","hero_motto":"创建链接，分享，收款。","hero_sub1":"买家检查文件期间，货款存放在 Solana 智能合约中。","hero_sub2":"节拍、电子书、PDF、设计文件、模组等。USDC 或 EURC，固定 0.01 手续费由买家支付。","gen_header":"创建你的付款链接","lbl_sel_token":"你收取的币种","lbl_amount":"你收到的价格","lbl_secret":"文件链接（GOOGLE DRIVE）","hint_secret":"PDF、MP3/WAV 或 ZIP，最大 50 MB，共享方式为“知道链接的任何人”。链接保持加密：付款释放后买家才能下载。","lbl_ttl":"链接有效期","how_title":"如何运作","how_s1_t":"1. 你创建链接","how_s2_t":"2. 买家锁定付款","how_s3_t":"3. 60 秒检查文件","how_s4_t":"4. 确认：你收到款项","faq_q2":"60 秒检查如何保护双方？","b_header":"受保护的付款","b_lbl_seller":"卖家：","b_lbl_token":"币种：","b_lbl_net":"价格：","b_lbl_fee":"手续费：","b_armored_title":"60 秒检查（流式预览）：","tamper_title":"此链接似乎不完整","tamper_desc":"部分字符缺失或被更改：此链接无法使用，也无法通过它付款。请让卖家重新完整地发送链接。","v34_ban_tamper":"链接检查","v34_ban_expired":"链接已过期","v34_ban_unavail":"暂时不可用","v34_ban_blocked":"内容已被屏蔽","v34_payouts":"我的收款","v34_need_t":"你需要准备","v34_need1":"Phantom，Solana 钱包（免费应用）。","v34_need2":"放在 Google Drive 上的文件，共享方式为“知道链接的任何人”。","v34_need3":"买家使用 USDC 或 EURC 付款，并需要少量 SOL 支付网络费用。","v34_need_link":"获取 Phantom","v34_video_t":"30 秒看一次完整交易","v34_for_t":"适合谁","v34_for1_t":"音乐制作人","v34_for1_d":"在私信中卖节拍，无需先发文件。","v34_for2_t":"自由职业者","v34_for2_d":"交付最终文件，交付即收款。","v34_for3_t":"PDF 卖家","v34_for3_d":"指南、电子书、乐谱：在付款最终完成前，买家可以先看前几页。","v34_h1":"粘贴 Drive 链接，设定价格，用 Phantom 签名：免费，不动用资金。","v34_h2":"买家打开你的链接，在智能合约中锁定准确金额 15 分钟。","v34_h3":"买家看到带水印的 PDF 前几页、30 秒音频或 ZIP 内的文件列表。文件不对？取消即可拿回货款。","v34_h4":"买家确认后，你收到款项，买家的下载随即解锁。如果买家没有回应，15 分钟后由你领取款项。","v34_more":"详情","v34_sec_t":"安全","v34_sec1":"资金由 Solana 上的智能合约持有，而不是 BEEXTREE。","v34_sec2":"文件保留在你的 Google Drive 中，链接经过加密。","v34_sec3":"我们绝不会索要你的钱包助记词。请只使用 bx3.space。","v34_sec4":"网站和智能合约的代码公开在 GitHub 上。","v34_sec_contract":"Solana 上的合约：","v34_help":"有疑问？查看我们 Telegram 机器人里的指南和常见问题","v34_bneed_t":"付款前","v34_bneed1":"Phantom，Solana 钱包（免费应用）。","v34_bneed2":"上方显示的币种，以及少量用于网络费用的 SOL。","v34_bneed3":"在付款最终完成前，你可以先检查文件。","v34_fq1":"需要懂加密货币吗？","v34_fa1":"不需要。你只需用免费应用 Phantom 签名。买家使用 USDC 或 EURC（与美元和欧元挂钩的稳定币）付款，并需少量 SOL 支付网络费用。","v34_fq2":"费用是多少？","v34_fa2":"创建链接免费。每笔付款收取 0.01 USDC 或 EURC 的固定手续费，由买家支付：你收到自己设定的全额价格。","v34_fq3":"买家付款后消失怎么办？","v34_fa3":"付款会一直锁定在智能合约中。如果买家不确认，15 分钟后你可以在“我的收款”中领取（需要少量 SOL 支付网络费用）。","v34_fq4":"检查期间买家能复制我的文件吗？","v34_fa4":"买家只能看到受保护的预览：PDF 前几页的带水印图片、30 秒低音质音频片段（除非你允许完整音频）或 ZIP 内的文件列表。只有付款释放后才会解锁下载。"},"ja":{"hero_title":"ファイルの代金を安心して受け取る。誰も先に動く必要はありません。","hero_motto":"リンクを作って、共有して、受け取る。","hero_sub1":"購入者がファイルを確認する間、代金は Solana のスマートコントラクトで待機します。","hero_sub2":"ビート、電子書籍、PDF、デザインファイル、MOD など。USDC または EURC、固定手数料 0.01 は購入者が負担します。","gen_header":"支払いリンクを作成","lbl_sel_token":"受け取る通貨","lbl_amount":"受け取る金額","lbl_secret":"ファイルのリンク（GOOGLE ドライブ）","hint_secret":"PDF、MP3/WAV、ZIP（最大 50 MB）。共有設定は「リンクを知っている全員」。リンクは暗号化されたままで、支払いが解放されてから購入者はダウンロードできます。","lbl_ttl":"リンクの有効期間","how_title":"仕組み","how_s1_t":"1. リンクを作成","how_s2_t":"2. 購入者が支払いをロック","how_s3_t":"3. 60 秒でファイルを確認","how_s4_t":"4. 確認完了：代金を受け取り","faq_q2":"60 秒の確認はどのように双方を守りますか？","b_header":"保護された支払い","b_lbl_seller":"販売者：","b_lbl_token":"通貨：","b_lbl_net":"価格：","b_lbl_fee":"手数料：","b_armored_title":"60 秒の確認（ストリーミング）：","tamper_title":"このリンクは不完全なようです","tamper_desc":"一部の文字が欠けているか変更されています。このリンクは使えず、支払いもできません。販売者にリンクをもう一度、全部コピーして送ってもらってください。","v34_ban_tamper":"リンクの確認","v34_ban_expired":"リンクの期限切れ","v34_ban_unavail":"一時的に利用できません","v34_ban_blocked":"コンテンツはブロックされています","v34_payouts":"受け取り","v34_need_t":"必要なもの","v34_need1":"Phantom（Solana のウォレット、無料アプリ）。","v34_need2":"Google ドライブ上のファイル（共有設定は「リンクを知っている全員」）。","v34_need3":"購入者は USDC または EURC と、ネットワーク手数料用の少額の SOL で支払います。","v34_need_link":"Phantom を入手","v34_video_t":"30 秒で取引を見る","v34_for_t":"こんな方に","v34_for1_t":"音楽プロデューサー","v34_for1_d":"先にファイルを送らずに、DM でビートを販売。","v34_for2_t":"フリーランス","v34_for2_d":"最終ファイルを納品して、納品と同時に受け取り。","v34_for3_t":"PDF の販売者","v34_for3_d":"ガイド、電子書籍、楽譜：支払いが確定する前に、購入者は最初のページを確認できます。","v34_h1":"Drive のリンクを貼り、価格を決めて Phantom で署名：無料で、資金は動きません。","v34_h2":"購入者がリンクを開き、正確な金額をスマートコントラクトに 15 分間ロックします。","v34_h3":"透かし入りの PDF の最初のページ、30 秒の音声、または ZIP 内のファイル一覧を確認。違うファイルならキャンセルして代金を取り戻せます。","v34_h4":"購入者が確認すると代金が支払われ、ダウンロードが解除されます。応答がなければ、15 分後にあなたが受け取れます。","v34_more":"詳細","v34_sec_t":"セキュリティ","v34_sec1":"代金は BEEXTREE ではなく、Solana のスマートコントラクトが保持します。","v34_sec2":"ファイルはあなたの Google ドライブに残り、リンクは暗号化されます。","v34_sec3":"ウォレットのシークレットリカバリーフレーズを求めることは決してありません。bx3.space だけを使ってください。","v34_sec4":"サイトとスマートコントラクトのコードは GitHub で公開されています。","v34_sec_contract":"Solana 上のコントラクト：","v34_help":"ご不明な点は？Telegram ボットでガイドとよくある質問を確認できます","v34_bneed_t":"支払いの前に","v34_bneed1":"Phantom（Solana のウォレット、無料アプリ）。","v34_bneed2":"上に表示された通貨と、ネットワーク手数料用の少額の SOL。","v34_bneed3":"支払いが確定する前にファイルを確認できます。","v34_fq1":"暗号資産の知識は必要ですか？","v34_fa1":"いいえ。署名には無料アプリの Phantom が必要です。購入者は USDC または EURC（ドルとユーロに連動するステーブルコイン）と、ネットワーク手数料用の少額の SOL で支払います。","v34_fq2":"費用はいくらですか？","v34_fa2":"リンクの作成は無料です。各支払いには USDC または EURC で 0.01 の固定手数料がかかり、購入者が負担します。あなたは設定した価格を全額受け取ります。","v34_fq3":"購入者が支払い後にいなくなったら？","v34_fa3":"支払いはスマートコントラクトにロックされたままです。確認がなければ、15 分後に「受け取り」から受け取れます（ネットワーク手数料用に少額の SOL が必要です）。","v34_fq4":"確認中に購入者がファイルをコピーできますか？","v34_fa4":"購入者に表示されるのは保護されたプレビューです：PDF の最初のページの透かし入り画像、30 秒の低音質の音声（音声全体を許可した場合を除く）、または ZIP 内のファイル一覧。ダウンロードは支払いが解放されてから解除されます。"},"ar":{"hero_title":"احصل على ثمن ملفاتك. لا أحد مضطر أن يبدأ أولاً.","hero_motto":"أنشئ رابطاً، شاركه، واستلم المال.","hero_sub1":"تبقى أموال المشتري في عقد ذكي على Solana بينما يتحقق من الملف.","hero_sub2":"إيقاعات موسيقية، كتب إلكترونية، ملفات PDF، ملفات تصميم، مودات والمزيد. USDC أو EURC، ورسوم ثابتة 0.01 يدفعها المشتري.","gen_header":"أنشئ رابط الدفع الخاص بك","lbl_sel_token":"العملة التي تستلمها","lbl_amount":"السعر الذي تستلمه","lbl_secret":"رابط الملف (GOOGLE DRIVE)","hint_secret":"ملف PDF أو MP3/WAV أو ZIP حتى 50 ميغابايت، مع مشاركة «أي شخص لديه الرابط». يبقى الرابط مشفراً: لا يمكن للمشتري التحميل إلا بعد تحرير الدفع.","lbl_ttl":"مدة صلاحية الرابط","how_title":"كيف يعمل","how_s1_t":"1. تنشئ الرابط","how_s2_t":"2. يقفل المشتري الدفع","how_s3_t":"3. 60 ثانية للتحقق من الملف","how_s4_t":"4. تم التأكيد: تستلم المال","faq_q2":"كيف يحمي التحقق لمدة 60 ثانية الطرفين؟","b_header":"دفع محمي","b_lbl_seller":"البائع:","b_lbl_token":"العملة:","b_lbl_net":"السعر:","b_lbl_fee":"الرسوم:","b_armored_title":"التحقق لمدة 60 ثانية (بث):","tamper_title":"يبدو أن هذا الرابط غير مكتمل","tamper_desc":"بعض الأحرف ناقصة أو تغيّرت: لا يمكن استخدام هذا الرابط ولا الدفع من خلاله. اطلب من البائع أن يرسله مرة أخرى منسوخاً بالكامل.","v34_ban_tamper":"فحص الرابط","v34_ban_expired":"انتهت صلاحية الرابط","v34_ban_unavail":"غير متاح مؤقتاً","v34_ban_blocked":"محتوى محظور","v34_payouts":"مدفوعاتي","v34_need_t":"ما تحتاجه","v34_need1":"Phantom، محفظة Solana (تطبيق مجاني).","v34_need2":"ملفك على Google Drive مع مشاركة «أي شخص لديه الرابط».","v34_need3":"يدفع المشتري بعملة USDC أو EURC مع قليل من SOL لرسوم الشبكة.","v34_need_link":"احصل على Phantom","v34_video_t":"شاهد عملية بيع في 30 ثانية","v34_for_t":"لمن هذا","v34_for1_t":"منتجو الموسيقى","v34_for1_d":"بع إيقاعاتك في الرسائل دون أن ترسل الملف أولاً.","v34_for2_t":"المستقلون","v34_for2_d":"سلّم الملفات النهائية واستلم المال عند التسليم.","v34_for3_t":"بائعو ملفات PDF","v34_for3_d":"أدلة وكتب إلكترونية ونوتات موسيقية: يرى المشتري الصفحات الأولى قبل أن يصبح الدفع نهائياً.","v34_h1":"الصق رابط Drive، حدد السعر ووقّع عبر Phantom: مجاناً ودون تحريك أي أموال.","v34_h2":"يفتح المشتري رابطك ويقفل المبلغ المحدد في العقد الذكي لمدة 15 دقيقة.","v34_h3":"يرى الصفحات الأولى من PDF بعلامة مائية أو 30 ثانية من الصوت أو قائمة الملفات داخل ZIP. ملف خاطئ؟ يلغي ويسترد السعر.","v34_h4":"عندما يؤكد، تستلم المال ويُفتح تحميله. وإذا اختفى، تستلم أنت المبلغ بعد 15 دقيقة.","v34_more":"التفاصيل","v34_sec_t":"الأمان","v34_sec1":"الأموال يحتفظ بها عقد ذكي على Solana، وليس BEEXTREE.","v34_sec2":"يبقى ملفك في Google Drive الخاص بك والرابط مشفّر.","v34_sec3":"لن نطلب منك أبداً عبارة الاسترداد السرية لمحفظتك. استخدم bx3.space فقط.","v34_sec4":"شيفرة الموقع والعقد الذكي منشورة على GitHub.","v34_sec_contract":"العقد على Solana:","v34_help":"لديك أسئلة؟ تجد الدليل والأسئلة الشائعة في بوت Telegram الخاص بنا","v34_bneed_t":"قبل الدفع","v34_bneed1":"Phantom، محفظة Solana (تطبيق مجاني).","v34_bneed2":"العملة الموضحة أعلاه، مع قليل من SOL لرسوم الشبكة.","v34_bneed3":"يمكنك التحقق من الملف قبل أن يصبح الدفع نهائياً.","v34_fq1":"هل أحتاج إلى فهم العملات المشفرة؟","v34_fa1":"لا. تحتاج إلى Phantom، وهو تطبيق مجاني، للتوقيع. يدفع المشتري بعملة USDC أو EURC (عملات مستقرة مرتبطة بالدولار واليورو) مع قليل من SOL لرسوم الشبكة.","v34_fq2":"كم التكلفة؟","v34_fa2":"إنشاء الرابط مجاني. لكل دفعة رسوم ثابتة قدرها 0.01 بعملة USDC أو EURC يدفعها المشتري: وتستلم أنت السعر الكامل الذي حددته.","v34_fq3":"ماذا لو اختفى المشتري بعد الدفع؟","v34_fa3":"يبقى الدفع مقفلاً في العقد الذكي. إذا لم يؤكد، يمكنك استلامه بعد 15 دقيقة من «مدفوعاتي» (تحتاج إلى قليل من SOL لرسوم الشبكة).","v34_fq4":"هل يستطيع المشتري نسخ ملفي أثناء التحقق؟","v34_fa4":"يرى معاينة محمية: الصفحات الأولى من PDF كصور بعلامة مائية، أو مقطعاً صوتياً مدته 30 ثانية بجودة منخفضة (ما لم تسمح بالصوت الكامل)، أو قائمة الملفات داخل ZIP. لا يُفتح التحميل إلا بعد تحرير الدفع."}};
  Object.keys(T).forEach((L) => Object.assign(T[L], V34.en, V34[L] || {}));

  (function () {
    const $ = (id) => document.getElementById(id);
    const say = (key) => (T[currentLang] && T[currentLang][key]) || T.en[key] || "";
    const mk = (tag, cls, key) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (key) {
        e.setAttribute("data-t", key);
        e.textContent = say(key);
      }
      return e;
    };
    const out = (a, href) => {
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      return a;
    };
    const list = (keys) => {
      const ul = mk("ul", "v34-list");
      keys.forEach((k) => ul.appendChild(mk("li", "", k)));
      return ul;
    };
    const PHANTOM = "https://phantom.com/download";
    const BOT = "https://t.me/BeextreeBot";
    const REPO = "https://github.com/teatnetscroll-bit/bx3-protocol";

    const creator = $("creator-view");
    const hero = creator && creator.firstElementChild;
    const genBox = $("gen-btn") && $("gen-btn").closest(".box");
    const howTitle = document.querySelector('[data-t="how_title"]');
    const howBox = howTitle && howTitle.closest(".box");
    const faqTitle = document.querySelector('[data-t="faq_title"]');
    const faqBox = faqTitle && faqTitle.closest(".box");

    // "I miei incassi" in alto: apre il riquadro in fondo alla pagina e ci porta lì
    if (creator && hero) {
      const top = mk("div", "v34-top");
      const btn = mk("button", "v34-payouts", "v34_payouts");
      btn.type = "button";
      btn.addEventListener("click", () => {
        const d = document.querySelector("#claim-panel details");
        if (!d) return;
        d.open = true;
        d.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      top.appendChild(btn);
      creator.insertBefore(top, hero);
    }

    // video di 30 secondi: niente da scaricare finché non lo apri; italiano o inglese secondo la lingua
    let refreshVideo = () => {};
    if (hero) {
      const det = mk("details", "v34-video");
      det.appendChild(mk("summary", "", "v34_video_t"));
      const box = mk("div", "v34-video-box");
      det.appendChild(box);
      hero.after(det);
      let video = null;
      const vl = () => (currentLang === "it" ? "it" : "en");
      const load = () => {
        if (!video) {
          video = document.createElement("video");
          video.controls = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute("playsinline", "");
          video.preload = "auto";
          box.appendChild(video);
        }
        if (video.dataset.l !== vl()) {
          video.dataset.l = vl();
          video.poster = "/media/demo-" + vl() + ".jpg";
          video.src = "/media/demo-" + vl() + ".mp4";
        }
        video.setAttribute("aria-label", say("v34_video_t"));
      };
      const play = () => {
        const p = video && video.play();
        if (p && p.catch) p.catch(() => {});
      };
      det.addEventListener("toggle", () => {
        if (det.open) {
          load();
          play();
        } else if (video) {
          video.pause();
        }
      });
      refreshVideo = () => {
        if (!video || video.dataset.l === vl()) return;
        if (det.open) {
          load();
          play();
        } else {
          video.remove();
          video = null;
        }
      };
    }

    // venditore: cosa serve, prima del modulo
    if (genBox && genBox.firstElementChild) {
      const need = mk("div", "v34-need");
      need.appendChild(mk("div", "v34-h", "v34_need_t"));
      need.appendChild(list(["v34_need1", "v34_need2", "v34_need3"]));
      need.appendChild(out(mk("a", "v34-link", "v34_need_link"), PHANTOM));
      genBox.firstElementChild.after(need);
      const help = mk("p", "v34-help");
      help.appendChild(out(mk("a", "", "v34_help"), BOT));
      genBox.after(help);
    }

    // "Per chi è" prima della guida; per ogni passo una riga breve e il resto in "Dettagli"; poi "Sicurezza"
    if (howBox && howBox.parentElement) {
      const who = mk("div", "box p-5 v34-who");
      who.appendChild(mk("h2", "v34-title", "v34_for_t"));
      const cards = mk("div", "v34-cards");
      [1, 2, 3].forEach((n) => {
        const c = mk("div", "v34-card");
        c.appendChild(mk("div", "v34-card-t", "v34_for" + n + "_t"));
        c.appendChild(mk("p", "v34-card-d", "v34_for" + n + "_d"));
        cards.appendChild(c);
      });
      who.appendChild(cards);
      howBox.parentElement.insertBefore(who, howBox);

      [1, 2, 3, 4].forEach((n) => {
        const t = howBox.querySelector('[data-t="how_s' + n + '_t"]');
        const d = howBox.querySelector('[data-t="how_s' + n + '_d"]');
        if (!t || !d) return;
        const short = mk("p", "v34-step", "v34_h" + n);
        t.after(short);
        const more = mk("details", "v34-more");
        more.appendChild(mk("summary", "", "v34_more"));
        short.after(more);
        more.appendChild(d);
      });

      const sec = mk("div", "box p-5 v34-sec");
      sec.appendChild(mk("h2", "v34-title", "v34_sec_t"));
      sec.appendChild(list(["v34_sec1", "v34_sec2", "v34_sec3", "v34_sec4"]));
      const row = mk("div", "v34-contract");
      row.appendChild(mk("span", "", "v34_sec_contract"));
      const ca = out(mk("a", "v34-link mono"), "https://solscan.io/account/" + PROGRAM_ID);
      ca.textContent = PROGRAM_ID.slice(0, 6) + "…" + PROGRAM_ID.slice(-6);
      ca.title = PROGRAM_ID;
      ca.setAttribute("aria-label", "Solscan " + PROGRAM_ID);
      row.appendChild(ca);
      sec.appendChild(row);
      const gh = out(mk("a", "v34-link"), REPO);
      gh.textContent = "GitHub";
      sec.appendChild(gh);
      howBox.after(sec);
    }

    // 4 domande nuove in cima alle frequenti (stessa struttura: il "+" lo gestisce il codice già esistente)
    if (faqBox) {
      const first = faqBox.querySelector(".faq-item");
      [1, 2, 3, 4].forEach((n) => {
        const item = mk("div", "border-b border-zinc-800 pb-2 faq-item");
        const b = mk("button", "w-full flex justify-between items-center text-left text-white font-semibold py-1.5 cursor-pointer faq-trigger");
        b.type = "button";
        b.appendChild(mk("span", "", "v34_fq" + n));
        const plus = mk("span", "text-emerald-400 text-sm font-bold ml-2");
        plus.textContent = "+";
        b.appendChild(plus);
        item.appendChild(b);
        const c = mk("div", "faq-content pt-1");
        c.appendChild(mk("p", "text-zinc-400 text-[11px] leading-relaxed", "v34_fa" + n));
        item.appendChild(c);
        faqBox.insertBefore(item, first);
      });
    }
    window.addEventListener("DOMContentLoaded", () => {
      document.querySelectorAll(".faq-trigger").forEach((b) => {
        const item = b.closest(".faq-item");
        b.setAttribute("aria-expanded", "false");
        b.addEventListener("click", () => b.setAttribute("aria-expanded", String(!!item && item.classList.contains("faq-open"))));
      });
    });

    // acquirente: cosa serve prima di pagare, e l'aiuto sotto il pulsante
    const avPre = $("av-warning-pre") || $("buyer-rules");
    if (avPre) {
      const bneed = mk("div", "v34-need v34-bneed");
      bneed.appendChild(mk("div", "v34-h", "v34_bneed_t"));
      bneed.appendChild(list(["v34_bneed1", "v34_bneed2", "v34_bneed3"]));
      bneed.appendChild(out(mk("a", "v34-link", "v34_need_link"), PHANTOM));
      avPre.before(bneed);
    }
    const status = $("chain-status");
    if (status) {
      const help = mk("p", "v34-help");
      help.appendChild(out(mk("a", "", "v34_help"), BOT));
      status.after(help);
    }

    // link incompleto, scaduto o non disponibile: avviso tradotto e più calmo (rosso solo se il contenuto è bloccato)
    const tv = $("tamper-view");
    let tmode = "";
    const BAN = { tamper: "v34_ban_tamper", expired: "v34_ban_expired", unavailable: "v34_ban_unavail", blocked: "v34_ban_blocked" };
    const banner = () => {
      const b = $("tamper-banner");
      if (tmode && b) b.textContent = say(BAN[tmode]);
    };
    if (tv) {
      const st = tv.querySelector('[data-t="tamper_status"]');
      if (st && st.parentElement) st.parentElement.classList.add("v34-hide");
      const showTamper33 = showTamperAlertScreen;
      showTamperAlertScreen = function (kind) {
        tmode = kind === "expired" ? "expired" : kind === "unavailable" ? "unavailable" : kind ? "blocked" : "tamper";
        tv.setAttribute("data-mode", tmode);
        showTamper33(kind);
        banner();
      };
    }

    const prevApply4 = applyLanguage;
    applyLanguage = function (lang) {
      prevApply4(lang);
      banner();
      refreshVideo();
    };
  })();

  // ===========================================================================
  // v36: 60 e 90 secondi spiegati (le regole che si accettano prima di pagare restano identiche), 3 domande nuove,
  //      domande più semplici, icone dei 4 passi, link alle pagine per producer, freelance e PDF, pagina italiana /it/,
  //      libreria Solana scaricata solo quando serve, nessuno script scritto dentro la pagina.
  // ===========================================================================
  const V36 = {"en":{"how_s3_add":"The Cancel button works during the 60 seconds; the smart contract accepts the cancellation up to 90 seconds after the lock, to leave time for the signature in the wallet.","b_verify_desc":"If the file is incomplete or not what you expected, press Cancel before the 60 seconds end to get the price back. The smart contract accepts the cancellation up to 90 seconds after the lock, so you have time to sign in Phantom.","faq_q3":"Who holds the money during the sale?","faq_q4":"What files can I sell?","v36_fq1":"60 or 90 seconds?","v36_fa1":"Both are right. You have 60 seconds to check the file and press Cancel. The smart contract accepts the cancellation up to 90 seconds after the payment is locked: the extra 30 seconds leave time to sign in your wallet. After that the payment can no longer be cancelled: it goes to the seller when you confirm, or after 15 minutes.","v36_fq2":"What is Phantom?","v36_fa2":"A free wallet app for Solana, for phone and computer. It keeps your USDC, EURC and SOL and asks you to approve every payment. Download it only from phantom.com and never share your secret recovery phrase: BEEXTREE will never ask for it.","v36_fq3":"How do I receive USDC or EURC, and turn them into euros or dollars?","v36_fa3":"Payments arrive in the Phantom wallet you sign with. USDC follows the dollar and EURC the euro. To move them to your bank, send them to an exchange account that supports Solana and withdraw from there; check its fees and the tax rules of your country.","v36_learn":"Learn more"},"it":{"how_s3_add":"Il pulsante Annulla funziona durante i 60 secondi; lo smart contract accetta l'annullamento fino a 90 secondi dal blocco, per lasciare il tempo della firma nel portafoglio.","b_verify_desc":"Se il file è incompleto o non è quello atteso, premi Annulla prima che finiscano i 60 secondi e riavrai il prezzo. Lo smart contract accetta l'annullamento fino a 90 secondi dal blocco, così hai il tempo di firmare in Phantom.","faq_q3":"Chi tiene i soldi durante la vendita?","faq_q4":"Che file posso vendere?","v36_fq1":"60 o 90 secondi?","v36_fa1":"Sono giusti entrambi. Hai 60 secondi per controllare il file e premere Annulla. Lo smart contract accetta l'annullamento fino a 90 secondi dal blocco del pagamento: i 30 secondi in più servono per firmare nel portafoglio. Dopo, il pagamento non si può più annullare: va al venditore quando confermi, o dopo 15 minuti.","v36_fq2":"Cos'è Phantom?","v36_fa2":"Un'app gratuita per Solana, per telefono e computer: è il tuo portafoglio. Tiene USDC, EURC e SOL e ti chiede di approvare ogni pagamento. Scaricala solo da phantom.com e non dare mai a nessuno la frase segreta: BEEXTREE non te la chiederà mai.","v36_fq3":"Come ricevo USDC o EURC, e come li trasformo in euro o dollari?","v36_fa3":"I pagamenti arrivano nel portafoglio Phantom con cui firmi. USDC segue il dollaro, EURC l'euro. Per portarli sul conto in banca, mandali a un exchange che supporta Solana e preleva da lì; controlla le sue commissioni e le regole fiscali del tuo paese.","v36_learn":"Approfondisci (in inglese)"},"es":{"how_s3_add":"El botón Cancelar funciona durante los 60 segundos; el smart contract acepta la cancelación hasta 90 segundos después del bloqueo, para dejar tiempo a la firma en la billetera.","b_verify_desc":"Si el archivo está incompleto o no es lo que esperabas, pulsa Cancelar antes de que terminen los 60 segundos para recuperar el precio. El smart contract acepta la cancelación hasta 90 segundos después del bloqueo, así tienes tiempo para firmar en Phantom.","faq_q3":"¿Quién guarda el dinero durante la venta?","faq_q4":"¿Qué archivos puedo vender?","v36_fq1":"¿60 o 90 segundos?","v36_fa1":"Los dos son correctos. Tienes 60 segundos para revisar el archivo y pulsar Cancelar. El smart contract acepta la cancelación hasta 90 segundos después del bloqueo del pago: los 30 segundos extra dejan tiempo para firmar en la billetera. Después, el pago ya no se puede cancelar: va al vendedor cuando confirmas, o tras 15 minutos.","v36_fq2":"¿Qué es Phantom?","v36_fa2":"Una app gratuita de billetera para Solana, para móvil y ordenador. Guarda tus USDC, EURC y SOL y te pide aprobar cada pago. Descárgala solo desde phantom.com y nunca compartas tu frase secreta: BEEXTREE nunca te la pedirá.","v36_fq3":"¿Cómo recibo USDC o EURC y los convierto en euros o dólares?","v36_fa3":"Los pagos llegan a la billetera Phantom con la que firmas. USDC sigue al dólar y EURC al euro. Para pasarlos a tu banco, envíalos a una cuenta de un exchange que admita Solana y retíralos desde ahí; revisa sus comisiones y las normas fiscales de tu país.","v36_learn":"Más información (en inglés)"},"fr":{"how_s3_add":"Le bouton Annuler fonctionne pendant les 60 secondes ; le smart contract accepte l'annulation jusqu'à 90 secondes après le blocage, pour laisser le temps de signer dans le portefeuille.","b_verify_desc":"Si le fichier est incomplet ou ne correspond pas, appuyez sur Annuler avant la fin des 60 secondes pour récupérer le prix. Le smart contract accepte l'annulation jusqu'à 90 secondes après le blocage : vous avez le temps de signer dans Phantom.","faq_q3":"Qui garde l'argent pendant la vente ?","faq_q4":"Quels fichiers puis-je vendre ?","v36_fq1":"60 ou 90 secondes ?","v36_fa1":"Les deux sont justes. Vous avez 60 secondes pour vérifier le fichier et appuyer sur Annuler. Le smart contract accepte l'annulation jusqu'à 90 secondes après le blocage du paiement : les 30 secondes en plus laissent le temps de signer dans le portefeuille. Ensuite, le paiement ne peut plus être annulé : il va au vendeur quand vous confirmez, ou après 15 minutes.","v36_fq2":"Qu'est-ce que Phantom ?","v36_fa2":"Une application de portefeuille gratuite pour Solana, sur téléphone et ordinateur. Elle garde vos USDC, EURC et SOL et vous demande d'approuver chaque paiement. Téléchargez-la uniquement sur phantom.com et ne partagez jamais votre phrase secrète : BEEXTREE ne vous la demandera jamais.","v36_fq3":"Comment recevoir des USDC ou EURC et les convertir en euros ou en dollars ?","v36_fa3":"Les paiements arrivent dans le portefeuille Phantom avec lequel vous signez. L'USDC suit le dollar et l'EURC l'euro. Pour les transférer vers votre banque, envoyez-les sur un compte d'exchange compatible Solana et retirez-les de là ; vérifiez ses frais et les règles fiscales de votre pays.","v36_learn":"En savoir plus (en anglais)"},"de":{"how_s3_add":"Die Schaltfläche Abbrechen funktioniert während der 60 Sekunden; der Smart Contract akzeptiert den Abbruch bis 90 Sekunden nach der Sperre, damit Zeit für die Signatur in der Wallet bleibt.","b_verify_desc":"Wenn die Datei unvollständig ist oder nicht passt, tippe vor Ablauf der 60 Sekunden auf Abbrechen und du bekommst den Preis zurück. Der Smart Contract akzeptiert den Abbruch bis 90 Sekunden nach der Sperre, so bleibt Zeit für die Signatur in Phantom.","faq_q3":"Wer verwahrt das Geld während des Verkaufs?","faq_q4":"Welche Dateien kann ich verkaufen?","v36_fq1":"60 oder 90 Sekunden?","v36_fa1":"Beides stimmt. Du hast 60 Sekunden, um die Datei zu prüfen und auf Abbrechen zu tippen. Der Smart Contract akzeptiert den Abbruch bis 90 Sekunden nach der Sperre der Zahlung: Die 30 Sekunden extra lassen Zeit für die Signatur in der Wallet. Danach kann die Zahlung nicht mehr abgebrochen werden: Sie geht an den Verkäufer, wenn du bestätigst, oder nach 15 Minuten.","v36_fq2":"Was ist Phantom?","v36_fa2":"Eine kostenlose Wallet-App für Solana, für Handy und Computer. Sie verwahrt deine USDC, EURC und SOL und fragt bei jeder Zahlung nach deiner Zustimmung. Lade sie nur von phantom.com herunter und gib deine geheime Wiederherstellungsphrase nie weiter: BEEXTREE wird nie danach fragen.","v36_fq3":"Wie erhalte ich USDC oder EURC und tausche sie in Euro oder Dollar?","v36_fa3":"Zahlungen kommen in der Phantom-Wallet an, mit der du signierst. USDC folgt dem Dollar, EURC dem Euro. Um sie auf dein Bankkonto zu bringen, sende sie an ein Börsenkonto, das Solana unterstützt, und zahle sie dort aus; prüfe die Gebühren und die Steuerregeln deines Landes.","v36_learn":"Mehr erfahren (auf Englisch)"},"pt":{"how_s3_add":"O botão Cancelar funciona durante os 60 segundos; o smart contract aceita o cancelamento até 90 segundos após o bloqueio, para dar tempo de assinar na carteira.","b_verify_desc":"Se o arquivo estiver incompleto ou não for o esperado, toque em Cancelar antes do fim dos 60 segundos para receber o preço de volta. O smart contract aceita o cancelamento até 90 segundos após o bloqueio, então você tem tempo de assinar no Phantom.","faq_q3":"Quem guarda o dinheiro durante a venda?","faq_q4":"Que arquivos posso vender?","v36_fq1":"60 ou 90 segundos?","v36_fa1":"Os dois estão certos. Você tem 60 segundos para verificar o arquivo e tocar em Cancelar. O smart contract aceita o cancelamento até 90 segundos após o bloqueio do pagamento: os 30 segundos extras dão tempo de assinar na carteira. Depois disso, o pagamento não pode mais ser cancelado: vai para o vendedor quando você confirma, ou após 15 minutos.","v36_fq2":"O que é o Phantom?","v36_fa2":"Um app de carteira gratuito para Solana, no celular e no computador. Guarda seus USDC, EURC e SOL e pede sua aprovação para cada pagamento. Baixe apenas em phantom.com e nunca compartilhe sua frase secreta: a BEEXTREE nunca vai pedi-la.","v36_fq3":"Como recebo USDC ou EURC e os transformo em euros ou dólares?","v36_fa3":"Os pagamentos chegam à carteira Phantom com que você assina. USDC acompanha o dólar e EURC o euro. Para levá-los ao seu banco, envie-os para uma conta numa exchange que suporte Solana e saque de lá; confira as taxas e as regras fiscais do seu país.","v36_learn":"Saiba mais (em inglês)"},"ru":{"how_s3_add":"Кнопка «Отменить» работает в течение 60 секунд; смарт-контракт принимает отмену до 90 секунд после блокировки, чтобы осталось время подписать её в кошельке.","b_verify_desc":"Если файл неполный или не тот, нажмите «Отменить» до истечения 60 секунд, и цена вернётся к вам. Смарт-контракт принимает отмену до 90 секунд после блокировки, поэтому вы успеете подписать её в Phantom.","faq_q3":"Кто хранит деньги во время сделки?","faq_q4":"Какие файлы можно продавать?","v36_fq1":"60 или 90 секунд?","v36_fa1":"Верно и то, и другое. У вас есть 60 секунд, чтобы проверить файл и нажать «Отменить». Смарт-контракт принимает отмену до 90 секунд после блокировки платежа: лишние 30 секунд нужны, чтобы подписать её в кошельке. После этого платёж отменить нельзя: он уходит продавцу, когда вы подтверждаете, или через 15 минут.","v36_fq2":"Что такое Phantom?","v36_fa2":"Бесплатное приложение-кошелёк для Solana, для телефона и компьютера. Хранит ваши USDC, EURC и SOL и просит подтвердить каждый платёж. Скачивайте его только с phantom.com и никому не сообщайте секретную фразу: BEEXTREE никогда её не попросит.","v36_fq3":"Как получить USDC или EURC и обменять их на евро или доллары?","v36_fa3":"Платежи приходят в кошелёк Phantom, которым вы подписываете. USDC привязан к доллару, EURC — к евро. Чтобы вывести их в банк, отправьте их на счёт биржи, поддерживающей Solana, и выведите оттуда; проверьте её комиссии и налоговые правила вашей страны.","v36_learn":"Подробнее (на английском)"},"zh":{"how_s3_add":"取消按钮在 60 秒内可用；智能合约在锁定后 90 秒内都接受取消，以便留出在钱包中签名的时间。","b_verify_desc":"如果文件不完整或不符合预期，请在 60 秒结束前点击取消，即可拿回货款。智能合约在锁定后 90 秒内都接受取消，所以你有时间在 Phantom 中签名。","faq_q3":"交易期间资金由谁保管？","faq_q4":"我可以卖哪些文件？","v36_fq1":"60 秒还是 90 秒？","v36_fa1":"两者都对。你有 60 秒检查文件并点击取消。智能合约在付款锁定后 90 秒内都接受取消：多出的 30 秒用于在钱包中签名。之后付款无法再取消：你确认后或 15 分钟后，款项归卖家。","v36_fq2":"Phantom 是什么？","v36_fa2":"一款免费的 Solana 钱包应用，支持手机和电脑。它保管你的 USDC、EURC 和 SOL，每笔付款都需要你确认。只从 phantom.com 下载，绝不要泄露你的助记词：BEEXTREE 永远不会索要。","v36_fq3":"如何收到 USDC 或 EURC，又如何换成欧元或美元？","v36_fa3":"付款会到达你用于签名的 Phantom 钱包。USDC 与美元挂钩，EURC 与欧元挂钩。要转到银行账户，可以把它们发送到支持 Solana 的交易所账户再提现；请查看该交易所的费用和你所在国家的税务规定。","v36_learn":"了解更多（英文）"},"ja":{"how_s3_add":"キャンセルボタンは 60 秒の間使えます。ウォレットで署名する時間を考えて、スマートコントラクトはロックから 90 秒までキャンセルを受け付けます。","b_verify_desc":"ファイルが不完全、または期待と違う場合は、60 秒が終わる前にキャンセルを押すと代金が戻ります。スマートコントラクトはロックから 90 秒までキャンセルを受け付けるので、Phantom で署名する時間があります。","faq_q3":"取引中のお金は誰が預かりますか？","faq_q4":"どんなファイルを販売できますか？","v36_fq1":"60 秒？それとも 90 秒？","v36_fa1":"どちらも正しいです。ファイルを確認してキャンセルを押せるのは 60 秒です。スマートコントラクトは支払いのロックから 90 秒までキャンセルを受け付けます。追加の 30 秒はウォレットで署名するための時間です。その後はキャンセルできず、あなたが確認したとき、または 15 分後に販売者に支払われます。","v36_fq2":"Phantom とは？","v36_fa2":"Solana 用の無料ウォレットアプリで、スマートフォンとパソコンで使えます。USDC、EURC、SOL を保管し、支払いのたびに承認を求めます。phantom.com からのみダウンロードし、シークレットリカバリーフレーズは誰にも教えないでください。BEEXTREE が求めることはありません。","v36_fq3":"USDC や EURC の受け取り方と、ユーロやドルへの換え方は？","v36_fa3":"支払いは署名に使った Phantom ウォレットに届きます。USDC はドル、EURC はユーロに連動します。銀行口座に移すには、Solana に対応した取引所の口座に送ってから出金します。手数料とお住まいの国の税制を確認してください。","v36_learn":"詳しく見る（英語）"},"ar":{"how_s3_add":"يعمل زر الإلغاء خلال الـ 60 ثانية؛ ويقبل العقد الذكي الإلغاء حتى 90 ثانية من القفل، لترك وقت للتوقيع في المحفظة.","b_verify_desc":"إذا كان الملف ناقصاً أو غير مطابق لما تتوقعه، اضغط إلغاء قبل انتهاء الـ 60 ثانية لتسترد السعر. يقبل العقد الذكي الإلغاء حتى 90 ثانية من القفل، لذلك لديك وقت للتوقيع في Phantom.","faq_q3":"من يحتفظ بالمال أثناء البيع؟","faq_q4":"ما الملفات التي يمكنني بيعها؟","v36_fq1":"60 أم 90 ثانية؟","v36_fa1":"كلاهما صحيح. لديك 60 ثانية للتحقق من الملف والضغط على إلغاء. يقبل العقد الذكي الإلغاء حتى 90 ثانية من قفل الدفع: الثواني الـ 30 الإضافية لإتاحة وقت للتوقيع في المحفظة. بعد ذلك لا يمكن إلغاء الدفع: يذهب إلى البائع عندما تؤكد، أو بعد 15 دقيقة.","v36_fq2":"ما هو Phantom؟","v36_fa2":"تطبيق محفظة مجاني لشبكة Solana على الهاتف والكمبيوتر. يحفظ USDC وEURC وSOL ويطلب موافقتك على كل دفعة. نزّله فقط من phantom.com ولا تشارك عبارة الاسترداد السرية أبداً: لن تطلبها BEEXTREE منك أبداً.","v36_fq3":"كيف أستلم USDC أو EURC وأحوّلها إلى يورو أو دولار؟","v36_fa3":"تصل المدفوعات إلى محفظة Phantom التي توقّع بها. يتبع USDC الدولار ويتبع EURC اليورو. لنقلها إلى حسابك المصرفي، أرسلها إلى حساب في منصة تداول تدعم Solana واسحبها من هناك؛ وتحقق من رسومها ومن القواعد الضريبية في بلدك.","v36_learn":"اعرف المزيد (بالإنجليزية)"}};
  Object.keys(T).forEach((L) => {
    const v = Object.assign({}, V36.en, V36[L] || {});
    T[L].how_s3_d = (T[L].how_s3_d || T.en.how_s3_d) + " " + v.how_s3_add;
    delete v.how_s3_add;
    Object.assign(T[L], v);
  });

  (function () {
    const $ = (id) => document.getElementById(id);
    const say = (key) => (T[currentLang] && T[currentLang][key]) || T.en[key] || "";
    const mk = (tag, cls, key) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (key) {
        e.setAttribute("data-t", key);
        e.textContent = say(key);
      }
      return e;
    };

    // pagina italiana (/it/): si parte in italiano, poi si può cambiare lingua dal menù
    if (window.location.pathname.indexOf("/it/") === 0 && T.it) langSel.value = "it";

    // riquadro protetto: niente menù del tasto destro (prima era un attributo nella pagina)
    const pfc = $("protected-file-container");
    if (pfc) pfc.addEventListener("contextmenu", (e) => e.preventDefault());

    // la libreria Solana (443 KB) si scarica mentre si collega Phantom, non a ogni visita;
    // nelle pagine di pagamento parte subito (vedi /assets/boot-v36.js)
    const connectPhantom35 = connectPhantom;
    connectPhantom = async function () {
      const lib = window.bx3Web3 ? window.bx3Web3() : Promise.resolve();
      const provider = await connectPhantom35.apply(this, arguments);
      await lib;
      return provider;
    };

    // icone dei 4 passi di "Come funziona"
    const NS = "http://www.w3.org/2000/svg";
    const ICONS = [
      [["path", { d: "M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" }], ["path", { d: "M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" }]],
      [["rect", { x: "4", y: "11", width: "16", height: "10", rx: "2" }], ["path", { d: "M8 11V7a4 4 0 0 1 8 0v4" }]],
      [["path", { d: "M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" }], ["circle", { cx: "12", cy: "12", r: "3" }]],
      [["circle", { cx: "12", cy: "12", r: "10" }], ["path", { d: "M7.5 12.5l3 3 6-7" }]]
    ];
    const icon = (shapes) => {
      const s = document.createElementNS(NS, "svg");
      [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"]].forEach(([k, v]) => s.setAttribute(k, v));
      shapes.forEach(([tag, attrs]) => {
        const e = document.createElementNS(NS, tag);
        Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
        s.appendChild(e);
      });
      return s;
    };
    [1, 2, 3, 4].forEach((n, i) => {
      const t = document.querySelector('[data-t="how_s' + n + '_t"]');
      if (!t || !t.parentElement) return;
      const row = mk("div", "v36-step-row");
      t.before(row);
      row.appendChild(icon(ICONS[i]));
      row.appendChild(t);
    });

    // 3 domande nuove: Phantom e come ricevere i soldi dopo "Devo capire di crypto?", 60 o 90 secondi prima delle vecchie
    const faqItem = (q, a) => {
      const item = mk("div", "border-b border-zinc-800 pb-2 faq-item");
      const b = mk("button", "w-full flex justify-between items-center text-left text-white font-semibold py-1.5 cursor-pointer faq-trigger");
      b.type = "button";
      b.appendChild(mk("span", "", q));
      const plus = mk("span", "text-emerald-400 text-sm font-bold ml-2");
      plus.textContent = "+";
      b.appendChild(plus);
      item.appendChild(b);
      const c = mk("div", "faq-content pt-1");
      c.appendChild(mk("p", "text-zinc-400 text-[11px] leading-relaxed", a));
      item.appendChild(c);
      return item;
    };
    const q1 = document.querySelector('[data-t="v34_fq1"]');
    const afterCrypto = q1 && q1.closest(".faq-item");
    if (afterCrypto) {
      const phantom = faqItem("v36_fq2", "v36_fa2");
      afterCrypto.after(phantom);
      phantom.after(faqItem("v36_fq3", "v36_fa3"));
    }
    const old1 = document.querySelector('[data-t="faq_q1"]');
    const firstOld = old1 && old1.closest(".faq-item");
    if (firstOld) firstOld.before(faqItem("v36_fq1", "v36_fa1"));

    // "Per chi è": ogni scheda porta alla sua pagina
    const PAGES = ["/producer/", "/freelance/", "/pdf/"];
    document.querySelectorAll(".v34-card").forEach((card, i) => {
      if (!PAGES[i]) return;
      const a = mk("a", "v36-learn", "v36_learn");
      a.href = PAGES[i];
      card.appendChild(a);
    });
  })();
