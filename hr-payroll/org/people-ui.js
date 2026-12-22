/* Dot Ecosystem Employee Directory — storage adapter (PeopleStore) and UI (PeopleWorkspace), route 'people' (Admin/HR).
 * Extends — does not replace — the India Employee Master and the UAE employee model: history, documents and exit status live in
 * 'emp_ext' keyed IN:<id> / AE:<empNo>. Depends on EmpEngine, OrgEngine, OrgStore and app globals. All dynamic values are escaped. Training-grade access control. */
const PeopleStore = (function () {
  'use strict';
  const E = () => EmpEngine, O = () => OrgEngine; const K = { ext: 'emp_ext', counter: 'emp_ext_counter' };
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const today = () => safe(() => Utils.todayStr(), new Date().toISOString().slice(0, 10));
  const user = () => OrgStore.actor();
  const all = () => Storage.get(K.ext, {});
  const ext = (country, id) => all()[O().empKey(country, id)] || { events: [], docs: {}, opening: null };
  function save(country, id, rec) { const a = all(); a[O().empKey(country, id)] = rec; Storage.set(K.ext, a); }
  function employee(country, id) {
    if (country === 'IN') { const e = EmployeeModule.getAll().find((x) => x.id === id); return e ? { id: e.id, name: e.name, title: e.designation, department: e.department, status: e.status, salaryMinor: Math.round((Number(e.salary) || 0) * 100), joinDate: e.dateOfJoining || (e.createdAt ? new Date(e.createdAt).toISOString().slice(0, 10) : '2000-01-01'), raw: e } : null; }
    const list = Storage.get('uae_employees', null) || safe(() => UaeModel.seedEmployees(), []); const e = list.find((x) => x.empNo === id); return e ? { id: e.empNo, name: e.name, title: e.title, department: e.department, status: e.status, salaryMinor: 0, joinDate: e.joinDate, raw: e } : null;
  }
  function openingOf(country, id, rec) { if (rec.opening) return rec.opening; const e = employee(country, id); const a = OrgStore.assignments()[O().empKey(country, id)] || {}; return { salaryMinor: e.salaryMinor, title: e.title || '', grade: '', assignment: { companyId: O().companyOf(OrgStore.state(), OrgStore.assignments(), country, id), branchId: a.branchId || '', departmentId: a.departmentId || '', positionId: a.positionId || '' } }; }
  function stateOf(country, id, asOf) { const rec = ext(country, id); return E().effectiveState(openingOf(country, id, rec), rec.events, asOf || today()); }
  /* Write effective state back to the India Employee Master / assignments (idempotent). UAE records are never modified. */
  function sync() {
    const a = all(); let changed = false;
    Object.keys(a).forEach((key) => {
      const rec = a[key]; if (!rec.opening || !rec.events.some((x) => x.status === 'Approved')) return; const country = key.slice(0, 2), id = key.slice(3); const e = employee(country, id); if (!e) return;
      const s = E().effectiveState(rec.opening, rec.events, today()); const cur = OrgStore.assignments()[key] || {};
      if (JSON.stringify(s.assignment) !== JSON.stringify({ companyId: cur.companyId || s.assignment.companyId, branchId: cur.branchId || '', departmentId: cur.departmentId || '', positionId: cur.positionId || '' }) && s.assignment.companyId) { const r = OrgStore.assign(country, id, s.assignment); if (r.ok) changed = true; }
      if (country === 'IN') {
        const list = EmployeeModule.getAll(); const i = list.findIndex((x) => x.id === id); if (i < 0) return; const row = list[i]; let dirty = false;
        if (s.salaryMinor !== Math.round((Number(row.salary) || 0) * 100)) { row.salary = s.salaryMinor / 100; dirty = true; }
        if (s.title && row.designation !== s.title) { row.designation = s.title; dirty = true; }
        const d = s.assignment.departmentId ? O().get(OrgStore.state(), 'department', s.assignment.departmentId) : null; if (d && row.department !== d.name) { row.department = d.name; dirty = true; }
        if (s.exit && row.status !== 'Inactive') { row.status = 'Inactive'; dirty = true; }
        if (dirty) { row.updatedAt = Date.now(); EmployeeModule.saveAll(list); changed = true; }
      }
    });
    return changed;
  }
  function addEvent(country, id, ev) {
    const emp = employee(country, id); if (!emp) return { ok: false, errors: { _: 'Employee not found' } }; const rec = ext(country, id); rec.opening = openingOf(country, id, rec); const cur = E().effectiveState(rec.opening, rec.events, today());
    const cs = OrgStore.state(); let levels = 1; if (ev.type === 'revision' && Number.isInteger(ev.data && ev.data.newMinor)) { const en = O().entityForCompany(cs, cur.assignment.companyId); const r = en ? O().requiredLevels(en, 'salaryRevision', ev.data.newMinor) : null; if (r && r.ok) levels = r.levels; }
    const r = E().createEvent(ev, { asOf: today(), joinDate: emp.joinDate, current: { salaryMinor: cur.salaryMinor, assignment: cur.assignment, title: cur.title }, events: rec.events, companyState: cs, country }, user(), levels); if (!r.ok) return r;
    const n = (Storage.get(K.counter, 0) || 0) + 1; Storage.set(K.counter, n); r.event.id = 'EV-' + String(n).padStart(4, '0'); rec.events.push(r.event); save(country, id, rec);
    OrgStore.logAudit({ at: new Date().toISOString(), by: user(), action: 'Requested ' + ev.type, kind: 'employee-event', id: r.event.id, detail: O().empKey(country, id) + ' effective ' + ev.effectiveDate }); return r;
  }
  function decide(country, id, evId, how, reason) {
    const rec = ext(country, id); const i = rec.events.findIndex((x) => x.id === evId); if (i < 0) return { ok: false, error: 'Event not found' };
    const r = how === 'approve' ? E().approve(rec.events[i], user()) : how === 'reject' ? E().reject(rec.events[i], user(), reason) : E().cancel(rec.events[i], user()); if (!r.ok) return r;
    rec.events[i] = r.event; save(country, id, rec); OrgStore.logAudit({ at: new Date().toISOString(), by: user(), action: how === 'approve' ? (r.event.status === 'Approved' ? 'Approved (final)' : 'Approved (level ' + r.event.approvals.length + ')') : how === 'reject' ? 'Rejected' : 'Cancelled', kind: 'employee-event', id: evId, detail: O().empKey(country, id) }); sync(); return r;
  }
  function setDoc(country, id, type, d) { const e = E().validateDoc(d); if (Object.keys(e).length) return { ok: false, errors: e }; if (!E().DOC_TYPES[country].includes(type)) return { ok: false, errors: { _: 'Unknown document type' } }; const rec = ext(country, id); rec.docs[type] = { status: d.status, expiry: d.expiry || '', note: (d.note || '').trim(), by: user(), at: new Date().toISOString() }; save(country, id, rec); OrgStore.logAudit({ at: new Date().toISOString(), by: user(), action: 'Document ' + d.status, kind: 'document', id: O().empKey(country, id), detail: type }); return { ok: true }; }
  /* India import: creates minimal Employee Master records (all-or-nothing) and their Organization assignments. */
  function importIndia(records, companyId) {
    if (typeof EmployeeModule === 'undefined') return { ok: false, error: 'Employee Master not available' }; const cs = OrgStore.state(); const list = EmployeeModule.getAll(); const ids = []; const assigns = [];
    records.forEach((r) => { const id = EmployeeModule.nextId(); ids.push(id); const d = cs.departments.find((x) => x.companyId === companyId && x.name === r.department); const now = Date.now();
      list.push({ id, joiningId: 'IMPORT-' + id, offerId: '', selectionId: null, screeningId: null, resumeId: '', vacancyId: '', name: r.name, phone: r.phone, email: r.email, address: '', emergencyContactName: '', emergencyContactPhone: '', photoFileName: '', designation: r.designation, department: r.department, manager: '', reportingManagerId: '', officialEmail: r.officialEmail, salary: r.salaryMinor / 100, attendanceRule: '', leavePolicy: '', shift: '', bankName: '', accountNumber: '', ifsc: '', pan: '', state: r.state, city: r.city, taxRegime: 'new', rentPaidMonthly: 0, declared80CAnnual: 0, status: 'Active', imported: true, dateOfJoining: r.dateOfJoining, createdAt: now, updatedAt: now });
      assigns.push([id, { companyId, branchId: r.branchId, departmentId: d ? d.id : '', positionId: r.positionId }]); });
    EmployeeModule.saveAll(list); assigns.forEach(([id, a]) => OrgStore.assign('IN', id, a));
    OrgStore.logAudit({ at: new Date().toISOString(), by: user(), action: 'Imported CSV', kind: 'import', id: companyId, detail: ids.length + ' India employees (' + ids[0] + '…' + ids[ids.length - 1] + ')' }); return { ok: true, ids };
  }
  return { ext, stateOf, employee, sync, addEvent, decide, setDoc, importIndia, today, user, K };
})();

