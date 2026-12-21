// Membuat halaman HTML statis di public/ dari satu templat.
// Jalankan setelah mengubah teks halaman:  node scripts/build-pages.mjs
// Hasilnya (public/*.html) ikut di-commit, jadi Cloudflare Pages tidak perlu build.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SITE, PAGES } from "../functions/_lib/site.js";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const UPDATED = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

const MARK = `<svg viewBox="0 0 34 34" aria-hidden="true" focusable="false"><path d="M5 6h24a1 1 0 0 1 1 1v6.2a3.8 3.8 0 0 0 0 7.6V27a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6.2a3.8 3.8 0 0 0 0-7.6V7a1 1 0 0 1 1-1z" fill="#ffd43b"/><path d="M22 9.5v15" stroke="#1f5bff" stroke-width="1.8" stroke-dasharray="2.2 2.6" fill="none"/></svg>`;

const NAV = [
  { path: "/", label: "DANA Kaget aktif", badge: true },
  { path: "/histori", label: "Histori" },
];
const FOOT = ["/tentang", "/kontak", "/disclaimer", "/peta-situs"];

function layout({ path, title, desc, body, page, scripts = [], index = true }) {
  const fullTitle = path === "/" ? `${SITE.name}: DANA Kaget aktif dengan hitung mundur` : `${title} | ${SITE.name}`;
  const nav = NAV.map((n) =>
    `<a href="${n.path}"${n.path === path ? ' aria-current="page"' : ""}>${esc(n.label)}${n.badge ? '<span class="count" id="nav-count" hidden></span>' : ""}</a>`
  ).join("");
  const foot = FOOT.map((p) => `<a href="${p}">${esc(PAGES.find((x) => x.path === p).title)}</a>`).join("");
  return `<!doctype html>
<html lang="${SITE.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="theme-color" content="#1f5bff">
  ${index ? "" : '<meta name="robots" content="noindex">\n  '}<meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(SITE.name)}">
  <meta property="og:title" content="${esc(fullTitle)}">
  <meta property="og:description" content="${esc(desc)}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="/fonts/bricolage-wdth.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/assets/site.css">
</head>
<body${page ? ` data-page="${page}"` : ""}>
  <a class="skip" href="#isi">Langsung ke isi</a>
  <header class="wrap site-header">
    <a class="brand" href="/">${MARK}<span>${esc(SITE.name)}</span></a>
    <nav class="nav" aria-label="Utama">${nav}</nav>
  </header>
  <main id="isi" class="wrap">
${body}
  </main>
  <footer class="wrap site-footer">
    <nav aria-label="Informasi">${foot}</nav>
    <p>${esc(SITE.name)} tidak resmi dan tidak berafiliasi dengan DANA. Jangan pernah membagikan PIN atau OTP kepada siapa pun.</p>
  </footer>
${[...scripts, "/assets/cursor.js"].map((s) => `  <script src="${s}" defer></script>`).join("\n")}
</body>
</html>
`;
}

const head = (h1, lede) => `    <div class="page-head">
      <h1>${h1}</h1>
${lede ? `      <p class="lede">${lede}</p>\n` : ""}    </div>`;

const pages = {};

/* ------------------------------------------------------------ halaman dinamis */

pages["index.html"] = layout({
  path: "/", page: "active", scripts: ["/assets/core.js", "/assets/app.js"],
  title: "DANA Kaget aktif",
  desc: "Kumpulan link DANA Kaget yang masih aktif, lengkap dengan hitung mundur. Klaim sebelum waktunya habis.",
  body: `${head("DANA Kaget yang masih bisa diklaim", '<span id="lede">Memuat daftar…</span>')}
    <div id="list"></div>
    <noscript><div class="state"><h2>JavaScript dimatikan</h2><p>Daftar link dimuat lewat JavaScript. Aktifkan JavaScript di browsermu lalu muat ulang halaman ini.</p></div></noscript>
    <aside class="notice">
      <p><strong>Jangan bagikan PIN atau OTP.</strong> Menerima DANA Kaget tidak pernah meminta keduanya. Kalau ada yang memintanya, itu penipuan.</p>
      <p>Situs ini tidak resmi. Baca <a href="/disclaimer">disclaimer</a>.</p>
    </aside>`,
});

