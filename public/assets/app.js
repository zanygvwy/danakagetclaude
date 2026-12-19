/* Halaman publik: memuat data/links.json lalu menampilkannya. */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG || {};
  const DK = window.DK;
  const h = DK.h;
  const $ = (s) => document.querySelector(s);

  const el = {
    list: $("#list"),
    skeleton: $("#skeleton"),
    error: $("#error"),
    empty: $("#empty"),
    emptyTitle: $("#empty-title"),
    emptyText: $("#empty-text"),
    count: $("#summary-count"),
    updated: $("#updated"),
    search: $("#search"),
    refresh: $("#refresh"),
    retry: $("#retry"),
    chips: Array.from(document.querySelectorAll(".chip")),
  };

  const state = { links: [], updatedAt: null, loaded: false, filter: "all", query: "" };

  if (CFG.siteName) {
    document.title = CFG.siteName;
    $("#site-name").textContent = CFG.siteName;
  }
  if (CFG.tagline) $("#tagline").textContent = CFG.tagline;

  function card(link, status, now) {
    const expired = status === "expired";
    const actions = h("div", { class: "card-actions" });
    if (expired) {
      actions.append(h("button", { class: "btn btn-primary", type: "button", disabled: true, text: "Habis" }));
    } else {
      actions.append(
        h("a", { class: "btn btn-primary", href: link.url, target: "_blank", rel: "noopener noreferrer nofollow", text: "Klaim" }),
        h("button", {
          class: "btn", type: "button", text: "Salin",
          onclick: async () => {
            const ok = await DK.copyText(link.url);
            DK.toast(ok ? "Link disalin" : "Gagal menyalin, salin manual dari tombol Klaim", ok ? "" : "error");
          },
        })
      );
    }

    const meta = [DK.timeAgo(link.createdAt, now)];
    if (!expired && link.expiresAt) meta.push("berlaku sampai " + DK.formatDate(link.expiresAt));

    return h("li", { class: "card" + (expired ? " is-expired" : "") },
      h("div", { class: "card-main" },
        h("div", { class: "card-head" },
          h("h2", { class: "card-title", text: link.title }),
          h("span", { class: "badge badge-" + status, text: DK.STATUS_LABEL[status] })
        ),
        link.note ? h("p", { class: "card-note", text: link.note }) : null,
        h("p", { class: "card-meta", text: meta.filter(Boolean).join(" · ") })
      ),
      actions
    );
  }

  function render() {
    const now = Date.now();
    const q = state.query.trim().toLowerCase();
    const all = state.links
      .map((link) => ({ link, status: DK.effectiveStatus(link, now) }))
      .filter((x) => x.status !== "hidden");

    const activeCount = all.filter((x) => x.status === "active").length;
    const expiredCount = all.length - activeCount;
    el.chips.forEach((chip) => {
      const f = chip.dataset.filter;
      const n = f === "all" ? all.length : f === "active" ? activeCount : expiredCount;
      chip.textContent = { all: "Semua", active: "Aktif", expired: "Habis" }[f] + " (" + n + ")";
      chip.setAttribute("aria-pressed", String(f === state.filter));
    });

    const items = all
      .filter((x) => state.filter === "all" || x.status === state.filter)
      .filter((x) => !q || (x.link.title + " " + x.link.note).toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "active" ? -1 : 1;
        return Date.parse(b.link.createdAt) - Date.parse(a.link.createdAt);
      });

    const frag = document.createDocumentFragment();
    items.forEach((x) => frag.append(card(x.link, x.status, now)));
    el.list.replaceChildren(frag);

    el.count.textContent = state.loaded ? activeCount + " link aktif" : "";
    el.updated.textContent = state.updatedAt ? "Diperbarui " + DK.timeAgo(state.updatedAt, now) : "";

    const showEmpty = state.loaded && items.length === 0;
    el.empty.hidden = !showEmpty;
    if (showEmpty) {
      const searching = q || state.filter !== "all";
      el.emptyTitle.textContent = searching ? "Tidak ada yang cocok." : "Belum ada link.";
      el.emptyText.textContent = searching
        ? "Coba kata kunci atau filter lain."
        : "Cek lagi nanti, link baru ditambahkan secara berkala.";
    }
  }

  async function load(manual) {
    el.refresh.disabled = true;
    try {
      const res = await fetch((CFG.dataUrl || "/data/links.json") + "?t=" + Date.now(), {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = DK.normalizeData(await res.json(), { strict: true });
      state.links = data.links;
      state.updatedAt = data.updatedAt;
      state.loaded = true;
      el.error.hidden = true;
      if (manual) DK.toast("Daftar diperbarui");
    } catch (_) {
      if (!state.loaded) el.error.hidden = false;
      else if (manual) DK.toast("Gagal memperbarui daftar", "error");
    } finally {
      el.skeleton.hidden = true;
      el.refresh.disabled = false;
      render();
    }
  }

  el.search.addEventListener("input", () => {
    state.query = el.search.value;
    render();
  });
  el.chips.forEach((chip) =>
    chip.addEventListener("click", () => {
      state.filter = chip.dataset.filter;
      render();
    })
  );
  el.refresh.addEventListener("click", () => load(true));
  el.retry.addEventListener("click", () => {
    el.error.hidden = true;
    el.skeleton.hidden = false;
    load(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) load(false);
  });
  setInterval(() => { if (!document.hidden) load(false); }, 60000);
  setInterval(render, 30000);

  load(false);
})();
