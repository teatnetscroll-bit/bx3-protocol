/* BEEXTREE Cassa (POS) v40
   - si digita l'importo, si mostra un QR "Solana Pay" (EURC o USDC) che il cliente inquadra con Phantom;
   - il pagamento va DIRETTAMENTE al portafoglio d'incasso qui sotto (nessun contratto, nessuna commissione);
   - la cassa controlla sulla rete Solana che sia arrivato l'importo giusto al portafoglio giusto;
   - poi stampa la ricevuta non fiscale (stampante interna SUNMI tramite l'app BEEXTREE Cassa,
     oppure l'app RawBT, oppure la stampa normale di Android). */
(function () {
  'use strict';

  // ---- impostazioni fisse ----
  var MERCHANT = 'GsgEoi88RCwViWuWzny7j5DCNLsPv5qwAVroeBKHb2aG'; // portafoglio d'incasso (quello del contratto)
  var MINTS = {
    EURC: { mint: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr', dec: 6, sym: '€' },
    USDC: { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', dec: 6, sym: '$' }
  };
  var MAX_CENTS = 1000000;        // 10.000,00 per incasso
  var POLL_MS = 2500;
  var EXPIRE_MS = 15 * 60 * 1000; // un QR resta valido 15 minuti
  // Stessa infrastruttura del sito: la "porta" /api/rpc di bx3.space (Vercel -> Helius, chiave nascosta).
  var RPCS = ['/api/rpc'];

  // ---- stato ----
  var cur = 'EURC', cents = 0, job = null, wakeLock = null;
  var $ = function (id) { return document.getElementById(id); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('bx3pos.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('bx3pos.' + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---- utilità ----
  var B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function base58(bytes) {
    var digits = [0];
    for (var i = 0; i < bytes.length; i++) {
      var carry = bytes[i];
      for (var j = 0; j < digits.length; j++) { carry += digits[j] << 8; digits[j] = carry % 58; carry = (carry / 58) | 0; }
      while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
    }
    var s = '';
    for (i = 0; i < bytes.length && bytes[i] === 0; i++) s += '1';
    for (i = digits.length - 1; i >= 0; i--) s += B58[digits[i]];
    return s;
  }
  function newReference() { var b = new Uint8Array(32); crypto.getRandomValues(b); return base58(b); }
  function fmt(c) { // 1250 -> "12,50"
    var s = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return s + ',' + String(c % 100).padStart(2, '0');
  }
  function payAmount(c) { // 1250 -> "12.5" (formato Solana Pay)
    var s = Math.floor(c / 100) + '.' + String(c % 100).padStart(2, '0');
    return s.replace(/\.?0+$/, '');
  }
  function short(s) { return s ? s.slice(0, 4) + '…' + s.slice(-4) : '-'; }
  function now() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function show(id) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('on', s.id === id); });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---- rete Solana ----
  var rpcIdx = 0, rpcId = 1;
  async function rpc(method, params) {
    var lastErr;
    for (var tries = 0; tries < RPCS.length; tries++) {
      var url = RPCS[(rpcIdx + tries) % RPCS.length];
      try {
        var r = await fetch(url, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method: method, params: params })
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var j = await r.json();
        if (j.error) throw new Error(j.error.message || 'rpc error');
        rpcIdx = (rpcIdx + tries) % RPCS.length; // resta su quello che funziona
        netDot(true);
        return j.result;
      } catch (e) { lastErr = e; }
    }
    netDot(false);
    throw lastErr;
  }
  function netDot(ok) { var d = $('net-dot'); d.classList.toggle('ok', ok); d.classList.toggle('bad', !ok); }

  // Quanto è arrivato al portafoglio d'incasso, in quella moneta, con questa transazione (unità minime, BigInt)
  function received(tx, mint) {
    var pre = {}, got = BigInt(0);
    (tx.meta.preTokenBalances || []).forEach(function (b) { pre[b.accountIndex] = b; });
    (tx.meta.postTokenBalances || []).forEach(function (b) {
      if (b.owner !== MERCHANT || b.mint !== mint) return;
      var before = pre[b.accountIndex] ? BigInt(pre[b.accountIndex].uiTokenAmount.amount) : BigInt(0);
      got += BigInt(b.uiTokenAmount.amount) - before;
    });
    return got;
  }
  function payerOf(tx) {
    try { var k = tx.transaction.message.accountKeys[0]; return typeof k === 'string' ? k : k.pubkey; } catch (e) { return ''; }
  }

  // ---- 1) importo ----
  function renderAmount() {
    $('amount').textContent = fmt(cents);
    $('amount-cur').textContent = cur;
    $('go').disabled = cents <= 0;
  }
  document.querySelectorAll('.keypad button').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.dataset.k;
      if (k === 'C') cents = 0;
      else if (k === 'B') cents = Math.floor(cents / 10);
      else { var n = cents * 10 + Number(k); if (n <= MAX_CENTS) cents = n; }
      renderAmount();
    });
  });
  document.querySelectorAll('.cur').forEach(function (b) {
    b.addEventListener('click', function () {
      cur = b.dataset.cur; store.set('cur', cur);
      document.querySelectorAll('.cur').forEach(function (x) {
        x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b));
      });
      renderAmount();
    });
  });

  // ---- 2) e 3) logo animato, poi QR e attesa del pagamento ----
  $('go').addEventListener('click', start);
  async function start() {
    if (cents <= 0) return;
    var ref = newReference(), m = MINTS[cur];
    var url = 'solana:' + MERCHANT +
      '?amount=' + payAmount(cents) +
      '&spl-token=' + m.mint +
      '&reference=' + ref +
      '&label=' + encodeURIComponent('BEEXTREE') +
      '&message=' + encodeURIComponent('Pagamento ' + fmt(cents) + ' ' + cur);
    job = { ref: ref, cents: cents, cur: cur, mint: m.mint, url: url, t0: Date.now(), seen: {}, done: false };
    var my = job;

    show('s-splash');
    keepAwake(true);
    BX3QR.draw($('qr'), url, 600);
    $('qr-amount').textContent = fmt(cents);
    $('qr-cur').textContent = cur;
    $('qr-status').textContent = 'In attesa del pagamento…';
    $('qr-warn').hidden = true;
    await sleep(1300);
    if (job !== my) return;
    show('s-qr');
    watch(my);
  }

  async function watch(j) {
    var expected = BigInt(j.cents) * BigInt(10000); // centesimi -> unità con 6 decimali
    while (job === j && !j.done) {
      if (Date.now() - j.t0 > EXPIRE_MS) {
        reject(j, 'Tempo scaduto: nessun pagamento in 15 minuti.', true);
        return;
      }
      try {
        var sigs = await rpc('getSignaturesForAddress', [j.ref, { limit: 5, commitment: 'confirmed' }]);
        for (var i = 0; i < sigs.length && job === j; i++) {
          var s = sigs[i];
          if (j.seen[s.signature]) continue;
          if (s.err) { j.seen[s.signature] = true; reject(j, 'Il pagamento non è passato sulla rete Solana (fondi insufficienti o operazione annullata). Nessun addebito al cliente.'); continue; }
          var tx = await rpc('getTransaction', [s.signature, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
          if (!tx || !tx.meta) continue; // non ancora leggibile: si riprova al giro dopo
          j.seen[s.signature] = true;
          if (tx.meta.err) { reject(j, 'Il pagamento non è passato sulla rete Solana (fondi insufficienti o operazione annullata). Nessun addebito al cliente.'); continue; }
          var got = received(tx, j.mint);
          if (got >= expected) { paid(j, s.signature, payerOf(tx)); return; }
          reject(j, 'Importo sbagliato: arrivati ' + fmtUnits(got) + ' ' + j.cur + ' invece di ' + fmt(j.cents) + ' ' + j.cur + '. Il pagamento non vale per questo incasso.');
        }
      } catch (e) {
        $('qr-status').textContent = 'Rete lenta, riprovo…';
      }
      await sleep(POLL_MS);
      if (job === j && !j.done && $('qr-status').textContent !== 'In attesa del pagamento…' && !/scaduto/.test($('qr-status').textContent))
        $('qr-status').textContent = 'In attesa del pagamento…';
    }
  }
  function fmtUnits(u) { var c = Number(u / BigInt(10000)); return fmt(c); }
  function warn(t) { var w = $('qr-warn'); w.textContent = t; w.hidden = false; }
  // PAGAMENTO RIFIUTATO. Se il QR è ancora valido la cassa continua ad ascoltare: se poi arriva
  // il pagamento giusto, passa da sola a PAGAMENTO APPROVATO.
  function reject(j, reason, final) {
    if (job !== j || j.done) return;
    if (final) j.done = true;
    $('ko-amount').textContent = fmt(j.cents);
    $('ko-cur').textContent = j.cur;
    $('ko-reason').textContent = reason;
    $('retry').hidden = !!final;
    warn('Ultimo tentativo rifiutato: ' + reason);
    show('s-fail');
    buzz();
  }
  $('retry').addEventListener('click', function () { if (job && !job.done) show('s-qr'); });
  $('again2').addEventListener('click', function () {
    job = null; cents = 0; renderAmount(); keepAwake(false); show('s-amount');
  });
  function buzz() {
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
    try {
      var C = window.AudioContext || window.webkitAudioContext, a = new C(), o = a.createOscillator(), g = a.createGain();
      o.type = 'square'; o.frequency.value = 220; o.connect(g); g.connect(a.destination);
      g.gain.setValueAtTime(0.15, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.5);
      o.start(); o.stop(a.currentTime + 0.5);
    } catch (e) {}
  }

  $('cancel').addEventListener('click', function () {
    job = null; keepAwake(false); show('s-amount');
  });

  // ---- 4) pagato ----
  function paid(j, sig, from) {
    j.done = true;
    var rec = { t: now(), cents: j.cents, cur: j.cur, from: from, sig: sig };
    var h = store.get('hist', []); h.unshift(rec); store.set('hist', h.slice(0, 50));
    $('ok-amount').textContent = fmt(j.cents);
    $('ok-cur').textContent = j.cur;
    $('ok-time').textContent = rec.t;
    $('ok-from').textContent = short(from);
    $('ok-sig').textContent = short(sig);
    lastReceipt = rec;
    show('s-paid');
    beep();
    if (store.get('autoprint', true) && hasPrinter()) printReceipt(rec);
  }
  $('again').addEventListener('click', function () {
    job = null; cents = 0; renderAmount(); keepAwake(false); show('s-amount');
  });

  // ---- 5) storico ----
  $('open-hist').addEventListener('click', function () {
    var h = store.get('hist', []), ul = $('hist');
    ul.innerHTML = '';
    h.forEach(function (r) {
      var li = document.createElement('li');
      var a = document.createElement('span'); a.textContent = fmt(r.cents) + ' ' + r.cur;
      var b = document.createElement('span'); b.textContent = r.t;
      li.appendChild(a); li.appendChild(b);
      li.addEventListener('click', function () { if (confirm('Ristampare la ricevuta di ' + fmt(r.cents) + ' ' + r.cur + '?')) printReceipt(r); });
      ul.appendChild(li);
    });
    $('hist-empty').hidden = h.length > 0;
    show('s-hist');
  });
  $('close-hist').addEventListener('click', function () { show('s-amount'); });

  // ---- ricevuta non fiscale ----
  var lastReceipt = null;
  $('print').addEventListener('click', function () { if (lastReceipt) printReceipt(lastReceipt); });

  function hasPrinter() { return !!(window.BX3Native && window.BX3Native.printEscPos); }

  // Testo della ricevuta (solo caratteri semplici: la stampante interna non ha "€" e le lettere accentate)
  function plain(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/€/g, 'EUR').replace(/[^\x20-\x7e\n]/g, '');
  }
  function receiptLines(r) {
    var head = store.get('header', '').trim();
    var W = 32, line = '-'.repeat(W);
    function row(a, b) { a = plain(a); b = plain(b); var sp = W - a.length - b.length; return sp >= 1 ? a + ' '.repeat(sp) + b : a + '\n' + ' '.repeat(Math.max(0, W - b.length)) + b; }
    return {
      header: head ? plain(head).split('\n').map(function (x) { return x.trim(); }).filter(Boolean) : [],
      body: [
        line,
        row('Data', r.t),
        row('Importo', fmt(r.cents) + ' ' + r.cur),
        row('Pagamento', 'Solana ' + r.cur),
        row('Da', short(r.from)),
        row('Transazione', short(r.sig)),
        row('Incasso su', short(MERCHANT)),
        line
      ],
      total: fmt(r.cents) + ' ' + r.cur,
      qr: 'https://solscan.io/tx/' + r.sig
    };
  }
  // Comandi ESC/POS per stampanti termiche da 58 mm (come quella del SUNMI V2s)
  function escpos(r) {
    var L = receiptLines(r), out = [];
    function b() { for (var i = 0; i < arguments.length; i++) out.push(arguments[i]); }
    function t(s) { s = plain(s); for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); }
    b(0x1b, 0x40);                       // reset
    b(0x1b, 0x61, 1);                    // centro
    b(0x1d, 0x21, 0x11); t('BEEXTREE\n'); b(0x1d, 0x21, 0x00);
    b(0x1b, 0x45, 1); t('RICEVUTA NON FISCALE\n'); b(0x1b, 0x45, 0);
    L.header.forEach(function (h) { t(h + '\n'); });
    b(0x1b, 0x61, 0);                    // sinistra
    t(L.body.join('\n') + '\n');
    b(0x1b, 0x61, 1);
    b(0x1d, 0x21, 0x11); t(L.total + '\n'); b(0x1d, 0x21, 0x00);
    t('\n');
    // QR della transazione (GS ( k)
    var q = plain(L.qr), n = q.length + 3;
    b(0x1d, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0);           // modello 2
    b(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x43, 5);                 // dimensione modulo
    b(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31);              // correzione M
    b(0x1d, 0x28, 0x6b, n & 0xff, n >> 8, 0x31, 0x50, 0x30); t(q);
    b(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30);              // stampa
    t('\nVerifica il pagamento\nsu Solana\n\n');
    t('Documento non valido\nai fini fiscali\n');
    t('bx3.space\n');
    b(0x1b, 0x64, 4);                    // 4 righe vuote per strappare
    return new Uint8Array(out);
  }
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }

  function printReceipt(r) {
    var data = b64(escpos(r));
    if (hasPrinter()) {                              // app BEEXTREE Cassa: stampante interna SUNMI
      var res = '';
      try { res = String(window.BX3Native.printEscPos(data)); } catch (e) { res = String(e && e.message || e); }
      if (res !== 'ok') alert('Stampa non riuscita: ' + res);
      return;
    }
    if (store.get('rawbt', false)) {                 // app RawBT (driver ESC/POS)
      location.href = 'rawbt:base64,' + data;
      return;
    }
    browserPrint(r);                                 // stampa di Android / del browser
  }
  function browserPrint(r) {
    var L = receiptLines(r), el = $('receipt');
    el.textContent = '';
    function add(tag, txt, cls) { var x = document.createElement(tag); x.textContent = txt; if (cls) x.className = cls; el.appendChild(x); }
    add('div', 'BEEXTREE', 'r-logo');
    add('div', 'RICEVUTA NON FISCALE', 'r-b');
    L.header.forEach(function (h) { add('div', h, 'r-c'); });
    add('pre', L.body.join('\n'));
    add('div', L.total, 'r-tot');
    add('div', 'Documento non valido ai fini fiscali', 'r-c');
    add('div', 'bx3.space', 'r-c');
    window.print();
  }

  // ---- impostazioni (intestazione della ricevuta, stampa automatica) ----
  $('open-set').addEventListener('click', function () {
    $('set-header').value = store.get('header', '');
    $('set-auto').checked = store.get('autoprint', true);
    $('set-rawbt').checked = store.get('rawbt', false);
    $('set-printer').textContent = hasPrinter() ? 'Stampante interna collegata (app BEEXTREE Cassa).' : 'Stampante interna: serve l\'app BEEXTREE Cassa. Senza app si usa RawBT o la stampa di Android.';
    show('s-set');
  });
  $('save-set').addEventListener('click', function () {
    store.set('header', $('set-header').value.slice(0, 300));
    store.set('autoprint', $('set-auto').checked);
    store.set('rawbt', $('set-rawbt').checked);
    show('s-amount');
  });
  $('test-print').addEventListener('click', function () {
    printReceipt({ t: now(), cents: 0, cur: cur, from: '', sig: 'PROVA' });
  });

  // ---- schermo sempre acceso mentre c'è il QR, suono di conferma ----
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
      if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) {}
    try { if (window.BX3Native && window.BX3Native.keepScreenOn) window.BX3Native.keepScreenOn(!!on); } catch (e) {}
  }
  function beep() {
    try {
      var C = window.AudioContext || window.webkitAudioContext, a = new C();
      [0, 0.16].forEach(function (d, i) {
        var o = a.createOscillator(), g = a.createGain();
        o.frequency.value = i ? 1320 : 880; o.connect(g); g.connect(a.destination);
        g.gain.setValueAtTime(0.2, a.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + d + 0.15);
        o.start(a.currentTime + d); o.stop(a.currentTime + d + 0.16);
      });
    } catch (e) {}
  }

  // ---- avvio ----
  cur = store.get('cur', 'EURC') === 'USDC' ? 'USDC' : 'EURC';
  document.querySelectorAll('.cur').forEach(function (x) {
    x.classList.toggle('on', x.dataset.cur === cur); x.setAttribute('aria-checked', String(x.dataset.cur === cur));
  });
  $('wallet-short').textContent = short(MERCHANT);
  $('set-wallet').textContent = MERCHANT;
  renderAmount();
  rpc('getBlockHeight', []).catch(function () {});
  if ('serviceWorker' in navigator && /^https:$/.test(location.protocol)) navigator.serviceWorker.register('/pos/sw.js').catch(function () {});
})();
