"use strict";
/* Ruang Formasi CPNS — logika portal (vanilla JS, tanpa library).
   Data: data/formasi.json (syarat dari pengumuman resmi masing-masing instansi).
   Pemandu bersifat opsional dan tidak memengaruhi fungsi utama. */

const NULL_TEXT = "Tidak tercantum di pengumuman instansi";
const PELAMAR_TEXT = "Belum tersedia di SSCASN";

const $ = (id) => document.getElementById(id);
const els = {
  statInstansi: $("stat-instansi"), statFormasi: $("stat-formasi"),
  statKuota: $("stat-kuota"), statUpdated: $("stat-updated"),
  sscasnNote: $("sscasn-note"), konteksJudul: $("konteks-judul"), konteksIsi: $("konteks-isi"),
  fSearch: $("f-search"), fInstansi: $("f-instansi"), fJenjang: $("f-jenjang"),
  fJurusan: $("f-jurusan"), fKebutuhan: $("f-kebutuhan"), fSkb: $("f-skb"),
  fGaji: $("f-gaji"), fSort: $("f-sort"), btnReset: $("btn-reset"),
  resultCount: $("result-count"), grid: $("grid"), empty: $("empty"),
  modalBackdrop: $("modal-backdrop"), modalContent: $("modal-content"), modalClose: $("modal-close"),
};

let DATA = { meta: {}, formasi: [] };

function fmtNum(n) {
  return n === null || n === undefined ? "–" : Number(n).toLocaleString("id-ID");
}
function fmtRp(n) {
  return n === null || n === undefined ? NULL_TEXT : "Rp" + Number(n).toLocaleString("id-ID");
}
function fmtDate(iso) {
  if (!iso) return "–";
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) +
    " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".") + " WIT";
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function valOrNull(v) {
  return v === null || v === undefined || v === "" ? `<span class="null-note">${NULL_TEXT}</span>` : esc(v);
}
function skbAda(f) {
  const s = f.syarat && f.syarat.skb_tambahan;
  if (!s) return null;
  return s.toLowerCase().startsWith("ada");
}

function renderStats() {
  const m = DATA.meta || {};
  els.statInstansi.textContent = fmtNum(m.total_instansi);
  els.statFormasi.textContent = fmtNum(m.total_formasi);
  els.statKuota.textContent = fmtNum(m.total_kuota);
  els.statUpdated.textContent = fmtDate(m.updated_at);
  els.sscasnNote.textContent = m.catatan_sscasn || "";
  const k = m.konteks_nasional || {};
  els.konteksJudul.textContent = k.judul || "Konteks Nasional";
  els.konteksIsi.textContent = k.isi || "";
}

function fillInstansi() {
  const names = [...new Set(DATA.formasi.map((f) => f.instansi))].sort();
  for (const n of names) {
    const opt = document.createElement("option");
    opt.value = n; opt.textContent = n;
    els.fInstansi.appendChild(opt);
  }
}

function applyFilters() {
  const q = els.fSearch.value.trim().toLowerCase();
  const inst = els.fInstansi.value;
  const jen = els.fJenjang.value;
  const jur = els.fJurusan.value.trim().toLowerCase();
  const keb = els.fKebutuhan.value;
  const skb = els.fSkb.value;
  const gajiMin = els.fGaji.value === "" ? null : Number(els.fGaji.value);
  const sort = els.fSort.value;

  let out = DATA.formasi.filter((f) => {
    if (inst && f.instansi !== inst) return false;
    if (jen && !(f.jenjang || []).includes(jen)) return false;
    if (q && !(f.jabatan + " " + f.instansi + " " + (f.kualifikasi_pendidikan || "")).toLowerCase().includes(q)) return false;
    if (jur && !(f.kualifikasi_pendidikan || "").toLowerCase().includes(jur)) return false;
    if (keb) {
      const key = { umum: "kuota_umum", disabilitas: "kuota_disabilitas", cumlaude: "kuota_cumlaude", papua: "kuota_papua" }[keb];
      if (!(f[key] > 0)) return false;
    }
    if (skb) {
      const ada = skbAda(f);
      if (skb === "ada" && ada !== true) return false;
      if (skb === "tidak" && ada !== false) return false;
    }
    if (gajiMin !== null && !(f.gaji_max !== null && f.gaji_max >= gajiMin)) return false;
    return true;
  });

  out.sort((a, b) => {
    if (sort === "kuota") return (b.kuota_total || 0) - (a.kuota_total || 0);
    if (sort === "gaji") return (b.gaji_max || -1) - (a.gaji_max || -1);
    return a.jabatan.localeCompare(b.jabatan, "id");
  });
  return out;
}

