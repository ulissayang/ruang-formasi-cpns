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
/** Komponen tes diekstrak dari teks resmi tahapan_seleksi + skb_tambahan
 * pada pengumuman instansi. Hanya komponen yang tertulis yang dicatat. */
const TES_PATTERNS = [
  ["Seleksi Administrasi", /administrasi/i],
  ["SKD CAT", /\bSKD\b/],
  ["SKB CAT", /SKB[^.]*\bCAT\b|CAT BKN/i],
  ["SKB Non-CAT", /non-?cat/i],
  ["Psikotes / Psikologi", /psikotes|psikologi/i],
  ["Psikiatri", /psikiatri/i],
  ["Wawancara", /wawancara/i],
  ["Praktik Kerja", /praktik kerja|praktek kerja/i],
  ["Tes Kesehatan", /kesehatan/i],
  ["Kesamaptaan", /kesamaptaan|jasmani/i],
  ["Potensi Akademik", /potensi akademik/i],
  ["Seleksi Potensi", /seleksi potensi/i],
  ["Potensi & Kepribadian", /potensi dan kepribadian/i],
  ["Tes IQ", /\bIQ\b/],
  ["SJT", /situational|\bSJT\b/i],
  ["Pengamatan Fisik", /pengamatan fisik/i],
  ["Litpers", /litpers|penelitian personel/i],
];
function tesOf(f) {
  const text = `${f.syarat?.tahapan_seleksi || ""} ${f.syarat?.skb_tambahan || ""}`;
  return TES_PATTERNS.filter(([, re]) => re.test(text)).map(([label]) => label);
}
const ringkas = [];
const perInstansi = new Map();
for (const file of idx.files) {
  const data = JSON.parse(await readFile(join(root, file), "utf8"));
  for (const f of data.formasi) {
    const r = Object.fromEntries(FIELDS.map((k) => [k, f[k] ?? null]));
    const s = f.syarat?.skb_tambahan;
    r.skb_tambahan_flag = !s ? null : (s.toLowerCase().startsWith("ada") ? "ada" : "tidak");
    for (const k of SYARAT_FIELDS) r[k] = f.syarat?.[k] ?? null;
    r.tes = tesOf(f);
    r.chunk = file;
    ringkas.push(r);

    if (!perInstansi.has(f.instansi)) {
      perInstansi.set(f.instansi, {
        instansi: f.instansi, instansi_nama: f.instansi_nama || f.instansi,
        jumlah_formasi: 0, total_kuota: 0,
        jadwal: new Set(), tahapan: new Set(), sumber: new Map(), tes: new Set(), skb: new Set(),
      });
    }
    const p = perInstansi.get(f.instansi);
    p.jumlah_formasi += 1;
    p.total_kuota += f.kuota_total || 0;
    if (f.syarat?.jadwal_pendaftaran) p.jadwal.add(f.syarat.jadwal_pendaftaran);
    if (f.syarat?.tahapan_seleksi) p.tahapan.add(f.syarat.tahapan_seleksi);
    if (f.syarat?.skb_tambahan) p.skb.add(f.syarat.skb_tambahan);
    for (const t of r.tes) p.tes.add(t);
    if (f.sumber?.file_pdf) p.sumber.set(f.sumber.file_pdf, f.sumber);
  }
}
await writeFile(join(root, "data/ringkas.json"), JSON.stringify({ meta: idx.meta, files: idx.files, formasi: ringkas }), "utf8");
const instansi = [...perInstansi.values()].map((p) => ({
  instansi: p.instansi, instansi_nama: p.instansi_nama,
  jumlah_formasi: p.jumlah_formasi, total_kuota: p.total_kuota,
  jadwal: [...p.jadwal], tahapan: [...p.tahapan], skb: [...p.skb], tes: [...p.tes], sumber: [...p.sumber.values()],
})).sort((a, b) => b.total_kuota - a.total_kuota);
await writeFile(join(root, "data/instansi.json"), JSON.stringify({ meta: idx.meta, instansi }), "utf8");
console.log(`ringkas.json: ${ringkas.length} formasi; instansi.json: ${instansi.length} instansi`);
