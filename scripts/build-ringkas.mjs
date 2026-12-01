#!/usr/bin/env node
/** Bangun data/ringkas-1.json + data/ringkas-2.json + data/instansi.json dari chunk formasi-*.json.
 * Indeks ringkas dipakai untuk filter + pagination (Show entries), cek
 * kelayakan, banding, dan statistik tanpa memuat semua detail syarat di awal.
 * Detail per formasi dimuat lazy dari chunk-nya saat kartu dibuka.
 *
 * FORMAT BARU (1 Des 2026): ringkas.json tunggal (7,37 MB) tidak bisa di-push —
 * push-files gagal HTTP 413 di 7,37 MB (pretty) maupun 6,75 MB (compact).
 * Maka indeks dipecah jadi 2 file dan field yang sama di semua sub-entri satu
 * jabatan didedup ke peta "shared" (per grup), jadi tiap file ~2 MB.
 * Aplikasi memuat kedua file lalu menggabungkan field bersama kembali
 * (lihat loadRingkas di app.js; chat.js memakai fungsi yang sama).
 *   ringkas-1.json / ringkas-2.json: {meta, files, shared, formasi}
 *   shared: {s0: {jenjang, kualifikasi_pendidikan, instansi, instansi_nama,
 *            chunk, usia_min, usia_max, ipk_min, rapor_min, toefl, tinggi_min,
 *            tato_tindik, buta_warna, ikatan_kerja, skb_tambahan_flag, tes}}
 *   formasi: entri dengan field unik (id, jabatan, kuota*, penempatan,
 *            gaji_min/max, pelamar_ms/rasio) + kunci "s" bila memakai shared.
 *   Entri yang field bersamanya unik (grup satu anggota) menyimpan field itu
 *   langsung (tanpa "s") — tanpa overhead peta.
 * Pembagian 2 file: berurutan (urutan entri dipertahankan) dan dipotong di
 * batas grup terdekat dengan setengah total ukuran, supaya seimbang.
 *
 * ATURAN PELAMAR: kunci pelamar_ms/rasio HANYA dipertahankan untuk entri yang
 * sudah memilikinya di ringkas yang ada (nilai diambil dari ringkas lama,
 * bukan dari chunk — chunk membawa 882 kunci, ringkas hanya 323; semuanya
 * null). Entri baru TIDAK diberi kunci pelamar (aturan user: "jangan kasih
 * masuk pelamar"). Builder tidak pernah menambah kunci ini.
 *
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
/** Field yang sama di semua sub-entri satu jabatan — disimpan sekali di "shared". */
const SHARED_FIELDS = ["jenjang","kualifikasi_pendidikan","instansi","instansi_nama","chunk","usia_min","usia_max","ipk_min","rapor_min","toefl","tinggi_min","tato_tindik","buta_warna","ikatan_kerja","skb_tambahan_flag","tes"];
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

/* Pelamar: pertahankan hanya yang sudah ada di ringkas yang ada (lama).
 * Baca ringkas-1/2 (format baru) dulu, lalu ringkas.json (format lama) bila
 * masih ada. Bila tidak ada file ringkas sama sekali, tidak ada kunci yang
 * dipertahankan (entri baru tidak diberi kunci pelamar). */
const pelamarLama = new Map(); // id -> {pelamar_ms, rasio}
for (const name of ["data/ringkas-1.json", "data/ringkas-2.json", "data/ringkas.json"]) {
  try {
    const old = JSON.parse(await readFile(join(root, name), "utf8"));
    for (const e of old.formasi || []) {
      if ("pelamar_ms" in e) pelamarLama.set(e.id, { pelamar_ms: e.pelamar_ms ?? null, rasio: ("rasio" in e ? e.rasio ?? null : null) });
    }
  } catch { /* file belum ada — abaikan */ }
}