function kuotaLine(f) {
  const parts = [];
  if (f.kuota_umum) parts.push(`Umum <b>${fmtNum(f.kuota_umum)}</b>`);
  if (f.kuota_disabilitas) parts.push(`Disabilitas <b>${fmtNum(f.kuota_disabilitas)}</b>`);
  if (f.kuota_cumlaude) parts.push(`Cum Laude <b>${fmtNum(f.kuota_cumlaude)}</b>`);
  if (f.kuota_papua) parts.push(`Papua <b>${fmtNum(f.kuota_papua)}</b>`);
  return parts.length ? parts.join(" · ") : "Rincian per jenis kebutuhan belum tersedia";
}

function cardHtml(f) {
  const gaji = f.gaji_min === null
    ? `<span class="null-note">Gaji: ${NULL_TEXT}</span>`
    : `Gaji: <b>${fmtRp(f.gaji_min)} – ${fmtRp(f.gaji_max)}</b>`;
  const jenjang = (f.jenjang || []).map((j) => `<span class="chip chip-strong">${esc(j)}</span>`).join("");
  return `
  <button type="button" class="card" data-id="${esc(f.id)}" aria-haspopup="dialog">
    <span class="card-instansi">${esc(f.instansi)} — ${esc(f.instansi_nama)}</span>
    <h3>${esc(f.jabatan)}</h3>
    <span class="card-meta">${jenjang}<span class="chip">Kuota ${fmtNum(f.kuota_total)}</span></span>
    <span class="card-kuota">${kuotaLine(f)}</span>
    <span class="card-gaji">${gaji}</span>
    <span class="card-pelamar">Pelamar lolos verifikasi: ${PELAMAR_TEXT} · Rasio persaingan: ${PELAMAR_TEXT}</span>
    <span class="card-detail-link">Lihat syarat lengkap →</span>
  </button>`;
}

function render() {
  const list = applyFilters();
  els.grid.innerHTML = list.map(cardHtml).join("");
  els.empty.hidden = list.length !== 0;
  els.resultCount.textContent = `Menampilkan ${fmtNum(list.length)} dari ${fmtNum(DATA.formasi.length)} jabatan/formasi.`;
  els.grid.querySelectorAll(".card").forEach((c) => {
    c.addEventListener("click", () => openDetail(c.dataset.id));
  });
}

