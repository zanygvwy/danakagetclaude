# Kumpulan Link DANA Kaget

Situs statis (HTML + CSS + JS biasa, tanpa build) untuk menampilkan daftar link DANA Kaget, lengkap dengan **admin panel** untuk menambah, mengedit, dan menghapus link.

- Kode & data disimpan di **GitHub**
- Di-host di **Cloudflare Pages** (gratis)
- Admin panel menyimpan perubahan langsung ke repo lewat GitHub API → setiap simpan = 1 commit → Cloudflare otomatis deploy ulang

## Struktur

```
public/                    ← folder yang di-deploy (Build output directory)
├─ index.html              halaman publik
├─ admin/                  admin panel (index.html, admin.js, admin.css)
├─ assets/                 config.js, common.js, app.js, style.css, favicon.svg
├─ data/links.json         DATA link (diubah lewat admin)
├─ _headers                header keamanan Cloudflare Pages (CSP, noindex admin, dll.)
└─ robots.txt
```

## 1. Taruh di GitHub

```bash
cd dana-kaget
git init
git add .
git commit -m "Situs DANA Kaget"
git branch -M main
git remote add origin https://github.com/USERNAME/NAMA-REPO.git
git push -u origin main
```

Repo boleh public maupun private.

## 2. Deploy ke Cloudflare Pages

1. Dashboard Cloudflare → **Workers & Pages** → **Create application** → lanjut ke **Pages** → **Import an existing Git repository**.
2. Pilih repo tadi (beri akses GitHub bila diminta) → **Begin setup**.
3. Isi pengaturan build:
   | Kolom | Isi |
   |---|---|
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `exit 0` (atau kosongkan) |
   | Build output directory | `public` |
4. **Save and Deploy**. Situs aktif di `https://NAMA-PROYEK.pages.dev`; domain sendiri bisa ditambahkan di tab *Custom domains*.

> Tampilan dashboard Cloudflare bisa sedikit berubah dari waktu ke waktu. Intinya: hubungkan repo Git, tanpa build command, output directory `public`.

## 3. Buat token GitHub untuk admin

