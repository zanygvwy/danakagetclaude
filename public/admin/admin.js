/*
 * Admin panel. Tidak butuh server: halaman ini membaca & menulis
 * public/data/links.json langsung ke repo GitHub lewat GitHub Contents API.
 * Setiap simpan = 1 commit, lalu Cloudflare Pages otomatis deploy ulang.
 */
(function () {
  "use strict";

  const DK = window.DK;
  const CFG = window.SITE_CONFIG || {};
  const { h, toast } = DK;
  const $ = (s, r) => (r || document).querySelector(s);

  const API = "https://api.github.com";
  const CFG_KEY = "dk_admin_cfg_v1";
  const TOKEN_KEY = "dk_admin_token_v1";
  const STATUS_OPTIONS = [["active", "Aktif"], ["expired", "Habis"], ["hidden", "Disembunyikan"]];

  const state = {
    cfg: null,
    token: "",
    sha: null,
    data: { updatedAt: null, links: [] },
    original: new Map(),
    selected: new Set(),
    query: "",
    filter: "all",
    editingId: null,
    busy: false,
    dirty: false,
  };

  const ui = {
    boot: $("#boot"), login: $("#view-login"), app: $("#view-app"),
    loginForm: $("#login-form"), loginError: $("#login-error"), loginSubmit: $("#login-submit"),
    repoLabel: $("#repo-label"), dirtyPill: $("#dirty-pill"),
    btnReload: $("#btn-reload"), btnSave: $("#btn-save"), btnLogout: $("#btn-logout"),
    stats: $("#stats"), btnAdd: $("#btn-add"), btnBulk: $("#btn-bulk"),
    search: $("#search"), filter: $("#filter"), selectAll: $("#select-all"), visibleCount: $("#visible-count"),
    bulkbar: $("#bulkbar"), bulkCount: $("#bulk-count"), bulkDelete: $("#bulk-delete"), bulkClear: $("#bulk-clear"),
    rows: $("#rows"), empty: $("#empty"),
    dlgEdit: $("#dlg-edit"), editForm: $("#edit-form"), editTitle: $("#edit-title"), editError: $("#edit-error"), editCancel: $("#edit-cancel"),
    dlgBulk: $("#dlg-bulk"), bulkForm: $("#bulk-form"), bulkText: $("#bulk-text"), bulkPreview: $("#bulk-preview"), bulkError: $("#bulk-error"), bulkCancel: $("#bulk-cancel"),
    dlgConfirm: $("#dlg-confirm"), confirmTitle: $("#confirm-title"), confirmMsg: $("#confirm-msg"), confirmOk: $("#confirm-ok"),
  };

  /* ------------------------------------------------------------ storage */
  function store(kind) {
    try { return window[kind]; } catch (_) { return null; }
  }
  function sGet(kind, key) {
    try { const s = store(kind); return s ? s.getItem(key) : null; } catch (_) { return null; }
  }
  function sSet(kind, key, value) {
    try { const s = store(kind); if (s) s.setItem(key, value); } catch (_) { /* diabaikan */ }
  }
  function sDel(kind, key) {
    try { const s = store(kind); if (s) s.removeItem(key); } catch (_) { /* diabaikan */ }
  }

  function loadCfg() {
    let saved = {};
    try { saved = JSON.parse(sGet("localStorage", CFG_KEY) || "{}") || {}; } catch (_) { saved = {}; }
    const d = CFG.github || {};
    return {
      owner: saved.owner || d.owner || "",
      repo: saved.repo || d.repo || "",
      branch: saved.branch || d.branch || "main",
      path: saved.path || d.path || "public/data/links.json",
    };
  }

  /* ------------------------------------------------------------ GitHub API */
  class GhError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  }

  function explain(status, json) {
    const m = json && json.message ? String(json.message) : "";
    if (status === 401) return "Token tidak valid atau sudah kedaluwarsa.";
    if (status === 403) {
      return /rate limit/i.test(m)
        ? "Terkena batas permintaan GitHub. Coba lagi beberapa menit lagi."
        : "Token tidak punya izin. Pastikan Contents: Read and write untuk repo ini.";
    }
    if (status === 404) return "Repo tidak ditemukan, atau token tidak punya akses ke repo ini.";
    if (status === 409 || status === 422) return "Data di GitHub sudah berubah. Klik “Muat ulang”, lalu ulangi perubahanmu.";
    return "GitHub error " + status + (m ? ": " + m : "");
  }

  async function gh(path, opts) {
    const o = opts || {};
    let res;
    try {
      res = await fetch(API + path, {
        method: o.method || "GET",
        cache: "no-store",
        headers: Object.assign({
          Accept: "application/vnd.github+json",
          Authorization: "Bearer " + state.token,
          "X-GitHub-Api-Version": "2022-11-28",
        }, o.body ? { "Content-Type": "application/json" } : {}),
        body: o.body ? JSON.stringify(o.body) : undefined,
      });
    } catch (_) {
      throw new GhError(0, "Tidak bisa terhubung ke GitHub. Periksa koneksi internet.");
    }
    let json = null;
    try { json = await res.json(); } catch (_) { json = null; }
    if (!res.ok) throw new GhError(res.status, explain(res.status, json));
    return json;
  }

  const repoPath = () => "/repos/" + encodeURIComponent(state.cfg.owner) + "/" + encodeURIComponent(state.cfg.repo);
  const filePath = () => repoPath() + "/contents/" + state.cfg.path.split("/").map(encodeURIComponent).join("/");

  function b64ToUtf8(b64) {
    const bin = atob(String(b64).replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  async function fetchRemote() {
    try {
      const f = await gh(filePath() + "?ref=" + encodeURIComponent(state.cfg.branch));
      if (Array.isArray(f) || !f || f.type !== "file") throw new GhError(400, "Lokasi file data mengarah ke folder, bukan file.");
      if (typeof f.content !== "string" || f.encoding !== "base64") throw new GhError(400, "File data terlalu besar untuk dibaca (maks. 1 MB).");
      let parsed;
      try { parsed = JSON.parse(b64ToUtf8(f.content)); } catch (_) { throw new GhError(400, "File data bukan JSON yang valid. Perbaiki dulu di GitHub."); }
      return { sha: f.sha, data: DK.normalizeData(parsed), isNew: false };
    } catch (e) {
      if (!(e instanceof GhError) || e.status !== 404) throw e;
      // File belum ada. Pastikan repo & branch benar, lalu mulai dari data kosong.
      await gh(repoPath());
      try {
        await gh(repoPath() + "/branches/" + encodeURIComponent(state.cfg.branch));
      } catch (be) {
        if (be instanceof GhError && be.status === 404) throw new GhError(404, "Branch “" + state.cfg.branch + "” tidak ditemukan di repo ini.");
        throw be;
      }
      return { sha: null, data: DK.normalizeData(null), isNew: true };
    }
  }

  /* ------------------------------------------------------------ perubahan (draf) */
  const sig = (l) => JSON.stringify([l.title, l.url, l.note, l.status, l.createdAt, l.expiresAt]);

  function snapshot() {
    state.original = new Map(state.data.links.map((l) => [l.id, sig(l)]));
  }

  function diff() {
    let added = 0, changed = 0, removed = 0;
    const seen = new Set();
    for (const l of state.data.links) {
      seen.add(l.id);
      const o = state.original.get(l.id);
      if (o === undefined) added++;
      else if (o !== sig(l)) changed++;
    }
    for (const id of state.original.keys()) if (!seen.has(id)) removed++;
    return { added, changed, removed };
  }

  function recomputeDirty() {
    const d = diff();
    state.dirty = d.added + d.changed + d.removed > 0;
  }

  function findLink(id) {
    return state.data.links.find((l) => l.id === id);
  }

  function updateItem(id, patch) {
    const l = findLink(id);
    if (!l) return;
    Object.assign(l, patch);
    recomputeDirty();
    render();
  }

  /* ------------------------------------------------------------ tampilan */
  function visibleLinks() {
    const q = state.query.trim().toLowerCase();
    const now = Date.now();
    return state.data.links
      .filter((l) => {
        if (state.filter !== "all" && DK.effectiveStatus(l, now) !== state.filter) return false;
        return !q || (l.title + " " + l.url + " " + l.note).toLowerCase().includes(q);
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  function renderStats() {
    const now = Date.now();
    const c = { active: 0, expired: 0, hidden: 0 };
    state.data.links.forEach((l) => { c[DK.effectiveStatus(l, now)]++; });
    const tile = (n, label) => h("div", { class: "stat" }, h("b", { text: String(n) }), h("span", { text: label }));
    ui.stats.replaceChildren(
      tile(state.data.links.length, "Total"),
      tile(c.active, "Aktif"),
      tile(c.expired, "Habis"),
      tile(c.hidden, "Disembunyikan")
    );
  }

  function rowEl(l) {
    const now = Date.now();
    const safeUrl = DK.normalizeDanaUrl(l.url);
    const eff = DK.effectiveStatus(l, now);
    const late = l.status === "active" && eff === "expired";

    const meta = ["Dibuat " + DK.formatDate(l.createdAt)];
    const metaEl = h("p", { class: "row-meta" });
    if (l.expiresAt) meta.push("habis otomatis " + DK.formatDate(l.expiresAt));
    metaEl.append(meta.join(" · "));
    if (late) metaEl.append(" · ", h("span", { class: "late", text: "sudah lewat waktu → tampil Habis" }));

    const statusSel = h("select", {
      class: "select select-sm",
      "aria-label": "Status untuk " + l.title,
      onchange: (ev) => updateItem(l.id, { status: ev.target.value }),
    }, STATUS_OPTIONS.map((o) => h("option", { value: o[0], text: o[1], selected: l.status === o[0] ? true : null })));

    const actions = h("div", { class: "row-actions" });
    if (safeUrl) actions.append(h("a", { class: "btn btn-sm", href: safeUrl, target: "_blank", rel: "noopener noreferrer", text: "Buka" }));
    actions.append(
      h("button", {
        class: "btn btn-sm", type: "button", text: "Salin",
        onclick: async () => toast((await DK.copyText(safeUrl || l.url)) ? "Link disalin" : "Gagal menyalin", ""),
      }),
      h("button", { class: "btn btn-sm", type: "button", text: "Edit", onclick: () => openEdit(l.id) }),
      h("button", { class: "btn btn-sm btn-danger", type: "button", text: "Hapus", onclick: () => removeOne(l.id) })
    );

    return h("li", { class: "row" + (state.selected.has(l.id) ? " is-selected" : "") + (l.status === "hidden" ? " is-hidden" : "") },
      h("input", {
        class: "chk", type: "checkbox", "aria-label": "Pilih " + l.title,
        checked: state.selected.has(l.id) ? true : null,
        onchange: (ev) => toggleSelect(l.id, ev.target.checked),
      }),
      h("div", { class: "row-body" },
        h("div", { class: "row-head" },
          h("span", { class: "row-title", text: l.title }),
          safeUrl ? null : h("span", { class: "badge badge-bad", text: "URL tidak valid" })
        ),
        h("p", { class: "row-url", text: l.url }),
        l.note ? h("p", { class: "row-note", text: l.note }) : null,
        metaEl
      ),
      h("div", { class: "row-side" }, statusSel, actions)
    );
  }

  function renderRows() {
    const items = visibleLinks();
    const frag = document.createDocumentFragment();
    items.forEach((l) => frag.append(rowEl(l)));
    ui.rows.replaceChildren(frag);

    ui.empty.hidden = items.length > 0;
    if (!items.length) {
      const filtering = state.query.trim() || state.filter !== "all";
      ui.empty.querySelector("strong").textContent = filtering ? "Tidak ada yang cocok." : "Belum ada link.";
      ui.empty.querySelector("span").textContent = filtering ? "Ubah kata kunci atau filter." : "Klik “Tambah link” untuk mulai.";
    }
    ui.visibleCount.textContent = items.length + " dari " + state.data.links.length + " link";
    const allSelected = items.length > 0 && items.every((l) => state.selected.has(l.id));
    ui.selectAll.checked = allSelected;
    ui.selectAll.disabled = items.length === 0;
  }

  function renderBar() {
    const n = state.selected.size;
    ui.bulkbar.hidden = n === 0;
    ui.bulkCount.textContent = n + " dipilih";
    ui.dirtyPill.hidden = !state.dirty;
    ui.btnSave.disabled = !state.dirty || state.busy;
    ui.btnSave.textContent = state.busy ? "Menyimpan…" : "Simpan ke GitHub";
    ui.btnReload.disabled = state.busy;
  }

  function render() {
    renderStats();
    renderRows();
    renderBar();
  }

  function showApp() {
    ui.boot.hidden = true;
    ui.login.hidden = true;
    ui.app.hidden = false;
    ui.repoLabel.textContent = state.cfg.owner + "/" + state.cfg.repo + " @ " + state.cfg.branch;
    render();
  }

  function showLogin(message) {
    ui.boot.hidden = true;
    ui.app.hidden = true;
    ui.login.hidden = false;
    ui.loginError.textContent = message || "";
    ui.loginSubmit.disabled = false;
    ui.loginSubmit.textContent = "Masuk";
  }

  /* ------------------------------------------------------------ seleksi */
  function toggleSelect(id, on) {
    if (on) state.selected.add(id); else state.selected.delete(id);
    render();
  }

  function pruneSelection() {
    const visible = new Set(visibleLinks().map((l) => l.id));
    for (const id of Array.from(state.selected)) if (!visible.has(id)) state.selected.delete(id);
  }

  /* ------------------------------------------------------------ dialog konfirmasi */
  function ask(title, message, okLabel, danger) {
    return new Promise((resolve) => {
      ui.confirmTitle.textContent = title;
      ui.confirmMsg.textContent = message;
      ui.confirmOk.textContent = okLabel || "Ya";
      ui.confirmOk.className = "btn " + (danger ? "btn-danger-solid" : "btn-primary");
      const dlg = ui.dlgConfirm;
      const done = () => {
        dlg.removeEventListener("close", done);
        resolve(dlg.returnValue === "ok");
      };
      dlg.addEventListener("close", done);
      dlg.returnValue = "";
      dlg.showModal();
    });
  }

  /* ------------------------------------------------------------ tambah / edit */
  function toLocalInput(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function openEdit(id) {
    const f = ui.editForm.elements;
    const l = id ? findLink(id) : null;
    state.editingId = l ? l.id : null;
    ui.editTitle.textContent = l ? "Edit link" : "Tambah link";
    f.url.value = l ? l.url : "";
    f.title.value = l ? l.title : "";
    f.note.value = l ? l.note : "";
    f.status.value = l ? l.status : "active";
    f.expires.value = l && l.expiresAt ? toLocalInput(l.expiresAt) : "";
    ui.editError.textContent = "";
    ui.dlgEdit.showModal();
    f.url.focus();
  }

  ui.editForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ui.editForm.elements;
    const url = DK.normalizeDanaUrl(f.url.value);
    if (!url) {
      ui.editError.textContent = "Link harus berupa URL https dari dana.id, mis. https://link.dana.id/kaget?c=…";
      return;
    }
    const dup = state.data.links.find((l) => l.id !== state.editingId && DK.normalizeDanaUrl(l.url) === url);
    if (dup) {
      ui.editError.textContent = "Link ini sudah ada: “" + dup.title + "”.";
      return;
    }
    let expiresAt = null;
    if (f.expires.value) {
      const t = new Date(f.expires.value);
      if (Number.isNaN(t.getTime())) {
        ui.editError.textContent = "Tanggal habis tidak valid.";
        return;
      }
      expiresAt = t.toISOString();
    }
    const values = {
      title: DK.clip(f.title.value, 120) || "DANA Kaget",
      url,
      note: DK.clip(f.note.value, 280),
      status: DK.STATUSES.includes(f.status.value) ? f.status.value : "active",
      expiresAt,
    };
    if (state.editingId) {
      Object.assign(findLink(state.editingId), values);
      toast("Perubahan diterapkan (belum disimpan)");
    } else {
      state.data.links.unshift(Object.assign({ id: DK.uid(), createdAt: new Date().toISOString() }, values));
      toast("Link ditambahkan (belum disimpan)");
    }
    recomputeDirty();
    ui.dlgEdit.close();
    render();
  });
  ui.editCancel.addEventListener("click", () => ui.dlgEdit.close());

  /* ------------------------------------------------------------ tambah banyak */
  function parseBulk(text) {
    const res = { valid: [], invalid: 0, dup: 0 };
    const seen = new Set(state.data.links.map((l) => DK.normalizeDanaUrl(l.url)).filter(Boolean));
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      let title = "";
      let candidate = line;
      const bar = line.lastIndexOf("|");
      if (bar > -1) {
        title = line.slice(0, bar).trim();
        candidate = line.slice(bar + 1).trim();
      } else {
        const m = line.match(/https?:\/\/\S+/i);
        if (m) candidate = m[0];
      }
      const url = DK.normalizeDanaUrl(candidate);
      if (!url) { res.invalid++; continue; }
      if (seen.has(url)) { res.dup++; continue; }
      seen.add(url);
      res.valid.push({ title: DK.clip(title, 120), url });
    }
    return res;
  }

  function previewBulk() {
    const r = parseBulk(ui.bulkText.value);
    ui.bulkError.textContent = "";
    ui.bulkPreview.textContent = ui.bulkText.value.trim()
      ? r.valid.length + " siap ditambahkan · " + r.invalid + " tidak valid · " + r.dup + " duplikat"
      : "";
  }

  ui.bulkText.addEventListener("input", previewBulk);
  ui.bulkCancel.addEventListener("click", () => ui.dlgBulk.close());
  ui.btnBulk.addEventListener("click", () => {
    ui.bulkText.value = "";
    ui.bulkPreview.textContent = "";
    ui.bulkError.textContent = "";
    ui.dlgBulk.showModal();
    ui.bulkText.focus();
  });
  ui.bulkForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const r = parseBulk(ui.bulkText.value);
    if (!r.valid.length) {
      ui.bulkError.textContent = "Tidak ada link valid untuk ditambahkan.";
      return;
    }
    const base = Date.now();
    const items = r.valid.map((v, i) => ({
      id: DK.uid(),
      title: v.title || "DANA Kaget",
      url: v.url,
      note: "",
      status: "active",
      createdAt: new Date(base - i).toISOString(), // baris pertama tampil paling atas
      expiresAt: null,
    }));
    state.data.links.unshift(...items);
    recomputeDirty();
    ui.dlgBulk.close();
    render();
    toast(items.length + " link ditambahkan (belum disimpan)");
  });

  /* ------------------------------------------------------------ hapus & aksi massal */
  async function removeOne(id) {
    const l = findLink(id);
    if (!l) return;
    if (!(await ask("Hapus link?", "“" + l.title + "” akan dihapus dari draf. Baru permanen setelah kamu menekan Simpan ke GitHub.", "Hapus", true))) return;
    state.data.links = state.data.links.filter((x) => x.id !== id);
    state.selected.delete(id);
    recomputeDirty();
    render();
    toast("Link dihapus (belum disimpan)");
  }

  async function removeSelected() {
    const n = state.selected.size;
    if (!n) return;
    if (!(await ask("Hapus " + n + " link?", "Link terpilih akan dihapus dari draf. Baru permanen setelah kamu menekan Simpan ke GitHub.", "Hapus " + n + " link", true))) return;
    state.data.links = state.data.links.filter((l) => !state.selected.has(l.id));
    state.selected.clear();
    recomputeDirty();
    render();
    toast(n + " link dihapus (belum disimpan)");
  }

  function setStatusSelected(status) {
    state.data.links.forEach((l) => { if (state.selected.has(l.id)) l.status = status; });
    recomputeDirty();
    render();
  }

  ui.bulkbar.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-bulk]");
    if (b) setStatusSelected(b.dataset.bulk);
  });
  ui.bulkDelete.addEventListener("click", removeSelected);
  ui.bulkClear.addEventListener("click", () => { state.selected.clear(); render(); });

  ui.selectAll.addEventListener("change", () => {
    const items = visibleLinks();
    if (ui.selectAll.checked) items.forEach((l) => state.selected.add(l.id));
    else items.forEach((l) => state.selected.delete(l.id));
    render();
  });
  ui.search.addEventListener("input", () => { state.query = ui.search.value; pruneSelection(); render(); });
  ui.filter.addEventListener("change", () => { state.filter = ui.filter.value; pruneSelection(); render(); });
  ui.btnAdd.addEventListener("click", () => openEdit(null));

  /* ------------------------------------------------------------ simpan / muat */
  async function enter() {
    const remote = await fetchRemote();
    state.sha = remote.sha;
    state.data = remote.data;
    snapshot();
    state.selected.clear();
    state.dirty = false;
    showApp();
    if (remote.isNew) toast("File data belum ada di repo. Akan dibuat saat kamu menyimpan.");
  }

  async function save() {
    if (state.busy || !state.dirty) return;
    const bad = state.data.links.filter((l) => !DK.normalizeDanaUrl(l.url));
    if (bad.length) {
      toast(bad.length + " link punya URL tidak valid. Perbaiki atau hapus dulu sebelum menyimpan.", "error");
      return;
    }
    const d = diff();
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      links: state.data.links.map((l) => ({
        id: l.id,
        title: l.title,
        url: DK.normalizeDanaUrl(l.url),
        note: l.note,
        status: l.status,
        createdAt: l.createdAt,
        expiresAt: l.expiresAt,
      })),
    };
    state.busy = true;
    renderBar();
    try {
      const body = {
        message: "admin: update link (+" + d.added + " ~" + d.changed + " -" + d.removed + ")",
        content: utf8ToB64(JSON.stringify(payload, null, 2) + "\n"),
        branch: state.cfg.branch,
      };
      if (state.sha) body.sha = state.sha;
      const res = await gh(filePath(), { method: "PUT", body });
      state.sha = res && res.content ? res.content.sha : state.sha;
      state.data.updatedAt = payload.updatedAt;
      snapshot();
      state.dirty = false;
      toast("Tersimpan ke GitHub. Situs akan terbarui setelah Cloudflare selesai deploy (±1 menit).");
    } catch (e) {
      toast(e.message || "Gagal menyimpan.", "error");
    } finally {
      state.busy = false;
      render();
    }
  }

  async function reload() {
    if (state.busy) return;
    if (state.dirty && !(await ask("Buang perubahan?", "Ada perubahan yang belum disimpan. Memuat ulang akan membuangnya.", "Buang & muat ulang", true))) return;
    state.busy = true;
    renderBar();
    try {
      await enter();
      toast("Data dimuat ulang dari GitHub");
    } catch (e) {
      toast(e.message || "Gagal memuat.", "error");
    } finally {
      state.busy = false;
      renderBar();
    }
  }

  async function logout() {
    if (state.dirty && !(await ask("Keluar?", "Ada perubahan yang belum disimpan dan akan hilang.", "Keluar", true))) return;
    sDel("sessionStorage", TOKEN_KEY);
    sDel("localStorage", TOKEN_KEY);
    state.token = "";
    state.sha = null;
    state.dirty = false;
    state.selected.clear();
    state.data = { updatedAt: null, links: [] };
    ui.loginForm.elements.token.value = "";
    showLogin("");
  }

  ui.btnSave.addEventListener("click", save);
  ui.btnReload.addEventListener("click", reload);
  ui.btnLogout.addEventListener("click", logout);

  document.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
      ev.preventDefault();
      if (!ui.app.hidden) save();
    }
  });
  window.addEventListener("beforeunload", (ev) => {
    if (state.dirty) {
      ev.preventDefault();
      ev.returnValue = "";
    }
  });

  /* ------------------------------------------------------------ login */
  function validateCfg(c, token) {
    const name = /^[A-Za-z0-9._-]+$/;
    if (!name.test(c.owner)) return "Isi pemilik repo dengan benar (username atau organisasi GitHub).";
    if (!name.test(c.repo)) return "Isi nama repo dengan benar.";
    if (!c.branch || /\s/.test(c.branch)) return "Isi nama branch dengan benar.";
    if (!c.path || c.path.startsWith("/") || c.path.split("/").includes("..")) return "Lokasi file data tidak valid (contoh: public/data/links.json).";
    if (!token) return "Isi token GitHub.";
    return "";
  }

  ui.loginForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ui.loginForm);
    const val = (k) => String(fd.get(k) || "").trim();
    const cfg = {
      owner: val("owner"),
      repo: val("repo"),
      branch: val("branch") || "main",
      path: val("path") || "public/data/links.json",
    };
    const token = val("token");
    const problem = validateCfg(cfg, token);
    if (problem) {
      ui.loginError.textContent = problem;
      return;
    }
    ui.loginError.textContent = "";
    ui.loginSubmit.disabled = true;
    ui.loginSubmit.textContent = "Memeriksa…";
    state.cfg = cfg;
    state.token = token;
    try {
      await enter();
      sSet("localStorage", CFG_KEY, JSON.stringify(cfg));
      sDel("sessionStorage", TOKEN_KEY);
      sDel("localStorage", TOKEN_KEY);
      sSet(fd.get("remember") ? "localStorage" : "sessionStorage", TOKEN_KEY, token);
      ui.loginForm.elements.token.value = "";
    } catch (e) {
      state.token = "";
      showLogin(e.message || "Gagal masuk.");
    }
  });

  /* ------------------------------------------------------------ mulai */
  function init() {
    state.cfg = loadCfg();
    const f = ui.loginForm.elements;
    f.owner.value = state.cfg.owner;
    f.repo.value = state.cfg.repo;
    f.branch.value = state.cfg.branch;
    f.path.value = state.cfg.path;

    const token = sGet("sessionStorage", TOKEN_KEY) || sGet("localStorage", TOKEN_KEY);
    if (token && state.cfg.owner && state.cfg.repo) {
      state.token = token;
      enter().catch((e) => {
        if (e && e.status === 401) {
          sDel("sessionStorage", TOKEN_KEY);
          sDel("localStorage", TOKEN_KEY);
        }
        state.token = "";
        showLogin(e && e.message ? e.message : "Gagal terhubung.");
      });
    } else {
      showLogin("");
    }
  }

  init();
})();
