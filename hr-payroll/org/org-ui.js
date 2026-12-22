/* Dot Ecosystem Organization — storage adapter (OrgStore) and workspace UI (OrgWorkspace).
 * Depends on OrgEngine and the app globals (Storage, Utils, Toast, Confirm, Auth). All dynamic values are HTML-escaped.
 * Access control is client-side only (training-grade). Fictional practice data. */
const OrgStore = (function () {
  'use strict';
  const O = () => OrgEngine; const K = { state: 'org_state', assign: 'org_assignments', audit: 'org_audit' };
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const session = () => safe(() => Auth.getSession(), null);
  const actor = () => (session() || {}).username || 'unknown';
  function state() { let s = Storage.get(K.state, null); if (!s || !Array.isArray(s.companies) || !s.counters) { s = O().seed(); if (session()) Storage.set(K.state, s); } return s; }
  function assignments() { let a = Storage.get(K.assign, null); if (!a || typeof a !== 'object' || Array.isArray(a)) { a = O().seedAssignments(); if (session()) Storage.set(K.assign, a); } return a; }
  function auditLog() { return Storage.get(K.audit, []); }
  function logAudit(entry) { const l = auditLog(); l.unshift(entry); Storage.set(K.audit, l.slice(0, 300)); if (typeof AuditLog !== 'undefined' && AuditLog.log) safe(() => AuditLog.log('Organization', entry.action, entry.kind + ' ' + entry.id, entry.detail)); }
  /* Persist the result of an engine call (create/update/remove). */
  function commit(r) { if (r && r.ok) { Storage.set(K.state, r.state); logAudit(r.audit); } return r; }
  function employees(country) {
    if (country === 'IN') return safe(() => EmployeeModule.getAll(), []).map((e) => ({ id: e.id, name: e.name, status: e.status, department: e.department, title: e.designation }));
    const list = Storage.get('uae_employees', null) || safe(() => UaeModel.seedEmployees(), []); return list.map((e) => ({ id: e.empNo, name: e.name, status: e.status, department: e.department, title: e.title }));
  }
  function scoped(country, companyId) { const s = state(), a = assignments(); return O().inCompany(s, a, country, employees(country), (e) => e.id, companyId); }
  function assignedOf(companyId) { const s = state(), a = assignments(); const out = []; ['IN', 'AE'].forEach((c) => O().inCompany(s, a, c, employees(c).filter((e) => e.status === 'Active'), (e) => e.id, companyId).forEach((e) => out.push(Object.assign({ departmentId: '', positionId: '' }, a[O().empKey(c, e.id)] || {})))); return out; }
  function usage() { return Object.values(assignments()); }
  function assign(country, id, a) {
    const errors = O().validateAssignment(state(), a); if (Object.keys(errors).length) return { ok: false, errors };
    const co = O().get(state(), 'company', a.companyId); if (co.country !== country) return { ok: false, errors: { companyId: 'This employee is in ' + O().COUNTRIES[country].name + ' — choose a company in the same country' } };
    const all = assignments(); const key = O().empKey(country, id); const before = all[key]; all[key] = { companyId: a.companyId, branchId: a.branchId || '', departmentId: a.departmentId || '', positionId: a.positionId || '' }; Storage.set(K.assign, all);
    logAudit({ at: new Date().toISOString(), by: actor(), action: 'Assigned', kind: 'employee', id: key, detail: (before ? JSON.stringify(before) + ' → ' : '') + JSON.stringify(all[key]) }); return { ok: true };
  }
  /* Six fictional India employees (the India Employee Master has no seed data). Only when it is empty. No real-looking identity or bank values. */
  function loadIndiaPractice() {
    if (typeof EmployeeModule === 'undefined') return { ok: false, error: 'Employee Master is not available' };
    if (EmployeeModule.getAll().length) return { ok: false, error: 'The India Employee Master already has records — practice employees are only added to an empty master.' };
    const rows = [
      ['Anita Menon', 'HR Head', 'IN-01', 'BR-IN-01-KOC', 'DP-IN-01-HR', 'PS-IN-01-HRH', 90000, 'Kerala', 'Kochi', ''], ['Rahul Varma', 'HR Executive', 'IN-01', 'BR-IN-01-KOC', 'DP-IN-01-HR', 'PS-IN-01-HRE', 38000, 'Kerala', 'Kochi', 0],
      ['Sneha Pillai', 'Engineering Manager', 'IN-01', 'BR-IN-01-BLR', 'DP-IN-01-ENG', 'PS-IN-01-ENM', 140000, 'Karnataka', 'Bengaluru', ''], ['Arjun Nair', 'Software Engineer', 'IN-01', 'BR-IN-01-BLR', 'DP-IN-01-ENG', 'PS-IN-01-SWE', 72000, 'Karnataka', 'Bengaluru', 2],
      ['Karthik Raman', 'Operations Manager', 'IN-02', 'BR-IN-02-CBE', 'DP-IN-02-OPS', 'PS-IN-02-OM', 85000, 'Tamil Nadu', 'Coimbatore', ''], ['Divya Iyer', 'Line Supervisor', 'IN-02', 'BR-IN-02-CBE', 'DP-IN-02-OPS', 'PS-IN-02-SUP', 26000, 'Tamil Nadu', 'Coimbatore', 4]];
    const s = state(); const list = []; const all = assignments(); const ids = [];
    rows.forEach((r) => {
      const id = EmployeeModule.nextId(); ids.push(id); const dept = O().get(s, 'department', r[4]); const now = Date.now();
      list.push({ id, joiningId: 'REG-' + id, offerId: '', selectionId: null, screeningId: null, resumeId: '', vacancyId: '', name: r[0], phone: '0000000000', email: id.toLowerCase() + '@example.invalid', address: 'Fictional practice address', emergencyContactName: 'Practice Contact', emergencyContactPhone: '0000000000', photoFileName: '',
        designation: r[1], department: dept.name, manager: '', reportingManagerId: '', officialEmail: id.toLowerCase() + '@dotecosystem.example', salary: r[6], attendanceRule: ATTENDANCE_RULES[0], leavePolicy: LEAVE_POLICIES[0], shift: SHIFTS[0],
        bankName: 'Dot Training Bank (fictional)', accountNumber: 'TRAINING-ACC-' + id.slice(-4), ifsc: 'TRAINING-IFSC', pan: 'TRNXX' + id.slice(-4) + 'Z', state: r[7], city: r[8], taxRegime: 'new', rentPaidMonthly: 0, declared80CAnnual: 0, status: 'Active', practice: true, dateOfJoining: '2024-06-03', createdAt: now, updatedAt: now });
      all[O().empKey('IN', id)] = { companyId: r[2], branchId: r[3], departmentId: r[4], positionId: r[5] };
    });
    list[1].reportingManagerId = list[0].id; list[1].manager = list[0].name; list[3].reportingManagerId = list[2].id; list[3].manager = list[2].name; list[5].reportingManagerId = list[4].id; list[5].manager = list[4].name;
    EmployeeModule.saveAll(list); Storage.set(K.assign, all); logAudit({ at: new Date().toISOString(), by: actor(), action: 'Loaded practice', kind: 'employee', id: 'IN', detail: ids.length + ' fictional India employees' }); return { ok: true, count: ids.length };
  }
  return { state, assignments, auditLog, commit, employees, scoped, assignedOf, usage, assign, loadIndiaPractice, logAudit, actor, K };
})();