Admin panel butuh token supaya boleh menulis `data/links.json` ke repo-mu.

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** (atau langsung: <https://github.com/settings/personal-access-tokens/new>).
2. *Repository access*: **Only select repositories** → pilih repo ini saja.
3. *Permissions → Repository permissions*: **Contents → Read and write** (Metadata read-only otomatis ikut).
4. Atur masa berlaku (mis. 90 hari), lalu **Generate token** dan salin (`github_pat_…`).

## 4. Pakai admin panel

Buka `https://DOMAINMU/admin/` lalu isi:

| Kolom | Contoh |
|---|---|
| Pemilik repo | `username-github` |
| Nama repo | `nama-repo` |
| Branch | `main` |
| Lokasi file data | `public/data/links.json` |
| Token GitHub | `github_pat_…` |

Fitur:

- **Tambah link** satu per satu (judul, catatan, status, waktu habis otomatis)
- **Tambah banyak**: tempel banyak link sekaligus, satu per baris (`link` saja atau `Judul | link`; link ganda & tidak valid otomatis dilewati)
- **Edit**, **Hapus**, ubah status cepat (Aktif / Habis / Disembunyikan)
- Pilih beberapa link → **Aktifkan / Tandai habis / Sembunyikan / Hapus** sekaligus
- Cari & filter
- Validasi: hanya URL **https** dari **dana.id** yang diterima, duplikat ditolak
- Perubahan berupa **draf** dulu; tekan **Simpan ke GitHub** (atau Ctrl/⌘ + S) untuk mengirim satu commit
- Deteksi konflik: bila data di GitHub berubah dari tempat lain, simpan ditolak dan kamu diminta **Muat ulang**

Setelah menyimpan, situs publik terbarui begitu Cloudflare selesai deploy (±1 menit). Halaman publik juga memuat ulang datanya otomatis tiap 1 menit.

> **Hemat build:** paket gratis Cloudflare Pages dibatasi **500 build per bulan**, dan setiap simpan memicu 1 build. Kumpulkan beberapa perubahan dulu baru tekan Simpan — itu sebabnya admin memakai sistem draf.

## Keamanan

- **Token tidak pernah dikirim ke mana pun selain `api.github.com`.** Secara default disimpan di `sessionStorage` (hilang saat tab ditutup); centang *Ingat token* hanya di perangkat pribadi.
- Halaman `/admin/` bisa dibuka siapa saja, tetapi tanpa token yang punya akses tulis ke repo, tidak ada yang bisa diubah. Untuk lapisan tambahan, **lindungi `/admin/*` dengan Cloudflare Access** (Zero Trust, ada paket gratis): Zero Trust → Access → Applications → *Self-hosted* → path `/admin`.
- Gunakan token **fine-grained** yang dibatasi ke repo ini saja, dan cabut bila perangkat hilang.
- Halaman publik hanya menampilkan URL `https://*.dana.id`; link lain (mis. phishing) otomatis dibuang walau tertulis di `links.json`. Daftar domain diatur di `public/assets/config.js` (`allowedHosts`).
- Semua teks dirender sebagai teks biasa (bukan HTML) dan `_headers` memasang Content-Security-Policy ketat, jadi judul/catatan berisi skrip tidak akan dieksekusi.
- Admin dikirim dengan `X-Robots-Tag: noindex` agar tidak muncul di mesin pencari.

## Kustomisasi

- Nama situs, tagline, domain yang diizinkan, dan isian awal form admin: `public/assets/config.js`
- Warna & tampilan: variabel CSS di atas `public/assets/style.css` (otomatis mendukung mode gelap)
- Judul/deskripsi SEO: `public/index.html`

## Format data (`public/data/links.json`)

```json
{
  "version": 1,
  "updatedAt": "2026-12-19T01:00:00.000Z",
  "links": [
    {
      "id": "uuid",
      "title": "Kaget Pagi",
      "url": "https://link.dana.id/kaget?c=XXXX",
      "note": "Kuota 10 orang",
      "status": "active",
      "createdAt": "2026-12-19T01:00:00.000Z",
      "expiresAt": null
    }
  ]
}
```

`status`: `active` | `expired` | `hidden`. Bila `expiresAt` terlewati, link otomatis tampil sebagai *Habis* di halaman publik tanpa perlu menyimpan ulang.

File ini juga bisa diedit langsung di GitHub bila perlu.

## Coba di komputer sendiri

```bash
python3 -m http.server -d public 8080   # lalu buka http://localhost:8080
```

(Header di `_headers` hanya berlaku di Cloudflare; di lokal fungsi situs tetap jalan.)

## Pemecahan masalah

| Pesan | Penyebab / solusi |
|---|---|
| Token tidak valid atau sudah kedaluwarsa | Buat token baru (langkah 3). |
| Token tidak punya izin | Pastikan **Contents: Read and write** dan token dibatasi ke repo yang benar. |
| Repo tidak ditemukan… | Cek pemilik/nama repo; token fine-grained harus diberi akses ke repo itu. |
| Data di GitHub sudah berubah | Klik **Muat ulang**, lalu ulangi perubahan. |
| Perubahan belum muncul di situs | Tunggu deploy Cloudflare selesai (tab *Deployments*), lalu muat ulang halaman. |
| Branch tidak ditemukan | Isi kolom Branch sesuai branch produksi di Cloudflare. |

## Catatan

Situs ini **tidak resmi** dan tidak berafiliasi dengan DANA. Peringatan untuk tidak membagikan PIN/OTP sengaja ditampilkan di halaman publik.

Cloudflare kini merekomendasikan *Workers Static Assets* untuk situs statis baru, tetapi Pages tetap berfungsi dan sesuai dengan permintaanmu; struktur folder ini juga bisa dipakai di keduanya.
