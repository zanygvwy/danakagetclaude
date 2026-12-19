/* Pengaturan situs. Edit sesuai kebutuhan, lalu commit ke GitHub. */
window.SITE_CONFIG = {
  siteName: "Kumpulan Link DANA Kaget",
  tagline: "Link DANA Kaget terbaru di satu tempat. Siapa cepat, dia dapat!",

  // Lokasi data yang dibaca halaman publik (relatif terhadap domain situs).
  dataUrl: "/data/links.json",

  // Hanya URL https dari domain ini (beserta subdomainnya) yang boleh disimpan
  // dan ditampilkan. Ini mencegah link palsu / phishing ikut tampil.
  allowedHosts: ["dana.id"],

  // Nilai awal form login admin. Boleh dikosongkan dan diisi saat login.
  github: {
    owner: "",
    repo: "",
    branch: "main",
    path: "public/data/links.json"
  }
};
