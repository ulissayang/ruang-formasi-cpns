#!/usr/bin/env node
/** Bangun data/ringkas.json + data/instansi.json dari chunk formasi-*.json.
 * Indeks ringkas dipakai untuk filter + pagination (Show entries), cek
 * kelayakan, banding, dan statistik tanpa memuat semua detail syarat di awal.
 * Detail per formasi dimuat lazy dari chunk-nya saat kartu dibuka.
 * Jalankan ulang setiap dataset berubah:
 *   node scripts/build-ringkas.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const idx = JSON.parse(await readFile(join(root, "data/index.json"), "utf8"));
const FIELDS = ["id","instansi","instansi_nama","jabatan","jenjang","kualifikasi_pendidikan","kuota_total","kuota_umum","kuota_disabilitas","kuota_cumlaude","kuota_papua","penempatan","gaji_min","gaji_max","pelamar_ms","rasio"];
const SYARAT_FIELDS = ["usia_min","usia_max","ipk_min","rapor_min","toefl","tinggi_min","tato_tindik","buta_warna","ikatan_kerja"];
const ringkas = [];
const perInstansi = new Map();
for (const file of idx.files) {
  const data = JSON.parse(await readFile(join(root, file), "utf8"));
  for (const f of data.formasi) {
    const r = Object.fromEntries(FIELDS.map((k) => [k, f[k] ?? null]));
    const s = f.syarat?.skb_tambahan;
    r.skb_tambahan_flag = !s ? null : (s.toLowerCase().startsWith("ada") ? "ada" : "tidak");
    for (const k of SYARAT_FIELDS) r[k] = f.syarat?.[k] ?? null;
    r.chunk = file;
    ringkas.push(r);

    if (!perInstansi.has(f.instansi)) {
      perInstansi.set(f.instansi, {
        instansi: f.instansi, instansi_nama: f.instansi_nama || f.instansi,
        jumlah_formasi: 0, total_kuota: 0,
        jadwal: new Set(), tahapan: new Set(), sumber: new Map(),
      });
    }
    const p = perInstansi.get(f.instansi);
    p.jumlah_formasi += 1;
    p.total_kuota += f.kuota_total || 0;
    if (f.syarat?.jadwal_pendaftaran) p.jadwal.add(f.syarat.jadwal_pendaftaran);
    if (f.syarat?.tahapan_seleksi) p.tahapan.add(f.syarat.tahapan_seleksi);
    if (f.sumber?.file_pdf) p.sumber.set(f.sumber.file_pdf, f.sumber);
  }
}
await writeFile(join(root, "data/ringkas.json"), JSON.stringify({ meta: idx.meta, files: idx.files, formasi: ringkas }), "utf8");
const instansi = [...perInstansi.values()].map((p) => ({
  instansi: p.instansi, instansi_nama: p.instansi_nama,
  jumlah_formasi: p.jumlah_formasi, total_kuota: p.total_kuota,
  jadwal: [...p.jadwal], tahapan: [...p.tahapan], sumber: [...p.sumber.values()],
})).sort((a, b) => b.total_kuota - a.total_kuota);
await writeFile(join(root, "data/instansi.json"), JSON.stringify({ meta: idx.meta, instansi }), "utf8");
console.log(`ringkas.json: ${ringkas.length} formasi; instansi.json: ${instansi.length} instansi`);
