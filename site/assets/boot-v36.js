/* BEEXTREE v36 - avvio della pagina, prima di tutto il resto (prima questi pezzi erano scritti dentro la pagina:
   ora la pagina non contiene script, così il browser può eseguire solo i file di bx3.space).
   1) statistiche di Vercel: solo l'indirizzo della pagina, senza la parte dopo "#" e senza parametri tranne utm_*;
   2) logo animato per chi apre un link di pagamento;
   3) libreria Solana: si scarica subito solo nelle pagine di pagamento, altrove quando si collega Phantom. */

// 1) Vercel Web Analytics
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
// v30: alle statistiche arriva solo l'indirizzo della pagina, MAI la parte dopo "#" (codici e chiavi dei link)
// né altri parametri: restano solo quelli di campagna utm_* (da dove arrivano le visite).
window.va("beforeSend", function (ev) {
  try {
    var u = new URL(ev.url);
    var keep = new URLSearchParams();
    u.searchParams.forEach(function (v, k) {
      if (/^utm_(source|medium|campaign|term|content)$/.test(k)) keep.append(k, String(v).slice(0, 100));
    });
    u.hash = "";
    u.search = keep.toString();
    return Object.assign({}, ev, { url: u.toString() });
  } catch (e) {
    return null; // indirizzo non leggibile: l'evento non si manda
  }
});

// 2) Splash del logo: chi apre un link (?bx3=... o /p/...) vede subito il logo animato e mai la pagina del venditore.
(function () {
  var root = document.documentElement, t0 = Date.now(), MIN = 900, MAX = 12000, done = false;
  // v35: i parametri che aggiungono social e campagne (utm_*, fbclid, gclid...) non contano: con solo quelli si apre la pagina normale
  window.bx3Track = /^(utm_[a-z0-9_]+|fbclid|gclid|gbraid|wbraid|dclid|gad_source|gad_campaignid|srsltid|_gl|msclkid|igshid|igsh|ttclid|twclid|li_fat_id|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|yclid|rdt_cid|epik|sc_cid|ref|ref_src)$/i;
  try {
    var extra = location.search.slice(1).split("&").filter(function (kv) {
      var k = kv.split("=")[0];
      try { k = decodeURIComponent(k.replace(/\+/g, " ")); } catch (e) {}
      return k !== "" && !window.bx3Track.test(k);
    });
    if (extra.length || location.pathname.indexOf("/p/") === 0) root.classList.add("bx3-boot");
  } catch (e) {}
  function finish() {
    if (done) return;
    done = true;
    var el = document.getElementById("bx3-splash");
    if (el) el.classList.add("bx3-out");
    setTimeout(function () { root.classList.remove("bx3-boot"); }, 400);
  }
  window.bx3SplashDone = function () { setTimeout(finish, Math.max(0, MIN - (Date.now() - t0))); };
  setTimeout(finish, MAX);
})();

// 3) Libreria Solana (web3.js): una sola volta, quando serve.
(function () {
  var SRC = "/vendor/solana-web3-1.95.3.min.js", loading = null;
  window.bx3Web3 = function () {
    if (window.solanaWeb3) return Promise.resolve(window.solanaWeb3);
    if (loading) return loading;
    loading = new Promise(function (ok, ko) {
      var s = document.createElement("script");
      s.src = SRC;
      s.onload = function () {
        if (window.solanaWeb3) ok(window.solanaWeb3);
        else { loading = null; ko(new Error("libreria Solana non disponibile")); }
      };
      s.onerror = function () { loading = null; ko(new Error("libreria Solana non scaricata")); };
      document.head.appendChild(s);
    });
    return loading;
  };
  // pagine di pagamento: si scarica subito, così quando si preme "paga" è già pronta
  if (document.documentElement.classList.contains("bx3-boot")) window.bx3Web3().catch(function () {});
})();
