/* Fungsi bantu yang dipakai bersama oleh halaman publik dan admin. */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG || {};
  const STATUSES = ["active", "expired", "hidden"];
  const STATUS_LABEL = { active: "Aktif", expired: "Habis", hidden: "Disembunyikan" };

  function allowedHosts() {
    const list = Array.isArray(CFG.allowedHosts) && CFG.allowedHosts.length ? CFG.allowedHosts : ["dana.id"];
    return list.map((x) => String(x).trim().toLowerCase()).filter(Boolean);
  }

  /**
   * Validasi + normalisasi URL. Mengembalikan URL https yang aman,
   * atau null jika bukan dari domain yang diizinkan.
   */
  function normalizeDanaUrl(input) {
    let raw = String(input == null ? "" : input).trim();
    if (!raw || /\s/.test(raw)) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
    let u;
    try {
      u = new URL(raw);
    } catch (_) {
      return null;
    }
    if (u.protocol === "http:") u.protocol = "https:";
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    const ok = allowedHosts().some((h) => host === h || host.endsWith("." + h));
    return ok ? u.href : null;
  }

  function isIso(v) {
    return typeof v === "string" && v !== "" && !Number.isNaN(Date.parse(v));
  }

  function clip(v, max) {
    return String(v == null ? "" : v).trim().slice(0, max);
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /**
   * Merapikan isi links.json.
   * strict=true (halaman publik): buang item dengan URL tidak valid.
   * strict=false (admin): item tidak valid tetap disimpan supaya bisa diperbaiki.
   */
  function normalizeData(raw, opts) {
    const strict = !!(opts && opts.strict);
    const out = { version: 1, updatedAt: null, links: [] };
    if (!raw || typeof raw !== "object") return out;
    if (isIso(raw.updatedAt)) out.updatedAt = raw.updatedAt;
    const fallbackDate = out.updatedAt || new Date().toISOString();
    const ids = new Set();
    const list = Array.isArray(raw.links) ? raw.links : [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const url = normalizeDanaUrl(item.url);
      if (!url && strict) continue;
      let id = typeof item.id === "string" && item.id ? item.id : uid();
      if (ids.has(id)) id = uid();
      ids.add(id);
      out.links.push({
        id,
        title: clip(item.title, 120) || "DANA Kaget",
        url: url || String(item.url == null ? "" : item.url),
        note: clip(item.note, 280),
        status: STATUSES.includes(item.status) ? item.status : "active",
        createdAt: isIso(item.createdAt) ? item.createdAt : fallbackDate,
        expiresAt: isIso(item.expiresAt) ? item.expiresAt : null,
      });
    }
    return out;
  }

  /** Status yang benar-benar berlaku (memperhitungkan waktu kedaluwarsa). */
  function effectiveStatus(link, now) {
    if (link.status === "hidden") return "hidden";
    if (link.status === "expired") return "expired";
    if (link.expiresAt && Date.parse(link.expiresAt) <= (now || Date.now())) return "expired";
    return "active";
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function timeAgo(iso, now) {
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return "";
    const s = Math.round(((now || Date.now()) - t) / 1000);
    if (s < 45) return "baru saja";
    const m = Math.round(s / 60);
    if (m < 60) return m + " menit lalu";
    const hr = Math.round(m / 60);
    if (hr < 24) return hr + " jam lalu";
    const d = Math.round(hr / 24);
    if (d < 30) return d + " hari lalu";
    return formatDate(iso);
  }

  /** Pembuat elemen DOM kecil. Semua teks lewat textContent => aman dari XSS. */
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
      const kids = [].concat(arguments[i]);
      for (const kid of kids) {
        if (kid == null || kid === false) continue;
        el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      }
    }
    return el;
  }

  function toast(message, type) {
    let box = document.getElementById("toasts");
    if (!box) {
      box = h("div", { id: "toasts", class: "toasts", "aria-live": "polite" });
      document.body.append(box);
    }
    const isErr = type === "error";
    const t = h("div", { class: "toast" + (isErr ? " toast-error" : ""), role: isErr ? "alert" : "status", text: message });
    box.append(t);
    setTimeout(() => t.remove(), isErr ? 8000 : 3500);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      /* jatuh ke cara lama di bawah */
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.className = "sr-only";
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  window.DK = {
    STATUSES, STATUS_LABEL, normalizeDanaUrl, normalizeData, effectiveStatus,
    formatDate, timeAgo, uid, h, toast, copyText, clip,
  };
})();
