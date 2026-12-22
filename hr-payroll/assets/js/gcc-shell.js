/* Dot Ecosystem GCC look: horizontal module menu built from the routes the sidebar offers this role (the sidebar stays as the mobile drawer and
 * keeps every rule: roles, locked phases, routing), and the operations dashboard. Every figure comes from this workspace's own records. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = (k, d) => { try { return Storage.get(k, d); } catch (e) { return d; } };
  const I = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 11a3 3 0 1 0-1-5.8M18 20a5.5 5.5 0 0 0-3.5-5.1"/>',
    coins: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>', tally: '<path d="M5 4h14M12 4v16M8 20h8"/>', doc: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h7M9 17h7"/>',
    flow: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8 7.5l3 8M16 7.5l-3 8"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', userplus: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>', key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l9-9M17 5l2 2M15 7l2 2"/>',
    caret: '<path d="M6 9l6 6 6-6"/>'
  };
  const ic = (n, cls) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + (I[n] || '') + '</svg>';

  /* ---------- the module menu ---------- */
  const T = (tab) => ({ route: 'uae-payroll', tab });
  const MENU = [
    { id: 'dashboard', label: 'Dashboard', icon: 'home', items: [['Dashboard', 'dashboard'], ['My Team', 'my-team'], ['My Workspace', 'my-workspace']] },
    { id: 'hr', label: 'HR', icon: 'users', items: [['People', null], ['Organization', 'organization'], ['Employee Directory', 'people'], ['Employee Master (India)', 'employee'], ['UAE Employee Master', T('employees')], ['Time & talent', null], ['Attendance & Leave', 'workforce'], ['Attendance', 'attendance'], ['Leave Management', 'leave'], ['UAE Leave', T('leave')], ['Recruitment & Onboarding', 'talent'], ['Performance', 'perf'], ['HR Desk', 'hrdesk'], ['HR Advanced Desk', 'hr-advanced'], ['Labour Law Lab', 'labour-law'], ['Self-service', null], ['My Self-Service', 'ess']] },
    { id: 'payroll', label: 'Payroll', icon: 'coins', items: [['UAE (GCC)', null], ['UAE Payroll Lab', 'uae-payroll'], ['Salary Structure', T('structure')], ['Payroll Runs', T('runs')], ['WPS Lab', T('wps')], ['UAE Payslips', T('payslips')], ['Exit & Settlement', T('exit')], ['My UAE Payslips', 'uae-my-payslips'], ['India', null], ['Payroll Processing', 'payroll'], ['Salary Slip', 'payslip'], ['Full & Final Settlement', 'settlement']] },
    { id: 'accounting', label: 'Accounting', icon: 'chart', items: [['Payroll vouchers & ledgers (Tally Check)', T('tally')], ['Payroll register (Runs)', T('runs')], ['Compliance Calendar', 'compliance'], ['Rules Library', T('rules')]] },
    { id: 'excel', label: 'Excel Lab', icon: 'grid', items: [['Excel Check & data pack', T('excel')]] },
    { id: 'tally', label: 'Tally', icon: 'tally', items: [['Tally Check', T('tally')]] },
    { id: 'reports', label: 'Reports', icon: 'doc', items: [['Reports & Analytics', 'reports'], ['Compliance Calendar', 'compliance'], ['Labour Law Lab', 'labour-law'], ['Letters Generator', 'letters'], ['Audit Log', 'audit']] },
    { id: 'workflow', label: 'Workflow', icon: 'flow', items: 'phases' },
    { id: 'settings', label: 'Settings', icon: 'gear', items: [['System Settings', 'settings'], ['Create Company (guided)', { route: 'organization', tab: null, wizard: true }], ['UAE Configuration', T('config')], ['Design System', 'design-system'], ['Progress & Instructor', 'instructor']] }
  ];
  const navItem = (route) => document.querySelector('#sidebarNav .nav-item[data-nav-route="' + route + '"]');
  const has = (t) => !!navItem(typeof t === 'string' ? t : t.route);
  function itemsOf(m) {
    if (m.items !== 'phases') return m.items.filter((x) => x[1] === null || has(x[1]));
    const out = []; let g = null;
    (typeof PHASES !== 'undefined' ? PHASES : []).forEach((p) => { if (!has(p.key)) return; if (p.group !== g) { out.push([p.group, null]); g = p.group; } out.push([p.id + '. ' + p.label, p.key]); });
    if (has('instructor')) out.push(['Training', null], ['Progress & Instructor', 'instructor']);
    return out;
  }
  const clean = (list) => list.filter((x, i) => x[1] !== null || (list[i + 1] && list[i + 1][1] !== null));
  function open(target) {
    const t = typeof target === 'string' ? { route: target } : target; const it = navItem(t.route); if (!it) return;
    it.click(); closeAll();
    if (t.wizard) { const go = () => { const b = document.querySelector('[data-org-action="tab"][data-tab="companies"]'); if (b) b.click(); if (window.CompanySetupUi) window.CompanySetupUi.open(() => { const r = document.querySelector('[data-org-action="tab"][data-tab="companies"]'); if (r) r.click(); }); }; setTimeout(go, 30); return; }
    if (t.tab) { const pick = () => { const b = document.querySelector('[data-uae-action="tab"][data-tab="' + t.tab + '"]'); if (b) { b.click(); return true; } return false; }; if (!pick()) setTimeout(pick, 60); }
  }
  let lastTarget = null;
  function buildMenu() {
    const bar = document.getElementById('gxModbar'); if (!bar) return;
    const cur = (typeof Router !== 'undefined' && Router.current) || '';
    const holds = (m) => clean(itemsOf(m)).some((x) => x[1] && (typeof x[1] === 'string' ? x[1] : x[1].route) === cur);
    const keep = lastTarget && MENU.find((m) => m.id === lastTarget.menu && holds(m)); const first = MENU.find(holds); const activeMenu = keep ? keep.id : first ? first.id : '';
    bar.innerHTML = MENU.map((m) => {
      const list = clean(itemsOf(m)); const links = list.filter((x) => x[1] !== null); if (!links.length) return '';
      const active = m.id === activeMenu;
      if (links.length === 1) return '<div class="gx-mod' + (active ? ' is-active' : '') + '" data-gx-mod="' + m.id + '"><button type="button" class="gx-mod-btn" data-gx-go="' + m.id + ':0">' + ic(m.icon) + esc(m.label) + '</button></div>';
      return '<div class="gx-mod' + (active ? ' is-active' : '') + '" data-gx-mod="' + m.id + '"><button type="button" class="gx-mod-btn" aria-haspopup="true" aria-expanded="false" data-gx-toggle="' + m.id + '">' + ic(m.icon) + esc(m.label) + ic('caret', 'gx-caret') + '</button><div class="gx-drop" role="menu" aria-label="' + esc(m.label) + '">' +
        list.map((x) => { if (x[1] === null) return '<div class="gx-drop-label">' + esc(x[0]) + '</div>'; const idx = links.indexOf(x); const r = typeof x[1] === 'string' ? x[1] : x[1].route; const locked = navItem(r) && navItem(r).classList.contains('locked');
          return '<button type="button" role="menuitem" class="gx-drop-item' + (r === cur && !x[1].tab ? ' is-current' : '') + '" data-gx-go="' + m.id + ':' + idx + '"><span>' + esc(x[0]) + '</span>' + (locked ? '<span class="gx-lock">locked</span>' : '') + '</button>'; }).join('') + '</div></div>';
    }).join('');
  }
  function closeAll() { document.querySelectorAll('.gx-mod.is-open').forEach((m) => { m.classList.remove('is-open'); const b = m.querySelector('[aria-expanded]'); if (b) b.setAttribute('aria-expanded', 'false'); }); }
  function linkFor(code) { const [mid, i] = code.split(':'); const m = MENU.find((x) => x.id === mid); const links = clean(itemsOf(m)).filter((x) => x[1] !== null); return { menu: mid, target: links[+i] && links[+i][1] }; }

  /* ---------- dashboard data ---------- */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ym = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const runKey = (r) => String((r && r.period) || '') + String((r && r.id) || '');
  const country = () => { try { return Shell.context().country; } catch (e) { return 'IN'; } };
  function payrollSeries(c) {
    const m = {}; const add = (k, g, n) => { m[k] = m[k] || { g: 0, n: 0 }; m[k].g += g; m[k].n += n; };
    if (c === 'AE') st('uae_runs', []).forEach((r) => Object.keys(r.results || {}).forEach((no) => { if (r.included && !r.included[no]) return; const x = r.results[no]; add(r.period, (x.grossFils || 0) / 100, (x.netFils || 0) / 100); }));
    else st(STORAGE_KEYS.payroll, []).forEach((p) => add(p.month, +p.grossSalary || 0, +p.netSalary || 0));
    const keys = Object.keys(m).sort(); const end = keys.length ? (keys[keys.length - 1] > ym(new Date()) ? keys[keys.length - 1] : ym(new Date())) : ym(new Date());
    const out = []; const [y, mo] = end.split('-').map(Number); for (let i = 5; i >= 0; i--) { const d = new Date(y, mo - 1 - i, 1); const k = ym(d); out.push({ k, label: MON[d.getMonth()], g: m[k] ? m[k].g : 0, n: m[k] ? m[k].n : 0 }); }
    return out;
  }
  function employees(c) { return c === 'AE' ? st('uae_employees', []) : st(STORAGE_KEYS.employees, []); }
  const money = (c, v) => (c === 'AE' ? 'AED ' : '\u20b9') + (v >= 1e7 && c !== 'AE' ? (v / 1e7).toFixed(2) + ' Cr' : v >= 1e5 && c !== 'AE' ? (v / 1e5).toFixed(2) + ' L' : Math.round(v).toLocaleString('en-US'));

  function trendSvg(s, c) {
    const max = Math.max(1, ...s.map((x) => x.g)); const W = 560, H = 210, L = 64, B = 28, T = 26, bw = 22, step = (W - L - 12) / s.length;
    const nice = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / p) * p; }; const top = nice(max); const y = (v) => H - B - (v / top) * (H - B - T);
    let g = ''; for (let i = 0; i <= 4; i++) { const v = top * i / 4; g += '<line x1="' + L + '" x2="' + (W - 8) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--gx-line)"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" fill="var(--gx-ink-3)">' + esc(money(c, v)) + '</text>'; }
    const bars = s.map((x, i) => { const cx = L + step * i + step / 2; return '<rect x="' + (cx - bw - 2) + '" y="' + y(x.g) + '" width="' + bw + '" height="' + (H - B - y(x.g)) + '" rx="4" fill="#2563eb"><title>' + esc(x.label + ' gross ' + money(c, x.g)) + '</title></rect><rect x="' + (cx + 2) + '" y="' + y(x.n) + '" width="' + bw + '" height="' + (H - B - y(x.n)) + '" rx="4" fill="#8b5cf6"><title>' + esc(x.label + ' net ' + money(c, x.n)) + '</title></rect><text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" fill="var(--gx-ink-2)">' + x.label + '</text>'; }).join('');
    const last = s[s.length - 1]; const lx = L + step * (s.length - 1) + step / 2;
    const tag = last.g ? '<rect x="' + (lx - 46) + '" y="' + Math.max(2, y(last.g) - 26) + '" width="92" height="20" rx="6" fill="var(--gx-card)" stroke="var(--gx-line-2)"/><text x="' + lx + '" y="' + (Math.max(2, y(last.g) - 26) + 14) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--gx-navy)">' + esc(money(c, last.n)) + '</text>' : '';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gross and net payroll for the last six months">' + g + bars + tag + '</svg>';
  }
  const PAL = ['#2563eb', '#16a34a', '#f5b400', '#8b5cf6', '#ec4899', '#0ea5e9', '#f97316', '#64748b'];
  function donut(rows, total) {
    let a = -Math.PI / 2; const R = 62, r = 40, C = 75; const arcs = rows.map((x, i) => { const f = x.v / total; const a2 = a + f * Math.PI * 2; const large = f > .5 ? 1 : 0; const p = (ang, rad) => (C + rad * Math.cos(ang)).toFixed(2) + ' ' + (C + rad * Math.sin(ang)).toFixed(2);
      const d = f >= .9999 ? 'M ' + p(-Math.PI / 2, R) + ' A ' + R + ' ' + R + ' 0 1 1 ' + p(-Math.PI / 2 - .0001, R) + ' L ' + p(-Math.PI / 2 - .0001, r) + ' A ' + r + ' ' + r + ' 0 1 0 ' + p(-Math.PI / 2, r) + ' Z' : 'M ' + p(a, R) + ' A ' + R + ' ' + R + ' 0 ' + large + ' 1 ' + p(a2, R) + ' L ' + p(a2, r) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 0 ' + p(a, r) + ' Z'; a = a2; return '<path d="' + d + '" fill="' + PAL[i % PAL.length] + '"/>'; }).join('');
    return '<svg viewBox="0 0 150 150" role="img" aria-label="Employees by department">' + arcs + '<text x="75" y="74" text-anchor="middle" font-size="22" font-weight="800" fill="var(--gx-navy)">' + total + '</text><text x="75" y="92" text-anchor="middle" font-size="11" fill="var(--gx-ink-3)">Employees</text></svg>';
  }
  function stageOf(c) {
    const S = ['Data Preparation', 'Attendance & Leave', 'Payroll Calculation', 'Review & Approval', 'Payslip & Disbursement'];
    if (c === 'AE') { const runs = st('uae_runs', []).slice().sort((a, b) => runKey(a).localeCompare(runKey(b))); const r = runs[runs.length - 1]; if (!r) return { S, at: 0, note: 'No UAE payroll run yet: create one in Payroll Runs.' };
      if (r.closed) return { S, at: 5, note: 'Payroll ' + r.period + ' is closed.' }; const STATES = ['Draft', 'Import Inputs', 'Validate Employees', 'Calculate Earnings', 'Calculate Deductions', 'Apply Approved Adjustments', 'Review Exceptions', 'Reconcile Totals', 'Manager Approval', 'Payroll Approval', 'Generate Payslips', 'Prepare WPS Output', 'Reconcile Output', 'Close Period'];
      const i = STATES.indexOf(r.status); const at = i < 2 ? 0 : i < 3 ? 1 : i < 6 ? 2 : i < 10 ? 3 : 4; return { S, at, note: 'Payroll ' + r.period + ': ' + r.status + '.' }; }
    const mo = ym(new Date()); const recs = st(STORAGE_KEYS.payroll, []).filter((p) => p.month === mo); if (!recs.length) return { S, at: st(STORAGE_KEYS.attendance, []).length ? 1 : 0, note: 'No payroll records for ' + mo + ' yet.' };
    const all = (s) => recs.every((p) => p.status === s); return { S, at: all('Paid') ? 5 : recs.some((p) => p.status === 'Processed' || p.status === 'Paid') ? 4 : 3, note: recs.length + ' payroll record(s) for ' + mo + ': ' + ['Draft', 'Processed', 'Paid'].map((s) => recs.filter((p) => p.status === s).length + ' ' + s).join(', ') + '.' };
  }
  function dueItems() {
    if (typeof ComplianceModule === 'undefined') return [];
    const today = ym(new Date()) + '-' + String(new Date().getDate()).padStart(2, '0');
    return ComplianceModule.getOccurrences().map((o) => { const filed = !!ComplianceModule.getFiledRecord(o.ruleId, o.periodKey); const days = Math.round((Date.parse(o.dueDateSort) - Date.parse(today)) / 864e5); return Object.assign({ filed, days }, o); })
      .filter((o) => !o.filed && o.days >= -30).sort((a, b) => a.dueDateSort.localeCompare(b.dueDateSort));
  }

  /* ---------- dashboard render ---------- */
  const SKY = '<svg class="gx-hero-sky" viewBox="0 0 520 150" fill="currentColor" aria-hidden="true"><rect x="0" y="96" width="34" height="54"/><rect x="38" y="70" width="26" height="80"/><rect x="68" y="104" width="30" height="46"/><rect x="102" y="58" width="22" height="92"/><rect x="128" y="84" width="34" height="66"/><rect x="166" y="40" width="24" height="110"/><path d="M226 150V60l6-24 3-36 3 36 6 24v90z"/><rect x="250" y="66" width="30" height="84"/><rect x="284" y="92" width="22" height="58"/><rect x="310" y="50" width="28" height="100"/><path d="M344 150V74q16-34 32 0v76z"/><rect x="382" y="88" width="30" height="62"/><rect x="416" y="62" width="22" height="88"/><rect x="442" y="100" width="36" height="50"/><rect x="482" y="80" width="38" height="70"/></svg>';
  const flag = (k) => k === 'AE' ? '<svg class="gx-flag" viewBox="0 0 12 6"><rect width="12" height="6" fill="#fff"/><rect width="12" height="2" fill="#00732f"/><rect y="4" width="12" height="2" fill="#000"/><rect width="3" height="6" fill="#ff0000"/></svg>' : k === 'IN' ? '<svg class="gx-flag" viewBox="0 0 12 6"><rect width="12" height="2" fill="#ff9933"/><rect y="2" width="12" height="2" fill="#fff"/><rect y="4" width="12" height="2" fill="#138808"/><circle cx="6" cy="3" r=".7" fill="none" stroke="#000080" stroke-width=".25"/></svg>' : ic('globe', 'gx-flag');
  function renderHero() {
    const view = document.getElementById('view-dashboard'); if (!view) return; let h = document.getElementById('gxHero');
    if (!h) { h = document.createElement('section'); h.id = 'gxHero'; h.className = 'gx-hero'; h.setAttribute('aria-label', 'Welcome'); view.insertBefore(h, view.firstChild); }
    const s = (typeof Auth !== 'undefined' && Auth.getSession()) || {}; const hr = new Date().getHours(); const hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    h.innerHTML = SKY + '<div style="position:relative"><p class="gx-hello">' + esc(hi + (s.displayName ? ', ' + s.displayName : '')) + '</p><h1>Enterprise HR &amp; Payroll Management</h1><p class="gx-lede">A complete GCC office simulation for HR, payroll, accounting, Excel and Tally, with real-world workflows, compliance and practice scenarios.</p></div>' +
      '<div class="gx-chips"><span class="gx-chip">' + flag('AE') + 'UAE compliance (WPS, Labour Law)<span class="gx-ok">\u2713</span></span><span class="gx-chip">' + flag('IN') + 'India statutory (PF, ESI, PT, TDS)<span class="gx-ok">\u2713</span></span><span class="gx-chip">' + flag('G') + 'GCC workspace, multi-company<span class="gx-ok">\u2713</span></span></div>';
  }
  const TILES = [['HR Management', 'Employees · organisation · documents', 'users', 'people', '#e8f0ff', '#2563eb'], ['UAE Payroll', 'WPS · labour law · gratuity', 'coins', 'uae-payroll', '#e6f6ec', '#15803d'], ['India Payroll', 'PF · ESI · PT · TDS', 'coins', 'payroll', '#fff3e0', '#b45309'],
    ['Leave Management', 'Apply · approve · balance', 'cal', 'workforce', '#e3f6f3', '#0f766e'], ['Recruitment & Onboarding', 'Vacancies · hiring · joining', 'search', 'talent', '#f1eaff', '#7c3aed'], ['Performance', 'Goals · appraisal · review', 'star', 'perf', '#fff6dc', '#7a5300'],
    ['Workflow', '15 phases, hire to exit', 'flow', 'vacancy', '#e8f0ff', '#1d3a72'], ['Accounting Engine', 'Vouchers · ledgers · trial balance', 'book', T('tally'), '#e6f6ec', '#15803d'], ['Excel Lab', 'Data pack · formulas · check', 'grid', T('excel'), '#e3f6f3', '#0f766e'],
    ['Tally Integration', 'Vouchers · Tally Check', 'tally', T('tally'), '#fdecec', '#c0262d'], ['Reports & Analytics', 'HR · payroll · compliance', 'doc', 'reports', '#fff3e0', '#b45309'], ['HR Advanced Desk', 'Cases · loans · grades · training', 'users', 'hr-advanced', '#e8f0ff', '#1d3a72'], ['Labour Law Lab', 'UAE and India cases', 'shield', 'labour-law', '#fdecec', '#c0262d'], ['Settings', 'Organisation · users · rules', 'gear', 'settings', '#f1f4f9', '#4b5875']];
  let targets = [];
  const tgt = (t) => { targets.push(t); return ' data-gx-t="' + (targets.length - 1) + '"'; };
  function card(cls, icon, title, tag, body) { return '<section class="gx-card ' + cls + '"><h2>' + ic(icon) + esc(title) + (tag ? '<span class="gx-tag">' + tag + '</span>' : '') + '</h2>' + body + '</section>'; }
  function renderDash() {
    const ov = document.getElementById('dsOverview'); if (!ov || !document.body.classList.contains('gcc-layout')) return; renderHero();
    let host = document.getElementById('gxDash'); if (!host) { host = document.createElement('div'); host.id = 'gxDash'; host.className = 'gx-dash'; ov.parentNode.insertBefore(host, ov.nextSibling); }
    targets = []; const c = country(); const cname = c === 'AE' ? 'UAE' : 'India';
    const tiles = TILES.filter((x) => has(x[3])).map((x) => '<button type="button" class="gx-tile"' + tgt(x[3]) + ' style="--tb:' + x[4] + ';--tc:' + x[5] + '"><span class="gx-ic">' + ic(x[2]) + '</span><span><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></span></button>').join('');
    const s = payrollSeries(c); const any = s.some((x) => x.g);
    const trend = any ? '<div class="gx-legend"><span><i style="background:#2563eb"></i>Gross pay</span><span><i style="background:#8b5cf6"></i>Net pay</span></div><div class="gx-chart">' + trendSvg(s, c) + '</div>' : '<p class="gx-empty">No ' + cname + ' payroll yet. Run a payroll and the last six months appear here.</p>';
    const emps = employees(c).filter((e) => !e.status || e.status === 'Active' || e.status === 'Exiting'); const dm = {}; emps.forEach((e) => { const k = e.department || 'Unassigned'; dm[k] = (dm[k] || 0) + 1; });
    let rows = Object.keys(dm).map((k) => ({ k, v: dm[k] })).sort((a, b) => b.v - a.v || a.k.localeCompare(b.k)); if (rows.length > 6) { const rest = rows.slice(5).reduce((x, y) => x + y.v, 0); rows = rows.slice(0, 5).concat([{ k: 'Others', v: rest }]); }
    const dist = emps.length ? '<div class="gx-donut">' + donut(rows, emps.length) + '<ul>' + rows.map((r, i) => '<li><i class="gx-dot" style="width:10px;height:10px;background:' + PAL[i % PAL.length] + '"></i>' + esc(r.k) + '<b>' + Math.round(r.v / emps.length * 100) + '%</b></li>').join('') + '</ul></div>' : '<p class="gx-empty">No active ' + cname + ' employees yet.</p>';
    const due = dueItems(); const runs = st('uae_runs', []); const lastRun = runs.slice().sort((a, b) => runKey(a).localeCompare(runKey(b))).pop();
    const alerts = [];
    if (lastRun) alerts.push(lastRun.closed ? ['ok', 'UAE payroll ' + lastRun.period + ' closed', T('runs')] : lastRun.status === 'Prepare WPS Output' || lastRun.status === 'Reconcile Output' ? ['warn', 'UAE WPS file for ' + lastRun.period + ': ' + lastRun.status, T('wps')] : ['info', 'UAE payroll ' + lastRun.period + ': ' + lastRun.status, T('runs')]);
    due.slice(0, 4).forEach((o) => alerts.push([o.days < 0 ? 'bad' : o.days <= 7 ? 'warn' : 'info', o.title + ' \u2013 ' + (o.days < 0 ? 'overdue ' + (-o.days) + ' day(s)' : o.days === 0 ? 'due today' : 'due in ' + o.days + ' day(s)'), 'compliance']));
    const mark = { ok: ['gx-ok-bg', '\u2713'], warn: ['gx-warn-bg', '!'], bad: ['gx-bad-bg', '!'], info: ['gx-info-bg', 'i'] };
    const alertHtml = alerts.length ? '<ul class="gx-list">' + alerts.slice(0, 5).map((a) => '<li><button type="button" class="gx-row"' + (has(a[2]) ? tgt(a[2]) : '') + '><span class="gx-dot ' + mark[a[0]][0] + '">' + mark[a[0]][1] + '</span>' + esc(a[1]) + '<span class="gx-end">\u203a</span></button></li>').join('') + '</ul>' : '<p class="gx-empty">Nothing due. All clear.</p>';
    const sg = stageOf(c); const fillW = sg.at >= 5 ? 82 : Math.max(0, sg.at) * 82 / 4;
    const steps = '<div class="gx-steps"><div class="gx-fill" style="width:' + fillW + '%"></div>' + sg.S.map((n, i) => '<div class="gx-step ' + (i < sg.at ? 'is-done' : i === sg.at ? 'is-now' : '') + '"><span>' + (i < sg.at ? '\u2713' : i + 1) + '</span>' + esc(n) + '</div>').join('') + '</div><p class="gx-steps-note">' + esc(cname + ' · ' + sg.note) + '</p>';
    const QA = c === 'AE' ? [['Add Employee', 'userplus', T('employees')], ['Run Payroll', 'coins', T('runs'), 1], ['Payslips', 'doc', T('payslips')], ['WPS File', 'upload', T('wps')]] : [['Add Employee', 'userplus', 'employee'], ['Run Payroll', 'coins', 'payroll', 1], ['Create Payslip', 'doc', 'payslip'], ['UAE WPS', 'upload', T('wps')]];
    const quick = '<div class="gx-quick">' + QA.filter((q) => has(q[2])).map((q) => '<button type="button" class="gx-qa' + (q[3] ? ' is-primary' : '') + '"' + tgt(q[2]) + '>' + ic(q[1]) + esc(q[0]) + '</button>').join('') + '</div>';
    const comps = (typeof Shell !== 'undefined' && Shell.ORG && Shell.ORG.companies) || []; const inCount = st(STORAGE_KEYS.employees, []).filter((e) => !e.status || e.status === 'Active').length; const aeCount = st('uae_employees', []).filter((e) => e.status === 'Active' || e.status === 'Exiting').length;
    const offices = '<ul class="gx-list">' + comps.filter((x) => x.status !== 'Inactive').map((x) => { const n = x.id === 'IN-01' ? inCount : x.id === 'AE-01' ? aeCount : null; return '<li><div class="gx-row" style="cursor:default">' + flag(x.country) + esc(x.name) + '<span class="gx-end">' + (n === null ? '<span class="gx-flat">not set up</span>' : n + ' active') + '</span></div></li>'; }).join('') + '</ul><p class="gx-note">Fictional practice companies. India counts the Employee Master, UAE the UAE Payroll Lab.</p>';
    const dueHtml = due.length ? '<ul class="gx-list">' + due.slice(0, 5).map((o) => '<li><button type="button" class="gx-row"' + (has('compliance') ? tgt('compliance') : '') + '>' + ic('cal') + esc(o.title + ' \u2013 ' + o.periodLabel) + '<span class="gx-end"><span class="gx-pill ' + (o.days < 0 ? 'gx-bad-bg' : o.days <= 7 ? 'gx-warn-bg' : 'gx-info-bg') + '">' + esc(o.dueDate) + '</span></span></button></li>').join('') + '</ul>' : '<p class="gx-empty">No filings due.</p>';
    const last = s[s.length - 1], prev = s[s.length - 2]; const pct = (a, b) => b ? Math.round((a - b) / b * 1000) / 10 : null;
    const arrow = (v, good) => v === null ? '<span class="gx-flat">\u2014</span>' : '<span class="' + (v === 0 ? 'gx-flat' : (v > 0) === good ? 'gx-up' : 'gx-down') + '">' + (v > 0 ? '\u25b2 +' : v < 0 ? '\u25bc ' : '') + v + '%</span>';
    const leavePending = c === 'AE' ? st('uae_leave', []).filter((l) => l.status === 'Requested').length : st(STORAGE_KEYS.leaves, []).filter((l) => l.status === 'Pending').length;
    const insights = '<ul class="gx-list"><li><div class="gx-row">Payroll cost (' + esc(last.label) + ')<span class="gx-end">' + esc(money(c, last.g)) + ' &nbsp;' + arrow(pct(last.g, prev.g), false) + '</span></div></li><li><div class="gx-row">Net pay (' + esc(last.label) + ')<span class="gx-end">' + esc(money(c, last.n)) + ' &nbsp;' + arrow(pct(last.n, prev.n), false) + '</span></div></li><li><div class="gx-row">Active headcount<span class="gx-end">' + emps.length + '</span></div></li><li><div class="gx-row">Leave requests waiting<span class="gx-end' + (leavePending ? ' gx-down' : '') + '">' + leavePending + '</span></div></li></ul><p class="gx-note">Changes are against the previous month (' + esc(prev.label) + ').</p>';
    const xl = st('uae_excel', {}); const xlPassed = Object.keys(xl).some((k) => xl[k].passed); const role = ((typeof Auth !== 'undefined' && Auth.getSession()) || {}).role;
    const learn = '<div class="gx-stats"><button type="button" class="gx-stat"' + (has('instructor') ? tgt('instructor') : '') + '>' + ic('book') + '<span><strong>54</strong><small>workbook tasks</small></span></button><button type="button" class="gx-stat"' + (has('vacancy') ? tgt('vacancy') : '') + '>' + ic('flow') + '<span><strong>' + (typeof PHASES !== 'undefined' ? PHASES.length : 15) + '</strong><small>workflow phases</small></span></button>' +
      '<button type="button" class="gx-stat"' + (has('uae-payroll') ? tgt(T('excel')) : '') + '>' + ic('grid') + '<span><strong>' + (xlPassed ? '13/13' : '\u2014') + '</strong><small>Excel Check' + (xlPassed ? ' passed' : ' not passed yet') + '</small></span></button><button type="button" class="gx-stat"' + (role === 'admin' && has('instructor') ? tgt('instructor') : has('uae-payroll') ? tgt(T('tally')) : '') + '>' + ic(role === 'admin' ? 'key' : 'tally') + '<span><strong>' + (role === 'admin' ? 'Key' : 'Tally') + '</strong><small>' + (role === 'admin' ? 'instructor progress' : 'Tally Check') + '</small></span></button></div>';
    host.innerHTML = card('gx-s5', 'grid', 'Modules & workflows', '', '<div class="gx-mods">' + tiles + '</div>') + card('gx-s7', 'chart', 'Payroll trend', 'last 6 months · ' + cname, trend) +
      card('gx-s4', 'users', 'Employee distribution', cname, dist) + card('gx-s4', 'shield', 'Compliance & alerts', '', alertHtml) + card('gx-s4', 'bolt', 'Quick actions', '', quick) +
      card('gx-s8', 'coins', 'Payroll operations', cname, steps) + card('gx-s4', 'pulse', 'Key insights', cname, insights) +
      card('gx-s4', 'globe', 'Offices', '', offices) + card('gx-s4', 'cal', 'Upcoming & due', '', dueHtml) + card('gx-s4', 'book', 'Learning & practice', 'practice mode', learn);
  }

  /* ---------- wiring ---------- */
  function install() {
    if (document.getElementById('gxModbar')) return; document.body.classList.add('gcc-layout');
    const top = document.querySelector('.topnav'); if (!top) return;
    const brand = document.createElement('button'); brand.type = 'button'; brand.className = 'gx-brand'; brand.setAttribute('aria-label', 'Dot Ecosystem home'); brand.innerHTML = '<img src="assets/icons/icon-192.png" alt=""><span><b>Dot Ecosystem</b><small>HR Training Suite</small></span>';
    brand.addEventListener('click', () => { lastTarget = { menu: 'dashboard' }; open(has('dashboard') ? 'dashboard' : has('my-team') ? 'my-team' : 'my-workspace'); });
    top.insertBefore(brand, top.firstChild);
    const bar = document.createElement('nav'); bar.id = 'gxModbar'; bar.className = 'gx-modbar'; bar.setAttribute('aria-label', 'Modules'); top.parentNode.insertBefore(bar, top.nextSibling);
    bar.addEventListener('click', (e) => { const t = e.target.closest('[data-gx-toggle]'); if (t) { const m = t.parentNode; const was = m.classList.contains('is-open'); closeAll(); if (!was) { m.classList.add('is-open'); t.setAttribute('aria-expanded', 'true'); const f = m.querySelector('.gx-drop-item'); if (f) f.focus(); } return; }
      const g = e.target.closest('[data-gx-go]'); if (g) { const l = linkFor(g.getAttribute('data-gx-go')); if (l.target) { lastTarget = { menu: l.menu }; open(l.target); } } });
    bar.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const m = bar.querySelector('.gx-mod.is-open'); closeAll(); if (m) m.querySelector('.gx-mod-btn').focus(); } if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.classList.contains('gx-drop-item')) { e.preventDefault(); const l = Array.from(e.target.parentNode.querySelectorAll('.gx-drop-item')); const i = l.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1); if (l[i]) l[i].focus(); } });
    document.addEventListener('click', (e) => { if (!e.target.closest('.gx-mod')) closeAll(); const d = e.target.closest('[data-gx-t]'); if (d && targets[+d.getAttribute('data-gx-t')]) open(targets[+d.getAttribute('data-gx-t')]); });
    if (typeof Router !== 'undefined') {
      const b0 = Router.buildSidebar.bind(Router); Router.buildSidebar = function () { const r = b0.apply(Router, arguments); buildMenu(); return r; };
      const g0 = Router.go.bind(Router); Router.go = function (route) { const r = g0.apply(Router, arguments); buildMenu(); if (route === 'dashboard') renderDash(); return r; };
    }
    const ov = document.getElementById('dsOverview'); if (ov && typeof MutationObserver !== 'undefined') new MutationObserver(() => { if (Router && Router.current === 'dashboard') renderDash(); }).observe(ov, { childList: true });
    buildMenu(); if (typeof Router !== 'undefined' && Router.current === 'dashboard') renderDash();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  /* "HR > Employee Directory": where a route sits in the top menu (used by the printed workbook). */
  function pathFor(route) {
    for (const m of MENU) { const list = clean(itemsOf(m)).filter((x) => x[1] !== null); const hit = list.find((x) => x[1] === route); if (hit) return list.length === 1 ? m.label : m.label + ' \u203a ' + hit[0]; }
    return '';
  }
  window.GccShell = { buildMenu, renderDash, MENU, pathFor, _targets: () => targets };
})();
