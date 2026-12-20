/* Admin: login password, tayangkan link, edit, akhiri, hapus. Data ada di database D1 lewat /api/admin/*. */
(function () {
  "use strict";

  const DK = window.DK;
  const h = DK.h;
  const $ = (s) => document.querySelector(s);

  const ui = {
    boot: $("#boot"), login: $("#view-login"), app: $("#view-app"), logout: $("#btn-logout"),
    loginForm: $("#login-form"), pw: $("#pw"), pwToggle: $("#pw-toggle"), loginErr: $("#login-error"), loginBtn: $("#login-submit"),
    addForm: $("#add-form"), addText: $("#add-text"), addTitle: $("#add-title"), addNote: $("#add-note"),
    addHint: $("#add-hint"), addErr: $("#add-error"), addBtn: $("#add-submit"),
    tabActive: $("#tab-active"), tabPast: $("#tab-past"), nActive: $("#n-active"), nPast: $("#n-past"),
    rows: $("#rows"), empty: $("#empty"), emptyTitle: $("#empty-title"), emptyText: $("#empty-text"),
    dlgEdit: $("#dlg-edit"), editForm: $("#edit-form"), eTitle: $("#e-title"), eNote: $("#e-note"), editCancel: $("#edit-cancel"),
    dlgConfirm: $("#dlg-confirm"), confirmTitle: $("#confirm-title"), confirmMsg: $("#confirm-msg"), confirmOk: $("#confirm-ok"),
  };

  const state = { links: [], tab: "active", editingId: null, busy: false };
  const SOON_MS = 60 * 60 * 1000;
  const HINT = "Hitung mundur 23 jam 57 menit mulai saat kamu menekan Tayangkan.";

  /* ------------------------------------------------------------ tampilan utama */
  function show(view) {
    ui.boot.hidden = true;
    ui.login.hidden = view !== "login";
    ui.app.hidden = view !== "app";
    ui.logout.hidden = view !== "app";
    if (view === "login") ui.pw.focus();
    if (view === "app") ui.addText.focus();
  }

  const statusOf = (l, t) => (l.endedAt != null ? "ended" : l.expiresAt <= t ? "expired" : "active");

  function split() {
    const t = DK.now();
    const active = [];
    const past = [];
    for (const l of state.links) (statusOf(l, t) === "active" ? active : past).push(l);
    past.sort((a, b) => (b.endedAt || b.expiresAt) - (a.endedAt || a.expiresAt));
    return { active, past, t };
  }

  function button(label, cls, onclick) {
    return h("button", { class: "btn btn-sm " + cls, type: "button", text: label, onclick });
  }

  function rowEl(l, t, isPast) {
    const st = statusOf(l, t);
    const actions = h("div", { class: "arow-actions" },
      button("Salin link", "btn-quiet", async () => DK.toast((await DK.copyText(l.url)) ? "Link disalin" : "Link gagal disalin", "")),
      button("Edit", "btn-quiet", () => openEdit(l.id))
    );
    if (!isPast) actions.append(button("Akhiri sekarang", "btn-quiet", () => endNow(l)));
    if (st === "ended" && l.expiresAt > t) actions.append(button("Buka lagi", "btn-quiet", () => reopen(l)));
    actions.append(button("Hapus", "btn-danger", () => remove(l)));

    const main = h("div", { class: "arow-main" },
      h("div", { class: "arow-head" },
        h("span", { class: "arow-title", text: l.title }),
        isPast ? h("span", { class: "chip", text: st === "ended" ? "Diakhiri lebih awal" : "Kedaluwarsa" }) : null),
      h("p", { class: "arow-url", text: l.url }),
      l.note ? h("p", { class: "arow-note", text: l.note }) : null,
      h("p", { class: "arow-meta", text: isPast
        ? "Tayang " + DK.fmtDateTime(l.createdAt) + " sampai " + DK.fmtTime(l.endedAt || l.expiresAt) + ", " + DK.duration((l.endedAt || l.expiresAt) - l.createdAt)
        : "Tayang pukul " + DK.fmtTime(l.createdAt) + ", habis pukul " + DK.fmtTime(l.expiresAt) }));

    const el = h("li", { class: "arow" + (isPast ? " is-past" : "") }, main);

    if (!isPast) {
      const clock = DK.makeClock();
      el.append(h("div", { class: "arow-clock", role: "timer", "aria-label": "Sisa waktu " + l.title }, clock.el));
      let soon = false;
      DK.addTicker((now) => {
        const left = l.expiresAt - now;
        if (left <= 0) { setTimeout(render, 0); return false; }
        clock.set(left);
        const s = left < SOON_MS;
        if (s !== soon) { soon = s; el.classList.toggle("is-soon", s); }
        return true;
      });
    }
    el.append(actions);
    return el;
  }

  function render() {
    DK.clearTickers();
    const { active, past, t } = split();
    ui.nActive.textContent = String(active.length);
    ui.nPast.textContent = String(past.length);
    ui.tabActive.setAttribute("aria-pressed", String(state.tab === "active"));
    ui.tabPast.setAttribute("aria-pressed", String(state.tab === "past"));

    const isPast = state.tab === "past";
    const items = isPast ? past : active;
    ui.rows.replaceChildren(...items.map((l) => rowEl(l, t, isPast)));
    ui.empty.hidden = items.length > 0;
    if (!items.length) {
      ui.emptyTitle.textContent = isPast ? "Histori masih kosong" : "Belum ada link aktif";
      ui.emptyText.textContent = isPast
        ? "Link yang kedaluwarsa atau kamu akhiri akan tercatat di sini."
        : "Tempel link DANA Kaget di formulir di atas untuk menayangkannya.";
    }
  }

  /* ------------------------------------------------------------ data */
  async function refresh() {
    try {
      const data = await DK.api("/api/admin/links");
      DK.syncClock(data.now);
      state.links = data.links || [];
      render();
    } catch (e) {
      if (e.status === 401) { show("login"); return; }
      DK.toast(e.message, "error");
    }
  }

  async function act(fn, okMessage) {
    if (state.busy) return;
    state.busy = true;
    try {
      await fn();
      if (okMessage) DK.toast(okMessage);
    } catch (e) {
      if (e.status === 401) show("login");
      else DK.toast(e.message, "error");
    } finally {
      state.busy = false;
      await refresh();
    }
  }

  function ask(title, message, okLabel, danger) {
    return new Promise((resolve) => {
      ui.confirmTitle.textContent = title;
      ui.confirmMsg.textContent = message;
      ui.confirmOk.textContent = okLabel;
      ui.confirmOk.className = "btn " + (danger ? "btn-danger-solid" : "");
      const dlg = ui.dlgConfirm;
      const done = () => { dlg.removeEventListener("close", done); resolve(dlg.returnValue === "ok"); };
      dlg.addEventListener("close", done);
      dlg.returnValue = "";
      dlg.showModal();
    });
  }

  async function endNow(l) {
    if (!(await ask("Akhiri sekarang?", "“" + l.title + "” langsung pindah ke Histori dan tidak bisa diklaim lagi dari situs.", "Akhiri", false))) return;
    act(() => DK.api("/api/admin/links/" + l.id, { method: "PATCH", body: { action: "end" } }), "Tiket diakhiri");
  }

  function reopen(l) {
    act(() => DK.api("/api/admin/links/" + l.id, { method: "PATCH", body: { action: "reopen" } }), "Tiket dibuka lagi");
  }

  async function remove(l) {
    if (!(await ask("Hapus permanen?", "“" + l.title + "” dihapus dari situs dan histori. Ini tidak bisa dibatalkan.", "Hapus", true))) return;
    act(() => DK.api("/api/admin/links/" + l.id, { method: "DELETE" }), "Tiket dihapus");
  }

  function openEdit(id) {
    const l = state.links.find((x) => x.id === id);
    if (!l) return;
    state.editingId = id;
    ui.eTitle.value = l.title;
    ui.eNote.value = l.note;
    ui.dlgEdit.showModal();
    ui.eTitle.focus();
  }

  ui.editForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const id = state.editingId;
    ui.dlgEdit.close();
    act(() => DK.api("/api/admin/links/" + id, { method: "PATCH", body: { title: ui.eTitle.value, note: ui.eNote.value } }), "Perubahan disimpan");
  });
  ui.editCancel.addEventListener("click", () => ui.dlgEdit.close());

  /* ------------------------------------------------------------ tayangkan */
  function countLinks(text) {
    return String(text).split(/\s+/).filter((x) => x.toLowerCase().includes("dana.id")).length;
  }

  ui.addText.addEventListener("input", () => {
    const n = countLinks(ui.addText.value);
    ui.addErr.textContent = "";
    ui.addHint.textContent = n ? n + " link terdeteksi. " + HINT : HINT;
  });

  async function submitAdd() {
    if (state.busy) return;
    const text = ui.addText.value.trim();
    if (!text) { ui.addErr.textContent = "Tempel dulu link DANA Kaget-nya."; ui.addText.focus(); return; }
    ui.addErr.textContent = "";
    state.busy = true;
    ui.addBtn.disabled = true;
    ui.addBtn.textContent = "Menayangkan…";
    try {
      const res = await DK.api("/api/admin/links", { method: "POST", body: { text, title: ui.addTitle.value, note: ui.addNote.value } });
      if (res.added === 0) {
        ui.addErr.textContent = "Link ini sudah pernah ditayangkan.";
      } else {
        ui.addText.value = "";
        ui.addTitle.value = "";
        ui.addNote.value = "";
        ui.addHint.textContent = HINT;
        state.tab = "active";
        DK.toast(res.added + " link tayang, hitung mundur berjalan" + (res.skipped ? ". " + res.skipped + " dilewati karena sudah ada." : "."));
      }
    } catch (e) {
      if (e.status === 401) show("login");
      else ui.addErr.textContent = e.message;
    } finally {
      state.busy = false;
      ui.addBtn.disabled = false;
      ui.addBtn.textContent = "Tayangkan sekarang";
      await refresh();
    }
  }

  ui.addForm.addEventListener("submit", (ev) => { ev.preventDefault(); submitAdd(); });
  ui.addForm.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") { ev.preventDefault(); submitAdd(); }
  });

  ui.tabActive.addEventListener("click", () => { state.tab = "active"; render(); });
  ui.tabPast.addEventListener("click", () => { state.tab = "past"; render(); });

  /* ------------------------------------------------------------ login */
  ui.pwToggle.addEventListener("click", () => {
    const hidden = ui.pw.type === "password";
    ui.pw.type = hidden ? "text" : "password";
    ui.pwToggle.textContent = hidden ? "Sembunyikan" : "Tampilkan";
    ui.pwToggle.setAttribute("aria-pressed", String(hidden));
  });

  ui.loginForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!ui.pw.value) { ui.loginErr.textContent = "Isi password dulu."; return; }
    ui.loginErr.textContent = "";
    ui.loginBtn.disabled = true;
    ui.loginBtn.textContent = "Memeriksa…";
    try {
      await DK.api("/api/admin/login", { method: "POST", body: { password: ui.pw.value } });
      ui.pw.value = "";
      show("app");
      await refresh();
    } catch (e) {
      ui.loginErr.textContent = e.message;
      ui.pw.select();
    } finally {
      ui.loginBtn.disabled = false;
      ui.loginBtn.textContent = "Masuk";
    }
  });

  ui.logout.addEventListener("click", async () => {
    try { await DK.api("/api/admin/logout", { method: "POST" }); } catch (_) { /* tetap keluar */ }
    DK.clearTickers();
    state.links = [];
    show("login");
  });

  /* ------------------------------------------------------------ mulai */
  (async function init() {
    try {
      await DK.api("/api/admin/me");
      show("app");
      await refresh();
    } catch (e) {
      if (e.status === 401) show("login");
      else if (e.status === 503) {
        show("login");
        ui.loginErr.textContent = e.message;
      } else {
        show("login");
        ui.loginErr.textContent = e.message;
      }
    }
  })();

  setInterval(() => { if (!document.hidden && !ui.app.hidden) refresh(); }, 30000);
})();
