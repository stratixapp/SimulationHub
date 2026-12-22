/* Dot Ecosystem UAE Payroll Lab — UI layer. Depends on globals from script.js (Storage, Utils, Toast, Auth) and
 * UaeModel / UaeRules. All dynamic values are HTML-escaped. TRAINING / SIMULATED data only. */
const UaeWorkspace = (function () {
  'use strict';
  const K = { config: 'uae_config', emps: 'uae_employees', audit: 'uae_audit' };
  const esc = (s) => Utils.escapeHtml(s);
  const M = () => UaeModel;
  const HRS = () => UaeHours;
  const PEN = () => UaePension;
  let tab = 'config', editing = null, errors = {}, bound = false, search = '', cfgDraft = null;
  const today = () => new Date().toISOString().slice(0, 10);

  function cfg() { let c = Storage.get(K.config, null); if (!c) { c = M().defaultConfig(); Storage.set(K.config, c); } return c; }
  function emps() { let e = Storage.get(K.emps, null); if (!e) { e = M().seedEmployees(); Storage.set(K.emps, e); } return e; }
  function audit(action, detail) {
    const s = (typeof Auth !== 'undefined' && Auth.getSession && Auth.getSession()) || {};
    const log = Storage.get(K.audit, []); log.unshift({ at: new Date().toISOString(), by: s.username || 'unknown', action, detail });
    Storage.set(K.audit, log.slice(0, 200));
  }
  const err = (k) => errors[k] ? '<div class="field-error" role="alert">' + esc(errors[k]) + '</div>' : '';
  const input = (id, label, val, type, extra) => '<div class="form-field"><label for="uae_' + id + '">' + esc(label) + '</label><input id="uae_' + id + '" name="' + id + '" type="' + (type || 'text') + '" value="' + esc(val) + '" ' + (extra || '') + ' />' + err(id) + '</div>';
  const select = (id, label, val, opts) => '<div class="form-field"><label for="uae_' + id + '">' + esc(label) + '</label><select id="uae_' + id + '" name="' + id + '">' +
    Object.keys(opts).map(k => '<option value="' + esc(k) + '"' + (k === val ? ' selected' : '') + '>' + esc(opts[k]) + '</option>').join('') + '</select>' + err(id) + '</div>';
  const aed = (n) => Number(n).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dayOpts = () => Object.fromEntries(M().DAYS.map(d => [d, d]));
  const regimeOpts = () => Object.fromEntries(Object.entries(M().REGIMES).map(([k, v]) => [k, v.label]));
  const catOpts = () => M().CATEGORIES;

  function banner() {
    const c = cfg(); const sup = M().REGIMES[c.regime].supported;
    return '<div class="panel ds-notice"><strong>TRAINING / SIMULATED.</strong> All employees, banks and identifiers here are fictional practice data. Results are estimates, not legal or payroll advice.' +
      (sup ? '' : '<div class="field-error" role="alert">Company regime "' + esc(M().REGIMES[c.regime].label) + '" is <strong>unsupported</strong>: no verified rule set, so calculations are blocked rather than guessed.</div>') + '</div>';
  }
  function tabs() {
    const t = [['config', 'Configuration'], ['employees', 'Employee Master'], ['structure', 'Salary Structure'], ['leave', 'Leave'], ['runs', 'Payroll Runs'], ['wps', 'WPS Lab'], ['payslips', 'Payslips'], ['exit', 'Exit & Settlement'], ['tally', 'Tally Check'], ['excel', 'Excel Check'], ['rules', 'Rules Library']];
    return '<div class="local-tabs" role="tablist">' + t.map(([k, l]) => '<button class="local-tab' + (k === tab ? ' active' : '') + '" role="tab" aria-selected="' + (k === tab) + '" data-uae-action="tab" data-tab="' + k + '">' + l + '</button>').join('') + '</div>';
  }
  function configTab() {
    const c = cfgDraft || cfg(); const log = Storage.get(K.audit, []).slice(0, 8);
    return '<div class="panel"><h2>Company &amp; employment configuration</h2><div class="form-grid">' +
      input('legalEntity', 'Legal entity', c.legalEntity) + input('payrollEntity', 'Payroll entity', c.payrollEntity) +
      select('regime', 'Employment regime', c.regime, regimeOpts()) + input('freeZoneName', 'Free zone & applicable regime (if free zone)', c.freeZoneName) +
      input('cutOffDay', 'Payroll cut-off day', c.cutOffDay, 'number', 'min="1" max="31"') + input('paymentDay', 'Payment day (of following month)', c.paymentDay, 'number', 'min="1" max="31"') +
      select('weeklyRestDay', 'Weekly rest day', c.weeklyRestDay, dayOpts()) + input('normalHoursPerDay', 'Normal working hours / day', c.normalHoursPerDay, 'number', 'min="1" max="8" step="0.5"') +
      input('policyVersion', 'Policy version', c.policyVersion) + input('publicHolidayCalendar', 'Public-holiday calendar', c.publicHolidayCalendar) +
      input('leaveBaselineDate', 'Leave baseline date', c.leaveBaselineDate, 'date') + select('leaveDayBasis', 'Annual-leave day counting', c.leaveDayBasis, { calendar: 'Calendar days (statutory default)', working: 'Working days (more favourable policy)' }) +
      select('sickYearBasis', 'Sick-leave "year"', c.sickYearBasis, { 'service-year': 'Service year (from joining)', calendar: 'Calendar year' }) + select('encashmentAllowed', 'In-service leave encashment', c.encashmentAllowed ? 'true' : 'false', { false: 'Not allowed', true: 'Allowed by policy' }) +
      '<div class="form-field"><label for="uae_holidays">Verified public holidays (dates)</label><textarea id="uae_holidays" name="holidays" rows="3" placeholder="YYYY-MM-DD, one per line or comma-separated">' + esc((c.holidays || []).join('\n')) + '</textarea>' + err('holidays') + '</div>' +
      input('scheduledDaysPerWeek', 'Scheduled working days / week (for the 144-hour check)', c.scheduledDaysPerWeek === undefined ? 5 : c.scheduledDaysPerWeek, 'number', 'min="1" max="6" step="1"') + err('scheduledDaysPerWeek') +
      input('emiratisationHeadcountOverride', 'Emiratisation: training headcount override (empty = real)', c.emiratisationHeadcountOverride === undefined ? '' : c.emiratisationHeadcountOverride, 'number', 'min="0" step="1"') + err('emiratisationHeadcountOverride') +
      input('emiratisationSkilledOverride', 'Emiratisation: training skilled-jobs override (empty = real)', c.emiratisationSkilledOverride === undefined ? '' : c.emiratisationSkilledOverride, 'number', 'min="0" step="1"') + err('emiratisationSkilledOverride') +
      '<div class="form-field"><label for="uae_ramadanPeriods">Ramadan period(s) — enter from the official announcement; normal hours are reduced by 2 (Cabinet Res. 1/2022 Art. 15(2))</label><textarea id="uae_ramadanPeriods" name="ramadanPeriods" rows="2" placeholder="YYYY-MM-DD to YYYY-MM-DD (29 or 30 days), one per line">' + esc(typeof c.ramadanPeriods === 'string' ? c.ramadanPeriods : HRS().periodsText(c.ramadanPeriods)) + '</textarea>' + err('ramadanPeriods') + '</div>' +
      '<div class="form-field"><label for="uae_currency">Currency</label><input id="uae_currency" value="AED" readonly class="input-readonly" /></div>' +
      '<div class="form-field"><label for="uae_verification">Verification status</label><input id="uae_verification" value="' + esc(c.verificationStatus) + '" readonly class="input-readonly" /></div></div>' +
      '<p class="muted-text">Not every UAE employer is governed by identical rules: mainland private-sector employers fall under Federal Decree-Law 33/2021; free-zone and government employers need their own verified rule set.</p>' +
      '<button class="btn btn-primary" data-uae-action="save-config">Save configuration</button> <button class="btn btn-ghost" data-uae-action="reset-practice">Reset practice employees</button></div>' +
      '<div class="panel"><h2>Change history</h2>' + (log.length ? '<ul>' + log.map(l => '<li>' + esc(l.at.slice(0, 19).replace('T', ' ')) + ' — ' + esc(l.by) + ': ' + esc(l.action) + ' ' + esc(l.detail) + '</li>').join('') + '</ul>' : '<p class="muted-text">No changes yet.</p>') + '</div>';
  }
  function empRows() {
    const q = search.trim().toLowerCase(); const all = emps();
    const list = all.filter(e => !q || [e.empNo, e.name, e.department, e.title].join(' ').toLowerCase().includes(q));
    if (!list.length) return '<tr><td colspan="9"><div class="empty-state"><p>No employees match your search.</p></div></td></tr>';
    return list.map(e => { const v = M().salaryView(e), s = M().engineSupport(e), d = M().documentSummary(e, today());
      return '<tr><td>' + esc(e.empNo) + '</td><td>' + esc(e.name) + '<div class="muted-text">' + esc(e.title) + ' · ' + esc(e.department) + '</div><div class="muted-text">EID ' + esc(M().maskEid(e.emiratesId)) + '</div></td><td>' + esc(M().REGIMES[e.regime].label.split(' (')[0].split(' —')[0]) + '<div class="muted-text">' + esc(M().CATEGORIES[e.category]) + '</div></td>' +
        '<td>' + aed(v.basicAed) + '</td><td>' + aed(v.grossAed) + '</td><td>' + esc(e.contractEnd) + '</td><td>' + docBadge(d) + '</td>' +
        '<td title="' + esc(s.reason) + '">' + (s.supported ? (s.gratuity === false ? 'Supported (no gratuity)' : 'Supported') : '<strong>Unsupported</strong>') + '</td>' +
        '<td class="col-actions"><button class="btn btn-ghost btn-sm" data-uae-action="edit" data-emp="' + esc(e.empNo) + '">Edit</button> <button class="btn btn-danger-ghost btn-sm" data-uae-action="delete" data-emp="' + esc(e.empNo) + '">Delete</button></td></tr>'; }).join('');
  }
  function emiratisationPanel() {
    const c = cfg(), asOf = today(); const ev = PEN().evaluateEmiratisation({ asOf, employees: emps(), headcountOverride: Number(c.emiratisationHeadcountOverride) || 0, skilledOverride: c.emiratisationSkilledOverride === '' || c.emiratisationSkilledOverride === undefined ? undefined : Number(c.emiratisationSkilledOverride) });
    const nats = emps().filter(e => e.category === 'national'); const month = asOf.slice(0, 7);
    const g = (e) => { const r = PEN().monthly(e, month); return r.ok && r.due ? aed(r.employeeFils / 100) + ' / ' + aed(r.employerFils / 100) + ' / ' + aed(r.governmentFils / 100) : (r.ok ? esc(r.reason) : esc(r.error)); };
    return '<div class="panel table-panel" id="uaeEmiratisation"><h2>Emiratisation &amp; GPSSA pension</h2>' +
      '<p class="muted-text">Training model. Rules UAE-EMIRATISATION-2022 and UAE-GPSSA-2023 are <strong>Needs Review</strong>: figures come from the official GPSSA FAQ and press reports of MOHRE announcements (texts not read). Use the Setup tab to simulate a bigger company.</p>' +
      '<p><strong>Track ' + esc(ev.track) + '</strong> · headcount ' + ev.headcount + ' · skilled jobs ' + ev.skilled + ' · target ' + ev.targetPct + '% (checkpoint ' + esc(ev.checkpoint) + ') · counted Emiratis ' + ev.counted + ' · required ' + ev.required + ' · <strong>shortfall ' + ev.shortfall + '</strong>' +
      (ev.monthlyContributionFils ? ' · contribution ' + aed(ev.monthlyContributionFils / 100) + ' per month' : '') + '</p>' +
      '<ul>' + ev.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      (nats.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>National</th><th>Pension law</th><th>Counts for target</th><th>GPSSA ' + esc(month) + ': employee / employer / government (AED)</th></tr></thead><tbody>' +
        nats.map(e => { const cn = PEN().counted(e, asOf); const rg = PEN().regimeFor(e.gpssaFirstInsuredDate); return '<tr><td>' + esc(e.empNo) + '<div class="muted-text">' + esc(e.name) + '</div></td><td>' + (rg ? esc(PEN().REGIME_LABEL[rg]) : 'Not registered') + '</td><td>' + (cn.counts ? 'Yes' : 'No: ' + esc(cn.why.join('; '))) + '</td><td>' + g(e) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No UAE national employees.</p></div>') + '</div>';
  }
  function docBadge(d) {
    const tip = d.checks.filter(c => c.required || c.expiry).map(c => c.label + ': ' + c.status.label).join(' | ');
    const txt = d.issues ? d.issues + ' issue' + (d.issues > 1 ? 's' : '') + ' · ' + d.worst.label : 'all valid';
    return '<span title="' + esc(tip) + '"' + (d.issues ? ' class="doc-issue"' : '') + '>' + esc(txt) + '</span>';
  }
  function docCompliancePanel() {
    const c = M().documentCompliance(emps(), today()); const T = c.totals;
    return '<div class="panel table-panel" id="uaeDocCompliance"><h2>Identity &amp; permit document compliance</h2>' +
      '<p class="muted-text">As of ' + esc(today()) + ' (60-day warning window). Required set is a training policy: UAE nationals need an Emirates ID; everyone else needs Emirates ID, passport, residence visa and work permit. Numbers are masked and must be fictional.</p>' +
      '<p><strong>' + T.expired + '</strong> expired · <strong>' + T.expiring + '</strong> expiring · <strong>' + T.missing + '</strong> missing · ' + T.valid + ' valid</p>' +
      (c.rows.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Document</th><th>Expiry</th><th>Status</th></tr></thead><tbody>' +
        c.rows.map(r => '<tr><td>' + esc(r.empNo) + '<div class="muted-text">' + esc(r.name) + '</div></td><td>' + esc(r.doc) + '</td><td>' + esc(r.expiry || '—') + '</td><td><strong>' + esc(r.status.code) + '</strong> · ' + esc(r.status.label) + '</td></tr>').join('') + '</tbody></table></div>'
        : '<div class="empty-state"><p>All required documents are on file and valid.</p></div>') + '</div>';
  }
  function empForm() {
    const e = editing.data; const isNew = editing.isNew;
    const F = (id, l, t, x) => input(id, l, e[id], t, x);
    return '<div class="panel"><h2>' + (isNew ? 'New employee' : 'Edit ' + esc(e.empNo)) + '</h2><div class="form-grid">' +
      (isNew ? F('empNo', 'Employee no. (UAE-E###)') : '<div class="form-field"><label for="uae_empNo_ro">Employee no.</label><input id="uae_empNo_ro" value="' + esc(e.empNo) + '" readonly class="input-readonly" /></div>') +
      F('name', 'Name (fictional)') + F('department', 'Department') + F('title', 'Job title') + F('manager', 'Reporting manager (emp no.)') +
      F('joinDate', 'Joining date', 'date') + F('contractStart', 'Contract start', 'date') + F('contractEnd', 'Contract end', 'date') +
      select('regime', 'Employment regime', e.regime, regimeOpts()) + select('category', 'Employee category', e.category, catOpts()) +
      F('probationMonths', 'Probation (months, 0–6)', 'number', 'min="0" max="6"') + F('noticeDays', 'Notice period (days, 30–90)', 'number', 'min="30" max="90"') +
      F('basic', 'Basic salary (AED)', 'number', 'min="0" step="0.01"') + F('housing', 'Housing allowance (AED)', 'number', 'min="0" step="0.01"') +
      F('transport', 'Transport allowance (AED)', 'number', 'min="0" step="0.01"') + F('otherFixed', 'Other fixed allowances (AED)', 'number', 'min="0" step="0.01"') +
      select('restDay', 'Weekly rest day', e.restDay, dayOpts()) + F('annualLeaveBalance', 'Annual leave balance at the leave baseline date (days)', 'number', 'min="0" step="0.5"') +
      F('iban', 'Synthetic payment ID (TRAINING-IBAN-####)') + F('permitExpiry', 'Work permit expiry', 'date') + F('loginUser', 'Linked login username (for payslip self-service; optional)') +
      select('hoursCategory', 'Working-hours category (Art. 15(4))', e.hoursCategory || 'standard', HRS().HOURS_CATEGORIES) + select('outdoorWorker', 'Outdoor worker (midday-break check)', (e.outdoorWorker === true || e.outdoorWorker === 'true') ? 'true' : 'false', { false: 'No', true: 'Yes' }) +
      select('skilledJob', 'Skilled job (Emiratisation count)', (e.skilledJob === false || e.skilledJob === 'false') ? 'false' : 'true', { true: 'Yes', false: 'No' }) + F('gpssaFirstInsuredDate', 'UAE nationals: date first insured with GPSSA', 'date') + F('gpssaRegisteredSalary', 'UAE nationals: registered GPSSA contribution salary (AED, optional)', 'number', 'min="0" step="0.01"') +
      F('annualContractHours', 'Part-time: annual contract hours', 'number', 'min="0" step="1"') + F('fullTimeAnnualHours', 'Part-time: full-time annual hours', 'number', 'min="0" step="1"') +
      F('emiratesId', 'Emirates ID (training: 784-0000-#######-#)') + F('emiratesIdExpiry', 'Emirates ID expiry', 'date') +
      F('passportNo', 'Passport no. (training: TRN + 3–6 chars)') + F('passportExpiry', 'Passport expiry', 'date') +
      F('visaNo', 'Residence visa no. (training: REG-…)') + F('visaExpiry', 'Residence visa expiry', 'date') + F('labourCardNo', 'Work permit / labour card no. (training: REG-…)') +
      '<div class="form-field"><label>&nbsp;</label><button type="button" class="btn btn-ghost" data-uae-action="gen-eid">Generate training Emirates ID</button></div>' +
      '<div class="form-field"><label for="uae_overtimeEligible">Overtime eligible</label><select id="uae_overtimeEligible" name="overtimeEligible"><option value="true"' + (e.overtimeEligible ? ' selected' : '') + '>Yes</option><option value="false"' + (!e.overtimeEligible ? ' selected' : '') + '>No</option></select></div></div>' +
      '<p class="muted-text"><strong>Never enter real identity or permit numbers.</strong> This tool stores data in the browser without encryption, so only training formats are accepted. The Emirates ID check-digit rule comes from secondary sources, not the official specification.</p>' +
      '<p class="muted-text">Basic, gross and WPS salary are different measures: gratuity and overtime use basic only; WPS salary is intentionally undefined until its specification is verified.</p>' +
      '<button class="btn btn-primary" data-uae-action="save-emp">Save employee</button> <button class="btn btn-ghost" data-uae-action="cancel-emp">Cancel</button></div>';
  }
  function employeesTab() {
    if (editing) return empForm();
    return '<div class="panel table-panel"><div class="table-toolbar"><div class="table-search"><input type="text" id="uaeSearch" placeholder="Search employees…" aria-label="Search employees" value="' + esc(search) + '" autocomplete="off" /></div>' +
      '<button class="btn btn-primary" data-uae-action="add">Add employee</button></div><div class="table-scroll"><table class="data-table"><thead><tr><th>No.</th><th>Employee</th><th>Regime / category</th><th>Basic (AED)</th><th>Gross (AED)</th><th>Contract end</th><th>Documents</th><th>Engine</th><th>Actions</th></tr></thead><tbody id="uaeEmpBody">' + empRows() + '</tbody></table></div></div>' + docCompliancePanel() + emiratisationPanel();
  }
  function rulesTab() {
    const R = (typeof UaeRules !== 'undefined') ? UaeRules.RULES : [];
    return '<div class="panel table-panel"><h2>Rules library</h2><p class="muted-text">A rule is “Verified” only with an official source, verification date, no open issues and a reference test. Rule versions are immutable once used in a finalized run.</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Rule</th><th>Scope</th><th>Effective</th><th>Status</th><th>Source</th><th>Open issues</th></tr></thead><tbody>' +
      R.map(r => '<tr><td>' + esc(r.id) + '<div class="muted-text">' + esc(r.title) + '</div></td><td>' + esc(r.scope.join(', ')) + '</td><td>' + esc(r.effectiveFrom || '—') + ' → ' + esc(r.effectiveTo || 'open') + '</td><td><strong>' + esc(r.status) + '</strong></td>' +
        '<td>' + esc(r.sourceTitle) + (r.sourceUrl && /^https:\/\//.test(r.sourceUrl) ? '<br><a href="' + esc(r.sourceUrl) + '" target="_blank" rel="noopener noreferrer">official text</a> · checked ' + esc(r.verifiedOn) : '<br><em>no official source retrieved</em>') + '</td>' +
        '<td><details><summary>' + (r.openIssues || []).length + ' open</summary><ul>' + (r.openIssues || []).map(i => '<li>' + esc(i) + '</li>').join('') + '</ul></details></td></tr>').join('') + '</tbody></table></div></div>';
  }

  /* ---------------- Salary Structure tab (Phase 4a) ---------------- */
  const SK = { comps: 'uae_components' };
  let sEmp = '', sMonth = '', sBasis = 'calendar', sUnpaid = 0, compEdit = null, rejecting = null, ending = null;
  const allComps = () => Storage.get(SK.comps, {});
  const compsOf = (no) => allComps()[no] || [];
  function saveCompsOf(no, list) { const a = allComps(); a[no] = list; Storage.set(SK.comps, a); }
  const user = () => ((typeof Auth !== 'undefined' && Auth.getSession && Auth.getSession()) || {}).username || 'unknown';
  const P = () => UaePayroll;
  const fm = (fils) => aed(fils / 100);
  function blankComp() { return { id: '', code: '', description: '', type: 'earning', category: 'allowance', calc: 'fixed', amount: '', pct: '', frequency: 'monthly', effectiveFrom: '', effectiveTo: '', affectsGross: true, gratuityBase: false, overtimeBase: false, approvalRequired: true, consentOnFile: false }; }
  function compForm() {
    const c = compEdit.data; const cats = c.type === 'earning' ? P().EARN_CATS : P().DED_CATS; const yn = (id, l, v) => select(id, l, v ? 'true' : 'false', { true: 'Yes', false: 'No' });
    return '<div class="panel"><h2>' + (compEdit.isNew ? 'New salary component' : 'Edit ' + esc(c.code)) + ' — ' + esc(sEmp) + '</h2><div class="form-grid">' +
      input('code', 'Component code', c.code) + input('description', 'Description', c.description) +
      select('type', 'Classification', c.type, { earning: 'Earning', deduction: 'Deduction' }) + select('category', 'Category', c.category, cats) +
      select('calc', 'Calculation', c.calc, { fixed: 'Fixed amount', 'pct-of-basic': 'Formula: % of basic (this period)' }) +
      input('amount', 'Fixed amount (AED)', c.amount, 'number', 'min="0" step="0.01"') + input('pct', 'Percent of basic (if formula)', c.pct, 'number', 'min="0" max="100" step="0.01"') +
      select('frequency', 'Frequency', c.frequency, { monthly: 'Monthly (pro-rated)', 'per-period': 'Per-period / one-off' }) +
      input('effectiveFrom', 'Effective from', c.effectiveFrom, 'date') + input('effectiveTo', 'Effective to (optional)', c.effectiveTo || '', 'date') +
      yn('affectsGross', 'Affects gross pay', c.affectsGross) + yn('approvalRequired', 'Approval required', c.approvalRequired) +
      yn('gratuityBase', 'Gratuity calculation base (basic only)', c.gratuityBase) + yn('overtimeBase', 'Overtime calculation base (basic only)', c.overtimeBase) +
      (c.type === 'deduction' && c.category === 'loan' ? yn('consentOnFile', 'Worker written consent on file (Art. 25)', c.consentOnFile) : '') + '</div>' + err('legalBase') +
      '<p class="muted-text">Legal-base flags are accepted only for basic salary; other bases are unverified. Approved versions cannot be edited — end-date them and create a new version.</p>' +
      '<button class="btn btn-primary" data-uae-action="save-comp">Save component</button> <button class="btn btn-ghost" data-uae-action="cancel-comp">Cancel</button></div>';
  }
  function compActions(c) {
    const b = (a, l, cls) => '<button class="btn ' + (cls || 'btn-ghost') + ' btn-sm" data-uae-action="' + a + '" data-comp="' + esc(c.id) + '">' + l + '</button> ';
    let h = '';
    if (c.status === 'Draft') h += b('comp-submit', 'Submit') + b('comp-edit', 'Edit') + b('comp-delete', 'Delete', 'btn-danger-ghost');
    if (c.status === 'Rejected') h += b('comp-edit', 'Edit') + b('comp-delete', 'Delete', 'btn-danger-ghost');
    if (c.status === 'Pending Approval') h += b('comp-approve', 'Approve') + b('comp-reject', 'Reject', 'btn-danger-ghost');
    if (c.status === 'Approved') h += b('comp-end', 'End-date');
    return h;
  }
  function previewHtml(emp) {
    const ym = /^(\d{4})-(\d{2})$/.exec(sMonth); if (!ym) return '<p class="muted-text">Choose a valid month.</p>';
    const r = P().resolveMonth(emp, compsOf(emp.empNo), +ym[1], +ym[2], { proRataBasis: sBasis, unpaidLeaveDays: sUnpaid });
    const rows = r.lines.map(l => '<tr><td>' + esc(l.code) + '<div class="muted-text">' + esc(l.description) + ' · ' + esc(l.source) + '</div></td><td>' + (l.type === 'earning' ? 'Earning' : 'Deduction') + '</td><td>' + (l.type === 'earning' ? '' : '− ') + fm(l.fils) + '</td>' +
      '<td><details><summary>how?</summary><div><strong>Inputs:</strong> ' + esc(JSON.stringify(l.inputs)) + '<br><strong>Formula:</strong> ' + esc(l.formula) + '<br><strong>Rounding:</strong> ' + esc(l.rounding) + '<br><strong>Explanation:</strong> ' + esc(l.explanation) + '</div></details></td></tr>').join('');
    return '<div class="table-scroll"><table class="data-table"><thead><tr><th>Component</th><th>Type</th><th>AED</th><th>Calculation</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4">No pay lines for this period.</td></tr>') + '</tbody></table></div>' +
      '<p><strong>Gross (wage):</strong> ' + fm(r.grossFils) + ' · <strong>Reimbursements:</strong> ' + fm(r.reimbursementsFils || 0) + ' · <strong>Deductions:</strong> ' + fm(r.deductionsFils) + ' · <strong>Net:</strong> ' + fm(r.netFils) + ' <span class="muted-text">(employment days in month: ' + r.employmentDaysInMonth + ', basis: ' + esc(r.basis) + ', divisor ' + r.divisor + ')</span></p>' +
      r.exceptions.map(x => '<div class="field-error" role="alert"><strong>' + esc(x.code) + ':</strong> ' + esc(x.msg) + '</div>').join('') + r.warnings.map(x => '<div class="muted-text">⚠ ' + esc(x) + '</div>').join('');
  }
  function structureTab() {
    const all = emps(); if (!all.length) return '<div class="panel"><div class="empty-state"><p>No employees yet. Add one in Employee Master first.</p></div></div>';
    if (!sEmp || !all.some(e => e.empNo === sEmp)) sEmp = all[0].empNo; if (!sMonth) sMonth = today().slice(0, 7);
    if (compEdit) return compForm();
    const emp = all.find(e => e.empNo === sEmp), list = compsOf(sEmp), sup = M().engineSupport(emp);
    const hist = list.filter(c => c.history && c.history.length).map(c => '<details><summary>' + esc(c.code) + ' · ' + esc(c.status) + ' (' + c.history.length + ' events)</summary><ul>' + c.history.map(h => '<li>' + esc(h.at.slice(0, 19).replace('T', ' ')) + ' — ' + esc(h.by) + ': ' + esc(h.action) + (h.note ? ' (' + esc(h.note) + ')' : '') + '</li>').join('') + '</ul></details>').join('');
    return '<div class="panel"><h2>Salary structure</h2><div class="form-grid">' +
      '<div class="form-field"><label for="uae_structEmp">Employee</label><select id="uae_structEmp">' + all.map(e => '<option value="' + esc(e.empNo) + '"' + (e.empNo === sEmp ? ' selected' : '') + '>' + esc(e.empNo + ' — ' + e.name) + '</option>').join('') + '</select></div>' +
      '<div class="form-field"><label for="uae_structMonth">Payroll month</label><input type="month" id="uae_structMonth" value="' + esc(sMonth) + '" /></div>' +
      '<div class="form-field"><label for="uae_structBasis">Pro-rata basis (policy choice)</label><select id="uae_structBasis"><option value="calendar"' + (sBasis === 'calendar' ? ' selected' : '') + '>Calendar days in month</option><option value="30-day"' + (sBasis === '30-day' ? ' selected' : '') + '>30-day month (Art. 67)</option></select></div>' +
      '<div class="form-field"><label for="uae_structUnpaid">Unpaid leave days (from attendance)</label><input type="number" id="uae_structUnpaid" min="0" step="0.5" value="' + esc(sUnpaid) + '" /></div></div>' +
      (sup.supported ? '' : '<div class="field-error" role="alert">' + esc(sup.reason) + ' — pay lines are shown for training, but statutory results are not computed for this employee.</div>') +
      '<p class="muted-text">Fixed pay from Employee Master (basic ' + aed(emp.basic) + ') is used for any code that has no explicit component below. Pro-rata method is a company policy, not statute. Amounts show AED.</p>' +
      '<button class="btn btn-primary" data-uae-action="comp-add">Add component</button></div>' +
      '<div class="panel table-panel"><h2>Components — ' + esc(emp.name) + '</h2>' + (rejecting ? '<div class="panel"><label for="uae_rejectReason">Rejection reason</label><input id="uae_rejectReason" /> <button class="btn btn-danger" data-uae-action="comp-reject-ok">Confirm reject</button> <button class="btn btn-ghost" data-uae-action="comp-reject-cancel">Cancel</button></div>' : '') +
      (ending ? '<div class="panel"><label for="uae_endDate">End date</label><input type="date" id="uae_endDate" /> <button class="btn btn-primary" data-uae-action="comp-end-ok">Confirm end-date</button> <button class="btn btn-ghost" data-uae-action="comp-end-cancel">Cancel</button></div>' : '') +
      (list.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Code</th><th>Type / category</th><th>Value</th><th>Frequency</th><th>Effective</th><th>Gross?</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        list.map(c => '<tr><td>' + esc(c.code) + '<div class="muted-text">' + esc(c.description) + '</div></td><td>' + esc(c.type) + '<div class="muted-text">' + esc((c.type === 'earning' ? P().EARN_CATS : P().DED_CATS)[c.category]) + '</div></td><td>' + (c.calc === 'fixed' ? aed(c.amount) + ' AED' : esc(c.pct) + '% of basic') + '</td><td>' + esc(c.frequency) + '</td><td>' + esc(c.effectiveFrom) + ' → ' + esc(c.effectiveTo || 'open') + '</td><td>' + (c.affectsGross ? 'Yes' : 'No') + '</td><td><strong>' + esc(c.status) + '</strong></td><td class="col-actions">' + compActions(c) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No explicit components. Pay is derived from Employee Master fixed pay.</p></div>') +
      '</div><div class="panel"><h2>Calculation preview — ' + esc(sMonth) + '</h2>' + previewHtml(emp) + '</div>' +
      (hist ? '<div class="panel"><h2>Audit history</h2>' + hist + '</div>' : '');
  }
  function collectComp() {
    const r = collect(); const n = (v) => (v === '' || v === undefined) ? undefined : Number(v);
    return Object.assign({}, compEdit.data, { code: (r.code || '').trim().toUpperCase(), description: r.description, type: r.type, category: r.category, calc: r.calc,
      amount: r.calc === 'fixed' ? n(r.amount) : undefined, pct: r.calc === 'pct-of-basic' ? n(r.pct) : undefined, frequency: r.frequency, effectiveFrom: r.effectiveFrom, effectiveTo: r.effectiveTo || null,
      affectsGross: r.affectsGross === 'true', approvalRequired: r.approvalRequired === 'true', gratuityBase: r.gratuityBase === 'true', overtimeBase: r.overtimeBase === 'true', consentOnFile: r.consentOnFile === 'true' });
  }
  function structClick(a, b) {
    const id = b.getAttribute('data-comp'); const list = compsOf(sEmp); const c = list.find(x => x.id === id);
    const put = (nc) => { saveCompsOf(sEmp, list.map(x => x.id === nc.id ? nc : x)); };
    if (a === 'comp-add') { compEdit = { isNew: true, data: blankComp() }; errors = {}; draw(); return true; }
    if (a === 'cancel-comp') { compEdit = null; errors = {}; draw(); return true; }
    if (a === 'comp-edit' && c && P().canEdit(c)) { compEdit = { isNew: false, data: Object.assign({}, c) }; errors = {}; draw(); return true; }
    if (a === 'save-comp') {
      const d = collectComp(); if (compEdit.isNew) d.id = 'CMP-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      errors = P().validateComponent(d, list); if (Object.keys(errors).length) { compEdit.data = d; Toast.show('Please fix the highlighted fields.', 'error'); draw(); return true; }
      if (compEdit.isNew) { const nc = P().create(d, user()); saveCompsOf(sEmp, list.concat([nc])); audit('Created component', sEmp + ' ' + d.code); }
      else { const nc = Object.assign({}, d); nc.history = (c.history || []).concat([{ at: new Date().toISOString(), by: user(), action: 'Edited', note: '' }]); put(nc); audit('Edited component', sEmp + ' ' + d.code); }
      compEdit = null; errors = {}; Toast.show('Component saved.', 'success'); draw(); return true;
    }
    if (a === 'comp-submit' && c) { const r = P().submit(c, user()); if (r.ok) { put(r.comp); audit('Submitted component', sEmp + ' ' + c.code); } else Toast.show(r.error, 'error'); draw(); return true; }
    if (a === 'comp-approve' && c) { const r = P().approve(c, user()); if (r.ok) { put(r.comp); audit('Approved component', sEmp + ' ' + c.code); Toast.show('Approved.', 'success'); } else Toast.show(r.error, 'error'); draw(); return true; }
    if (a === 'comp-reject' && c) { rejecting = id; draw(); return true; }
    if (a === 'comp-reject-cancel') { rejecting = null; draw(); return true; }
    if (a === 'comp-reject-ok') { const cc = list.find(x => x.id === rejecting); const reason = (document.getElementById('uae_rejectReason') || {}).value; const r = cc ? P().reject(cc, user(), reason) : { ok: false, error: 'Component not found' };
      if (r.ok) { put(r.comp); audit('Rejected component', sEmp + ' ' + cc.code); rejecting = null; } else Toast.show(r.error, 'error'); draw(); return true; }
    if (a === 'comp-end' && c) { ending = id; draw(); return true; }
    if (a === 'comp-end-cancel') { ending = null; draw(); return true; }
    if (a === 'comp-end-ok') { const cc = list.find(x => x.id === ending); const r = cc ? P().endDate(cc, user(), (document.getElementById('uae_endDate') || {}).value) : { ok: false, error: 'Component not found' };
      if (r.ok) { put(r.comp); audit('End-dated component', sEmp + ' ' + cc.code); ending = null; } else Toast.show(r.error, 'error'); draw(); return true; }
    if (a === 'comp-delete' && c && P().canEdit(c)) { Confirm.ask('Delete component ' + c.code + '?', 'Only Draft or Rejected components can be deleted.', 'Delete').then(function (ok) { if (!ok) return; saveCompsOf(sEmp, compsOf(sEmp).filter(x => x.id !== id)); audit('Deleted component', sEmp + ' ' + c.code); draw(); }); return true; }
    return false;
  }
  const tcCtx = () => ({ runs: allRuns(), emps: emps(), user: user(), role: ((typeof Auth !== 'undefined' && Auth.getSession && Auth.getSession()) || {}).role, redraw: draw });
  function excelTab() { return window.AccExcelUI ? window.AccExcelUI.html(tcCtx()) : '<div class="panel"><p>Excel Check is not loaded.</p></div>'; }
  function tallyTab() { return window.AccTallyUI ? window.AccTallyUI.html(tcCtx()) : '<div class="panel"><p>Tally Check is not loaded.</p></div>'; }
  function onChange(ev) {
    if (window.AccTallyUI && tab === 'tally' && window.AccTallyUI.change(ev, tcCtx())) return;
    if (window.AccExcelUI && tab === 'excel' && window.AccExcelUI.change(ev, tcCtx())) return;
    const id = ev.target.id;
    if (id === 'uae_structEmp') { sEmp = ev.target.value; compEdit = null; rejecting = null; ending = null; return draw(); }
    if (id === 'uae_structMonth') { sMonth = ev.target.value; return draw(); }
    if (id === 'uae_structBasis') { sBasis = ev.target.value; return draw(); }
    if (id === 'uae_structUnpaid') { const v = Number(ev.target.value); sUnpaid = isFinite(v) && v >= 0 ? v : 0; return draw(); }
    if (compEdit && (id === 'uae_type' || id === 'uae_calc' || id === 'uae_category')) { const d = collectComp(); if (id === 'uae_type') d.category = d.type === 'earning' ? 'allowance' : 'advance'; compEdit.data = d; return draw(); }
  }

  /* ---------------- Payroll Runs tab (Phase 4b) ---------------- */
  const RK = 'uae_runs';
  let runId = '', runMsg = null;
  const Run = () => UaeRun;
  const allRuns = () => Storage.get(RK, []);
  const saveRun = (run) => { const a = allRuns(); const i = a.findIndex(r => r.id === run.id); if (i >= 0) a[i] = run; else a.push(run); Storage.set(RK, a); };
  const prevPeriod = (p) => { const y = +p.slice(0, 4), m = +p.slice(5, 7); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
  function runCtx(run) { const prev = allRuns().find(r => r.payrollEntity === run.payrollEntity && r.period === prevPeriod(run.period) && r.closed) || null; return { employees: emps(), compsByEmp: allComps(), leaveRecords: allLeave(), user: user(), now: new Date().toISOString(), previousRun: prev }; }
  const curRun = () => allRuns().find(r => r.id === runId);
  function applyResult(res, label, run) {
    if (res.run) saveRun(res.run);
    if (!res.ok) { Toast.show(res.error, 'error'); runMsg = res.error; } else { runMsg = null; audit(label, (res.run || run).id); Toast.show(label + '.', 'success'); }
    draw();
  }
  const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  function runsList() {
    const runs = allRuns().slice().sort((a, b) => b.period.localeCompare(a.period));
    return '<div class="panel"><h2>New payroll run</h2><div class="form-grid"><div class="form-field"><label for="uae_newRunMonth">Payroll month</label><input type="month" id="uae_newRunMonth" value="' + esc(today().slice(0, 7)) + '" /></div>' +
      '<div class="form-field"><label for="uae_newRunBasis">Pro-rata basis (pinned to the run)</label><select id="uae_newRunBasis"><option value="calendar">Calendar days in month</option><option value="30-day">30-day month (Art. 67)</option></select></div></div>' +
      '<p class="muted-text">One run per period and entity. Rule versions and policy are pinned when the run is created.</p><button class="btn btn-primary" data-uae-action="run-create">Create run</button></div>' +
      '<div class="panel table-panel"><h2>Payroll runs</h2>' + (runs.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Run</th><th>Period</th><th>Status</th><th>Employees</th><th>Net (AED)</th><th>Created by</th><th></th></tr></thead><tbody>' +
        runs.map(r => '<tr><td>' + esc(r.id) + '</td><td>' + esc(r.period) + '</td><td><strong>' + esc(r.status) + '</strong>' + (r.closed ? ' 🔒' : '') + '</td><td>' + Object.values(r.included).filter(Boolean).length + '</td><td>' + (r.reconciliation ? fm(r.reconciliation.netFils) : '—') + '</td><td>' + esc(r.createdBy) + '</td><td><button class="btn btn-ghost btn-sm" data-uae-action="run-open" data-id="' + esc(r.id) + '">Open</button></td></tr>').join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No payroll runs yet. Create one above.</p></div>') + '</div>';
  }
  function stepper(run) {
    return '<ol class="uae-stepper" aria-label="Payroll run progress" style="display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;margin:0 0 8px">' + Run().STATES.map((s, i) =>
      '<li' + (i === run.stateIndex ? ' aria-current="step"' : '') + ' style="padding:4px 8px;border:1px solid var(--border,#ccc);border-radius:12px;font-size:12px;' + (i < run.stateIndex ? 'opacity:.6;' : '') + (i === run.stateIndex ? 'font-weight:700;border-width:2px;' : '') + '">' + (i < run.stateIndex ? '✓ ' : '') + esc(s) + '</li>').join('') + '</ol>';
  }
  function runActions(run) {
    const R2 = Run(); const s = run.status; let h = '<button class="btn btn-ghost" data-uae-action="run-back">← All runs</button> ';
    if (run.closed) {
      h += '<span class="muted-text">Run is closed and locked.</span> ';
      if (run.reopen && run.reopen.status === 'Requested') h += '<span class="muted-text">Reopen requested by ' + esc(run.reopen.by) + ': ' + esc(run.reopen.reason) + '</span> <button class="btn btn-primary btn-sm" data-uae-action="reopen-approve">Approve reopen</button> <button class="btn btn-danger-ghost btn-sm" data-uae-action="reopen-deny">Deny</button>';
      else h += '<label for="uae_ro_reason" class="muted-text">Reason</label> <input id="uae_ro_reason" placeholder="Why must this closed run be corrected?" /> <button class="btn btn-ghost btn-sm" data-uae-action="reopen-request">Request reopen</button>';
      return h + ' <button class="btn btn-ghost btn-sm" data-uae-action="run-recalc">Preview recalculation with current rules/components</button>';
    }
    if (s === 'Manager Approval') h += '<button class="btn btn-primary" data-uae-action="run-approve-manager">Give manager approval</button> ';
    if (s === 'Payroll Approval') h += '<button class="btn btn-primary" data-uae-action="run-approve-payroll">Give payroll approval</button> ';
    const next = R2.STATES[run.stateIndex + 1]; if (next) h += '<button class="btn btn-primary" data-uae-action="run-advance">Advance → ' + esc(next) + '</button> ';
    if (run.stateIndex > 1) h += '<span style="white-space:nowrap"><label for="uae_rw_state" class="muted-text">Rewind to</label> <select id="uae_rw_state">' + R2.STATES.slice(1, run.stateIndex).map(x => '<option>' + esc(x) + '</option>').join('') + '</select> <input id="uae_rw_reason" placeholder="Reason (required)" aria-label="Rewind reason" /> <button class="btn btn-ghost btn-sm" data-uae-action="run-rewind">Rewind</button></span>';
    return h;
  }
  function runInputs(run, locked) {
    const all = emps(); const dis = locked ? ' disabled' : '';
    return '<div class="panel table-panel"><h2>Employees &amp; inputs</h2>' + (locked ? '<p class="muted-text">Editing is locked (run approved or closed). Rewind with a reason to change inputs.</p>' : '') + '<div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>In run?</th><th>Unpaid leave days</th><th>Action</th></tr></thead><tbody>' +
      all.filter(e => e.empNo in run.included).map(e => { const inc = run.included[e.empNo]; return '<tr><td>' + esc(e.empNo) + ' — ' + esc(e.name) + '</td><td>' + (inc ? 'Included' : 'Excluded<div class="muted-text">' + esc(run.exclusionReason[e.empNo] || '') + '</div>') + '</td><td>' +
        (inc ? '<input type="number" min="0" max="31" step="0.5" id="uae_unp_' + esc(e.empNo) + '" aria-label="Unpaid leave days for ' + esc(e.empNo) + '" value="' + esc(((run.inputs[e.empNo] || {}).unpaidLeaveDays) || 0) + '"' + dis + ' /> <button class="btn btn-ghost btn-sm" data-uae-action="run-saveinput" data-emp="' + esc(e.empNo) + '"' + dis + '>Save</button>' : '—') + '</td><td>' +
        (inc ? '<input id="uae_exr_' + esc(e.empNo) + '" placeholder="Exclusion reason" aria-label="Exclusion reason for ' + esc(e.empNo) + '"' + dis + ' /> <button class="btn btn-danger-ghost btn-sm" data-uae-action="run-exclude" data-emp="' + esc(e.empNo) + '"' + dis + '>Exclude</button>' : '<button class="btn btn-ghost btn-sm" data-uae-action="run-include" data-emp="' + esc(e.empNo) + '"' + dis + '>Include</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h3>Overtime entries</h3><div class="form-grid"><div class="form-field"><label for="uae_ot_emp">Employee</label><select id="uae_ot_emp"' + dis + '>' + all.filter(e => run.included[e.empNo]).map(e => '<option value="' + esc(e.empNo) + '">' + esc(e.empNo) + '</option>').join('') + '</select></div>' +
      '<div class="form-field"><label for="uae_ot_date">Date</label><input type="date" id="uae_ot_date"' + dis + ' /></div><div class="form-field"><label for="uae_ot_start">Start</label><input type="time" id="uae_ot_start"' + dis + ' /></div><div class="form-field"><label for="uae_ot_end">End</label><input type="time" id="uae_ot_end"' + dis + ' /></div>' +
      '<div class="form-field"><label for="uae_ot_shiftstart">Helper: shift start</label><input type="time" id="uae_ot_shiftstart"' + dis + ' /></div><div class="form-field"><label for="uae_ot_hours">Helper: hours worked that day</label><input type="number" id="uae_ot_hours" min="0" max="24" step="0.25"' + dis + ' /></div><div class="form-field"><label>&nbsp;</label><button type="button" class="btn btn-ghost" data-uae-action="run-ot-derive"' + dis + '>Derive overtime start/end (Ramadan-aware)</button></div>' +
      '<div class="form-field"><label for="uae_ot_day">Day type</label><select id="uae_ot_day"' + dis + '><option value="regular">Regular working day</option><option value="restDay">Weekly rest day</option><option value="publicHoliday">Public holiday</option></select></div>' +
      '<div class="form-field"><label for="uae_ot_appr">Approved?</label><select id="uae_ot_appr"' + dis + '><option value="true">Approved</option><option value="false">Not approved</option></select></div>' +
      '<div class="form-field"><label for="uae_ot_shift">Shift worker?</label><select id="uae_ot_shift"' + dis + '><option value="false">No</option><option value="true">Yes</option></select></div></div><button class="btn btn-ghost" data-uae-action="run-ot-add"' + dis + '>Add overtime entry</button>' +
      (run.overtime.length ? '<ul>' + run.overtime.map(o => '<li>' + esc(o.empNo) + ' ' + esc(o.date) + ' ' + esc(o.start) + '–' + esc(o.end) + ' (' + esc(o.dayType) + ', ' + (o.approved ? 'approved' : 'NOT approved') + ') <button class="btn btn-danger-ghost btn-sm" data-uae-action="run-ot-del" data-id="' + esc(o.id) + '"' + dis + '>Remove</button></li>').join('') + '</ul>' : '<p class="muted-text">No overtime entries.</p>') + '</div>';
  }
  function runExceptions(run) {
    const ex = run.exceptions; if (!ex.length) return '<div class="panel"><h2>Exception centre</h2><p class="muted-text">No exceptions yet (they appear from “Validate Employees” onward).</p></div>';
    const open = ex.filter(x => x.status === 'Open' && x.severity === 'blocking').length; const locked = !!(run.closed || run.approvals.manager || run.approvals.payroll);
    return '<div class="panel table-panel"><h2>Exception centre</h2><p><strong>' + open + '</strong> blocking exception(s) open. Blocking exceptions must be resolved or waived (with a note) before totals can be reconciled.</p><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Severity</th><th>Record</th><th>Issue</th><th>Suggested correction</th><th>Status / resolution</th></tr></thead><tbody>' +
      ex.map(x => '<tr><td>' + esc(x.id) + '</td><td>' + esc(x.severity) + '</td><td>' + esc(x.empNo || 'run') + '<div class="muted-text">' + esc(x.code) + '</div></td><td>' + esc(x.msg) + '</td><td>' + esc(x.suggestion) + '</td><td>' + (x.status === 'Open' ? (locked ? 'Open' : '<input id="uae_exn_' + esc(x.id) + '" placeholder="Note (required)" aria-label="Resolution note for ' + esc(x.id) + '" /> <button class="btn btn-ghost btn-sm" data-uae-action="ex-resolve" data-id="' + esc(x.id) + '">Resolve</button> <button class="btn btn-ghost btn-sm" data-uae-action="ex-waive" data-id="' + esc(x.id) + '">Waive</button>') : '<strong>' + esc(x.status) + '</strong><div class="muted-text">' + esc(x.resolvedBy) + ': ' + esc(x.note) + '</div>') + '</td></tr>').join('') + '</tbody></table></div></div>';
  }
  function runResults(run) {
    if (!run.results) return ''; const rows = Object.keys(run.results).map(n => { const r = run.results[n]; const e = emps().find(x => x.empNo === n) || { name: '' };
      return '<tr><td>' + esc(n) + '<div class="muted-text">' + esc(e.name) + '</div></td><td>' + fm(r.grossFils) + '</td><td>' + fm(r.deductionsFils) + '</td><td>' + fm(r.netFils) + '</td><td><details><summary>' + r.lines.length + ' lines</summary><ul>' + r.lines.map(l => '<li><strong>' + esc(l.code) + '</strong> ' + (l.type === 'deduction' ? '−' : '') + fm(l.fils) + ' — ' + esc(l.formula) + ' — ' + esc(l.explanation) + ' (rounding: ' + esc(l.rounding) + ')</li>').join('') + '</ul></details></td></tr>'; }).join('');
    return '<div class="panel table-panel"><h2>Calculated results (' + esc(run.results[Object.keys(run.results)[0]] ? run.results[Object.keys(run.results)[0]].stage : '') + ' stage)</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Gross</th><th>Deductions</th><th>Net</th><th>Calculation</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function runRecon(run) {
    const c = run.reconciliation; if (!c) return '';
    return '<div class="panel table-panel"><h2>Reconciliation — ' + esc(c.period) + '</h2><p><strong>Employees:</strong> ' + c.employeeCount + ' · <strong>Gross:</strong> ' + fm(c.grossFils) + ' · <strong>Reimbursements:</strong> ' + fm(c.reimbursementsFils) + ' · <strong>Deductions:</strong> ' + fm(c.deductionsFils) + ' · <strong>Net:</strong> ' + fm(c.netFils) + '</p>' +
      '<p>Net vs sum of component lines: difference <strong>' + fm(c.differenceFils) + '</strong> · vs department totals: <strong>' + fm(c.deptDifferenceFils) + '</strong> · pro-rata rounding effect: ' + esc(c.roundingDifferenceFils) + ' fils (half-up per line).</p>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Department</th><th>Employees</th><th>Gross</th><th>Deductions</th><th>Net</th></tr></thead><tbody>' + Object.keys(c.byDepartment).map(d => '<tr><td>' + esc(d) + '</td><td>' + c.byDepartment[d].count + '</td><td>' + fm(c.byDepartment[d].grossFils) + '</td><td>' + fm(c.byDepartment[d].deductionsFils) + '</td><td>' + fm(c.byDepartment[d].netFils) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="muted-text">By legal entity: ' + Object.keys(c.byLegalEntity).map(k => esc(k) + ' ' + fm(c.byLegalEntity[k])).join('; ') + '</p>' +
      (c.comparison ? '<h3>Comparison with previous run (' + esc(c.comparison.previousRunId) + ')</h3><p>Previous net ' + fm(c.comparison.previousNetFils) + ' → current ' + fm(c.comparison.netFils) + ' (difference ' + fm(c.comparison.diffFils) + ')</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Previous</th><th>Current</th><th>Difference</th><th>Status</th></tr></thead><tbody>' + c.comparison.changes.map(x => '<tr><td>' + esc(x.empNo) + '</td><td>' + (x.previousNetFils === null ? '—' : fm(x.previousNetFils)) + '</td><td>' + fm(x.netFils) + '</td><td>' + fm(x.diffFils) + '</td><td>' + esc(x.status) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted-text">No closed previous-period run to compare with.</p>') + '</div>';
  }
  function runOutputs(run) {
    let h = ''; if (run.payslips) h += '<div class="panel"><h2>Payslips generated</h2><p>' + run.payslips.length + ' training payslips (immutable snapshots). Printing/PDF arrives with the payslip generator phase.</p></div>';
    if (run.register) h += '<div class="panel table-panel"><h2>Training payment register</h2><p><strong>' + esc(run.register.label) + '</strong></p><p class="muted-text">' + esc(run.register.specification) + '. Generating this does not submit anything to a bank, MOHRE or any authority.</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Name</th><th>Synthetic payment ID</th><th>Amount (AED)</th></tr></thead><tbody>' +
      run.register.rows.map(r => '<tr><td>' + esc(r.empNo) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.paymentId) + '</td><td>' + fm(r.netFils) + '</td></tr>').join('') + '</tbody></table></div><p>' + run.register.count + ' records · total ' + fm(run.register.totalFils) + '</p><button class="btn btn-ghost" data-uae-action="run-download">Download training CSV</button></div>';
    if (run.register || run.wpsPaymentDate) {
      const W = (typeof UaeWpsTiming !== 'undefined') ? UaeWpsTiming : null;
      if (W) {
        const reg = W.regimeFor(run.period), tm = Run().wpsTiming(run, runCtx(run));
        h += '<div class="panel" id="uaeWpsTiming"><h2>Wage payment timing — Ministerial Resolution 340 of 2026</h2>' +
          (reg.unifiedDueDate ? '<p>Wages for ' + esc(run.period) + ' are due on <strong>' + esc(reg.dueDate) + '</strong> (the first day of the next month). At least <strong>' + reg.thresholdPct + '%</strong> of the wages due must reach each worker by then, so deductions above ' + (100 - reg.thresholdPct) + '% put the worker below the WPS threshold even when each deduction is lawful.</p>'
            : '<p>Wages for ' + esc(run.period) + ' fall under the earlier resolution: no unified due date (the contract decides) and an ' + reg.thresholdPct + '% threshold.</p>') +
          '<p class="muted-text">Training record only: nothing is submitted to MoHRE. Source: UAE Government portal text provided by MoHRE; rule status Needs Review.</p>' +
          '<div class="form-grid"><div class="form-field"><label for="uae_paydate">Date the wages were / will be transferred</label><input type="date" id="uae_paydate" value="' + esc(run.wpsPaymentDate || '') + '"' + (run.closed ? ' disabled' : '') + ' /></div></div>' +
          (run.closed ? '' : '<button class="btn btn-ghost" data-uae-action="run-paydate">Record payment date</button> ') +
          (tm && tm.applicable ? '<p id="uaeWpsTimingResult" style="margin-top:10px;">' + (tm.late ? '<strong>' + tm.daysLate + ' day' + (tm.daysLate === 1 ? '' : 's') + ' late.</strong> Measures that apply by now: ' + tm.measures.map(x => 'day ' + x.day + ': ' + esc(x.measure)).join('; ') + '.' : 'On time' + (tm.daysEarly ? ' (' + tm.daysEarly + ' day' + (tm.daysEarly === 1 ? '' : 's') + ' early)' : '') + '.') + '</p>' : '') +
          '</div>';
      }
    }
    return h;
  }
  function runDetail(run) {
    const locked = !!(run.closed || run.stateIndex >= Run().STATES.indexOf('Payroll Approval'));
    const hist = run.history.slice().reverse().slice(0, 25).map(h => '<li>' + esc(h.at.slice(0, 19).replace('T', ' ')) + ' — ' + esc(h.by) + ': ' + esc(h.action) + (h.note ? ' (' + esc(h.note) + ')' : '') + '</li>').join('');
    return '<div class="panel"><h2>' + esc(run.id) + ' — ' + esc(run.period) + ' · ' + esc(run.status) + (run.closed ? ' 🔒 closed' : '') + '</h2>' + stepper(run) + (runMsg ? '<div class="field-error" role="alert">' + esc(runMsg) + '</div>' : '') + '<div>' + runActions(run) + '</div>' +
      '<p class="muted-text">Pinned at creation: policy ' + esc(run.policyVersion) + ', pro-rata ' + esc(run.proRataBasis) + ', rules ' + esc(run.ruleSnapshot.filter(r => r.version > 0).map(r => r.id + ' v' + r.version + ' (' + r.status + ')').join(', ')) + '. Approvals: manager ' + esc((run.approvals.manager || {}).by || '—') + ', payroll ' + esc((run.approvals.payroll || {}).by || '—') + '. Archived versions: ' + run.versions.length + '.</p></div>' +
      runInputs(run, locked) + runExceptions(run) + runResults(run) + runRecon(run) + runOutputs(run) + (run.recalc ? '<div class="panel"><h2>Recalculation preview</h2>' + (run.recalc.changed.length ? '<ul>' + run.recalc.changed.map(c => '<li>' + esc(c.empNo) + ': frozen ' + fm(c.frozenNetFils) + ' → today ' + fm(c.currentNetFils) + ' (' + fm(c.diffFils) + ')</li>').join('') + '</ul>' : '<p>No differences: current rules/components reproduce the frozen result.</p>') + '<p class="muted-text">' + esc(run.recalc.note) + '</p></div>' : '') +
      '<div class="panel"><h2>Run history</h2><ul>' + hist + '</ul></div>';
  }
  function runsTab() { const run = runId ? curRun() : null; return run ? runDetail(run) : runsList(); }
  function runClick(a, b) {
    const R2 = Run(); const run = curRun(); const id = b.getAttribute('data-id'), emp = b.getAttribute('data-emp');
    if (a === 'run-create') { const m = val('uae_newRunMonth'); const res = R2.createRun({ period: m, config: Object.assign({}, cfg(), { proRataBasis: val('uae_newRunBasis') || 'calendar' }), employees: emps(), user: user(), existingRuns: allRuns() }); if (res.ok) runId = res.run.id; applyResult(res, 'Created payroll run'); return true; }
    if (a === 'run-open') { runId = id; runMsg = null; draw(); return true; }
    if (a === 'run-back') { runId = ''; runMsg = null; draw(); return true; }
    if (!run) return false;
    if (a === 'run-advance') { applyResult(R2.advance(run, runCtx(run)), 'Advanced run', run); return true; }
    if (a === 'run-approve-manager') { applyResult(R2.approveStage(run, 'manager', user()), 'Manager approval recorded', run); return true; }
    if (a === 'run-approve-payroll') { applyResult(R2.approveStage(run, 'payroll', user()), 'Payroll approval recorded', run); return true; }
    if (a === 'run-rewind') { applyResult(R2.rewind(run, user(), val('uae_rw_state'), val('uae_rw_reason')), 'Run rewound', run); return true; }
    if (a === 'run-saveinput') { const v = val('uae_unp_' + emp); applyResult(R2.setInput(run, user(), emp, { unpaidLeaveDays: v === '' ? NaN : Number(v) }), 'Input saved', run); return true; }
    if (a === 'run-exclude') { applyResult(R2.setIncluded(run, user(), emp, false, val('uae_exr_' + emp)), 'Employee excluded', run); return true; }
    if (a === 'run-include') { applyResult(R2.setIncluded(run, user(), emp, true, ''), 'Employee included', run); return true; }
    if (a === 'run-ot-derive') { const dr = HRS().deriveOvertime({ date: val('uae_ot_date'), shiftStart: val('uae_ot_shiftstart'), hoursWorked: Number(val('uae_ot_hours')), cfg: Object.assign({ normalHoursPerDay: 8, ramadanPeriods: [] }, run.hoursSettings || {}) });
      if (!dr.ok) { Toast.show(dr.error, 'error'); return true; } if (dr.otMinutes === 0) { Toast.show('No overtime: ' + dr.steps[dr.steps.length - 1], 'info'); return true; }
      document.getElementById('uae_ot_start').value = dr.start; document.getElementById('uae_ot_end').value = dr.end; Toast.show(dr.steps.join(' · '), 'success'); return true; }
    if (a === 'run-ot-add') { applyResult(R2.addOvertime(run, user(), { empNo: val('uae_ot_emp'), date: val('uae_ot_date'), start: val('uae_ot_start'), end: val('uae_ot_end'), dayType: val('uae_ot_day'), approved: val('uae_ot_appr') === 'true', shiftWorker: val('uae_ot_shift') === 'true' }), 'Overtime entry added', run); return true; }
    if (a === 'run-ot-del') { applyResult(R2.removeOvertime(run, user(), id), 'Overtime entry removed', run); return true; }
    if (a === 'ex-resolve' || a === 'ex-waive') { applyResult(R2.resolveException(run, user(), id, a === 'ex-resolve' ? 'Resolved' : 'Waived', val('uae_exn_' + id)), 'Exception ' + (a === 'ex-resolve' ? 'resolved' : 'waived'), run); return true; }
    if (a === 'reopen-request') { applyResult(R2.requestReopen(run, user(), val('uae_ro_reason')), 'Reopen requested', run); return true; }
    if (a === 'reopen-approve') { applyResult(R2.decideReopen(run, user(), true), 'Run reopened', run); return true; }
    if (a === 'reopen-deny') { applyResult(R2.decideReopen(run, user(), false, 'Denied by ' + user()), 'Reopen denied', run); return true; }
    if (a === 'run-recalc') { const p = R2.recalcPreview(run, runCtx(run)); const r2 = Object.assign({}, run, { recalc: p }); saveRun(r2); runMsg = null; draw(); return true; }
    if (a === 'run-paydate') { applyResult(R2.setPaymentDate(run, user(), val('uae_paydate')), 'Payment date recorded', run); return true; }
    if (a === 'run-download' && run.register) { const csv = R2.registerCsv(run.register); try { const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const an = document.createElement('a'); an.href = url; an.download = 'TRAINING-register-' + run.period + '.csv'; document.body.appendChild(an); an.click(); an.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); audit('Downloaded training register', run.id); } catch (e) { Toast.show('Download not supported in this browser.', 'error'); } return true; }
    return false;
  }


  /* Form drafts: keep what the user typed across re-renders (errors, calculations). */
  let gwForm = null, lvDraft = null, xnForm = null, xcDraft = null;
  const grabX = () => { const o = {}; document.querySelectorAll('#uaeRoot [id^="uae_x"]').forEach(el => { if (el.tagName === 'INPUT' || el.tagName === 'SELECT') o[el.id] = el.value; }); return o; };
  const grab = (ids) => { const o = {}; ids.forEach(i => { const el = document.getElementById(i); if (el) o[i] = el.value; }); return o; };
  function applyDraft(html, st) {
    if (!st) return html; Object.keys(st).forEach(id => { const v = st[id]; if (v === undefined || v === null || !/^[\w-]+$/.test(id)) return;
      html = html.replace(new RegExp('<select id="' + id + '"[^>]*>[\\s\\S]*?</select>'), blk => blk.replace(/ selected/g, '').replace('value="' + esc(v) + '"', 'value="' + esc(v) + '" selected'));
      html = html.replace(new RegExp('(<input[^>]*? id="' + id + '")([^>]*?)(\\s*/?>)'), (m, a, b, c) => /value="/.test(b) ? m.replace(/value="[^"]*"/, 'value="' + esc(v) + '"') : a + b + ' value="' + esc(v) + '"' + c); });
    return html;
  }
  const LV_REQ_IDS = ['uae_lv_emp', 'uae_lv_type', 'uae_lv_from', 'uae_lv_to', 'uae_lv_medical', 'uae_lv_notified', 'uae_lv_misconduct', 'uae_lv_grant', 'uae_lv_relation', 'uae_lv_birth', 'uae_lv_proof', 'uae_lv_probagree', 'uae_lv_init', 'uae_lv_hajj'];
  const LV_CALC_IDS = ['uae_en_emp', 'uae_en_days', 'uae_ts_end'];
  /* ---------------- Leave tab (Phase 5) ---------------- */
  const LK = 'uae_leave';
  let lvAct = null, lvOut = '', lvMsg = '';
  const allLeave = () => Storage.get(LK, []);
  const saveLeaveAll = (list) => Storage.set(LK, list);
  const L = () => UaeLeave;
  const lvRecs = (no) => allLeave().filter(r => r.empNo === no);
  function lvBase(e) { const c = cfg(); return { regime: e.regime, workerCategory: e.category, joinDate: e.joinDate, probationMonths: e.probationMonths, restDay: e.restDay, holidays: c.holidays, basis: c.leaveDayBasis, holidaysCountAsLeave: true,
    baseline: { date: c.leaveBaselineDate, days: e.annualLeaveBalance }, contractAnnualDays: 0 }; }
  const lvDays = (u) => (u / L().UNITS).toFixed(2);
  function lvBalancesRows() {
    return emps().map(e => { const recs = lvRecs(e.empNo); const b = L().annualBalance(Object.assign(lvBase(e), { records: recs, asOf: today() }));
      const tiers = L().sickTiers({ joinDate: e.joinDate, probationMonths: e.probationMonths, yearBasis: cfg().sickYearBasis, records: recs }); const cnt = { full: 0, half: 0, unpaid: 0, other: 0 };
      Object.keys(tiers).forEach(d => { const t = tiers[d].tier; if (t === 'full') cnt.full++; else if (t === 'half') cnt.half++; else if (t === 'unpaid') cnt.unpaid++; else cnt.other++; });
      return '<tr><td>' + esc(e.empNo) + '<div class="muted-text">' + esc(e.name) + '</div></td>' + (b.ok ? '<td>' + lvDays(b.earnedUnits) + '</td><td>' + b.takenDays + '</td><td>' + b.bookedDays + '</td><td>' + b.pendingDays + '</td><td><strong>' + lvDays(b.availableUnits) + '</strong>' +
        '<details><summary>how?</summary><ul>' + b.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' + b.warnings.map(x => '<div class="muted-text">⚠ ' + esc(x) + '</div>').join('') + '</details></td>' : '<td colspan="5"><strong>Unsupported:</strong> ' + esc(b.error) + '</td>') +
        '<td>' + cnt.full + ' / ' + cnt.half + ' / ' + cnt.unpaid + (cnt.other ? ' (+' + cnt.other + ' other)' : '') + '</td></tr>'; }).join('');
  }
  const sel = (id, opts, val) => '<select id="' + id + '">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  const fld = (id, label, html) => '<div class="form-field"><label for="' + id + '">' + esc(label) + '</label>' + html + '</div>';
  const yn = (id, label) => fld(id, label, sel(id, [['false', 'No'], ['true', 'Yes']], 'false'));
  function lvActions(r) { const b = (a, l, c) => '<button class="btn ' + (c || 'btn-ghost') + ' btn-sm" data-uae-action="' + a + '" data-id="' + esc(r.id) + '">' + l + '</button> ';
    if (r.status === 'Requested') return b('lv-approve', 'Approve') + b('lv-reject', 'Reject', 'btn-danger-ghost') + b('lv-cancel', 'Cancel');
    if (r.status === 'Approved') return b('lv-adjust', 'Shorten') + b('lv-cancel', 'Cancel'); return ''; }
  function leaveTab() { return applyDraft(leaveTabRaw(), lvDraft); }
  function leaveTabRaw() {
    const all = emps(); const recs = allLeave().slice().sort((a, b) => b.from.localeCompare(a.from)); const opts = all.map(e => [e.empNo, e.empNo + ' — ' + e.name]);
    const act = lvAct ? '<div class="panel"><strong>' + esc({ 'lv-approve': 'Approve', 'lv-reject': 'Reject', 'lv-cancel': 'Cancel', 'lv-adjust': 'Shorten' }[lvAct.kind]) + ' ' + esc(lvAct.id) + '</strong> ' +
      (lvAct.kind === 'lv-adjust' ? '<label for="uae_lv_newto">New last day</label> <input type="date" id="uae_lv_newto" /> ' : '') + '<label for="uae_lv_note">' + (lvAct.kind === 'lv-approve' ? 'Note (required for unpaid leave)' : 'Reason') + '</label> <input id="uae_lv_note" /> <button class="btn btn-primary" data-uae-action="lv-confirm">Confirm</button> <button class="btn btn-ghost" data-uae-action="lv-act-cancel">Back</button></div>' : '';
    return (lvMsg ? '<div class="field-error" role="alert">' + esc(lvMsg) + '</div>' : '') +
      '<div class="panel table-panel"><h2>Annual leave balances (as of ' + esc(today()) + ')</h2><p class="muted-text">Baseline: balance in Employee Master at ' + esc(cfg().leaveBaselineDate) + ' + pro-rata accrual since (policy; statute fixes only the 30-day minimum and the first-year rule). Entitlement is calculated separately from leave salary. Sick columns: full / half / unpaid days used.</p>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Earned</th><th>Taken</th><th>Booked</th><th>Pending</th><th>Available (days)</th><th>Sick (full/half/unpaid)</th></tr></thead><tbody>' + lvBalancesRows() + '</tbody></table></div></div>' +
      '<div class="panel"><h2>New leave request</h2><div class="form-grid">' + fld('uae_lv_emp', 'Employee', sel('uae_lv_emp', opts, all[0] && all[0].empNo)) +
      fld('uae_lv_type', 'Leave type', sel('uae_lv_type', [['annual', 'Annual leave'], ['sick', 'Sick leave'], ['unpaid', 'Unpaid leave (Art. 33)'], ['hajj', 'Hajj leave (employer-granted, unpaid, once, max 30 days)'], ['maternity', 'Maternity (60 days)'], ['bereavement', 'Bereavement'], ['parental', 'Parental'], ['study', 'Study leave']], 'annual')) +
      fld('uae_lv_from', 'From', '<input type="date" id="uae_lv_from" />') + fld('uae_lv_to', 'To', '<input type="date" id="uae_lv_to" />') +
      fld('uae_lv_medical', 'Sick: medical report', sel('uae_lv_medical', [['received', 'Received'], ['pending', 'Pending'], ['none', 'None']], 'received')) + fld('uae_lv_notified', 'Sick: notified on', '<input type="date" id="uae_lv_notified" />') +
      yn('uae_lv_misconduct', 'Sick: caused by misconduct (HR-asserted)') + yn('uae_lv_grant', 'Sick in probation: employer granted unpaid leave') +
      fld('uae_lv_relation', 'Bereavement: relation', sel('uae_lv_relation', [['', '—'], ['spouse', 'Spouse (5 days)'], ['relative', 'Parent/child/sibling/grandparent/grandchild (3 days)']], '')) + fld('uae_lv_birth', 'Parental: child birth date', '<input type="date" id="uae_lv_birth" />') +
      yn('uae_lv_hajj', 'Hajj: employee declares the leave is to perform Hajj') + yn('uae_lv_proof', 'Proof provided (bereavement/parental/study)') + yn('uae_lv_probagree', 'Annual leave in probation: employer agreed') +
      fld('uae_lv_init', 'Dates set by', sel('uae_lv_init', [['employee', 'Employee request'], ['employer', 'Employer (needs ≥ 1 month notice)']], 'employee')) + '</div>' +
      '<button class="btn btn-primary" data-uae-action="lv-request">Submit request</button> <span class="muted-text">Requester: ' + esc(user()) + ' (cannot approve their own request)</span></div>' + act +
      '<div class="panel table-panel"><h2>Leave records</h2>' + (recs.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        recs.map(r => '<tr><td>' + esc(r.id) + '</td><td>' + esc(r.empNo) + '</td><td>' + esc(r.type) + (r.type === 'encashment' ? ' (' + fm(r.fils) + ')' : '') + '</td><td>' + esc(r.from || r.date || '') + (r.to ? ' → ' + esc(r.to) : '') + '</td><td>' + esc(r.days) + '</td><td><strong>' + esc(r.status) + '</strong>' +
          '<details><summary>history</summary><ul>' + (r.history || []).map(h => '<li>' + esc(h.at.slice(0, 19).replace('T', ' ')) + ' — ' + esc(h.by) + ': ' + esc(h.action) + (h.note ? ' (' + esc(h.note) + ')' : '') + '</li>').join('') + '</ul></details></td><td class="col-actions">' + lvActions(r) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No leave records yet.</p></div>') + '</div>' +
      '<div class="panel"><h2>Leave encashment, leave salary and leave at termination</h2><div class="form-grid">' + fld('uae_en_emp', 'Employee', sel('uae_en_emp', opts, all[0] && all[0].empNo)) + fld('uae_en_days', 'Days (encashment / leave salary)', '<input type="number" id="uae_en_days" min="0" step="0.5" />') + fld('uae_ts_end', 'Last working day (termination)', '<input type="date" id="uae_ts_end" />') + '</div>' +
      '<button class="btn btn-ghost" data-uae-action="lv-encash">Encash days (policy: ' + (cfg().encashmentAllowed ? 'allowed' : 'not allowed') + ')</button> <button class="btn btn-ghost" data-uae-action="lv-salary">Compare leave salary methods</button> <button class="btn btn-primary" data-uae-action="lv-terminate">Calculate leave balance at termination</button>' + (lvOut ? '<div class="panel">' + lvOut + '</div>' : '') + '</div>';
  }
  function lvEmp(id) { return emps().find(e => e.empNo === val(id)); }
  const lvBox = (title, steps, warns, extra) => '<h3>' + esc(title) + '</h3><ul>' + steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' + (extra || '') + (warns || []).map(x => '<div class="muted-text">⚠ ' + esc(x) + '</div>').join('') + '<p class="muted-text">TRAINING / SIMULATED estimate — requires professional review.</p>';
  function lvClick(a, b) {
    const id = b.getAttribute('data-id');
    if (a === 'lv-request') {
      const reqVals = grab(LV_REQ_IDS); const e = lvEmp('uae_lv_emp'); if (!e) return true; const c = cfg(); const type = val('uae_lv_type');
      const res = L().requestLeave(Object.assign(lvBase(e), { id: 'LV-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), empNo: e.empNo, type, from: val('uae_lv_from'), to: val('uae_lv_to'), by: user(), records: lvRecs(e.empNo), asOf: today(), requestDate: today(),
        initiatedBy: val('uae_lv_init'), probationAgreement: val('uae_lv_probagree') === 'true', relation: val('uae_lv_relation'), birthDate: val('uae_lv_birth'), proofProvided: val('uae_lv_proof') === 'true', hajjDeclaration: val('uae_lv_hajj') === 'true',
        sick: { medicalReport: val('uae_lv_medical'), notifiedOn: val('uae_lv_notified') || null, misconduct: val('uae_lv_misconduct') === 'true', employerUnpaidGrant: val('uae_lv_grant') === 'true' } }));
      if (!res.ok) { lvDraft = Object.assign({}, lvDraft, reqVals); lvMsg = res.error; Toast.show(res.error, 'error'); draw(); return true; }
      LV_REQ_IDS.forEach(i => { if (lvDraft) delete lvDraft[i]; }); saveLeaveAll(allLeave().concat([res.record])); audit('Leave requested', res.record.id + ' ' + e.empNo + ' ' + type); lvMsg = res.warnings.length ? 'Saved with notes: ' + res.warnings.join(' | ') : ''; Toast.show('Leave request submitted.', 'success'); draw(); return true; }
    if (['lv-approve', 'lv-reject', 'lv-cancel', 'lv-adjust'].includes(a)) { lvAct = { kind: a, id }; lvMsg = ''; draw(); return true; }
    if (a === 'lv-act-cancel') { lvAct = null; draw(); return true; }
    if (a === 'lv-confirm' && lvAct) {
      const all = allLeave(); const r = all.find(x => x.id === lvAct.id); if (!r) { lvAct = null; draw(); return true; } const e = emps().find(x => x.empNo === r.empNo); const note = val('uae_lv_note'); let res;
      if (lvAct.kind === 'lv-approve') { const bal = L().annualBalance(Object.assign(lvBase(e), { records: all.filter(x => x.empNo === r.empNo), asOf: r.from, excludeId: r.id })); res = L().decide(r, user(), true, note, { availableForRequestUnits: bal.ok ? bal.availableForRequestUnits : undefined, allowNegative: false }); }
      else if (lvAct.kind === 'lv-reject') res = L().decide(r, user(), false, note);
      else if (lvAct.kind === 'lv-cancel') res = L().cancel(r, user(), note, today());
      else res = L().adjust(r, user(), val('uae_lv_newto'), note);
      if (!res.ok) { lvMsg = res.error; Toast.show(res.error, 'error'); draw(); return true; }
      saveLeaveAll(all.map(x => x.id === r.id ? res.record : x)); audit('Leave ' + lvAct.kind.replace('lv-', ''), r.id); lvAct = null; lvMsg = ''; Toast.show('Done.', 'success'); draw(); return true; }
    if (a === 'lv-encash') { lvDraft = Object.assign({}, lvDraft, grab(LV_CALC_IDS)); const e = lvEmp('uae_en_emp'); const days = Number(val('uae_en_days')); const res = L().encash(Object.assign(lvBase(e), { id: 'EN-' + Date.now().toString(36), empNo: e.empNo, days, basicMonthly: e.basic, fullWageMonthly: e.basic + e.housing + e.transport + e.otherFixed, by: user(), records: lvRecs(e.empNo), asOf: today(), policyAllows: cfg().encashmentAllowed }));
      if (!res.ok) { lvMsg = res.error; Toast.show(res.error, 'error'); draw(); return true; } saveLeaveAll(allLeave().concat([res.record])); audit('Leave encashed', e.empNo + ' ' + days + ' days'); lvMsg = ''; lvOut = lvBox('Encashment recorded', res.steps, res.warnings, '<p><strong>' + fm(res.fils) + '</strong> on the basis of the full wage ÷ 30 (Cabinet Res. 1/2022 Art. 19(1)); at termination the payout uses basic wage (Art. 19(2)).</p>'); draw(); return true; }
    if (a === 'lv-salary') { lvDraft = Object.assign({}, lvDraft, grab(LV_CALC_IDS)); const e = lvEmp('uae_en_emp'); const days = Number(val('uae_en_days')); const full = L().leaveSalary({ method: 'during-leave-full-wage', fullWageMonthly: e.basic + e.housing + e.transport + e.otherFixed, days }); const pay = L().leaveSalary({ method: 'payout-basic', basicMonthly: e.basic, days });
      if (!full.ok) { lvMsg = full.error; draw(); return true; } lvMsg = ''; lvOut = lvBox('Leave salary — two different bases for ' + days + ' day(s)', [full.basis + ': ' + fm(full.fils), pay.basis + ': ' + fm(pay.fils)], [full.note], '<p class="muted-text">Entitlement (days) and salary (money) are separate calculations; the amounts differ because the statutory bases differ.</p>'); draw(); return true; }
    if (a === 'lv-terminate') { lvDraft = Object.assign({}, lvDraft, grab(LV_CALC_IDS)); const e = lvEmp('uae_en_emp'); const res = L().terminationSettlement(Object.assign(lvBase(e), { records: lvRecs(e.empNo), endDate: val('uae_ts_end'), basicMonthly: e.basic }));
      if (!res.ok) { lvMsg = res.error; Toast.show(res.error, 'error'); draw(); return true; } lvMsg = ''; lvOut = lvBox('Leave balance at ' + val('uae_ts_end'), res.steps, res.warnings, '<p><strong>Balance ' + lvDays(res.balanceUnits) + ' days — payout ' + fm(res.payoutFils) + '</strong> (' + esc(res.basis) + ')</p>'); draw(); return true; }
    return false;
  }

  /* ---------------- Exit & Settlement tab (Phase 6) ---------------- */
  const XK = 'uae_exits';
  let xcId = '', xcMsg = '', xcErrors = {}, gwOut = '', xcReject = false;
  const Tm = () => UaeTermination;
  const allExits = () => Storage.get(XK, []);
  const saveExit = (c) => { const a = allExits(); const i = a.findIndex(x => x.id === c.id); if (i >= 0) a[i] = c; else a.push(c); Storage.set(XK, a); };
  const curExit = () => allExits().find(x => x.id === xcId);
  const empOf = (no) => emps().find(e => e.empNo === no);
  const xcCtx = (c) => { const e = empOf(c.empNo); const cf = cfg(); return { emp: e, comps: compsOf(c.empNo), leaveRecords: lvRecs(c.empNo), runs: allRuns(), cfg: cf, baseline: { date: cf.leaveBaselineDate, days: e.annualLeaveBalance }, now: new Date().toISOString() }; };
  function syncEmployee(c) { // keeps Employee Master consistent with the exit case (payroll stops after the last working day)
    const all = emps(); const e = all.find(x => x.empNo === c.empNo); if (!e) return; const n = Object.assign({}, e);
    if (['Approved'].includes(c.status)) { n.lastWorkingDay = c.lastWorkingDay; n.status = 'Exiting'; } else if (['Paid', 'Closed'].includes(c.status)) { n.lastWorkingDay = c.lastWorkingDay; n.status = 'Exited'; } else if (e.lastWorkingDay === c.lastWorkingDay && ['Exiting', 'Exited'].includes(e.status)) { delete n.lastWorkingDay; n.status = 'Active'; }
    Storage.set(K.emps, all.map(x => x.empNo === e.empNo ? n : x));
  }
  function xcApply(res, label, c0) { if (!res.ok) { xcDraft = grabX(); xcMsg = res.error; if (res.errors && !Array.isArray(res.errors)) xcErrors = res.errors; Toast.show(res.error, 'error'); draw(); return; } const c = res.case; saveExit(c); xcDraft = null; xcMsg = ''; xcErrors = {}; syncEmployee(c); audit(label, c.id + ' ' + c.empNo); Toast.show(label + '.', 'success'); draw(); }
  function gratuityWorkspace() { return applyDraft(gratuityWorkspaceRaw(), gwForm); }
  function gratuityWorkspaceRaw() {
    const all = emps(); const opts = all.map(e => [e.empNo, e.empNo + ' — ' + e.name]);
    return '<div class="panel"><h2>Gratuity workspace</h2><p class="muted-text">Estimate of the end-of-service gratuity (Decree-Law 33/2021 Art. 51) with every step shown. Training estimate; not legal advice.</p><div class="form-grid">' +
      fld('uae_gw_emp', 'Employee', sel('uae_gw_emp', opts, all[0] && all[0].empNo)) + fld('uae_gw_end', 'Employment end date', '<input type="date" id="uae_gw_end" />') +
      fld('uae_gw_sc', 'Scenario', sel('uae_gw_sc', [['resignation', 'Resignation'], ['termination', 'Employer termination / other']], 'resignation')) +
      fld('uae_gw_unp', 'Unpaid absence days (blank = from leave records)', '<input type="number" id="uae_gw_unp" min="0" step="1" />') + fld('uae_gw_prior', 'Prior settlements already paid (AED)', '<input type="number" id="uae_gw_prior" min="0" step="0.01" value="0" />') +
      fld('uae_gw_rule', 'Rule version', sel('uae_gw_rule', [['', 'Automatic by end date'], ['UAE-GRAT-2022', 'Pin: UAE-GRAT-2022 (current)'], ['UAE-GRAT-LEGACY', 'Pin: UAE-GRAT-LEGACY (historical)']], '')) + '</div>' +
      '<button class="btn btn-primary" data-uae-action="gw-calc">Calculate gratuity</button> <button class="btn btn-ghost" data-uae-action="gw-compare">Compare current vs legacy rule</button>' + (gwOut ? '<div class="panel">' + gwOut + '</div>' : '') + '</div>';
  }
  function gwOne(e, endDate, scenario, unp, prior, ruleId) {
    const recs = lvRecs(e.empNo); const comps = compsOf(e.empNo); const b = Tm().monthlyFixedAt(e, comps, endDate); const cf = cfg();
    const unpaid = unp !== '' && unp !== undefined ? Number(unp) : L().unpaidAbsenceDaysForGratuity(recs, endDate, e.joinDate, e.probationMonths, cf.sickYearBasis);
    const g = Engine().gratuity({ regime: e.regime, workerCategory: e.category, startDate: e.joinDate, endDate, scenario, basicMonthly: b.basicFils / 100, unpaidAbsenceDays: unpaid, priorSettlements: prior, workPattern: e.workPattern, annualContractHours: e.annualContractHours, fullTimeAnnualHours: e.fullTimeAnnualHours, ruleId: ruleId || undefined });
    return { g, b, unpaid };
  }
  const Engine = () => UaeEngine;
  function gwHtml(e, endDate, r, title) {
    const g = r.g; if (!g.ok) return '<h3>' + esc(title) + '</h3><div class="field-error" role="alert">' + esc(g.errors[0].msg) + '</div>';
    const rule = UaeRules.getRule(g.ruleId); const x = g.eligible ? Tm().gratuityCrossCheck(g.serviceDays, r.b.basicFils, rule.params, g.ruleId === 'UAE-GRAT-LEGACY' ? (document.getElementById('uae_gw_sc') || {}).value : undefined) : 0;
    return '<h3>' + esc(title) + ' — ' + esc(g.ruleId) + ' (' + esc(rule.status) + ', effective ' + esc(rule.effectiveFrom) + ' → ' + esc(rule.effectiveTo || 'open') + ')</h3><div class="table-scroll"><table class="data-table"><tbody>' +
      '<tr><th>Eligible service (days)</th><td>' + g.serviceDays + (g.eligible ? ' (first-tier ' + g.tier1ServiceDays + ', second-tier ' + g.tier2ServiceDays + ')' : ' — below the 365-day minimum: not eligible') + '</td></tr>' +
      '<tr><th>Calculation basis</th><td>Last basic wage ' + fm(r.b.basicFils) + ' per month (not gross, not WPS salary); day rate = basic ÷ 30 = ' + (g.eligible ? fm(Math.round(g.dailyBasicFils)) + ' (unrounded ' + (g.dailyBasicFils / 100).toFixed(4) + ')' : '—') + '</td></tr>' +
      '<tr><th>Eligible days</th><td>' + (g.eligible ? g.entitledDays.toFixed(4) + ' days = (' + g.entitledDaysNumerator + ') ÷ 365' : '—') + '</td></tr>' +
      '<tr><th>Gross entitlement</th><td><strong>' + fm(g.grossFils || 0) + '</strong>' + (g.capped ? ' (capped at ' + fm(g.capFils) + ')' : g.eligible ? ' (cap ' + fm(g.capFils) + ' not reached)' : '') + '</td></tr>' +
      '<tr><th>Prior settlements</th><td>' + fm(g.priorSettlementsFils || 0) + '</td></tr><tr><th>Final estimated settlement</th><td><strong>' + fm(g.netFils || 0) + '</strong></td></tr>' +
      '<tr><th>Independent cross-check</th><td>' + (g.eligible ? fm(x) + (x === g.grossFils ? ' — matches' : ' — <strong>MISMATCH</strong>') : 'n/a') + '</td></tr></tbody></table></div>' +
      '<details><summary>Formula steps</summary><ul>' + g.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '<li>Unpaid absence excluded: ' + r.unpaid + ' day(s) (Art. 51(4); assumption: unpaid leave + unpaid sick days)</li></ul></details>' +
      '<details><summary>Open issues on this rule (' + (rule.openIssues || []).length + ')</summary><ul>' + (rule.openIssues || []).map(i => '<li>' + esc(i) + '</li>').join('') + '</ul></details>' + g.warnings.map(w => '<div class="muted-text">⚠ ' + esc(w) + '</div>').join('') + '<p class="muted-text">' + esc(g.disclaimer) + '</p>';
  }
  function exitList() { return applyDraft(exitListRaw(), xnForm); }
  function exitListRaw() {
    const exits = allExits().slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)); const all = emps(); const T2 = Tm();
    return '<div class="panel"><h2>Open an exit case</h2><div class="form-grid">' + fld('uae_xn_emp', 'Employee', sel('uae_xn_emp', all.map(e => [e.empNo, e.empNo + ' — ' + e.name]), all[0] && all[0].empNo)) +
      fld('uae_xn_reason', 'Reason', sel('uae_xn_reason', Object.keys(T2.REASONS).map(k => [k, T2.REASONS[k].label]), 'resignation')) + fld('uae_xn_given', 'Notice given on', '<input type="date" id="uae_xn_given" />') + fld('uae_xn_lwd', 'Last working day', '<input type="date" id="uae_xn_lwd" />') + '</div>' +
      '<button class="btn btn-primary" data-uae-action="xc-create">Open case</button></div>' +
      '<div class="panel table-panel"><h2>Exit cases</h2>' + (exits.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Case</th><th>Employee</th><th>Reason</th><th>Last day</th><th>Status</th><th>Net (AED)</th><th></th></tr></thead><tbody>' +
        exits.map(c => '<tr><td>' + esc(c.id) + '</td><td>' + esc(c.empNo) + '</td><td>' + esc(T2.REASONS[c.reason].label) + '</td><td>' + esc(c.lastWorkingDay) + '</td><td><strong>' + esc(c.status) + '</strong></td><td>' + (c.worksheet ? fm(c.worksheet.totals.netFils) : '—') + '</td><td><button class="btn btn-ghost btn-sm" data-uae-action="xc-open" data-id="' + esc(c.id) + '">Open</button></td></tr>').join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No exit cases yet.</p></div>') + '</div>';
  }
  const eerr = (k) => xcErrors[k] ? '<div class="field-error" role="alert">' + esc(xcErrors[k]) + '</div>' : '';
  function exitDetail(c) { return applyDraft(exitDetailRaw(c), xcDraft); }
  function exitDetailRaw(c) {
    const e = empOf(c.empNo); const T2 = Tm(); const lock = ['Pending Approval', 'Approved', 'Paid', 'Closed'].includes(c.status); const dis = lock ? ' disabled' : ''; const w = c.worksheet;
    const inputs = '<div class="panel"><h2>Case inputs</h2>' + (lock ? '<p class="muted-text">Locked (' + esc(c.status) + '). Return it to Draft (reject with a reason) to change inputs.</p>' : '') + '<div class="form-grid">' +
      fld('uae_xc_reason', 'Reason', sel('uae_xc_reason', Object.keys(T2.REASONS).map(k => [k, T2.REASONS[k].label]), c.reason).replace('<select', '<select' + dis)) + eerr('reason') +
      fld('uae_xc_given', 'Notice given on', '<input type="date" id="uae_xc_given" value="' + esc(c.noticeGivenOn) + '"' + dis + ' />') + eerr('noticeGivenOn') + fld('uae_xc_lwd', 'Last working day', '<input type="date" id="uae_xc_lwd" value="' + esc(c.lastWorkingDay) + '"' + dis + ' />') + eerr('lastWorkingDay') +
      fld('uae_xc_days', 'Contract notice days (30–90)', '<input type="number" id="uae_xc_days" min="30" max="90" value="' + esc(c.noticeDays) + '"' + dis + ' />') + eerr('noticeDays') +
      fld('uae_xc_waiver', 'Notice waiver', sel('uae_xc_waiver', [['none', 'None'], ['agreed-exemption', 'Exemption agreed by both parties']], c.noticeWaiver.type).replace('<select', '<select' + dis)) + fld('uae_xc_lieu', 'If waived: worker keeps pay for waived days (scenario assumption)', sel('uae_xc_lieu', [['false', 'No'], ['true', 'Yes']], String(!!c.noticeWaiver.payInLieu)).replace('<select', '<select' + dis)) +
      fld('uae_xc_recovery', 'If the worker owes notice pay', sel('uae_xc_recovery', [['recover', 'Recover from settlement'], ['waive', 'Company waives']], c.noticeRecovery).replace('<select', '<select' + dis)) +
      fld('uae_xc_js', 'Job-search days taken (employer termination)', '<input type="number" id="uae_xc_js" min="0" value="' + esc(c.jobSearchDaysTaken) + '"' + dis + ' />') + eerr('jobSearchDaysTaken') +
      fld('uae_xc_fsh', 'Final-month salary', sel('uae_xc_fsh', [['in-settlement', 'Pay it in this settlement'], ['already-in-payroll', 'Already paid through payroll']], c.finalSalaryHandling).replace('<select', '<select' + dis)) +
      fld('uae_xc_prior', 'Gratuity already paid earlier (AED)', '<input type="number" id="uae_xc_prior" min="0" step="0.01" value="' + esc(c.priorGratuityAed) + '"' + dis + ' />') + eerr('priorGratuityAed') +
      fld('uae_xc_unp', 'Unpaid absence override (days; blank = from leave records)', '<input type="number" id="uae_xc_unp" min="0" value="' + esc(c.unpaidAbsenceOverride === null || c.unpaidAbsenceOverride === undefined ? '' : c.unpaidAbsenceOverride) + '"' + dis + ' />') +
      fld('uae_xc_legacy', 'Legacy gratuity calculation (Art. 68(3), undefined-term contract)', sel('uae_xc_legacy', [['false', 'No'], ['true', 'Yes']], String(!!c.legacyCalculation)).replace('<select', '<select' + dis)) + '</div>' +
      '<button class="btn btn-ghost" data-uae-action="xc-save"' + dis + '>Save inputs</button> <button class="btn btn-primary" data-uae-action="xc-calc"' + dis + '>Calculate worksheet</button></div>';
    const lists = '<div class="panel"><h2>Extra earnings and deductions</h2><div class="form-grid">' + fld('uae_xe_desc', 'Earning: description', '<input id="uae_xe_desc"' + dis + ' />') + fld('uae_xe_aed', 'Amount (AED)', '<input type="number" id="uae_xe_aed" min="0" step="0.01"' + dis + ' />') + fld('uae_xe_basis', 'Basis', sel('uae_xe_basis', [['contractual', 'Contractual'], ['policy', 'Company policy'], ['scenario', 'Instructor scenario assumption']], 'contractual').replace('<select', '<select' + dis)) + '</div><button class="btn btn-ghost" data-uae-action="xc-add-earning"' + dis + '>Add earning</button>' +
      '<div class="form-grid">' + fld('uae_xd_desc', 'Deduction: description', '<input id="uae_xd_desc"' + dis + ' />') + fld('uae_xd_aed', 'Amount (AED)', '<input type="number" id="uae_xd_aed" min="0" step="0.01"' + dis + ' />') + fld('uae_xd_cat', 'Category', sel('uae_xd_cat', Object.keys(UaePayroll.DED_CATS).filter(k => k !== 'unpaid-leave').map(k => [k, UaePayroll.DED_CATS[k]]), 'advance').replace('<select', '<select' + dis)) +
      fld('uae_xd_against', 'Taken from', sel('uae_xd_against', [['salary', 'Final salary'], ['eosb', 'End-of-service benefits']], 'salary').replace('<select', '<select' + dis)) + fld('uae_xd_legal', 'Legal basis (required for end-of-service deductions)', '<input id="uae_xd_legal"' + dis + ' />') + fld('uae_xd_due', 'Date the amount became due (penalty/damage, Art. 29(2))', '<input type="date" id="uae_xd_due"' + dis + ' />') + fld('uae_xd_agreed', 'Worker agreed to a later deduction', sel('uae_xd_agreed', [['false', 'No'], ['true', 'Yes']], 'false').replace('<select', '<select' + dis)) + fld('uae_xd_consent', 'Written consent on file (loans)', sel('uae_xd_consent', [['false', 'No'], ['true', 'Yes']], 'false').replace('<select', '<select' + dis)) + '</div><button class="btn btn-ghost" data-uae-action="xc-add-deduction"' + dis + '>Add deduction</button>' + eerr('earning0') + eerr('deduction0') +
      '<ul>' + c.otherEarnings.map((x, i) => '<li>Earning: ' + esc(x.description) + ' ' + aed(x.aed) + ' (' + esc(x.basis) + ') <button class="btn btn-danger-ghost btn-sm" data-uae-action="xc-del-earning" data-i="' + i + '"' + dis + '>Remove</button></li>').join('') + c.deductions.map((x, i) => '<li>Deduction: ' + esc(x.description) + ' ' + aed(x.aed) + ' — ' + esc(UaePayroll.DED_CATS[x.category]) + ' from ' + esc(x.against) + ' <button class="btn btn-danger-ghost btn-sm" data-uae-action="xc-del-deduction" data-i="' + i + '"' + dis + '>Remove</button></li>').join('') + '</ul></div>';
    let sheet = '<div class="panel"><h2>Settlement worksheet</h2><p class="muted-text">Not calculated yet.</p></div>';
    if (w) { const exr = w.exceptions.map(x => '<tr><td>' + esc(x.id) + '</td><td>' + esc(x.severity) + '</td><td>' + esc(x.code) + '</td><td>' + esc(x.msg) + '</td><td>' + esc(x.suggestion) + '</td><td>' + (x.status === 'Open' ? (lock ? 'Open' : '<input id="uae_xx_' + esc(x.id) + '" placeholder="Note (required)" aria-label="Note for ' + esc(x.id) + '" /> <button class="btn btn-ghost btn-sm" data-uae-action="xc-ex-waive" data-id="' + esc(x.id) + '">Waive</button> <button class="btn btn-ghost btn-sm" data-uae-action="xc-ex-resolve" data-id="' + esc(x.id) + '">Resolve</button>') : '<strong>' + esc(x.status) + '</strong><div class="muted-text">' + esc(x.resolvedBy) + ': ' + esc(x.note) + '</div>') + '</td></tr>').join('');
      sheet = '<div class="panel table-panel"><h2>Settlement worksheet — ' + esc(c.empNo) + '</h2><p class="muted-text">Basis tags separate statutory obligations from contractual terms, company policy and instructor scenario assumptions. Last basic ' + fm(w.lastBasicFils) + ' · last full wage ' + fm(w.lastWageFils) + ' · payment due by ' + esc(w.dueBy) + ' (' + w.dueDays + ' days, Art. ' + (w.dueDays === 10 ? '15' : '53') + ').</p>' +
        '<div class="table-scroll"><table class="data-table"><thead><tr><th>Line</th><th>Type</th><th>AED</th><th>Basis</th><th>Reference</th><th>Taken from</th><th>Explanation</th></tr></thead><tbody>' + w.lines.map(l => '<tr><td>' + esc(l.code) + '<div class="muted-text">' + esc(l.label) + '</div></td><td>' + (l.kind === 'earning' ? 'Earning' : 'Deduction') + '</td><td>' + (l.kind === 'deduction' ? '− ' : '') + fm(l.fils) + '</td><td>' + esc(l.basis) + '</td><td>' + esc(l.ref) + '</td><td>' + esc(l.against) + '</td><td><details><summary>how?</summary><ul>' + l.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul></details></td></tr>').join('') + '</tbody></table></div>' +
        '<p><strong>Earnings ' + fm(w.totals.earningsFils) + ' − deductions ' + fm(w.totals.deductionsFils) + ' = net ' + fm(w.totals.netFils) + '</strong>' + (w.totals.owedByEmployeeFils ? ' — <strong>employee owes ' + fm(w.totals.owedByEmployeeFils) + '</strong>' : '') + '</p>' +
        '<details><summary>Notice calculation</summary><ul>' + w.notice.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul></details><details><summary>Basic salary history (Art. 51(5): the LAST basic wage is used)</summary><ul>' + w.salaryHistory.map(h => '<li>' + esc(h.from) + ' → ' + esc(h.to || 'open') + ': ' + aed(h.aed) + (h.implicit ? ' (Employee Master)' : '') + '</li>').join('') + '</ul></details>' +
        (w.notes.length ? '<ul>' + w.notes.map(n => '<li class="muted-text">' + esc(n) + '</li>').join('') + '</ul>' : '') + '<h3>Exceptions</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Severity</th><th>Code</th><th>Issue</th><th>Suggested correction</th><th>Status</th></tr></thead><tbody>' + exr + '</tbody></table></div>' +
        '<p class="muted-text">Pinned rules: ' + esc(w.ruleSnapshot.map(r => r.id + ' (' + r.status + ')').join(', ')) + '. ' + esc(w.disclaimer) + '</p></div>'; }
    const checklist = '<div class="panel table-panel"><h2>Asset-return checklist</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>Item</th><th>Status</th><th>Note</th><th></th></tr></thead><tbody>' + c.assets.map((a, i) => '<tr><td>' + esc(a.item) + '</td><td>' + sel('uae_xa_st_' + i, [['Pending', 'Pending'], ['Returned', 'Returned'], ['Missing', 'Missing'], ['Waived', 'Waived'], ['N/A', 'N/A']], a.status).replace('<select', '<select' + (['Approved', 'Paid', 'Closed'].includes(c.status) ? ' disabled' : '')) + '</td><td><input id="uae_xa_n_' + i + '" value="' + esc(a.note) + '"' + (['Approved', 'Paid', 'Closed'].includes(c.status) ? ' disabled' : '') + ' aria-label="Note for ' + esc(a.item) + '" /></td><td><button class="btn btn-ghost btn-sm" data-uae-action="xc-asset" data-i="' + i + '">Set</button></td></tr>').join('') + '</tbody></table></div></div>';
    const ei = c.exitInterview; const interview = '<div class="panel"><h2>Exit interview</h2><div class="form-grid">' + fld('uae_xi_status', 'Status', sel('uae_xi_status', [['Pending', 'Pending'], ['Completed', 'Completed'], ['Declined', 'Declined by employee']], ei.status)) + fld('uae_xi_date', 'Date', '<input type="date" id="uae_xi_date" value="' + esc(ei.date) + '" />') + fld('uae_xi_cat', 'Main reason for leaving', '<input id="uae_xi_cat" value="' + esc(ei.reasonCategory) + '" />') +
      fld('uae_xi_rating', 'Overall rating (1–5)', '<input type="number" id="uae_xi_rating" min="1" max="5" value="' + esc(ei.rating === null ? '' : ei.rating) + '" />') + fld('uae_xi_fb', 'Feedback', '<input id="uae_xi_fb" value="' + esc(ei.feedback) + '" />') + fld('uae_xi_note', 'If declined: note', '<input id="uae_xi_note" value="' + esc(ei.declinedNote) + '" />') + '</div><button class="btn btn-ghost" data-uae-action="xc-interview">Save exit interview</button></div>';
    const docs = '<div class="panel"><h2>Final documents</h2><ul>' + c.documents.map((d, i) => '<li>' + esc(d.name) + ' — <strong>' + esc(d.status) + '</strong> <button class="btn btn-ghost btn-sm" data-uae-action="xc-doc" data-i="' + i + '" data-st="Issued">Issue</button> <button class="btn btn-ghost btn-sm" data-uae-action="xc-doc" data-i="' + i + '" data-st="N/A">N/A</button></li>').join('') + '</ul>' +
      '<details><summary>Experience certificate preview (Art. 13(11))</summary>' + (function () { const x = T2.experienceCertificate(e, c, w, 0); return '<h3>' + esc(x.title) + '</h3><ul>' + x.lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul><p class="muted-text">' + esc(x.note) + '</p>'; })() + '</details></div>';
    const act = (a, l, cls) => '<button class="btn ' + (cls || 'btn-primary') + '" data-uae-action="' + a + '">' + l + '</button> ';
    let actions = '<button class="btn btn-ghost" data-uae-action="xc-back">← All cases</button> ';
    if (c.status === 'Calculated') actions += act('xc-submit', 'Submit for approval'); if (c.status === 'Pending Approval') actions += act('xc-approve', 'Approve settlement') + act('xc-reject-start', 'Return to Draft', 'btn-danger-ghost'); if (c.status === 'Approved') actions += '<label for="uae_xp_date">Payment date</label> <input type="date" id="uae_xp_date" /> <label for="uae_xp_ref">Training reference</label> <input id="uae_xp_ref" /> ' + act('xc-pay', 'Record payment (simulated)') + act('xc-reject-start', 'Return to Draft', 'btn-danger-ghost');
    if (c.status === 'Paid') actions += act('xc-close', 'Close case');
    const rej = xcReject ? '<div class="panel"><label for="uae_xr_reason">Reason for returning to Draft</label> <input id="uae_xr_reason" /> <button class="btn btn-danger" data-uae-action="xc-reject-ok">Confirm</button> <button class="btn btn-ghost" data-uae-action="xc-reject-cancel">Cancel</button></div>' : '';
    const hist = c.history.slice().reverse().slice(0, 30).map(h => '<li>' + esc(h.at.slice(0, 19).replace('T', ' ')) + ' — ' + esc(h.by) + ': ' + esc(h.action) + (h.note ? ' (' + esc(h.note) + ')' : '') + '</li>').join('');
    return '<div class="panel"><h2>' + esc(c.id) + ' — ' + esc(e.name) + ' (' + esc(c.empNo) + ') · ' + esc(c.status) + '</h2>' + (xcMsg ? '<div class="field-error" role="alert">' + esc(xcMsg) + '</div>' : '') + '<div>' + actions + '</div>' + rej +
      '<p class="muted-text">Created by ' + esc(c.createdBy) + (c.submittedBy ? ' · submitted by ' + esc(c.submittedBy) : '') + (c.approvedBy ? ' · approved by ' + esc(c.approvedBy) : '') + (c.payment ? ' · paid (simulated) ' + esc(c.payment.date) + ' ref ' + esc(c.payment.ref) + (c.payment.late ? ' — LATE vs ' + esc(c.payment.dueBy) : '') : '') + '</p></div>' + inputs + lists + sheet + checklist + interview + docs + '<div class="panel"><h2>History</h2><ul>' + hist + '</ul></div>';
  }
  function exitTab() { const c = xcId ? curExit() : null; return c ? exitDetail(c) : (xcMsg ? '<div class="field-error" role="alert">' + esc(xcMsg) + '</div>' : '') + gratuityWorkspace() + exitList(); }
  function xcPatch() {
    const n = (id) => { const v = val(id); return v === '' ? NaN : Number(v); }; const un = val('uae_xc_unp');
    return { reason: val('uae_xc_reason'), noticeGivenOn: val('uae_xc_given'), lastWorkingDay: val('uae_xc_lwd'), noticeDays: n('uae_xc_days'), noticeWaiver: { type: val('uae_xc_waiver'), payInLieu: val('uae_xc_lieu') === 'true' }, noticeRecovery: val('uae_xc_recovery'), jobSearchDaysTaken: val('uae_xc_js') === '' ? 0 : Number(val('uae_xc_js')),
      finalSalaryHandling: val('uae_xc_fsh'), priorGratuityAed: val('uae_xc_prior') === '' ? 0 : Number(val('uae_xc_prior')), unpaidAbsenceOverride: un === '' ? null : Number(un), legacyCalculation: val('uae_xc_legacy') === 'true' };
  }
  function xcClick(a, b) {
    const i = Number(b.getAttribute('data-i')); const id = b.getAttribute('data-id'); const T2 = Tm();
    if (a === 'gw-calc' || a === 'gw-compare') { gwForm = grab(['uae_gw_emp', 'uae_gw_end', 'uae_gw_sc', 'uae_gw_unp', 'uae_gw_prior', 'uae_gw_rule']); const e = empOf(val('uae_gw_emp')); const end = val('uae_gw_end'); const sc = val('uae_gw_sc'); const unp = val('uae_gw_unp'); const prior = Number(val('uae_gw_prior') || 0);
      if (a === 'gw-calc') gwOut = gwHtml(e, end, gwOne(e, end, sc, unp, prior, val('uae_gw_rule')), 'Result'); else gwOut = gwHtml(e, end, gwOne(e, end, sc, unp, prior, 'UAE-GRAT-2022'), 'Current rule') + gwHtml(e, end, gwOne(e, end, sc, unp, prior, 'UAE-GRAT-LEGACY'), 'Historical rule') + '<p class="muted-text">The legacy rule applies to employment that ended before 2 Feb 2022, or by choice under Art. 68(3) for undefined-term contracts; its text has not been read (Needs Review).</p>'; draw(); return true; }
    if (a === 'xc-create') { xnForm = grab(['uae_xn_emp', 'uae_xn_reason', 'uae_xn_given', 'uae_xn_lwd']); const e = empOf(val('uae_xn_emp')); const c = T2.newCase({ id: 'EXIT-' + Date.now().toString(36).toUpperCase(), emp: e, by: user(), patch: { reason: val('uae_xn_reason'), noticeGivenOn: val('uae_xn_given'), lastWorkingDay: val('uae_xn_lwd') } });
      const er = T2.validateCase(e, c); if (Object.keys(er).length) { xcMsg = Object.values(er)[0]; Toast.show(xcMsg, 'error'); draw(); return true; } saveExit(c); xnForm = null; xcId = c.id; xcMsg = ''; xcErrors = {}; audit('Exit case opened', c.id + ' ' + c.empNo); draw(); return true; }
    if (a === 'xc-open') { xcDraft = null; xcId = id; xcMsg = ''; xcErrors = {}; xcReject = false; draw(); return true; }
    if (a === 'xc-back') { xcDraft = null; xcId = ''; xcMsg = ''; xcErrors = {}; xcReject = false; draw(); return true; }
    const c = curExit(); if (!c) return false; const e = empOf(c.empNo);
    if (a === 'xc-save') { xcApply(T2.update(c, user(), xcPatch()), 'Inputs saved', c); return true; }
    if (a === 'xc-calc') { const up = T2.update(c, user(), xcPatch()); if (!up.ok) { xcApply(up, 'x', c); return true; } const res = T2.calculate(up.case, xcCtx(up.case), user()); if (!res.ok) { saveExit(up.case); xcDraft = grabX(); xcMsg = res.error; xcErrors = res.errors || {}; Toast.show(res.error, 'error'); draw(); return true; } xcApply(res, 'Worksheet calculated', c); return true; }
    if (a === 'xc-add-earning') { const x = { description: val('uae_xe_desc').trim(), aed: Number(val('uae_xe_aed')), basis: val('uae_xe_basis') }; if (!x.description || !(x.aed > 0)) { xcDraft = grabX(); xcMsg = 'Earning needs a description and an amount > 0'; draw(); return true; } xcApply(T2.update(c, user(), { otherEarnings: c.otherEarnings.concat([x]) }), 'Earning added', c); return true; }
    if (a === 'xc-add-deduction') { const x = { description: val('uae_xd_desc').trim(), aed: Number(val('uae_xd_aed')), category: val('uae_xd_cat'), against: val('uae_xd_against'), legalBasis: val('uae_xd_legal').trim(), consentOnFile: val('uae_xd_consent') === 'true', dueDate: val('uae_xd_due'), agreedOtherwise: val('uae_xd_agreed') === 'true', basis: 'policy' }; if (!x.description || !(x.aed > 0)) { xcDraft = grabX(); xcMsg = 'Deduction needs a description and an amount > 0'; draw(); return true; } xcApply(T2.update(c, user(), { deductions: c.deductions.concat([x]) }), 'Deduction added', c); return true; }
    if (a === 'xc-del-earning') { xcApply(T2.update(c, user(), { otherEarnings: c.otherEarnings.filter((_, k) => k !== i) }), 'Earning removed', c); return true; }
    if (a === 'xc-del-deduction') { xcApply(T2.update(c, user(), { deductions: c.deductions.filter((_, k) => k !== i) }), 'Deduction removed', c); return true; }
    if (a === 'xc-ex-waive' || a === 'xc-ex-resolve') { xcApply(T2.resolveException(c, user(), id, a === 'xc-ex-waive' ? 'Waived' : 'Resolved', val('uae_xx_' + id)), 'Exception ' + (a === 'xc-ex-waive' ? 'waived' : 'resolved'), c); return true; }
    if (a === 'xc-asset') { xcApply(T2.setAsset(c, user(), i, val('uae_xa_st_' + i), val('uae_xa_n_' + i)), 'Asset item updated', c); return true; }
    if (a === 'xc-interview') { const r = val('uae_xi_rating'); xcApply(T2.setExitInterview(c, user(), { status: val('uae_xi_status'), date: val('uae_xi_date'), reasonCategory: val('uae_xi_cat'), feedback: val('uae_xi_fb'), declinedNote: val('uae_xi_note'), rating: r === '' ? null : Number(r) }), 'Exit interview saved', c); return true; }
    if (a === 'xc-submit') { xcApply(T2.submit(c, user()), 'Submitted for approval', c); return true; }
    if (a === 'xc-approve') { xcApply(T2.approve(c, user()), 'Settlement approved', c); return true; }
    if (a === 'xc-reject-start') { xcReject = true; draw(); return true; } if (a === 'xc-reject-cancel') { xcReject = false; draw(); return true; }
    if (a === 'xc-reject-ok') { const res = T2.reject(c, user(), val('uae_xr_reason')); if (res.ok) xcReject = false; xcApply(res, 'Returned to Draft', c); return true; }
    if (a === 'xc-pay') { xcApply(T2.recordPayment(c, user(), val('uae_xp_date'), val('uae_xp_ref')), 'Payment recorded (simulated)', c); return true; }
    if (a === 'xc-doc') { xcApply(T2.setDocument(c, user(), i, b.getAttribute('data-st')), 'Document updated', c); return true; }
    if (a === 'xc-close') { xcApply(T2.close(c, user()), 'Case closed', c); return true; }
    return false;
  }

  /* ---------------- WPS Lab + Payslips (Phase 7) ---------------- */
  const WK = 'uae_wps';
  let wpsRun = '', wpsMsg = '', wpsEdit = null, wpsDraft = null, psSel = null, mySel = null, myBound = false;
  const Wp = () => UaeWps, Ps = () => UaePayslip;
  const allWps = () => Storage.get(WK, []);
  const saveWps = (b) => { const a = allWps(); const i = a.findIndex(x => x.id === b.id); if (i >= 0) a[i] = b; else a.push(b); Storage.set(WK, a); };
  const wpsRunObj = () => allRuns().find(r => r.id === wpsRun);
  const wpsBatch = () => allWps().find(b => b.id === 'WPS-' + wpsRun);
  const sessionNow = () => (typeof Auth !== 'undefined' && Auth.getSession && Auth.getSession()) || null;
  function wpsApply(res, label) {
    if (!res.ok) { wpsMsg = res.error; wpsDraft = grab(['uae_wps_reason', 'uae_wps_pid', 'uae_wps_bank', 'uae_wps_ps', 'uae_wps_pe', 'uae_wps_name']); Toast.show(res.error, 'error'); draw(); return; }
    saveWps(res.batch); wpsMsg = ''; wpsDraft = null; audit(label, res.batch.id + ' ' + res.batch.status); Toast.show(label + '.', 'success'); draw();
  }
  function wpsTab() { return applyDraft(wpsTabRaw(), wpsDraft); }
  function wpsTabRaw() {
    const runs = allRuns().filter(r => Wp().eligibleRun(r).ok); const run = wpsRun ? wpsRunObj() : null; const banner = '<div class="panel ds-notice"><strong>' + esc(Wp().LABEL) + '</strong><p class="muted-text">' + esc(Wp().SPEC) + ' Generating anything here does not submit payroll to a bank, MOHRE or any authority, and no salary is transferred.</p></div>';
    const head = '<div class="panel"><h2>WPS preparation &amp; validation lab</h2><div class="form-grid"><div class="form-field"><label for="uae_wps_run">Payroll period (payroll-approved runs only)</label><select id="uae_wps_run">' + (runs.length ? runs.map(r => '<option value="' + esc(r.id) + '"' + (r.id === wpsRun ? ' selected' : '') + '>' + esc(r.period + ' — ' + r.id + ' (' + r.status + ')') + '</option>').join('') : '<option value="">No payroll-approved run yet</option>') + '</select></div></div><button class="btn btn-primary" data-uae-action="wps-open"' + (runs.length ? '' : ' disabled') + '>Open / create batch</button></div>';
    if (!run) return banner + head + (wpsMsg ? '<div class="field-error" role="alert">' + esc(wpsMsg) + '</div>' : '');
    const b = wpsBatch(); if (!b) return banner + head;
    return banner + head + wpsBatchView(run, b);
  }
  function wpsBatchView(run, b) {
    const emp = emps(); const v = b.validation; const errs = v ? v.errors : []; const nErr = errs.filter(e => e.severity === 'error').length; const rec = v ? v.reconciliation : null; const st = b.status; const locked = !['Draft', 'Prepared', 'Validated', 'Validation failed', 'Simulated rejected'].includes(st);
    const act = (a, l, c, dis) => '<button class="btn ' + (c || 'btn-ghost') + '" data-uae-action="' + a + '"' + (dis ? ' disabled' : '') + '>' + l + '</button> ';
    let h = '<div class="panel"><h2>' + esc(b.id) + ' — ' + esc(b.period) + ' · <span id="wpsStatus">' + esc(st) + '</span></h2>' + (wpsMsg ? '<div class="field-error" role="alert">' + esc(wpsMsg) + '</div>' : '') +
      '<div>' + act('wps-prepare', b.records.length ? 'Re-prepare from payroll' : 'Prepare from payroll', 'btn-primary', st === 'Simulated accepted' || st === 'Simulated submitted') + act('wps-validate', 'Validate', '', locked) + act('wps-submit', st === 'Simulated rejected' ? 'Resubmit (simulated)' : 'Submit (simulated)', 'btn-primary', !['Validated', 'Simulated rejected'].includes(st)) + act('wps-accept', 'Simulated outcome: accept', '', st !== 'Simulated submitted') + act('wps-csv', 'Download TRAINING CSV', '', !b.records.length) + act('wps-sif', 'Download TRAINING SIF', '', !b.records.length) + '</div>' +
      (st === 'Simulated submitted' ? '<div class="form-grid"><div class="form-field"><label for="uae_wps_rej_emp">Simulate a rejection for</label><select id="uae_wps_rej_emp">' + b.records.map(r => '<option value="' + esc(r.empNo) + '">' + esc(r.empNo) + '</option>').join('') + '</select></div><div class="form-field"><label for="uae_wps_rej_code">Training reason</label><select id="uae_wps_rej_code">' + Object.keys(Wp().SIM_REASONS).map(k => '<option value="' + esc(k) + '">' + esc(k + ' — ' + Wp().SIM_REASONS[k]) + '</option>').join('') + '</select></div></div>' + act('wps-reject', 'Simulate rejection', 'btn-danger-ghost') : '') +
      (['Validated', 'Validation failed'].includes(st) && b.records.length ? '<details><summary>Practice: inject a training fault</summary><div class="form-grid"><div class="form-field"><label for="uae_wps_f_kind">Fault</label><select id="uae_wps_f_kind">' + Object.keys(Wp().FAULTS).map(k => '<option value="' + esc(k) + '">' + esc(Wp().FAULTS[k]) + '</option>').join('') + '</select></div><div class="form-field"><label for="uae_wps_f_emp">Record</label><select id="uae_wps_f_emp">' + b.records.map(r => '<option value="' + esc(r.empNo) + '">' + esc(r.empNo) + '</option>').join('') + '</select></div></div>' + act('wps-fault', 'Inject fault') + '</details>' : '') + '</div>';
    if (rec) h += '<div class="panel"><h2>Reconciliation with the payroll register</h2><div class="table-scroll"><table class="data-table"><thead><tr><th></th><th>Payroll</th><th>File</th><th>Difference</th></tr></thead><tbody><tr><th>Employees</th><td>' + rec.payrollCount + '</td><td>' + rec.fileCount + '</td><td>' + (rec.countDiff === 0 ? '0 ✓' : '<strong>' + rec.countDiff + '</strong>') + '</td></tr><tr><th>Total (AED)</th><td>' + fm(rec.payrollTotalFils) + '</td><td>' + fm(rec.fileTotalFils) + '</td><td>' + (rec.totalDiffFils === 0 ? '0.00 ✓' : '<strong>' + fm(rec.totalDiffFils) + '</strong>') + '</td></tr></tbody></table></div><p>' + (nErr ? '<strong>' + nErr + ' validation error(s)</strong>: the file cannot be submitted in the simulation.' : 'No blocking validation errors.') + '</p></div>';
    if (wpsEdit) { const r = b.records.find(x => x.empNo === wpsEdit); if (r) h += '<div class="panel"><h2>Correct record ' + esc(r.empNo) + '</h2><div class="form-grid">' + fld('uae_wps_name', 'Name', '<input id="uae_wps_name" value="' + esc(r.name) + '" />') + fld('uae_wps_pid', 'Synthetic payment ID', '<input id="uae_wps_pid" value="' + esc(r.paymentId) + '" />') + fld('uae_wps_bank', 'Bank name', '<input id="uae_wps_bank" value="' + esc(r.bankName) + '" />') + fld('uae_wps_ps', 'Period start', '<input type="date" id="uae_wps_ps" value="' + esc(r.periodStart) + '" />') + fld('uae_wps_pe', 'Period end', '<input type="date" id="uae_wps_pe" value="' + esc(r.periodEnd) + '" />') + fld('uae_wps_reason', 'Reason (required)', '<input id="uae_wps_reason" />') + '</div><p class="muted-text">Amounts cannot be edited: they come from the approved payroll.</p><button class="btn btn-primary" data-uae-action="wps-save">Save correction</button> <button class="btn btn-ghost" data-uae-action="wps-cancel">Cancel</button></div>'; }
    h += '<div class="panel table-panel"><h2>Payment records (' + b.records.length + ')</h2>' + (b.records.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Synthetic payment ID</th><th>Bank (fictional)</th><th>Period</th><th>Amount (AED)</th><th>Actions</th></tr></thead><tbody>' + b.records.map((r, i) => '<tr><td>' + esc(r.empNo) + '<div class="muted-text">' + esc(r.name) + '</div></td><td>' + esc(r.paymentId) + '</td><td>' + esc(r.bankName) + '</td><td>' + esc(r.periodStart) + ' → ' + esc(r.periodEnd) + '</td><td>' + fm(r.amountFils) + '</td><td>' + (locked ? '' : '<button class="btn btn-ghost btn-sm" data-uae-action="wps-edit" data-emp="' + esc(r.empNo) + '">Correct</button> <input id="uae_wps_rm_' + i + '" placeholder="Reason to remove" aria-label="Reason to remove record ' + (i + 1) + '" /> <button class="btn btn-danger-ghost btn-sm" data-uae-action="wps-remove" data-i="' + i + '">Remove</button>') + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No records yet: prepare from payroll.</p></div>') +
      (v ? errs.filter(e => e.code === 'MISSING_PAYMENT_RECORD').map(e => '<p>Missing: ' + esc(e.recordRef) + ' <button class="btn btn-ghost btn-sm" data-uae-action="wps-restore" data-emp="' + esc(e.recordRef) + '"' + (locked ? ' disabled' : '') + '>Restore from payroll</button></p>').join('') : '') + '</div>';
    h += '<div class="panel table-panel"><h2>Validation errors and warnings (' + errs.length + ')</h2>' + (errs.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Severity</th><th>Record</th><th>Field</th><th>Issue</th><th>Suggested correction</th></tr></thead><tbody>' + errs.map(e => '<tr><td>' + esc(e.id) + '<div class="muted-text">' + esc(e.code) + '</div></td><td>' + esc(e.severity) + '</td><td>' + esc(e.recordRef) + '</td><td>' + esc(e.field) + '</td><td>' + esc(e.msg) + '</td><td>' + esc(e.suggestion) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted-text">None.</p>') + '</div>';
    if (b.simRejections.length) h += '<div class="panel table-panel"><h2>Simulated rejections (fictitious training codes)</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Code</th><th>Reason</th><th>Status</th></tr></thead><tbody>' + b.simRejections.map(r => '<tr><td>' + esc(r.empNo) + '</td><td>' + esc(r.code) + '</td><td>' + esc(r.msg) + '</td><td>' + esc(r.status) + (r.correctionReason ? ' — ' + esc(r.correctionReason) : '') + '</td></tr>').join('') + '</tbody></table></div></div>';
    h += '<div class="panel table-panel"><h2>Register comparison</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>Employee</th><th>Payroll net</th><th>File amount</th><th>Difference</th><th>Status</th></tr></thead><tbody>' + Wp().comparison(b, run, emp).map(r => '<tr><td>' + esc(r.empNo) + '</td><td>' + fm(r.payrollNetFils) + '</td><td>' + fm(r.fileAmountFils) + '</td><td>' + fm(r.diffFils) + '</td><td>' + esc(r.status) + '</td></tr>').join('') + '</tbody></table></div></div>' +
      '<div class="panel table-panel"><h2>Audit trail — every preparation attempt and action</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>When</th><th>By</th><th>Action</th><th>Detail</th><th>Status</th><th>Records</th><th>Total</th><th>Errors / warnings</th></tr></thead><tbody>' + b.trail.slice().reverse().map(t => '<tr><td>' + t.seq + '</td><td>' + esc(t.at.slice(0, 19).replace('T', ' ')) + '</td><td>' + esc(t.by) + '</td><td>' + esc(t.action) + '</td><td>' + esc(t.detail) + '</td><td>' + esc(t.status) + '</td><td>' + t.recordCount + '</td><td>' + fm(t.totalFils) + '</td><td>' + t.errors + ' / ' + t.warnings + '</td></tr>').join('') + '</tbody></table></div></div>';
    return h;
  }
  function wpsClick(a, b) {
    const W2 = Wp(); const emp = emps();
    if (a === 'wps-open') { const id = val('uae_wps_run'); if (!id) return true; wpsRun = id; wpsEdit = null; wpsMsg = ''; const run = wpsRunObj(); if (!wpsBatch()) { const res = W2.createBatch({ run, by: user() }); if (!res.ok) { wpsMsg = res.error; draw(); return true; } saveWps(res.batch); audit('WPS batch created', res.batch.id); } draw(); return true; }
    const run = wpsRun ? wpsRunObj() : null, bt = wpsRun ? wpsBatch() : null; if (!run || !bt) return false; const by = user();
    if (a === 'wps-prepare') { wpsEdit = null; wpsApply(W2.prepare(bt, run, emp, by), 'Batch prepared'); return true; }
    if (a === 'wps-validate') { wpsApply(W2.validateNow(bt, run, emp, by), 'Batch validated'); return true; }
    if (a === 'wps-submit') { wpsApply(W2.simulateSubmit(bt, by), 'Submitted in the simulation'); return true; }
    if (a === 'wps-accept') { wpsApply(W2.simulateAccept(bt, by), 'Simulated outcome: accepted'); return true; }
    if (a === 'wps-reject') { wpsApply(W2.simulateReject(bt, by, val('uae_wps_rej_emp'), val('uae_wps_rej_code')), 'Simulated rejection recorded'); return true; }
    if (a === 'wps-fault') { wpsApply(W2.injectFault(bt, run, emp, by, val('uae_wps_f_kind'), val('uae_wps_f_emp')), 'Training fault injected'); return true; }
    if (a === 'wps-edit') { wpsEdit = b.getAttribute('data-emp'); wpsDraft = null; draw(); return true; }
    if (a === 'wps-cancel') { wpsEdit = null; wpsDraft = null; draw(); return true; }
    if (a === 'wps-save') { const res = W2.correctRecord(bt, run, emp, by, wpsEdit, { name: val('uae_wps_name'), paymentId: val('uae_wps_pid').trim(), bankName: val('uae_wps_bank'), periodStart: val('uae_wps_ps'), periodEnd: val('uae_wps_pe') }, val('uae_wps_reason')); if (res.ok) wpsEdit = null; wpsApply(res, 'Record corrected'); return true; }
    if (a === 'wps-remove') { const i = Number(b.getAttribute('data-i')); wpsApply(W2.removeRecord(bt, run, emp, by, i, val('uae_wps_rm_' + i)), 'Record removed'); return true; }
    if (a === 'wps-restore') { wpsApply(W2.restoreRecord(bt, run, emp, by, b.getAttribute('data-emp')), 'Record restored'); return true; }
    if (a === 'wps-sif') { try { const run = wpsRunObj(); const st = (typeof OrgStore !== 'undefined' && Storage.get('org_statutory', {})[OrgStore.state().uaeLabCompanyId]) || {}; const prof = { employerEid: (st.wps && st.wps.employerEid) || (st.ids && st.ids.eid) || '', employerRouting: (st.wps && st.wps.routing) || '' }; const sif = W2.batchSif(bt, run, emp, prof); const chk = W2.sifCheck(sif); try { const url = URL.createObjectURL(new Blob([sif], { type: 'text/plain' })); const an = document.createElement('a'); an.href = url; an.download = W2.sifFileName(prof); document.body.appendChild(an); an.click(); an.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); } catch (e2) { Toast.show('Download not supported in this browser.', 'error'); } audit('WPS training SIF downloaded', bt.id + (chk.ok ? '' : ' (self-check: ' + chk.errors.length + ' issue(s))')); wpsMsg = chk.ok ? 'Training SIF downloaded: ' + chk.records + ' employee record(s), self-check passed (counts, total, dates).' : 'Training SIF downloaded with problems: ' + chk.errors.join('; '); draw(); } catch (e) { Toast.show('Download not supported in this browser.', 'error'); } return true; }
    if (a === 'wps-csv') { try { const csv = W2.batchCsv(bt); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const an = document.createElement('a'); an.href = url; an.download = 'TRAINING-WPS-register-' + bt.period + '.csv'; document.body.appendChild(an); an.click(); an.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); audit('WPS training CSV downloaded', bt.id); } catch (e) { Toast.show('Download not supported in this browser.', 'error'); } return true; }
    return false;
  }
  /* ---- payslips (admin/HR tab and employee self-service share the renderer) ---- */
  function psPreview(sel) {
    const sn = sessionNow(); const g = sel ? Ps().getPayslip(sn, allRuns(), emps(), sel.runId, sel.empNo) : null; if (!sel) return '';
    if (!g.ok) return '<div class="panel"><div class="empty-state"><p><strong>' + (g.code === 'FORBIDDEN' ? 'Permission denied.' : 'Not found.') + '</strong> ' + esc(g.error) + '.</p></div></div>';
    const batch = allWps().find(b => b.id === 'WPS-' + g.run.id); const m = Ps().buildModel(g.payslip, { employee: empOf(g.payslip.empNo), run: g.run, batch });
    return '<div class="panel"><button class="btn btn-primary" data-uae-action="ps-print">Print</button> <button class="btn btn-ghost" data-uae-action="ps-pdf">Download PDF</button> <span class="muted-text">Print / PDF contain this payslip only.</span></div>' + Ps().payslipHtml(m);
  }
  function psList(list, sel, tag) {
    return list.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Period</th><th>Employee</th><th>Run</th><th></th></tr></thead><tbody>' + list.map(x => { const e = empOf(x.empNo); return '<tr><td>' + esc(x.period) + '</td><td>' + esc(x.empNo) + (e ? '<div class="muted-text">' + esc(e.name) + '</div>' : '') + '</td><td>' + esc(x.runId) + (x.closed ? ' 🔒' : '') + '</td><td><button class="btn btn-ghost btn-sm" data-uae-action="ps-view" data-run="' + esc(x.runId) + '" data-emp="' + esc(x.empNo) + '"' + (sel && sel.runId === x.runId && sel.empNo === x.empNo ? ' aria-current="true"' : '') + '>View</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty-state"><p>No payslips available.</p></div>';
  }
  function payslipsTab() { const list = Ps().visiblePayslips(sessionNow(), allRuns(), emps()); return '<div class="panel table-panel"><h2>Payslips</h2><p class="muted-text">Payslips exist once a run reaches “Generate Payslips”. Training samples with fictional data.</p>' + psList(list, psSel) + '</div>' + psPreview(psSel); }
  function psAction(a, b, curSel) {
    if (a === 'ps-view') { return { sel: { runId: b.getAttribute('data-run'), empNo: b.getAttribute('data-emp') } }; }
    if (a === 'ps-print') { document.body.classList.add('uae-printing'); const done = function () { document.body.classList.remove('uae-printing'); }; window.addEventListener('afterprint', done, { once: true }); try { window.print(); } catch (e) { Toast.show('Printing is not available here; use Download PDF.', 'error'); done(); } setTimeout(done, 1500); return { handled: true }; }
    if (a === 'ps-pdf') { const sel = curSel; const g = sel ? Ps().getPayslip(sessionNow(), allRuns(), emps(), sel.runId, sel.empNo) : null; if (!g || !g.ok) { Toast.show('You are not allowed to export this payslip.', 'error'); return { handled: true }; }
      try { const JsPDF = window.jspdf && window.jspdf.jsPDF; if (!JsPDF) throw new Error('PDF engine missing'); const batch = allWps().find(x => x.id === 'WPS-' + g.run.id); const m = Ps().buildModel(g.payslip, { employee: empOf(g.payslip.empNo), run: g.run, batch }); Ps().payslipPdf(JsPDF, m).save(Ps().fileName(m)); audit('Payslip PDF downloaded', g.payslip.empNo + ' ' + g.run.period); } catch (e) { Toast.show('Could not create the PDF — use Print → Save as PDF instead.', 'error'); } return { handled: true }; }
    return null;
  }
  function myPayslipsDraw() {
    const root = document.getElementById('uaeMyRoot'); if (!root) return; const adm = document.getElementById('uaeRoot'); if (adm) adm.innerHTML = ''; const sn = sessionNow(); const list = Ps().visiblePayslips(sn, allRuns(), emps()); const linked = Ps().linkedEmpNo(sn, emps());
    root.innerHTML = '<div class="panel"><strong>TRAINING / SIMULATED.</strong> Sample payslips with fictional data. You can only see payslips linked to your own login' + (linked ? ' (' + esc(linked) + ')' : ' — your login is not linked to a UAE employee record, so nothing is shown') + '.</div><div class="panel table-panel"><h2>My payslips</h2>' + psList(list, mySel) + '</div>' + (mySel ? psPreview(mySel) : '');
  }
  function renderMyPayslips() { const root = document.getElementById('uaeMyRoot'); if (!root) return; if (!myBound) { root.addEventListener('click', function (ev) { const b = ev.target.closest('[data-uae-action]'); if (!b) return; const r = psAction(b.getAttribute('data-uae-action'), b, mySel); if (r && r.sel) mySel = r.sel; if (r) myPayslipsDraw(); }); myBound = true; } myPayslipsDraw(); }

  function draw() {
    const root = document.getElementById('uaeRoot'); if (!root) return; const my = document.getElementById('uaeMyRoot'); if (my) my.innerHTML = '';
    if (!Auth.canAccess('uae-payroll')) { root.innerHTML = '<div class="panel"><div class="empty-state"><p><strong>Permission denied.</strong> The UAE Payroll Lab is available to Admin and HR roles only.</p></div></div>'; return; }
    root.innerHTML = banner() + tabs() + (tab === 'config' ? configTab() : tab === 'employees' ? employeesTab() : tab === 'structure' ? structureTab() : tab === 'runs' ? runsTab() : tab === 'leave' ? leaveTab() : tab === 'exit' ? exitTab() : tab === 'wps' ? wpsTab() : tab === 'payslips' ? payslipsTab() : tab === 'tally' ? tallyTab() : tab === 'excel' ? excelTab() : rulesTab());
  }
  function collect(scope) {
    const o = {}; document.querySelectorAll('#uaeRoot [name]').forEach(el => { o[el.name] = el.value; }); return o;
  }
  const toNum = (v) => (v === '' || v === null || v === undefined) ? NaN : Number(v);
  function onClick(ev) {
    const b = ev.target.closest('[data-uae-action]'); if (!b) return; const a = b.getAttribute('data-uae-action');
    if (structClick(a, b) || runClick(a, b) || lvClick(a, b) || xcClick(a, b) || wpsClick(a, b) || (window.AccTallyUI && window.AccTallyUI.click(a, b, tcCtx())) || (window.AccExcelUI && window.AccExcelUI.click(a, b, tcCtx()))) return;
    const pa = psAction(a, b, psSel); if (pa) { if (pa.sel) { psSel = pa.sel; draw(); } return; }
    if (a === 'tab') { tab = b.getAttribute('data-tab'); editing = null; compEdit = null; rejecting = null; ending = null; runMsg = null; lvAct = null; lvMsg = ''; lvOut = ''; cfgDraft = null; wpsEdit = null; wpsMsg = ''; wpsDraft = null; xcId = ''; xcMsg = ''; xcErrors = {}; gwOut = ''; xcReject = false; gwForm = null; lvDraft = null; xnForm = null; xcDraft = null; errors = {}; return draw(); }
    if (a === 'save-config') {
      const r = collect(); const c = Object.assign({}, cfg(), r, { cutOffDay: toNum(r.cutOffDay), paymentDay: toNum(r.paymentDay), normalHoursPerDay: toNum(r.normalHoursPerDay), holidays: (r.holidays || '').split(/[\s,;]+/).filter(Boolean), encashmentAllowed: r.encashmentAllowed === 'true', scheduledDaysPerWeek: toNum(r.scheduledDaysPerWeek), emiratisationHeadcountOverride: r.emiratisationHeadcountOverride === '' ? '' : toNum(r.emiratisationHeadcountOverride), emiratisationSkilledOverride: r.emiratisationSkilledOverride === '' ? '' : toNum(r.emiratisationSkilledOverride) });
      const pp = HRS().parsePeriodsText(r.ramadanPeriods); c.ramadanPeriods = pp.periods;
      errors = M().validateConfig(c); if (pp.errors.length) { errors.ramadanPeriods = pp.errors.join('; '); c.ramadanPeriods = r.ramadanPeriods; } if (Object.keys(errors).length) { cfgDraft = c; Toast.show('Please fix the highlighted fields.', 'error'); return draw(); }
      cfgDraft = null; Storage.set(K.config, c); audit('Updated configuration', c.policyVersion); Toast.show('Configuration saved.', 'success'); return draw();
    }
    if (a === 'reset-practice') { Confirm.ask('Reset UAE practice employees?', 'Restores the original seed employees. Your edits to UAE employees will be lost.', 'Reset').then(function (ok) { if (!ok) return; Storage.set(K.emps, M().seedEmployees()); audit('Reset practice employees', ''); Toast.show('Practice employees reset.', 'success'); draw(); }); return; }
    if (a === 'add') { editing = { isNew: true, data: Object.assign({}, M().seedEmployees()[0], { empNo: '', name: '', department: '', title: '', manager: '', joinDate: '', contractStart: '', contractEnd: '', basic: '', housing: 0, transport: 0, otherFixed: 0, iban: '', loginUser: '', permitExpiry: '', annualContractHours: '', fullTimeAnnualHours: '', hoursCategory: 'standard', outdoorWorker: false, skilledJob: true, gpssaFirstInsuredDate: '', gpssaRegisteredSalary: '', emiratesId: '', emiratesIdExpiry: '', passportNo: '', passportExpiry: '', visaNo: '', visaExpiry: '', labourCardNo: '', annualLeaveBalance: 0 }) }; errors = {}; return draw(); }
    if (a === 'edit') { const e = emps().find(x => x.empNo === b.getAttribute('data-emp')); if (!e) return; editing = { isNew: false, data: Object.assign({}, e) }; errors = {}; return draw(); }
    if (a === 'cancel-emp') { editing = null; errors = {}; return draw(); }
    if (a === 'delete') {
      const no = b.getAttribute('data-emp'); const all = emps();
      const reports = all.filter(x => x.manager === no); if (reports.length) { Toast.show(no + ' is the manager of ' + reports.length + ' employee(s); reassign them first.', 'error'); return; }
      Confirm.ask('Delete ' + no + '?', 'This cannot be undone (use Reset to restore practice data).', 'Delete').then(function (ok) { if (!ok) return;
        Storage.set(K.emps, emps().filter(x => x.empNo !== no)); const ac = allComps(); delete ac[no]; Storage.set(SK.comps, ac); Storage.set(LK, allLeave().filter(x => x.empNo !== no)); Storage.set(XK, allExits().filter(x => x.empNo !== no)); audit('Deleted employee', no); Toast.show('Employee deleted.', 'success'); draw(); }); return;
    }
    if (a === 'gen-eid') {
      const r = collect(); const used = new Set(emps().map(x => (x.emiratesId || '').replace(/-/g, ''))); let id, n = 0;
      do { id = M().makeTrainingEid(0, 1000000 + Math.floor(Math.random() * 8999999)); n++; } while (used.has(id.replace(/-/g, '')) && n < 50);
      editing.data = Object.assign({}, editing.data, r, { emiratesId: id, overtimeEligible: r.overtimeEligible === 'true', outdoorWorker: r.outdoorWorker === 'true', skilledJob: r.skilledJob !== 'false' }); Toast.show('Generated a fictional training Emirates ID.', 'success'); return draw();
    }
    if (a === 'save-emp') {
      const r = collect(); const base = editing.data;
      const e = Object.assign({}, base, r, { probationMonths: toNum(r.probationMonths), noticeDays: toNum(r.noticeDays), basic: toNum(r.basic), housing: toNum(r.housing), transport: toNum(r.transport), otherFixed: toNum(r.otherFixed),
        annualLeaveBalance: toNum(r.annualLeaveBalance), overtimeEligible: r.overtimeEligible === 'true', outdoorWorker: r.outdoorWorker === 'true', skilledJob: r.skilledJob !== 'false', gpssaRegisteredSalary: r.gpssaRegisteredSalary === '' ? '' : toNum(r.gpssaRegisteredSalary), annualContractHours: r.annualContractHours === '' ? '' : toNum(r.annualContractHours), fullTimeAnnualHours: r.fullTimeAnnualHours === '' ? '' : toNum(r.fullTimeAnnualHours), empNo: editing.isNew ? (r.empNo || '').trim() : base.empNo, practice: editing.isNew ? false : base.practice });
      const others = editing.isNew ? emps() : emps().filter(x => x.empNo !== e.empNo); Object.assign(e, M().normalizeEmployeeDocs(e)); errors = M().validateEmployee(e, others, cfg());
      if (Object.keys(errors).length) { editing.data = e; Toast.show('Please fix the highlighted fields.', 'error'); return draw(); }
      Storage.set(K.emps, editing.isNew ? emps().concat([e]) : emps().map(x => x.empNo === e.empNo ? e : x));
      audit(editing.isNew ? 'Created employee' : 'Updated employee', e.empNo); Toast.show('Employee saved.', 'success'); editing = null; errors = {}; return draw();
    }
  }
  function onInput(ev) { if (ev.target.id !== 'uaeSearch') return; search = ev.target.value; const tb = document.getElementById('uaeEmpBody'); if (tb) tb.innerHTML = empRows(); }
  function render() {
    const root = document.getElementById('uaeRoot'); if (!root) return;
    if (!bound) { root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange); bound = true; }
    draw();
  }
  return { render, renderMyPayslips, _state: () => ({ tab, editing }) };
})();
if (typeof window !== 'undefined') window.UaeWorkspace = UaeWorkspace;
