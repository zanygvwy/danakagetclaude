/* Halaman publik: DANA Kaget aktif (/) dan Histori (/histori). */
(function () {
  "use strict";

  const DK = window.DK;
  const h = DK.h;
  const page = document.body.dataset.page;
  const $ = (s) => document.querySelector(s);
  const list = $("#list");
  const lede = $("#lede");
  const navCount = $("#nav-count");
  const SOON_MS = 60 * 60 * 1000;

  function setCount(n) {
    if (!navCount) return;
    navCount.textContent = String(n);
    navCount.hidden = false;
  }

  function placeholders() {
    const one = () => h("article", { class: "ticket placeholder", "aria-hidden": "true" },
      h("div", { class: "ticket-main" }, h("div", { class: "bar w1" }), h("div", { class: "bar w2" }), h("div", { class: "bar w3" })),
      h("div", { class: "ticket-stub" }, h("div", { class: "bar w3" }), h("div", { class: "bar w1" })));
    return [one(), one()];
  }

  function errorBox(message, retry) {
    return h("div", { class: "state", role: "alert" },
      h("h2", { text: "Daftar belum bisa dimuat" }),
      h("p", { text: message }),
      h("button", { class: "btn", type: "button", text: "Coba lagi", onclick: retry }));
  }

  /* ============================================================ DANA Kaget aktif */

  function ticket(l, onOver) {
    const clock = DK.makeClock();
    const meter = h("i");
    const sr = h("span", { class: "sr-only" });
    const label = h("p", { class: "clock-label", text: "Sisa waktu klaim" });
    const stub = h("div", { class: "ticket-stub" }, label, clock.el, h("div", { class: "meter", "aria-hidden": "true" }, meter), sr);

    const claim = h("a", { class: "btn", href: l.url, target: "_blank", rel: "noopener noreferrer nofollow", text: "Klaim sekarang" });
    const copy = h("button", {
      class: "btn btn-quiet", type: "button", text: "Salin link",
      onclick: async () => DK.toast((await DK.copyText(l.url)) ? "Link disalin" : "Link gagal disalin. Gunakan tombol Klaim sekarang.", ""),
    });
    const actions = h("div", { class: "ticket-actions" }, claim, copy);

    const el = h("article", { class: "ticket" },
      h("div", { class: "ticket-main" },
        h("h2", { class: "ticket-title", text: l.title }),
        l.note ? h("p", { class: "ticket-note", text: l.note }) : null,
        h("p", { class: "ticket-when", text: "Dibagikan pukul " + DK.fmtTime(l.createdAt) }),
        actions),
      stub);

    const total = l.expiresAt - l.createdAt;
    let lastMin = -1;
    let soon = false;

    DK.addTicker(function tick(t) {
      const left = l.expiresAt - t;
      if (left <= 0) {
        el.classList.remove("is-soon");
        el.classList.add("is-over");
        stub.replaceChildren(h("p", { class: "over-text", text: "Waktu habis" }));
        claim.removeAttribute("href");
        claim.removeAttribute("target");
        claim.setAttribute("aria-disabled", "true");
        claim.textContent = "Sudah habis";
        copy.remove();
        onOver();
        return false;
      }
      clock.set(left);
      meter.style.width = Math.max(0, Math.min(100, (left / total) * 100)) + "%";
      const isSoon = left < SOON_MS;
      if (isSoon !== soon) { soon = isSoon; el.classList.toggle("is-soon", soon); }
      const min = Math.floor(left / 60000);
      if (min !== lastMin) { lastMin = min; sr.textContent = "Sisa " + DK.duration(left); }
      return true;
    });
    return el;
  }

  let activeIds = "";
  let activeCount = 0;

  function paintLede(n) {
    lede.replaceChildren(
      n
        ? h("span", {}, h("strong", { text: n + " link aktif" }), ". Yang terbaru ada di atas. Hitung mundurnya menunjukkan batas waktu, kuota bisa habis lebih cepat.")
        : "Belum ada yang aktif sekarang."
    );
  }

  function renderActive(links) {
    const ids = links.map((l) => l.id).join(",");
    if (ids === activeIds && list.dataset.ready) return;
    activeIds = ids;
    DK.clearTickers();
    activeCount = links.length;
    setCount(activeCount);
    paintLede(activeCount);
    list.dataset.ready = "1";

    if (!links.length) {
      list.replaceChildren(h("div", { class: "state" },
        h("h2", { text: "Belum ada DANA Kaget yang aktif" }),
        h("p", { text: "Link baru muncul di sini begitu dibagikan. Buka lagi sebentar lagi, atau lihat yang sudah lewat." }),
        h("a", { class: "btn", href: "/histori", text: "Lihat histori" })));
      return;
    }
    const onOver = () => {
      activeCount = Math.max(0, activeCount - 1);
      setCount(activeCount);
      paintLede(activeCount);
    };
    list.replaceChildren(h("div", { class: "tickets" }, links.map((l) => ticket(l, onOver))));
  }

  async function loadActive(first) {
    if (first) list.replaceChildren(h("div", { class: "tickets" }, placeholders()));
    try {
      const data = await DK.api("/api/links");
      DK.syncClock(data.now);
      renderActive(data.links || []);
    } catch (e) {
      if (!list.dataset.ready) {
        lede.textContent = "";
        list.replaceChildren(errorBox(e.message, () => loadActive(true)));
      }
    }
  }

  /* ============================================================ Histori */

  let next = null;
  let lastDay = "";
  let group = null;
  const more = $("#more");

  function dayLabel(ts) {
    const k = DK.dayKey(ts);
    if (k === DK.dayKey(Date.now())) return "Hari ini";
    if (k === DK.dayKey(Date.now() - 86400000)) return "Kemarin";
    return DK.fmtFullDate(ts);
  }

  function row(l) {
    return h("div", { class: "past" },
      h("div", {},
        h("p", { class: "past-title", text: l.title }),
        h("p", { class: "past-meta", text: "Tayang " + DK.fmtDateTime(l.createdAt) + " sampai " + DK.fmtTime(l.endAt) + ", " + DK.duration(l.endAt - l.createdAt) })),
      h("span", { class: "chip", text: l.reason === "ended" ? "Diakhiri lebih awal" : "Kedaluwarsa" }));
  }

  function appendHistory(links) {
    for (const l of links) {
      const k = DK.dayKey(l.endAt);
      if (k !== lastDay) {
        lastDay = k;
        group = h("div", { class: "sheet-list" });
        list.append(h("section", { class: "day" }, h("h2", { text: dayLabel(l.endAt) }), group));
      }
      group.append(row(l));
    }
  }

  async function loadHistory(first) {
    more.hidden = true;
    if (first) {
      lastDay = "";
      list.replaceChildren(h("div", { class: "tickets" }, placeholders()));
    }
    const qs = !first && next ? "?before=" + next.before + "&beforeId=" + encodeURIComponent(next.beforeId) : "";
    try {
      const data = await DK.api("/api/history" + qs);
      DK.syncClock(data.now);
      if (first) list.replaceChildren();
      if (first && !data.links.length) {
        lede.textContent = "Belum ada riwayat.";
        list.replaceChildren(h("div", { class: "state" },
          h("h2", { text: "Histori masih kosong" }),
          h("p", { text: "DANA Kaget yang sudah kedaluwarsa akan tercatat di sini." }),
          h("a", { class: "btn", href: "/", text: "Lihat yang aktif" })));
        return;
      }
      if (first) lede.textContent = "Link di sini sudah tidak bisa diklaim. Daftar disusun dari yang paling baru berakhir.";
      appendHistory(data.links);
      next = data.next;
      more.hidden = !next;
    } catch (e) {
      if (first) {
        lede.textContent = "";
        list.replaceChildren(errorBox(e.message, () => loadHistory(true)));
      } else {
        DK.toast(e.message, "error");
        more.hidden = false;
      }
    }
  }

  /* ============================================================ mulai */

  async function loadNavCount() {
    try {
      const data = await DK.api("/api/links");
      setCount((data.links || []).length);
    } catch (_) { /* hitungan di menu tidak wajib */ }
  }

  if (page === "active") {
    loadActive(true);
    setInterval(() => { if (!document.hidden) loadActive(false); }, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) loadActive(false); });
  } else if (page === "history") {
    loadNavCount();
    loadHistory(true);
    $("#more-btn").addEventListener("click", () => loadHistory(false));
  }
})();
