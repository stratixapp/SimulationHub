/* =========================================================================
   DOT ECOSYSTEM - SETTINGS (v58)
   Appearance (theme, accent colour, text size, density, reduced motion), dashboard options, profile extras (avatar colour,
   job title), password strength, exam and certificate summary, data and backup (export / restore / storage use / progress
   report PDF), shortcuts, help and about. Device preferences live in skelora_prefs_v1 (this computer only); everything else
   reads the account's own data.
   ========================================================================= */
(function (g) {
  "use strict";
  const PREFS_KEY = "skelora_prefs_v1", THEME_KEY = "skelora_theme_v1", TAB_KEY = "skelora_settings_tab_v1", VERSION = "v58";
  const DEFAULTS = { accent: "blue", density: "comfortable", text: 100, reduceMotion: false,
    showTicker: true, showHeroRing: true, showExamCard: true, showCertBanner: true, showOffice: true, avatars: {} };
  const ACCENTS = { blue: "#1F6FEB", teal: "#0E8074", purple: "#6D4AE0", orange: "#E0701A", rose: "#D6336C" };
  const AVATARS = ["#1F6FEB", "#0E8074", "#6D4AE0", "#E0701A", "#D6336C", "#0B2A4A"];
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  const $ = function (id) { return document.getElementById(id); };
  const toast = function (m) { if (typeof showToast === "function") showToast(m); };
  const user = function () { return (typeof CURRENT_USER !== "undefined" && CURRENT_USER) || { id: null, name: "Student", email: "", role: "student" }; };

  /* ---------------- preferences ---------------- */
  function load() {
    try { const j = JSON.parse(localStorage.getItem(PREFS_KEY)); if (j && typeof j === "object") return Object.assign({}, DEFAULTS, j, { avatars: Object.assign({}, j.avatars || {}) }); } catch (e) { /* defaults */ }
    return Object.assign({}, DEFAULTS, { avatars: {} });
  }
  function save(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) { /* storage blocked */ } }
  function themeMode() { try { const t = localStorage.getItem(THEME_KEY); return t === "dark" || t === "system" ? t : "light"; } catch (e) { return "light"; } }
  function applyTheme(mode) {
    const dark = mode === "dark" || (mode === "system" && g.matchMedia && g.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
    if (typeof skApplyThemeIcons === "function") skApplyThemeIcons();
  }
  function applyAvatar(p) {
    const el = $("userAvatar"), u = user();
    if (!el) return;
    const c = u.id && (p || load()).avatars[u.id];
    el.style.background = c || "";
    el.style.color = c ? "#fff" : "";
  }
  function apply(p) {
    p = p || load();
    const h = document.documentElement;
    h.setAttribute("data-accent", p.accent); h.setAttribute("data-density", p.density);
    h.classList.toggle("reduce-motion", !!p.reduceMotion);
    ["Ticker", "HeroRing", "ExamCard", "CertBanner", "Office"].forEach(function (k) { h.classList.toggle("hide-" + k.toLowerCase(), p["show" + k] === false); });
    const main = document.querySelector(".main");
    if (main) main.style.zoom = (p.text && p.text !== 100) ? String(p.text / 100) : "";
    applyAvatar(p);
  }
  function setPref(key, val) { const p = load(); p[key] = val; save(p); apply(p); return p; }

  /* ---------------- small UI helpers ---------------- */
  function sw(key, label, desc, p) {
    return '<label class="st-row"><span class="st-row-t"><b>' + esc(label) + '</b><small>' + esc(desc) + '</small></span><span class="st-switch"><input type="checkbox" data-st-pref="' + key + '"' + (p[key] !== false && p[key] ? ' checked' : '') + '><i></i></span></label>';
  }
  function seg(name, opts, cur) {
    return '<div class="st-seg" role="group">' + opts.map(function (o) { return '<button type="button" class="' + (String(cur) === String(o[0]) ? 'on' : '') + '" data-st-set="' + name + ':' + o[0] + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>';
  }
  function panel(title, sub, body, extra) { return '<div class="panel st-panel"' + (extra || '') + '><div class="panel-head"><h2>' + esc(title) + '</h2>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div><div class="panel-body">' + body + '</div></div>'; }
  function fmtDur(ms) { ms = Math.round((ms || 0) / 1000); const m = Math.floor(ms / 60), s = ms % 60; return m + ' min ' + String(s).padStart(2, '0') + ' s'; }
  function fmtDate(d) { try { return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return ""; } }
  function fmtBytes(n) { return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB"; }

  /* ---------------- sections ---------------- */
  function renderAppearance() {
    const p = load(), t = themeMode();
    const th = [["light", "Light", "☀"], ["dark", "Dark", "☾"], ["system", "Match my computer", "◐"]].map(function (o) {
      return '<button type="button" class="st-theme ' + o[0] + (t === o[0] ? ' on' : '') + '" data-st-set="theme:' + o[0] + '"><span class="st-th-prev"><i></i><i></i><i></i></span><b>' + o[2] + ' ' + o[1] + '</b></button>';
    }).join('');
    const ac = Object.keys(ACCENTS).map(function (k) { return '<button type="button" class="st-accent' + (p.accent === k ? ' on' : '') + '" style="--c:' + ACCENTS[k] + '" data-st-set="accent:' + k + '" aria-label="' + k + ' accent" title="' + k + '"></button>'; }).join('');
    $("stAppearance").innerHTML =
      panel("Theme", "Light, dark, or follow your computer's setting", '<div class="st-themes">' + th + '</div>') +
      panel("Accent colour", "Colours the main buttons, the exam card and highlights", '<div class="st-accents">' + ac + '</div>') +
      panel("Reading and layout", "Make the simulator comfortable for your screen",
        '<div class="st-row"><span class="st-row-t"><b>Text size</b><small>Applies to the page content</small></span>' + seg("text", [[92, "Small"], [100, "Default"], [110, "Large"], [120, "Extra large"]], p.text) + '</div>' +
        '<div class="st-row"><span class="st-row-t"><b>Layout density</b><small>Compact fits more on one screen</small></span>' + seg("density", [["comfortable", "Comfortable"], ["compact", "Compact"]], p.density) + '</div>' +
        sw("reduceMotion", "Reduce motion", "Stops the scrolling welcome line, count-up numbers and other animations", p)) +
      '<div class="st-actions"><button type="button" class="st-btn alt" data-st-act="resetAppearance">Reset appearance to default</button></div>';
  }

  function renderDashboardPrefs() {
    const p = load();
    $("stDashboard").innerHTML = panel("Dashboard", "Choose what you see on the Dashboard Overview",
      sw("showTicker", "Scrolling welcome line", "The moving WELCOME message at the top of the dashboard", p) +
      sw("showHeroRing", "Completion ring", "The progress circle in the Dashboard Overview banner", p) +
      sw("showExamCard", "Certification Exams card", "The exam progress card with the start / resume button", p) +
      sw("showCertBanner", "Certificate progress banner", "The Certificate of Completion progress box", p) +
      sw("showOffice", "Office hours badge", "The Office Open / Closed badge in the top bar", p)) +
      '<div class="st-note">The Dashboard always opens first when you start the simulator.</div>';
  }

  function renderProfileExtra() {
    const u = user(), p = load(), cur = u.id ? p.avatars[u.id] : null;
    const sw2 = AVATARS.map(function (c) { return '<button type="button" class="st-av' + (cur === c ? ' on' : '') + '" style="background:' + c + '" data-st-set="avatar:' + c + '" aria-label="Avatar colour ' + c + '"></button>'; }).join('') +
      '<button type="button" class="st-av auto' + (!cur ? ' on' : '') + '" data-st-set="avatar:" aria-label="Default avatar colour" title="Default">A</button>';
    $("stProfileExtra").innerHTML =
      panel("Avatar and job title", "How you appear in the top bar", '<div class="st-avatars">' + sw2 + '</div>' +
        '<div class="st-field"><label for="stPosition">Job title / position</label><input id="stPosition" type="text" maxlength="60" value="' + esc(u.position || "") + '" placeholder="e.g. Customs Clearance Executive"' + (u.id ? '' : ' disabled') + '></div>' +
        '<div class="st-actions" style="margin-top:12px"><button type="button" class="st-btn" data-st-act="savePosition"' + (u.id ? '' : ' disabled') + '>Save job title</button></div>') +
      panel("Account details", "", '<dl class="st-dl"><dt>Student ID</dt><dd>' + esc(u.email || "—") + '</dd><dt>Role</dt><dd>' + (u.role === "faculty" ? "Faculty" : "Student") + '</dd><dt>Account created</dt><dd>' + esc(u.createdAt ? fmtDate(u.createdAt) : "—") + '</dd><dt>Name on certificates</dt><dd><b>' + esc(u.name || "") + '</b></dd></dl>' +
        '<div class="st-note">Your certificates use the Full Name above, so check the spelling before your last exam.</div>');
    applyAvatar();
  }

  function strength(pw) {
    let s = 0; if (pw.length >= 6) s++; if (pw.length >= 10) s++; if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(4, Math.max(pw ? 1 : 0, s - (pw.length < 6 ? 1 : 0)));
  }
  function renderSecurityExtra() {
    const inp = $("newPassInput");
    if (inp && !$("stPwMeter")) {
      const m = document.createElement("div"); m.id = "stPwMeter"; m.className = "st-meter"; m.innerHTML = "<i></i><i></i><i></i><i></i><span></span>";
      inp.insertAdjacentElement("afterend", m);
      inp.addEventListener("input", function () {
        const s = strength(inp.value), lab = ["", "Weak", "Fair", "Good", "Strong"][s];
        m.setAttribute("data-s", String(s)); m.querySelector("span").textContent = inp.value ? lab : "";
      });
    }
    $("stSecurityExtra").innerHTML = panel("This computer", "You are signed in on this computer only",
      '<p class="st-p">Sign out when you finish, especially on a shared lab computer. Your work stays saved on this computer.</p><div class="st-actions"><button type="button" class="st-btn alt" data-st-act="signOut">Sign out</button></div>');
  }

  function renderExams() {
    const el = $("stExams"); if (!el) return;
    if (!g.SkExam || !g.SkExam.report) { el.innerHTML = panel("Exams", "", '<p class="st-p">The exam module did not load.</p>'); return; }
    const r = g.SkExam.report(user()); let done = 0, sum = 0;
    const rows = r.exams.map(function (e) {
      if (e.status === "completed") { done++; sum += e.pct; }
      const st = e.status === "completed" ? '<span class="st-pill ok">Completed</span>' : e.status === "in_progress" ? '<span class="st-pill warn">In progress</span>' : '<span class="st-pill">Not started</span>';
      return '<tr><td>Exam ' + e.n + ' <small>(' + esc(e.level) + ')</small></td><td>' + st + '</td><td>' + (e.marks === null ? "—" : e.marks + " / " + e.max) + '</td><td>' + (e.pct === null ? "—" : e.pct + "%") + '</td><td>' + (e.completedAt ? fmtDate(e.completedAt) : "—") + '</td></tr>';
    }).join('');
    const avg = done === 5 ? Math.round(sum / 5 * 100) / 100 : null;
    el.innerHTML = panel("Certification exams", done + " of 5 completed" + (avg !== null ? " · average " + avg + "%" : ""),
      '<div class="table-wrap"><table class="st-table"><thead><tr><th>Exam</th><th>Status</th><th>Marks</th><th>Score</th><th>Date</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="st-actions" style="margin-top:14px"><button type="button" class="st-btn" data-st-act="openExams">' + (done === 5 ? "Open exams" : done || r.exams.some(function (e) { return e.status === "in_progress"; }) ? "Continue exams" : "Start the exams") + '</button></div>') +
      panel("Your certificate", r.cert ? "Issued on " + fmtDate(r.cert.issuedAt) + " · certificate no. " + r.cert.no : "Complete all 5 exams to receive it",
        r.cert ? '<p class="st-p">Average score on the certificate: <b>' + r.cert.avg + '%</b>, in the name <b>' + esc(user().name || "") + '</b>.</p><div class="st-actions"><button type="button" class="st-btn" data-st-act="certPdf">⬇ Download PDF</button><button type="button" class="st-btn alt" data-st-act="certPng">⬇ Download image</button></div>'
               : '<p class="st-p">Your certificate appears here as soon as the fifth exam is submitted. The exam clock only runs while an exam is open on screen.</p>');
  }

  /* ---------------- data and backup ---------------- */
  function accountEntries() {
    const u = user(), tokens = [u.id, (u.email || "").toLowerCase()].filter(Boolean).map(function (t) { return String(t).toLowerCase(); }), out = {};
    if (!tokens.length) return out;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), kl = k.toLowerCase();
      if (tokens.some(function (t) { return kl.indexOf(t) >= 0; })) out[k] = localStorage.getItem(k);
    }
    return out;
  }
  function siteBytes() { let b = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); b += (k.length + (localStorage.getItem(k) || "").length) * 2; } return b; }
  function usage() { const e = accountEntries(); let b = 0; Object.keys(e).forEach(function (k) { b += (k.length + (e[k] || "").length) * 2; }); return { items: Object.keys(e).length, bytes: b }; }
  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime || "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function backupName(tag) { const u = user(); return "DotEcosystem-backup-" + (u.email || "guest").replace(/[^A-Za-z0-9]+/g, "-") + "-" + new Date().toISOString().slice(0, 10) + (tag ? "-" + tag : "") + ".json"; }
  function exportBackup(tag) {
    const u = user(); if (!u.id) { toast("Guest sessions have nothing to back up."); return false; }
    const items = accountEntries();
    download(backupName(tag), JSON.stringify({ format: "skelora-backup-v1", app: "Dot Ecosystem Logistics Simulator", createdAt: new Date().toISOString(), account: { id: u.id, email: u.email, name: u.name }, items: items }, null, 1));
    return Object.keys(items).length;
  }
  function importBackup(file) {
    const u = user(), msg = $("stBackupMsg");
    const say = function (t, bad) { if (msg) { msg.textContent = t; msg.style.color = bad ? "var(--red)" : "var(--green)"; msg.style.display = "block"; } };
    if (!u.id) { say("Guest sessions cannot restore a backup.", true); return; }
    const rd = new FileReader();
    rd.onerror = function () { say("Could not read that file.", true); };
    rd.onload = function () {
      let b; try { b = JSON.parse(rd.result); } catch (e) { say("That file is not a Dot Ecosystem backup (it could not be read).", true); return; }
      if (!b || b.format !== "skelora-backup-v1" || !b.items || typeof b.items !== "object" || !b.account) { say("That file is not a Dot Ecosystem backup.", true); return; }
      if (String(b.account.email || "").toLowerCase() !== String(u.email || "").toLowerCase()) { say("This backup belongs to Student ID " + (b.account.email || "?") + ". Sign in with that ID to restore it.", true); return; }
      const n = Object.keys(b.items).length;
      if (!n) { say("The backup is empty.", true); return; }
      if (!confirm("Restore " + n + " saved items from the backup made on " + fmtDate(b.createdAt) + "?\n\nThis replaces the matching work on this computer. A safety copy of what is here now will download first.")) { say("Nothing was changed.", false); return; }
      exportBackup("before-restore");
      const oldId = b.account.id, newId = u.id;
      try {
        Object.keys(b.items).forEach(function (k) {
          let nk = k, nv = b.items[k];
          if (oldId && newId && oldId !== newId) { nk = k.split(oldId).join(newId); if (typeof nv === "string") nv = nv.split(oldId).join(newId); }
          localStorage.setItem(nk, nv);
        });
      } catch (e) { say("Restore stopped part-way: " + e.message, true); return; }
      say("Restored " + n + " items. Reloading…", false);
      setTimeout(function () { g.location.reload(); }, 900);
    };
    rd.readAsText(file);
  }

  function progressReport() {
    const J = g.jspdf && g.jspdf.jsPDF; if (!J) { toast("The PDF library did not load."); return; }
    const u = user(), doc = new J({ unit: "mm", format: "a4" }), W = 210, today = fmtDate(new Date());
    let y = 0;
    const ensure = function (h) { if (y + h > 280) { doc.addPage(); y = 20; } };
    const head = function (t) { ensure(14); y += 4; doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(11, 42, 74); doc.text(t, 15, y); doc.setDrawColor(207, 220, 240); doc.line(15, y + 1.8, W - 15, y + 1.8); y += 8; };
    const row = function (cells, widths, bold) {
      ensure(7); doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(9.5); doc.setTextColor(bold ? 11 : 40, bold ? 42 : 50, bold ? 74 : 60);
      let x = 15; cells.forEach(function (c, i) { doc.text(String(c == null ? "" : c).slice(0, Math.floor(widths[i] / 1.9)), x, y); x += widths[i]; }); y += 6;
    };
    doc.setFillColor(11, 42, 74); doc.rect(0, 0, W, 34, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(19); doc.text("My Progress Report", 15, 16);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text("Dot Ecosystem Logistics Simulator", 15, 24); doc.text("Generated " + today, W - 15, 24, { align: "right" });
    y = 40;
    doc.setTextColor(40, 50, 60); doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text(u.name || "Student", 15, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.text("Student ID " + (u.email || "-") + "  |  " + (u.role === "faculty" ? "Faculty" : "Student") + (u.position ? "  |  " + u.position : ""), 15, y + 6); y += 10;
    const st = (typeof myStats !== "undefined") ? myStats : { completed: 0, inProgress: 0, notStarted: 0, total: 0, pct: 0 };
    head("Exercise progress");
    row(["Completed", "In progress", "Not started", "Total", "Completion"], [38, 38, 38, 30, 36], true);
    row([st.completed, st.inProgress, st.notStarted, st.total, st.pct + "%"], [38, 38, 38, 30, 36]);
    head("Certification exams");
    row(["Exam", "Status", "Marks", "Score", "Date"], [36, 34, 36, 28, 46], true);
    let sum = 0, done = 0;
    (g.SkExam ? g.SkExam.report(u).exams : []).forEach(function (e) {
      if (e.status === "completed") { done++; sum += e.pct; }
      row(["Exam " + e.n + " (" + e.level + ")", e.status === "completed" ? "Completed" : e.status === "in_progress" ? "In progress" : "Not started", e.marks === null ? "-" : e.marks + " / " + e.max, e.pct === null ? "-" : e.pct + "%", e.completedAt ? fmtDate(e.completedAt) : "-"], [36, 34, 36, 28, 46]);
    });
    if (done === 5) row(["Average of 5 exams", "", "", (Math.round(sum / 5 * 100) / 100) + "%", ""], [36, 34, 36, 28, 46], true);
    let hist = []; try { hist = (typeof skGetJobHistory === "function" && u.id) ? skGetJobHistory(u.id) : []; } catch (e) { hist = []; }
    head("Shipment lots (" + hist.length + ")");
    if (!hist.length) { doc.setFont("helvetica", "italic"); doc.setFontSize(9.5); doc.setTextColor(110, 120, 135); doc.text("No shipment lot has been finished yet.", 15, y); y += 6; }
    else {
      row(["Lot", "Mode", "Route", "Documents", "Time", "Finished"], [30, 28, 52, 22, 22, 26], true);
      hist.slice(-25).reverse().forEach(function (h) {
        const f = h.fields || {}, sm = h.summary || {};
        row([h.jobId || "-", f.mode || h.mode || "-", ((f.origin || "") + " to " + (f.destination || "")).trim(), (h.documentsCompleted != null ? h.documentsCompleted + "/" + h.documentsTotal : "-"), sm.workingSeconds ? Math.round(sm.workingSeconds / 60) + " min" : "-", h.finishedAt ? fmtDate(h.finishedAt) : "-"], [30, 28, 52, 22, 22, 26]);
      });
    }
    y += 6; ensure(10); doc.setFont("helvetica", "italic"); doc.setFontSize(8.5); doc.setTextColor(120, 130, 145);
    doc.text("Saved on this computer. This report is a summary, not an official transcript.", 15, y);
    doc.save("DotEcosystem-Progress-Report-" + (u.email || "student").replace(/[^A-Za-z0-9]+/g, "-") + ".pdf");
  }

  function renderData() {
    const u = usage();
    $("stData").innerHTML =
      panel("Your saved work", "Everything is stored in this browser on this computer",
        '<dl class="st-dl"><dt>Your saved items</dt><dd>' + u.items + '</dd><dt>Your space used</dt><dd>' + fmtBytes(u.bytes) + '</dd><dt>All data on this site</dt><dd>' + fmtBytes(siteBytes()) + ' <small style="color:var(--text-2)">(browsers keep roughly 5 MB per site)</small></dd></dl>' +
        '<div class="st-note">Clearing the browser data, or using another computer, means this work is not there. Make a backup file to keep it safe or move it.</div>') +
      panel("Backup and restore", "A plain file you keep: progress, shipment lots, exams and certificate",
        '<div class="st-actions"><button type="button" class="st-btn" data-st-act="backup">⬇ Download backup</button><button type="button" class="st-btn alt" data-st-act="restore">Restore from backup…</button><input type="file" id="stRestoreFile" accept=".json,application/json" hidden></div>' +
        '<div id="stBackupMsg" class="st-msg" style="display:none"></div>' +
        '<div class="st-note">To move to another computer: create the same Student ID there, sign in, then use Restore.</div>') +
      panel("Progress report", "A PDF summary for your faculty: exercises, exam marks and shipment lots",
        '<div class="st-actions"><button type="button" class="st-btn" data-st-act="report">⬇ Download progress report (PDF)</button></div>');
  }

  function renderHelp() {
    const kb = function (k) { return '<kbd>' + k + '</kbd>'; };
    $("stHelp").innerHTML =
      panel("Keyboard shortcuts", "",
        '<table class="st-table st-keys"><tbody>' +
        '<tr><td>' + kb("A") + kb("B") + kb("C") + kb("D") + ' or ' + kb("1") + '–' + kb("4") + '</td><td>Choose an answer in an exam</td></tr>' +
        '<tr><td>' + kb("←") + kb("→") + '</td><td>Previous / next question in an exam</td></tr>' +
        '<tr><td>' + kb("Esc") + '</td><td>Close an open menu</td></tr>' +
        '<tr><td>' + kb("Enter") + ' / ' + kb("Space") + '</td><td>Open the highlighted menu item or button</td></tr></tbody></table>') +
      panel("Quick answers", "",
        '<details class="st-faq"><summary>Why did my exam clock stop?</summary><p>The exam clock only runs while the exam is open on your screen. It pauses when you close the browser, switch to another tab, or open another page, and carries on from the same point when you resume.</p></details>' +
        '<details class="st-faq"><summary>Where is my work saved?</summary><p>In this browser on this computer. Use Data and Backup to download a backup file, which you can restore on another computer.</p></details>' +
        '<details class="st-faq"><summary>Why does ICEGATE ask for CAPITAL letters?</summary><p>Real ICEGATE accepts text in capitals only, so the filing screens show an error if small letters are typed.</p></details>' +
        '<details class="st-faq"><summary>How is the exam score worked out?</summary><p>+2 for each correct answer, −0.66 for each wrong answer, 0 for an unanswered question. Each exam is out of 100. The certificate shows the average of your five exams.</p></details>');
  }

  function renderDanger() {
    const u = user(), host = $("stDangerExtra"); if (!host) return;
    host.innerHTML = (u.role === "faculty" && u.id) ? panel("Reset my exam attempts", "Faculty only: clears the five exams and the exam certificate on this account", '<button type="button" id="stResetExams" class="st-btn danger">Reset exam attempts</button>') : "";
  }

  /* ---------------- tabs ---------------- */
  function showTab(name) {
    const tabs = document.querySelectorAll("#stTabs .st-tab"); let found = false;
    tabs.forEach(function (t) { const on = t.getAttribute("data-st-tab") === name; if (on) found = true; });
    if (!found) name = "profile";
    tabs.forEach(function (t) { const on = t.getAttribute("data-st-tab") === name; t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); });
    document.querySelectorAll("#settingsView .st-sec").forEach(function (s) { s.style.display = s.getAttribute("data-st-sec") === name ? "" : "none"; });
    try { sessionStorage.setItem(TAB_KEY, name); } catch (e) { /* ignore */ }
    if (name === "data" && $("stData")) renderData();          /* figures change as the student works: always show fresh ones */
    if (name === "exams" && $("stExams")) renderExams();
  }

  function render() {
    if (!$("stTabs")) return;
    renderAppearance(); renderDashboardPrefs(); renderProfileExtra(); renderSecurityExtra(); renderExams(); renderData(); renderHelp(); renderDanger();
    let t = "profile"; try { t = sessionStorage.getItem(TAB_KEY) || "profile"; } catch (e) { /* ignore */ }
    showTab(t);
  }

  /* ---------------- events (one delegated listener) ---------------- */
  function onClick(e) {
    const v = $("settingsView"); if (!v || !v.contains(e.target)) return;
    const tab = e.target.closest("[data-st-tab]");
    if (tab) { showTab(tab.getAttribute("data-st-tab")); return; }
    const setBtn = e.target.closest("[data-st-set]");
    if (setBtn) {
      const kv = setBtn.getAttribute("data-st-set"), i = kv.indexOf(":"), key = kv.slice(0, i), val = kv.slice(i + 1);
      if (key === "theme") { try { localStorage.setItem(THEME_KEY, val); } catch (x) { /* ignore */ } applyTheme(val); renderAppearance(); }
      else if (key === "accent") { setPref("accent", val); renderAppearance(); }
      else if (key === "text") { setPref("text", Number(val)); renderAppearance(); }
      else if (key === "density") { setPref("density", val); renderAppearance(); }
      else if (key === "avatar") { const p = load(), u = user(); if (u.id) { if (val) p.avatars[u.id] = val; else delete p.avatars[u.id]; save(p); applyAvatar(p); renderProfileExtra(); } }
      return;
    }
    const act = e.target.closest("[data-st-act]"); if (!act) return;
    const a = act.getAttribute("data-st-act");
    if (a === "resetAppearance") { const p = load(); const keep = p.avatars; save(Object.assign({}, DEFAULTS, { avatars: keep })); try { localStorage.setItem(THEME_KEY, "light"); } catch (x) { /* ignore */ } applyTheme("light"); apply(); render(); toast("Appearance reset."); }
    else if (a === "savePosition") { const u = user(); const val = ($("stPosition").value || "").trim(); const r = (typeof skUpdateUser === "function" && u.id) ? skUpdateUser(u.id, { position: val }) : null; if (r && r.ok) { CURRENT_USER = r.user; toast("Job title saved."); } }
    else if (a === "signOut") { const b = $("signOutBtn"); if (b) b.click(); }
    else if (a === "openExams") { const n = document.querySelector('.side-item[data-nav="exams"]'); if (n) n.click(); }
    else if (a === "certPdf" || a === "certPng") { g.SkExam.downloadCert(user(), a === "certPng" ? "png" : "pdf").then(function (ok) { if (!ok) toast("No certificate yet."); }).catch(function (x) { toast("Could not create the certificate: " + x.message); }); }
    else if (a === "backup") { const n = exportBackup(); if (n) { const m = $("stBackupMsg"); if (m) { m.textContent = "Backup downloaded (" + n + (n === 1 ? " item" : " items") + ")."; m.style.color = "var(--green)"; m.style.display = "block"; } } }
    else if (a === "restore") { const f = $("stRestoreFile"); if (f) f.click(); }
    else if (a === "report") { try { progressReport(); } catch (x) { toast("Could not create the report: " + x.message); } }
  }
  function onChange(e) {
    const v = $("settingsView"); if (!v || !v.contains(e.target)) return;
    if (e.target.matches && e.target.matches("[data-st-pref]")) { setPref(e.target.getAttribute("data-st-pref"), e.target.checked); return; }
    if (e.target.id === "stRestoreFile" && e.target.files && e.target.files[0]) { importBackup(e.target.files[0]); e.target.value = ""; }
  }
  document.addEventListener("click", function (e) {
    onClick(e);
    if (e.target && e.target.id === "stResetExams") {
      const u = user(); if (!u.id || !confirm("Clear all five exam attempts and the exam certificate on this account?")) return;
      try { localStorage.removeItem("skelora_exam_v1_" + u.id); } catch (x) { /* ignore */ }
      toast("Exam attempts cleared."); renderExams();
    }
  });
  document.addEventListener("change", onChange);
  if (g.matchMedia) { const mq = g.matchMedia("(prefers-color-scheme: dark)"); const fn = function () { if (themeMode() === "system") applyTheme("system"); }; if (mq.addEventListener) mq.addEventListener("change", fn); else if (mq.addListener) mq.addListener(fn); }

  g.SkSettings = { render: render, apply: apply, applyTheme: applyTheme, themeMode: themeMode, load: load, open: showTab, _usage: usage, _accountEntries: accountEntries, _exportBackup: exportBackup };
})(window);
