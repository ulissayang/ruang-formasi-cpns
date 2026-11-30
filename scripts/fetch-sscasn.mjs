#!/usr/bin/env node
/**
 * fetch-sscasn.mjs — Ruang Formasi CPNS
 * Kerangka pengambil data publik SSCASN (Daftar Formasi) untuk pembaruan berkala.
 *
 * STATUS: endpoint API SSCASN belum terverifikasi dari halaman publik
 * (verifikasi 30 November 2026: halaman daftar-formasi tidak memperlihatkan
 * endpoint JSON, dan belum ada kolom jumlah pelamar/lulus verifikasi).
 * Sesuai aturan proyek: JANGAN menebak endpoint. Skrip ini saat ini hanya:
 *   1. memvalidasi data/formasi.json yang ada,
 *   2. memperbarui meta.updated_at,
 *   3. melaporkan apakah field pelamar/rasio sudah terisi.
 *
 * TODO (setelah endpoint terverifikasi secara resmi):
 *   - Ambil daftar formasi publik SSCASN (tanpa login) dari endpoint resmi.
 *   - Petakan field: jabatan, instansi, lokasi penempatan, jenis formasi,
 *     jumlah kebutuhan, rentang usia, estimasi gaji, kualifikasi pendidikan.
 *   - DETEKSI kolom jumlah pelamar/lulus verifikasi: bila kolom itu muncul,
 *     isi pelamar_ms per formasi dan hitung rasio = pelamar_ms / kuota_total.
 *     Bila belum muncul, biarkan null (portal menampilkan "Belum tersedia di SSCASN").
 *   - JANGAN menimpa syarat lamaran dari PDF instansi; SSCASN hanya melengkapi
 *     gaji/usia/kebutuhan per penempatan dengan label sumber per field.
 *   - Tulis ulang data/formasi.json (JSON kompak) hanya bila ada perubahan.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataPath = join(root, "data", "formasi.json");

const REQUIRED_TOP = ["meta", "formasi"];
const REQUIRED_FORMASI = ["id", "instansi", "jabatan", "kualifikasi_pendidikan", "syarat", "sumber"];

function validate(data) {
  const errors = [];
  for (const k of REQUIRED_TOP) if (!(k in data)) errors.push(`field atas hilang: ${k}`);
  if (!Array.isArray(data.formasi)) errors.push("formasi bukan array");
  else {
    data.formasi.forEach((f, i) => {
      for (const k of REQUIRED_FORMASI) if (!(k in f)) errors.push(`formasi[${i}] hilang: ${k}`);
    });
  }
  return errors;
}

async function fetchSscasn() {
  // TODO: implementasikan setelah endpoint publik SSCASN terverifikasi.
  // Jangan menebak URL. Kembalikan null selama belum terverifikasi.
  return null;
}

async function main() {
  const raw = await readFile(dataPath, "utf8");
  const data = JSON.parse(raw);
  const errors = validate(data);
  if (errors.length) {
    console.error("Validasi GAGAL:\n- " + errors.join("\n- "));
    process.exit(1);
  }
  console.log(`Validasi OK: ${data.formasi.length} formasi, ${data.meta.total_instansi} instansi.`);

  const sscasn = await fetchSscasn();
  if (sscasn === null) {
    console.log("SSCASN: endpoint belum terverifikasi — data pelamar/rasio dibiarkan null (\"Belum tersedia di SSCASN\").");
  }

  const now = new Date();
  const wit = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  data.meta.updated_at = wit.toISOString().replace("Z", "+09:00");
  await writeFile(dataPath, JSON.stringify(data), "utf8");
  console.log("meta.updated_at diperbarui:", data.meta.updated_at);
}

main().catch((e) => { console.error(e); process.exit(1); });
