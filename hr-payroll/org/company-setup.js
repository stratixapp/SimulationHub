/* Dot Ecosystem Company Setup — a guided wizard that creates a whole practice company in one go: the company, its legal entity (with a training registration
 * reference), head-office location, working calendar, departments, payroll and approval settings, and a statutory + WPS profile. Pure engine (CompanySetup)
 * on top of OrgEngine, then a modal UI (CompanySetupUi). Training only: every registration number is a fictional REG- reference, never a real one. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const O = () => (req ? require('./org-engine.js') : root.OrgEngine);

  /* ---------- country profiles ---------- */
  const ID = (k, l, hint) => ({ k, l, hint });
  const PROFILES = {
    IN: {
      name: 'India', currency: 'INR', weeklyOffs: ['Sunday'], fyStart: 4, regionLabel: 'State',
      regions: ['Kerala', 'Karnataka', 'Tamil Nadu', 'Maharashtra', 'Delhi', 'Gujarat', 'Telangana', 'West Bengal', 'Uttar Pradesh', 'Rajasthan', 'Other'],
      entityTypes: ['Private Limited Company', 'Public Limited Company', 'Limited Liability Partnership (LLP)', 'Partnership firm', 'One Person Company', 'Sole proprietorship'],
      departments: ['Finance & Accounts', 'Human Resources', 'Operations', 'Sales & Marketing', 'IT', 'Administration', 'Procurement', 'Legal & Compliance'],
      ids: [ID('pan', 'PAN of the company', 'REG-PAN-1001'), ID('tan', 'TAN (tax deduction account)', 'REG-TAN-1001'), ID('gstin', 'GSTIN', 'REG-GST-1001'), ID('pfCode', 'EPF establishment code', 'REG-PF-1001'), ID('esiCode', 'ESI employer code', 'REG-ESI-1001'), ID('ptReg', 'Professional tax registration', 'REG-PT-1001'), ID('shops', 'Shops & Establishments registration', 'REG-SE-1001')],
      statutory: 'EPFO (PF), ESIC, income-tax TDS, professional tax and the four Labour Codes',
      wageSystem: 'Salary by bank transfer; PF through the EPFO ECR file'
    },
    AE: {
      name: 'United Arab Emirates', currency: 'AED', weeklyOffs: ['Saturday', 'Sunday'], fyStart: 1, regionLabel: 'Emirate',
      regions: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'],
      entityTypes: ['Limited Liability Company (LLC)', 'Free-zone LLC (FZ-LLC)', 'Free-zone establishment (FZE)', 'Sole establishment', 'Branch of a foreign company', 'Public joint-stock company (PJSC)', 'Civil company'],
      departments: ['Finance', 'HR', 'Operations', 'Sales', 'IT', 'Admin & PRO', 'Procurement', 'Logistics'],
      ids: [ID('licence', 'Trade licence number', 'REG-LIC-1001'), ID('mohre', 'MOHRE establishment ID', 'REG-MOH-1001'), ID('eid', 'Employer / establishment EID (WPS)', 'REG-EID-1001'), ID('gpssa', 'GPSSA employer reference (UAE nationals)', 'REG-GPS-1001'), ID('vat', 'VAT TRN', 'REG-TRN-1001'), ID('ct', 'Corporate tax registration', 'REG-CT-1001')],
      authorities: ['Dubai Department of Economy and Tourism', 'Abu Dhabi Department of Economic Development', 'Sharjah Economic Development Department', 'A free-zone authority (practice)', 'Other emirate authority'],
      banks: ['Practice Bank A (fictional)', 'Practice Bank B (fictional)', 'Practice Exchange House (fictional)'],
      statutory: 'MOHRE and the Wage Protection System, GPSSA pension for UAE nationals, end-of-service gratuity, VAT and corporate tax',
      wageSystem: 'Wage Protection System (WPS): salary file (SIF) through an approved bank or exchange house'
    }
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const FREQ = { monthly: 'Monthly', 'bi-weekly': 'Bi-weekly', weekly: 'Weekly' };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const REFPAT = /^REG-[A-Z0-9][A-Z0-9-]{2,22}$/;
  const str = (v) => (v === undefined || v === null ? '' : String(v)).trim();
  const ctrl = /[\u0000-\u001f\u007f]/;

  function blank(country) {
    const p = PROFILES[country || 'AE'];
    return { step: 1, country: country || 'AE', name: '', legalName: '', entityType: p.entityTypes[0], group: 'Dot Ecosystem Group', note: '',
      ids: {}, authority: (p.authorities || [''])[0], wpsBank: (p.banks || [''])[0], wpsRouting: '',
      branchName: 'Head Office', city: '', region: p.regions[0], weeklyOffs: p.weeklyOffs.slice(),
      departments: p.departments.slice(0, 5), customDepts: '', frequency: 'monthly', fyStart: p.fyStart, payrollLevels: 2, cutoffDay: 25, payDay: 28 };
  }
  /* Errors for one step (1..5); step 6 is review and re-checks everything. */
  function validateStep(s, w, step) {
    const e = {}; const p = PROFILES[w.country]; if (!p) { e.country = 'Choose India or the United Arab Emirates'; return e; }
    const text = (k, label, min, max) => { const v = str(w[k]); if (!v) e[k] = label + ' is required'; else if (ctrl.test(v)) e[k] = label + ' contains control characters'; else if (v.length < min) e[k] = label + ' is too short'; else if (v.length > max) e[k] = label + ' is too long (max ' + max + ')'; };
    if (step === 1 || step === 6) {
      text('name', 'Company name', 2, 80); text('legalName', 'Legal name', 2, 120);
      if (!p.entityTypes.includes(w.entityType)) e.entityType = 'Choose the type of entity';
      if (str(w.group) && (ctrl.test(w.group) || str(w.group).length > 80)) e.group = 'Group name invalid (max 80)';
      if (!e.name && s.companies.some((c) => c.country === w.country && c.name.toLowerCase() === str(w.name).toLowerCase())) e.name = 'A company with this name already exists in ' + p.name;
    }
    if (step === 2 || step === 6) {
      p.ids.forEach((f) => { const v = str(w.ids[f.k]); if (v && !REFPAT.test(v)) e['id_' + f.k] = f.l + ': training reference only, like ' + f.hint + ' (never enter a real number)'; });
      if (w.country === 'AE') { if (str(w.wpsRouting) && !/^REG-[A-Z0-9-]{3,16}$/.test(str(w.wpsRouting))) e.wpsRouting = 'WPS routing: training reference only, like REG-RTG-1001'; }
    }
    if (step === 3 || step === 6) {
      text('branchName', 'Location name', 2, 80); text('city', 'City', 2, 60);
      if (!Array.isArray(w.weeklyOffs) || !w.weeklyOffs.length || w.weeklyOffs.length > 3 || w.weeklyOffs.some((d) => !DAYS.includes(d))) e.weeklyOffs = 'Choose 1 to 3 weekly-off days';
    }
    if (step === 4 || step === 6) {
      const all = deptList(w); if (!all.length) e.departments = 'Choose or type at least one department';
      else if (all.some((d) => d.length < 2 || d.length > 80 || ctrl.test(d))) e.departments = 'Each department name needs 2 to 80 characters';
      else if (new Set(all.map((d) => d.toLowerCase())).size !== all.length) e.departments = 'A department is listed twice';
    }
    if (step === 5 || step === 6) {
      if (!FREQ[w.frequency]) e.frequency = 'Choose a payroll frequency';
      if (!(w.fyStart >= 1 && w.fyStart <= 12)) e.fyStart = 'Month 1 to 12';
      if (![1, 2, 3].includes(+w.payrollLevels)) e.payrollLevels = 'Choose 1, 2 or 3 approval levels';
      const c = +w.cutoffDay, d = +w.payDay; if (!(c >= 1 && c <= 28)) e.cutoffDay = 'Cut-off day 1 to 28'; if (!(d >= 1 && d <= 31)) e.payDay = 'Pay day 1 to 31';
    }
    return e;
  }
  const deptList = (w) => Array.from(new Set((w.departments || []).concat(String(w.customDepts || '').split(/[,\n;]/)).map(str).filter(Boolean)));

  function nextRef(s, country) { const used = s.entities.map((x) => x.registrationRef); let n = s.entities.filter((x) => /^REG-[A-Z]{2}-/.test(x.registrationRef) && x.registrationRef.slice(4, 6) === country).length + 1; let r; do { r = 'REG-' + country + '-' + String(n++).padStart(4, '0'); } while (used.includes(r)); return r; }

  /* Creates everything through OrgEngine. Returns { ok, state, ids, audits[], statutory } or { ok:false, errors, at } and changes nothing. */
  function build(s0, w, actor) {
    for (let i = 1; i <= 5; i++) { const e = validateStep(s0, w, i); if (Object.keys(e).length) return { ok: false, errors: e, at: i }; }
    const p = PROFILES[w.country]; let s = s0; const audits = []; const ids = {};
    const run = (kind, rec) => { const r = O().create(s, kind, rec, actor); if (!r.ok) return r; s = r.state; audits.push(r.audit); return r; };
    const fail = (r, at) => ({ ok: false, errors: r.errors, at });
    let r = run('company', { country: w.country, name: str(w.name), group: str(w.group), status: 'Active', note: str(w.note) || 'fictional practice company' }); if (!r.ok) return fail(r, 1); ids.company = r.id;
    r = run('calendar', { companyId: ids.company, name: str(w.name) + ' calendar', country: w.country, weeklyOffs: w.weeklyOffs.slice(), holidays: [], status: 'Active' }); if (!r.ok) return fail(r, 3); ids.calendar = r.id;
    const approval = { payroll: { levels: +w.payrollLevels, extraLevelAboveMinor: null }, leave: { levels: 1, extraLevelAboveMinor: null }, vacancy: { levels: 2, extraLevelAboveMinor: null }, offer: { levels: 2, extraLevelAboveMinor: null }, salaryRevision: { levels: 2, extraLevelAboveMinor: null } };
    r = run('entity', { companyId: ids.company, legalName: str(w.legalName), registrationRef: nextRef(s, w.country), currency: p.currency, payrollFrequency: w.frequency, financialYearStartMonth: +w.fyStart, calendarId: ids.calendar, approvalRules: approval, status: 'Active' }); if (!r.ok) return fail(r, 1); ids.entity = r.id;
    r = run('branch', { companyId: ids.company, entityId: ids.entity, name: str(w.branchName), city: str(w.city), region: str(w.region), type: 'Head office', status: 'Active' }); if (!r.ok) return fail(r, 3); ids.branch = r.id;
    ids.departments = [];
    for (const d of deptList(w)) { r = run('department', { companyId: ids.company, name: d, parentId: null, status: 'Active' }); if (!r.ok) return fail(r, 4); ids.departments.push(r.id); }
    const statutory = { companyId: ids.company, country: w.country, entityType: w.entityType, ids: Object.assign({}, w.ids), payroll: { frequency: w.frequency, cutoffDay: +w.cutoffDay, payDay: +w.payDay, approvalLevels: +w.payrollLevels }, createdAt: new Date().toISOString(), createdBy: actor || 'unknown' };
    Object.keys(statutory.ids).forEach((k) => { if (!str(statutory.ids[k])) delete statutory.ids[k]; });
    if (w.country === 'AE') statutory.wps = { authority: w.authority, bank: w.wpsBank, routing: str(w.wpsRouting) || '', employerEid: str(w.ids.eid) || '' };
    return { ok: true, state: s, ids, audits, statutory };
  }
  /* What the company still needs before payroll can run, from what the wizard knows (shown after creation). */
  function checklist(w) {
    const out = [['Add or assign employees', 'People › Employee Directory (assign them to this company).'], ['Define the salary structure', w.country === 'AE' ? 'Payroll › Salary Structure (basic, housing, transport, other).' : 'Payroll › Salary Structure / Employee Master.'], ['Add public holidays to the calendar', 'Organization › Calendars (the wizard sets the weekly offs only).']];
    if (w.country === 'AE') out.push(['Enter the WPS details of every employee', 'UAE employees need person code or labour card, bank account (IBAN) and routing code before a WPS file validates.']);
    else out.push(['Set PF, ESI and professional-tax applicability', 'Payroll › India payroll rules; the statutory codes are already on the company profile.']);
    return out;
  }
  const api = { PROFILES, FREQ, MONTHS, DAYS, blank, validateStep, deptList, build, checklist, nextRef };
  if (req) { module.exports = api; return; }
  root.CompanySetup = api;

  /* ---------- UI: modal wizard ---------- */
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let W = null, errs = {}, done = null, after = null, lastFocus = null;
  const field = (id, label, input, err, hint) => '<div class="form-field"><label for="' + id + '">' + esc(label) + '</label>' + input + (hint ? '<div class="muted-text">' + esc(hint) + '</div>' : '') + (err ? '<div class="field-error" role="alert">' + esc(err) + '</div>' : '') + '</div>';
  const inp = (id, v, extra) => '<input id="' + id + '" value="' + esc(v) + '" autocomplete="off" ' + (extra || '') + '>';
  const sel = (id, opts, v) => '<select id="' + id + '">' + opts.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>';
  const STEPS = ['Basics', 'Registrations', 'Location & calendar', 'Departments', 'Payroll & approvals', 'Review'];
  function body() {
    const p = PROFILES[W.country], e = errs;
    if (done) return '<div class="cs-done"><h3>' + esc(done.name) + ' is ready</h3><p>Company <code>' + esc(done.ids.company) + '</code> was created with its legal entity, head office, calendar and ' + done.ids.departments.length + ' department(s). It is selected in the company box at the top.</p><h4>Next steps</h4><ol>' + checklist(W).map((c) => '<li><b>' + esc(c[0]) + '.</b> ' + esc(c[1]) + '</li>').join('') + '</ol></div>';
    if (W.step === 1) return '<fieldset class="cs-country"><legend>Country</legend>' + ['AE', 'IN'].map((c) => '<label class="cs-opt"><input type="radio" name="csw_country" value="' + c + '"' + (W.country === c ? ' checked' : '') + '><span><b>' + esc(PROFILES[c].name) + '</b><small>' + esc(PROFILES[c].statutory) + '</small></span></label>').join('') + '</fieldset><p class="muted-text">Other Gulf countries (Saudi Arabia, Qatar, Oman, Bahrain, Kuwait) are studied in the Labour Law Lab; a payroll company can be created for the UAE and India.</p>' +
      '<div class="form-grid">' + field('csw_name', 'Company name (as shown in menus)', inp('csw_name', W.name, 'maxlength="80"'), e.name) + field('csw_legal', 'Legal name', inp('csw_legal', W.legalName, 'maxlength="120"'), e.legalName, 'Leave it the same as the company name if there is no difference.') + field('csw_type', 'Type of entity', sel('csw_type', p.entityTypes, W.entityType), e.entityType) + field('csw_group', 'Group (optional)', inp('csw_group', W.group, 'maxlength="80"'), e.group) + '</div>';
    if (W.step === 2) return '<p class="muted-text">Training references only. Type them like <code>' + esc(p.ids[0].hint) + '</code>, or leave a field empty. Real registration numbers are refused.</p><div class="form-grid">' + p.ids.map((f) => field('csw_id_' + f.k, f.l, inp('csw_id_' + f.k, W.ids[f.k] || '', 'placeholder="' + esc(f.hint) + '" maxlength="24"'), e['id_' + f.k])).join('') + '</div>' +
      (W.country === 'AE' ? '<h4>Wage Protection System profile</h4><div class="form-grid">' + field('csw_auth', 'Licensing authority', sel('csw_auth', p.authorities, W.authority)) + field('csw_bank', 'Bank or exchange house that sends the WPS file', sel('csw_bank', p.banks, W.wpsBank)) + field('csw_rtg', 'WPS routing code (practice)', inp('csw_rtg', W.wpsRouting, 'placeholder="REG-RTG-1001" maxlength="20"'), e.wpsRouting) + '</div>' : '');
    if (W.step === 3) return '<div class="form-grid">' + field('csw_branch', 'Head-office name', inp('csw_branch', W.branchName, 'maxlength="80"'), e.branchName) + field('csw_city', 'City', inp('csw_city', W.city, 'maxlength="60"'), e.city) + field('csw_region', p.regionLabel, sel('csw_region', p.regions, W.region)) + '</div>' +
      '<fieldset><legend>Weekly offs (1 to 3 days)</legend><div class="cs-days">' + DAYS.map((d) => '<label><input type="checkbox" name="csw_off" value="' + d + '"' + (W.weeklyOffs.includes(d) ? ' checked' : '') + '> ' + d + '</label>').join('') + '</div>' + (e.weeklyOffs ? '<div class="field-error" role="alert">' + esc(e.weeklyOffs) + '</div>' : '') + '</fieldset><p class="muted-text">Public holidays are added later in Organization › Calendars.</p>';
    if (W.step === 4) return '<fieldset><legend>Departments to create</legend><div class="cs-days">' + p.departments.map((d) => '<label><input type="checkbox" name="csw_dep" value="' + esc(d) + '"' + (W.departments.includes(d) ? ' checked' : '') + '> ' + esc(d) + '</label>').join('') + '</div></fieldset>' + field('csw_custom', 'Other departments (separate with commas)', inp('csw_custom', W.customDepts, 'maxlength="200"'), e.departments);
    if (W.step === 5) return '<div class="form-grid">' + field('csw_freq', 'Payroll frequency', sel('csw_freq', Object.keys(FREQ).map((k) => [k, FREQ[k]]), W.frequency), e.frequency) + field('csw_fy', 'Financial year starts in', sel('csw_fy', MONTHS.map((m, i) => [i + 1, m]), W.fyStart), e.fyStart) + field('csw_lvl', 'Payroll approval levels', sel('csw_lvl', [[1, '1 (manager only)'], [2, '2 (manager and payroll approver)'], [3, '3 (adds a director)']], W.payrollLevels), e.payrollLevels, 'Maker-checker: the person who prepares payroll never approves it.') +
      field('csw_cut', 'Attendance cut-off day of the month', inp('csw_cut', W.cutoffDay, 'inputmode="numeric" maxlength="2"'), e.cutoffDay) + field('csw_pay', 'Salary pay day', inp('csw_pay', W.payDay, 'inputmode="numeric" maxlength="2"'), e.payDay, W.country === 'AE' ? 'UAE: salary is due on the day the contract says; WPS timing rules count days from it.' : '') + '</div>';
    const dl = deptList(W); const row = (a, b) => '<tr><th scope="row">' + esc(a) + '</th><td>' + esc(b) + '</td></tr>';
    return '<table class="data-table"><tbody>' + row('Company', W.name + ' (' + p.name + ')') + row('Legal entity', W.legalName + ' · ' + W.entityType) + row('Registrations', p.ids.map((f) => W.ids[f.k] ? f.l + ': ' + W.ids[f.k] : '').filter(Boolean).join('; ') || 'none entered') + (W.country === 'AE' ? row('WPS', W.authority + ' · ' + W.wpsBank + (W.wpsRouting ? ' · ' + W.wpsRouting : '')) : '') + row('Head office', W.branchName + ', ' + W.city + ', ' + W.region) + row('Weekly offs', W.weeklyOffs.join(', ')) + row('Departments', dl.join(', ')) +
      row('Payroll', FREQ[W.frequency] + ' · financial year from ' + MONTHS[W.fyStart - 1] + ' · ' + W.payrollLevels + ' approval level(s) · cut-off day ' + W.cutoffDay + ' · pay day ' + W.payDay) + '</tbody></table>' + (Object.keys(errs).length ? '<div class="field-error" role="alert">Go back and correct: ' + esc(Object.keys(errs).map((k) => errs[k]).join('; ')) + '</div>' : '');
  }
  function collect() {
    if (!W || done) return; const g = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; }; const set = (k, id) => { const v = g(id); if (v !== undefined) W[k] = v; };
    if (W.step === 1) { const r = document.querySelector('input[name="csw_country"]:checked'); if (r && r.value !== W.country) { const keep = { name: g('csw_name'), legalName: g('csw_legal'), group: g('csw_group') }; const b = blank(r.value); Object.assign(W, b, keep, { step: 1 }); } set('name', 'csw_name'); set('legalName', 'csw_legal'); set('entityType', 'csw_type'); set('group', 'csw_group'); if (!str(W.legalName) && str(W.name)) { /* default applied on Next */ } }
    if (W.step === 2) { PROFILES[W.country].ids.forEach((f) => { const v = g('csw_id_' + f.k); if (v !== undefined) W.ids[f.k] = v.trim().toUpperCase(); }); set('authority', 'csw_auth'); set('wpsBank', 'csw_bank'); const r = g('csw_rtg'); if (r !== undefined) W.wpsRouting = r.trim().toUpperCase(); }
    if (W.step === 3) { set('branchName', 'csw_branch'); set('city', 'csw_city'); set('region', 'csw_region'); W.weeklyOffs = Array.from(document.querySelectorAll('input[name="csw_off"]:checked')).map((x) => x.value); }
    if (W.step === 4) { W.departments = Array.from(document.querySelectorAll('input[name="csw_dep"]:checked')).map((x) => x.value); set('customDepts', 'csw_custom'); }
    if (W.step === 5) { set('frequency', 'csw_freq'); W.fyStart = +g('csw_fy') || W.fyStart; W.payrollLevels = +g('csw_lvl') || W.payrollLevels; W.cutoffDay = g('csw_cut'); W.payDay = g('csw_pay'); }
  }
  function paint() {
    const host = document.getElementById('csDialog'); if (!host) return;
    host.innerHTML = '<div class="cs-head"><h2 id="csTitle">Create company</h2><button type="button" class="btn" data-cs="close" aria-label="Close">\u2715</button></div>' +
      (done ? '' : '<ol class="cs-steps" aria-label="Steps">' + STEPS.map((n, i) => '<li class="' + (i + 1 === W.step ? 'is-now' : i + 1 < W.step ? 'is-done' : '') + '"' + (i + 1 === W.step ? ' aria-current="step"' : '') + '><span>' + (i + 1 < W.step ? '\u2713' : i + 1) + '</span>' + esc(STEPS[i]) + '</li>').join('') + '</ol>') +
      '<div class="cs-body" id="csBody">' + body() + '</div><div class="cs-foot">' + (done ? '<button type="button" class="btn btn-primary" data-cs="close">Done</button>' : (W.step > 1 ? '<button type="button" class="btn" data-cs="back">Back</button>' : '<span></span>') + (W.step < 6 ? '<button type="button" class="btn btn-primary" data-cs="next">Next</button>' : '<button type="button" class="btn btn-primary" data-cs="create">Create company</button>')) + '</div>';
    const f = host.querySelector('input:not([type=radio]):not([type=checkbox]), select, button[data-cs="next"], button[data-cs="create"], button[data-cs="close"]'); if (f) f.focus();
  }
  function actor() { try { return (Auth.getSession() || {}).username || 'unknown'; } catch (e) { return 'unknown'; } }
  function onClick(ev) {
    const b = ev.target.closest('[data-cs]'); if (!b) { if (ev.target.id === 'csOverlay') close(); return; } const a = b.getAttribute('data-cs'); collect();
    if (a === 'close') return close();
    if (a === 'back') { errs = {}; W.step = Math.max(1, W.step - 1); return paint(); }
    if (a === 'next') { if (W.step === 1 && !str(W.legalName)) W.legalName = str(W.name); errs = validateStep(OrgStore.state(), W, W.step); if (Object.keys(errs).length) return paint(); W.step += 1; errs = {}; return paint(); }
    if (a === 'create') {
      const res = build(OrgStore.state(), W, actor()); if (!res.ok) { errs = res.errors; W.step = res.at === 1 && !errs.name && !errs.legalName ? 6 : Math.min(res.at, 6); if (W.step === 6 || res.at > 5) W.step = 6; paint(); return; }
      OrgStore.commit({ ok: true, state: res.state, audit: res.audits[0] }); res.audits.slice(1).forEach((x) => OrgStore.logAudit(x));
      const all = Storage.get('org_statutory', {}); all[res.ids.company] = res.statutory; Storage.set('org_statutory', all);
      done = { name: W.name, ids: res.ids }; try { Shell.setContext({ country: W.country, company: res.ids.company }); Shell.renderContext(); if (Router.current === 'dashboard') Shell.renderOverview(); } catch (e) { /* shell not ready */ }
      try { Toast.show(W.name + ' created.', 'success'); } catch (e) { /* toast optional */ } if (after) after(res.ids.company); paint();
    }
  }
  function onKey(ev) { if (ev.key === 'Escape') { ev.preventDefault(); close(); return; } if (ev.key === 'Tab') { const el = Array.from(document.querySelectorAll('#csDialog button, #csDialog input, #csDialog select')).filter((x) => !x.disabled); if (!el.length) return; const first = el[0], last = el[el.length - 1]; if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); } } }
  function close() { const o = document.getElementById('csOverlay'); if (o) o.remove(); document.removeEventListener('keydown', onKey, true); W = null; done = null; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function open(cb, country) {
    if (document.getElementById('csOverlay')) return; W = blank(country); errs = {}; done = null; after = cb || null; lastFocus = document.activeElement;
    const o = document.createElement('div'); o.id = 'csOverlay'; o.className = 'cs-overlay'; o.innerHTML = '<div id="csDialog" class="cs-dialog" role="dialog" aria-modal="true" aria-labelledby="csTitle"></div>'; document.body.appendChild(o);
    o.addEventListener('click', onClick); o.addEventListener('change', (ev) => { if (ev.target.name === 'csw_country') { collect(); paint(); } }); document.addEventListener('keydown', onKey, true); paint();
  }
  root.CompanySetupUi = { open, close, _state: () => W };
})(typeof self !== 'undefined' ? self : this);
