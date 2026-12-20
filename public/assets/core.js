/* Fungsi bersama untuk halaman publik dan admin. */
(function () {
  "use strict";

  /* ---------- DOM ---------- */
  // Semua teks lewat textContent / text node, jadi aman dari XSS.
  function h(tag, props) {
    const el = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        const v = props[k];
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (let i = 2; i < arguments.length; i++) {
      for (const kid of [].concat(arguments[i])) {
        if (kid == null || kid === false) continue;
        el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      }
    }
    return el;
  }

  /* ---------- API ---------- */
  async function api(path, opts) {
    const o = opts || {};
    const method = o.method || "GET";
    let res;
    try {
      res = await fetch(path, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers: Object.assign(
          { Accept: "application/json" },
          method === "GET" ? {} : { "Content-Type": "application/json", "X-Requested-With": "pojok" }
        ),
        body: o.body ? JSON.stringify(o.body) : undefined,
      });
    } catch (_) {
      const err = new Error("Tidak bisa terhubung ke server. Periksa koneksi internetmu.");
      err.status = 0;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    if (!res.ok) {
      const err = new Error((data && data.error) || "Terjadi kesalahan (" + res.status + ").");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- Waktu server ---------- */
  let offset = 0;
  const syncClock = (serverNow) => { if (Number.isFinite(serverNow)) offset = serverNow - Date.now(); };
  const now = () => Date.now() + offset;

  const TZ_OPTS = { hour: "2-digit", minute: "2-digit" };
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString("id-ID", TZ_OPTS);
  const fmtDateTime = (ts) =>
    new Date(ts).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fmtFullDate = (ts) =>
    new Date(ts).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const dayKey = (ts) => {
    const d = new Date(ts);
    return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
  };

  function duration(ms) {
    const mins = Math.max(0, Math.round(ms / 60000));
    if (mins < 1) return "kurang dari 1 menit";
    const hr = Math.floor(mins / 60);
    const m = mins % 60;
    return (hr ? hr + " jam" : "") + (hr && m ? " " : "") + (m ? m + " menit" : "");
  }

  /* ---------- Hitung mundur ---------- */
  // Tiap angka punya kotak lebar tetap, jadi digit yang berganti tidak menggeser tata letak.
  function makeClock() {
    const cells = [];
    const el = h("div", { class: "digits", "aria-hidden": "true" });
    ["jam", "menit", "detik"].forEach((name, i) => {
      if (i) el.append(h("span", { class: "sep", text: ":" }));
      const a = h("span", { class: "d", text: "0" });
      const b = h("span", { class: "d", text: "0" });
      cells.push(a, b);
      el.append(h("div", { class: "unit" }, h("div", { class: "pair" }, a, b), h("small", { text: name })));
    });
    const last = ["", "", "", "", "", ""];
    function set(ms) {
      const total = Math.max(0, Math.ceil(ms / 1000));
      const hh = Math.floor(total / 3600);
      const mm = Math.floor((total % 3600) / 60);
      const ss = total % 60;
      const str = String(hh).padStart(2, "0") + String(mm).padStart(2, "0") + String(ss).padStart(2, "0");
      for (let i = 0; i < 6; i++) {
        if (last[i] !== str[i]) { last[i] = str[i]; cells[i].textContent = str[i]; }
      }
    }
    return { el, set };
  }

  // Satu pengatur waktu untuk semua hitung mundur di halaman.
  const tickers = new Set();
  setInterval(() => {
    if (!tickers.size) return;
    const t = now();
    tickers.forEach((fn) => { if (fn(t) === false) tickers.delete(fn); });
  }, 250);
  const addTicker = (fn) => { tickers.add(fn); fn(now()); };
  const clearTickers = () => tickers.clear();

  /* ---------- Toast & salin ---------- */
  function toast(message, type) {
    let box = document.getElementById("toasts");
    if (!box) {
      box = h("div", { id: "toasts", class: "toasts", "aria-live": "polite" });
      document.body.append(box);
    }
    const isErr = type === "error";
    const t = h("div", { class: "toast" + (isErr ? " is-error" : ""), role: isErr ? "alert" : "status", text: message });
    box.append(t);
    setTimeout(() => t.remove(), isErr ? 7000 : 3200);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* coba cara lama */ }
    const ta = h("textarea", { readonly: true, class: "sr-only" });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  }

  window.DK = {
    h, api, now, syncClock, fmtTime, fmtDateTime, fmtFullDate, dayKey, duration,
    makeClock, addTicker, clearTickers, toast, copyText,
  };
})();
