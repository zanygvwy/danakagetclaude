# Pojok Kaget

Situs DANA Kaget dengan hitung mundur, halaman histori, dan admin panel berpassword.

- **Frontend:** HTML, CSS, dan JS biasa. Tanpa framework dan tanpa langkah build.
- **Backend:** Cloudflare Pages Functions (folder `functions/`).
- **Database:** Cloudflare D1 (SQLite). Link disimpan di database, jadi menambah, mengedit, atau menghapus link **tidak memicu build ataupun commit**. Perubahan langsung terlihat di situs.
- **Login admin:** satu password yang kamu atur sendiri di Cloudflare.

## Cara kerja

1. Kamu membuat DANA Kaget di aplikasi DANA, lalu menempelkan link-nya di `/admin/`.
2. Begitu kamu menekan **Tayangkan sekarang**, hitung mundur mulai dari **23 jam 57 menit** (24 jam dikurangi 3 menit jeda).
3. Selama waktu berjalan, link tampil di halaman **DANA Kaget aktif** (`/`) dengan tombol Klaim.
4. Setelah habis, link otomatis pindah ke **Histori** (`/histori`). Tombol klaim dan URL-nya tidak lagi ditampilkan.
5. Kamu juga bisa mengakhiri sebuah tiket lebih awal, membukanya lagi (selama masa tayangnya belum lewat), mengedit judul dan catatan, atau menghapusnya permanen.

Status ditentukan dari jam server, jadi tiket yang kedaluwarsa pindah ke Histori tanpa perlu ada yang menyimpan apa pun.

## Struktur

```
public/                  folder yang dipublikasikan (Build output directory)
├─ index.html            DANA Kaget aktif
├─ histori.html          Histori
├─ tentang.html, kontak.html, disclaimer.html, peta-situs.html, 404.html
├─ admin/                admin panel (noindex)
├─ assets/               site.css, core.js, app.js, favicon.svg
├─ fonts/                Bricolage Grotesque (lisensi OFL, di-host sendiri)
└─ _headers              header keamanan (CSP, noindex untuk admin)
functions/
├─ api/[[path]].js       API publik + admin
├─ robots.txt.js         /robots.txt (dinamis, mengikuti domain)
├─ sitemap.xml.js        /sitemap.xml (dinamis, mengikuti domain)
└─ _lib/                 util, pengaturan situs
db/schema.sql            skema database D1
scripts/build-pages.mjs  pembuat halaman HTML statis (dijalankan manual)
```

## Pasang di Cloudflare (sekali saja)

### 1. Buat database D1
1. Dashboard Cloudflare, **Storage & databases**, **D1 SQL database**, **Create database**. Beri nama, misalnya `pojok-kaget`.
2. Buka database itu, tab **Console**, tempel seluruh isi `db/schema.sql`, lalu jalankan.

### 2. Buat proyek Pages dari repo ini
1. **Workers & Pages**, **Create application**, lanjut ke **Pages**, **Import an existing Git repository**, pilih repo ini.
2. Pengaturan build:

   | Kolom | Isi |
   |---|---|
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `exit 0` (atau kosongkan) |
   | Build output directory | `public` |

3. **Save and Deploy**. Folder `functions/` terdeteksi otomatis.

### 3. Hubungkan database dan atur password
Di proyek Pages, buka **Settings**:

1. **Bindings**, **Add**, **D1 database bindings**: *Variable name* diisi persis `DB`, lalu pilih database tadi.
2. **Variables and Secrets**, **Add**:
   - `ADMIN_PASSWORD`: password admin (minimal 8 karakter, makin panjang makin baik). Pilih **Encrypt** supaya jadi secret.
   - `SESSION_SECRET` (opsional): teks acak panjang sebagai tambahan pengaman cookie sesi. Juga **Encrypt**.
3. Lakukan langkah ini untuk **Production** (dan **Preview** bila ingin mencobanya).
4. **Deployments**, **Retry deployment** (atau push commit baru) supaya binding dan variabel aktif.

### 4. Masuk
Buka `https://NAMA-PROYEK.pages.dev/admin/` lalu masukkan password. Domain sendiri bisa ditambahkan di tab **Custom domains**.

**Mengganti password:** ubah `ADMIN_PASSWORD` di Cloudflare lalu deploy ulang. Semua sesi lama otomatis tidak berlaku.

## Memakai admin

- **Tayangkan link:** tempel satu atau banyak link, atau teks bagikan utuh dari aplikasi DANA (link `dana.id` di dalamnya diambil otomatis). Judul dan catatan opsional. Ctrl atau ⌘ + Enter juga menayangkan.
- **Tab Aktif:** hitung mundur langsung, tombol Salin link, Edit, Akhiri sekarang, Hapus.
- **Tab Histori:** semua yang sudah kedaluwarsa atau diakhiri. Yang diakhiri lebih awal tapi masa tayangnya belum lewat bisa dibuka lagi.
- Link duplikat otomatis dilewati. Hanya URL `https` dari `dana.id` dan subdomainnya yang diterima.

## Mengubah isi halaman

Halaman statis dibuat dari satu templat. Untuk mengubah teks (Tentang, Kontak, Disclaimer, nama situs, email):

1. Edit `scripts/build-pages.mjs` (isi halaman) atau `functions/_lib/site.js` (nama situs, email, daftar halaman, lama timer).
2. Jalankan `node scripts/build-pages.mjs`.
3. Commit hasilnya (`public/*.html`). Cloudflare men-deploy sekali, tanpa build.

Lama timer ada di `functions/_lib/site.js` (`LIFETIME_MS`). Kalau diubah, ubah juga teks "23 jam 57 menit" di `scripts/build-pages.mjs` dan `public/admin/index.html`.

## Kursor khusus

`public/assets/cursor.js` (gayanya di bagian akhir `site.css`) memasang kursor berupa titik dan cincin yang mengikuti dengan jeda. Cincin membesar di atas tombol dan link, dan klik memunculkan percikan bintang. Kursor ini hanya aktif untuk mouse atau trackpad. Layar sentuh, pengaturan "kurangi gerakan", kolom ketik, dan dialog admin tetap memakai kursor bawaan browser. Untuk mematikannya, hapus baris `<script src="/assets/cursor.js">` (atau hapus dari `scripts/build-pages.mjs`, lalu jalankan skripnya).

## Keamanan

- Password tidak pernah disimpan di repo. Ia hanya ada sebagai secret di Cloudflare.
- Sesi memakai cookie `HttpOnly`, `SameSite=Strict`, dan `Secure` (di https), ditandatangani HMAC, berlaku 14 hari.
- Login dibatasi 5 percobaan salah per 15 menit per alamat IP.
- Semua perubahan data memeriksa asal permintaan dan header khusus, sebagai perlindungan CSRF.
- Semua teks dirender sebagai teks biasa (bukan HTML), dan `_headers` memasang Content-Security-Policy ketat.
- Untuk lapisan tambahan, `/admin*` bisa dilindungi Cloudflare Access (Zero Trust).
- Halaman publik tidak menampilkan URL link yang sudah kedaluwarsa.

## Batas paket gratis

Cloudflare Pages Functions memakai kuota *Workers* gratis (jumlah request per hari). Halaman publik memuat ulang daftar tiap 1 menit selama tab terlihat. Untuk trafik besar, pertimbangkan paket berbayar atau cache tambahan. Cek batas terbaru di dokumentasi Cloudflare.

## Catatan

Situs ini tidak resmi dan tidak berafiliasi dengan DANA. Hitung mundur hanya menunjukkan batas waktu, sisa kuota DANA Kaget tidak bisa diketahui dari sini.
