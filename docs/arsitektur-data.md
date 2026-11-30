# Arsitektur Data — Ruang Formasi CPNS

## Yang dipakai sekarang (statis + lazy loading)

- **Indeks ringkas** `data/ringkas.json` (±181 KB, ±18 KB setelah gzip Cloudflare) dimuat pertama.
  Isinya hanya field untuk kartu + filter: jabatan, instansi, jenjang, kualifikasi, kuota,
  gaji, pelamar/rasio, flag SKB, dan penunjuk `chunk`.
- **Detail syarat** tidak ikut dimuat di awal. Saat kartu diklik, browser mengambil
  chunk `data/formasi-<n>.json` (±42 KB) sekali, lalu menyimpannya di cache sesi.
- **Show entries + pagination** di bawah daftar (12/24/48/96 per halaman) — browser hanya
  menggambar kartu satu halaman, bukan semua 216 kartu sekaligus.
- Gambar hero/pemandu WebP terkompresi, `srcset` untuk HP, pemandu `loading="lazy"`.

Keuntungan: gratis di Cloudflare Pages, tidak ada server/database yang bisa down,
tetap cepat untuk ribuan pengunjung karena semua berkas statis dan ter-cache CDN.

## Kapan perlu Database server-side?

Pindah ke server-side (Cloudflare **D1 + Worker**) masuk akal bila:

- Jumlah formasi membesar ke puluhan ribu baris (data SSCASN nasional penuh), atau
- Data pelamar harus diperbarui sangat sering (menit/jam) dan tidak bisa menunggu
  commit + deploy statis, atau
- Perlu pencarian teks penuh (full-text search) di server.

Kontrak API yang disiapkan (UI tidak perlu berubah banyak):

```
GET /api/formasi?page=1&per_page=24&instansi=BPKP&jenjang=S-1&jurusan=Teknik%20Informatika
    &kebutuhan=umum&skb=tidak&pelamar=sedikit&gaji_min=8000000&sort=rasio-rendah
→ { total, page, per_page, data: [ ...field ringkas... ] }

GET /api/formasi/:id
→ { ...detail lengkap termasuk syarat instansi... }
```

Skema D1 minimal: tabel `formasi` (kolom sama dengan field ringkas + `syarat_json`,
`sumber_json`, `catatan`), indeks pada `instansi`, `jenjang`, `rasio`, `gaji_max`.

## Filter pelamar

- **Sedikit pelamar**: rasio pelamar/kuota < 10 per kursi.
- **Banyak pelamar**: rasio ≥ 20 per kursi.
- Rasio 10–19 tampil sebagai "Pelamar sedang" pada kartu.
- Selama SSCASN belum menyediakan kolom jumlah pelamar/lulus verifikasi,
  semua formasi berstatus "Belum ada data pelamar" dan filter Sedikit/Banyak
  menghasilkan 0 — itu disengaja, bukan bug. Begitu kolom tersedia dan
  `pelamar_ms` terisi, filter + urutan pelamar/rasio langsung bekerja.