/* ---------------- Detail ---------------- */
function row(label, valueHtml) {
  return `<div class="detail-row"><dt>${esc(label)}</dt><dd>${valueHtml}</dd></div>`;
}
function openDetail(id) {
  const f = DATA.formasi.find((x) => x.id === id);
  if (!f) return;
  const s = f.syarat || {};
  const usia = (s.usia_min === null && s.usia_max === null)
    ? valOrNull(null)
    : esc(`Paling rendah ${s.usia_min ?? "–"} tahun, paling tinggi ${s.usia_max ?? "–"} tahun`);
  const gaji = f.gaji_min === null ? valOrNull(null) : esc(`${fmtRp(f.gaji_min)} – ${fmtRp(f.gaji_max)} per bulan`);
  const src = f.sumber || {};
  els.modalContent.innerHTML = `
    <span class="card-instansi">${esc(f.instansi)} — ${esc(f.instansi_nama)}</span>
    <h3 id="modal-title">${esc(f.jabatan)}</h3>
    <p class="sub">Kuota total: <b>${fmtNum(f.kuota_total)}</b> · ${kuotaLine(f)}</p>
    <dl class="detail-grid">
      ${row("Jenjang pendidikan", esc((f.jenjang || []).join(", ") || "–"))}
      ${row("Kualifikasi pendidikan", valOrNull(f.kualifikasi_pendidikan))}
      ${row("Unit penempatan", valOrNull(f.penempatan))}
      ${row("Rentang gaji", gaji)}
      ${row("Jumlah pelamar (lolos verifikasi)", esc(PELAMAR_TEXT))}
      ${row("Rasio persaingan", esc(PELAMAR_TEXT))}
    </dl>
    <h4 class="detail-section">Syarat dari Pengumuman Instansi
      <button type="button" class="tip-btn" data-guide="syarat" aria-label="Penjelasan syarat">?</button></h4>
    <dl class="detail-grid">
      ${row("Usia", usia)}
      ${row("IPK minimum", valOrNull(s.ipk_min))}
      ${row("Nilai rapor minimum", valOrNull(s.rapor_min))}
      ${row("Bahasa Inggris (TOEFL/IELTS)", valOrNull(s.toefl))}
      ${row("Tinggi badan minimum", valOrNull(s.tinggi_min))}
      ${row("Tato / tindik", valOrNull(s.tato_tindik))}
      ${row("Buta warna", valOrNull(s.buta_warna))}
      ${row("Akreditasi", valOrNull(s.akreditasi))}
      ${row("Pengalaman / sertifikat khusus", valOrNull(s.pengalaman_sertifikat))}
      ${row("Ikatan wajib kerja", valOrNull(s.ikatan_kerja))}
      ${row("Jadwal pendaftaran", valOrNull(s.jadwal_pendaftaran))}
      ${row("Tahapan seleksi", valOrNull(s.tahapan_seleksi))}
      ${row("SKB Tambahan", valOrNull(s.skb_tambahan))}
      ${row("Syarat formasi disabilitas", valOrNull(s.syarat_disabilitas))}
    </dl>
    ${f.catatan ? `<div class="catatan-box"><strong>Catatan:</strong> ${esc(f.catatan)}</div>` : ""}
    <div class="sumber-box">
      <p><strong>Sumber dokumen:</strong> ${esc(src.file_pdf || "–")}</p>
      <p>Nomor pengumuman: ${esc(src.nomor_pengumuman || "–")} · Tanggal: ${esc(src.tanggal || "–")}</p>
      <p>Jenis sumber: ${esc(src.label || "–")}</p>
    </div>`;
  els.modalBackdrop.hidden = false;
  els.modalClose.focus();
  bindTipButtons(els.modalContent);
}
function closeDetail() { els.modalBackdrop.hidden = true; }
els.modalClose.addEventListener("click", closeDetail);
els.modalBackdrop.addEventListener("click", (e) => { if (e.target === els.modalBackdrop) closeDetail(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeDetail(); hideGuide(); } });

/* ---------------- Pemandu (opsional, statis) ---------------- */
const GUIDE_TEXTS = {
  beranda: "Selamat datang di Ruang Formasi CPNS. Di sini kamu bisa menelusuri jabatan CPNS 2026 dari pengumuman resmi tiap instansi: kuota, kualifikasi, gaji, dan syarat lengkapnya. Ketuk kartu formasi untuk melihat detail.",
  filter: "Gunakan filter untuk mempersempit peta formasi: cari nama jabatan, pilih instansi dan jenjang, ketik jurusanmu (mis. Teknik Informatika), atau saring berdasarkan gaji dan SKB Tambahan. Jumlah hasil tampil di bawah filter.",
  kartu: "Setiap kartu adalah satu jabatan. Angka kuota dipecah menurut jenis kebutuhan: Umum, Disabilitas, Cum Laude, dan Putra/Putri Papua. Ketuk kartu untuk syarat lengkap dari pengumuman instansi.",
  syarat: "Syarat di bagian ini diambil persis dari pengumuman instansi pemilik formasi — bukan syarat umum nasional. Bila tertulis \"Tidak tercantum di pengumuman instansi\", artinya pengumuman itu memang tidak menyebutkannya.",
  pelamar: "Jumlah pelamar dan rasio persaingan belum bisa ditampilkan karena laman publik SSCASN Daftar Formasi belum menyediakan kolom jumlah pelamar/lulus verifikasi. Begitu kolom itu tersedia, data akan diperbarui.",
  gaji: "Rentang gaji hanya ditampilkan bila tercantum dalam pengumuman instansi. Beberapa instansi tidak mencantumkannya, sehingga tertulis \"Tidak tercantum di pengumuman instansi\".",
  update: "Data diperbarui berkala dari dokumen resmi instansi. Tanggal pada kartu ini menunjukkan pembaruan terakhir dataset portal.",
};
const guide = {
  root: $("guide"), bubble: $("guide-bubble"), text: $("guide-text"),
  img: $("guide-img"), fallback: $("guide-fallback"),
  btn: $("guide-btn"), close: $("guide-close"), off: $("guide-off"),
  toggle: $("btn-guide-toggle"), on: $("btn-guide-on"),
};
let guideEnabled = localStorage.getItem("rfc-guide") !== "off";

