// Pengaturan situs yang dipakai bersama oleh functions dan generator halaman.

export const SITE = {
  name: "Pojok Kaget",
  tagline: "Link DANA Kaget yang masih aktif, lengkap dengan hitung mundur.",
  email: "zanygvwy@gmail.com",
  lang: "id",
};

// Masa tayang: 24 jam dikurangi 3 menit (jeda antara membuat DANA Kaget di aplikasi dan menayangkannya di sini).
export const LIFETIME_MS = 24 * 60 * 60 * 1000 - 3 * 60 * 1000;

// Hanya URL https dari domain ini (dan subdomainnya) yang boleh ditayangkan.
export const ALLOWED_HOSTS = ["dana.id"];

// Halaman yang masuk sitemap.xml dan Peta situs. /admin sengaja tidak dimasukkan.
export const PAGES = [
  { path: "/", title: "DANA Kaget aktif", changefreq: "hourly", priority: "1.0", desc: "Daftar link yang masih bisa diklaim, lengkap dengan hitung mundur." },
  { path: "/histori", title: "Histori", changefreq: "hourly", priority: "0.7", desc: "DANA Kaget yang sudah kedaluwarsa." },
  { path: "/tentang", title: "Tentang", changefreq: "monthly", priority: "0.5", desc: "Apa itu situs ini dan cara kerjanya." },
  { path: "/kontak", title: "Kontak", changefreq: "yearly", priority: "0.4", desc: "Hubungi pengelola situs." },
  { path: "/disclaimer", title: "Disclaimer", changefreq: "yearly", priority: "0.3", desc: "Batasan tanggung jawab dan kebijakan situs." },
  { path: "/peta-situs", title: "Peta situs", changefreq: "monthly", priority: "0.2", desc: "Daftar semua halaman." },
];
