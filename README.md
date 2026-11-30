# Ruang Formasi CPNS

Portal analisa formasi CPNS 2026: jabatan, kualifikasi pendidikan, kuota per jenis kebutuhan
(Umum, Penyandang Disabilitas, Cum Laude, Putra/Putri Papua), penempatan, rentang gaji, dan
**syarat lengkap dari pengumuman resmi masing-masing instansi**.

Situs statis murni (HTML/CSS/JS vanilla, tanpa build step dan tanpa library), siap di-deploy ke
GitHub lalu di-online-kan lewat Cloudflare Pages.

## Isi repositori

| Berkas | Fungsi |
|---|---|
| `index.html` | Halaman Home (Mikasa) — hero, statistik, pintasan fitur & tokoh |
| `formasi.html` | Halaman Peta Formasi (Armin) — filter, daftar Show entries, detail |
| `fitur.html` | Halaman Fitur (Hange) — penjelasan fitur & cara memakai |
| `konteks.html` | Halaman Konteks Nasional (Erwin) — konteks KepmenPANRB 674/2026 |
| `styles.css` | Tema visual (hijau militer + perkamen, terang/gelap mengikuti sistem) |
| `app.js` | Logika filter, kartu, detail, dan pemandu |
| `data/formasi.json` | Dataset formasi (sumber kebenaran portal) |
| `data/ringkas.json` | Indeks ringkas untuk filter + pagination (dibangun `scripts/build-ringkas.mjs`) |
| `data/formasi-<n>.json` | Chunk detail per kelompok instansi, dimuat lazy saat kartu dibuka |
| `docs/arsitektur-data.md` | Catatan lazy loading vs database server-side (D1 + Worker) |
| `scripts/fetch-sscasn.mjs` | Kerangka pembaruan data berkala (lihat catatan di bawah) |
| `scripts/build-ringkas.mjs` | Membangun ulang `data/ringkas.json` dari chunk |
| `.github/workflows/update-data.yml` | Cron GitHub Actions tiap 6 jam untuk menjalankan skrip pembaruan |
| `assets/` | Slot gambar tokoh pemandu (`guide.png`, `guide-<konteks>.png`) |

## Deploy ke Cloudflare Pages

1. Push repositori ini ke GitHub (nama repositori: `ruang-formasi-cpns`).
2. Di Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → pilih repositori.
3. Pengaturan build:
   - **Build command:** kosongkan (tidak ada build step).
   - **Build output directory:** `/` (root repositori).
4. Deploy. Setiap push ke branch utama otomatis men-deploy ulang.

Alternatif: unggah folder ini langsung lewat "Upload assets" di Cloudflare Pages.

## Sumber data dan label kejujuran

- **Syarat lamaran selalu dari pengumuman instansi pemilik formasi** (PDF resmi `.go.id` yang
  telah diverifikasi), bukan syarat umum KemenPANRB.
- KepmenPANRB 674/2026 hanya ditampilkan sebagai **konteks mekanisme nasional** (ambang SKD)
  pada bagian terpisah dan berlabel jelas; tidak dicampur ke syarat per jabatan.
- Field yang tidak tercantum dalam pengumuman instansi bernilai `null` dan ditampilkan sebagai
  **"Tidak tercantum di pengumuman instansi"**. Portal tidak mengisi field dari pengetahuan umum.
- Rentang gaji hanya ditampilkan bila tercantum dalam pengumuman/lampiran instansi.
- Setiap formasi membawa `sumber` (nama berkas PDF, nomor pengumuman, tanggal, jenis sumber).
  Khusus Kemenkeu: yang tersedia baru penetapan kebutuhan (KepmenPANRB 675/2026, salinan
  pindaian); pengumuman seleksinya belum terbit, sehingga syaratnya belum tersedia dan
  ditandai apa adanya.
- **Jumlah pelamar & rasio persaingan:** verifikasi laman publik SSCASN Daftar Formasi pada
  30 November 2026 menunjukkan 15 instansi / 6.403 formasi, tetapi **belum ada kolom jumlah
  pelamar/lulus verifikasi**. Karena itu portal menampilkan "Belum tersedia di SSCASN".
  Portal ini memuat 11 instansi yang dokumen pengumuman resminya telah diperoleh.

## Cara kerja pembaruan data

- `.github/workflows/update-data.yml` menjalankan `scripts/fetch-sscasn.mjs` tiap 6 jam dan
  meng-commit perubahan `data/formasi.json` bila ada. Cloudflare Pages men-deploy ulang otomatis.
- Saat ini endpoint API publik SSCASN **belum terverifikasi** dari halaman publik, sehingga
  skrip hanya memvalidasi JSON dan memperbarui `meta.updated_at`. Skrip dirancang modular:
  begitu endpoint resmi terverifikasi, fungsi `fetchSscasn()` diisi untuk mengambil daftar
  formasi publik dan **mendeteksi kemunculan kolom jumlah pelamar**; bila kolom itu muncul,
  `pelamar_ms` dan `rasio` diisi, bila belum, tetap `null`.
- Syarat lamaran dari PDF instansi tidak pernah ditimpa data SSCASN; SSCASN hanya boleh
  melengkapi gaji/usia/kebutuhan per penempatan dengan label sumber per field.

## Pemandu (opsional)

Tokoh pemandu statis (tanpa animasi) menjelaskan tiap fitur lewat gelembung dialog:
beranda/pencarian, filter, kartu formasi, detail syarat, kolom pelamar/rasio, gaji, dan info
pembaruan. Gambar final diletakkan di:

- `assets/guide.png` — gambar utama (tombol pemandu + gelembung).
- `assets/guide-beranda.png`, `guide-filter.png`, `guide-kartu.png`, `guide-syarat.png`,
  `guide-pelamar.png`, `guide-gaji.png`, `guide-update.png` — varian per konteks (opsional).

Bila gambar belum ada, portal memakai siluet vektor cadangan dan seluruh fungsi tetap berjalan.
Gunakan gambar terkompresi (target ≤ 80 KB per berkas) dan pemuatan `lazy` agar web tetap ringan.
Pemandu dapat dimatikan pengguna ("Matikan pemandu" / tombol "Pemandu" di header); pilihan
tersimpan di `localStorage`.

## Keringanan

- Tanpa framework/library; CSS dan JS masing-masing satu berkas kecil.
- Tekstur kertas dibuat dengan gradasi CSS, bukan gambar latar.
- Gambar pemandu dimuat `lazy` dan tidak memblokir render; kegagalan gambar tidak mengganggu
  data, filter, maupun detail.
- Daftar formasi memakai **Show entries + pagination di bawah** (12/24/48/96) — hanya satu
  halaman kartu yang digambar browser.
- Data dimuat **lazy**: indeks ringkas dulu, detail syarat per chunk hanya saat kartu dibuka
  (lihat `docs/arsitektur-data.md` untuk pilihan database server-side D1 + Worker).
- Filter **Sedikit pelamar** (rasio < 10/kursi) dan **Banyak pelamar** (rasio ≥ 20/kursi)
  tersedia; aktif begitu data pelamar SSCASN tersedia.