function guideImageFor(context) {
  // Slot gambar per konteks; bila berkas belum ada, onerror beralih ke guide.png lalu ke fallback SVG.
  guide.img.hidden = false;
  guide.fallback.hidden = true;
  guide.img.onerror = () => {
    if (!guide.img.src.endsWith("assets/guide.png")) {
      guide.img.src = "assets/guide.png";
    } else {
      guide.img.hidden = true;
      guide.fallback.hidden = false;
    }
  };
  guide.img.src = context ? `assets/guide-${context}.png` : "assets/guide.png";
}
function showGuide(context) {
  if (!guideEnabled) return;
  guide.text.textContent = GUIDE_TEXTS[context] || GUIDE_TEXTS.beranda;
  guideImageFor(context);
  guide.bubble.hidden = false;
  guide.btn.setAttribute("aria-expanded", "true");
}
function hideGuide() {
  guide.bubble.hidden = true;
  guide.btn.setAttribute("aria-expanded", "false");
}
function setGuideEnabled(on) {
  guideEnabled = on;
  localStorage.setItem("rfc-guide", on ? "on" : "off");
  guide.root.hidden = !on;
  guide.toggle.textContent = on ? "Pemandu: Aktif" : "Pemandu: Nonaktif";
  guide.toggle.setAttribute("aria-pressed", String(on));
  guide.on.hidden = on;
  if (!on) hideGuide();
}
guide.btn.addEventListener("click", () => {
  if (guide.bubble.hidden) showGuide("beranda"); else hideGuide();
});
guide.close.addEventListener("click", hideGuide);
guide.off.addEventListener("click", () => setGuideEnabled(false));
guide.toggle.addEventListener("click", () => setGuideEnabled(!guideEnabled));
guide.on.addEventListener("click", () => setGuideEnabled(true));

function bindTipButtons(scope) {
  (scope || document).querySelectorAll("[data-guide]").forEach((b) => {
    b.addEventListener("click", (e) => { e.stopPropagation(); showGuide(b.dataset.guide); });
  });
}

/* ---------------- Init ---------------- */
for (const el of [els.fSearch, els.fInstansi, els.fJenjang, els.fJurusan, els.fKebutuhan, els.fSkb, els.fGaji, els.fSort]) {
  el.addEventListener("input", render);
  el.addEventListener("change", render);
}
els.btnReset.addEventListener("click", () => {
  els.fSearch.value = ""; els.fInstansi.value = ""; els.fJenjang.value = "";
  els.fJurusan.value = ""; els.fKebutuhan.value = ""; els.fSkb.value = "";
  els.fGaji.value = ""; els.fSort.value = "kuota";
  render();
});

setGuideEnabled(guideEnabled);
bindTipButtons(document);

fetch("data/index.json")
  .then((r) => { if (!r.ok) throw new Error("Gagal memuat data"); return r.json(); })
  .then((idx) => Promise.all(idx.files.map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error("Gagal memuat data"); return r.json(); })))
    .then((parts) => ({ meta: idx.meta, formasi: parts.flatMap((p) => p.formasi) })))
  .then((json) => {
    DATA = json;
    renderStats();
    fillInstansi();
    render();
  })
  .catch(() => {
    els.resultCount.textContent = "Data formasi gagal dimuat. Periksa koneksi lalu muat ulang halaman.";
  });
