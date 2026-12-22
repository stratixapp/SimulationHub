/* Dot Ecosystem Employee lifecycle engine — pure (no DOM, no storage). Employment history events (transfer, promotion, salary revision, exit)
 * with maker-checker approval and effective dating, document checklists, search/filter/sort/pagination, and a safe CSV import/export.
 * Money is integer minor units (paise/fils). Fictional practice data only. */
(function (root) {
  'use strict';
  const Org = (typeof require === 'function' && typeof module === 'object') ? require('./org-engine.js') : root.OrgEngine;
  const EVENT_TYPES = { transfer: 'Transfer', promotion: 'Promotion', revision: 'Salary revision', exit: 'Exit' };
  const EXIT_STATUSES = ['Resigned', 'Terminated', 'Contract ended', 'Retired', 'Absconded'];
  const DOC_STATUSES = ['Pending', 'Received', 'Verified', 'Rejected'];
  const DOC_TYPES = {
    IN: ['Photo ID (reference only)', 'Address proof', 'Education certificates', 'Previous employer relieving letter', 'Signed offer letter', 'Bank details form', 'Tax declaration form'],
    AE: ['Passport copy', 'Residence permit record', 'National ID copy', 'Signed employment contract', 'Work permit record', 'Medical fitness record', 'Bank details form']
  };
  const MAX_SALARY_MINOR = 10000000000; // 100,000,000.00
  const ctrl = /[\u0000-\u001f\u007f]/;
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const ed = Org.epochDay;

  /* ---------- events ---------- */
  /* ctx: { asOf, joinDate, current: { salaryMinor, assignment, title }, events (existing), companyState (OrgEngine state) } */
  function validateEvent(ev, ctx) {
    const e = {}; const d = ev.data || {}; const asOf = ed(ctx.asOf);
    if (!EVENT_TYPES[ev.type]) { e.type = 'Choose an event type'; return e; }
    const eff = ed(ev.effectiveDate); if (eff === null) e.effectiveDate = 'Valid effective date required (YYYY-MM-DD)';
    else { if (ctx.joinDate && ed(ctx.joinDate) !== null && eff < ed(ctx.joinDate)) e.effectiveDate = 'Effective date is before the joining date'; if (asOf !== null && eff > asOf + 366) e.effectiveDate = 'Effective date is more than a year ahead'; }
    if (!str(ev.reason) || ctrl.test(ev.reason) || ev.reason.length > 200) e.reason = 'Reason is required (max 200 characters, no control characters)';
    const open = (ctx.events || []).filter((x) => x.status === 'Pending' || x.status === 'Approved');
    if (ev.type !== 'exit' && open.some((x) => x.type === 'exit')) e._ = 'This employee has an exit record; history can no longer be changed';
    if (ev.type === 'transfer') {
      const a = { companyId: d.toCompanyId, branchId: d.toBranchId || '', departmentId: d.toDepartmentId || '', positionId: d.toPositionId || '' };
      const ae = ctx.companyState ? Org.validateAssignment(ctx.companyState, a) : {}; Object.keys(ae).forEach((k) => { e['data.' + k] = ae[k]; });
      const cur = ctx.current && ctx.current.assignment || {}; if (!Object.keys(ae).length && ['companyId', 'branchId', 'departmentId', 'positionId'].every((k) => (a[k] || '') === (cur[k] || ''))) e._ = 'Nothing changes: the new assignment equals the current one';
      if (ctx.country && ctx.companyState && a.companyId) { const co = Org.get(ctx.companyState, 'company', a.companyId); if (co && co.country !== ctx.country) e['data.companyId'] = 'Transfers cannot cross countries here; use exit and re-hire'; }
    } else if (ev.type === 'promotion') {
      if (!str(d.toTitle) || ctrl.test(d.toTitle) || d.toTitle.length > 80) e['data.toTitle'] = 'New title is required (max 80)';
      else if (ctx.current && str(ctx.current.title).toLowerCase() === d.toTitle.trim().toLowerCase() && !d.toGrade) e['data.toTitle'] = 'New title equals the current title';
      if (d.toGrade && (ctrl.test(d.toGrade) || d.toGrade.length > 12)) e['data.toGrade'] = 'Grade too long';
    } else if (ev.type === 'revision') {
      if (!Number.isInteger(d.newMinor) || d.newMinor <= 0 || d.newMinor > MAX_SALARY_MINOR) e['data.newMinor'] = 'New salary must be a positive amount with at most 2 decimals';
      else if (ctx.current && d.newMinor === ctx.current.salaryMinor) e['data.newMinor'] = 'New salary equals the current salary';
      if ((ctx.events || []).some((x) => x.type === 'revision' && (x.status === 'Pending' || x.status === 'Approved') && x.effectiveDate === ev.effectiveDate)) e.effectiveDate = 'A revision with this effective date already exists';
    } else if (ev.type === 'exit') {
      if (!EXIT_STATUSES.includes(d.status)) e['data.status'] = 'Choose an exit status';
      const l = ed(d.lastWorkingDay); if (l === null) e['data.lastWorkingDay'] = 'Valid last working day required'; else if (ctx.joinDate && ed(ctx.joinDate) !== null && l < ed(ctx.joinDate)) e['data.lastWorkingDay'] = 'Last working day is before joining';
      if (open.some((x) => x.type === 'exit')) e._ = 'An exit record already exists for this employee';
    }
    return e;
  }
  /* Percentage change in integer basis points (1% = 100 bp), rounded half away from zero, no floats. */
  function changeBp(oldMinor, newMinor) { if (!Number.isInteger(oldMinor) || oldMinor <= 0) return null; const n = (newMinor - oldMinor) * 10000, a = Math.abs(n); let q = Math.floor(a / oldMinor); if ((a % oldMinor) * 2 >= oldMinor) q++; return n < 0 ? -q : q; }
  function createEvent(ev, ctx, actor, requiredLevels, now) {
    const errors = validateEvent(ev, ctx); if (Object.keys(errors).length) return { ok: false, errors };
    const r = clone(ev); r.reason = r.reason.trim(); r.status = 'Pending'; r.createdBy = actor; r.createdAt = now || new Date().toISOString(); r.approvals = []; r.rejection = null;
    r.requiredLevels = Number.isInteger(requiredLevels) && requiredLevels >= 1 && requiredLevels <= 3 ? requiredLevels : 1; r.before = clone(ctx.current || {});
    const warnings = []; if (r.type === 'revision' && ctx.current) { const bp = changeBp(ctx.current.salaryMinor, r.data.newMinor); r.data.changeBp = bp; if (bp !== null && bp > 5000) warnings.push('Increase above 50%: confirm this is intended'); if (bp !== null && bp < 0) warnings.push('This is a salary decrease: it may need employee consent'); }
    return { ok: true, event: r, warnings };
  }
  function approve(ev, user) {
    if (ev.status !== 'Pending') return { ok: false, error: 'Only a pending event can be approved' }; if (!user) return { ok: false, error: 'No approver' };
    if (user === ev.createdBy) return { ok: false, error: 'Maker-checker: the person who created the event cannot approve it' };
    if (ev.approvals.some((a) => a.by === user)) return { ok: false, error: 'You have already approved this event' };
    const n = clone(ev); n.approvals.push({ by: user, at: new Date().toISOString() }); if (n.approvals.length >= n.requiredLevels) n.status = 'Approved'; return { ok: true, event: n };
  }
  function reject(ev, user, reason) {
    if (ev.status !== 'Pending') return { ok: false, error: 'Only a pending event can be rejected' }; if (user === ev.createdBy) return { ok: false, error: 'Use Cancel to withdraw your own event' };
    if (!str(reason) || ctrl.test(reason) || reason.length > 200) return { ok: false, error: 'A rejection reason is required' };
    const n = clone(ev); n.status = 'Rejected'; n.rejection = { by: user, reason: reason.trim(), at: new Date().toISOString() }; return { ok: true, event: n };
  }
  function cancel(ev, user) { if (ev.status !== 'Pending') return { ok: false, error: 'Only a pending event can be cancelled' }; if (user !== ev.createdBy) return { ok: false, error: 'Only the creator can cancel' }; const n = clone(ev); n.status = 'Cancelled'; return { ok: true, event: n }; }
  /* State as of a date: Approved events whose effective date has been reached, in date then creation order. */
  function effectiveState(base, events, asOf) {
    const a = ed(asOf); const s = { salaryMinor: base.salaryMinor, assignment: clone(base.assignment || {}), title: base.title || '', grade: base.grade || '', exit: null, applied: [] };
    (events || []).filter((x) => x.status === 'Approved' && ed(x.effectiveDate) !== null && ed(x.effectiveDate) <= a).sort((x, y) => ed(x.effectiveDate) - ed(y.effectiveDate) || String(x.createdAt).localeCompare(String(y.createdAt)) || String(x.id).localeCompare(String(y.id))).forEach((x) => {
      const d = x.data;
      if (x.type === 'transfer') s.assignment = { companyId: d.toCompanyId, branchId: d.toBranchId || '', departmentId: d.toDepartmentId || '', positionId: d.toPositionId || '' };
      else if (x.type === 'promotion') { s.title = d.toTitle.trim(); if (d.toGrade) s.grade = d.toGrade; if (d.toPositionId) s.assignment = Object.assign({}, s.assignment, { positionId: d.toPositionId }); }
      else if (x.type === 'revision') s.salaryMinor = d.newMinor;
      else if (x.type === 'exit') s.exit = { status: d.status, lastWorkingDay: d.lastWorkingDay, reason: x.reason };
      s.applied.push(x.id);
    });
    return s;
  }
  const salaryHistory = (base, events) => [{ effectiveDate: null, salaryMinor: base.salaryMinor, source: 'Opening salary' }].concat((events || []).filter((x) => x.type === 'revision' && x.status === 'Approved').sort((a, b) => ed(a.effectiveDate) - ed(b.effectiveDate)).map((x) => ({ effectiveDate: x.effectiveDate, salaryMinor: x.data.newMinor, source: x.id })));

  /* ---------- documents ---------- */
  function validateDoc(d) { const e = {}; if (!DOC_STATUSES.includes(d.status)) e.status = 'Invalid status'; if (d.expiry && ed(d.expiry) === null) e.expiry = 'Valid date or empty'; if (d.note && (ctrl.test(d.note) || d.note.length > 200)) e.note = 'Note max 200 characters, no control characters'; if (d.status === 'Rejected' && !str(d.note)) e.note = 'A rejection needs a note'; return e; }
  function docSummary(country, docs, asOf) {
    const a = ed(asOf); const rows = (DOC_TYPES[country] || []).map((t) => { const d = (docs || {})[t] || { status: 'Pending', expiry: '', note: '' }; const exp = d.expiry && ed(d.expiry) !== null && ed(d.expiry) < a; return { type: t, status: d.status, expiry: d.expiry || '', note: d.note || '', expired: !!exp }; });
    return { rows, verified: rows.filter((r) => r.status === 'Verified' && !r.expired).length, total: rows.length, complete: rows.length > 0 && rows.every((r) => r.status === 'Verified' && !r.expired), expired: rows.filter((r) => r.expired).length, rejected: rows.filter((r) => r.status === 'Rejected').length };
  }

  /* ---------- search / filter / sort / pagination ---------- */
  const norm = (v) => String(v === undefined || v === null ? '' : v).toLowerCase();
  function queryAll(rows, o) {
    o = o || {}; const q = norm(o.q).trim(); const f = o.filters || {}; let out = rows.filter((r) => (!q || ['id', 'name', 'email', 'designation', 'department'].some((k) => norm(r[k]).includes(q))) && Object.keys(f).every((k) => !f[k] || String(r[k]) === String(f[k])));
    const key = o.sortKey || 'name', dir = o.dir === 'desc' ? -1 : 1; const cmp = (a, b) => { const x = a[key], y = b[key]; if (typeof x === 'number' && typeof y === 'number') return x - y; return String(x === undefined ? '' : x).localeCompare(String(y === undefined ? '' : y), undefined, { numeric: true, sensitivity: 'base' }); };
    return out.map((r, i) => ({ r, i })).sort((a, b) => dir * cmp(a.r, b.r) || a.i - b.i).map((x) => x.r);
  }
  function query(rows, o) {
    o = o || {}; const out = queryAll(rows, o);
    const size = [5, 10, 25, 50].includes(o.pageSize) ? o.pageSize : 10; const pages = Math.max(1, Math.ceil(out.length / size)); const page = Math.min(Math.max(1, Math.floor(o.page || 1)), pages);
    return { rows: out.slice((page - 1) * size, page * size), total: out.length, page, pages, pageSize: size, from: out.length ? (page - 1) * size + 1 : 0, to: Math.min(out.length, page * size) };
  }

  /* ---------- CSV ---------- */
  const LIMITS = { maxBytes: 200000, maxRows: 500, maxCols: 30, maxCell: 200 };
  function parseCsv(text) {
    if (typeof text !== 'string') return { ok: false, error: 'No text' }; if (text.length > LIMITS.maxBytes) return { ok: false, error: 'File too large (max ' + LIMITS.maxBytes / 1000 + ' KB)' };
    if (text.indexOf('\u0000') !== -1) return { ok: false, error: 'File contains binary data (NUL bytes); only plain-text CSV is accepted' };
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const rows = []; let row = [], cell = '', q = false, i = 0, line = 1; const endCell = () => { row.push(cell); cell = ''; }; const endRow = () => { endCell(); if (!(row.length === 1 && row[0] === '')) rows.push(row); row = []; };
    while (i < text.length) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else { if (c === '\n') line++; cell += c; } }
      else if (c === '"') { if (cell !== '') return { ok: false, error: 'Line ' + line + ': a quote appears inside an unquoted value' }; q = true; }
      else if (c === ',') endCell(); else if (c === '\r') { if (text[i + 1] === '\n') i++; line++; endRow(); } else if (c === '\n') { line++; endRow(); } else cell += c;
      i++; }
    if (q) return { ok: false, error: 'Unterminated quoted value' }; if (cell !== '' || row.length) endRow();
    if (rows.length > LIMITS.maxRows + 1) return { ok: false, error: 'Too many rows (max ' + LIMITS.maxRows + ')' }; if (rows.some((r) => r.length > LIMITS.maxCols)) return { ok: false, error: 'Too many columns (max ' + LIMITS.maxCols + ')' };
    return { ok: true, rows };
  }
  const formulaStart = (v) => /^[\s]*[=+\-@\t\r|]/.test(v) || /^[\s]*\u0000/.test(v);
  const IMPORT_COLUMNS = ['name', 'email', 'phone', 'officialEmail', 'designation', 'department', 'monthlySalary', 'state', 'city', 'dateOfJoining', 'branch', 'position'];
  const REQUIRED = ['name', 'email', 'phone', 'officialEmail', 'designation', 'department', 'monthlySalary', 'state', 'city', 'dateOfJoining'];
  const emailRe = /^[^\s@,;<>"']+@[^\s@,;<>"']+\.[A-Za-z]{2,}$/; const phoneRe = /^\+?\d[\d ]{6,14}$/;
  /* ctx: { asOf, states[], cities[], departments[], branches[{id,name}], positions[{id,title,departmentId}], existing[{officialEmail,name,phone,dateOfJoining}] } */
  function validateImport(table, ctx) {
    if (!table || !table.length) return { ok: false, fileError: 'The file is empty', rows: [] };
    const head = table[0].map((h) => h.trim()); const fileErrors = [];
    head.forEach((h) => { if (formulaStart(h)) fileErrors.push('Header “' + h.slice(0, 20) + '” starts with a formula character'); else if (!IMPORT_COLUMNS.includes(h)) fileErrors.push('Unknown column “' + h.slice(0, 30) + '”'); });
    if (new Set(head).size !== head.length) fileErrors.push('Duplicate column names');
    REQUIRED.forEach((c) => { if (!head.includes(c)) fileErrors.push('Missing required column “' + c + '”'); });
    if (fileErrors.length) return { ok: false, fileError: fileErrors.join('; '), rows: [] };
    if (table.length < 2) return { ok: false, fileError: 'The file has a header but no data rows', rows: [] };
    const seenEmail = new Set((ctx.existing || []).map((x) => norm(x.officialEmail))); const seenKey = new Set((ctx.existing || []).map((x) => [norm(x.name), x.dateOfJoining, String(x.phone || '').replace(/\s/g, '')].join('|'))); const asOf = ed(ctx.asOf);
    const rows = table.slice(1).map((cells, idx) => {
      const line = idx + 2; const errors = []; const g = {}; head.forEach((h, i) => { g[h] = (cells[i] === undefined ? '' : cells[i]).trim(); });
      if (cells.length > head.length) errors.push('Row has more values than the header');
      head.forEach((h) => { const v = g[h]; if (v.length > LIMITS.maxCell) errors.push(h + ': value too long'); if (ctrl.test(v.replace(/[\t]/g, ''))) errors.push(h + ': control characters'); if (v && formulaStart(cells[head.indexOf(h)] || v) && !(h === 'phone' && /^\+\d[\d ]{6,14}$/.test(v))) errors.push(h + ': starts with a spreadsheet formula character (= + - @ | tab) — rejected to prevent formula injection'); });
      REQUIRED.forEach((c) => { if (!g[c]) errors.push(c + ' is required'); });
      if (g.name && (g.name.length < 2 || g.name.length > 80)) errors.push('name must be 2–80 characters');
      if (g.email && !emailRe.test(g.email)) errors.push('email is not valid'); if (g.officialEmail && !emailRe.test(g.officialEmail)) errors.push('officialEmail is not valid');
      if (g.phone && !phoneRe.test(g.phone)) errors.push('phone must be 7–15 digits (optional leading +)');
      const minor = g.monthlySalary ? Org.parseMinor(g.monthlySalary) : null; if (g.monthlySalary && (minor === null || minor <= 0 || minor > MAX_SALARY_MINOR)) errors.push('monthlySalary must be a positive amount with at most 2 decimals (no currency symbols or commas)');
      if (g.state && !(ctx.states || []).includes(g.state)) errors.push('state “' + g.state.slice(0, 30) + '” is not a supported state'); if (g.city && !(ctx.cities || []).includes(g.city)) errors.push('city “' + g.city.slice(0, 30) + '” is not in the city list');
      if (g.department && !(ctx.departments || []).includes(g.department)) errors.push('department “' + g.department.slice(0, 40) + '” does not exist for this company');
      const jd = g.dateOfJoining ? ed(g.dateOfJoining) : null; if (g.dateOfJoining && jd === null) errors.push('dateOfJoining is not a real date (use YYYY-MM-DD)'); else if (jd !== null && (jd < ed('1980-01-01') || (asOf !== null && jd > asOf))) errors.push('dateOfJoining must be between 1980-01-01 and today');
      const br = g.branch ? (ctx.branches || []).find((b) => norm(b.name) === norm(g.branch)) : null; if (g.branch && !br) errors.push('branch “' + g.branch.slice(0, 40) + '” does not exist for this company');
      const ps = g.position ? (ctx.positions || []).find((p) => norm(p.title) === norm(g.position)) : null; if (g.position && !ps) errors.push('position “' + g.position.slice(0, 40) + '” does not exist for this company');
      const email = norm(g.officialEmail); if (email && seenEmail.has(email)) errors.push('duplicate officialEmail (already in the file or the master)'); const key = [norm(g.name), g.dateOfJoining, g.phone.replace(/\s/g, '')].join('|'); if (g.name && seenKey.has(key)) errors.push('duplicate employee (same name, joining date and phone)');
      if (!errors.length) { seenEmail.add(email); seenKey.add(key); }
      return { line, status: errors.length ? 'Rejected' : 'OK', errors, record: errors.length ? null : { name: g.name, email: g.email, phone: g.phone, officialEmail: g.officialEmail, designation: g.designation, department: g.department, salaryMinor: minor, state: g.state, city: g.city, dateOfJoining: g.dateOfJoining, branchId: br ? br.id : '', positionId: ps ? ps.id : '' } };
    });
    const bad = rows.filter((r) => r.status === 'Rejected').length; return { ok: bad === 0, rows, ok_count: rows.length - bad, rejected: bad, fileError: '' };
  }
  /* Export: every cell that could be read as a formula is prefixed with an apostrophe; quotes/commas/newlines are escaped. */
  function csvCell(v) { let s = v === undefined || v === null ? '' : String(v); if (/^[\s]*[=+\-@\t\r|]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; if (/[",\r\n]/.test(s) || /^\s|\s$/.test(s)) s = '"' + s.replace(/"/g, '""') + '"'; return s; }
  function toCsv(columns, rows) { return [columns.map(csvCell).join(',')].concat(rows.map((r) => columns.map((c) => csvCell(r[c])).join(','))).join('\r\n') + '\r\n'; }

  const api = { EVENT_TYPES, EXIT_STATUSES, DOC_STATUSES, DOC_TYPES, IMPORT_COLUMNS, REQUIRED, LIMITS, MAX_SALARY_MINOR, validateEvent, changeBp, createEvent, approve, reject, cancel, effectiveState, salaryHistory, validateDoc, docSummary, query, queryAll, parseCsv, validateImport, csvCell, toCsv };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EmpEngine = api;
})(typeof self !== 'undefined' ? self : this);