pages["histori.html"] = layout({
  path: "/histori", page: "history", scripts: ["/assets/core.js", "/assets/app.js"],
  title: "Histori",
  desc: "Riwayat DANA Kaget yang sudah kedaluwarsa, diurutkan dari yang paling baru berakhir.",
  body: `${head("Histori", '<span id="lede">Memuat riwayat…</span>')}
    <div id="list"></div>
    <div class="more" id="more" hidden><button class="btn btn-light" id="more-btn" type="button">Tampilkan lebih banyak</button></div>
    <noscript><div class="state"><h2>JavaScript dimatikan</h2><p>Riwayat dimuat lewat JavaScript. Aktifkan JavaScript lalu muat ulang halaman ini.</p></div></noscript>`,
});

/* ------------------------------------------------------------ halaman teks */

pages["tentang.html"] = layout({
  path: "/tentang", title: "Tentang",
  desc: "Apa itu Pojok Kaget, bagaimana hitung mundur bekerja, dan cara mengklaim DANA Kaget.",
  body: `${head("Tentang " + esc(SITE.name), "Tempat mengumpulkan link DANA Kaget yang masih aktif, supaya tidak ada yang kelewatan.")}
    <div class="sheet">
      <h2>Apa ini</h2>
      <p>${esc(SITE.name)} memajang link DANA Kaget yang dibagikan oleh pengelola. Setiap link tampil sebagai tiket dengan hitung mundur, jadi kamu langsung tahu berapa lama lagi bisa diklaim.</p>

      <h2>Cara kerja hitung mundur</h2>
      <p>DANA Kaget berlaku 24 jam sejak dibuat. Ada jeda beberapa menit antara membuatnya di aplikasi DANA dan menayangkannya di sini, jadi hitung mundur mulai dari <strong>23 jam 57 menit</strong>, yaitu 24 jam dikurangi 3 menit.</p>
      <p>Begitu waktunya habis, tiket pindah sendiri ke <a href="/histori">Histori</a>. Pengelola juga bisa mengakhiri sebuah tiket lebih awal.</p>

      <h2>Cara mengklaim</h2>
      <ol>
        <li>Buka halaman <a href="/">DANA Kaget aktif</a> dan pilih tiket yang waktunya masih lama.</li>
        <li>Tekan <strong>Klaim sekarang</strong>. Link terbuka di tab baru.</li>
        <li>Lanjutkan di aplikasi DANA dan ikuti petunjuknya.</li>
      </ol>

      <h2>Yang perlu kamu tahu</h2>
      <ul>
        <li>DANA Kaget dibagikan dengan sistem siapa cepat dia dapat. Hitung mundur hanya menunjukkan batas waktu, sedangkan sisa kuota tidak bisa dilihat dari sini. Link bisa kehabisan sebelum waktunya.</li>
        <li>Situs ini tidak resmi. Selengkapnya di <a href="/disclaimer">disclaimer</a>.</li>
        <li>Ada pertanyaan atau laporan? Lewat halaman <a href="/kontak">kontak</a>.</li>
      </ul>
    </div>`,
});

pages["kontak.html"] = layout({
  path: "/kontak", title: "Kontak",
  desc: "Hubungi pengelola Pojok Kaget lewat email untuk melaporkan link bermasalah, meminta penghapusan, atau memberi saran.",
  body: `${head("Kontak", "Cara paling mudah menghubungi pengelola adalah lewat email.")}
    <div class="sheet">
      <h2>Email</h2>
      <p><a href="mailto:${SITE.email}">${SITE.email}</a></p>

      <h2>Kirim email untuk</h2>
      <ul>
        <li>melaporkan link yang bermasalah atau mencurigakan,</li>
        <li>meminta sebuah link dihapus,</li>
        <li>memberi saran atau mengajak bekerja sama.</li>
      </ul>
      <p>Tulis alamat halaman dan judul tiketnya supaya laporanmu mudah dicari. Email dibalas bergantian, jadi mungkin butuh beberapa hari.</p>

      <h2>Jangan kirim data rahasia</h2>
      <p>Jangan menulis PIN, OTP, atau kata sandi di email. Pengelola tidak akan pernah memintanya.</p>
      <p>Untuk masalah akun atau saldo DANA, hubungi layanan resmi DANA lewat aplikasinya. Pengelola situs ini tidak bisa membantu urusan itu.</p>
    </div>`,
});

