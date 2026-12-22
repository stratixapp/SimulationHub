/* Dot Ecosystem progress export + instructor roster screen. Reads the app's own stores; all calculation is in progress.js. */
const InstructorWorkspace = (function () {
  'use strict';
  const KEY_ROSTER = STORAGE_KEYS.instructorRoster, KEY_STUDENT = STORAGE_KEYS.progressStudent, MAX_FILES = 300, MAX_BYTES = 200000;
  let lastExport = null, notice = '';

  const safe = (fn, dflt) => { try { const v = fn(); return v === undefined ? dflt : v; } catch (e) { return dflt; } };
  const arr = (key) => safe(() => Storage.get(key, []), []);

  function collect() {
    const pay = safe(() => PayrollModule.getAll(), []), regular = pay.filter(p => p.type !== 'Supplementary'), runs = arr('uae_runs');
    const sum = (list, k) => list.reduce((a, p) => a + (Number(p[k]) || 0), 0);
    const counts = {
      employees: safe(() => EmployeeModule.getAll().length, 0), payrollRegular: regular.length, payrollProcessedOrPaid: pay.filter(p => p.status === 'Processed' || p.status === 'Paid').length,
      payrollArrears: pay.filter(p => p.type === 'Supplementary' && !p.kind).length, payrollBonus: pay.filter(p => p.kind === 'Bonus').length, payrollReimbursement: pay.filter(p => p.kind === 'Reimbursement').length,
      attendanceRecords: safe(() => AttendanceModule.getAll().length, 0), leaveRequests: safe(() => LeaveModule.getAll().length, 0), exits: safe(() => ExitModule.getAll().length, 0), settlements: safe(() => SettlementModule.getAll().length, 0),
      uaeRuns: runs.length, uaeRunsPastApproval: runs.filter(r => (r.stateIndex || 0) >= 9).length, uaeRunsClosed: runs.filter(r => r.closed).length, uaeLeave: arr('uae_leave').length, uaeExits: arr('uae_exits').length
    };
    return { counts, totals: { indiaGrossTotal: sum(regular, 'grossSalary'), indiaNetTotal: sum(regular, 'netSalary'), indiaTdsTotal: sum(regular, 'incomeTax') } };
  }
  const buildFile = (name, batch) => { const c = collect(); return Progress.build({ student: { name, batch }, counts: c.counts, totals: c.totals, appVersion: safe(() => (document.documentElement.getAttribute('data-app-version') || 'v26'), 'v26'), exportedAt: new Date().toISOString() }); };

  function download(filename, text, type) {
    if (typeof URL === 'undefined' || !URL.createObjectURL) return false;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); return true;
  }
  const roster = () => Storage.get(KEY_ROSTER, []);
  const saveRoster = (list) => Storage.set(KEY_ROSTER, list.slice(-MAX_FILES));

  /* texts: array of {name, text}; returns {added, rejected:[{name, reason}]} */
  function importTexts(items) {
    const list = roster(), rejected = []; let added = 0;
    items.forEach(it => {
      if (!it || typeof it.text !== 'string') { rejected.push({ name: (it && it.name) || '?', reason: 'could not be read' }); return; }
      if (it.text.length > MAX_BYTES) { rejected.push({ name: it.name, reason: 'file is larger than ' + Math.round(MAX_BYTES / 1000) + ' KB' }); return; }
      let obj; try { obj = JSON.parse(it.text); } catch (e) { rejected.push({ name: it.name, reason: 'not valid JSON' }); return; }
      const v = Progress.verify(obj); if (v.status === 'invalid' || v.status === 'unsupported-schema') { rejected.push({ name: it.name, reason: v.problems[0] }); return; }
      list.push(obj); added++;
    });
    saveRoster(list); return { added, rejected };
  }
  function importFiles(files) {
    const read = (f) => new Promise(res => { const r = new FileReader(); r.onload = () => res({ name: f.name, text: String(r.result) }); r.onerror = () => res({ name: f.name, text: null }); r.readAsText(f); });
    return Promise.all(Array.from(files).map(read)).then(items => importTexts(items));
  }

  const esc = (s) => Utils.escapeHtml(String(s));
  const INTEGRITY = { ok: 'OK', 'checksum-mismatch': 'Changed after export', inconsistent: 'Flags do not match counts' };

  function render() {
    const rootEl = document.getElementById('instructorRoot'); if (!rootEl) return;
    const me = Storage.get(KEY_STUDENT, { name: '', batch: '' }), agg = Progress.aggregate(roster()), mine = collect();
    const myMs = Progress.milestonesFor(mine.counts), myDone = myMs.filter(m => m.done).length;
    rootEl.innerHTML =
      '<div class="panel"><div class="panel-header"><h2>My progress file</h2></div>' +
      '<p class="muted-text">Your instructor asks for this file. It holds counts of what you have done in this browser and which milestones that completes. It does not contain employee names, salaries or any record details beyond three money totals.</p>' +
      '<div class="form-grid"><div class="form-field"><label for="pg_name">Your name</label><input type="text" id="pg_name" maxlength="60" value="' + esc(me.name) + '" /></div>' +
      '<div class="form-field"><label for="pg_batch">Batch / class</label><input type="text" id="pg_batch" maxlength="30" value="' + esc(me.batch) + '" /></div></div>' +
      '<button class="btn btn-primary" id="pg_exportBtn" type="button">Download progress file</button> <span class="field-error" id="pg_exportError" aria-live="polite"></span>' +
      '<p style="margin:12px 0 4px;"><strong>' + myDone + ' of ' + myMs.length + ' milestones</strong> done in this browser</p>' +
      '<progress max="' + myMs.length + '" value="' + myDone + '" aria-label="My milestones"></progress>' +
      '<ul id="pg_myMilestones" style="margin:8px 0 0 18px;">' + Progress.MILESTONES.map((m, i) => '<li>' + (myMs[i].done ? '✓' : '○') + ' <span class="muted-text">' + esc(m.area) + '</span> ' + esc(m.title) + '</li>').join('') + '</ul></div>' +
      '<div class="panel" style="margin-top:18px;"><div class="panel-header"><h2>Class roster (instructor)</h2></div>' +
      '<p class="muted-text">Choose the progress files your students sent. The latest file for each student and batch is shown. A file that was edited after export is still listed but flagged. The checksum only catches accidental or casual changes: a determined student can recompute it, so treat the roster as evidence of progress, not proof of authorship. Students who follow the same workbook will legitimately have the same figures.</p>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;"><label for="pg_files" class="btn btn-secondary" style="cursor:pointer;">Add progress files</label>' +
      '<input type="file" id="pg_files" accept=".json,application/json" multiple style="position:absolute;left:-9999px;" />' +
      '<button class="btn btn-secondary btn-sm" id="pg_csvBtn" type="button">Download roster CSV</button>' +
      '<button class="btn btn-secondary btn-sm" id="pg_clearBtn" type="button">Clear roster</button></div>' +
      '<p id="pg_notice" aria-live="polite">' + esc(notice) + '</p>' +
      (agg.count === 0 ? '<p class="muted-text" id="pg_empty">No progress files added yet.</p>' :
        '<p id="pg_summary"><strong>' + agg.count + '</strong> student(s) · class average <strong>' + agg.averagePct + '%</strong>' + (agg.flagged ? ' · <strong>' + agg.flagged + '</strong> file(s) flagged' : '') + (agg.duplicates ? ' · ' + agg.duplicates + ' older duplicate file(s) ignored' : '') + '</p>' +
        '<div class="table-wrap"><table class="data-table" id="pg_table"><thead><tr><th>Student</th><th>Batch</th><th>Exported</th><th>Progress</th><th>India payroll records</th><th>UAE runs</th><th>File check</th></tr></thead><tbody>' +
        agg.students.map(s => '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.batch || '—') + '</td><td>' + esc(s.exportedAt.slice(0, 10)) + '</td><td>' + s.done + '/' + s.total + ' (' + s.pct + '%)</td><td>' + s.counts.payrollRegular + '</td><td>' + s.counts.uaeRuns + '</td><td>' + (s.integrity === 'ok' ? 'OK' : '<strong>' + esc(INTEGRITY[s.integrity] || s.integrity) + '</strong>') + '</td></tr>').join('') +
        '</tbody></table></div>' +
        '<h3 style="margin:16px 0 6px;">Milestone completion</h3><div class="table-wrap"><table class="data-table" id="pg_milestones"><thead><tr><th>Area</th><th>Milestone</th><th>Done</th></tr></thead><tbody>' +
        agg.perMilestone.map(m => '<tr><td>' + esc(m.area) + '</td><td>' + esc(m.title) + '</td><td>' + m.done + ' of ' + m.total + '</td></tr>').join('') + '</tbody></table></div>') +
      '</div>';
    bind();
  }
  function bind() {
    const q = (id) => document.getElementById(id);
    q('pg_exportBtn').addEventListener('click', () => {
      const name = q('pg_name').value, batch = q('pg_batch').value, r = buildFile(name, batch);
      if (r.error) { q('pg_exportError').textContent = r.error; return; }
      q('pg_exportError').textContent = ''; Storage.set(KEY_STUDENT, { name: r.file.student.name, batch: r.file.student.batch }); lastExport = r.file;
      const fname = 'progress-' + r.file.student.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase() + '-' + r.file.exportedAt.slice(0, 10) + '.json';
      const ok = download(fname, JSON.stringify(r.file, null, 2)); Toast.show(ok ? 'Progress file downloaded' : 'Progress file prepared', 'success');
    });
    q('pg_files').addEventListener('change', (e) => { importFiles(e.target.files).then(r => { notice = r.added + ' file(s) added' + (r.rejected.length ? '; not added: ' + r.rejected.map(x => x.name + ' (' + x.reason + ')').join(', ') : ''); render(); }); });
    q('pg_csvBtn').addEventListener('click', () => { const csv = Progress.toCsv(Progress.aggregate(roster())); download('class-progress.csv', csv, 'text/csv'); });
    q('pg_clearBtn').addEventListener('click', () => { saveRoster([]); notice = 'Roster cleared'; render(); });
  }
  return { render, collect, buildFile, importTexts, importFiles, roster, lastExport: () => lastExport, _resetNotice() { notice = ''; } };
})();