const OrgWorkspace = (function () {
  'use strict';
  const O = () => OrgEngine, S = () => OrgStore, esc = (s) => Utils.escapeHtml(s === undefined || s === null ? '' : String(s));
  let tab = 'overview', form = null, assignForm = null, calcResult = null, showAllEmp = false, bound = false;
  const COUNTRY_NAMES = { IN: 'India', AE: 'United Arab Emirates' };
  const ctx = () => { const s = S().state(); let id = null; try { id = Shell.context().company; } catch (e) { /* shell not ready */ } const c = O().get(s, 'company', id) || s.companies[0]; return { s, company: c, entity: O().entityForCompany(s, c.id) }; };
  const money = (minor, cur) => (minor / 100).toLocaleString(cur === 'AED' ? 'en-AE' : 'en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* ---------- schema-driven forms ---------- */
  const optsOf = (o) => (typeof o === 'function' ? o() : o);
  function fieldsFor(kind, c) {
    const s = c.s, co = c.company; const ents = Object.fromEntries(s.entities.filter((e) => e.companyId === co.id).map((e) => [e.id, e.legalName]));
    const cals = Object.fromEntries(s.calendars.filter((x) => x.companyId === co.id).map((x) => [x.id, x.name])); const depts = Object.fromEntries([['', '— None (top level) —']].concat(s.departments.filter((d) => d.companyId === co.id).map((d) => [d.id, d.name])));
    const deptReq = Object.fromEntries(s.departments.filter((d) => d.companyId === co.id).map((d) => [d.id, d.name])); const poss = Object.fromEntries([['', '— None (reports to no one) —']].concat(s.positions.filter((p) => p.companyId === co.id).map((p) => [p.id, p.title])));
    const status = { Active: 'Active', Inactive: 'Inactive' };
    if (kind === 'company') return [{ k: 'name', l: 'Company name', req: 1 }, { k: 'country', l: 'Country', t: 'select', o: { IN: 'India', AE: 'United Arab Emirates' } }, { k: 'group', l: 'Group (optional)' }, { k: 'status', l: 'Status', t: 'select', o: status }, { k: 'note', l: 'Note (optional)' }];
    if (kind === 'entity') return [{ k: 'legalName', l: 'Legal entity name', req: 1 }, { k: 'registrationRef', l: 'Registration reference (fictional REG-XX-####)', req: 1 }, { k: 'currency', l: 'Currency', t: 'select', o: { INR: 'INR', AED: 'AED' } }, { k: 'payrollFrequency', l: 'Payroll frequency', t: 'select', o: O().FREQUENCIES }, { k: 'financialYearStartMonth', l: 'Financial year starts in month (1–12)', t: 'number' }, { k: 'calendarId', l: 'Company calendar', t: 'select', o: cals }, { k: 'status', l: 'Status', t: 'select', o: status }];
    if (kind === 'branch') return [{ k: 'name', l: 'Branch / work location name', req: 1 }, { k: 'entityId', l: 'Legal entity', t: 'select', o: ents }, { k: 'city', l: 'City', req: 1 }, { k: 'region', l: co.country === 'IN' ? 'State' : 'Emirate', req: 1 }, { k: 'type', l: 'Location type', t: 'select', o: Object.fromEntries(['Head office', 'Branch', 'Factory', 'Warehouse', 'Remote hub'].map((x) => [x, x])) }, { k: 'status', l: 'Status', t: 'select', o: status }];
    if (kind === 'department') return [{ k: 'name', l: 'Department name', req: 1 }, { k: 'parentId', l: 'Parent department', t: 'select', o: depts }, { k: 'status', l: 'Status', t: 'select', o: status }];
    if (kind === 'position') return [{ k: 'title', l: 'Position title', req: 1 }, { k: 'departmentId', l: 'Department', t: 'select', o: deptReq }, { k: 'grade', l: 'Grade', req: 1 }, { k: 'headcount', l: 'Approved headcount', t: 'number' }, { k: 'reportsToPositionId', l: 'Reports to (position)', t: 'select', o: poss }, { k: 'status', l: 'Status', t: 'select', o: status }];
    return [{ k: 'name', l: 'Calendar name', req: 1 }, { k: 'status', l: 'Status', t: 'select', o: status }];
  }
  const blank = (kind, c) => {
    const s = c.s, co = c.company, first = (l) => (l[0] ? l[0].id : '');
    if (kind === 'company') return { name: '', country: co.country, group: '', status: 'Active', note: '' };
    if (kind === 'entity') return { companyId: co.id, legalName: '', registrationRef: '', currency: O().COUNTRIES[co.country].currency, payrollFrequency: 'monthly', financialYearStartMonth: co.country === 'IN' ? 4 : 1, calendarId: first(s.calendars.filter((x) => x.companyId === co.id)), status: 'Active', approvalRules: Object.fromEntries(Object.keys(O().APPROVAL_TYPES).map((t) => [t, { levels: 1, extraLevelAboveMinor: null }])) };
    if (kind === 'branch') return { companyId: co.id, entityId: first(s.entities.filter((e) => e.companyId === co.id)), name: '', city: '', region: '', type: 'Branch', status: 'Active' };
    if (kind === 'department') return { companyId: co.id, name: '', parentId: '', status: 'Active' };
    if (kind === 'position') return { companyId: co.id, departmentId: first(s.departments.filter((d) => d.companyId === co.id)), title: '', grade: '', headcount: 1, reportsToPositionId: '', status: 'Active' };
    return { companyId: co.id, name: '', weeklyOffs: co.country === 'AE' ? ['Saturday', 'Sunday'] : ['Sunday'], holidays: [], status: 'Active' };
  };
  const err = (e, k) => (e && e[k] ? '<div class="field-error" role="alert" id="org_err_' + esc(k) + '">' + esc(e[k]) + '</div>' : '');
  function fieldHtml(f, d, e) {
    const v = d[f.k] === null || d[f.k] === undefined || (typeof d[f.k] === 'number' && isNaN(d[f.k])) ? '' : d[f.k]; const id = 'org_' + f.k; const inv = e && e[f.k] ? ' aria-invalid="true" aria-describedby="org_err_' + esc(f.k) + '"' : '';
    const lab = '<label for="' + id + '">' + esc(f.l) + (f.req ? ' <span class="req" aria-hidden="true">*</span>' : '') + '</label>';
    if (f.t === 'select') return '<div class="form-field">' + lab + '<select id="' + id + '" name="' + f.k + '"' + inv + '>' + Object.keys(optsOf(f.o)).map((k) => '<option value="' + esc(k) + '"' + (String(k) === String(v) ? ' selected' : '') + '>' + esc(optsOf(f.o)[k]) + '</option>').join('') + '</select>' + err(e, f.k) + '</div>';
    return '<div class="form-field">' + lab + '<input id="' + id + '" name="' + f.k + '" type="' + (f.t === 'number' ? 'number' : 'text') + '" value="' + esc(v) + '"' + (f.t === 'number' ? ' step="1"' : ' maxlength="120"') + inv + ' />' + err(e, f.k) + '</div>';
  }
  function approvalHtml(d, e, cur) {
    return '<fieldset class="ds-fieldset"><legend>Approval rules (maker-checker levels)</legend><div class="table-scroll"><table class="data-table"><thead><tr><th>Applies to</th><th>Approval levels</th><th>Extra level above amount (' + esc(cur) + ', optional)</th></tr></thead><tbody>' +
      Object.keys(O().APPROVAL_TYPES).map((t) => { const r = (d.approvalRules || {})[t] || { levels: 1, extraLevelAboveMinor: null }; const thr = r.thrText !== undefined ? r.thrText : (r.extraLevelAboveMinor === null || r.extraLevelAboveMinor === undefined ? '' : (r.extraLevelAboveMinor / 100).toFixed(2)); const ek = 'approvalRules.' + t;
        return '<tr><td>' + esc(O().APPROVAL_TYPES[t]) + '</td><td><select id="org_ar_' + t + '_levels" aria-label="Levels for ' + esc(O().APPROVAL_TYPES[t]) + '">' + [1, 2, 3].map((n) => '<option value="' + n + '"' + (n === r.levels ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></td><td><input id="org_ar_' + t + '_thr" inputmode="decimal" value="' + esc(thr) + '" aria-label="Threshold for ' + esc(O().APPROVAL_TYPES[t]) + '"' + (e && e[ek] ? ' aria-invalid="true"' : '') + ' />' + err(e, ek) + '</td></tr>'; }).join('') + '</tbody></table></div></fieldset>';
  }
  function calendarExtras(d, e) {
    const holText = d.holidaysText !== undefined ? d.holidaysText : (d.holidays || []).map((h) => h.date + ' | ' + h.name).join('\n');
    return '<fieldset class="ds-fieldset"' + (e && e.weeklyOffs ? ' aria-invalid="true"' : '') + '><legend>Weekly offs (1–3 days)</legend><div class="ds-row">' + O().DAYS.map((x) => '<label class="ds-check"><input type="checkbox" name="weeklyOffs" value="' + x + '"' + ((d.weeklyOffs || []).includes(x) ? ' checked' : '') + ' /> ' + x + '</label>').join(' ') + '</div>' + err(e, 'weeklyOffs') + '</fieldset>' +
      '<div class="form-field"><label for="org_holidaysText">Holidays — one per line: <code>YYYY-MM-DD | Name</code></label><textarea id="org_holidaysText" rows="5"' + (e && e.holidays ? ' aria-invalid="true" aria-describedby="org_err_holidays"' : '') + '>' + esc(holText) + '</textarea>' + err(e, 'holidays') + '</div><p class="muted-text">Placeholder calendars are for training. Verify real public holidays against the official notification before using them.</p>';
  }
  function formHtml(c) {
    const f = form; const d = f.draft, e = f.errors || {}; const label = { company: 'company', entity: 'legal entity', branch: 'branch', department: 'department', position: 'position', calendar: 'calendar' }[f.kind];
    return '<div class="panel" id="orgFormPanel" role="region" aria-label="' + (f.id ? 'Edit ' : 'Add ') + esc(label) + '"><h2>' + (f.id ? 'Edit ' : 'Add ') + esc(label) + '</h2>' + (e._ ? '<div class="field-error" role="alert">' + esc(e._) + '</div>' : '') + (e.companyId ? '<div class="field-error" role="alert">' + esc(e.companyId) + '</div>' : '') +
      '<div class="form-grid">' + fieldsFor(f.kind, c).map((x) => fieldHtml(x, d, e)).join('') + '</div>' + (f.kind === 'entity' ? approvalHtml(d, e, O().COUNTRIES[c.company.country].currency) : '') + (f.kind === 'calendar' ? calendarExtras(d, e) : '') +
      '<div class="ds-row"><button type="button" class="btn btn-primary" data-org-action="save">Save ' + esc(label) + '</button> <button type="button" class="btn btn-ghost" data-org-action="cancel">Cancel</button></div></div>';
  }
  function readForm() {
    const root = document.getElementById('orgRoot'); const d = Object.assign({}, form.draft); const val = (id) => { const el = root.querySelector('#' + id); return el ? el.value : undefined; };
    fieldsFor(form.kind, ctx()).forEach((f) => { const v = val('org_' + f.k); if (v === undefined) return; d[f.k] = f.t === 'number' ? (v.trim() === '' ? NaN : Number(v)) : v; if (f.k === 'parentId' || f.k === 'reportsToPositionId') d[f.k] = v || null; });
    if (form.kind === 'entity') { d.approvalRules = {}; Object.keys(O().APPROVAL_TYPES).forEach((t) => { const txt = (val('org_ar_' + t + '_thr') || '').trim(); const minor = txt === '' ? null : O().parseMinor(txt); d.approvalRules[t] = { levels: Number(val('org_ar_' + t + '_levels')), extraLevelAboveMinor: minor === null && txt !== '' ? -1 : minor, thrText: txt }; }); }
    if (form.kind === 'calendar') { d.weeklyOffs = Array.from(root.querySelectorAll('input[name="weeklyOffs"]:checked')).map((x) => x.value); d.holidaysText = val('org_holidaysText') || ''; d.holidays = d.holidaysText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\S+)\s*(?:\|\s*)?(.*)$/.exec(l); return { date: m[1], name: (m[2] || '').trim() }; }); }
    return d;
  }
  function save() {
    const c = ctx(); const d = readForm(); const rec = JSON.parse(JSON.stringify(d)); delete rec.holidaysText;
    if (rec.approvalRules) Object.keys(rec.approvalRules).forEach((t) => delete rec.approvalRules[t].thrText);
    const r = form.id ? O().update(c.s, form.kind, form.id, rec, S().actor()) : O().create(c.s, form.kind, rec, S().actor());
    if (!r.ok) { form.draft = d; form.errors = r.errors; if (form.kind === 'entity') Object.keys(form.errors).forEach((k) => { if (/^approvalRules\./.test(k) && rec.approvalRules[k.slice(14)].extraLevelAboveMinor === -1) form.errors[k] = 'Enter an amount like 50000 or 1250.50 (max 2 decimals) or leave empty'; }); render(); const first = document.querySelector('#orgFormPanel [aria-invalid="true"]'); if (first) first.focus(); Toast.show('Please fix the highlighted fields.', 'error'); return; }
    S().commit(r); Toast.show('Saved.', 'success'); form = null; refreshShell(); render();
  }
  function refreshShell() { try { Shell.renderContext(); Shell.renderOverview(); } catch (e) { /* shell optional */ } }

  /* ---------- tabs ---------- */
  const TABS = [['overview', 'Overview'], ['companies', 'Companies & entities'], ['branches', 'Branches'], ['departments', 'Departments'], ['positions', 'Positions & reporting'], ['calendars', 'Calendars'], ['assignments', 'Employee assignment']];
  const tabsHtml = () => '<div class="local-tabs" role="tablist" aria-label="Organization sections">' + TABS.map(([k, l]) => '<button class="local-tab' + (k === tab ? ' active' : '') + '" role="tab" type="button" aria-selected="' + (k === tab) + '" data-org-action="tab" data-tab="' + k + '">' + l + '</button>').join('') + '</div>';
  const rowBtns = (kind, id) => '<td class="col-actions"><button type="button" class="btn btn-ghost btn-sm" data-org-action="edit" data-kind="' + kind + '" data-id="' + esc(id) + '">Edit</button> <button type="button" class="btn btn-danger-ghost btn-sm" data-org-action="delete" data-kind="' + kind + '" data-id="' + esc(id) + '">Delete</button></td>';
  const badge = (st) => '<span class="badge ' + (st === 'Active' ? 'badge-success' : 'badge-neutral') + '">' + esc(st) + '</span>';
  const table = (heads, rows, empty) => rows.length ? '<div class="table-scroll"><table class="data-table"><thead><tr>' + heads.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>' : '<div class="empty-state"><p>' + esc(empty) + '</p></div>';
  const addBtn = (kind, label) => '<button type="button" class="btn btn-primary" data-org-action="add" data-kind="' + kind + '">' + esc(label) + '</button>';
  const ul = (nodes, f) => nodes.length ? '<ul class="ds-tree" role="list">' + nodes.map((n) => '<li>' + f(n) + ul(n.children, f) + '</li>').join('') + '</ul>' : '';
  const scopeNote = (c) => '<p class="muted-text">Showing <strong>' + esc(c.company.name) + '</strong> (' + esc(c.company.id) + '). Use the Company selector in the top bar to switch.</p>';

  function overviewTab(c) {
    const s = c.s, co = c.company, en = c.entity; const emps = S().scoped(co.country, co.id); const active = emps.filter((e) => e.status === 'Active').length; const hc = O().headcount(s, co.id, S().assignedOf(co.id));
    const cal = en ? O().get(s, 'calendar', en.calendarId) : null; const deptName = (id) => (O().get(s, 'department', id) || {}).name || id;
    const facts = en ? '<dl class="ds-dl"><dt>Legal entity</dt><dd>' + esc(en.legalName) + ' <span class="muted-text">(' + esc(en.registrationRef) + ')</span></dd><dt>Currency</dt><dd>' + esc(en.currency) + '</dd><dt>Payroll frequency</dt><dd>' + esc(O().FREQUENCIES[en.payrollFrequency]) + '</dd><dt>Financial year starts</dt><dd>month ' + esc(en.financialYearStartMonth) + '</dd><dt>Calendar</dt><dd>' + esc(cal ? cal.name : '—') + (cal ? ' · weekly off: ' + esc(cal.weeklyOffs.join(', ')) + ' · ' + cal.holidays.length + ' holidays' : '') + '</dd><dt>Payroll approval</dt><dd>' + en.approvalRules.payroll.levels + ' level(s)</dd></dl>' : '<p>No active legal entity yet. Add one in “Companies &amp; entities”.</p>';
    const labBtn = co.country === 'AE' ? (s.uaeLabCompanyId === co.id ? '<span class="badge badge-info">UAE Payroll Lab company</span>' : '<button type="button" class="btn btn-ghost btn-sm" data-org-action="set-lab">Use for UAE Payroll Lab</button>') : '';
    const practice = co.country === 'IN' && !S().employees('IN').length ? '<div class="panel ds-notice"><strong>No India employees yet.</strong> India employees normally come from the recruitment → joining pipeline. <button type="button" class="btn btn-ghost btn-sm" data-org-action="load-practice">Load 6 fictional practice employees</button></div>' : '';
    const hcRows = hc.rows.map((r) => '<tr><td>' + esc(r.title) + '</td><td>' + esc(deptName(r.departmentId)) + '</td><td class="ds-num">' + r.approved + '</td><td class="ds-num">' + r.filled + '</td><td class="ds-num">' + r.vacant + '</td><td>' + (r.over ? '<span class="badge badge-warning">Over by ' + r.over + '</span>' : r.vacant ? '<span class="badge badge-info">Open</span>' : '<span class="badge badge-success">Full</span>') + '</td></tr>');
    const log = S().auditLog().slice(0, 8);
    return practice + scopeNote(c) + '<div class="panel"><div class="panel-header"><h2>' + esc(co.name) + '</h2><span>' + badge(co.status) + ' ' + labBtn + '</span></div>' + facts + '<p><strong>' + emps.length + '</strong> employees in this company (' + active + ' active) · <strong>' + s.branches.filter((b) => b.companyId === co.id).length + '</strong> branches · <strong>' + s.departments.filter((d) => d.companyId === co.id).length + '</strong> departments · <strong>' + s.positions.filter((p) => p.companyId === co.id).length + '</strong> positions</p></div>' +
      '<div class="panel table-panel"><div class="panel-header"><h2>Headcount: approved vs filled</h2><span class="panel-header-tag">Active employees with an assigned position</span></div>' + table(['Position', 'Department', 'Approved', 'Filled', 'Vacant', 'Status'], hcRows, 'No positions defined for this company yet.') + '<p class="muted-text">Total approved ' + hc.total.approved + ' · filled ' + hc.total.filled + ' · vacant ' + hc.total.vacant + ' · over-filled ' + hc.total.over + ' · active employees without a position ' + hc.unassigned + '</p></div>' +
      '<div class="ds-ov-grid"><div class="panel"><div class="panel-header"><h2>Department hierarchy</h2></div>' + (ul(O().deptTree(s, co.id), (n) => esc(n.name) + (n.status === 'Active' ? '' : ' (inactive)')) || '<p class="muted-text">No departments.</p>') + '</div><div class="panel"><div class="panel-header"><h2>Reporting lines</h2></div>' + (ul(O().positionTree(s, co.id), (n) => esc(n.title) + ' <span class="muted-text">· ' + esc(deptName(n.departmentId)) + ' · HC ' + n.headcount + '</span>') || '<p class="muted-text">No positions.</p>') + '</div></div>' +
      '<div class="panel"><div class="panel-header"><h2>Recent organization changes</h2></div>' + (log.length ? '<ul class="ds-log" role="list">' + log.map((l) => '<li><span class="muted-text">' + esc(l.at.slice(0, 16).replace('T', ' ')) + ' UTC</span> · ' + esc(l.by) + ' · ' + esc(l.action) + ' ' + esc(l.kind) + ' <code>' + esc(l.id) + '</code> — ' + esc(l.detail) + '</li>').join('') + '</ul>' : '<p class="muted-text">No changes yet.</p>') + '</div>';
  }
  function companiesTab(c) {
    const s = c.s; const rows = s.companies.map((x) => '<tr><td><code>' + esc(x.id) + '</code></td><td>' + esc(x.name) + '<div class="muted-text">' + esc(x.group || '') + '</div></td><td>' + esc(COUNTRY_NAMES[x.country]) + '</td><td>' + badge(x.status) + '</td>' + rowBtns('company', x.id) + '</tr>');
    const ents = s.entities.filter((e) => e.companyId === c.company.id).map((e) => '<tr><td><code>' + esc(e.id) + '</code></td><td>' + esc(e.legalName) + '<div class="muted-text">' + esc(e.registrationRef) + '</div></td><td>' + esc(e.currency) + ' · ' + esc(O().FREQUENCIES[e.payrollFrequency]) + '</td><td>Payroll ' + e.approvalRules.payroll.levels + ' level(s)' + (e.approvalRules.payroll.extraLevelAboveMinor != null ? ' +1 above ' + money(e.approvalRules.payroll.extraLevelAboveMinor, e.currency) : '') + '</td>' + rowBtns('entity', e.id) + '</tr>');
    return '<div class="panel table-panel"><div class="panel-header"><h2>Companies</h2><span><button type="button" class="btn btn-primary" data-org-action="wizard">Create company (guided)</button> ' + addBtn('company', 'Add company (quick)') + '</span></div>' + table(['ID', 'Company', 'Country', 'Status', 'Actions'], rows, 'No companies.') + '</div>' +
      '<div class="panel table-panel"><div class="panel-header"><h2>Legal entities — ' + esc(c.company.name) + '</h2>' + addBtn('entity', 'Add legal entity') + '</div>' + table(['ID', 'Legal entity', 'Currency · frequency', 'Approval', 'Actions'], ents, 'No legal entities for this company.') + '</div>';
  }
  function branchesTab(c) { const rows = c.s.branches.filter((b) => b.companyId === c.company.id).map((b) => '<tr><td><code>' + esc(b.id) + '</code></td><td>' + esc(b.name) + '</td><td>' + esc(b.city) + ', ' + esc(b.region) + '</td><td>' + esc(b.type) + '</td><td>' + esc((O().get(c.s, 'entity', b.entityId) || {}).legalName) + '</td><td>' + badge(b.status) + '</td>' + rowBtns('branch', b.id) + '</tr>'); return scopeNote(c) + '<div class="panel table-panel"><div class="panel-header"><h2>Branches &amp; work locations</h2>' + addBtn('branch', 'Add branch') + '</div>' + table(['ID', 'Name', 'Location', 'Type', 'Legal entity', 'Status', 'Actions'], rows, 'No branches for this company.') + '</div>'; }
  function departmentsTab(c) { const rows = c.s.departments.filter((d) => d.companyId === c.company.id).map((d) => '<tr><td><code>' + esc(d.id) + '</code></td><td>' + esc(d.name) + '</td><td>' + esc(d.parentId ? (O().get(c.s, 'department', d.parentId) || {}).name : '—') + '</td><td>' + badge(d.status) + '</td>' + rowBtns('department', d.id) + '</tr>'); return scopeNote(c) + '<div class="panel table-panel"><div class="panel-header"><h2>Departments</h2>' + addBtn('department', 'Add department') + '</div>' + table(['ID', 'Department', 'Parent', 'Status', 'Actions'], rows, 'No departments for this company.') + '</div>'; }
  function positionsTab(c) {
    const rows = c.s.positions.filter((p) => p.companyId === c.company.id).map((p) => { const chain = O().reportingChain(c.s, p.id).slice(1).map((id) => (O().get(c.s, 'position', id) || {}).title); return '<tr><td><code>' + esc(p.id) + '</code></td><td>' + esc(p.title) + '</td><td>' + esc((O().get(c.s, 'department', p.departmentId) || {}).name) + '</td><td>' + esc(p.grade) + '</td><td class="ds-num">' + p.headcount + '</td><td>' + esc(chain.length ? chain.join(' → ') : 'Top of hierarchy') + '</td><td>' + badge(p.status) + '</td>' + rowBtns('position', p.id) + '</tr>'; });
    return scopeNote(c) + '<div class="panel table-panel"><div class="panel-header"><h2>Positions &amp; reporting lines</h2>' + addBtn('position', 'Add position') + '</div>' + table(['ID', 'Title', 'Department', 'Grade', 'Approved HC', 'Reporting chain', 'Status', 'Actions'], rows, 'No positions for this company.') + '</div>';
  }
  function calendarsTab(c) {
    const cals = c.s.calendars.filter((x) => x.companyId === c.company.id); const rows = cals.map((x) => '<tr><td><code>' + esc(x.id) + '</code></td><td>' + esc(x.name) + '</td><td>' + esc(x.weeklyOffs.join(', ')) + '</td><td class="ds-num">' + x.holidays.length + '</td>' + rowBtns('calendar', x.id) + '</tr>');
    const sel = cals.length ? '<div class="form-grid"><div class="form-field"><label for="org_calId">Calendar</label><select id="org_calId">' + cals.map((x) => '<option value="' + esc(x.id) + '"' + (calcResult && calcResult.calId === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div><div class="form-field"><label for="org_calFrom">From</label><input type="date" id="org_calFrom" value="' + esc(calcResult ? calcResult.from : '') + '" /></div><div class="form-field"><label for="org_calTo">To</label><input type="date" id="org_calTo" value="' + esc(calcResult ? calcResult.to : '') + '" /></div></div><button type="button" class="btn btn-ghost" data-org-action="calc-days">Count working days</button>' : '';
    const r = calcResult && calcResult.res; const out = r ? (r.ok ? '<div role="status" class="ds-result"><strong>' + r.workingDays + ' working days</strong> out of ' + r.calendarDays + ' calendar days (' + r.weeklyOffs + ' weekly off, ' + r.holidays + ' holidays; a holiday that falls on a weekly off is counted once).</div>' : '<div class="field-error" role="alert">' + esc(r.error) + '</div>') : '';
    return scopeNote(c) + '<div class="panel table-panel"><div class="panel-header"><h2>Company calendars</h2>' + addBtn('calendar', 'Add calendar') + '</div>' + table(['ID', 'Name', 'Weekly off', 'Holidays', 'Actions'], rows, 'No calendars for this company.') + '</div><div class="panel"><h2>Working-day checker</h2>' + sel + out + '</div>';
  }
  function assignmentsTab(c) {
    const co = c.company; const emps = S().employees(co.country); const a = S().assignments(); const s = c.s;
    const list = emps.filter((e) => showAllEmp || O().companyOf(s, a, co.country, e.id) === co.id);
    const rows = list.map((e) => { const x = a[O().empKey(co.country, e.id)] || {}; const cid = O().companyOf(s, a, co.country, e.id); return '<tr><td><code>' + esc(e.id) + '</code></td><td>' + esc(e.name) + '</td><td>' + esc((O().get(s, 'company', cid) || {}).name) + (x.companyId ? '' : ' <span class="badge badge-neutral">default</span>') + '</td><td>' + esc((O().get(s, 'branch', x.branchId) || {}).name || '—') + '</td><td>' + esc((O().get(s, 'department', x.departmentId) || {}).name || e.department || '—') + '</td><td>' + esc((O().get(s, 'position', x.positionId) || {}).title || '—') + '</td><td>' + esc(e.status) + '</td><td class="col-actions"><button type="button" class="btn btn-ghost btn-sm" data-org-action="assign" data-id="' + esc(e.id) + '">Assign</button></td></tr>'; });
    let f = '';
    if (assignForm) { const d = assignForm.draft, er = assignForm.errors || {}; const comps = Object.fromEntries(s.companies.filter((x) => x.country === co.country).map((x) => [x.id, x.name])); const cid = d.companyId;
      const sel = (k, label, opts) => '<div class="form-field"><label for="org_a_' + k + '">' + label + '</label><select id="org_a_' + k + '"' + (er[k] ? ' aria-invalid="true" aria-describedby="org_err_' + k + '"' : '') + '>' + Object.keys(opts).map((o) => '<option value="' + esc(o) + '"' + (o === (d[k] || '') ? ' selected' : '') + '>' + esc(opts[o]) + '</option>').join('') + '</select>' + err(er, k) + '</div>';
      f = '<div class="panel" id="orgAssignPanel" role="region" aria-label="Assign employee"><h2>Assign ' + esc(assignForm.id) + '</h2><div class="form-grid">' + sel('companyId', 'Company', comps) + sel('branchId', 'Branch', Object.assign({ '': '— None —' }, Object.fromEntries(s.branches.filter((b) => b.companyId === cid).map((b) => [b.id, b.name])))) + sel('departmentId', 'Department', Object.assign({ '': '— None —' }, Object.fromEntries(s.departments.filter((x) => x.companyId === cid).map((x) => [x.id, x.name])))) + sel('positionId', 'Position', Object.assign({ '': '— None —' }, Object.fromEntries(s.positions.filter((p) => p.companyId === cid && (!d.departmentId || p.departmentId === d.departmentId)).map((p) => [p.id, p.title])))) + '</div><div class="ds-row"><button type="button" class="btn btn-primary" data-org-action="assign-save">Save assignment</button> <button type="button" class="btn btn-ghost" data-org-action="assign-cancel">Cancel</button></div></div>'; }
    return scopeNote(c) + f + '<div class="panel table-panel"><div class="panel-header"><h2>Employees — ' + esc(COUNTRY_NAMES[co.country]) + '</h2><label class="ds-check"><input type="checkbox" id="org_showAll"' + (showAllEmp ? ' checked' : '') + ' data-org-action="toggle-all" /> Show employees of all ' + esc(COUNTRY_NAMES[co.country]) + ' companies</label></div>' + table(['ID', 'Name', 'Company', 'Branch', 'Department', 'Position', 'Status', 'Actions'], rows, 'No employees in this company. Employees without an assignment belong to the first active ' + COUNTRY_NAMES[co.country] + ' company by default.') + '<p class="muted-text">India employees come from the Joining pipeline (or the practice loader on the Overview tab); UAE employees from the UAE Employee Master.</p></div>';
  }

  function render() {
    const root = document.getElementById('orgRoot'); if (!root) return; const c = ctx(); const t = { overview: overviewTab, companies: companiesTab, branches: branchesTab, departments: departmentsTab, positions: positionsTab, calendars: calendarsTab, assignments: assignmentsTab }[tab];
    root.innerHTML = '<div class="panel ds-notice"><strong>TRAINING / FICTIONAL.</strong> Companies, entities, registration references and employees are fictional practice data. Access control in this simulator is client-side and for training only.</div>' + tabsHtml() + (form ? formHtml(c) : '') + '<div id="orgTabBody">' + t(c) + '</div>';
    if (typeof UiKit !== 'undefined') UiKit.enhance(root);
  }
  async function onAction(el) {
    const a = el.getAttribute('data-org-action'); const c = ctx();
    if (a === 'tab') { tab = el.getAttribute('data-tab'); form = null; assignForm = null; render(); return; }
    if (a === 'wizard') { CompanySetupUi.open(() => render()); return; }
    if (a === 'add') { const kind = el.getAttribute('data-kind'); form = { kind, id: null, draft: blank(kind, c), errors: {} }; render(); const first = document.querySelector('#orgFormPanel input, #orgFormPanel select'); if (first) first.focus(); return; }
    if (a === 'edit') { const kind = el.getAttribute('data-kind'), id = el.getAttribute('data-id'); const rec = O().get(c.s, kind, id); if (!rec) return; form = { kind, id, draft: JSON.parse(JSON.stringify(rec)), errors: {} }; if (form.draft.parentId === null) form.draft.parentId = ''; if (form.draft.reportsToPositionId === null) form.draft.reportsToPositionId = ''; render(); const p = document.getElementById('orgFormPanel'); if (p && p.scrollIntoView) p.scrollIntoView({ block: 'nearest' }); const first = document.querySelector('#orgFormPanel input, #orgFormPanel select'); if (first) first.focus(); return; }
    if (a === 'cancel') { form = null; render(); return; }
    if (a === 'save') { save(); return; }
    if (a === 'delete') { const kind = el.getAttribute('data-kind'), id = el.getAttribute('data-id'); const blockers = O().blockers(c.s, kind, id, S().usage()); if (blockers.length) { Toast.show('Cannot delete ' + id + ': in use by ' + blockers.join(', ') + '. Mark it Inactive instead.', 'error'); return; } const ok = await Confirm.ask('Delete ' + id + '?', 'This removes the record permanently.', 'Delete'); if (!ok) return; const r = S().commit(O().remove(S().state(), kind, id, S().usage(), S().actor())); Toast.show(r.ok ? 'Deleted.' : r.errors._, r.ok ? 'success' : 'error'); refreshShell(); render(); return; }
    if (a === 'set-lab') { const r = O().setUaeLabCompany(c.s, c.company.id, S().actor()); if (r.ok) { S().commit(r); Toast.show('UAE Payroll Lab company updated.', 'success'); } else Toast.show(r.errors._, 'error'); refreshShell(); render(); return; }
    if (a === 'load-practice') { const r = S().loadIndiaPractice(); Toast.show(r.ok ? r.count + ' fictional India employees added.' : r.error, r.ok ? 'success' : 'error'); refreshShell(); render(); return; }
    if (a === 'toggle-all') { showAllEmp = el.checked; render(); return; }
    if (a === 'calc-days') { const root = document.getElementById('orgRoot'); const calId = root.querySelector('#org_calId').value, from = root.querySelector('#org_calFrom').value, to = root.querySelector('#org_calTo').value; const cal = O().get(c.s, 'calendar', calId); calcResult = { calId, from, to, res: cal ? O().workingDays(cal, from, to) : { ok: false, error: 'Choose a calendar' } }; render(); return; }
    if (a === 'assign') { const id = el.getAttribute('data-id'); const x = S().assignments()[O().empKey(c.company.country, id)] || {}; assignForm = { id, draft: { companyId: x.companyId || O().companyOf(c.s, S().assignments(), c.company.country, id), branchId: x.branchId || '', departmentId: x.departmentId || '', positionId: x.positionId || '' }, errors: {} }; render(); const f = document.getElementById('org_a_companyId'); if (f) f.focus(); return; }
    if (a === 'assign-cancel') { assignForm = null; render(); return; }
    if (a === 'assign-save') { const root = document.getElementById('orgRoot'); const g = (k) => root.querySelector('#org_a_' + k).value; const d = { companyId: g('companyId'), branchId: g('branchId'), departmentId: g('departmentId'), positionId: g('positionId') }; const r = S().assign(c.company.country, assignForm.id, d); if (!r.ok) { assignForm.draft = d; assignForm.errors = r.errors; render(); const bad = document.querySelector('#orgAssignPanel [aria-invalid="true"]'); if (bad) bad.focus(); Toast.show('Please fix the highlighted fields.', 'error'); return; } Toast.show('Assignment saved.', 'success'); assignForm = null; refreshShell(); render(); }
  }
  function bind() {
    if (bound) return; const root = document.getElementById('orgRoot'); if (!root) return; bound = true;
    root.addEventListener('click', (e) => { const el = e.target.closest('[data-org-action]'); if (!el || el.tagName === 'INPUT') return; e.preventDefault(); onAction(el); });
    root.addEventListener('change', (e) => {
      const el = e.target; if (el.getAttribute && el.getAttribute('data-org-action') === 'toggle-all') { onAction(el); return; }
      if (assignForm && el.id && el.id.indexOf('org_a_') === 0) { const g = (k) => root.querySelector('#org_a_' + k).value; const was = assignForm.draft; const d = { companyId: g('companyId'), branchId: g('branchId'), departmentId: g('departmentId'), positionId: g('positionId') }; if (el.id === 'org_a_companyId' && d.companyId !== was.companyId) Object.assign(d, { branchId: '', departmentId: '', positionId: '' }); if (el.id === 'org_a_departmentId' && d.departmentId !== was.departmentId) d.positionId = ''; assignForm.draft = d; assignForm.errors = {}; const id = el.id; render(); const n = document.getElementById(id); if (n) n.focus(); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (form || assignForm)) { form = null; assignForm = null; render(); } });
  }
  function renderPage() { bind(); render(); }
  return { render: renderPage, _state: () => ({ tab, form, assignForm }) };
})();
