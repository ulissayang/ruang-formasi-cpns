#!/usr/bin/env node
/** Bangun data/ringkas.json dari chunk formasi-*.json.
 * Indeks ringkas dipakai untuk filter + pagination (Show entries) tanpa memuat
 * semua detail syarat di awal. Detail per formasi dimuat lazy dari chunk-nya
 * saat kartu dibuka. Jalankan ulang setiap dataset berubah:
 *   node scripts/build-ringkas.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const idx = JSON.parse(await readFile(join(root, "data/index.json"), "utf8"));
const FIELDS = ["id","instansi","instansi_nama","jabatan","jenjang","kualifikasi_pendidikan","kuota_total","kuota_umum","kuota_disabilitas","kuota_cumlaude","kuota_papua","penempatan","gaji_min","gaji_max","pelamar_ms","rasio"];
const ringkas = [];
for (const file of idx.files) {
  const data = JSON.parse(await readFile(join(root, file), "utf8"));
  for (const f of data.formasi) {
    const r = Object.fromEntries(FIELDS.map((k) => [k, f[k] ?? null]));
    const s = f.syarat?.skb_tambahan;
    r.skb_tambahan_flag = !s ? null : (s.toLowerCase().startsWith("ada") ? "ada" : "tidak");
    r.chunk = file;
    ringkas.push(r);
  }
}
await writeFile(join(root, "data/ringkas.json"), JSON.stringify({ meta: idx.meta, files: idx.files, formasi: ringkas }), "utf8");
console.log(`ringkas.json: ${ringkas.length} formasi`);
