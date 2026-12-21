/*
  Kursor khusus: titik + cincin yang mengikuti dengan jeda, membesar di atas
  tombol dan link, dan percikan bintang saat klik.
  Hanya aktif untuk mouse/trackpad. Layar sentuh, "kurangi gerakan", dan
  kolom ketik memakai kursor bawaan browser.
*/
(function () {
  "use strict";

  const mq = (q) => window.matchMedia && window.matchMedia(q).matches;
  if (!mq("(any-hover: hover) and (any-pointer: fine)") || mq("(prefers-reduced-motion: reduce)")) return;

  const root = document.documentElement;
  const HOVER = 'a[href], button:not([disabled]), summary, label[for], select, [role="button"], [role="tab"], input[type="checkbox"], input[type="radio"]';
  const TEXT = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';

  const box = (cls) => {
    const outer = document.createElement("div");
    outer.className = cls;
    outer.setAttribute("aria-hidden", "true");
    outer.append(document.createElement("i"));
    return outer;
  };
  const dot = box("cursor-dot");
  const ring = box("cursor-ring");
  const sparks = document.createElement("div");
  sparks.className = "cursor-sparks";
  sparks.setAttribute("aria-hidden", "true");

  let tx = -100, ty = -100, rx = -100, ry = -100;
  let started = false, raf = 0;

  function start() {
    started = true;
    document.body.append(dot, ring, sparks);
    root.classList.add("has-cursor");
  }

  function stop() {
    started = false;
    root.classList.remove("has-cursor", "cursor-on", "cursor-link", "cursor-down", "cursor-native");
    dot.remove(); ring.remove(); sparks.remove();
  }

  function setState(el) {
    const modalOpen = !!document.querySelector("dialog[open]");
    const native = modalOpen || !!(el && el.closest && el.closest(TEXT));
    const link = !native && !!(el && el.closest && el.closest(HOVER));
    root.classList.toggle("cursor-native", native);
    root.classList.toggle("cursor-link", link);
  }

  function loop() {
    // Cincin mengejar titik dengan peredaman, berhenti sendiri saat sudah dekat.
    rx += (tx - rx) * 0.2;
    ry += (ty - ry) * 0.2;
    ring.style.transform = "translate3d(" + rx.toFixed(1) + "px," + ry.toFixed(1) + "px,0)";
    if (Math.abs(tx - rx) > 0.1 || Math.abs(ty - ry) > 0.1) raf = requestAnimationFrame(loop);
    else raf = 0;
  }

  const STAR = "M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z";
  const NS = "http://www.w3.org/2000/svg";

  function burst(x, y) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const size = 13 + Math.random() * 10;
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("class", "spark");
      svg.setAttribute("width", size.toFixed(0));
      svg.setAttribute("height", size.toFixed(0));
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", STAR);
      svg.append(path);
      sparks.append(svg);

      const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.7;
      const dist = 30 + Math.random() * 34;
      const spin = (Math.random() - 0.5) * 200;
      const from = "translate(" + x + "px," + y + "px) translate(-50%,-50%) scale(0.2) rotate(0deg)";
      const to = "translate(" + (x + Math.cos(a) * dist).toFixed(1) + "px," + (y + Math.sin(a) * dist).toFixed(1) + "px) translate(-50%,-50%) scale(1) rotate(" + spin.toFixed(0) + "deg)";
      const duration = 560 + Math.random() * 240;
      // Gerakan melambat di ujung, sedangkan transparansi dibuat terpisah (linear)
      // supaya bintang tetap jelas di paruh pertama lalu memudar.
      svg.style.opacity = "0";
      svg.animate(
        [{ transform: from }, { transform: to }],
        { duration, easing: "cubic-bezier(0.15, 0.8, 0.3, 1)", fill: "forwards" }
      );
      const fade = svg.animate(
        [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }],
        { duration, easing: "linear", fill: "forwards" }
      );
      fade.onfinish = () => svg.remove();
    }
  }

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (!started) start();
    tx = e.clientX; ty = e.clientY;
    dot.style.transform = "translate3d(" + tx + "px," + ty + "px,0)";
    if (!root.classList.contains("cursor-on")) {
      rx = tx; ry = ty;
      ring.style.transform = dot.style.transform;
      root.classList.add("cursor-on");
    }
    setState(e.target);
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });

  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      if (started) stop();
      return;
    }
    if (e.button !== 0 || !started) return;
    root.classList.add("cursor-down");
    if (!root.classList.contains("cursor-native")) burst(e.clientX, e.clientY);
  }, { passive: true });

  const up = () => root.classList.remove("cursor-down");
  document.addEventListener("pointerup", up, { passive: true });
  document.addEventListener("pointercancel", up, { passive: true });

  // Kursor hilang saat pointer keluar dari jendela, dan sembunyi bila tab tidak aktif.
  document.documentElement.addEventListener("pointerleave", () => root.classList.remove("cursor-on", "cursor-down"));
  window.addEventListener("blur", () => root.classList.remove("cursor-on", "cursor-down"));
})();
