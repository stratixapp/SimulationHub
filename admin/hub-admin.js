/* =========================================================================
   DOT SIMULATOR HUB - ADMIN CONSOLE (v59)
   Opened with the owner's DOT access code (DotAccess, shared/access-id.js). Shows, for this computer only:
     Overview - accounts, logins, storage and activity at a glance
     Storage & memory - how much each simulator keeps in the browser, what is left, the biggest items, browser storage and memory
     Users & logins - every account found in every simulator, sign-in counts, last login, and the training passwords (hidden until shown)
     Activity - who opened or signed in to which simulator, and when
     Apps & data - per-simulator export and clear
     This device - browser, memory, cores, screen, offline cache
     Admin - auto-lock, persistent storage, how this console works
   Everything is read from this browser's localStorage. Nothing is sent anywhere.
   ========================================================================= */
(function () {
  "use strict";
  var HR_KEYS = new Set(["skelora_activity_log", "skelora_attendance", "skelora_audit_log", "skelora_company_settings", "skelora_compliance_log", "skelora_current_route", "skelora_employee_counter", "skelora_employees", "skelora_exit_counter", "skelora_exits", "skelora_interview_rounds", "skelora_joining_counter", "skelora_joinings", "skelora_leave_counter", "skelora_leaves", "skelora_letter_counter", "skelora_letters", "skelora_offer_counter", "skelora_offers", "skelora_payroll", "skelora_payroll_counter", "skelora_resume_counter", "skelora_resumes", "skelora_screening_counter", "skelora_screenings", "skelora_selections", "skelora_session", "skelora_settlement_counter", "skelora_settlements", "skelora_shortlist_counter", "skelora_shortlists", "skelora_sidebar_collapsed", "skelora_theme", "skelora_user_counter", "skelora_users", "skelora_vacancies", "skelora_vacancy_counter"]);
  var UNLOCK_KEY = "hub_admin_unlock_v1", CFG_KEY = "hub_admin_cfg_v1", THEME_KEY = "hub_admin_theme_v1";
  var APPS = [
    { id: "logistics", name: "Dot Ecosystem Logistics Simulator", path: "logistics-simulator/skelora-institute-dashboard.html", c: "#1F6FEB" },
    { id: "tcos", name: "TCOS / ICEGATE Simulator", path: "tcos/index.html", c: "#0E8074" },
    { id: "tcos-sc", name: "ICEGATE (Cadence suite copy)", path: "supplychain-tcos/index.html", c: "#0891B2" },
    { id: "gst", name: "GST Simulator", path: "gst-simulator/index.html", c: "#E0701A" },
    { id: "hr", name: "HR Training Suite", path: "hr-payroll/index.html", c: "#6D4AE0" },
    { id: "erp", name: "Full ERP Simulator", path: "full-erp-simulator/index.html", c: "#D6336C" },
    { id: "uae", name: "Emirates Tax Portal", path: "emirates-tax-portal/index.html", c: "#B8790A" },
    { id: "cadence", name: "Cadence Supply Chain", path: "cadence-supply-chain/index.html", c: "#7CB342" },
    { id: "construction", name: "Dot Construction Workspace", path: "construction-simulator/index.html", c: "#D6A233" },
    { id: "ewb", name: "e-Way Bill Simulator", path: "ewaybill-simulator/index.html", c: "#4B4296" },
    { id: "shared", name: "Shared between simulators", path: "", c: "#8895A9" },
    { id: "hub", name: "Simulator Hub", path: "index.html", c: "#0B2A4A" },
    { id: "other", name: "Other / not recognised", path: "", c: "#667085" }
  ];
  /* uploaded files are kept in IndexedDB, outside the localStorage keys cleared above */
  function clearUploads(app) {
    var spec = { "tcos": ["tcos_uploads", "icegate_training_state_v1::"], "tcos-sc": ["tcos_uploads", "icegate_training_state_supplychain_v1::"] }[app];
    if (app === "uae") spec = ["vat_uploads", ""];
    if (!spec) return;
    var open = indexedDB.open(spec[0], 1);
    open.onupgradeneeded = function () { open.result.createObjectStore("files"); };
    open.onsuccess = function () {
      var db = open.result, store = db.transaction("files", "readwrite").objectStore("files");
      if (spec[1]) store.delete(IDBKeyRange.bound(spec[1], spec[1] + "\uffff")); else store.clear();
      db.close();
    };
  }
  var APP_BY = {}; APPS.forEach(function (a) { APP_BY[a.id] = a; });
  var TABS = [
    ["overview", "Overview", "M3 3h7v9H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 16h7v5H3z"],
    ["storage", "Storage & memory", "M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7 M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"],
    ["users", "Users & logins", "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8"],
    ["activity", "Activity", "M22 12h-4l-3 9L9 3l-3 9H2"],
    ["apps", "Apps & data", "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z"],
    ["device", "This device", "M4 5h16v11H4z M8 21h8 M12 16v5"],
    ["admin", "Admin", "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"]
  ];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var state = { tab: "overview", showPw: false, userQ: "", userApp: "", actApp: "", actEv: "", actLimit: 200 };

  /* ---------------- helpers ---------------- */
  function fmtBytes(n) { n = n || 0; return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB"; }
  function fmtDT(t) { if (!t) return "—"; var d = new Date(t); return isNaN(d) ? String(t) : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  function rel(t) {
    if (!t) return "never"; var s = (Date.now() - new Date(t).getTime()) / 1000; if (isNaN(s)) return "";
    if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 86400 * 30) return Math.floor(s / 86400) + " d ago"; return fmtDT(t);
  }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function toast(m) { var t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600); }
  function download(name, text, mime) {
    var b = new Blob([text], { type: mime || "text/plain" }), a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function csv(rows) { return "\ufeff" + rows.map(function (r) { return r.map(function (c) { c = String(c == null ? "" : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(","); }).join("\r\n"); }
  function cfg() { var c = jget(CFG_KEY) || {}; return { lockMin: [5, 10, 15, 30, 60].indexOf(c.lockMin) >= 0 ? c.lockMin : 15 }; }

  /* ---------------- which simulator does a storage key belong to? ---------------- */
  function appOfKey(k) {
    if (/^(hub_|sh_|dot_hub)/i.test(k)) return "hub";
    if (/^(dotecosystem_|dot_)/.test(k)) return "shared";
    if (/^icegate_training_.*supplychain/.test(k)) return "tcos-sc";
    if (/^icegate_training_/.test(k)) return "tcos";
    if (/(^|__)ewbSim/i.test(k)) return "ewb";
    if (/^(gst|GST_)/i.test(k)) return "gst";
    if (/^erp_/.test(k)) return "erp";
    if (/^(uae_tax|vatsim|emaratax|etp)/i.test(k)) return "uae";
    if (/^cadence/i.test(k)) return "cadence";
    if (/^dotws/i.test(k)) return "construction";
    if (HR_KEYS.has(k)) return "hr";
    if (/^(skelora_|sk_|__sk_)/.test(k)) return "logistics";
    return "other";
  }
  function scan() {
    var per = {}; APPS.forEach(function (a) { per[a.id] = { bytes: 0, items: 0, keys: [] }; });
    var items = [], total = 0;
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), v = localStorage.getItem(k) || "", b = (k.length + v.length) * 2, id = appOfKey(k);
      per[id].bytes += b; per[id].items++; per[id].keys.push(k); items.push({ key: k, bytes: b, app: id }); total += b;
    }
    items.sort(function (a, b) { return b.bytes - a.bytes; });
    var ss = 0; try { for (var j = 0; j < sessionStorage.length; j++) { var sk = sessionStorage.key(j); ss += (sk.length + (sessionStorage.getItem(sk) || "").length) * 2; } } catch (e) { /* ignore */ }
    return { per: per, items: items, total: total, count: localStorage.length, session: ss };
  }

  /* ---------------- accounts and activity ---------------- */
  function pick(o, names) { for (var i = 0; i < names.length; i++) if (o && o[names[i]] != null && o[names[i]] !== "") return o[names[i]]; return ""; }
  function norm(app, rec) {
    if (typeof rec === "string") return { app: app, id: rec, name: "", role: "", pw: null, hashed: false, created: "", last: "" };
    if (!rec || typeof rec !== "object") return null;
    var pw = pick(rec, ["savedPassword", "password", "pwd", "pass"]);
    return { app: app, id: String(pick(rec, ["userId", "username", "studentId", "email", "id"])), name: String(pick(rec, ["name", "fullName", "displayName"])),
      role: String(pick(rec, ["role"])), pw: (typeof pw === "string" && pw) ? pw : null, hashed: !pw && !!pick(rec, ["passwordHash", "passHash", "hash"]),
      created: pick(rec, ["createdAt", "created", "registeredAt", "createdOn", "ts"]), last: pick(rec, ["lastLogin", "lastLoginAt", "lastSeen"]) };
  }
  function activity() {
    var out = (jget("hub_activity_log_v1") || []).slice();
    (jget("skelora_login_log_v1") || []).forEach(function (e) {       /* the Logistics Simulator keeps its own sign-in history */
      if (e && e.ts) out.push({ t: e.ts, app: "logistics", ev: e.kind === "signup" ? "signup" : "login", who: e.email || "", name: e.name || "", note: e.role || "" });
    });
    (jget("erp_login_audit_log") || []).forEach(function (e) {
      if (!e) return; var ok = /success|ok|signed/i.test(String(e.status || "")) && !/fail|invalid|lock/i.test(String(e.status || ""));
      out.push({ t: e.timestamp || e.t, app: "erp", ev: ok ? "login" : "login failed", who: e.username || "", name: "", note: e.device || e.status || "" });
    });
    out.sort(function (a, b) { return new Date(b.t) - new Date(a.t); });
    return out;
  }
  function loadUsers(act) {
    var rows = [];
    function add(app, list) { (Array.isArray(list) ? list : []).forEach(function (r) { var n = norm(app, r); if (n && n.id) rows.push(n); }); }
    add("logistics", jget("skelora_users_v1")); add("tcos", jget("icegate_training_registered_users_v1")); add("tcos-sc", jget("icegate_training_registered_users_supplychain_v1"));
    add("erp", jget("erp_accounts")); add("uae", jget("uae_tax_portal_students_v1")); add("gst", jget("gstKnownStudents")); add("hr", jget("skelora_users"));
    rows.forEach(function (u) {
      var key = u.id.toLowerCase(), logins = 0, last = u.last || "";
      act.forEach(function (e) { if (e.app === u.app && String(e.who || "").toLowerCase() === key && e.ev === "login") { logins++; if (!last || new Date(e.t) > new Date(last)) last = e.t; } });
      u.logins = logins; u.last = last;
    });
    return rows;
  }

  /* ---------------- views ---------------- */
  function kpi(v, l, c) { return '<div class="kpi" style="--c:' + (c || "var(--accent)") + '"><b>' + v + '</b><span>' + l + '</span></div>'; }
  function barRows(rows, max) {
    return '<div class="bars">' + rows.map(function (r) {
      var w = max ? Math.max(r.v > 0 ? 2 : 0, Math.round(r.v / max * 100)) : 0;
      return '<div class="bar-row"><span class="nm" title="' + esc(r.n) + '"><span class="dot" style="--c:' + r.c + '"></span>' + esc(r.n) + '</span><span class="track" style="--c:' + r.c + '"><i style="width:' + w + '%"></i></span><span class="val">' + r.t + '</span></div>';
    }).join("") + '</div>';
  }
  function vOverview() {
    var s = scan(), act = activity(), users = loadUsers(act), week = Date.now() - 7 * 86400000;
    var logins7 = act.filter(function (e) { return e.ev === "login" && new Date(e.t).getTime() >= week; }).length;
    var withData = APPS.filter(function (a) { return s.per[a.id].items > 0 && a.id !== "other" && a.id !== "shared" && a.id !== "hub"; }).length;
    var rows = APPS.filter(function (a) { return s.per[a.id].bytes > 0; }).map(function (a) { return { n: a.name, c: a.c, v: s.per[a.id].bytes, t: fmtBytes(s.per[a.id].bytes) }; }).sort(function (a, b) { return b.v - a.v; });
    var days = [], cnt = {}; for (var i = 13; i >= 0; i--) { var d = new Date(Date.now() - i * 86400000); var k = d.toISOString().slice(0, 10); days.push(k); cnt[k] = 0; }
    act.forEach(function (e) { if (e.ev === "login" || e.ev === "open") { var k = new Date(e.t).toISOString().slice(0, 10); if (k in cnt) cnt[k]++; } });
    var mx = Math.max.apply(null, days.map(function (k) { return cnt[k]; }).concat([1]));
    var spark = '<div class="spark">' + days.map(function (k) { return '<i data-n="' + cnt[k] + '" style="height:' + Math.max(3, Math.round(cnt[k] / mx * 100)) + '%" title="' + k + ': ' + cnt[k] + '"></i>'; }).join("") + '</div><div class="spark-l"><span>14 days ago</span><span>today</span></div>';
    var last = act[0];
    var recent = act.slice(0, 8).map(function (e) { return '<tr><td>' + rel(e.t) + '</td><td>' + esc((APP_BY[e.app] || { name: e.app }).name) + '</td><td>' + esc(e.who || "—") + '</td><td><span class="pill ' + (e.ev === "login" ? "ok" : e.ev === "login failed" ? "bad" : "blue") + '">' + esc(e.ev) + '</span></td></tr>'; }).join("");
    return '<div class="page-title"><div><h2>Overview</h2><p>Everything on this computer, at a glance</p></div><button class="btn alt sm" data-act="refresh">↻ Refresh</button></div>' +
      '<div class="kpis">' + kpi(users.length, "Accounts across simulators", "#1F6FEB") + kpi(logins7, "Sign-ins in the last 7 days", "#15803D") + kpi(fmtBytes(s.total), "Browser storage used by the simulators", "#E0701A") +
      kpi(withData, "Simulators holding saved work", "#6D4AE0") + kpi(last ? rel(last.t) : "—", "Last activity" + (last ? " · " + esc((APP_BY[last.app] || { name: last.app }).name) : ""), "#D6336C") + '</div>' +
      '<div class="grid2"><div class="card"><h3>Storage by simulator</h3><div class="sub">Space each one keeps in this browser</div><div class="body">' + (rows.length ? barRows(rows, rows[0].v) : '<div class="empty">Nothing saved yet.</div>') + '</div></div>' +
      '<div class="card"><h3>Visits and sign-ins, last 14 days</h3><div class="sub">Each simulator opening or sign-in counts once</div><div class="body">' + spark + '</div></div></div>' +
      '<div class="card"><h3>Latest activity</h3><div class="body tbl-wrap">' + (recent ? '<table><thead><tr><th>When</th><th>Simulator</th><th>Who</th><th>What</th></tr></thead><tbody>' + recent + '</tbody></table>' : '<div class="empty">No activity has been recorded yet. It starts as soon as someone opens a simulator or signs in.</div>') + '</div></div>';
  }

  function vStorage() {
    var s = scan(), rows = APPS.filter(function (a) { return s.per[a.id].bytes > 0; }).map(function (a) { return { n: a.name, c: a.c, v: s.per[a.id].bytes, t: fmtBytes(s.per[a.id].bytes) + " · " + s.per[a.id].items + " items" }; }).sort(function (a, b) { return b.v - a.v; });
    var big = s.items.slice(0, 15).map(function (it) { return '<tr><td class="mono" style="word-break:break-all">' + esc(it.key) + '</td><td>' + esc((APP_BY[it.app] || {}).name) + '</td><td class="num">' + fmtBytes(it.bytes) + '</td><td><button class="btn alt sm" data-act="delkey" data-key="' + esc(it.key) + '">Delete</button></td></tr>'; }).join("");
    return '<div class="page-title"><div><h2>Storage &amp; memory</h2><p>How much each simulator keeps in this browser, and how much room is left</p></div><button class="btn alt sm" data-act="refresh">↻ Refresh</button></div>' +
      '<div class="kpis">' + kpi(fmtBytes(s.total), "Used in total", "#1F6FEB") + kpi(s.count, "Saved items", "#6D4AE0") + '<div class="kpi" style="--c:#15803D" id="freeKpi"><b>—</b><span>Free space (press Measure)</span></div>' + kpi(fmtBytes(s.session), "This tab (temporary)", "#E0701A") + '</div>' +
      '<div class="card"><h3>Space left</h3><div class="sub">Browsers allow each site roughly 5 to 10 MB of saved work. Measuring tests the real limit for this site and takes a moment.</div><div class="body"><button class="btn" data-act="probe" id="probeBtn">Measure free space</button><div id="probeOut" style="margin-top:14px"></div></div></div>' +
      '<div class="card"><h3>Used by each simulator</h3><div class="sub">Counted as the browser counts it (two bytes per character)</div><div class="body">' + (rows.length ? barRows(rows, rows[0].v) : '<div class="empty">Nothing saved yet.</div>') + '</div></div>' +
      '<div class="card"><h3>Biggest saved items</h3><div class="sub">The 15 largest. Delete only what you are sure about: it removes that saved work from this computer.</div><div class="body tbl-wrap"><table><thead><tr><th>Item</th><th>Simulator</th><th class="num">Size</th><th></th></tr></thead><tbody>' + (big || '<tr><td colspan="4" class="empty">Nothing saved yet.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><h3>Browser storage and memory</h3><div class="sub">Reported by the browser itself</div><div class="body" id="browserMem"><div class="muted">Reading…</div></div></div>';
  }
  function fillBrowserMem() {
    var el = $("browserMem"); if (!el) return; var out = [];
    var pm = window.performance && performance.memory; if (pm) out.push(["Page memory in use", fmtBytes(pm.usedJSHeapSize) + " of " + fmtBytes(pm.jsHeapSizeLimit) + " allowed (this tab)"]);
    if (navigator.deviceMemory) out.push(["Computer memory (approx.)", "about " + navigator.deviceMemory + " GB (the browser rounds this)"]);
    var done = function () { el.innerHTML = out.length ? '<dl class="dl">' + out.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join("") + '</dl>' : '<div class="muted">This browser does not report memory details.</div>'; };
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) {
      out.unshift(["Whole-browser storage for this site", fmtBytes(e.usage) + " used of " + fmtBytes(e.quota) + " the browser would allow on disk"]);
      var d = e.usageDetails; if (d) Object.keys(d).forEach(function (k) { out.push(["  · " + k, fmtBytes(d[k])]); });
      if (navigator.storage.persisted) return navigator.storage.persisted().then(function (p) { out.push(["Protected from automatic clean-up", p ? "Yes" : "No (see Admin)"]); done(); });
      done();
    }).catch(done); else done();
  }
  function probe() {
    var btn = $("probeBtn"), outEl = $("probeOut"); btn.disabled = true; outEl.textContent = "Measuring…";
    var K = "__hub_probe__", lo = 0, hi = 12 * 1024 * 1024, used = scan().total;
    try { localStorage.removeItem(K); } catch (e) { /* ignore */ }
    (function step() {
      if (hi - lo > 20000) {
        var mid = Math.floor((lo + hi) / 2);
        try { localStorage.setItem(K, new Array(mid + 1).join("x")); lo = mid; } catch (e) { hi = mid; }
        setTimeout(step, 0); return;
      }
      try { localStorage.removeItem(K); } catch (e) { /* ignore */ }
      var free = lo * 2, cap = used + free, pct = Math.min(100, Math.round(used / cap * 100));
      var k = $("freeKpi"); if (k) k.innerHTML = "<b>" + fmtBytes(free) + "</b><span>Free space left</span>";
      outEl.innerHTML = '<div class="track" style="--c:' + (pct > 80 ? "#C6362F" : pct > 60 ? "#B8790A" : "#15803D") + '"><i style="width:' + pct + '%"></i></div><p style="margin:8px 0 0;font-size:13px"><b>' + fmtBytes(used) + '</b> used · <b>' + fmtBytes(free) + '</b> free · about <b>' + fmtBytes(cap) + '</b> in total (' + pct + '% full).' + (pct > 80 ? ' <span class="pill bad">Almost full: back up and clear old work</span>' : '') + '</p>';
      btn.disabled = false;
    })();
  }

  function vUsers() {
    var act = activity(), all = loadUsers(act), q = state.userQ.toLowerCase();
    var rows = all.filter(function (u) { return (!state.userApp || u.app === state.userApp) && (!q || (u.id + " " + u.name + " " + u.role).toLowerCase().indexOf(q) >= 0); });
    var opts = '<option value="">All simulators</option>' + APPS.filter(function (a) { return all.some(function (u) { return u.app === a.id; }); }).map(function (a) { return '<option value="' + a.id + '"' + (state.userApp === a.id ? " selected" : "") + '>' + esc(a.name) + '</option>'; }).join("");
    var body = rows.map(function (u, i) {
      var pw = u.pw != null ? '<span class="mono" data-pw="' + esc(u.pw) + '">' + (state.showPw ? esc(u.pw) : "••••••••") + '</span> <button class="eye" data-act="eye" title="Show or hide">👁</button><button class="eye" data-act="copy" data-v="' + esc(u.pw) + '" title="Copy">⧉</button>' : (u.hashed ? '<span class="muted">stored as a secure hash, cannot be shown</span>' : '<span class="muted">—</span>');
      return '<tr><td>' + esc((APP_BY[u.app] || {}).name) + '</td><td><b>' + esc(u.name || "—") + '</b></td><td class="mono">' + esc(u.id) + '</td><td>' + (u.role ? '<span class="pill ' + (/faculty|admin|trainer/i.test(u.role) ? "warn" : "") + '">' + esc(u.role) + '</span>' : "—") + '</td><td>' + pw + '</td><td>' + (u.created ? fmtDT(u.created) : "—") + '</td><td>' + (u.last ? rel(u.last) : '<span class="muted">not recorded</span>') + '</td><td class="num">' + u.logins + '</td></tr>';
    }).join("");
    return '<div class="page-title"><div><h2>Users &amp; logins</h2><p>' + all.length + ' accounts found in the simulators on this computer</p></div></div>' +
      '<p class="note">These are <b>training accounts</b>. Some simulators keep the password in readable form on purpose, so an instructor can help a student who forgets it. Tell students never to use a real password anywhere in the simulators. Simulators that store only a secure hash (like the ERP) cannot show it.</p>' +
      '<div class="toolbar"><input type="search" id="userQ" placeholder="Search name, ID or role…" value="' + esc(state.userQ) + '" aria-label="Search accounts"><select id="userApp" aria-label="Filter by simulator">' + opts + '</select>' +
      '<label class="chk"><input type="checkbox" id="showPw"' + (state.showPw ? " checked" : "") + '> Show all passwords</label><span style="flex:1"></span>' +
      '<button class="btn alt sm" data-act="usersCsv">⬇ Download list (no passwords)</button><button class="btn alt sm" data-act="usersCsvPw">⬇ with passwords</button></div>' +
      '<div class="card"><div class="body tbl-wrap" style="padding-top:12px"><table><thead><tr><th>Simulator</th><th>Name</th><th>Student ID / login</th><th>Role</th><th>Password</th><th>Account created</th><th>Last sign-in</th><th class="num">Sign-ins</th></tr></thead><tbody>' + (body || '<tr><td colspan="8" class="empty">No accounts match.</td></tr>') + '</tbody></table></div></div>' +
      '<p class="muted" style="font-size:12px">"Last sign-in" and "Sign-ins" are counted from this console\'s activity log, which started recording when this version was installed (the ERP also keeps its own history).</p>';
  }

  function vActivity() {
    var act = activity(), apps = {}; act.forEach(function (e) { apps[e.app] = 1; });
    var f = act.filter(function (e) { return (!state.actApp || e.app === state.actApp) && (!state.actEv || e.ev === state.actEv); });
    var evs = {}; act.forEach(function (e) { evs[e.ev] = 1; });
    var rows = f.slice(0, state.actLimit).map(function (e) { return '<tr><td title="' + esc(fmtDT(e.t)) + '">' + esc(fmtDT(e.t)) + ' <span class="muted">· ' + rel(e.t) + '</span></td><td>' + esc((APP_BY[e.app] || { name: e.app }).name) + '</td><td>' + esc(e.name || "—") + '</td><td class="mono">' + esc(e.who || "—") + '</td><td><span class="pill ' + (e.ev === "login" || e.ev === "signup" ? "ok" : e.ev === "login failed" ? "bad" : "blue") + '">' + esc(e.ev) + '</span></td><td class="muted">' + esc(e.note || "") + '</td></tr>'; }).join("");
    return '<div class="page-title"><div><h2>Activity</h2><p>' + act.length + ' events recorded · newest first</p></div></div>' +
      '<div class="toolbar"><select id="actApp" aria-label="Simulator"><option value="">All simulators</option>' + Object.keys(apps).map(function (a) { return '<option value="' + a + '"' + (state.actApp === a ? " selected" : "") + '>' + esc((APP_BY[a] || { name: a }).name) + '</option>'; }).join("") + '</select>' +
      '<select id="actEv" aria-label="Event"><option value="">All events</option>' + Object.keys(evs).map(function (a) { return '<option value="' + esc(a) + '"' + (state.actEv === a ? " selected" : "") + '>' + esc(a) + '</option>'; }).join("") + '</select><span style="flex:1"></span>' +
      '<button class="btn alt sm" data-act="actCsv">⬇ Download</button><button class="btn alt sm" data-act="actClear">Clear this log</button></div>' +
      '<div class="card"><div class="body tbl-wrap" style="padding-top:12px"><table><thead><tr><th>When</th><th>Simulator</th><th>Name</th><th>ID</th><th>Event</th><th>Detail</th></tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="empty">Nothing recorded yet. Events appear as students open simulators and sign in.</td></tr>') + '</tbody></table></div></div>' +
      (f.length > state.actLimit ? '<button class="btn alt" data-act="more">Show 200 more</button>' : "");
  }

  function vApps() {
    var s = scan(), act = activity();
    return '<div class="page-title"><div><h2>Apps &amp; data</h2><p>Open, back up or clear each simulator\'s saved work on this computer</p></div></div>' +
      '<div class="apps">' + APPS.filter(function (a) { return a.path; }).map(function (a) {
        var lastE = act.filter(function (e) { return e.app === a.id; })[0];
        return '<div class="app"><h4><span class="dot" style="--c:' + a.c + '"></span>' + esc(a.name) + '</h4><div class="row"><span>Saved items</span><b>' + s.per[a.id].items + '</b></div><div class="row"><span>Space used</span><b>' + fmtBytes(s.per[a.id].bytes) + '</b></div><div class="row"><span>Last activity</span><b>' + (lastE ? rel(lastE.t) : "not recorded") + '</b></div>' +
          '<div class="acts"><a class="btn sm" href="' + a.path + '">Open</a><button class="btn alt sm" data-act="exportApp" data-app="' + a.id + '"' + (s.per[a.id].items ? "" : " disabled") + '>⬇ Export</button><button class="btn red sm" data-act="clearApp" data-app="' + a.id + '"' + (s.per[a.id].items ? "" : " disabled") + '>Clear data</button></div></div>';
      }).join("") + '</div><p class="note info" style="margin-top:16px">Export saves the simulator\'s saved work as one file (it contains the accounts and any readable passwords, so keep the file private). Clear data removes it from this computer and cannot be undone.</p>';
  }

  function vDevice() {
    var ua = navigator.userAgent, br = /Edg\//.test(ua) ? "Microsoft Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Unknown";
    var os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Unknown";
    var con = navigator.connection ? (navigator.connection.effectiveType || "") : "";
    var rows = [["Browser", br], ["System", os], ["Processor cores", navigator.hardwareConcurrency || "not reported"], ["Memory (approx.)", navigator.deviceMemory ? "about " + navigator.deviceMemory + " GB" : "not reported"],
      ["Screen", screen.width + " × " + screen.height + " at " + (window.devicePixelRatio || 1) + "× scale"], ["Window", innerWidth + " × " + innerHeight], ["Language", navigator.language], ["Time zone", (Intl.DateTimeFormat().resolvedOptions().timeZone || "")],
      ["Network", (navigator.onLine ? "Online" : "Offline") + (con ? " · " + con : "")], ["Address of this hub", location.origin], ["Secure page (needed for some features)", window.isSecureContext ? "Yes" : "No"]];
    return '<div class="page-title"><div><h2>This device</h2><p>The computer and browser this hub is running on</p></div></div><div class="card"><div class="body"><dl class="dl">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join("") + '</dl></div></div>' +
      '<div class="card"><h3>Offline copies</h3><div class="sub">Simulators can keep a copy of themselves so they open without the internet</div><div class="body" id="swInfo"><div class="muted">Reading…</div></div></div>';
  }
  function fillSw() {
    var el = $("swInfo"); if (!el) return; var out = [];
    var p1 = (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ? navigator.serviceWorker.getRegistrations().then(function (r) { out.push(["Offline workers registered", r.length ? r.length + " (" + r.map(function (x) { return x.scope.replace(location.origin, "") || "/"; }).join(", ") + ")" : "none"]); }) : Promise.resolve();
    var p2 = (window.caches && caches.keys) ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.open(k).then(function (c) { return c.keys(); }).then(function (r) { return k + " (" + r.length + " files)"; }); })); }).then(function (l) { out.push(["Saved offline copies", l.length ? l.join("; ") : "none"]); }) : Promise.resolve();
    Promise.all([p1, p2]).then(function () { el.innerHTML = out.length ? '<dl class="dl">' + out.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join("") + '</dl>' : '<div class="muted">Not available in this browser.</div>'; }).catch(function () { el.innerHTML = '<div class="muted">Could not read offline copies.</div>'; });
  }

  function vAdmin() {
    var c = cfg();
    return '<div class="page-title"><div><h2>Admin</h2><p>How this console behaves</p></div></div>' +
      '<div class="card"><h3>Auto-lock</h3><div class="sub">The console locks itself after this long without use</div><div class="body"><select id="lockMin" class="btn alt" style="height:40px">' + [5, 10, 15, 30, 60].map(function (m) { return '<option value="' + m + '"' + (c.lockMin === m ? " selected" : "") + '>' + m + ' minutes</option>'; }).join("") + '</select></div></div>' +
      '<div class="card"><h3>Keep saved work safe</h3><div class="sub">Ask the browser not to clear this site\'s saved work when the computer runs low on space</div><div class="body"><button class="btn" data-act="persist">Protect saved data</button><span id="persistOut" style="margin-left:12px;font-size:13px"></span></div></div>' +
      '<div class="card"><h3>How this console works</h3><div class="body"><p style="margin:0 0 8px;color:var(--text-2);font-size:13.5px;line-height:1.6">It reads what the simulators saved in this browser and shows it in one place. Nothing leaves this computer. The simulators on other computers are not included, because each computer keeps its own saved work.</p><p style="margin:0;color:var(--text-2);font-size:13.5px;line-height:1.6">The DOT access code only keeps students out of this page. Anyone who can open the browser\'s developer tools on this computer could still read the same saved data, so treat this as a classroom lock, not bank-grade security.</p></div></div>' +
      '<div class="card"><h3>Version</h3><div class="body"><dl class="dl"><dt>Admin console</dt><dd>v59</dd><dt>Built by</dt><dd>Ananthu Shaji · DOT Ecosystem</dd></dl></div></div>';
  }

  var VIEWS = { overview: vOverview, storage: vStorage, users: vUsers, activity: vActivity, apps: vApps, device: vDevice, admin: vAdmin };
  function render() {
    $("content").innerHTML = VIEWS[state.tab]();
    document.querySelectorAll("#tabs .tab").forEach(function (t) { t.classList.toggle("on", t.getAttribute("data-tab") === state.tab); });
    if (state.tab === "storage") fillBrowserMem(); if (state.tab === "device") fillSw();
  }
  function buildTabs() {
    $("tabs").innerHTML = TABS.map(function (t) { return '<button class="tab" role="tab" data-tab="' + t[0] + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + t[2] + '"/></svg><span>' + t[1] + '</span></button>'; }).join("");
  }

  /* ---------------- actions ---------------- */
  function usersCsv(withPw) {
    var act = activity(), rows = [["Simulator", "Name", "Student ID / login", "Role"].concat(withPw ? ["Password"] : []).concat(["Account created", "Last sign-in", "Sign-ins"])];
    loadUsers(act).forEach(function (u) { rows.push([(APP_BY[u.app] || {}).name, u.name, u.id, u.role].concat(withPw ? [u.pw != null ? u.pw : (u.hashed ? "(hashed)" : "")] : []).concat([u.created ? fmtDT(u.created) : "", u.last ? fmtDT(u.last) : "", u.logins])); });
    download("Hub-accounts-" + new Date().toISOString().slice(0, 10) + (withPw ? "-with-passwords" : "") + ".csv", csv(rows), "text/csv");
  }
  function onClick(e) {
    var tab = e.target.closest("[data-tab]"); if (tab) { state.tab = tab.getAttribute("data-tab"); render(); return; }
    var b = e.target.closest("[data-act]"); if (!b) return; var a = b.getAttribute("data-act");
    if (a === "refresh") { render(); toast("Refreshed"); }
    else if (a === "probe") probe();
    else if (a === "delkey") { var k = b.getAttribute("data-key"); if (confirm("Delete this saved item from this computer?\n\n" + k + "\n\nThis cannot be undone.")) { try { localStorage.removeItem(k); } catch (x) { /* ignore */ } render(); toast("Deleted"); } }
    else if (a === "eye") { var sp = b.parentNode.querySelector("[data-pw]"); if (sp) sp.textContent = sp.textContent.indexOf("•") === 0 ? sp.getAttribute("data-pw") : "••••••••"; }
    else if (a === "copy") { var v = b.getAttribute("data-v"); (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast("Copied"); }).catch(function () { toast("Copy is not available here"); }); }
    else if (a === "usersCsv") usersCsv(false);
    else if (a === "usersCsvPw") { if (confirm("This file will contain readable passwords. Keep it private. Continue?")) usersCsv(true); }
    else if (a === "actCsv") { var rows = [["When", "Simulator", "Name", "ID", "Event", "Detail"]]; activity().forEach(function (x) { rows.push([fmtDT(x.t), (APP_BY[x.app] || { name: x.app }).name, x.name, x.who, x.ev, x.note]); }); download("Hub-activity-" + new Date().toISOString().slice(0, 10) + ".csv", csv(rows), "text/csv"); }
    else if (a === "actClear") { if (confirm("Clear this console's activity log? (The ERP keeps its own sign-in history.)")) { try { localStorage.removeItem("hub_activity_log_v1"); } catch (x) { /* ignore */ } render(); toast("Log cleared"); } }
    else if (a === "more") { state.actLimit += 200; render(); }
    else if (a === "exportApp") { var id = b.getAttribute("data-app"), data = {}; scan().per[id].keys.forEach(function (k) { data[k] = localStorage.getItem(k); }); download("Hub-" + id + "-data-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify({ format: "dot-hub-app-export-v1", app: id, exportedAt: new Date().toISOString(), items: data }, null, 1), "application/json"); toast("Exported " + Object.keys(data).length + " items"); }
    else if (a === "clearApp") { var id2 = b.getAttribute("data-app"), nm = APP_BY[id2].name, ks = scan().per[id2].keys; var t = prompt("This removes " + ks.length + " saved items of " + nm + " from this computer and cannot be undone.\n\nType the word CLEAR to confirm:"); if (t && t.trim().toUpperCase() === "CLEAR") { ks.forEach(function (k) { try { localStorage.removeItem(k); } catch (x) { /* ignore */ } }); clearUploads(id2); render(); toast(nm + " cleared"); } else if (t !== null) toast("Nothing was cleared"); }
    else if (a === "persist") { var o = $("persistOut"); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (g) { o.textContent = g ? "Done. The browser will keep this site's saved work." : "The browser did not agree (it decides itself, often after the site is used more or installed)."; }); else o.textContent = "This browser cannot do that."; }
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === "userQ") { state.userQ = t.value; var pos = t.selectionStart; render(); var n = $("userQ"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === "userApp") { state.userApp = t.value; render(); } else if (t.id === "showPw") { state.showPw = t.checked; render(); }
    else if (t.id === "actApp") { state.actApp = t.value; render(); } else if (t.id === "actEv") { state.actEv = t.value; render(); }
    else if (t.id === "lockMin") { try { localStorage.setItem(CFG_KEY, JSON.stringify({ lockMin: Number(t.value) })); } catch (x) { /* ignore */ } toast("Auto-lock set to " + t.value + " minutes"); touch(true); }
  }

  /* ---------------- lock / unlock ---------------- */
  var lastTouch = 0, tick = null;
  function stamp() { try { return Number(sessionStorage.getItem(UNLOCK_KEY)) || 0; } catch (e) { return 0; } }
  function isUnlocked() { var t = stamp(); return !!t && (Date.now() - t) < cfg().lockMin * 60000; }
  function touch(force) { var n = Date.now(); if (force || n - lastTouch > 5000) { lastTouch = n; try { sessionStorage.setItem(UNLOCK_KEY, String(n)); } catch (e) { /* ignore */ } } }
  function showLock(msg) {
    try { sessionStorage.removeItem(UNLOCK_KEY); } catch (e) { /* ignore */ }
    clearInterval(tick); $("app").hidden = true; $("lock").hidden = false; $("lockErr").textContent = msg || ""; $("code").value = ""; setTimeout(function () { try { $("code").focus(); } catch (e) { /* ignore */ } }, 50);
  }
  function showApp() {
    $("lock").hidden = true; $("app").hidden = false; touch(true); render();
    clearInterval(tick); tick = setInterval(function () {
      if (!isUnlocked()) { showLock("The console locked itself after a period without use."); return; }
      var left = cfg().lockMin * 60000 - (Date.now() - stamp()), m = Math.max(0, Math.floor(left / 60000)), s = Math.max(0, Math.floor(left / 1000) % 60);
      $("lockTimer").textContent = "Auto-lock " + m + ":" + String(s).padStart(2, "0");
    }, 1000);
  }
  var fails = 0, blockedUntil = 0;
  $("lockForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (Date.now() < blockedUntil) { $("lockErr").textContent = "Too many wrong tries. Wait " + Math.ceil((blockedUntil - Date.now()) / 1000) + " seconds."; return; }
    if (!window.DotAccess) { $("lockErr").textContent = "The access module did not load. Open this page from the hub folder."; return; }
    if (window.DotAccess.check($("code").value)) { fails = 0; try { window.HubActivity && HubActivity.log("admin unlocked", "", "", "", "hub-admin"); } catch (x) { /* ignore */ } showApp(); }
    else { fails++; $("code").value = ""; if (fails >= 5) { blockedUntil = Date.now() + 30000; fails = 0; $("lockErr").textContent = "Too many wrong tries. Wait 30 seconds."; } else $("lockErr").textContent = "That code is not right."; }
  });
  $("lockBtn").addEventListener("click", function () { showLock(""); });
  $("themeBtn").addEventListener("click", function () { var d = document.documentElement.getAttribute("data-theme") === "dark"; if (d) document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", "dark"); try { localStorage.setItem(THEME_KEY, d ? "light" : "dark"); } catch (e) { /* ignore */ } });
  document.addEventListener("click", function (e) { if (!$("app").hidden) touch(); onClick(e); });
  document.addEventListener("keydown", function () { if (!$("app").hidden) touch(); });
  document.addEventListener("input", onInput); document.addEventListener("change", onChange);
  buildTabs();
  if (isUnlocked()) showApp(); else $("lock").hidden = false;
})();