pages["disclaimer.html"] = layout({
  path: "/disclaimer", title: "Disclaimer",
  desc: "Disclaimer Pojok Kaget: situs tidak resmi, tanpa jaminan, tips keamanan, tautan keluar, dan privasi.",
  body: `${head("Disclaimer", `Terakhir diperbarui ${UPDATED}.`)}
    <div class="sheet">
      <h2>Situs tidak resmi</h2>
      <p>${esc(SITE.name)} dikelola secara pribadi. Situs ini tidak dimiliki, disponsori, atau didukung oleh DANA. Nama DANA dan DANA Kaget adalah merek milik pemiliknya masing-masing dan disebut di sini hanya untuk menjelaskan isi situs.</p>

      <h2>Tanpa jaminan</h2>
      <p>Informasi di situs ini disajikan apa adanya. Pengelola tidak menjamin bahwa sebuah link masih bisa diklaim, masih punya kuota, atau akan berfungsi di perangkatmu, walaupun hitung mundurnya belum habis. Kuota, aturan, dan keputusan akhir ada di DANA.</p>
      <p>Pengelola tidak bertanggung jawab atas kerugian yang timbul dari penggunaan situs ini.</p>

      <h2>Keamanan</h2>
      <ul>
        <li>Jangan bagikan PIN, OTP, atau kode verifikasi kepada siapa pun. Menerima DANA Kaget tidak pernah membutuhkannya.</li>
        <li>Klaim hanya terjadi di aplikasi atau layanan resmi DANA. Kalau ada halaman yang meminta data akun, tutup halaman itu.</li>
        <li>Menemukan link yang mencurigakan? Laporkan lewat halaman <a href="/kontak">kontak</a>.</li>
      </ul>

      <h2>Tautan keluar</h2>
      <p>Tombol Klaim membuka link di layanan DANA. Setelah itu, syarat dan kebijakan DANA yang berlaku, bukan milik situs ini.</p>

      <h2>Privasi</h2>
      <p>Situs ini tidak meminta akun, tidak memasang iklan, dan tidak memasang pelacak. Penyedia hosting (Cloudflare) dapat mencatat data teknis standar seperti alamat IP untuk keperluan keamanan dan operasional. Halaman admin memakai cookie sesi yang hanya berlaku untuk pengelola.</p>
      <p>Email yang kamu kirim ke pengelola hanya dipakai untuk membalas.</p>

      <h2>Perubahan</h2>
      <p>Disclaimer ini bisa berubah sewaktu-waktu. Tanggal pembaruan terakhir tertulis di bagian atas halaman.</p>
    </div>`,
});

pages["peta-situs.html"] = layout({
  path: "/peta-situs", title: "Peta situs",
  desc: "Daftar semua halaman di Pojok Kaget.",
  body: `${head("Peta situs", "Semua halaman di situs ini.")}
    <div class="sheet">
      <dl class="facts">
${PAGES.map((p) => `        <div><dt><a href="${p.path}">${esc(p.title)}</a></dt><dd>${esc(p.desc)}</dd></div>`).join("\n")}
      </dl>
      <h2>Untuk mesin pencari</h2>
      <ul>
        <li><a href="/sitemap.xml">sitemap.xml</a></li>
        <li><a href="/robots.txt">robots.txt</a></li>
      </ul>
    </div>`,
});

pages["404.html"] = layout({
  path: "/404", title: "Halaman tidak ditemukan", index: false,
  desc: "Halaman yang kamu cari tidak ada.",
  body: `${head("Halaman tidak ditemukan", "Alamatnya mungkin salah ketik, atau halamannya sudah dipindah.")}
    <div class="state">
      <h2>Coba salah satu ini</h2>
      <p>Lihat DANA Kaget yang masih aktif, atau buka peta situs untuk mencari halaman lain.</p>
      <p><a class="btn" href="/">DANA Kaget aktif</a></p>
      <p><a class="btn btn-quiet" href="/peta-situs">Peta situs</a></p>
    </div>`,
});

for (const [name, html] of Object.entries(pages)) writeFileSync(join(PUBLIC, name), html);

writeFileSync(join(PUBLIC, "assets", "favicon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1f5bff"/><path d="M12 16h40a2 2 0 0 1 2 2v9.5a5.5 5.5 0 0 0 0 11V46a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2v-7.5a5.5 5.5 0 0 0 0-11V18a2 2 0 0 1 2-2z" fill="#ffd43b"/><path d="M41 20v24" stroke="#1f5bff" stroke-width="3" stroke-dasharray="4 4.5" fill="none"/></svg>\n`);

console.log("Halaman dibuat:", Object.keys(pages).join(", "));