const ringkas = [];
const perInstansi = new Map();
for (const file of idx.files) {
  const data = JSON.parse(await readFile(join(root, file), "utf8"));
  for (const f of data.formasi) {
    const r = {};
    for (const k of FIELDS) {
      if (k === "pelamar_ms" || k === "rasio") {
        if (pelamarLama.has(f.id)) r[k] = pelamarLama.get(f.id)[k];
        continue;
      }
      r[k] = f[k] ?? null;
    }
    // Normalisasi: kualifikasi harus string (dipakai .toLowerCase() oleh chat.js).
    // Satu entri KKP (Teknisi Kesehatan Ikan, ditambah dari SSCSN) sempat
    // membawa array di sini dan membuat seluruh chat gagal ("terputus").
    if (Array.isArray(r.kualifikasi_pendidikan)) r.kualifikasi_pendidikan = r.kualifikasi_pendidikan.join(" | ");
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

/* Dedup: kelompokkan entri berdasar field bersama (JSON-nya harus sama persis). */
const groupKey = (r) => JSON.stringify(SHARED_FIELDS.map((k) => r[k]));
const groups = new Map(); // key -> {shared, members}
for (const r of ringkas) {
  const key = groupKey(r);
  if (!groups.has(key)) {
    const shared = {};
    for (const k of SHARED_FIELDS) shared[k] = r[k];
    groups.set(key, { shared, members: [] });
  }
  groups.get(key).members.push(r);
}
let gi = 0;
const groupId = new Map();
for (const key of groups.keys()) groupId.set(key, "s" + (gi++));
/* Tandai grup tiap entri SEBELUM field bersama dihapus — setelah dedup,
 * groupKey(r) tidak bisa dihitung lagi (field-nya sudah pindah ke shared). */
for (const r of ringkas) r._g = groupKey(r);
const sharedMap = {};
for (const r of ringkas) {
  const key = r._g;
  const g = groups.get(key);
  if (g.members.length > 1) {
    r.s = groupId.get(key);
    for (const k of SHARED_FIELDS) delete r[k];
  }
}
for (const [key, g] of groups) {
  if (g.members.length > 1) sharedMap[groupId.get(key)] = g.shared;
}

/* Pecah jadi 2 file BERURUTAN (urutan entri dipertahankan persis — gabungan
 * kedua file sama dengan urutan semula). Bobot tiap entri = panjang JSON-nya
 * (sudah didedup); bobot shared satu grup dihitung sekali, saat anggota
 * pertamanya dijumpai. Potong saat bobot kumulatif melewati setengah total.
 * Grup yang kebetulan terbelah di titik potong field bersamanya muncul di
 * kedua file (duplikasi sekali, hanya untuk grup itu) — sharedFor di bawah
 * mengambil grup dari entri tiap file, jadi tidak ada referensi antar-file. */
ringkas.forEach((r, i) => { r._idx = i; });
/* Bobot = panjang JSON entri apa adanya saat ditulis (tanpa kunci sementara
 * _idx/_g — keduanya dihapus sebelum tulis dan tidak boleh ikut menimbang). */
const entryWeight = ringkas.map((r) => {
  const c = { ...r }; delete c._idx; delete c._g; return JSON.stringify(c).length;
});
const sharedWeight = new Map();
for (const [key, g] of groups) {
  if (g.members.length > 1) sharedWeight.set(key, JSON.stringify(g.shared).length);
}
const totalWeight = entryWeight.reduce((a, b) => a + b, 0) + [...sharedWeight.values()].reduce((a, b) => a + b, 0);
let acc = 0, splitIdx = ringkas.length;
const seenGroups = new Set();
for (let i = 0; i < ringkas.length; i++) {
  const key = ringkas[i]._g;
  if (!seenGroups.has(key)) {
    seenGroups.add(key);
    if (sharedWeight.has(key)) acc += sharedWeight.get(key);
  }
  acc += entryWeight[i];
  if (acc >= totalWeight / 2) { splitIdx = i + 1; break; }
}
const part1 = ringkas.slice(0, splitIdx);
const part2 = ringkas.slice(splitIdx);
const contiguous = part1.length === 0 || part2.length === 0 || part1[part1.length - 1]._idx < part2[0]._idx;
for (const r of ringkas) { delete r._idx; delete r._g; }
const sharedFor = (part) => {
  const m = {};
  for (const r of part) if (r.s) m[r.s] = sharedMap[r.s];
  return m;
};
const writePart = async (name, part) => {
  const obj = { meta: idx.meta, files: idx.files, shared: sharedFor(part), formasi: part };
  const text = JSON.stringify(obj, null, 2) + "\n";
  await writeFile(join(root, name), text, "utf8");
  return Buffer.byteLength(text, "utf8");
};
const s1 = await writePart("data/ringkas-1.json", part1);
const s2 = await writePart("data/ringkas-2.json", part2);

const instansi = [...perInstansi.values()].map((p) => ({
  instansi: p.instansi, instansi_nama: p.instansi_nama,
  jumlah_formasi: p.jumlah_formasi, total_kuota: p.total_kuota,
  jadwal: [...p.jadwal], tahapan: [...p.tahapan], skb: [...p.skb], tes: [...p.tes], sumber: [...p.sumber.values()],
})).sort((a, b) => b.total_kuota - a.total_kuota);
await writeFile(join(root, "data/instansi.json"), JSON.stringify({ meta: idx.meta, instansi }), "utf8");
console.log(`ringkas-1.json: ${part1.length} formasi, ${(s1 / 1024).toFixed(0)} KB; ringkas-2.json: ${part2.length} formasi, ${(s2 / 1024).toFixed(0)} KB; shared: ${Object.keys(sharedMap).length} grup (dari ${groups.size}); pelamar dipertahankan: ${pelamarLama.size} entri; instansi.json: ${instansi.length} instansi; potongan berurutan: ${contiguous ? "ya" : "TIDAK — cek urutan"}`);
