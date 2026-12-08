"use strict";
/* Ruang Formasi CPNS — logika portal (vanilla JS; ekspor PDF memakai
   jsPDF + AutoTable dari assets/, dimuat hanya saat tombol ekspor diklik).
   Data: data/formasi.json (syarat dari pengumuman resmi masing-masing instansi).
   Pemandu bersifat opsional dan tidak memengaruhi fungsi utama. */

const NULL_TEXT = "Tidak tercantum di pengumuman instansi";
const PELAMAR_TEXT = "Belum tersedia di SSCASN";

const $ = (id) => document.getElementById(id);
/* Komponen modal dipakai ulang di semua halaman — dibuat sekali oleh JS bila belum ada,
   jadi markup-nya tidak perlu disalin ke tiap file HTML (satu sumber, dipakai berulang). */
function ensureModal() {
  if (document.getElementById("modal-backdrop")) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="modal-backdrop" id="modal-backdrop" hidden>
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <button type="button" class="modal-close" id="modal-close" aria-label="Tutup detail">×</button>
    <div id="modal-content"></div>
  </div>
</div>`;
  document.body.appendChild(wrap.firstElementChild);
}
ensureModal();
/* Kerangka (container) dipakai ulang di semua halaman — header + footer + pemandu
   dibuat sekali oleh JS, jadi tiap file HTML hanya berisi ISINYA (main) + config di <body>
   (data-page, data-guide-img/thumb, data-footer). Tidak ada lagi header/footer yang disalin
   berulang ke tiap halaman. */
const FOOTER_TEXT = {
  standard: `Data bersumber dari pengumuman resmi masing-masing instansi. Selalu periksa dokumen resmi instansi dan laman SSCASN sebelum mendaftar.`,
  long: `Data bersumber dari pengumuman resmi masing-masing instansi; field yang tidak tercantum dalam pengumuman ditampilkan sebagai "Tidak tercantum di pengumuman instansi". Selalu periksa dokumen resmi instansi dan laman SSCASN sebelum mendaftar.`,
  short: `Selalu periksa dokumen resmi instansi dan laman SSCASN sebelum mendaftar.`,
};
function ensureShell() {
  const main = document.querySelector("main.wrap");
  const guideImg = document.body.dataset.guideImg || "assets/guide.webp";
  const guideThumb = document.body.dataset.guideThumb || "assets/guide-160.webp";
  if (!document.querySelector("header.topbar")) {
    const h = document.createElement("header");
    h.className = "topbar wall";
    h.innerHTML = `<div class="wall-battlements" aria-hidden="true"></div>
  <span class="torch torch-left" aria-hidden="true"></span><span class="torch torch-right" aria-hidden="true"></span>
  <div class="wrap topbar-inner">
    <a class="brand brand-link" href="index.html">
      <svg class="emblem" viewBox="0 0 64 64" role="img" aria-label="Emblem Ruang Formasi CPNS"><path d="M32 4 L56 12 V32 C56 46 46 55 32 60 C18 55 8 46 8 32 V12 Z" fill="none" stroke="currentColor" stroke-width="3"/><path class="emblem-wings" d="M32 14 C27 19 21 21 15 21 C20 24 24 28 27 33 L32 40 L37 33 C40 28 44 24 49 21 C43 21 37 19 32 14 Z" fill="currentColor"/><path d="M32 44 L32 50" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>
      <span><span class="brand-title">Ruang Formasi CPNS</span><span class="tagline">Peta Formasi CPNS 2026 — data dari pengumuman resmi instansi</span></span>
    </a>
    <nav class="topnav" aria-label="Navigasi utama">
      <a href="index.html" class="topnav-link" data-nav="home">Home</a>
      <a href="formasi.html" class="topnav-link" data-nav="formasi">Peta Formasi</a>
      <a href="kelayakan.html" class="topnav-link" data-nav="kelayakan">Kelayakan</a>
      <a href="banding.html" class="topnav-link" data-nav="banding">Banding</a>
      <a href="statistik.html" class="topnav-link" data-nav="statistik">Statistik</a>
      <a href="instansi.html" class="topnav-link" data-nav="instansi">Instansi</a>
      <a href="jadwal.html" class="topnav-link" data-nav="jadwal">Jadwal</a>
      <a href="konteks.html" class="topnav-link" data-nav="konteks">Konteks</a>
      <a href="chat.html" class="topnav-link" data-nav="chat">Chat Mikasa</a>
    </nav>
    <div class="topbar-actions"><button type="button" class="btn-ghost" id="btn-guide-toggle" aria-pressed="true">Pemandu: Aktif</button></div>
  </div>`;
    document.body.insertBefore(h, main || document.body.firstChild);
  }
  if (main && !main.querySelector("footer.footer")) {
    const variant = document.body.dataset.footer || "standard";
    const f = document.createElement("footer");
    f.className = "footer";
    f.innerHTML = `<p><strong>Ruang Formasi CPNS by Ulax</strong> — portal analisa mandiri. ${FOOTER_TEXT[variant] || FOOTER_TEXT.standard}</p>
    <p class="footer-guide"><button type="button" class="btn-ghost" id="btn-guide-on" hidden>Nyalakan Pemandu</button></p>`;
    main.appendChild(f);
  }
  if (!document.getElementById("guide")) {
    const g = document.createElement("div");
    g.className = "guide";
    g.id = "guide";
    g.innerHTML = `<div class="guide-bubble" id="guide-bubble" hidden>
    <button type="button" class="guide-close" id="guide-close" aria-label="Tutup pemandu">×</button>
    <div class="guide-body">
      <img class="guide-img" id="guide-img" src="${guideImg}" alt="" width="72" height="72" loading="lazy" decoding="async">
      <p class="guide-text" id="guide-text"></p>
    </div>
    <button type="button" class="guide-off" id="guide-off">Matikan pemandu</button>
  </div>
  <button type="button" class="guide-btn" id="guide-btn" aria-label="Buka pemandu" aria-expanded="false"><img src="${guideThumb}" alt="" width="48" height="48" loading="lazy" decoding="async" onerror="this.remove()"><span aria-hidden="true">?</span></button>`;
    document.body.appendChild(g);
  }
}
ensureShell();
const els = {
  statInstansi: $("stat-instansi"), statFormasi: $("stat-formasi"),
  statKuota: $("stat-kuota"), statUpdated: $("stat-updated"),
  statPelamar: $("stat-pelamar"), statSubmit: $("stat-submit"),
  statRasio: $("stat-rasio"), statSubmitRate: $("stat-submitrate"),
  sscasnNote: $("sscasn-note"), konteksJudul: $("konteks-judul"), konteksIsi: $("konteks-isi"),
  fSearch: $("f-search"), fInstansi: $("f-instansi"), fJenjang: $("f-jenjang"),
  fJurusan: $("f-jurusan"), fKebutuhan: $("f-kebutuhan"), fSkb: $("f-skb"),
  fPelamar: $("f-pelamar"),
  fToefl: $("f-toefl"), fIpk: $("f-ipk"), fTinggi: $("f-tinggi"),
  fPenempatan: $("f-penempatan"), fFavorit: $("f-favorit"),
  btnEkspor: $("btn-ekspor"), pelamarStatus: $("pelamar-status"),
  fGaji: $("f-gaji"), fSort: $("f-sort"), btnReset: $("btn-reset"),
  resultCount: $("result-count"), grid: $("grid"), empty: $("empty"),
  perPage: $("f-perpage"), pageInfo: $("page-info"), pagination: $("pagination"),
  modalBackdrop: $("modal-backdrop"), modalContent: $("modal-content"), modalClose: $("modal-close"),
};

let DATA = { meta: {}, formasi: [] };
let LAST_FILTERED = [];
const FAVS = new Set(JSON.parse(localStorage.getItem("rfc-fav") || "[]"));
function toggleFav(id) { FAVS.has(id) ? FAVS.delete(id) : FAVS.add(id); localStorage.setItem("rfc-fav", JSON.stringify([...FAVS])); }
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
function fmtDateWIB(iso) {
  if (!iso) return "–";
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) +
    ", " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).replace(":", ".") + " WIB";
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function valOrNull(v) {
  return v === null || v === undefined || v === "" ? `<span class="null-note">${NULL_TEXT}</span>` : esc(v);
}
function parseNum(v) { if (v === null || v === undefined || v === "") return null; const m = String(v).replace(",", ".").match(/\d+(?:\.\d+)?/); return m ? Number(m[0]) : null; }
function toeflMin(f) { if (!f.toefl) return null; const m = String(f.toefl).match(/(?:ITP|PBT)[^0-9]*(\d{3})/i); return m ? Number(m[1]) : -1; }
function tinggiMin(f, gender) { if (!f.tinggi_min) return null; const t = String(f.tinggi_min); const re = gender === "wanita" ? /(?:wanita|putri)[^0-9]*(\d{3})/i : /(?:pria|putra)[^0-9]*(\d{3})/i; const m = t.match(re) || t.match(/(\d{3})\s*cm/i); return m ? Number(m[1]) : -1; }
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
  /* Kartu pendaftar (hanya ada di halaman Statistik; DATA.pelamar dimuat dari data/pelamar.json). */
  const pel = DATA.pelamar;
  if (pel && pel.meta) {
    if (els.statPelamar) countUp(els.statPelamar, pel.meta.total_pelamar);
    if (els.statSubmit) countUp(els.statSubmit, pel.meta.total_submit);
    if (els.statRasio && m.total_kuota) els.statRasio.textContent = (pel.meta.total_pelamar / m.total_kuota).toLocaleString("id-ID", { maximumFractionDigits: 1 });
    if (els.statSubmitRate && pel.meta.total_pelamar) els.statSubmitRate.textContent = (pel.meta.total_submit / pel.meta.total_pelamar * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%";
  }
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
    if (els.fToefl && els.fToefl.value === "tanpa" && f.toefl) return false;
    if (els.fToefl && els.fToefl.value === "wajib" && !f.toefl) return false;
    if (els.fIpk && els.fIpk.value !== "") { const im = parseNum(f.ipk_min); if (im !== null && im > Number(els.fIpk.value)) return false; }
    if (els.fTinggi && els.fTinggi.value === "tanpa" && f.tinggi_min) return false;
    if (els.fTinggi && els.fTinggi.value === "ada" && !f.tinggi_min) return false;
    if (els.fPenempatan && els.fPenempatan.value.trim() && !(f.penempatan || "").toLowerCase().includes(els.fPenempatan.value.trim().toLowerCase())) return false;
    if (els.fFavorit && els.fFavorit.value === "fav" && !FAVS.has(f.id)) return false;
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

function tesLine(f) {
  const tes = f.tes || [];
  return tes.length ? tes.map((t) => `<span class="chip chip-tes">${esc(t)}</span>`).join(" ") : `<span class="null-note">${NULL_TEXT}</span>`;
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
      <span class="chip chip-kuota">Kuota ${fmtNum(f.kuota_total)}</span><span class="fav-star${FAVS.has(f.id) ? " is-fav" : ""}" data-fav="${esc(f.id)}" role="button" aria-label="Tandai favorit" title="Favorit">${FAVS.has(f.id) ? "★" : "☆"}</span>
    </span>
    <span class="card-instansi-nama">${esc(f.instansi_nama)}</span>
    <h3>${esc(f.jabatan)}</h3>
    <span class="card-meta">${jenjang}</span>
    <span class="card-rows">
      <span class="card-row"><span class="card-label">Kebutuhan</span><span>${kuotaLine(f)}</span></span>
      ${gaji}
      <span class="card-row"><span class="card-label">Tes</span><span>${tesLine(f)}</span></span>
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
  LAST_FILTERED = list;
  const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  if (PAGE > totalPages) PAGE = totalPages;
  const slice = list.slice((PAGE - 1) * PER_PAGE, PAGE * PER_PAGE);
  els.grid.innerHTML = slice.map(cardHtml).join("");
  els.empty.hidden = list.length !== 0;
  els.resultCount.textContent = `${fmtNum(list.length)} jabatan/formasi cocok dengan filter (total data ${fmtNum(DATA.formasi.length)}).`;
  renderPagination(list.length);
  els.grid.querySelectorAll(".card").forEach((c) => {
    c.addEventListener("click", (e) => {
      const star = e.target.closest("[data-fav]");
      if (star) { toggleFav(star.dataset.fav); render(false); return; }
      openDetail(c.dataset.id);
    });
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
  const detail = DETAIL_CACHE.get(id) || ringkas;
  if (!detail.tes && ringkas.tes) detail.tes = ringkas.tes;
  return detail;
}

/* ---------- Daftar rapi + cari di modal detail ---------- */
const DETAIL_LIST_LIMIT = 10;
const detailState = { kual: [], unit: [] };

// Pecah string kualifikasi ("A/ B/ C", "A | B | C", atau "A; B; C") jadi daftar program.
// Pemisah hanya dihitung di luar kurung — ada jurusan yang memakai pemisah di dalam
// kurungnya sendiri, mis. "MA IPA (non-Kurikulum Merdeka; semua jurusan bila Kurikulum
// Merdeka)", "S-1 HUKUM PIDANA ISLAM (JINAYAH; SIYASAH SYAR'IYAH; MUAMALAH)", dan
// "D-IV (antara lain: Sistem Informasi, Teknologi Informasi/Teknik Informatika, ...)".
// Tanpa aturan ini, 111 entri BPKP (pemisah ";") tampil sebagai satu blok teks padat,
// dan 6 entri Kemenkeu pecah di tengah kurung.
function parseKualifikasi(str) {
  if (!str) return [];
  const out = [];
  let cur = "", depth = 0;
  for (const ch of String(str)) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    const isSep = depth === 0 && (ch === "/" || ch === "|" || ch === ";");
    if (isSep) { if (cur.trim()) out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
// Kelompokkan program per jenjang dari awalan ("D-IV", "S-1", ...).
function groupKualifikasi(programs) {
  const groups = [], byKey = {};
  programs.forEach((p) => {
    const m = p.match(/^(D-IV|D-III|D-II|D-I|S-3|S-2|S-1|SLTA|SMA|SMK|MA|Profesi)\b/i);
    const key = m ? m[1].toUpperCase() : "Lainnya";
    if (!byKey[key]) { byKey[key] = { label: key, items: [] }; groups.push(byKey[key]); }
    byKey[key].items.push(p);
  });
  return groups;
}
// Pecah string penempatan jadi {units:[{nama, kuota}], total, summary}.
// Dipisah oleh pola "Nama (kuota)" (bukan oleh koma) karena nama unit bisa
// mengandung koma, mis. BPK "Regional Sulawesi, Maluku, Papua, Bali, dan Nusa Tenggara (129)".
// Format yang ditangani (SATU komponen untuk semua entri):
//  1) "N unit kerja penempatan: Unit (k), ..." (+ awalan "Provinsi X — " bila ada)
//  2) ringkasan "N unit kerja (...); terbesar: Unit (k), ... . Rincian lengkap ..."
//     (hanya unit terbesar yang dicantumkan; summary=true agar UI menuliskannya jujur)
//  3) satu lokasi tanpa kuota per unit (Kejaksaan/Mahkamah Agung) — satu baris tanpa badge kuota.
// Mengembalikan null hanya bila string kosong.
function parsePenempatan(str) {
  if (!str) return null;
  const s = String(str);
  let m = s.match(/^(?:Provinsi [^—]+— )?(\d+) unit kerja penempatan: (.*)$/);
  if (m) {
    const units = parseUnitList(m[2]);
    if (units.length) return { units, total: Number(m[1]), summary: false };
  }
  m = s.match(/^(\d+) unit kerja \([^)]*\); terbesar: (.*)$/);
  if (m) {
    const rest = m[2].replace(/\.\s*Rincian lengkap.*$/, "");
    const units = parseUnitList(rest);
    if (units.length) return { units, total: Number(m[1]), summary: true };
  }
  return { units: [{ nama: s.trim(), kuota: undefined }], total: null, summary: false };
}
// Pecah "Unit (k), Unit (k)" jadi [{nama, kuota}].
function parseUnitList(rest) {
  const out = [], re = /(.+?)\s*\((\d+)\)(?:[,\.]\s*|$)/g;
  let hit;
  while ((hit = re.exec(rest))) out.push({ nama: hit[1].trim(), kuota: Number(hit[2]) });
  return out;
}
// Buang awalan hierarki yang sama di semua unit ("Kementerian X | Direktorat Y")
// supaya tiap baris hanya menampilkan bagian yang membedakan.
function shortUnitNames(units) {
  const segs = units.map((u) => u.nama.split(/\s*\|\s*/));
  let common = 0;
  for (;;) {
    const s = segs[0][common];
    if (s === undefined) break;
    if (!segs.every((g) => g[common] === s)) break;
    if (segs.some((g) => g.length - common <= 1)) break; // sisakan minimal 1 segmen
    common++;
  }
  return units.map((u, i) => ({ nama: segs[i].slice(common).join(" | "), kuota: u.kuota }));
}

function kualifikasiSectionHtml(f) {
  const programs = parseKualifikasi(f.kualifikasi_pendidikan);
  if (!programs.length) return valOrNull(null);
  const items = [];
  groupKualifikasi(programs).forEach((g) => g.items.forEach((p) => items.push({ group: g.label, label: p })));
  detailState.kual = items;
  return `<div class="detail-list" data-list="kual">
    <input type="search" class="detail-search" placeholder="Cari jurusan…" aria-label="Cari jurusan">
    <div class="detail-list-body"></div>
    <p class="detail-empty" hidden>Tidak ada jurusan yang cocok.</p>
    <button type="button" class="detail-more">Lihat semua</button>
  </div>`;
}
function penempatanSectionHtml(f) {
  const parsed = parsePenempatan(f.penempatan);
  if (!parsed || !parsed.units.length) return valOrNull(f.penempatan);
  detailState.unit = shortUnitNames(parsed.units).map((u) => ({ group: null, label: u.nama, kuota: u.kuota }));
  // Format ringkasan hanya mencantumkan unit terbesar — tulis jujur agar
  // "Lihat semua N unit" tidak dibaca sebagai seluruh unit kerja.
  const note = parsed.summary && parsed.total
    ? `<p class="detail-note">Unit dengan kuota terbesar (dari ${fmtNum(parsed.total)} unit kerja).</p>` : "";
  return `<div class="detail-list" data-list="unit">
    ${note}
    <input type="search" class="detail-search" placeholder="Cari tempat / unit…" aria-label="Cari tempat penempatan">
    <div class="detail-list-body"></div>
    <p class="detail-empty" hidden>Tidak ada unit yang cocok.</p>
    <button type="button" class="detail-more">Lihat semua</button>
  </div>`;
}
// Render isi satu daftar (dipanggil ulang tiap kali cari / lihat-semua ditekan).
function detailListHtml(items, query, expanded) {
  const q = (query || "").trim().toLowerCase();
  const shown = q ? items.filter((x) => x.label.toLowerCase().includes(q)) : items;
  const limited = !expanded && !q && shown.length > DETAIL_LIST_LIMIT;
  const list = limited ? shown.slice(0, DETAIL_LIST_LIMIT) : shown;
  let html = "", cur = undefined;
  list.forEach((x) => {
    if (x.group && x.group !== cur) {
      if (cur !== undefined) html += "</ul>";
      html += `<div class="detail-group">${esc(x.group)}</div><ul class="detail-items">`;
      cur = x.group;
    } else if (!x.group && cur !== null) {
      if (cur !== undefined && cur !== null) html += "</ul>";
      html += `<ul class="detail-items">`;
      cur = null;
    }
    html += `<li class="detail-item"><span>${esc(x.label)}</span>` +
      (x.kuota !== undefined ? `<b class="detail-kuota">${fmtNum(x.kuota)}</b>` : "") + "</li>";
  });
  if (cur !== undefined) html += "</ul>";
  return { html, total: shown.length, limited };
}
function bindDetailLists() {
  [["kual", "jurusan"], ["unit", "unit"]].forEach(([kind, semua]) => {
    const root = els.modalContent && els.modalContent.querySelector(`.detail-list[data-list="${kind}"]`);
    if (!root) return;
    const items = detailState[kind] || [];
    const input = root.querySelector(".detail-search");
    const body = root.querySelector(".detail-list-body");
    const more = root.querySelector(".detail-more");
    const empty = root.querySelector(".detail-empty");
    let query = "", expanded = false;
    const refresh = () => {
      const r = detailListHtml(items, query, expanded);
      body.innerHTML = r.html;
      if (empty) empty.hidden = r.total > 0;
      if (more) {
        if (query) { more.hidden = true; }
        else {
          more.hidden = items.length <= DETAIL_LIST_LIMIT && !expanded;
          more.textContent = expanded ? "Tampilkan lebih sedikit" : `Lihat semua ${items.length} ${semua}`;
        }
      }
    };
    if (input) input.addEventListener("input", () => { query = input.value; expanded = false; refresh(); });
    if (more) more.addEventListener("click", () => { expanded = !expanded; refresh(); });
    refresh();
  });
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
      ${row("Kualifikasi pendidikan", kualifikasiSectionHtml(f))}
      ${row("Unit penempatan", penempatanSectionHtml(f))}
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
      ${row("Tes yang dilalui", tesLine(f))}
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
  bindDetailLists();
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
  kartu: "Setiap kartu adalah satu jabatan di satu provinsi. Angka kuota dipecah menurut jenis kebutuhan: Umum, Disabilitas, Cum Laude, dan Putra/Putri Papua. Penempatan yang tidak menyebut provinsi di SSCASN tetap tampil sebagai satu kartu dengan nama jabatan aslinya. Ketuk kartu untuk syarat lengkap dari pengumuman instansi.",
  syarat: "Syarat di bagian ini diambil persis dari pengumuman instansi pemilik formasi — bukan syarat umum nasional. Bila tertulis \"Tidak tercantum di pengumuman instansi\", artinya pengumuman itu memang tidak menyebutkannya.",
  pelamar: "Filter Sedikit Pelamar memakai rasio di bawah 10 per kursi, Banyak Pelamar rasio 20 ke atas. Saat ini laman publik SSCASN Daftar Formasi belum menyediakan kolom jumlah pelamar/lulus verifikasi, jadi semua formasi masih berstatus Belum ada data pelamar. Begitu kolom itu tersedia, filter dan urutan pelamar langsung aktif.",
  gaji: "Rentang gaji hanya ditampilkan bila tercantum dalam pengumuman instansi. Beberapa instansi tidak mencantumkannya, sehingga tertulis \"Tidak tercantum di pengumuman instansi\".",
  update: "Data diperbarui berkala dari dokumen resmi instansi. Tanggal pada kartu ini menunjukkan pembaruan terakhir dataset portal.",
  kelayakan: "Isi profilmu lalu tekan Cek Kelayakan. Lolos berarti semua syarat yang tercantum terpenuhi, Perlu Dicek berarti ada syarat yang tidak tercantum di pengumuman instansi, dan Tidak Lolos berarti ada syarat yang tidak terpenuhi.",
  banding: "Pilih sampai tiga formasi untuk membandingkan kuota, gaji, syarat, dan tahapannya berdampingan.",
  statistik: "Grafik dihitung langsung dari dataset formasi yang sama dengan Peta Formasi.",
  instansi: "Pilih instansi untuk melihat seluruh formasinya beserta dokumen sumber pengumuman resminya.",
  jadwal: "Jadwal dan tahapan diambil dari pengumuman instansi masing-masing; yang tidak tercantum ditampilkan apa adanya.",
};
const guide = {
  root: $("guide"), bubble: $("guide-bubble"), text: $("guide-text"),
  img: $("guide-img"),
  btn: $("guide-btn"), close: $("guide-close"), off: $("guide-off"),
  toggle: $("btn-guide-toggle"), on: $("btn-guide-on"),
};
let guideEnabled = localStorage.getItem("rfc-guide") !== "off";
const PAGE_NAME = document.body.dataset.page || "home";
const PAGE_GUIDE = { home: "beranda", formasi: "filter", fitur: "filter", konteks: "update", kelayakan: "kelayakan", banding: "banding", statistik: "statistik", instansi: "instansi", jadwal: "jadwal" };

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
for (const el of [els.fSearch, els.fInstansi, els.fJenjang, els.fJurusan, els.fKebutuhan, els.fSkb, els.fPelamar, els.fGaji, els.fSort, els.fToefl, els.fIpk, els.fTinggi, els.fPenempatan, els.fFavorit]) {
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
  if (els.fToefl) els.fToefl.value = ""; if (els.fIpk) els.fIpk.value = "";
  if (els.fTinggi) els.fTinggi.value = ""; if (els.fPenempatan) els.fPenempatan.value = "";
  if (els.fFavorit) els.fFavorit.value = "";
  render(true);
});
if (els.btnEkspor) els.btnEkspor.addEventListener("click", exportPdf);

/* ---------------- Ekspor PDF (tabel + kop sesuai filter) ---------------- */
/* jsPDF + AutoTable (assets/, dimuat hanya saat tombol ekspor diklik). */
const PDF_LIB = ["assets/jspdf.umd.min.js", "assets/jspdf.plugin.autotable.min.js"];
let pdfLibLoaded = false;
let pdfLibPromise = null;
function loadPdfLib() {
  if (pdfLibLoaded) return Promise.resolve();
  if (pdfLibPromise) return pdfLibPromise;
  pdfLibPromise = (async () => {
    for (const src of PDF_LIB) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = resolve;
        s.onerror = () => reject(new Error("Gagal memuat pustaka PDF (" + src + ")"));
        document.head.appendChild(s);
      });
    }
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error("Pustaka PDF tidak tersedia");
    pdfLibLoaded = true;
  })();
  return pdfLibPromise;
}
function instansiNama(code) {
  if (!code) return "";
  const hit = (DATA.formasi || []).find((f) => f.instansi === code);
  return (hit && hit.instansi_nama) || code;
}
function filterSummary() {
  const selText = (el) => {
    if (!el) return "";
    if (el.tagName === "SELECT") {
      const o = el.options[el.selectedIndex];
      return o && o.value !== "" ? o.textContent.trim() : "";
    }
    return (el.value || "").trim();
  };
  const items = [];
  const add = (label, value) => { if (value) items.push(label + ": " + value); };
  add("Pencarian", selText(els.fSearch));
  if (els.fInstansi && els.fInstansi.value) add("Instansi", instansiNama(els.fInstansi.value));
  add("Jenjang", selText(els.fJenjang));
  add("Jurusan", selText(els.fJurusan));
  add("Jenis kebutuhan", selText(els.fKebutuhan));
  add("SKB Tambahan", selText(els.fSkb));
  add("Jumlah pelamar", selText(els.fPelamar));
  if (els.fGaji && els.fGaji.value !== "") add("Gaji minimum", fmtRp(Number(els.fGaji.value)));
  add("Sertifikat bahasa Inggris", selText(els.fToefl));
  if (els.fIpk && els.fIpk.value !== "") add("IPK maks", String(els.fIpk.value).replace(".", ","));
  add("Tinggi badan", selText(els.fTinggi));
  add("Penempatan", selText(els.fPenempatan));
  add("Favorit", selText(els.fFavorit));
  return items;
}
function fmtTanggalUnduh(d) {
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) +
    ", " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".") + " WIT";
}
function pdfKop() {
  const filters = filterSummary();
  const inst = els.fInstansi ? els.fInstansi.value : "";
  const instNama = inst ? instansiNama(inst) : "";
  const totalKuota = LAST_FILTERED.reduce((s, f) => s + (Number(f.kuota_total) || 0), 0);
  return {
    title: instNama ? "Daftar Formasi CPNS 2026 — " + instNama : "Daftar Formasi CPNS 2026 — Semua Instansi",
    filters,
    meta: fmtNum(LAST_FILTERED.length) + " formasi  ·  Total kuota: " + fmtNum(totalKuota) +
      "  ·  Diunduh: " + fmtTanggalUnduh(new Date()) + "  ·  Sumber: pengumuman resmi instansi",
  };
}
function pdfGaji(f) {
  const mn = f.gaji_min, mx = f.gaji_max;
  if (mn === null || mn === undefined) return (mx === null || mx === undefined) ? "–" : "s.d. " + fmtRp(mx);
  if (mx === null || mx === undefined) return fmtRp(mn);
  return fmtRp(mn) + " – " + fmtRp(mx);
}
function pdfSkb(f) {
  const ada = skbAda(f);
  return ada === null ? "–" : (ada ? "Ada" : "Tidak ada");
}
function pdfFilename() {
  const inst = els.fInstansi ? els.fInstansi.value : "";
  const slug = (inst ? instansiNama(inst) : "semua instansi").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return "ruang-formasi-cpns-2026-" + (slug || "semua-instansi") + ".pdf";
}
async function exportPdf() {
  const btn = els.btnEkspor;
  if (!btn) return;
  if (!LAST_FILTERED.length) {
    const old = btn.textContent;
    btn.textContent = "Tidak ada data untuk diekspor";
    btn.disabled = true;
    setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 2500);
    return;
  }
  const oldLabel = btn.textContent;
  btn.disabled = true; btn.textContent = "Menyiapkan PDF…";
  try {
    await loadPdfLib();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;
    /* Kop: judul + filter aktif + info unduhan. */
    const kop = pdfKop();
    doc.setTextColor(61, 74, 46);
    doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text("Ruang Formasi CPNS", margin, 14);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text("Portal Analisa CPNS 2026", pageW - margin, 14, { align: "right" });
    doc.setDrawColor(216, 196, 154); doc.setLineWidth(0.8);
    doc.line(margin, 17, pageW - margin, 17);
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(30, 30, 30);
    doc.text(kop.title, margin, 24);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90, 90, 90);
    let y = 29;
    const filterText = kop.filters.length ? "Filter: " + kop.filters.join("  ·  ") : "Tanpa filter — seluruh formasi";
    const filterLines = doc.splitTextToSize(filterText, pageW - margin * 2);
    doc.text(filterLines, margin, y);
    y += filterLines.length * 4.5;
    doc.text(kop.meta, margin, y + 2);
    /* Tabel hasil filter. */
    const head = [["No", "Instansi", "Jabatan", "Jenjang", "Kualifikasi", "Kuota", "Gaji", "Penempatan", "IPK Min", "SKB"]];
    const body = LAST_FILTERED.map((f, i) => [
      String(i + 1),
      f.instansi_nama || f.instansi,
      f.jabatan,
      (f.jenjang || []).join("/"),
      f.kualifikasi_pendidikan || "–",
      fmtNum(f.kuota_total),
      pdfGaji(f),
      f.penempatan || "–",
      (f.ipk_min === null || f.ipk_min === undefined || f.ipk_min === "") ? "–" : String(f.ipk_min),
      pdfSkb(f),
    ]);
    doc.autoTable({
      head, body, startY: y + 7,
      margin: { left: margin, right: margin, top: 12, bottom: 14 },
      styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8, lineColor: [200, 200, 200], lineWidth: 0.2, textColor: [30, 30, 30] },
      headStyles: { fillColor: [61, 74, 46], textColor: [255, 255, 255], fontSize: 8.5, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [245, 244, 238] },
      columnStyles: {
        0: { halign: "center", cellWidth: 9 },
        1: { cellWidth: 30 },
        2: { cellWidth: 42 },
        3: { halign: "center", cellWidth: 13 },
        4: { cellWidth: 42 },
        5: { halign: "right", cellWidth: 13 },
        6: { cellWidth: 30 },
        7: { cellWidth: 38 },
        8: { halign: "center", cellWidth: 16 },
        9: { halign: "center", cellWidth: 15 },
      },
      didDrawPage: function (data) {
        doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(120, 120, 120);
        doc.text("Ruang Formasi CPNS by Ulax — data dari pengumuman resmi instansi", margin, pageH - 7);
        doc.text("Halaman " + data.pageNumber + " dari {total}", pageW - margin, pageH - 7, { align: "right" });
      },
    });
    doc.putTotalPages("{total}");
    doc.save(pdfFilename());
  } catch (e) {
    pdfLibPromise = null;
    btn.textContent = "Gagal membuat PDF — coba lagi";
    setTimeout(() => { btn.textContent = oldLabel; btn.disabled = false; }, 3000);
    return;
  }
  btn.textContent = oldLabel; btn.disabled = false;
}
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
  if (a.dataset.nav === PAGE_NAME) a.scrollIntoView({ inline: "center", block: "nearest" });
});

setGuideEnabled(guideEnabled);
bindTipButtons(document);

/* Indeks ringkas didedup + dipecah (data/ringkas-1.json + data/ringkas-2.json).
   Tiap bagian: {meta, files, shared, formasi}. Field yang sama di semua
   sub-entri satu jabatan disimpan sekali di "shared" (per grup); entri yang
   memakainya membawa kunci "s" (id grup). Saat dimuat, field bersama diisi
   kembali ke entri (hanya field yang belum ada) dan kedua bagian digabung.
   Satu file ringkas (7,37 MB) tidak bisa di-push (push-files gagal HTTP 413),
   makanya dipecah — tiap file ~2,2 MB. */
function resolveRingkasPart(part) {
  const shared = part.shared || {};
  for (const f of part.formasi || []) {
    const g = f.s && shared[f.s];
    if (g) {
      for (const k in g) if (!(k in f)) f[k] = g[k];
      delete f.s;
    }
  }
  return part;
}
function loadRingkas() {
  return Promise.all([
    fetch("data/ringkas-1.json").then((r) => { if (!r.ok) throw new Error("ringkas-1"); return r.json(); }),
    fetch("data/ringkas-2.json").then((r) => { if (!r.ok) throw new Error("ringkas-2"); return r.json(); }),
  ]).then(([a, b]) => {
    resolveRingkasPart(a); resolveRingkasPart(b);
    return { meta: a.meta, files: a.files, formasi: a.formasi.concat(b.formasi) };
  });
}

/* Data per halaman:
   - formasi: indeks ringkas (lazy), detail per chunk saat kartu dibuka
   - konteks: hanya meta dari index.json (ringan)
   - home/fitur: statis, tanpa fetch data */
if (PAGE_NAME === "formasi") {
  loadRingkas()
    .catch(() =>
      fetch("data/index.json")
        .then((r) => { if (!r.ok) throw new Error("Gagal memuat data"); return r.json(); })
        .then((idx) => Promise.all(idx.files.map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error("Gagal memuat data"); return r.json(); })))
          .then((parts) => ({ meta: idx.meta, formasi: parts.flatMap((p) => p.formasi) })))
    )
    .then((json) => {
      DATA = json;
      renderStats();
      if (els.pelamarStatus) els.pelamarStatus.textContent = (DATA.meta.catatan_sscasn || "Status pantauan pelamar belum tersedia.") + " Terakhir diperbarui: " + fmtDate(DATA.meta.updated_at) + ". Filter Sedikit/Banyak Pelamar aktif otomatis begitu data pelamar tersedia.";
      fillInstansi();
      applyUrlParams();
      render(true);
    })
    .catch(() => {
      if (els.grid) els.grid.innerHTML = "";
      if (els.resultCount) els.resultCount.textContent = "Data formasi gagal dimuat. Periksa koneksi lalu muat ulang halaman.";
    });
} else if (PAGE_NAME === "konteks") {
  fetch("data/index.json")
    .then((r) => { if (!r.ok) throw new Error("meta"); return r.json(); })
    .then((idx) => { DATA = { meta: idx.meta, formasi: [] }; renderStats(); })
    .catch(() => {});
}

/* ---------------- Halaman Kelayakan ---------------- */
function ageFrom(dob) {
  const t = new Date(dob), now = new Date();
  let a = now.getFullYear() - t.getFullYear();
  if (now < new Date(now.getFullYear(), t.getMonth(), t.getDate())) a -= 1;
  return a;
}
/** Umur persis (tahun-bulan-hari) pada tanggal patokan. */
function ageExact(dob, ref) {
  const t = new Date(dob + "T00:00:00"), r = new Date(ref + "T00:00:00");
  let y = r.getFullYear() - t.getFullYear(), m = r.getMonth() - t.getMonth(), d = r.getDate() - t.getDate();
  if (d < 0) { m -= 1; d += new Date(r.getFullYear(), r.getMonth(), 0).getDate(); }
  if (m < 0) { y -= 1; m += 12; }
  return { y, m, d };
}
function ageText(a) { return `${a.y} tahun ${a.m} bulan ${a.d} hari`; }
function evalKelayakan(f, p) {
  const reasons = [];
  const add = (label, status, note) => reasons.push({ label, status, note });
  if (p.age !== null) {
    const ex = p.ageExact, refTxt = p.refLabel;
    if (f.usia_min == null && f.usia_max == null) add("Usia", "cek", "Batas usia tidak tercantum di pengumuman instansi");
    else if (f.usia_min != null && ex.y < f.usia_min) add("Usia", "gagal", `Umur ${ageText(ex)} per ${refTxt} — belum genap ${f.usia_min} tahun`);
    else if (f.usia_max != null && ex.y > f.usia_max) add("Usia", "gagal", `Umur ${ageText(ex)} per ${refTxt} — sudah genap ${f.usia_max + 1} tahun, melewati batas ${f.usia_max} tahun`);
    else if (f.usia_max != null && ex.y === f.usia_max && (ex.m > 0 || ex.d > 0)) add("Usia", "cek", `Umur ${ageText(ex)} per ${refTxt} — sudah lewat ${f.usia_max} tahun tepat, tetapi dalam tahun penuh masih ${f.usia_max} (belum genap ${f.usia_max + 1}). Pengumuman berbunyi "paling tinggi ${f.usia_max} tahun pada saat mendaftar" — umumnya dihitung tahun penuh, tetapi periksa redaksi instansi ini`);
    else add("Usia", "ok", `Umur ${ageText(ex)} per ${refTxt}, dalam rentang ${f.usia_min ?? "–"}–${f.usia_max ?? "–"} tahun`);
  }
  if (p.jenjang) add("Jenjang", (f.jenjang || []).includes(p.jenjang) ? "ok" : "gagal", `Dibutuhkan: ${(f.jenjang || []).join(", ") || "–"}`);
  if (p.jurusan) add("Jurusan", (f.kualifikasi_pendidikan || "").toLowerCase().includes(p.jurusan) ? "ok" : "gagal", "Kata kunci jurusan pada kualifikasi pendidikan");
  if (p.ipk !== null) {
    const im = parseNum(f.ipk_min);
    if (im === null) add("IPK", "cek", "IPK minimum tidak tercantum di pengumuman instansi");
    else add("IPK", p.ipk >= im ? "ok" : "gagal", `IPK-mu ${p.ipk}, minimum ${String(f.ipk_min)}`);
  }
  if (p.toefl !== null || f.toefl) {
    const tm = toeflMin(f);
    if (tm === null) add("Bahasa Inggris", "ok", "Tidak ada syarat sertifikat");
    else if (tm === -1) add("Bahasa Inggris", "cek", `Syarat: ${f.toefl}`);
    else if (p.toefl === null) add("Bahasa Inggris", "gagal", `Wajib sertifikat, minimum ITP/PBT ${tm}`);
    else add("Bahasa Inggris", p.toefl >= tm ? "ok" : "gagal", `Skormu ${p.toefl}, minimum ${tm}`);
  }
  if (p.tinggi !== null || f.tinggi_min) {
    const hm = tinggiMin(f, p.gender);
    if (hm === null) add("Tinggi badan", "ok", "Tidak ada syarat tinggi");
    else if (hm === -1) add("Tinggi badan", "cek", `Syarat: ${f.tinggi_min}`);
    else if (p.tinggi === null) add("Tinggi badan", "cek", `Minimum ${hm} cm, tinggi badan belum diisi`);
    else add("Tinggi badan", p.tinggi >= hm ? "ok" : "gagal", `Tinggimu ${p.tinggi} cm, minimum ${hm} cm`);
  }
  const status = reasons.some((r) => r.status === "gagal") ? "gagal" : reasons.some((r) => r.status === "cek") ? "cek" : "lolos";
  return { status, reasons };
}
let K_RESULTS = [], K_TAB = "lolos", K_AGE_NOTE = "";
function renderKelayakan() {
  const grid = $("k-grid"), empty = $("k-empty"), count = $("k-count");
  const list = K_RESULTS.filter((r) => r.status === K_TAB);
  const n = (s) => K_RESULTS.filter((r) => r.status === s).length;
  count.textContent = K_RESULTS.length ? `Lolos ${n("lolos")} · Perlu Dicek ${n("cek")} · Tidak Lolos ${n("gagal")} dari ${K_RESULTS.length} formasi.${K_AGE_NOTE ? " " + K_AGE_NOTE : ""}` : "";
  empty.hidden = list.length !== 0;
  if (!list.length) empty.textContent = K_RESULTS.length ? "Tidak ada formasi pada kategori ini." : "Belum ada hasil. Isi profil lalu tekan Cek Kelayakan.";
  grid.innerHTML = list.map(({ f, reasons }) => `
    <article class="card k-card">
      <span class="card-head"><span class="card-instansi">${esc(f.instansi)}</span><span class="chip chip-kuota">Kuota ${fmtNum(f.kuota_total)}</span></span>
      <h3>${esc(f.jabatan)}</h3>
      <ul class="k-reasons">${reasons.map((r) => `<li class="k-${r.status}"><b>${esc(r.label)}:</b> ${esc(r.note)}</li>`).join("")}</ul>
    </article>`).join("");
}
function initKelayakan() {
  document.querySelectorAll("[data-ktab]").forEach((b) => b.addEventListener("click", () => {
    K_TAB = b.dataset.ktab;
    document.querySelectorAll("[data-ktab]").forEach((x) => x.classList.toggle("is-active", x === b));
    renderKelayakan();
  }));
  $("btn-cek").addEventListener("click", () => {
    const dob = $("k-lahir").value;
    const ref = $("k-patokan").value || "2026-12-21";
    const p = {
      age: dob ? ageFrom(dob) : null,
      ageExact: dob ? ageExact(dob, ref) : null,
      refLabel: new Date(ref + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }),
      gender: $("k-gender").value,
      jenjang: $("k-jenjang").value,
      jurusan: $("k-jurusan").value.trim().toLowerCase(),
      ipk: $("k-ipk").value === "" ? null : Number($("k-ipk").value),
      toefl: $("k-toefl").value === "" ? null : Number($("k-toefl").value),
      tinggi: $("k-tinggi").value === "" ? null : Number($("k-tinggi").value),
    };
    K_AGE_NOTE = p.ageExact ? `Umurmu per ${p.refLabel}: ${ageText(p.ageExact)}.` : "";
    K_RESULTS = DATA.formasi.map((f) => ({ f, ...evalKelayakan(f, p) }));
    renderKelayakan();
  });
}

/* ---------------- Halaman Banding ---------------- */
function initBanding() {
  const selects = [...document.querySelectorAll(".b-select")];
  const fill = (sel, q) => {
    const cur = sel.value;
    const list = DATA.formasi.filter((f) => !q || `${f.jabatan} ${f.instansi}`.toLowerCase().includes(q)).slice(0, 60);
    sel.innerHTML = `<option value="">— pilih formasi —</option>` + list.map((f) => `<option value="${esc(f.id)}">${esc(f.instansi)} — ${esc(f.jabatan)}</option>`).join("");
    if (cur) sel.value = cur;
  };
  selects.forEach((s) => fill(s, ""));
  document.querySelectorAll(".b-search").forEach((inp) => inp.addEventListener("input", () => {
    fill(document.querySelector(`.b-select[data-b="${inp.dataset.b}"]`), inp.value.trim().toLowerCase());
  }));
  const render = async () => {
    const ids = selects.map((s) => s.value).filter(Boolean);
    const wrap = $("b-wrap"), count = $("b-count");
    count.textContent = ids.length ? `${ids.length} formasi dipilih.` : "";
    if (ids.length < 2) { wrap.innerHTML = `<p class="empty">Pilih minimal dua formasi untuk mulai membandingkan.</p>`; return; }
    wrap.innerHTML = `<p class="modal-loading">Memuat detail…</p>`;
    const items = [];
    for (const id of ids) { try { items.push(await loadDetail(id)); } catch { items.push(DATA.formasi.find((x) => x.id === id)); } }
    const row = (label, fn) => `<tr><th>${label}</th>${items.map((f) => `<td>${fn(f)}</td>`).join("")}</tr>`;
    const v = (x) => x === null || x === undefined || x === "" ? `<span class="null-note">${NULL_TEXT}</span>` : esc(x);
    wrap.innerHTML = `<div class="compare-scroll"><table class="compare-table">
      <tr><th></th>${items.map((f) => `<th>${esc(f.instansi)}<br>${esc(f.jabatan)}</th>`).join("")}</tr>
      ${row("Kuota total", (f) => fmtNum(f.kuota_total))}
      ${row("Rincian kuota", (f) => kuotaLine(f))}
      ${row("Jenjang", (f) => v((f.jenjang || []).join(", ")))}
      ${row("Kualifikasi", (f) => v(f.kualifikasi_pendidikan))}
      ${row("Gaji", (f) => f.gaji_min === null ? v(null) : `${fmtRp(f.gaji_min)} – ${fmtRp(f.gaji_max)}`)}
      ${row("Penempatan", (f) => v(f.penempatan))}
      ${row("IPK minimum", (f) => v(f.syarat?.ipk_min ?? f.ipk_min))}
      ${row("Bahasa Inggris", (f) => v(f.syarat?.toefl ?? f.toefl))}
      ${row("Tinggi badan", (f) => v(f.syarat?.tinggi_min ?? f.tinggi_min))}
      ${row("Tes yang dilalui", (f) => (f.tes || []).length ? esc(f.tes.join(" · ")) : v(null))}
      ${row("SKB Tambahan", (f) => v(f.syarat?.skb_tambahan))}
      ${row("Ikatan kerja", (f) => v(f.syarat?.ikatan_kerja ?? f.ikatan_kerja))}
      ${row("Pelamar", (f) => esc(pelamarText(f)))}
    </table></div>`;
  };
  selects.forEach((s) => s.addEventListener("change", render));
}

/* ---------------- Halaman Statistik ---------------- */
function barChart(title, entries, fmt) {
  const max = Math.max(1, ...entries.map((e) => e[1]));
  return `<section class="panel reveal is-in"><h2>${title}</h2><div class="bars">${entries.map(([label, val]) => `
    <div class="bar-row"><span class="bar-label">${esc(label)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.round(val / max * 100)}%"></span></span><span class="bar-val">${fmt(val)}</span></div>`).join("")}</div></section>`;
}
function initStatistik() {
  renderStats();
  const F = DATA.formasi;
  const byInst = {}, byJen = {}, gajiBuckets = { "< 5 jt": 0, "5–8 jt": 0, "8–11 jt": 0, "> 11 jt": 0, "Tidak tercantum": 0 };
  let nAda = 0, nTidak = 0, nUnknown = 0;
  const keb = { Umum: 0, Disabilitas: 0, "Cum Laude": 0, Papua: 0 };
  const byProv = {};
  let nProvUnmapped = 0;
  const namaInst = {};
  for (const f of F) {
    byInst[f.instansi] = (byInst[f.instansi] || 0) + (f.kuota_total || 0);
    if (!namaInst[f.instansi]) namaInst[f.instansi] = f.instansi_nama || f.instansi;
    for (const j of f.jenjang || []) byJen[j] = (byJen[j] || 0) + 1;
    const g = f.gaji_max;
    if (g === null || g === undefined) gajiBuckets["Tidak tercantum"] += 1;
    else if (g < 5e6) gajiBuckets["< 5 jt"] += 1; else if (g < 8e6) gajiBuckets["5–8 jt"] += 1; else if (g <= 11e6) gajiBuckets["8–11 jt"] += 1; else gajiBuckets["> 11 jt"] += 1;
    const a = skbAda(f); if (a === true) nAda += 1; else if (a === false) nTidak += 1; else nUnknown += 1;
    keb.Umum += f.kuota_umum || 0; keb.Disabilitas += f.kuota_disabilitas || 0; keb["Cum Laude"] += f.kuota_cumlaude || 0; keb.Papua += f.kuota_papua || 0;
    const pm = (f.penempatan || "").match(/^Provinsi ([^—]+) — /);
    if (pm) byProv[pm[1].trim()] = (byProv[pm[1].trim()] || 0) + 1; else nProvUnmapped += 1;
  }

  /* ---- Pendaftar per instansi (data resmi BKN, data/pelamar.json) ---- */
  const pel = DATA.pelamar;
  const riw = DATA.pelamarRiwayat && Array.isArray(DATA.pelamarRiwayat.riwayat) ? DATA.pelamarRiwayat.riwayat : [];
  let pelRows = [];
  if (pel && Array.isArray(pel.instansi)) {
    const byCode = new Map(pel.instansi.map((x) => [x.instansi, x]));
    pelRows = Object.entries(byInst).map(([kode, kuota]) => {
      const p = byCode.get(kode) || { pelamar: 0, submit: 0 };
      return { kode, nama: namaInst[kode] || kode, kuota, pelamar: p.pelamar || 0, submit: p.submit || 0,
        rasio: kuota ? p.pelamar / kuota : 0, pctSubmit: p.pelamar ? p.submit / p.pelamar * 100 : 0 };
    });
  }
  const polriRow = pel && Array.isArray(pel.instansi) ? pel.instansi.find((x) => x.instansi === "Polri") : null;
  /* Tabel pendaftar: urutan + paginasi Show entries (aturan: tiap halaman berdata pakai Show entries). */
  const pelWrap = $("pelamar-section");
  let pelSort = "rasio-naik", pelPage = 1, pelPerPage = 12;
  const fmtRasio = (v) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  function pelSorted() {
    const rows = [...pelRows];
    if (pelSort === "rasio-turun") rows.sort((a, b) => b.rasio - a.rasio);
    else if (pelSort === "pelamar-turun") rows.sort((a, b) => b.pelamar - a.pelamar);
    else rows.sort((a, b) => a.rasio - b.rasio);
    return rows;
  }
  function renderPelamarTable() {
    if (!pelWrap || !pelRows.length) return;
    const rows = pelSorted();
    const total = rows.length, totalPages = Math.max(1, Math.ceil(total / pelPerPage));
    if (pelPage > totalPages) pelPage = totalPages;
    const start = (pelPage - 1) * pelPerPage + 1, end = Math.min(total, pelPage * pelPerPage);
    const page = rows.slice((pelPage - 1) * pelPerPage, pelPage * pelPerPage);
    const btn = (label, p, opts = {}) => `<button type="button" class="page-btn${opts.active ? " is-active" : ""}" data-page="${p}" ${opts.disabled ? "disabled" : ""}>${label}</button>`;
    let nav = btn("‹ Prev", pelPage - 1, { disabled: pelPage <= 1 });
    for (const p of pageWindow(pelPage, totalPages)) nav += p === "…" ? `<span class="page-ellipsis">…</span>` : btn(String(p), p, { active: p === pelPage });
    nav += btn("Next ›", pelPage + 1, { disabled: pelPage >= totalPages });
    const perOpts = [12, 24, 48, 96].map((n) => `<option value="${n}"${n === pelPerPage ? " selected" : ""}>${n}</option>`).join("");
    pelWrap.innerHTML = `<section class="panel reveal is-in"><h2>Pendaftar per Instansi</h2>
      <p class="detail-note">Per ${esc(fmtDateWIB(pel.meta.per))} (infografis resmi BKN). Total mencakup Polri (${polriRow ? fmtNum(polriRow.pelamar) + " pelamar" : "–"}) yang kini sudah ada di portal.</p>
      <div class="table-wrap"><table class="stat-table"><thead><tr><th>Instansi</th><th class="num">Kuota</th><th class="num">Pelamar</th><th class="num">Submit</th><th class="num">Rasio</th><th class="num">% Submit</th></tr></thead><tbody>
      ${page.map((r) => `<tr><td><strong>${esc(r.kode)}</strong><br><span class="null-note">${esc(r.nama)}</span></td><td class="num">${fmtNum(r.kuota)}</td><td class="num">${fmtNum(r.pelamar)}</td><td class="num">${fmtNum(r.submit)}</td><td class="num"><strong>${fmtRasio(r.rasio)}</strong></td><td class="num">${fmtRasio(r.pctSubmit)}%</td></tr>`).join("")}
      </tbody></table></div>
      <div class="pagination-bar">
        <label class="show-entries">Show <select id="pel-perpage" aria-label="Jumlah entri per halaman">${perOpts}</select> entries</label>
        <label class="show-entries">Urutkan <select id="pel-sort" aria-label="Urutan tabel">
          <option value="rasio-naik"${pelSort === "rasio-naik" ? " selected" : ""}>Rasio terendah dulu</option>
          <option value="rasio-turun"${pelSort === "rasio-turun" ? " selected" : ""}>Rasio tertinggi dulu</option>
          <option value="pelamar-turun"${pelSort === "pelamar-turun" ? " selected" : ""}>Pelamar terbanyak dulu</option>
        </select></label>
        <p class="page-info" role="status">Menampilkan ${fmtNum(start)}–${fmtNum(end)} dari ${fmtNum(total)} entri</p>
        <nav class="pagination" aria-label="Halaman tabel pendaftar">${nav}</nav>
      </div></section>`;
    $("pel-perpage").addEventListener("change", (e) => { pelPerPage = Number(e.target.value) || 12; pelPage = 1; renderPelamarTable(); });
    $("pel-sort").addEventListener("change", (e) => { pelSort = e.target.value; pelPage = 1; renderPelamarTable(); });
    pelWrap.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", () => { pelPage = Number(b.dataset.page); renderPelamarTable(); }));
  }
  renderPelamarTable();

  /* ---- Grafik: pendaftar dulu, lalu yang sudah ada ---- */
  let chartsHtml = "";
  if (pelRows.length) {
    chartsHtml += barChart("Pelamar per Instansi", pelRows.slice().sort((a, b) => b.pelamar - a.pelamar).map((r) => [r.kode, r.pelamar]), fmtNum);
    chartsHtml += barChart("Rasio Persaingan per Instansi (pelamar per kuota)", pelRows.slice().sort((a, b) => b.rasio - a.rasio).map((r) => [r.kode, Math.round(r.rasio * 10) / 10]), fmtRasio);
  }
  if (riw.length >= 2) {
    const first = riw[0], last = riw[riw.length - 1];
    const firstMap = new Map(first.instansi.map((x) => [x.instansi, x.pelamar]));
    const growth = last.instansi.map((x) => {
      const old = firstMap.get(x.instansi) || 0;
      const d = x.pelamar - old;
      const pct = old ? Math.round(d / old * 100) : 0;
      return [x.instansi + " (+" + fmtNum(pct) + "%)", d];
    }).sort((a, b) => b[1] - a[1]);
    const days = Math.max(1, Math.round((new Date(last.per) - new Date(first.per)) / 86400000));
    chartsHtml += barChart(`Pertumbuhan Pelamar (${fmtDate(first.per)} → ${fmtDate(last.per)})`, growth, (v) => "+" + fmtNum(v));
    chartsHtml += `<p class="detail-note">Total pelamar naik ${fmtNum(last.total_pelamar - first.total_pelamar)} orang (+${fmtNum(Math.round((last.total_pelamar - first.total_pelamar) / first.total_pelamar * 100))}%) dalam ${fmtNum(days)} hari.</p>`;
  }
  chartsHtml += barChart("Penempatan per Provinsi", Object.entries(byProv).sort((a, b) => b[1] - a[1]), fmtNum);
  if (nProvUnmapped) chartsHtml += `<p class="detail-note">${fmtNum(nProvUnmapped)} penempatan belum terpetakan ke provinsi (lokasinya tidak menyebut nama tempat).</p>`;
  $("charts").innerHTML = chartsHtml +
    barChart("Total Kuota per Instansi", Object.entries(byInst).sort((a, b) => b[1] - a[1]), fmtNum) +
    barChart("Jumlah Penempatan per Jenjang", Object.entries(byJen).sort((a, b) => b[1] - a[1]), fmtNum) +
    barChart("Kuota per Jenis Kebutuhan", Object.entries(keb), fmtNum) +
    barChart("Sebaran Gaji Maksimum", Object.entries(gajiBuckets), fmtNum) +
    barChart("SKB Tambahan", [["Ada SKB Tambahan", nAda], ["Hanya SKB CAT", nTidak], ["Tidak tercantum", nUnknown]], fmtNum);
}

/* ---------------- Halaman Instansi & Jadwal ---------------- */
function initInstansi() {
  const grid = $("i-grid"), detail = $("i-detail");
  const pel = DATA.pelamar;
  if (pel && pel.meta) {
    const note = document.createElement("p");
    note.className = "konteks-note";
    note.style.cssText = "margin:0 0 14px";
    note.innerHTML = `<strong>Jumlah pendaftar per ${esc(fmtDateWIB(pel.meta.per))} (infografis resmi BKN):</strong> ${fmtNum(pel.meta.total_pelamar)} orang memilih formasi · ${fmtNum(pel.meta.total_submit)} sudah submit. Rincian per instansi di bawah; rincian per jabatan belum diterbitkan BKN.`;
    grid.before(note);
  }
  grid.innerHTML = DATA.instansi.map((p) => `
    <button type="button" class="card" data-instansi="${esc(p.instansi)}">
      <span class="card-head"><span class="card-instansi">${esc(p.instansi)}</span><span class="chip chip-kuota">Kuota ${fmtNum(p.total_kuota)}</span></span>
      <h3>${esc(p.instansi_nama)}</h3>
      <span class="card-row"><span class="card-label">Formasi</span><span>${fmtNum(p.jumlah_formasi)} penempatan</span></span>
      ${p.pelamar != null ? `<span class="card-row"><span class="card-label">Pendaftar</span><span>${fmtNum(p.pelamar)} orang · ${fmtNum(p.submit)} submit · ${(p.pelamar / p.total_kuota).toLocaleString("id-ID", { maximumFractionDigits: 1 })} pelamar/kuota</span></span>` : ""}
      <span class="card-detail-link">Lihat semua formasi <span aria-hidden="true">→</span></span>
    </button>`).join("");
  /* Detail instansi: daftar formasi dipaginasi + "Show entries" (sama seperti halaman Formasi),
     supaya panel tidak merender ratusan kartu sekaligus (halaman jadi sangat panjang). */
  let detailList = [], detailPage = 1, detailPerPage = 12;
  function renderDetailList() {
    const total = detailList.length;
    const totalPages = Math.max(1, Math.ceil(total / detailPerPage));
    if (detailPage > totalPages) detailPage = totalPages;
    const start = total === 0 ? 0 : (detailPage - 1) * detailPerPage + 1;
    const end = Math.min(total, detailPage * detailPerPage);
    const dGrid = $("d-grid"), dInfo = $("d-pageinfo");
    if (!dGrid) return;
    dGrid.innerHTML = detailList.slice((detailPage - 1) * detailPerPage, detailPage * detailPerPage).map((f, i) => cardHtml(f, i)).join("");
    dGrid.querySelectorAll(".card").forEach((card) => card.addEventListener("click", (e) => {
      const star = e.target.closest("[data-fav]");
      if (star) { toggleFav(star.dataset.fav); renderDetailList(); return; }
      openDetail(card.dataset.id);
    }));
    if (dInfo) dInfo.textContent = `Menampilkan ${fmtNum(start)}–${fmtNum(end)} dari ${fmtNum(total)} entri`;
    const btn = (label, page, opts = {}) =>
      `<button type="button" class="page-btn${opts.active ? " is-active" : ""}" data-page="${page}" ${opts.disabled ? "disabled" : ""} ${opts.active ? 'aria-current="page"' : ""}>${label}</button>`;
    let html = btn("‹ Prev", detailPage - 1, { disabled: detailPage <= 1 });
    for (const p of pageWindow(detailPage, totalPages)) {
      html += p === "…" ? `<span class="page-ellipsis">…</span>` : btn(String(p), p, { active: p === detailPage });
    }
    html += btn("Next ›", detailPage + 1, { disabled: detailPage >= totalPages });
    for (const nav of document.querySelectorAll("#d-pagination, #d-pagination-bottom")) {
      nav.innerHTML = html;
      nav.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", () => {
        detailPage = Number(b.dataset.page);
        renderDetailList();
        detail.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      }));
    }
  }
  grid.querySelectorAll("[data-instansi]").forEach((c) => c.addEventListener("click", () => {
    const p = DATA.instansi.find((x) => x.instansi === c.dataset.instansi);
    detailList = DATA.formasi.filter((f) => f.instansi === p.instansi);
    detailPage = 1;
    detail.hidden = false;
    /* Panel detail memakai .reveal (opacity 0 sampai .is-in). IntersectionObserver memakai
       threshold 8% — untuk panel setinggi puluhan ribu px, 8% itu tidak pernah terlihat di
       viewport HP, jadi .is-in tidak pernah ditambahkan dan panel tampak KOSONG. Paksa terlihat. */
    detail.classList.add("is-in");
    const perOpts = [12, 24, 48, 96].map((n) => `<option value="${n}"${n === detailPerPage ? " selected" : ""}>${n}</option>`).join("");
    detail.innerHTML = `<h2>${esc(p.instansi_nama)}</h2>
      <p>${fmtNum(p.jumlah_formasi)} penempatan · total kuota ${fmtNum(p.total_kuota)}</p>
      ${p.pelamar != null ? `<p><strong>Pendaftar:</strong> ${fmtNum(p.pelamar)} orang memilih formasi · ${fmtNum(p.submit)} sudah submit · rasio ${(p.pelamar / p.total_kuota).toLocaleString("id-ID", { maximumFractionDigits: 1 })} pelamar per kuota <span class="null-note">(per ${esc(fmtDateWIB(pel.meta.per))}, infografis resmi BKN)</span></p>` : ""}
      <p><strong>Tes yang dilalui:</strong> ${(p.tes || []).length ? p.tes.map((t) => `<span class="chip chip-tes">${esc(t)}</span>`).join(" ") : `<span class="null-note">${NULL_TEXT}</span>`}</p>
      ${(p.skb || []).map((t) => `<p class="konteks-note">SKB: ${esc(t)}</p>`).join("")}
      ${p.sumber.map((s) => `<div class="sumber-box"><p><strong>Sumber dokumen:</strong> ${esc(s.file_pdf || "–")}</p><p>Nomor: ${esc(s.nomor_pengumuman || "–")} · Tanggal: ${esc(s.tanggal || "–")}</p></div>`).join("")}
      <div class="pagination-bar">
        <label class="show-entries">Show <select id="d-perpage" aria-label="Jumlah entri per halaman" title="Jumlah kartu yang tampil per halaman">${perOpts}</select> entries</label>
        <p class="page-info" id="d-pageinfo" role="status"></p>
        <nav class="pagination" id="d-pagination" aria-label="Halaman daftar formasi instansi"></nav>
      </div>
      <div class="grid" id="d-grid"></div>
      <nav class="pagination" id="d-pagination-bottom" aria-label="Halaman daftar formasi instansi" style="justify-content:center;margin-top:14px"></nav>`;
    const dPer = $("d-perpage");
    if (dPer) dPer.addEventListener("change", () => { detailPerPage = Number(dPer.value) || 12; detailPage = 1; renderDetailList(); });
    renderDetailList();
    detail.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }));
}
function initJadwal() {
  $("j-list").innerHTML = DATA.instansi.map((p) => `
    <article class="jadwal-item">
      <h3>${esc(p.instansi)} — ${esc(p.instansi_nama)}</h3>
      <p><strong>Pendaftaran:</strong> ${p.jadwal.length ? p.jadwal.map(esc).join("; ") : `<span class="null-note">${NULL_TEXT}</span>`}</p>
      <p><strong>Tahapan:</strong> ${p.tahapan.length ? p.tahapan.map(esc).join("; ") : `<span class="null-note">${NULL_TEXT}</span>`}</p>
      <p><strong>Tes yang dilalui:</strong> ${(p.tes || []).length ? p.tes.map((t) => `<span class="chip chip-tes">${esc(t)}</span>`).join(" ") : `<span class="null-note">${NULL_TEXT}</span>`}</p>
    </article>`).join("");
}

/* ---------------- Init halaman baru ---------------- */
if (["kelayakan", "banding"].includes(PAGE_NAME)) {
  loadRingkas()
    .then((json) => { DATA = json; ({ kelayakan: initKelayakan, banding: initBanding })[PAGE_NAME](); })
    .catch(() => {});
}
if (PAGE_NAME === "statistik") {
  Promise.all([
    loadRingkas(),
    fetch("data/pelamar.json").then((r) => r.json()).catch(() => null),
    fetch("data/pelamar-riwayat.json").then((r) => r.json()).catch(() => null),
  ]).then(([ringkas, pel, riw]) => {
    DATA = { ...ringkas, pelamar: pel, pelamarRiwayat: riw };
    initStatistik();
  }).catch(() => {});
}
if (["instansi", "jadwal"].includes(PAGE_NAME)) {
  Promise.all([
    loadRingkas(),
    fetch("data/instansi.json").then((r) => r.json()),
    fetch("data/pelamar.json").then((r) => r.json()).catch(() => null),
  ]).then(([ringkas, inst, pel]) => {
    DATA = { ...ringkas, instansi: inst.instansi, pelamar: pel };
    if (pel && Array.isArray(pel.instansi)) {
      const byCode = new Map(pel.instansi.map((x) => [x.instansi, x]));
      DATA.instansi.forEach((p) => { const m = byCode.get(p.instansi); if (m) { p.pelamar = m.pelamar; p.submit = m.submit; } });
    }
    PAGE_NAME === "instansi" ? initInstansi() : initJadwal();
  }).catch(() => {});
}

/* Penghitung pengunjung kedua situs (Ruang Formasi CPNS + Ruang CPNS tryout).
   Kunjungan dicatat sekali per hari per perangkat; angka tampil di footer. */
(function () {
  var API = "https://cpns-tryout-api.ulissleksmart.workers.dev";
  try {
    var day = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem("rfc_visit_day") !== day) {
      localStorage.setItem("rfc_visit_day", day);
      fetch(API + "/api/v1/stats/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site: "portal" }) }).catch(function () {});
    }
  } catch (e) {}
  fetch(API + "/api/v1/stats/visits")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      var v = d && d.data; if (!v) return;
      var foot = document.querySelector("footer.footer") || document.querySelector("footer");
      if (!foot) return;
      var el = document.createElement("div");
      el.className = "visit-counts";
      el.style.cssText = "margin-top:6px;font-size:12px;opacity:.75";
      el.textContent = "Pengunjung: " + Number(v.portal || 0).toLocaleString("id-ID");
      foot.appendChild(el);
    })
    .catch(function () {});
})();
