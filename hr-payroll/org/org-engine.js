/* Dot Ecosystem Organization engine — pure (no DOM, no storage). Companies, legal entities, branches, departments, positions,
 * reporting lines, company calendars, approval rules, employee assignments. Every mutation returns a NEW state plus an audit entry.
 * Practice data is fictional. Money thresholds are integer minor units (paise / fils). */
(function (root) {
  'use strict';
  const COUNTRIES = { IN: { name: 'India', currency: 'INR' }, AE: { name: 'United Arab Emirates', currency: 'AED' } };
  const FREQUENCIES = { monthly: 'Monthly', 'semi-monthly': 'Semi-monthly', 'bi-weekly': 'Bi-weekly', weekly: 'Weekly' };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const APPROVAL_TYPES = { payroll: 'Payroll run', leave: 'Leave request', vacancy: 'Vacancy', offer: 'Offer letter', salaryRevision: 'Salary revision' };
  const KINDS = { company: 'companies', entity: 'entities', branch: 'branches', department: 'departments', position: 'positions', calendar: 'calendars' };
  const PREFIX = { company: 'CO', entity: 'LE', branch: 'BR', department: 'DP', position: 'PS', calendar: 'CAL' };
  const MAX_DEPTH = 6;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const ctrl = /[\u0000-\u001f\u007f]/;

  /* ---------- dates (strict, independent of locale) ---------- */
  function epochDay(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10); const t = Date.UTC(y, m - 1, d);
    const c = new Date(t); if (c.getUTCFullYear() !== y || c.getUTCMonth() !== m - 1 || c.getUTCDate() !== d) return null;
    return Math.round(t / 86400000);
  }
  const dow = (ed) => new Date(ed * 86400000).getUTCDay();

  /* ---------- seed (fictional) ---------- */
  function seed() {
    const cal = (id, companyId, name, country, offs, hol) => ({ id, companyId, name, country, weeklyOffs: offs, holidays: hol.map((h) => ({ date: h[0], name: h[1] })), status: 'Active' });
    const rule = (levels, above) => ({ levels, extraLevelAboveMinor: above });
    const rules = (p) => ({ payroll: rule(p, null), leave: rule(1, null), vacancy: rule(2, null), offer: rule(2, null), salaryRevision: rule(2, null) });
    return {
      version: 1, uaeLabCompanyId: 'AE-01', counters: { company: 0, entity: 0, branch: 0, department: 0, position: 0, calendar: 0 },
      companies: [
        { id: 'IN-01', country: 'IN', name: 'Dot Ecosystem India Pvt Ltd', group: 'Dot Ecosystem Group', status: 'Active', note: 'fictional practice company' },
        { id: 'IN-02', country: 'IN', name: 'Dot Textiles India LLP', group: 'Dot Ecosystem Group', status: 'Active', note: 'fictional practice company' },
        { id: 'AE-01', country: 'AE', name: 'Dot Gulf Trading LLC', group: 'Dot Ecosystem Group', status: 'Active', note: 'fictional practice company' },
        { id: 'AE-02', country: 'AE', name: 'Dot Gulf Logistics FZ-LLC', group: 'Dot Ecosystem Group', status: 'Active', note: 'fictional practice company (free-zone entity)' }
      ],
      entities: [
        { id: 'LE-IN-01', companyId: 'IN-01', legalName: 'Dot Ecosystem India Private Limited', registrationRef: 'REG-IN-0001', currency: 'INR', payrollFrequency: 'monthly', financialYearStartMonth: 4, calendarId: 'CAL-IN-01', approvalRules: rules(2), status: 'Active' },
        { id: 'LE-IN-02', companyId: 'IN-02', legalName: 'Dot Textiles India LLP', registrationRef: 'REG-IN-0002', currency: 'INR', payrollFrequency: 'monthly', financialYearStartMonth: 4, calendarId: 'CAL-IN-02', approvalRules: rules(1), status: 'Active' },
        { id: 'LE-AE-01', companyId: 'AE-01', legalName: 'Dot Gulf Trading LLC', registrationRef: 'REG-AE-0001', currency: 'AED', payrollFrequency: 'monthly', financialYearStartMonth: 1, calendarId: 'CAL-AE-01', approvalRules: rules(3), status: 'Active' },
        { id: 'LE-AE-02', companyId: 'AE-02', legalName: 'Dot Gulf Logistics FZ-LLC', registrationRef: 'REG-AE-0002', currency: 'AED', payrollFrequency: 'bi-weekly', financialYearStartMonth: 1, calendarId: 'CAL-AE-02', approvalRules: rules(2), status: 'Active' }
      ],
      branches: [
        { id: 'BR-IN-01-KOC', companyId: 'IN-01', entityId: 'LE-IN-01', name: 'Kochi Head Office', city: 'Kochi', region: 'Kerala', type: 'Head office', status: 'Active' },
        { id: 'BR-IN-01-BLR', companyId: 'IN-01', entityId: 'LE-IN-01', name: 'Bengaluru Delivery Centre', city: 'Bengaluru', region: 'Karnataka', type: 'Branch', status: 'Active' },
        { id: 'BR-IN-02-CBE', companyId: 'IN-02', entityId: 'LE-IN-02', name: 'Coimbatore Mill', city: 'Coimbatore', region: 'Tamil Nadu', type: 'Factory', status: 'Active' },
        { id: 'BR-AE-01-DXB', companyId: 'AE-01', entityId: 'LE-AE-01', name: 'Dubai Head Office', city: 'Dubai', region: 'Dubai', type: 'Head office', status: 'Active' },
        { id: 'BR-AE-02-JAF', companyId: 'AE-02', entityId: 'LE-AE-02', name: 'Jebel Ali Free Zone Warehouse', city: 'Dubai', region: 'Dubai', type: 'Warehouse', status: 'Active' }
      ],
      departments: [
        { id: 'DP-IN-01-HR', companyId: 'IN-01', name: 'Human Resources', parentId: null, status: 'Active' },
        { id: 'DP-IN-01-FIN', companyId: 'IN-01', name: 'Finance', parentId: null, status: 'Active' },
        { id: 'DP-IN-01-ENG', companyId: 'IN-01', name: 'Engineering', parentId: null, status: 'Active' },
        { id: 'DP-IN-01-QA', companyId: 'IN-01', name: 'Quality Assurance', parentId: 'DP-IN-01-ENG', status: 'Active' },
        { id: 'DP-IN-02-OPS', companyId: 'IN-02', name: 'Operations', parentId: null, status: 'Active' },
        { id: 'DP-IN-02-HR', companyId: 'IN-02', name: 'Human Resources', parentId: null, status: 'Active' },
        { id: 'DP-AE-01-FIN', companyId: 'AE-01', name: 'Finance', parentId: null, status: 'Active' },
        { id: 'DP-AE-01-OPS', companyId: 'AE-01', name: 'Operations', parentId: null, status: 'Active' },
        { id: 'DP-AE-01-SAL', companyId: 'AE-01', name: 'Sales', parentId: null, status: 'Active' },
        { id: 'DP-AE-01-HR', companyId: 'AE-01', name: 'HR', parentId: null, status: 'Active' },
        { id: 'DP-AE-01-IT', companyId: 'AE-01', name: 'IT', parentId: null, status: 'Active' },
        { id: 'DP-AE-02-OPS', companyId: 'AE-02', name: 'Operations', parentId: null, status: 'Active' }
      ],
      positions: [
        { id: 'PS-IN-01-HRH', companyId: 'IN-01', departmentId: 'DP-IN-01-HR', title: 'HR Head', grade: 'M3', reportsToPositionId: null, headcount: 1, status: 'Active' },
        { id: 'PS-IN-01-HRE', companyId: 'IN-01', departmentId: 'DP-IN-01-HR', title: 'HR Executive', grade: 'E2', reportsToPositionId: 'PS-IN-01-HRH', headcount: 2, status: 'Active' },
        { id: 'PS-IN-01-FM', companyId: 'IN-01', departmentId: 'DP-IN-01-FIN', title: 'Finance Manager', grade: 'M2', reportsToPositionId: null, headcount: 1, status: 'Active' },
        { id: 'PS-IN-01-ENM', companyId: 'IN-01', departmentId: 'DP-IN-01-ENG', title: 'Engineering Manager', grade: 'M3', reportsToPositionId: null, headcount: 1, status: 'Active' },
        { id: 'PS-IN-01-SWE', companyId: 'IN-01', departmentId: 'DP-IN-01-ENG', title: 'Software Engineer', grade: 'E3', reportsToPositionId: 'PS-IN-01-ENM', headcount: 4, status: 'Active' },
        { id: 'PS-IN-01-QAE', companyId: 'IN-01', departmentId: 'DP-IN-01-QA', title: 'QA Engineer', grade: 'E2', reportsToPositionId: 'PS-IN-01-ENM', headcount: 2, status: 'Active' },
        { id: 'PS-IN-02-OM', companyId: 'IN-02', departmentId: 'DP-IN-02-OPS', title: 'Operations Manager', grade: 'M2', reportsToPositionId: null, headcount: 1, status: 'Active' },
        { id: 'PS-IN-02-SUP', companyId: 'IN-02', departmentId: 'DP-IN-02-OPS', title: 'Line Supervisor', grade: 'E3', reportsToPositionId: 'PS-IN-02-OM', headcount: 3, status: 'Active' },
        { id: 'PS-AE-01-AM', companyId: 'AE-01', departmentId: 'DP-AE-01-FIN', title: 'Accounts Manager', grade: 'M2', reportsToPositionId: null, headcount: 1, status: 'Active' },
        { id: 'PS-AE-01-WS', companyId: 'AE-01', departmentId: 'DP-AE-01-OPS', title: 'Warehouse Supervisor', grade: 'E3', reportsToPositionId: 'PS-AE-01-AM', headcount: 1, status: 'Active' },
        { id: 'PS-AE-01-LC', companyId: 'AE-01', departmentId: 'DP-AE-01-OPS', title: 'Logistics Coordinator', grade: 'E2', reportsToPositionId: 'PS-AE-01-AM', headcount: 2, status: 'Active' },
        { id: 'PS-AE-01-SE', companyId: 'AE-01', departmentId: 'DP-AE-01-SAL', title: 'Sales Executive', grade: 'E2', reportsToPositionId: 'PS-AE-01-AM', headcount: 1, status: 'Active' },
        { id: 'PS-AE-01-HRO', companyId: 'AE-01', departmentId: 'DP-AE-01-HR', title: 'HR Officer', grade: 'E2', reportsToPositionId: null, headcount: 1, status: 'Active' },
        { id: 'PS-AE-02-SE', companyId: 'AE-02', departmentId: 'DP-AE-02-OPS', title: 'Support Engineer', grade: 'E2', reportsToPositionId: null, headcount: 1, status: 'Active' }
      ],
      calendars: [
        cal('CAL-IN-01', 'IN-01', 'India HQ 2026 (training placeholder)', 'IN', ['Sunday'], [['2026-01-26', 'Republic Day'], ['2026-08-15', 'Independence Day'], ['2026-10-02', 'Gandhi Jayanti'], ['2026-12-25', 'Christmas Day']]),
        cal('CAL-IN-02', 'IN-02', 'Textiles plant 2026 (training placeholder)', 'IN', ['Sunday'], [['2026-01-26', 'Republic Day'], ['2026-08-15', 'Independence Day'], ['2026-11-08', 'Plant shutdown day (company policy)']]),
        cal('CAL-AE-01', 'AE-01', 'UAE mainland 2026 (training placeholder — verify public holidays)', 'AE', ['Saturday', 'Sunday'], [['2026-12-02', 'National Day (placeholder)']]),
        cal('CAL-AE-02', 'AE-02', 'Free-zone warehouse 2026 (training placeholder)', 'AE', ['Friday', 'Saturday'], [['2026-12-02', 'National Day (placeholder)']])
      ]
    };
  }
  /* Employee assignments for the fictional UAE practice employees (the India Employee Master has no seed — see ORG_PRACTICE_INDIA in org-ui). */
  function seedAssignments() {
    const a = (c, b, d, p) => ({ companyId: c, branchId: b, departmentId: d, positionId: p });
    return {
      'AE:UAE-E001': a('AE-01', 'BR-AE-01-DXB', 'DP-AE-01-FIN', 'PS-AE-01-AM'), 'AE:UAE-E002': a('AE-01', 'BR-AE-01-DXB', 'DP-AE-01-OPS', 'PS-AE-01-WS'),
      'AE:UAE-E003': a('AE-01', 'BR-AE-01-DXB', 'DP-AE-01-OPS', 'PS-AE-01-LC'), 'AE:UAE-E004': a('AE-01', 'BR-AE-01-DXB', 'DP-AE-01-SAL', 'PS-AE-01-SE'),
      'AE:UAE-E005': a('AE-01', 'BR-AE-01-DXB', 'DP-AE-01-HR', 'PS-AE-01-HRO'), 'AE:UAE-E006': a('AE-02', 'BR-AE-02-JAF', 'DP-AE-02-OPS', 'PS-AE-02-SE')
    };
  }

  /* ---------- lookups ---------- */
  const by = (list, id) => (list || []).find((x) => x.id === id) || null;
  const get = (s, kind, id) => by(s[KINDS[kind]], id);
  const ci = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  function ancestors(list, id, parentKey) { const out = []; const seen = new Set([id]); let cur = by(list, id); while (cur && cur[parentKey]) { if (seen.has(cur[parentKey])) { out.push(cur[parentKey]); break; } seen.add(cur[parentKey]); out.push(cur[parentKey]); cur = by(list, cur[parentKey]); } return out; }
  function wouldCycle(list, id, newParent, parentKey) { if (!newParent) return false; if (newParent === id) return true; return ancestors(list, newParent, parentKey).includes(id); }
  function depth(list, id, parentKey) { return ancestors(list, id, parentKey).length + 1; }

  /* ---------- validation: returns { field: message } ---------- */
  function validateApprovalRules(r) {
    const e = {}; if (!r || typeof r !== 'object') return { approvalRules: 'Approval rules are required' };
    Object.keys(APPROVAL_TYPES).forEach((t) => {
      const x = r[t]; if (!x) { e['approvalRules.' + t] = 'Missing rule'; return; }
      if (!Number.isInteger(x.levels) || x.levels < 1 || x.levels > 3) e['approvalRules.' + t] = 'Levels must be 1–3';
      else if (x.extraLevelAboveMinor !== null && x.extraLevelAboveMinor !== undefined && (!Number.isInteger(x.extraLevelAboveMinor) || x.extraLevelAboveMinor < 0)) e['approvalRules.' + t] = 'Threshold must be a whole number ≥ 0 (minor units) or empty';
      else if (x.extraLevelAboveMinor != null && x.levels >= 3) e['approvalRules.' + t] = 'An extra level above a threshold needs base levels < 3';
    });
    return e;
  }
  function validate(s, kind, r, isNew) {
    const e = {}; const need = (k, label, min, max) => { const v = str(r[k]); if (!v) e[k] = label + ' is required'; else if (ctrl.test(v)) e[k] = label + ' contains control characters'; else if (v.length < (min || 1)) e[k] = label + ' is too short'; else if (v.length > (max || 80)) e[k] = label + ' is too long (max ' + (max || 80) + ')'; };
    if (kind === 'company') {
      need('name', 'Name', 2, 80); if (!COUNTRIES[r.country]) e.country = 'Choose India or UAE';
      if (!['Active', 'Inactive'].includes(r.status)) e.status = 'Invalid status';
      if (!e.name && s.companies.some((c) => c.id !== r.id && c.country === r.country && ci(c.name, r.name))) e.name = 'A company with this name already exists in ' + (COUNTRIES[r.country] || {}).name;
      if (r.group && (ctrl.test(r.group) || r.group.length > 80)) e.group = 'Group name invalid';
      if (r.note && (ctrl.test(r.note) || r.note.length > 120)) e.note = 'Note invalid (max 120 characters, no control characters)';
    } else if (kind === 'entity') {
      const co = get(s, 'company', r.companyId); if (!co) e.companyId = 'Choose a company';
      need('legalName', 'Legal name', 2, 120);
      if (!/^REG-[A-Z]{2}-\d{4}$/.test(str(r.registrationRef))) e.registrationRef = 'Fictional reference only: REG-XX-#### (never enter a real registration number)';
      else if (s.entities.some((x) => x.id !== r.id && x.registrationRef === r.registrationRef)) e.registrationRef = 'Reference already used';
      if (co && r.currency !== COUNTRIES[co.country].currency) e.currency = 'Currency must be ' + COUNTRIES[co.country].currency + ' for ' + COUNTRIES[co.country].name;
      if (!FREQUENCIES[r.payrollFrequency]) e.payrollFrequency = 'Choose a payroll frequency';
      if (!Number.isInteger(r.financialYearStartMonth) || r.financialYearStartMonth < 1 || r.financialYearStartMonth > 12) e.financialYearStartMonth = 'Month 1–12';
      const cal = r.calendarId ? get(s, 'calendar', r.calendarId) : null; if (!r.calendarId) e.calendarId = 'Choose a calendar'; else if (!cal) e.calendarId = 'Calendar not found'; else if (co && cal.companyId !== co.id) e.calendarId = 'Calendar belongs to another company';
      Object.assign(e, validateApprovalRules(r.approvalRules));
    } else if (kind === 'branch') {
      const co = get(s, 'company', r.companyId); if (!co) e.companyId = 'Choose a company'; const en = get(s, 'entity', r.entityId);
      if (!en) e.entityId = 'Choose a legal entity'; else if (co && en.companyId !== co.id) e.entityId = 'Entity belongs to another company';
      need('name', 'Branch name', 2, 80); need('city', 'City', 2, 60); need('region', 'State / emirate', 2, 60);
      if (!['Head office', 'Branch', 'Factory', 'Warehouse', 'Remote hub'].includes(r.type)) e.type = 'Choose a location type';
      if (!e.name && s.branches.some((b) => b.id !== r.id && b.companyId === r.companyId && ci(b.name, r.name))) e.name = 'Branch name already used in this company';
    } else if (kind === 'department') {
      const co = get(s, 'company', r.companyId); if (!co) e.companyId = 'Choose a company'; need('name', 'Department name', 2, 80);
      if (!e.name && s.departments.some((d) => d.id !== r.id && d.companyId === r.companyId && ci(d.name, r.name))) e.name = 'Department name already used in this company';
      if (r.parentId) { const p = get(s, 'department', r.parentId); if (!p) e.parentId = 'Parent not found'; else if (p.companyId !== r.companyId) e.parentId = 'Parent is in another company'; else if (r.id && wouldCycle(s.departments, r.id, r.parentId, 'parentId')) e.parentId = 'Circular hierarchy: a department cannot sit under itself or its own children'; else if (depth(s.departments, r.parentId, 'parentId') + 1 > MAX_DEPTH) e.parentId = 'Hierarchy too deep (max ' + MAX_DEPTH + ' levels)'; }
    } else if (kind === 'position') {
      const co = get(s, 'company', r.companyId); if (!co) e.companyId = 'Choose a company'; need('title', 'Title', 2, 80); need('grade', 'Grade', 1, 12);
      const d = get(s, 'department', r.departmentId); if (!d) e.departmentId = 'Choose a department'; else if (co && d.companyId !== co.id) e.departmentId = 'Department is in another company';
      if (!Number.isInteger(r.headcount) || r.headcount < 1 || r.headcount > 1000) e.headcount = 'Approved headcount must be a whole number 1–1000';
      if (!e.title && !e.departmentId && s.positions.some((p) => p.id !== r.id && p.departmentId === r.departmentId && ci(p.title, r.title))) e.title = 'This title already exists in the department';
      if (r.reportsToPositionId) { const p = get(s, 'position', r.reportsToPositionId); if (!p) e.reportsToPositionId = 'Reporting position not found'; else if (p.companyId !== r.companyId) e.reportsToPositionId = 'Reporting line crosses companies'; else if (r.id && wouldCycle(s.positions, r.id, r.reportsToPositionId, 'reportsToPositionId')) e.reportsToPositionId = 'Circular reporting line: this would make a position report to itself, directly or through its own reports'; }
    } else if (kind === 'calendar') {
      const co = get(s, 'company', r.companyId); if (!co) e.companyId = 'Choose a company'; need('name', 'Calendar name', 2, 100);
      if (!Array.isArray(r.weeklyOffs) || !r.weeklyOffs.length || r.weeklyOffs.length > 3 || r.weeklyOffs.some((d) => !DAYS.includes(d)) || new Set(r.weeklyOffs).size !== r.weeklyOffs.length) e.weeklyOffs = 'Choose 1–3 distinct weekly-off days';
      if (!Array.isArray(r.holidays)) e.holidays = 'Holidays must be a list'; else {
        const seen = new Set(); r.holidays.forEach((h, i) => { if (e.holidays) return; if (epochDay(h && h.date) === null) e.holidays = 'Holiday ' + (i + 1) + ': invalid date (use a real YYYY-MM-DD date)'; else if (!str(h.name) || ctrl.test(h.name) || h.name.length > 80) e.holidays = 'Holiday ' + (i + 1) + ': name required (max 80, no control characters)'; else if (seen.has(h.date)) e.holidays = 'Holiday ' + (i + 1) + ': duplicate date ' + h.date; seen.add(h.date); });
      }
    } else e._ = 'Unknown record type';
    return e;
  }
  /* "1234.5" -> 123450 (integer minor units) without floating point; null when not a plain amount with at most 2 decimals. */
  function parseMinor(text) { const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(text === undefined || text === null ? '' : text).trim()); if (!m) return null; return Number(m[1]) * 100 + Number(((m[2] || '') + '00').slice(0, 2)); }

  /* ---------- mutations ---------- */
  const audit = (actor, action, kind, id, detail) => ({ at: new Date().toISOString(), by: actor || 'unknown', action, kind, id, detail });
  function create(s, kind, rec, actor) {
    if (!KINDS[kind]) return { ok: false, errors: { _: 'Unknown record type' } };
    const r = clone(rec); delete r.id; const errors = validate(s, kind, r, true); if (Object.keys(errors).length) return { ok: false, errors };
    const ns = clone(s); ns.counters[kind] = (ns.counters[kind] || 0) + 1; r.id = PREFIX[kind] + (r.companyId ? '-' + r.companyId : '') + '-' + String(ns.counters[kind]).padStart(3, '0');
    if (kind === 'company') { r.id = r.country + '-' + String(ns.companies.filter((c) => c.country === r.country).length + 1).padStart(2, '0'); while (ns.companies.some((c) => c.id === r.id)) r.id = r.country + '-' + String(+r.id.slice(3) + 1).padStart(2, '0'); }
    ['name', 'legalName', 'title', 'city', 'region', 'group', 'grade', 'registrationRef'].forEach((k) => { if (typeof r[k] === 'string') r[k] = r[k].trim(); });
    ns[KINDS[kind]].push(r); return { ok: true, state: ns, id: r.id, audit: audit(actor, 'Created', kind, r.id, r.name || r.legalName || r.title || r.id) };
  }
  function update(s, kind, id, patch, actor) {
    const cur = get(s, kind, id); if (!cur) return { ok: false, errors: { _: 'Record not found' } };
    const r = Object.assign(clone(cur), clone(patch), { id }); const errors = validate(s, kind, r, false); if (Object.keys(errors).length) return { ok: false, errors };
    if (kind === 'company' && patch.country && patch.country !== cur.country) return { ok: false, errors: { country: 'Country cannot be changed after a company is created (currency, calendars and employees depend on it)' } };
    if (kind !== 'company' && patch.companyId && patch.companyId !== cur.companyId) return { ok: false, errors: { companyId: 'A record cannot be moved to another company; create a new one instead' } };
    ['name', 'legalName', 'title', 'city', 'region', 'group', 'grade', 'registrationRef'].forEach((k) => { if (typeof r[k] === 'string') r[k] = r[k].trim(); });
    const ns = clone(s); ns[KINDS[kind]][ns[KINDS[kind]].findIndex((x) => x.id === id)] = r;
    const changed = Object.keys(r).filter((k) => JSON.stringify(r[k]) !== JSON.stringify(cur[k]));
    return { ok: true, state: ns, id, audit: audit(actor, 'Updated', kind, id, changed.join(', ') || 'no field changes') };
  }
  /* usage = [{ companyId, branchId, departmentId, positionId }] of employee assignments. Returns blockers (empty = removable). */
  function blockers(s, kind, id, usage) {
    const out = []; const u = usage || [];
    if (kind === 'company') {
      ['entities', 'branches', 'departments', 'positions', 'calendars'].forEach((k) => { const n = s[k].filter((x) => x.companyId === id).length; if (n) out.push(n + ' ' + k); });
      const n = u.filter((x) => x.companyId === id).length; if (n) out.push(n + ' employees');
      if (s.uaeLabCompanyId === id) out.push('it is the UAE Payroll Lab company');
    } else if (kind === 'entity') { const n = s.branches.filter((b) => b.entityId === id).length; if (n) out.push(n + ' branches'); }
    else if (kind === 'branch') { const n = u.filter((x) => x.branchId === id).length; if (n) out.push(n + ' employees'); }
    else if (kind === 'department') { const c = s.departments.filter((d) => d.parentId === id).length; if (c) out.push(c + ' sub-departments'); const p = s.positions.filter((x) => x.departmentId === id).length; if (p) out.push(p + ' positions'); const n = u.filter((x) => x.departmentId === id).length; if (n) out.push(n + ' employees'); }
    else if (kind === 'position') { const c = s.positions.filter((x) => x.reportsToPositionId === id).length; if (c) out.push(c + ' positions report to it'); const n = u.filter((x) => x.positionId === id).length; if (n) out.push(n + ' employees'); }
    else if (kind === 'calendar') { const n = s.entities.filter((x) => x.calendarId === id).length; if (n) out.push(n + ' legal entities use it'); }
    return out;
  }
  function remove(s, kind, id, usage, actor) {
    const cur = get(s, kind, id); if (!cur) return { ok: false, errors: { _: 'Record not found' } };
    const b = blockers(s, kind, id, usage); if (b.length) return { ok: false, errors: { _: 'Cannot delete: in use by ' + b.join(', ') + '. Mark it Inactive instead.' } };
    const ns = clone(s); ns[KINDS[kind]] = ns[KINDS[kind]].filter((x) => x.id !== id); return { ok: true, state: ns, audit: audit(actor, 'Deleted', kind, id, cur.name || cur.legalName || cur.title || id) };
  }
  function setUaeLabCompany(s, companyId, actor) {
    const c = get(s, 'company', companyId); if (!c || c.country !== 'AE') return { ok: false, errors: { _: 'The UAE Payroll Lab company must be a UAE company' } };
    const ns = clone(s); ns.uaeLabCompanyId = companyId; return { ok: true, state: ns, audit: audit(actor, 'Updated', 'company', companyId, 'UAE Payroll Lab company') };
  }

  /* ---------- assignments ---------- */
  const empKey = (country, id) => country + ':' + id;
  function validateAssignment(s, a) {
    const e = {}; const co = get(s, 'company', a && a.companyId); if (!co) { e.companyId = 'Choose a company'; return e; }
    if (a.branchId) { const b = get(s, 'branch', a.branchId); if (!b || b.companyId !== co.id) e.branchId = 'Branch is not in this company'; }
    if (a.departmentId) { const d = get(s, 'department', a.departmentId); if (!d || d.companyId !== co.id) e.departmentId = 'Department is not in this company'; }
    if (a.positionId) { const p = get(s, 'position', a.positionId); if (!p || p.companyId !== co.id) e.positionId = 'Position is not in this company'; else if (a.departmentId && p.departmentId !== a.departmentId) e.positionId = 'Position belongs to a different department'; }
    return e;
  }
  /* The company an employee belongs to: explicit assignment, otherwise the first Active company of the employee's country (documented default). */
  function companyOf(s, assignments, country, id) {
    const a = (assignments || {})[empKey(country, id)]; if (a && get(s, 'company', a.companyId)) return a.companyId;
    const d = s.companies.find((c) => c.country === country && c.status === 'Active') || s.companies.find((c) => c.country === country); return d ? d.id : null;
  }
  function inCompany(s, assignments, country, list, idOf, companyId) { return list.filter((x) => companyOf(s, assignments, country, idOf(x)) === companyId); }

  /* ---------- structure queries ---------- */
  function deptTree(s, companyId) {
    const ds = s.departments.filter((d) => d.companyId === companyId); const kids = (pid) => ds.filter((d) => (d.parentId || null) === pid).sort((a, b) => a.name.localeCompare(b.name)).map((d) => ({ id: d.id, name: d.name, status: d.status, children: kids(d.id) }));
    return kids(null);
  }
  function reportingChain(s, positionId) { const out = []; let cur = get(s, 'position', positionId); const seen = new Set(); while (cur && !seen.has(cur.id)) { out.push(cur.id); seen.add(cur.id); cur = cur.reportsToPositionId ? get(s, 'position', cur.reportsToPositionId) : null; } return out; }
  function positionTree(s, companyId) {
    const ps = s.positions.filter((p) => p.companyId === companyId); const kids = (pid) => ps.filter((p) => (p.reportsToPositionId || null) === pid).sort((a, b) => a.title.localeCompare(b.title)).map((p) => ({ id: p.id, title: p.title, departmentId: p.departmentId, headcount: p.headcount, children: kids(p.id) }));
    return kids(null);
  }
  /* assigned: [{departmentId, positionId}] of Active employees in the company */
  function headcount(s, companyId, assigned) {
    const rows = s.positions.filter((p) => p.companyId === companyId && p.status === 'Active').map((p) => { const filled = assigned.filter((a) => a.positionId === p.id).length; return { positionId: p.id, title: p.title, departmentId: p.departmentId, approved: p.headcount, filled, vacant: Math.max(0, p.headcount - filled), over: Math.max(0, filled - p.headcount) }; });
    const total = rows.reduce((t, r) => ({ approved: t.approved + r.approved, filled: t.filled + r.filled, vacant: t.vacant + r.vacant, over: t.over + r.over }), { approved: 0, filled: 0, vacant: 0, over: 0 });
    return { rows, total, unassigned: assigned.filter((a) => !a.positionId).length };
  }

  /* ---------- calendars & approvals ---------- */
  const isWeeklyOff = (cal, date) => { const e = epochDay(date); return e !== null && cal.weeklyOffs.includes(DAYS[dow(e)]); };
  const isHoliday = (cal, date) => cal.holidays.some((h) => h.date === date);
  /* Working days = days in [from,to] that are neither weekly-off nor holiday. Holidays that fall on a weekly off are not double-counted. */
  function workingDays(cal, from, to) {
    const a = epochDay(from), b = epochDay(to); if (a === null || b === null) return { ok: false, error: 'Invalid date' }; if (b < a) return { ok: false, error: 'End date is before start date' };
    let n = 0, off = 0, hol = 0; for (let d = a; d <= b; d++) { const iso = new Date(d * 86400000).toISOString().slice(0, 10); if (cal.weeklyOffs.includes(DAYS[dow(d)])) off++; else if (isHoliday(cal, iso)) hol++; else n++; }
    return { ok: true, calendarDays: b - a + 1, weeklyOffs: off, holidays: hol, workingDays: n };
  }
  function requiredLevels(entity, type, amountMinor) {
    const r = entity && entity.approvalRules && entity.approvalRules[type]; if (!r) return { ok: false, error: 'No approval rule for ' + type };
    if (amountMinor !== undefined && (!Number.isInteger(amountMinor) || amountMinor < 0)) return { ok: false, error: 'Amount must be a whole number of minor units ≥ 0' };
    const extra = r.extraLevelAboveMinor != null && amountMinor !== undefined && amountMinor > r.extraLevelAboveMinor ? 1 : 0; return { ok: true, levels: r.levels + extra, base: r.levels, extra };
  }
  function entityForCompany(s, companyId) { return s.entities.filter((e) => e.companyId === companyId && e.status === 'Active')[0] || null; }

  const api = { COUNTRIES, FREQUENCIES, DAYS, APPROVAL_TYPES, KINDS, MAX_DEPTH, epochDay, parseMinor, seed, seedAssignments, get, validate, validateApprovalRules, create, update, remove, blockers, setUaeLabCompany, empKey, validateAssignment, companyOf, inCompany, deptTree, positionTree, reportingChain, headcount, isWeeklyOff, isHoliday, workingDays, requiredLevels, entityForCompany, wouldCycle };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OrgEngine = api;
})(typeof self !== 'undefined' ? self : this);
