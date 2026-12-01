// Mikasa Ackerman — chat AI portal Ruang Formasi CPNS (halaman khusus chat.html).
// Cara kerja: pertanyaan dicocokkan dulu ke data JSON portal di browser,
// hanya entri yang cocok dikirim sebagai konteks ke Worker
// (https://mikasa-ackerman-chat.ulissleksmart.workers.dev). Jawaban dirangkum
// Workers AI dari konteks itu saja. Batas 10 pertanyaan/hari ditegakkan
// server-side oleh Worker; meteran di sini hanya tampilan.
(function () {
  "use strict";

  var WORKER_URL = "https://mikasa-ackerman-chat.ulissleksmart.workers.dev";
  var MAX_QUESTION_CHARS = 500;
  var MAX_CONTEXT_ENTRIES = 8;
  var DAILY_LIMIT = 10;

  // ---------- pencocokan konteks (cermin logika worker.js) ----------

  // Kata umum dalam pertanyaan (bukan kata kunci pencocokan) — bila ikut
  // dihitung, skor jadi bias ke entri yang kebetulan mengandung kata itu
  // (mis. "ada" cocok dengan "Badan" di nama instansi) sehingga entri dari
  // instansi yang salah bisa mengalahkan instansi yang ditanya.
  var STOPWORDS = {
    ada: 1, apa: 1, saja: 1, yang: 1, di: 1, ke: 1, dari: 1, untuk: 1,
    saya: 1, aku: 1, anda: 1, kamu: 1, jabatan: 1, formasi: 1, mana: 1,
    berapa: 1, bagaimana: 1, apakah: 1, tolong: 1, bisa: 1, adalah: 1,
    itu: 1, ini: 1, dan: 1, atau: 1, dengan: 1, pada: 1, dalam: 1,
    mau: 1, ingin: 1, cari: 1, tentang: 1, daftar: 1, semua: 1, juga: 1,
    sudah: 1, belum: 1, masih: 1, kah: 1, pun: 1, sih: 1, dong: 1, ya: 1,
    tidak: 1, bukan: 1, mohon: 1, seperti: 1, contoh: 1, rekomendasikan: 1,
    rekomendasi: 1, cocok: 1, baik: 1, saja: 1,
  };

  function tokenize(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(function (w) { return w.length >= 3 && !STOPWORDS[w]; });
  }

  var ALIAS_TOKENS = {
    kemenimipas: ["imigrasi", "pemasyarakatan"],
    imipas: ["imigrasi", "pemasyarakatan"],
    kemenag: ["agama"],
    bkkbn: ["kependudukan", "keluarga", "berencana"],
    bps: ["statistik"],
    bpkp: ["pengawasan", "keuangan", "pembangunan"],
    kemlu: ["luar", "negeri"],
    kehutanan: ["kehutanan", "hutan"],
    kementan: ["pertanian"],
    pertanian: ["pertanian"],
    polri: ["kepolisian"],
    kepolisian: ["kepolisian"],
    kejaksaan: ["kejaksaan"],
    kemenkum: ["hukum"],
    kemenkumham: ["hukum"],
    koperasi: ["koperasi"],
    kemenkop: ["koperasi"],
    ham: ["hak", "asasi", "manusia"],
    mahkamah: ["mahkamah", "agung"],
    bgn: ["gizi"],
    gizi: ["gizi"],
    bssn: ["siber", "sandi"],
    siber: ["siber", "sandi"],
    kkp: ["kelautan", "perikanan"],
    kelautan: ["kelautan", "perikanan"],
    keuangan: ["keuangan"],
    kemenkeu: ["keuangan"],
  };

  function scoreEntry(entry, tokens, aliasTokens) {
    var instansi = ((entry.instansi_nama || "") + " " + (entry.instansi || "")).toLowerCase();
    var jabatan = (entry.jabatan || "").toLowerCase();
    var kualifikasi = Array.isArray(entry.kualifikasi_pendidikan)
      ? entry.kualifikasi_pendidikan.join(" ").toLowerCase()
      : (entry.kualifikasi_pendidikan || "").toLowerCase();
    var jenjang = Array.isArray(entry.jenjang) ? entry.jenjang.join(" ").toLowerCase() : "";
    var score = 0;
    var i, t;
    for (i = 0; i < tokens.length; i++) {
      t = tokens[i];
      if (instansi.indexOf(t) !== -1) score += 5;
      if (jabatan.indexOf(t) !== -1) score += 3;
      if (kualifikasi.indexOf(t) !== -1) score += 2;
      if (jenjang.indexOf(t) !== -1) score += 1;
    }
    for (i = 0; i < aliasTokens.length; i++) {
      if (instansi.indexOf(aliasTokens[i]) !== -1) score += 5;
    }
    return score;
  }

  function matchEntries(question, entries) {
    var tokens = tokenize(question).filter(function (v, i, a) { return a.indexOf(v) === i; });
    if (!tokens.length) return [];
    var aliasTokens = [];
    tokens.forEach(function (t) {
      var extra = ALIAS_TOKENS[t];
      if (extra) extra.forEach(function (e) {
        if (aliasTokens.indexOf(e) === -1 && tokens.indexOf(e) === -1) aliasTokens.push(e);
      });
    });
    return entries
      .map(function (e) { return { entry: e, score: scoreEntry(e, tokens, aliasTokens) }; })
      .filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, MAX_CONTEXT_ENTRIES)
      .map(function (x) { return x.entry; });
  }

  function matchAggregate(question, entries) {
    var q = question.toLowerCase();
    function has() {
      for (var i = 0; i < arguments.length; i++) if (q.indexOf(arguments[i]) !== -1) return true;
      return false;
    }
    if (has("gaji") && has("tertinggi", "terbesar", "paling tinggi", "paling besar")) {
      return entries.filter(function (e) { return e.gaji_max; })
        .sort(function (a, b) { return (b.gaji_max || 0) - (a.gaji_max || 0); })
        .slice(0, 3);
    }
    if (has("kuota") && has("terbesar", "terbanyak", "tertinggi", "paling besar")) {
      return entries.filter(function (e) { return e.kuota_total; })
        .sort(function (a, b) { return (b.kuota_total || 0) - (a.kuota_total || 0); })
        .slice(0, 3);
    }
    return null;
  }

  // ---------- render jawaban (aman: escape dulu, baru linkify) ----------

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function renderAnswer(text) {
    var html = escapeHtml(text);
    // [teks](url)
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, function (m, t, u) {
      return '<a href="' + u + '" target="_blank" rel="noopener">' + t + "</a>";
    });
    // <url>
    html = html.replace(/&lt;(https?:\/\/[^&]+)&gt;/g, function (m, u) {
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>";
    });
    // URL telanjang
    html = html.replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, function (m, pre, u) {
      return pre + '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>";
    });
    // **tebal**
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // baris "- " menjadi daftar
    var lines = html.split("\n");
    var out = [];
    var inList = false;
    lines.forEach(function (line) {
      var item = line.match(/^\s*-\s+(.*)$/);
      if (item) {
        if (!inList) { out.push("<ul>"); inList = true; }
        out.push("<li>" + item[1] + "</li>");
      } else {
        if (inList) { out.push("</ul>"); inList = false; }
        if (line.trim()) out.push("<p>" + line + "</p>");
      }
    });
    if (inList) out.push("</ul>");
    return out.join("");
  }

  // ---------- UI ----------

  var state = {
    entries: null,
    loadingData: null,
    remaining: DAILY_LIMIT,
    busy: false,
    open: false,
  };

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function loadRemaining() {
    try {
      var raw = localStorage.getItem("mikasa-remaining");
      if (!raw) return DAILY_LIMIT;
      var obj = JSON.parse(raw);
      return obj.date === todayKey() ? obj.remaining : DAILY_LIMIT;
    } catch (e) { return DAILY_LIMIT; }
  }

  function saveRemaining(n) {
    state.remaining = n;
    try { localStorage.setItem("mikasa-remaining", JSON.stringify({ date: todayKey(), remaining: n })); } catch (e) {}
    updateMeter();
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  var root, panel, messagesEl, inputEl, sendBtn, meterEl, chipsEl;

  function buildUI() {
    // Halaman khusus chat (chat.html): tampil penuh di #mikasa-page.
    // Di halaman lain tidak ada chat mengambang lagi — buka lewat tautan "Chat Mikasa".
    var pageHost = document.getElementById("mikasa-page");
    if (!pageHost) return;
    root = pageHost;
    root.classList.add("mikasa-chat");

    panel = el("div", "mikasa-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Chat Mikasa Ackerman");

    var header = el("div", "mikasa-header");
    var avatar = document.createElement("img");
    avatar.src = "assets/guide.webp";
    avatar.alt = "Mikasa Ackerman";
    avatar.className = "mikasa-avatar";
    avatar.width = 44; avatar.height = 44;
    header.appendChild(avatar);
    var headText = el("div", "mikasa-head-text");
    headText.appendChild(el("strong", "mikasa-name", "Mikasa Ackerman"));
    headText.appendChild(el("span", "mikasa-sub", "Pemandu — tanya formasi CPNS 2026"));
    header.appendChild(headText);
    var closeBtn = el("button", "mikasa-close", "×");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Tutup chat");
    closeBtn.addEventListener("click", togglePanel);
    header.appendChild(closeBtn);
    panel.appendChild(header);

    meterEl = el("div", "mikasa-meter");
    panel.appendChild(meterEl);

    messagesEl = el("div", "mikasa-messages");
    messagesEl.setAttribute("aria-live", "polite");
    panel.appendChild(messagesEl);

    chipsEl = el("div", "mikasa-chips");
    [
      "Di Kemenimipas ada jabatan apa saja?",
      "Syarat Pengaman Pemasyarakatan Pemula?",
      "Formasi untuk lulusan Statistika?",
      "Jabatan dengan gaji tertinggi?",
    ].forEach(function (q) {
      var chip = el("button", "mikasa-chip", q);
      chip.type = "button";
      chip.addEventListener("click", function () { sendQuestion(q); });
      chipsEl.appendChild(chip);
    });
    panel.appendChild(chipsEl);

    var form = el("form", "mikasa-form");
    form.addEventListener("submit", function (ev) { ev.preventDefault(); sendQuestion(inputEl.value); });
    inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.className = "mikasa-input";
    inputEl.placeholder = "Tanya Mikasa tentang formasi CPNS…";
    inputEl.maxLength = MAX_QUESTION_CHARS;
    inputEl.setAttribute("aria-label", "Pertanyaan untuk Mikasa Ackerman");
    inputEl.autocomplete = "off";
    sendBtn = el("button", "mikasa-send", "Kirim");
    sendBtn.type = "submit";
    form.appendChild(inputEl);
    form.appendChild(sendBtn);
    panel.appendChild(form);

    panel.appendChild(el("p", "mikasa-note",
      "Gratis, maks 10 pertanyaan/hari. Jawaban hanya dari data portal — bila tidak ada di data, Mikasa akan bilang begitu."));
    root.appendChild(panel);

    state.open = true;
    state.remaining = loadRemaining();
    updateMeter();
    addMessage("mikasa", "Halo! Aku <strong>Mikasa Ackerman</strong>, pemandumu di sini. Tanya saja — misalnya jabatan di suatu kementerian, syarat suatu jabatan, atau formasi yang cocok untuk jurusanmu. Jawabanku hanya dari data portal ini.");
    ensureData();
  }

  function updateMeter() {
    if (!meterEl) return;
    meterEl.textContent = state.remaining > 0
      ? "Sisa " + state.remaining + " dari 10 pertanyaan gratis hari ini"
      : "Kuota 10 pertanyaan hari ini sudah habis — coba lagi besok.";
    var disabled = state.remaining <= 0;
    if (inputEl) inputEl.disabled = disabled;
    if (sendBtn) sendBtn.disabled = disabled;
  }

  function togglePanel() {
    state.open = !state.open;
    panel.hidden = !state.open;
    var fab = root.querySelector(".mikasa-fab");
    if (fab) fab.setAttribute("aria-expanded", String(state.open));
    if (state.open) {
      ensureData();
      inputEl.focus();
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
  }

  function addMessage(who, html) {
    var row = el("div", "mikasa-msg mikasa-msg-" + who);
    if (who === "mikasa") {
      var av = document.createElement("img");
      av.src = "assets/guide.webp";
      av.alt = "";
      av.className = "mikasa-msg-avatar";
      av.width = 32; av.height = 32;
      row.appendChild(av);
    }
    var bubble = el("div", "mikasa-bubble");
    bubble.innerHTML = html;
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  function ensureData() {
    if (state.entries) return Promise.resolve(state.entries);
    if (state.loadingData) return state.loadingData;
    var p;
    if (typeof loadRingkas === "function") {
      p = loadRingkas();
    } else {
      // cadangan bila app.js belum termuat: muat kedua bagian langsung
      p = Promise.all([
        fetch("data/ringkas-1.json").then(function (r) { if (!r.ok) throw new Error("ringkas-1"); return r.json(); }),
        fetch("data/ringkas-2.json").then(function (r) { if (!r.ok) throw new Error("ringkas-2"); return r.json(); }),
      ]).then(function (parts) {
        var out = { meta: parts[0].meta, files: parts[0].files, formasi: [] };
        parts.forEach(function (part) {
          var shared = part.shared || {};
          (part.formasi || []).forEach(function (f) {
            var g = f.s && shared[f.s];
            if (g) { for (var k in g) if (!(k in f)) f[k] = g[k]; delete f.s; }
            out.formasi.push(f);
          });
        });
        return out;
      });
    }
    state.loadingData = p.then(function (d) {
      state.entries = d.formasi || [];
      return state.entries;
    }).catch(function (err) {
      // Jangan cache kegagalan sebagai data kosong — pertanyaan berikut
      // akan mengunduh ulang datanya (penting di koneksi HP yang putus-nyambung).
      state.loadingData = null;
      throw err;
    });
    return state.loadingData;
  }

  function matchContext(question, entries) {
    if (!entries.length) return [];
    var agg = matchAggregate(question, entries);
    if (agg) return agg;
    return matchEntries(question, entries);
  }

  function finishSend() {
    state.busy = false;
    if (state.remaining > 0) { inputEl.disabled = false; sendBtn.disabled = false; }
    inputEl.focus();
  }

  function attemptSend(question, typing, attempt) {
    ensureData().then(function (entries) {
      var context = matchContext(question, entries);
      return fetch(WORKER_URL + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question, context: context }),
      }).then(function (res) { return res.json().then(function (body) { return { status: res.status, body: body }; }); });
    }).then(function (out) {
      typing.remove();
      var body = out.body || {};
      if (out.status === 200 && body.answer) {
        addMessage("mikasa", renderAnswer(body.answer));
        if (typeof body.remaining === "number") saveRemaining(body.remaining);
      } else if (out.status === 429) {
        saveRemaining(0);
        addMessage("mikasa", escapeHtml(body.error || "Maaf, kuota 10 pertanyaan hari ini sudah habis. Coba lagi besok, ya."));
      } else {
        addMessage("mikasa", escapeHtml(body.error || "Maaf, Mikasa sedang tidak bisa menjawab. Coba lagi sebentar lagi, ya."));
        if (typeof body.remaining === "number") saveRemaining(body.remaining);
      }
      finishSend();
    }).catch(function () {
      if (attempt < 1) {
        // Koneksi sempat putus (umum di data HP) — coba sekali lagi otomatis.
        setTimeout(function () { attemptSend(question, typing, attempt + 1); }, 1500);
      } else {
        typing.remove();
        addMessage("mikasa", "Maaf, koneksi ke Mikasa terputus. Periksa internetmu lalu coba lagi, ya.");
        finishSend();
      }
    });
  }

  function sendQuestion(raw) {
    var question = (raw || "").trim();
    if (!question || state.busy) return;
    if (state.remaining <= 0) { updateMeter(); return; }
    if (question.length > MAX_QUESTION_CHARS) {
      addMessage("mikasa", "Maaf, pertanyaanmu terlalu panjang (maks " + MAX_QUESTION_CHARS + " karakter). Coba persingkat, ya.");
      return;
    }
    state.busy = true;
    inputEl.value = "";
    inputEl.disabled = true;
    sendBtn.disabled = true;
    addMessage("user", escapeHtml(question));
    var typing = addMessage("mikasa", '<span class="mikasa-typing"><span></span><span></span><span></span></span>');
    attemptSend(question, typing, 0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildUI);
  } else {
    buildUI();
  }
})();
