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
  fPelamar: $("f-pelamar"),
  fGaji: $("f-gaji"), fSort: $("f-sort"), btnReset: $("btn-reset"),
  resultCount: $("result-count"), grid: $("grid"), empty: $("empty"),
  perPage: $("f-perpage"), pageInfo: $("page-info"), pagination: $("pagination"),
  modalBackdrop: $("modal-backdrop"), modalContent: $("modal-content"), modalClose: $("modal-close"),
};

let DATA = { meta: {}, formasi: [] };
let PAGE = 1;
let PER_PAGE = 12;
const DETAIL_CACHE = new Map();
const CHUNK_CACHE = new Map();
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  if (f.skb_tambahan_flag) return f.skb_tambahan_flag === "ada";
  const s = f.syarat && f.syarat.skb_tambahan;
  if (!s) return null;
  return s.toLowerCase().startsWith("ada");
}
function rasioOf(f) {
  if (f.rasio !== null && f.rasio !== undefined) return Number(f.rasio);
  if (f.pelamar_ms !== null && f.pelamar_ms !== undefined && f.kuota_total) return Number(f.pelamar_ms) / Number(f.kuota_total);
  return null;
}
function pelamarKategori(f) {
  const r = rasioOf(f);
  if (r === null) return "belum";
  if (r < 10) return "sedikit";
  if (r >= 20) return "banyak";
  return "sedang";
}
function pelamarText(f) {
  if (f.pelamar_ms === null || f.pelamar_ms === undefined) return PELAMAR_TEXT;
  const r = rasioOf(f);
  return `${fmtNum(f.pelamar_ms)} orang${r !== null ? ` · rasio ${r.toLocaleString("id-ID", { maximumFractionDigits: 1 })} per kursi` : ""}`;
}
function countUp(el, target) {
  if (target === null || target === undefined) { el.textContent = "–"; return; }
  if (reduceMotion) { el.textContent = fmtNum(target); return; }
  const t0 = performance.now(), dur = 700;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    el.textContent = fmtNum(Math.round(target * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderStats() {
  const m = DATA.meta || {};
  if (els.statInstansi) countUp(els.statInstansi, m.total_instansi);
  if (els.statFormasi) countUp(els.statFormasi, m.total_formasi);
  if (els.statKuota) countUp(els.statKuota, m.total_kuota);
  if (els.statUpdated) els.statUpdated.textContent = fmtDate(m.updated_at);
  if (els.sscasnNote) els.sscasnNote.textContent = m.catatan_sscasn || "";
  const k = m.konteks_nasional || {};
  if (els.konteksJudul) els.konteksJudul.textContent = k.judul || "Konteks Nasional";
  if (els.konteksIsi) els.konteksIsi.textContent = k.isi || "";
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
  const pel = els.fPelamar ? els.fPelamar.value : "";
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
    if (pel && pelamarKategori(f) !== pel) return false;
    if (gajiMin !== null && !(f.gaji_max !== null && f.gaji_max >= gajiMin)) return false;
    return true;
  });

  const numOr = (v, fallback) => (v === null || v === undefined ? fallback : Number(v));
  out.sort((a, b) => {
    if (sort === "kuota") return (b.kuota_total || 0) - (a.kuota_total || 0);
    if (sort === "gaji") return (b.gaji_max || -1) - (a.gaji_max || -1);
    if (sort === "pelamar-sedikit") return numOr(a.pelamar_ms, Infinity) - numOr(b.pelamar_ms, Infinity);
    if (sort === "pelamar-banyak") return numOr(b.pelamar_ms, -1) - numOr(a.pelamar_ms, -1);
    if (sort === "rasio-rendah") return numOr(rasioOf(a), Infinity) - numOr(rasioOf(b), Infinity);
    if (sort === "rasio-tinggi") return numOr(rasioOf(b), -1) - numOr(rasioOf(a), -1);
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

function cardHtml(f, i) {
  const gaji = f.gaji_min === null
    ? `<span class="card-row"><span class="card-label">Gaji</span><span class="null-note">${NULL_TEXT}</span></span>`
    : `<span class="card-row"><span class="card-label">Gaji</span><b>${fmtRp(f.gaji_min)} – ${fmtRp(f.gaji_max)}</b></span>`;
  const jenjang = (f.jenjang || []).map((j) => `<span class="chip chip-strong">${esc(j)}</span>`).join("");
  const delay = reduceMotion ? 0 : Math.min(i * 45, 360);
  return `
  <button type="button" class="card" data-id="${esc(f.id)}" aria-haspopup="dialog" style="animation-delay:${delay}ms">
    <span class="card-head">
      <span class="card-instansi">${esc(f.instansi)}</span>
      <span class="chip chip-kuota">Kuota ${fmtNum(f.kuota_total)}</span>
    </span>
    <span class="card-instansi-nama">${esc(f.instansi_nama)}</span>
    <h3>${esc(f.jabatan)}</h3>
    <span class="card-meta">${jenjang}</span>
    <span class="card-rows">
      <span class="card-row"><span class="card-label">Kebutuhan</span><span>${kuotaLine(f)}</span></span>
      ${gaji}
      <span class="card-row"><span class="card-label">Pelamar</span><span class="${f.pelamar_ms == null ? "null-note" : ""}">${esc(pelamarText(f))}${f.pelamar_ms != null ? ` <span class="chip chip-pelamar chip-pelamar-${pelamarKategori(f)}">${{sedikit:"Sedikit pelamar",banyak:"Banyak pelamar",sedang:"Pelamar sedang",belum:""}[pelamarKategori(f)]}</span>` : ""}</span></span>
    </span>
    <span class="card-detail-link">Lihat syarat lengkap <span aria-hidden="true">→</span></span>
  </button>`;
}

function pageWindow(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  for (const n of nums) {
    if (out.length && n - out[out.length - 1] > 1) out.push("…");
    out.push(n);
  }
  return out;
}

function renderPagination(totalItems) {
  const totalPages = Math.max(1, Math.ceil(totalItems / PER_PAGE));
  if (PAGE > totalPages) PAGE = totalPages;
  const start = totalItems === 0 ? 0 : (PAGE - 1) * PER_PAGE + 1;
  const end = Math.min(totalItems, PAGE * PER_PAGE);
  els.pageInfo.textContent = `Menampilkan ${fmtNum(start)}–${fmtNum(end)} dari ${fmtNum(totalItems)} entri`;
  const btn = (label, page, opts = {}) =>
    `<button type="button" class="page-btn${opts.active ? " is-active" : ""}" data-page="${page}" ${opts.disabled ? "disabled" : ""} ${opts.active ? 'aria-current="page"' : ""}>${label}</button>`;
  let html = btn("‹ Prev", PAGE - 1, { disabled: PAGE <= 1 });
  for (const p of pageWindow(PAGE, totalPages)) {
    html += p === "…" ? `<span class="page-ellipsis">…</span>` : btn(String(p), p, { active: p === PAGE });
  }
  html += btn("Next ›", PAGE + 1, { disabled: PAGE >= totalPages });
  els.pagination.innerHTML = html;
  els.pagination.querySelectorAll("[data-page]").forEach((b) => {
    b.addEventListener("click", () => {
      PAGE = Number(b.dataset.page);
      render(false);
      document.getElementById("peta").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
  });
}

function render(resetPage = true) {
  if (resetPage) PAGE = 1;
  const list = applyFilters();
  const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  if (PAGE > totalPages) PAGE = totalPages;
  const slice = list.slice((PAGE - 1) * PER_PAGE, PAGE * PER_PAGE);
  els.grid.innerHTML = slice.map(cardHtml).join("");
  els.empty.hidden = list.length !== 0;
  els.resultCount.textContent = `${fmtNum(list.length)} jabatan/formasi cocok dengan filter (total data ${fmtNum(DATA.formasi.length)}).`;
  renderPagination(list.length);
  els.grid.querySelectorAll(".card").forEach((c) => {
    c.addEventListener("click", () => openDetail(c.dataset.id));
  });
}

/* ---------------- Detail ---------------- */
function row(label, valueHtml) {
  return `<div class="detail-row"><dt>${esc(label)}</dt><dd>${valueHtml}</dd></div>`;
}
async function loadDetail(id) {
  if (DETAIL_CACHE.has(id)) return DETAIL_CACHE.get(id);
  const ringkas = DATA.formasi.find((x) => x.id === id);
  if (!ringkas) return null;
  if (ringkas.syarat) { DETAIL_CACHE.set(id, ringkas); return ringkas; }
  const chunkPath = ringkas.chunk;
  if (!chunkPath) return ringkas;
  if (!CHUNK_CACHE.has(chunkPath)) {
    const r = await fetch(chunkPath);
    if (!r.ok) throw new Error("Gagal memuat detail");
    const json = await r.json();
    CHUNK_CACHE.set(chunkPath, json.formasi || []);
    for (const item of json.formasi || []) DETAIL_CACHE.set(item.id, item);
  }
  return DETAIL_CACHE.get(id) || ringkas;
}

async function openDetail(id) {
  els.modalContent.innerHTML = `<p class="modal-loading">Memuat syarat lengkap…</p><div class="skeleton skeleton-wide" aria-hidden="true"></div><div class="skeleton skeleton-wide" aria-hidden="true"></div>`;
  els.modalBackdrop.hidden = false;
  els.modalClose.focus();
  let f;
  try { f = await loadDetail(id); } catch { f = null; }
  if (!f) {
    els.modalContent.innerHTML = `<p class="modal-loading">Detail gagal dimuat. Periksa koneksi lalu coba lagi.</p>`;
    return;
  }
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
      ${row("Jumlah pelamar (lolos verifikasi)", f.pelamar_ms == null ? esc(PELAMAR_TEXT) : esc(fmtNum(f.pelamar_ms) + " orang"))}
      ${row("Rasio persaingan", rasioOf(f) === null ? esc(PELAMAR_TEXT) : esc(rasioOf(f).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " per kursi (" + ({sedikit:"sedikit pelamar",banyak:"banyak pelamar",sedang:"pelamar sedang",belum:""})[pelamarKategori(f)] + ")"))}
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
function closeDetail() { if (els.modalBackdrop) els.modalBackdrop.hidden = true; }
if (els.modalClose) els.modalClose.addEventListener("click", closeDetail);
if (els.modalBackdrop) els.modalBackdrop.addEventListener("click", (e) => { if (e.target === els.modalBackdrop) closeDetail(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeDetail(); hideGuide(); } });

/* ---------------- Pemandu (opsional, statis) ---------------- */
const GUIDE_TEXTS = {
  beranda: "Selamat datang di Ruang Formasi CPNS. Di sini kamu bisa menelusuri jabatan CPNS 2026 dari pengumuman resmi tiap instansi: kuota, kualifikasi, gaji, dan syarat lengkapnya. Ketuk kartu formasi untuk melihat detail.",
  filter: "Gunakan filter untuk mempersempit peta formasi: cari nama jabatan, pilih instansi dan jenjang, ketik jurusanmu (mis. Teknik Informatika), atau saring berdasarkan gaji dan SKB Tambahan. Jumlah hasil tampil di bawah filter.",
  kartu: "Setiap kartu adalah satu jabatan. Angka kuota dipecah menurut jenis kebutuhan: Umum, Disabilitas, Cum Laude, dan Putra/Putri Papua. Ketuk kartu untuk syarat lengkap dari pengumuman instansi.",
  syarat: "Syarat di bagian ini diambil persis dari pengumuman instansi pemilik formasi — bukan syarat umum nasional. Bila tertulis \"Tidak tercantum di pengumuman instansi\", artinya pengumuman itu memang tidak menyebutkannya.",
  pelamar: "Filter Sedikit Pelamar memakai rasio di bawah 10 per kursi, Banyak Pelamar rasio 20 ke atas. Saat ini laman publik SSCASN Daftar Formasi belum menyediakan kolom jumlah pelamar/lulus verifikasi, jadi semua formasi masih berstatus Belum ada data pelamar. Begitu kolom itu tersedia, filter dan urutan pelamar langsung aktif.",
  gaji: "Rentang gaji hanya ditampilkan bila tercantum dalam pengumuman instansi. Beberapa instansi tidak mencantumkannya, sehingga tertulis \"Tidak tercantum di pengumuman instansi\".",
  update: "Data diperbarui berkala dari dokumen resmi instansi. Tanggal pada kartu ini menunjukkan pembaruan terakhir dataset portal.",
};
const guide = {
  root: $("guide"), bubble: $("guide-bubble"), text: $("guide-text"),
  img: $("guide-img"),
  btn: $("guide-btn"), close: $("guide-close"), off: $("guide-off"),
  toggle: $("btn-guide-toggle"), on: $("btn-guide-on"),
};
let guideEnabled = localStorage.getItem("rfc-guide") !== "off";
const PAGE_NAME = document.body.dataset.page || "home";
const PAGE_GUIDE = { home: "beranda", formasi: "filter", fitur: "filter", konteks: "update" };

function showGuide(context) {
  if (!guideEnabled || !guide.bubble) return;
  guide.text.textContent = GUIDE_TEXTS[context] || GUIDE_TEXTS[PAGE_GUIDE[PAGE_NAME]] || GUIDE_TEXTS.beranda;
  if (guide.img) {
    const src = document.body.dataset.guideImg;
    if (src && !guide.img.src.endsWith(src)) guide.img.src = src;
    guide.img.onerror = () => { guide.img.hidden = true; };
  }
  guide.bubble.hidden = false;
  guide.btn.setAttribute("aria-expanded", "true");
}
function hideGuide() {
  if (!guide.bubble) return;
  guide.bubble.hidden = true;
  guide.btn.setAttribute("aria-expanded", "false");
}
function setGuideEnabled(on) {
  guideEnabled = on;
  localStorage.setItem("rfc-guide", on ? "on" : "off");
  if (guide.root) guide.root.hidden = !on;
  if (guide.toggle) {
    guide.toggle.textContent = on ? "Pemandu: Aktif" : "Pemandu: Nonaktif";
    guide.toggle.setAttribute("aria-pressed", String(on));
  }
  if (guide.on) guide.on.hidden = on;
  if (!on) hideGuide();
}
if (guide.btn) guide.btn.addEventListener("click", () => {
  if (guide.bubble.hidden) showGuide(PAGE_GUIDE[PAGE_NAME]); else hideGuide();
});
if (guide.close) guide.close.addEventListener("click", hideGuide);
if (guide.off) guide.off.addEventListener("click", () => setGuideEnabled(false));
if (guide.toggle) guide.toggle.addEventListener("click", () => setGuideEnabled(!guideEnabled));
if (guide.on) guide.on.addEventListener("click", () => setGuideEnabled(true));

function bindTipButtons(scope) {
  (scope || document).querySelectorAll("[data-guide]").forEach((b) => {
    b.addEventListener("click", (e) => { e.stopPropagation(); showGuide(b.dataset.guide); });
  });
}

/* ---------------- Init ---------------- */
let debounce = null;
const renderDebounced = () => { clearTimeout(debounce); debounce = setTimeout(() => render(true), 150); };
for (const el of [els.fSearch, els.fInstansi, els.fJenjang, els.fJurusan, els.fKebutuhan, els.fSkb, els.fPelamar, els.fGaji, els.fSort]) {
  if (!el) continue;
  el.addEventListener("input", renderDebounced);
  el.addEventListener("change", () => render(true));
}
if (els.perPage) {
  els.perPage.addEventListener("change", () => {
    PER_PAGE = Number(els.perPage.value) || 12;
    render(true);
  });
}
if (els.btnReset) els.btnReset.addEventListener("click", () => {
  els.fSearch.value = ""; els.fInstansi.value = ""; els.fJenjang.value = "";
  els.fJurusan.value = ""; els.fKebutuhan.value = ""; els.fSkb.value = "";
  if (els.fPelamar) els.fPelamar.value = "";
  els.fGaji.value = ""; els.fSort.value = "kuota";
  render(true);
});
function applyUrlParams() {
  const p = new URLSearchParams(location.search);
  if (p.get("jurusan") && els.fJurusan) els.fJurusan.value = p.get("jurusan");
  if (p.get("jenjang") && els.fJenjang) els.fJenjang.value = p.get("jenjang");
  if (p.get("pelamar") && els.fPelamar) els.fPelamar.value = p.get("pelamar");
  if (p.get("sort") && els.fSort) els.fSort.value = p.get("sort");
  if (p.get("q") && els.fSearch) els.fSearch.value = p.get("q");
}

/* Animasi masuk ringan untuk section */
if (!reduceMotion && "IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }, { threshold: 0.08 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
} else {
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-in"));
}
/* Nav aktif mengikuti halaman */
document.querySelectorAll(".topnav-link").forEach((a) => {
  a.classList.toggle("is-active", a.dataset.nav === PAGE_NAME);
});

setGuideEnabled(guideEnabled);
bindTipButtons(document);

/* Data per halaman:
   - formasi: indeks ringkas (lazy), detail per chunk saat kartu dibuka
   - home/konteks: hanya meta dari index.json (ringan)
   - fitur: statis, tanpa fetch data */
if (PAGE_NAME === "formasi") {
  fetch("data/ringkas.json")
    .then((r) => { if (!r.ok) throw new Error("ringkas"); return r.json(); })
    .catch(() =>
      fetch("data/index.json")
        .then((r) => { if (!r.ok) throw new Error("Gagal memuat data"); return r.json(); })
        .then((idx) => Promise.all(idx.files.map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error("Gagal memuat data"); return r.json(); })))
          .then((parts) => ({ meta: idx.meta, formasi: parts.flatMap((p) => p.formasi) })))
    )
    .then((json) => {
      DATA = json;
      renderStats();
      fillInstansi();
      applyUrlParams();
      render(true);
    })
    .catch(() => {
      if (els.grid) els.grid.innerHTML = "";
      if (els.resultCount) els.resultCount.textContent = "Data formasi gagal dimuat. Periksa koneksi lalu muat ulang halaman.";
    });
} else if (PAGE_NAME === "home" || PAGE_NAME === "konteks") {
  fetch("data/index.json")
    .then((r) => { if (!r.ok) throw new Error("meta"); return r.json(); })
    .then((idx) => { DATA = { meta: idx.meta, formasi: [] }; renderStats(); })
    .catch(() => {});
}