const PeopleWorkspace = (function () {
  'use strict';
  const E = () => EmpEngine, O = () => OrgEngine, esc = (s) => Utils.escapeHtml(s === undefined || s === null ? '' : String(s));
  const Q = { q: '', status: '', department: '', branchId: '', sortKey: 'name', dir: 'asc', page: 1, pageSize: 10 };
  let sel = null, ptab = 'history', evForm = null, imp = null, impOpen = false, rejecting = null, bound = false, lastExport = '';
  const COLS = ['id', 'name', 'email', 'officialEmail', 'designation', 'department', 'branch', 'position', 'status', 'monthlySalary', 'company'];
  const ctx = () => { const s = OrgStore.state(); let id = null, country = 'IN'; try { const c = Shell.context(); id = c.company; country = c.country; } catch (e) { /* shell optional */ } const company = O().get(s, 'company', id) || s.companies.find((x) => x.country === country) || s.companies[0]; return { s, company, country: company.country }; };
  const money = (minor) => (minor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plain = (minor) => Math.floor(minor / 100) + '.' + String(minor % 100).padStart(2, '0');
  function rows() {
    const c = ctx(); const a = OrgStore.assignments(); const today = PeopleStore.today();
    return OrgStore.scoped(c.country, c.company.id).map((e) => { const st = PeopleStore.stateOf(c.country, e.id, today); const x = a[O().empKey(c.country, e.id)] || {}; const em = PeopleStore.employee(c.country, e.id); const asg = st.assignment; const pos = O().get(c.s, 'position', asg.positionId); const br = O().get(c.s, 'branch', asg.branchId); const dep = O().get(c.s, 'department', asg.departmentId);
      return { id: e.id, name: e.name, email: em && em.raw.officialEmail || em && em.raw.email || '', officialEmail: em && em.raw.officialEmail || '', designation: st.title || e.title || '', department: dep ? dep.name : (e.department || ''), branch: br ? br.name : '', branchId: asg.branchId || x.branchId || '', position: pos ? pos.title : '', status: st.exit ? 'Exited' : e.status, salaryMinor: c.country === 'IN' ? st.salaryMinor : 0, monthlySalary: c.country === 'IN' ? plain(st.salaryMinor) : '', company: c.company.name, docs: E().docSummary(c.country, PeopleStore.ext(c.country, e.id).docs, today) }; });
  }
  const pending = (country, id) => PeopleStore.ext(country, id).events.filter((x) => x.status === 'Pending').length;
  const err = (e, k) => (e && e[k] ? '<div class="field-error" role="alert" id="pp_err_' + esc(k.replace(/\./g, '_')) + '">' + esc(e[k]) + '</div>' : '');
  const inv = (e, k) => (e && e[k] ? ' aria-invalid="true" aria-describedby="pp_err_' + esc(k.replace(/\./g, '_')) + '"' : '');
  const badge = (st) => '<span class="badge ' + ({ Active: 'badge-success', Approved: 'badge-success', Verified: 'badge-success', Pending: 'badge-warning', Received: 'badge-info', Rejected: 'badge-danger', Exited: 'badge-neutral', Inactive: 'badge-neutral', Cancelled: 'badge-neutral' }[st] || 'badge-neutral') + '">' + esc(st) + '</span>';

  /* ---------- directory ---------- */
  function toolbar(c, all) {
    const opt = (list, v, all0) => '<option value="">' + all0 + '</option>' + list.map((x) => '<option value="' + esc(x[0]) + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('');
    const depts = Array.from(new Set(all.map((r) => r.department).filter(Boolean))).sort().map((x) => [x, x]); const brs = c.s.branches.filter((b) => b.companyId === c.company.id).map((b) => [b.id, b.name]);
    return '<div class="panel"><div class="form-grid"><div class="form-field"><label for="pp_q">Search</label><input id="pp_q" type="search" value="' + esc(Q.q) + '" placeholder="ID, name, email, designation, department" maxlength="80" /></div>' +
      '<div class="form-field"><label for="pp_f_status">Status</label><select id="pp_f_status">' + opt([['Active', 'Active'], ['Inactive', 'Inactive'], ['Exited', 'Exited']].concat(c.country === 'AE' ? [['Exiting', 'Exiting']] : []), Q.status, 'All statuses') + '</select></div>' +
      '<div class="form-field"><label for="pp_f_department">Department</label><select id="pp_f_department">' + opt(depts, Q.department, 'All departments') + '</select></div><div class="form-field"><label for="pp_f_branchId">Branch</label><select id="pp_f_branchId">' + opt(brs, Q.branchId, 'All branches') + '</select></div>' +
      '<div class="form-field"><label for="pp_size">Rows per page</label><select id="pp_size">' + [5, 10, 25, 50].map((n) => '<option' + (n === Q.pageSize ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div></div>' +
      '<div class="ds-row"><button type="button" class="btn btn-ghost" data-pp-action="export">Export CSV</button> <button type="button" class="btn btn-ghost" data-pp-action="import-open">Import CSV</button> <button type="button" class="btn btn-ghost" data-pp-action="clear">Clear filters</button></div></div>';
  }
  function tableHtml(res, c) {
    const heads = [['id', 'ID'], ['name', 'Name'], ['designation', 'Designation'], ['department', 'Department'], ['branch', 'Branch'], ['status', 'Status'], ['docs', 'Documents']];
    const th = heads.map(([k, l]) => k === 'docs' ? '<th scope="col">' + l + '</th>' : '<th scope="col" aria-sort="' + (Q.sortKey === k ? (Q.dir === 'asc' ? 'ascending' : 'descending') : 'none') + '"><button type="button" class="ds-sort-btn" data-pp-action="sort" data-key="' + k + '">' + l + (Q.sortKey === k ? (Q.dir === 'asc' ? ' ▲' : ' ▼') : '') + '</button></th>').join('') + '<th scope="col">Actions</th>';
    const body = res.rows.map((r) => '<tr' + (sel === r.id ? ' aria-selected="true"' : '') + '><td><code>' + esc(r.id) + '</code></td><td>' + esc(r.name) + (pending(c.country, r.id) ? ' <span class="badge badge-warning" title="Pending approvals">' + pending(c.country, r.id) + ' pending</span>' : '') + '</td><td>' + esc(r.designation) + '</td><td>' + esc(r.department) + '</td><td>' + esc(r.branch || '—') + '</td><td>' + badge(r.status) + '</td><td>' + r.docs.verified + ' / ' + r.docs.total + (r.docs.expired ? ' <span class="badge badge-danger">' + r.docs.expired + ' expired</span>' : '') + '</td><td class="col-actions"><button type="button" class="btn btn-ghost btn-sm" data-pp-action="open" data-id="' + esc(r.id) + '">Open</button></td></tr>').join('');
    const pager = '<div class="ds-pager" role="navigation" aria-label="Directory pagination"><span id="ppRange">Showing <strong>' + res.from + '–' + res.to + '</strong> of <strong>' + res.total + '</strong></span><span class="ds-pager-btns"><button type="button" data-pp-action="page" data-p="' + (res.page - 1) + '"' + (res.page <= 1 ? ' disabled' : '') + ' aria-label="Previous page">‹</button> <span aria-live="polite">Page ' + res.page + ' of ' + res.pages + '</span> <button type="button" data-pp-action="page" data-p="' + (res.page + 1) + '"' + (res.page >= res.pages ? ' disabled' : '') + ' aria-label="Next page">›</button></span></div>';
    return '<div class="panel table-panel"><div class="panel-header"><h2>Employees — ' + esc(c.company.name) + '</h2></div>' + (res.total ? '<div class="table-scroll"><table class="data-table has-actions" data-ds-enh="1"><thead><tr>' + th + '</tr></thead><tbody>' + body + '</tbody></table></div>' : '<div class="empty-state"><p>No employees match. ' + (c.country === 'IN' ? 'India employees come from the Joining pipeline, the practice loader (Organization → Overview) or CSV import.' : 'UAE employees are managed in the UAE Payroll Lab.') + '</p></div>') + pager + '</div>';
  }

  /* ---------- profile ---------- */
  function profile(c) {
    const e = PeopleStore.employee(c.country, sel); if (!e) return ''; const rec = PeopleStore.ext(c.country, sel); const today = PeopleStore.today(); const st = PeopleStore.stateOf(c.country, sel, today); const opening = rec.opening || { salaryMinor: e.salaryMinor };
    const tabs = '<div class="local-tabs" role="tablist" aria-label="Employee sections">' + [['history', 'Employment history'], ['documents', 'Documents']].map(([k, l]) => '<button type="button" class="local-tab' + (k === ptab ? ' active' : '') + '" role="tab" aria-selected="' + (k === ptab) + '" data-pp-action="ptab" data-tab="' + k + '">' + l + '</button>').join('') + '</div>';
    const head = '<div class="panel-header"><h2>' + esc(e.name) + ' <span class="muted-text">' + esc(e.id) + '</span></h2><span><button type="button" class="btn btn-ghost btn-sm" data-pp-action="close">Close</button></span></div><dl class="ds-dl"><dt>Title</dt><dd>' + esc(st.title) + (st.grade ? ' · grade ' + esc(st.grade) : '') + '</dd>' + (c.country === 'IN' ? '<dt>Monthly salary</dt><dd>' + money(st.salaryMinor) + ' INR</dd>' : '<dt>Salary</dt><dd>Managed in UAE Payroll Lab → Salary Structure</dd>') + '<dt>Joined</dt><dd>' + esc(e.joinDate) + '</dd><dt>Status</dt><dd>' + (st.exit ? badge('Exited') + ' ' + esc(st.exit.status) + ', last working day ' + esc(st.exit.lastWorkingDay) : badge(e.status)) + '</dd></dl>';
    return '<div class="panel" id="ppProfile" role="region" aria-label="Employee ' + esc(e.id) + '">' + head + tabs + (ptab === 'history' ? historyHtml(c, rec, opening, st) : docsHtml(c, rec, today)) + '</div>';
  }
  function evRow(c, x) {
    const d = x.data; let what = ''; if (x.type === 'revision') what = money(x.before.salaryMinor) + ' → ' + money(d.newMinor) + ' (' + (d.changeBp >= 0 ? '+' : '') + (d.changeBp / 100).toFixed(2) + '%)'; else if (x.type === 'promotion') what = esc(x.before.title) + ' → ' + esc(d.toTitle) + (d.toGrade ? ' (' + esc(d.toGrade) + ')' : ''); else if (x.type === 'transfer') { const nm = (k, id) => (O().get(OrgStore.state(), k, id) || {}).name || (O().get(OrgStore.state(), k, id) || {}).title || '—'; what = esc(nm('branch', x.before.assignment && x.before.assignment.branchId)) + ' → ' + esc(nm('branch', d.toBranchId)) + '; dept ' + esc(nm('department', x.before.assignment && x.before.assignment.departmentId)) + ' → ' + esc(nm('department', d.toDepartmentId)); } else what = esc(d.status) + ', last working day ' + esc(d.lastWorkingDay);
    const me = PeopleStore.user(); const b = (a, l, cls) => '<button type="button" class="btn ' + (cls || 'btn-ghost') + ' btn-sm" data-pp-action="' + a + '" data-ev="' + esc(x.id) + '">' + l + '</button> ';
    let acts = ''; if (x.status === 'Pending') acts = (me !== x.createdBy ? b('ev-approve', 'Approve', 'btn-primary') + b('ev-reject', 'Reject', 'btn-danger-ghost') : b('ev-cancel', 'Cancel request')) + (me === x.createdBy ? '<span class="muted-text"> (needs another approver)</span>' : '');
    const rj = rejecting === x.id ? '<div class="form-field"><label for="pp_rejectReason">Rejection reason</label><input id="pp_rejectReason" maxlength="200" /> <button type="button" class="btn btn-danger btn-sm" data-pp-action="ev-reject-ok" data-ev="' + esc(x.id) + '">Confirm reject</button> <button type="button" class="btn btn-ghost btn-sm" data-pp-action="ev-reject-cancel">Back</button></div>' : '';
    return '<tr><td><code>' + esc(x.id) + '</code></td><td>' + esc(E().EVENT_TYPES[x.type]) + '</td><td>' + esc(x.effectiveDate) + '</td><td>' + what + '<div class="muted-text">' + esc(x.reason) + '</div></td><td>' + badge(x.status) + '<div class="muted-text">' + esc(x.createdBy) + (x.approvals.length ? ' → ' + x.approvals.map((a) => esc(a.by)).join(', ') : '') + ' · ' + x.approvals.length + '/' + x.requiredLevels + ' approvals' + (x.rejection ? ' · ' + esc(x.rejection.reason) : '') + '</div></td><td class="col-actions">' + acts + rj + '</td></tr>';
  }
  function historyHtml(c, rec, opening, st) {
    const exited = rec.events.some((x) => x.type === 'exit' && (x.status === 'Approved' || x.status === 'Pending'));
    const add = exited ? '<p class="muted-text">This employee has an exit record; history is frozen.</p>' : '<div class="ds-row"><label for="pp_newType" class="muted-text">Record a change</label> <select id="pp_newType">' + Object.keys(E().EVENT_TYPES).filter((k) => !(k === 'revision' && c.country === 'AE')).map((k) => '<option value="' + k + '">' + esc(E().EVENT_TYPES[k]) + '</option>').join('') + '</select> <button type="button" class="btn btn-primary" data-pp-action="ev-new">Start</button></div>' + (c.country === 'AE' ? '<p class="muted-text">UAE salary changes are made in the UAE Payroll Lab (Salary Structure, with its own approval). Here only transfers, promotions and exit are recorded.</p>' : '');
    const sh = c.country === 'IN' ? E().salaryHistory(opening, rec.events) : []; const shHtml = sh.length > 1 ? '<h3>Salary history</h3><ul class="ds-log" role="list">' + sh.map((x) => '<li>' + (x.effectiveDate ? esc(x.effectiveDate) : 'Opening') + ' — ' + money(x.salaryMinor) + ' INR <span class="muted-text">(' + esc(x.source) + ')</span></li>').join('') + '</ul>' : '';
    return (evForm ? evFormHtml(c, st) : add) + '<h3>History</h3>' + (rec.events.length ? '<div class="table-scroll"><table class="data-table" data-ds-enh="1"><thead><tr><th>ID</th><th>Type</th><th>Effective</th><th>Change</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + rec.events.slice().reverse().map((x) => evRow(c, x)).join('') + '</tbody></table></div>' : '<p class="muted-text">No recorded changes yet. Events take effect on their effective date once approved by someone other than the requester.</p>') + shHtml;
  }
  function evFormHtml(c, st) {
    const f = evForm, d = f.draft, e = f.errors || {}; const dd = d.data || {}; const s = c.s; const inp = (id, l, v, type, k) => '<div class="form-field"><label for="pp_' + id + '">' + l + '</label><input id="pp_' + id + '" type="' + (type || 'text') + '" value="' + esc(v) + '"' + inv(e, k || id) + ' />' + err(e, k || id) + '</div>';
    const sel2 = (id, l, v, opts, k) => '<div class="form-field"><label for="pp_' + id + '">' + l + '</label><select id="pp_' + id + '"' + inv(e, k || id) + '>' + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>' + err(e, k || id) + '</div>';
    let fields = '';
    if (f.type === 'transfer') { const cid = dd.toCompanyId; fields = sel2('toCompanyId', 'Company', cid, s.companies.filter((x) => x.country === c.country).map((x) => [x.id, x.name]), 'data.companyId') + sel2('toBranchId', 'Branch', dd.toBranchId, [['', '— None —']].concat(s.branches.filter((b) => b.companyId === cid).map((b) => [b.id, b.name])), 'data.branchId') + sel2('toDepartmentId', 'Department', dd.toDepartmentId, [['', '— None —']].concat(s.departments.filter((x) => x.companyId === cid).map((x) => [x.id, x.name])), 'data.departmentId') + sel2('toPositionId', 'Position', dd.toPositionId, [['', '— None —']].concat(s.positions.filter((p) => p.companyId === cid && (!dd.toDepartmentId || p.departmentId === dd.toDepartmentId)).map((p) => [p.id, p.title])), 'data.positionId'); }
    else if (f.type === 'promotion') fields = inp('toTitle', 'New title', dd.toTitle, 'text', 'data.toTitle') + inp('toGrade', 'New grade (optional)', dd.toGrade, 'text', 'data.toGrade');
    else if (f.type === 'revision') fields = '<p class="muted-text">Current monthly salary: <strong>' + money(st.salaryMinor) + ' INR</strong></p>' + inp('newSalary', 'New monthly salary (INR, up to 2 decimals)', dd.newSalaryText, 'text', 'data.newMinor');
    else fields = sel2('exitStatus', 'Exit status', dd.status, [['', 'Choose…']].concat(E().EXIT_STATUSES.map((x) => [x, x])), 'data.status') + inp('lastWorkingDay', 'Last working day', dd.lastWorkingDay, 'date', 'data.lastWorkingDay');
    return '<div class="panel" id="ppEvForm" role="region" aria-label="New ' + esc(E().EVENT_TYPES[f.type]) + '"><h3>New ' + esc(E().EVENT_TYPES[f.type]).toLowerCase() + '</h3>' + (e._ ? '<div class="field-error" role="alert">' + esc(e._) + '</div>' : '') + '<div class="form-grid">' + inp('effectiveDate', 'Effective date', d.effectiveDate, 'date', 'effectiveDate') + fields + '<div class="form-field" style="grid-column:1/-1"><label for="pp_reason">Reason</label><input id="pp_reason" value="' + esc(d.reason) + '" maxlength="200"' + inv(e, 'reason') + ' />' + err(e, 'reason') + '</div></div><div class="ds-row"><button type="button" class="btn btn-primary" data-pp-action="ev-save">Submit for approval</button> <button type="button" class="btn btn-ghost" data-pp-action="ev-cancel-form">Cancel</button></div>' + (f.warnings && f.warnings.length ? '<div role="status" class="ds-result">' + f.warnings.map(esc).join('<br>') + '</div>' : '') + '</div>';
  }
  function docsHtml(c, rec, today) {
    const sum = E().docSummary(c.country, rec.docs, today); const er = (docErr && docErr.type) ? docErr : null; if (er && er.draft) sum.rows = sum.rows.map((r) => (r.type === er.type ? Object.assign({}, r, er.draft) : r));
    return '<p><strong>' + sum.verified + ' of ' + sum.total + '</strong> documents verified' + (sum.complete ? ' — checklist complete' : '') + (sum.expired ? ' · ' + sum.expired + ' expired' : '') + (sum.rejected ? ' · ' + sum.rejected + ' rejected' : '') + '. Only the status of each document is stored here, never the document itself.</p><div class="table-scroll"><table class="data-table" data-ds-enh="1"><thead><tr><th>Document</th><th>Status</th><th>Expiry</th><th>Note</th><th>Actions</th></tr></thead><tbody>' + sum.rows.map((r, i) => '<tr><td>' + esc(r.type) + '</td><td><select id="pp_ds_' + i + '" aria-label="Status of ' + esc(r.type) + '">' + E().DOC_STATUSES.map((s) => '<option' + (s === r.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' + (r.expired ? ' <span class="badge badge-danger">expired</span>' : '') + '</td><td><input type="date" id="pp_de_' + i + '" value="' + esc(r.expiry) + '" aria-label="Expiry of ' + esc(r.type) + '"' + (er && er.type === r.type && er.errors.expiry ? ' aria-invalid="true"' : '') + ' /></td><td><input id="pp_dn_' + i + '" value="' + esc(r.note) + '" maxlength="200" aria-label="Note for ' + esc(r.type) + '"' + (er && er.type === r.type && er.errors.note ? ' aria-invalid="true"' : '') + ' />' + (er && er.type === r.type ? Object.values(er.errors).map((m) => '<div class="field-error" role="alert">' + esc(m) + '</div>').join('') : '') + '</td><td class="col-actions"><button type="button" class="btn btn-ghost btn-sm" data-pp-action="doc-save" data-i="' + i + '">Save</button></td></tr>').join('') + '</tbody></table></div>';
  }
  let docErr = null;

  /* ---------- import ---------- */
  function importHtml(c) {
    if (c.country !== 'IN') return '<div class="panel" id="ppImport"><h2>Import CSV</h2><p>CSV import is available for the India Employee Master only. UAE employees are managed in the UAE Payroll Lab.</p><button type="button" class="btn btn-ghost" data-pp-action="import-close">Close</button></div>';
    const r = imp && imp.result; const lines = r ? (r.fileError ? '<div class="field-error" role="alert">' + esc(r.fileError) + '</div>' : '<p role="status"><strong>' + r.ok_count + ' valid</strong>, <strong>' + r.rejected + ' rejected</strong>.' + (r.ok ? ' Ready to import.' : ' Nothing is imported until every row is valid — fix the file and validate again.') + '</p><div class="table-scroll"><table class="data-table" data-ds-enh="1"><thead><tr><th>Line</th><th>Result</th><th>Problems</th></tr></thead><tbody>' + r.rows.map((x) => '<tr><td>' + x.line + '</td><td>' + (x.status === 'OK' ? badge('Approved').replace('Approved', 'OK') : badge('Rejected')) + '</td><td>' + (x.errors.length ? '<ul>' + x.errors.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>' : '—') + '</td></tr>').join('') + '</tbody></table></div>') : '';
    return '<div class="panel" id="ppImport" role="region" aria-label="Import employees"><h2>Import employees (CSV) into ' + esc(c.company.name) + '</h2><p class="muted-text">Columns: <code>' + E().IMPORT_COLUMNS.join(', ') + '</code> (branch and position optional). Plain-text .csv only, max ' + E().LIMITS.maxBytes / 1000 + ' KB and ' + E().LIMITS.maxRows + ' rows. Cells starting with = + - @ | or a tab are rejected (formula injection). No bank, PAN or ID numbers are imported.</p>' +
      '<div class="form-field"><label for="pp_file">CSV file</label><input type="file" id="pp_file" accept=".csv,text/csv" /></div><div class="form-field"><label for="pp_csv">…or paste CSV text</label><textarea id="pp_csv" rows="6" spellcheck="false">' + esc(imp ? imp.text : '') + '</textarea></div>' +
      '<div class="ds-row"><button type="button" class="btn btn-primary" data-pp-action="import-validate">Validate</button> <button type="button" class="btn btn-primary" data-pp-action="import-run"' + (r && r.ok ? '' : ' disabled') + '>Import ' + (r && r.ok ? r.ok_count : 0) + ' employees</button> <button type="button" class="btn btn-ghost" data-pp-action="import-template">Download template</button> <button type="button" class="btn btn-ghost" data-pp-action="import-close">Close</button></div>' + lines + '</div>';
  }
  function validateText(text) {
    const c = ctx(); const p = E().parseCsv(text); if (!p.ok) return { ok: false, fileError: p.error, rows: [] };
    const orgDepts = c.s.departments.filter((d) => d.companyId === c.company.id && d.status === 'Active').map((d) => d.name).concat(DEPARTMENTS);
    return E().validateImport(p.rows, { asOf: PeopleStore.today(), states: STATES, cities: CITIES, departments: Array.from(new Set(orgDepts)), branches: c.s.branches.filter((b) => b.companyId === c.company.id), positions: c.s.positions.filter((x) => x.companyId === c.company.id), existing: EmployeeModule.getAll().map((e) => ({ officialEmail: e.officialEmail, name: e.name, phone: e.phone, dateOfJoining: e.dateOfJoining || '' })) });
  }
  function download(name, text) { lastExport = text; try { const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) { /* environments without Blob URLs */ } }

  function render() {
    const root = document.getElementById('ppRoot'); if (!root) return; PeopleStore.sync(); const c = ctx(); const all = rows(); const res = E().query(all, { q: Q.q, filters: { status: Q.status, department: Q.department, branchId: Q.branchId }, sortKey: Q.sortKey, dir: Q.dir, page: Q.page, pageSize: Q.pageSize }); Q.page = res.page;
    const focusId = document.activeElement && document.activeElement.id; const caret = focusId === 'pp_q' ? document.activeElement.selectionStart : null;
    root.innerHTML = '<div class="panel ds-notice"><strong>TRAINING / FICTIONAL.</strong> Employment history, documents and imports here are practice data. Access control is client-side and training-grade only.</div>' + toolbar(c, all) + (impOpen ? importHtml(c) : '') + tableHtml(res, c) + (sel ? profile(c) : '');
    if (focusId === 'pp_q') { const q = document.getElementById('pp_q'); q.focus(); try { q.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } }
    if (typeof UiKit !== 'undefined') UiKit.enhance(root);
  }
  function readEv() {
    const root = document.getElementById('ppRoot'); const v = (id) => { const el = root.querySelector('#pp_' + id); return el ? el.value : undefined; }; const f = evForm; const d = { type: f.type, effectiveDate: v('effectiveDate') || '', reason: v('reason') || '', data: {} };
    if (f.type === 'transfer') d.data = { toCompanyId: v('toCompanyId'), toBranchId: v('toBranchId') || '', toDepartmentId: v('toDepartmentId') || '', toPositionId: v('toPositionId') || '' };
    else if (f.type === 'promotion') d.data = { toTitle: v('toTitle') || '', toGrade: v('toGrade') || '' };
    else if (f.type === 'revision') { const t = (v('newSalary') || '').trim(); d.data = { newSalaryText: t, newMinor: O().parseMinor(t) === null ? NaN : O().parseMinor(t) }; }
    else d.data = { status: v('exitStatus') || '', lastWorkingDay: v('lastWorkingDay') || '' };
    return d;
  }
  async function onAction(el) {
    const a = el.getAttribute('data-pp-action'); const c = ctx(); const root = document.getElementById('ppRoot');
    if (a === 'sort') { const k = el.getAttribute('data-key'); if (Q.sortKey === k) Q.dir = Q.dir === 'asc' ? 'desc' : 'asc'; else { Q.sortKey = k; Q.dir = 'asc'; } Q.page = 1; render(); return; }
    if (a === 'page') { Q.page = Number(el.getAttribute('data-p')); render(); return; }
    if (a === 'clear') { Object.assign(Q, { q: '', status: '', department: '', branchId: '', page: 1 }); render(); return; }
    if (a === 'open') { sel = el.getAttribute('data-id'); ptab = 'history'; evForm = null; docErr = null; render(); const p = document.getElementById('ppProfile'); if (p) { p.setAttribute('tabindex', '-1'); p.focus(); } return; }
    if (a === 'close') { sel = null; evForm = null; render(); return; }
    if (a === 'ptab') { ptab = el.getAttribute('data-tab'); evForm = null; render(); return; }
    if (a === 'ev-new') { const type = root.querySelector('#pp_newType').value; const st = PeopleStore.stateOf(c.country, sel); evForm = { type, draft: { type, effectiveDate: '', reason: '', data: type === 'transfer' ? { toCompanyId: st.assignment.companyId, toBranchId: st.assignment.branchId, toDepartmentId: st.assignment.departmentId, toPositionId: st.assignment.positionId } : {} }, errors: {}, warnings: [] }; render(); const f = document.getElementById('pp_effectiveDate'); if (f) f.focus(); return; }
    if (a === 'ev-cancel-form') { evForm = null; render(); return; }
    if (a === 'ev-save') {
      const d = readEv(); const payload = JSON.parse(JSON.stringify(d)); if (payload.data) delete payload.data.newSalaryText; if (payload.data && Number.isNaN(payload.data.newMinor)) payload.data.newMinor = -1;
      const r = PeopleStore.addEvent(c.country, sel, payload);
      if (!r.ok) { evForm.draft = d; evForm.errors = r.errors; if (evForm.errors['data.newMinor'] && d.data.newSalaryText !== undefined && Number.isNaN(d.data.newMinor)) evForm.errors['data.newMinor'] = 'Enter an amount like 52000 or 52000.50 (max 2 decimals, no symbols)'; render(); const bad = document.querySelector('#ppEvForm [aria-invalid="true"]'); if (bad) bad.focus(); Toast.show('Please fix the highlighted fields.', 'error'); return; }
      Toast.show('Submitted for approval' + (r.warnings.length ? ' — note: ' + r.warnings.join('; ') : '') + '.', r.warnings.length ? 'info' : 'success'); evForm = null; render(); return;
    }
    if (a === 'ev-approve' || a === 'ev-cancel') { const r = PeopleStore.decide(c.country, sel, el.getAttribute('data-ev'), a === 'ev-approve' ? 'approve' : 'cancel'); Toast.show(r.ok ? (r.event.status === 'Approved' ? 'Approved. It applies from its effective date.' : r.event.status === 'Cancelled' ? 'Cancelled.' : 'Approval recorded; more approvals are required.') : r.error, r.ok ? 'success' : 'error'); render(); return; }
    if (a === 'ev-reject') { rejecting = el.getAttribute('data-ev'); render(); const i = document.getElementById('pp_rejectReason'); if (i) i.focus(); return; }
    if (a === 'ev-reject-cancel') { rejecting = null; render(); return; }
    if (a === 'ev-reject-ok') { const r = PeopleStore.decide(c.country, sel, el.getAttribute('data-ev'), 'reject', root.querySelector('#pp_rejectReason').value); Toast.show(r.ok ? 'Rejected.' : r.error, r.ok ? 'success' : 'error'); if (r.ok) rejecting = null; render(); return; }
    if (a === 'doc-save') { const i = el.getAttribute('data-i'); const type = E().DOC_TYPES[c.country][Number(i)]; const d = { status: root.querySelector('#pp_ds_' + i).value, expiry: root.querySelector('#pp_de_' + i).value, note: root.querySelector('#pp_dn_' + i).value }; const r = PeopleStore.setDoc(c.country, sel, type, d); if (!r.ok) { docErr = { type, errors: r.errors, draft: d }; Toast.show('Please fix the highlighted fields.', 'error'); } else { docErr = null; Toast.show('Document status saved.', 'success'); } render(); return; }
    if (a === 'export') { const all = E().queryAll(rows(), { q: Q.q, filters: { status: Q.status, department: Q.department, branchId: Q.branchId }, sortKey: Q.sortKey, dir: Q.dir }); const cols = c.country === 'IN' ? COLS : COLS.filter((k) => k !== 'monthlySalary'); download('employees-' + c.company.id + '-' + PeopleStore.today() + '.csv', E().toCsv(cols, all)); OrgStore.logAudit({ at: new Date().toISOString(), by: PeopleStore.user(), action: 'Exported CSV', kind: 'export', id: c.company.id, detail: all.length + ' employees' }); Toast.show('Exported ' + all.length + ' employees.', 'success'); return; }
    if (a === 'import-open') { impOpen = true; render(); const f = document.getElementById('pp_csv'); if (f) f.focus(); return; }
    if (a === 'import-close') { impOpen = false; imp = null; render(); return; }
    if (a === 'import-template') { download('employee-import-template.csv', E().IMPORT_COLUMNS.join(',') + '\r\n'); return; }
    if (a === 'import-validate') {
      const input = root.querySelector('#pp_file'); const file = input && input.files && input.files[0];
      if (file) { if (!/\.csv$/i.test(file.name)) { imp = { text: '', result: { ok: false, fileError: 'Only .csv files are accepted', rows: [] } }; render(); return; } if (file.size > E().LIMITS.maxBytes) { imp = { text: '', result: { ok: false, fileError: 'File too large (max ' + E().LIMITS.maxBytes / 1000 + ' KB)', rows: [] } }; render(); return; }
        const text = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => res(null); fr.readAsText(file); }); if (text === null) { imp = { text: '', result: { ok: false, fileError: 'The file could not be read', rows: [] } }; render(); return; } imp = { text, result: validateText(text) }; render(); return; }
      const text = root.querySelector('#pp_csv').value; imp = { text, result: validateText(text) }; render(); return;
    }
    if (a === 'import-run') {
      if (!imp || !imp.result || !imp.result.ok) return; const fresh = validateText(imp.text); if (!fresh.ok) { imp.result = fresh; Toast.show('The data changed since validation; please review.', 'error'); render(); return; }
      const ok = await Confirm.ask('Import ' + fresh.ok_count + ' employees?', 'They are added to the India Employee Master for ' + c.company.name + '. Complete their bank/tax details in the Employee Master afterwards.', 'Import'); if (!ok) return;
      const r = PeopleStore.importIndia(fresh.rows.map((x) => x.record), c.company.id); Toast.show(r.ok ? 'Imported ' + r.ids.length + ' employees.' : r.error, r.ok ? 'success' : 'error'); imp = null; impOpen = false; try { Shell.renderOverview(); } catch (e) { /* ignore */ } render();
    }
  }
  function bind() {
    if (bound) return; const root = document.getElementById('ppRoot'); if (!root) return; bound = true;
    root.addEventListener('click', (e) => { const el = e.target.closest('[data-pp-action]'); if (!el || el.disabled) return; e.preventDefault(); onAction(el); });
    root.addEventListener('input', (e) => { if (e.target.id === 'pp_q') { Q.q = e.target.value; Q.page = 1; render(); } });
    root.addEventListener('change', (e) => { const id = e.target.id || ''; const m = /^pp_f_(status|department|branchId)$/.exec(id); if (m) { Q[m[1]] = e.target.value; Q.page = 1; render(); return; } if (id === 'pp_size') { Q.pageSize = Number(e.target.value); Q.page = 1; render(); return; }
      if (evForm && evForm.type === 'transfer' && /^pp_(toCompanyId|toDepartmentId)$/.test(id)) { const d = readEv(); if (id === 'pp_toCompanyId') Object.assign(d.data, { toBranchId: '', toDepartmentId: '', toPositionId: '' }); else d.data.toPositionId = ''; evForm.draft = d; evForm.errors = {}; render(); const n = document.getElementById(id); if (n) n.focus(); } });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (evForm || impOpen)) { evForm = null; impOpen = false; render(); } });
  }
  /* Whole India Employee Master (all companies) — used by the Employee Master "Export" button. */
  function exportAllIndia() {
    const s = OrgStore.state(), a = OrgStore.assignments(); const list = EmployeeModule.getAll().map((e) => { const cid = O().companyOf(s, a, 'IN', e.id); return { id: e.id, name: e.name, email: e.email, officialEmail: e.officialEmail, designation: e.designation, department: e.department, status: e.status, monthlySalary: plain(Math.round((Number(e.salary) || 0) * 100)), company: (O().get(s, 'company', cid) || {}).name || '' }; });
    download('india-employee-master-' + PeopleStore.today() + '.csv', E().toCsv(['id', 'name', 'email', 'officialEmail', 'designation', 'department', 'status', 'monthlySalary', 'company'], list));
    OrgStore.logAudit({ at: new Date().toISOString(), by: PeopleStore.user(), action: 'Exported CSV', kind: 'export', id: 'IN-master', detail: list.length + ' employees (all companies)' }); return list.length;
  }
  return { exportAllIndia, render: () => { bind(); render(); }, _q: Q, _lastExport: () => lastExport, _state: () => ({ sel, ptab, evForm, imp, impOpen }) };
})();
