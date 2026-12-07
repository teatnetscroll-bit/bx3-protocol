// BEEXTREE v38: generatore del pulsante «Paga con BEEXTREE» per i negozi (/shops/ e /it/negozi/).
// Tutto avviene nel browser. Si accettano solo link di pagamento BEEXTREE (bx3.space/p/CODICE o bx3.space/pay/?bx3=…),
// e il codice del pulsante si costruisce da quei dati controllati, mai dal testo incollato.
// Un link corto si cambia con il link lungo chiedendolo a /api/link, come fa la pagina di pagamento: il link lungo non scade.
(function () {
  "use strict";
  const form = document.getElementById("bx3-gen");
  if (!form) return;

  const SITE = "https://www.bx3.space";
  const LABEL = {
    it: "Paga con BEEXTREE", en: "Pay with BEEXTREE", es: "Pagar con BEEXTREE", fr: "Payer avec BEEXTREE",
    de: "Mit BEEXTREE bezahlen", pt: "Pagar com BEEXTREE", ru: "Оплатить через BEEXTREE", zh: "用 BEEXTREE 付款",
    ja: "BEEXTREE で支払う", ar: "ادفع عبر BEEXTREE"
  };
  const NOTE = {
    it: "Pagamento protetto in USDC o EURC su Solana: controlli il file prima che il pagamento sia definitivo.",
    en: "Protected payment in USDC or EURC on Solana: you check the file before the payment is final.",
    es: "Pago protegido en USDC o EURC en Solana: compruebas el archivo antes de que el pago sea definitivo.",
    fr: "Paiement protégé en USDC ou EURC sur Solana : vous vérifiez le fichier avant que le paiement soit définitif.",
    de: "Geschützte Zahlung in USDC oder EURC auf Solana: Du prüfst die Datei, bevor die Zahlung endgültig ist.",
    pt: "Pagamento protegido em USDC ou EURC na Solana: você confere o arquivo antes de o pagamento ser definitivo.",
    ru: "Защищённый платёж в USDC или EURC в сети Solana: вы проверяете файл до того, как платёж станет окончательным.",
    zh: "在 Solana 上用 USDC 或 EURC 受保护付款：付款最终确认前，你可以先检查文件。",
    ja: "Solana 上の USDC または EURC による保護された支払い：支払いが確定する前にファイルを確認できます。",
    ar: "دفع محمي بعملة USDC أو EURC على شبكة Solana: تتحقق من الملف قبل أن يصبح الدفع نهائيًا."
  };
  const SHORT_RE = /^\/p\/([1-9A-HJ-NP-Za-km-z]{12})\/?$/;
  const HEX_RE = /^[0-9a-fA-F]{80,6000}$/;

  const $ = (id) => document.getElementById(id);
  const input = $("bx3-gen-link");
  const langSel = $("bx3-gen-lang");
  const noteChk = $("bx3-gen-note");
  const status = $("bx3-gen-status");
  const out = $("bx3-gen-out");
  const preview = $("bx3-gen-preview");
  const code = $("bx3-gen-code");
  const copyBtn = $("bx3-gen-copy");
  const copied = $("bx3-gen-copied");
  const submit = form.querySelector('button[type="submit"]');
  const msg = (key) => form.getAttribute("data-msg-" + key) || "";
  let current = ""; // link già controllato del pulsante mostrato

  function say(el, text, isError) {
    el.textContent = text;
    el.classList.toggle("err", !!isError);
  }

  // Solo link BEEXTREE: forma normalizzata, oppure null
  function parseLink(raw) {
    let s = String(raw || "").trim();
    if (!s || s.length > 7000) return null;
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    let u;
    try {
      u = new URL(s);
    } catch {
      return null;
    }
    const host = u.hostname.toLowerCase();
    if ((host !== "bx3.space" && host !== "www.bx3.space") || u.port || u.username || u.password) return null;
    const m = SHORT_RE.exec(u.pathname);
    if (m) return { type: "short", code: m[1], url: SITE + "/p/" + m[1] };
    if (u.pathname === "/" || u.pathname === "/pay" || u.pathname === "/pay/") {
      const p = u.searchParams.get("bx3");
      if (p && HEX_RE.test(p)) return { type: "long", url: SITE + "/pay/?bx3=" + p };
    }
    return null;
  }

  // Link corto -> link lungo. { state: "ok" | "notfound" | "down", url }
  async function resolveShort(c) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch("/api/link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "get", code: c }),
        signal: ctrl.signal
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j && j.ok && typeof j.bx3 === "string" && HEX_RE.test(j.bx3)) return { state: "ok", url: SITE + "/pay/?bx3=" + j.bx3 };
      if (r.status === 404 || r.status === 400) return { state: "notfound" };
      return { state: "down" };
    } catch {
      return { state: "down" };
    } finally {
      clearTimeout(timer);
    }
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const k of Object.keys(attrs)) el.setAttribute(k, attrs[k]);
    return el;
  }

  // Il pulsante, costruito con il DOM: l'anteprima e il codice da copiare sono la stessa cosa
  function buildButton(url, lang, style, withNote) {
    const dark = style !== "light";
    const wrap = document.createElement("div");
    wrap.setAttribute("lang", lang);
    if (lang === "ar") wrap.setAttribute("dir", "rtl");
    wrap.setAttribute("style", "margin:16px 0");
    const a = document.createElement("a");
    a.setAttribute("href", url);
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener");
    a.setAttribute(
      "style",
      "display:inline-flex;align-items:center;justify-content:center;gap:10px;box-sizing:border-box;min-height:48px;" +
        "padding:12px 24px;border:2px solid #000;border-radius:0;background:" + (dark ? "#000" : "#fff") +
        ";color:" + (dark ? "#fff" : "#000") +
        ";font:700 16px/1.2 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;text-decoration:none"
    );
    const svg = svgEl("svg", { width: "15", height: "17", viewBox: "0 0 15 17", "aria-hidden": "true", focusable: "false" });
    svg.appendChild(svgEl("path", { d: "M3.5 7.5V5a4 4 0 0 1 8 0v2.5", fill: "none", stroke: "currentColor", "stroke-width": "2" }));
    svg.appendChild(svgEl("rect", { x: "1", y: "7.5", width: "13", height: "9", rx: "1", fill: "currentColor" }));
    a.appendChild(svg);
    a.appendChild(document.createTextNode(LABEL[lang] || LABEL.en));
    wrap.appendChild(a);
    if (withNote) {
      const p = document.createElement("p");
      p.setAttribute("style", "margin:8px 0 0;max-width:36em;font-size:13px;line-height:1.45;opacity:.75");
      p.textContent = NOTE[lang] || NOTE.en;
      wrap.appendChild(p);
    }
    return wrap;
  }

  function render() {
    if (!current) return;
    const lang = LABEL[langSel.value] ? langSel.value : "en";
    const styleInput = form.querySelector('input[name="bx3-gen-style"]:checked');
    const style = styleInput && styleInput.value === "light" ? "light" : "dark";
    const el = buildButton(current, lang, style, noteChk.checked);
    code.value = el.outerHTML;
    preview.setAttribute("data-style", style);
    preview.replaceChildren(el);
    out.hidden = false;
    say(copied, "");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const parsed = parseLink(input.value);
    if (!parsed) {
      current = "";
      out.hidden = true;
      say(status, msg("bad"), true);
      input.focus();
      return;
    }
    submit.disabled = true;
    try {
      let url = parsed.url;
      let info = msg("ready");
      if (parsed.type === "short") {
        say(status, msg("checking"));
        const r = await resolveShort(parsed.code);
        if (r.state === "notfound") {
          current = "";
          out.hidden = true;
          say(status, msg("gone"), true);
          return;
        }
        if (r.state === "ok") {
          url = r.url;
          info = msg("long");
        } else {
          info = msg("short");
        }
      }
      current = url;
      render();
      say(status, info);
    } finally {
      submit.disabled = false;
    }
  });

  // Lingua, colore e nota si cambiano senza ricontrollare il link
  langSel.addEventListener("change", render);
  noteChk.addEventListener("change", render);
  form.querySelectorAll('input[name="bx3-gen-style"]').forEach((r) => r.addEventListener("change", render));
  input.addEventListener("input", () => {
    if (current) {
      current = "";
      out.hidden = true;
      say(status, "");
    }
  });

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.value);
      say(copied, msg("copied"));
    } catch {
      code.focus();
      code.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      say(copied, ok ? msg("copied") : msg("copyfail"), !ok);
    }
  });
})();
