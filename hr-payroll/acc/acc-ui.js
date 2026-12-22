/* Dot Ecosystem Accounts Lab — "Tally Check" tab for the UAE Payroll Lab. The student does the accounting work in REAL Tally, then records the vouchers here;
 * the app compares the financial effect with a model solution built from the student's own payroll run. Hints first; figures only after 3 tries. */
(function (root) {
  'use strict';
  const T = () => root.AccTally, Acc = () => root.AccEngine; const esc = (s) => Utils.escapeHtml(s === undefined || s === null ? '' : String(s));
  const KEY = 'uae_tally'; const money = (f) => (f / 100).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const TYPES = [['journal', 'Journal (F7)'], ['payment', 'Payment (F5)'], ['receipt', 'Receipt (F6)'], ['contra', 'Contra (F4)'], ['sales', 'Sales (F8)'], ['purchase', 'Purchase (F9)'], ['creditNote', 'Credit Note'], ['debitNote', 'Debit Note']];
  const newLine = () => ({ ledger: '', group: '', side: 'Dr', aed: '' });
  const newVoucher = (date) => ({ type: 'journal', date: date || '', narration: '', lines: [newLine(), newLine()] });
  let st = { runId: '', taskId: '', vouchers: [newVoucher()], result: null, reveal: false, msg: '' };
  const store = () => Storage.get(KEY, {}); const keyOf = (ctx) => ctx.user + '|' + st.runId + '|' + st.taskId;
  const rec = (ctx) => store()[keyOf(ctx)] || { attempts: 0, failed: 0, passed: false };
  function eligibleRuns(ctx) { return (ctx.runs || []).filter(r => r.results && Object.keys(r.results).length && Object.keys(r.results).some(n => r.included && r.included[n] && r.results[n].stage && r.results[n].stage !== 'earnings')).sort((a, b) => b.period.localeCompare(a.period)); }
  const run = (ctx) => (ctx.runs || []).find(r => r.id === st.runId) || null;
  const taskList = (ctx) => { const r = run(ctx); return r ? T().tasks(r, ctx.emps) : []; };
  const task = (ctx) => taskList(ctx).find(x => x.id === st.taskId) || null;
  function ensure(ctx) { const rs = eligibleRuns(ctx); if (!rs.find(r => r.id === st.runId)) { st.runId = rs.length ? rs[0].id : ''; st.taskId = ''; st.result = null; } const ts = taskList(ctx); if (!ts.find(x => x.id === st.taskId)) { st.taskId = ts.length ? ts[0].id : ''; loadAttempt(ctx); } }
  function loadAttempt(ctx) { const r = rec(ctx); const tk = task(ctx); st.vouchers = r.vouchers && r.vouchers.length ? JSON.parse(JSON.stringify(r.vouchers)) : [newVoucher(tk ? T().lastDay(tk.period) : '')]; st.result = null; st.reveal = false; st.msg = ''; }
  function sync(rootEl) { rootEl.querySelectorAll('[data-tc]').forEach(el => { const m = /^v(\d+)\.(?:l(\d+)\.)?(\w+)$/.exec(el.getAttribute('data-tc')); if (!m) return; const v = st.vouchers[+m[1]]; if (!v) return; if (m[2] !== undefined) { const l = v.lines[+m[2]]; if (l) l[m[3]] = el.value; } else v[m[3]] = el.value; }); }

  function html(ctx) {
    ensure(ctx); const rs = eligibleRuns(ctx);
    const head = '<div class="panel ds-notice"><strong>Tally Check</strong><p class="muted-text">Do the accounting work in <strong>real Tally</strong> (or any accounting package): create the ledgers, pass the vouchers. Then record the vouchers you passed here. This tab checks the <em>financial effect</em>, not your ledger names, and it gives <strong>hints first</strong>, not the answer. The figures you need are in your own payroll run. Training tool, not affiliated with Tally Solutions.</p></div>';
    if (!rs.length) return head + '<div class="panel"><div class="empty-state"><p>No payroll run has reached <strong>Calculate Deductions</strong> yet. Open Payroll Runs, create a run and advance it, then come back.</p></div></div>';
    const tk = task(ctx), tl = taskList(ctx); if (!tk) return head;
    const r = rec(ctx);
    const sel = '<div class="panel"><h2>Task</h2><div class="form-grid"><div class="form-field"><label for="tc_run">Payroll run</label><select id="tc_run" data-tcsel="run">' + rs.map(x => '<option value="' + esc(x.id) + '"' + (x.id === st.runId ? ' selected' : '') + '>' + esc(x.period + ' · ' + x.status) + '</option>').join('') + '</select></div>' +
      '<div class="form-field"><label for="tc_task">Accounting task</label><select id="tc_task" data-tcsel="task">' + tl.map(x => '<option value="' + x.id + '"' + (x.id === st.taskId ? ' selected' : '') + (x.applicable ? '' : ' disabled') + '>' + esc(x.title + (x.applicable ? '' : ' (nothing to record)')) + '</option>').join('') + '</select></div></div>' +
      '<p><strong>' + esc(tk.title) + '</strong></p><p>' + esc(tk.brief) + '</p>' +
      (tk.applicable ? '<h3>Figures from your payroll run</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>Figure</th><th>AED</th></tr></thead><tbody>' + tk.documents.map(d => '<tr><td>' + esc(d.label) + '</td><td>' + money(d.fils) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted-text">This run has nothing to record for this task.</p>') +
      '<p class="muted-text">Attempts: ' + r.attempts + (r.passed ? ' · <strong>Passed</strong>' : '') + '</p></div>';
    if (!tk.applicable) return head + sel;
    const vch = st.vouchers.map((v, i) => '<div class="panel"><h3>Voucher ' + (i + 1) + '</h3><div class="form-grid">' +
      '<div class="form-field"><label for="tc_v' + i + '_type">Voucher type</label><select id="tc_v' + i + '_type" data-tc="v' + i + '.type">' + TYPES.map(t => '<option value="' + t[0] + '"' + (t[0] === v.type ? ' selected' : '') + '>' + t[1] + '</option>').join('') + '</select></div>' +
      '<div class="form-field"><label for="tc_v' + i + '_date">Date</label><input type="date" id="tc_v' + i + '_date" data-tc="v' + i + '.date" value="' + esc(v.date) + '" /></div>' +
      '<div class="form-field"><label for="tc_v' + i + '_narr">Narration</label><input id="tc_v' + i + '_narr" data-tc="v' + i + '.narration" value="' + esc(v.narration) + '" /></div></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Ledger name (as in Tally)</th><th>Tally group</th><th>Dr / Cr</th><th>Amount (AED)</th><th></th></tr></thead><tbody>' +
      v.lines.map((l, j) => '<tr><td><input id="tc_v' + i + '_l' + j + '_ledger" aria-label="Ledger name, voucher ' + (i + 1) + ' line ' + (j + 1) + '" data-tc="v' + i + '.l' + j + '.ledger" value="' + esc(l.ledger) + '" /></td>' +
        '<td><select id="tc_v' + i + '_l' + j + '_group" aria-label="Tally group, voucher ' + (i + 1) + ' line ' + (j + 1) + '" data-tc="v' + i + '.l' + j + '.group"><option value="">(choose group)</option>' + T().GROUPS.map(g => '<option value="' + esc(g) + '"' + (g === l.group ? ' selected' : '') + '>' + esc(g) + '</option>').join('') + '</select></td>' +
        '<td><select id="tc_v' + i + '_l' + j + '_side" aria-label="Debit or credit, voucher ' + (i + 1) + ' line ' + (j + 1) + '" data-tc="v' + i + '.l' + j + '.side"><option value="Dr"' + (l.side === 'Dr' ? ' selected' : '') + '>Dr</option><option value="Cr"' + (l.side === 'Cr' ? ' selected' : '') + '>Cr</option></select></td>' +
        '<td><input id="tc_v' + i + '_l' + j + '_aed" inputmode="decimal" aria-label="Amount in AED, voucher ' + (i + 1) + ' line ' + (j + 1) + '" data-tc="v' + i + '.l' + j + '.aed" value="' + esc(l.aed) + '" /></td>' +
        '<td><button type="button" class="btn btn-ghost" data-uae-action="tc-del-line" data-v="' + i + '" data-l="' + j + '" aria-label="Remove line ' + (j + 1) + ' of voucher ' + (i + 1) + '">Remove</button></td></tr>').join('') + '</tbody></table></div>' +
      '<button type="button" class="btn btn-ghost" data-uae-action="tc-add-line" data-v="' + i + '">Add line</button> ' + (st.vouchers.length > 1 ? '<button type="button" class="btn btn-ghost" data-uae-action="tc-del-voucher" data-v="' + i + '">Remove voucher</button>' : '') + '</div>').join('');
    const btns = '<div class="panel"><button type="button" class="btn btn-ghost" data-uae-action="tc-add-voucher">Add another voucher</button> <button type="button" class="btn btn-primary" data-uae-action="tc-check">Check my entries</button> <button type="button" class="btn btn-ghost" data-uae-action="tc-clear">Clear</button></div>';
    return head + sel + vch + btns + resultHtml(ctx, tk, r);
  }
  function resultHtml(ctx, tk, r) {
    let out = ''; const res = st.result;
    const canReveal = ctx.role === 'admin' || (r.failed >= 3 && !r.passed) || r.passed;
    if (res) {
      const cls = res.status === 'pass' ? 'ds-notice' : 'field-error';
      out += '<div class="panel" id="tcResult" role="status"><h2>Result: ' + esc({ pass: 'Matches the model', differs: 'Not matching yet', invalid: 'Entries need fixing', empty: 'Nothing to check' }[res.status]) + '</h2><p class="' + cls + '">' + esc(res.message) + '</p>';
      if (res.voucherErrors && res.voucherErrors.length) out += '<ul>' + res.voucherErrors.map(e => '<li><strong>' + esc(e.msg) + '</strong>' + (e.hint ? '<br><span class="muted-text">Hint: ' + esc(e.hint) + '</span>' : '') + '</li>').join('') + '</ul>';
      if (res.groups && res.groups.length) out += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Account type</th><th>Result</th><th>Hint</th>' + (st.reveal ? '<th>Expected</th><th>Yours</th>' : '') + '</tr></thead><tbody>' + res.groups.map(g => '<tr><td>' + esc(g.group) + '</td><td>' + esc({ match: '✓ matches', differs: '✗ differs', extra: '✗ not expected here', missing: '✗ nothing recorded' }[g.status]) + '</td><td>' + esc(g.hint || '') + '</td>' + (st.reveal ? '<td>' + (g.expectedFils !== undefined ? money(Math.abs(g.expectedFils)) + ' ' + g.expectedSide : '') + '</td><td>' + (g.yourFils !== undefined ? money(Math.abs(g.yourFils)) + ' ' + g.yourSide : '') + '</td>' : '') + '</tr>').join('') + '</tbody></table></div>';
      if (res.components && res.components.length) out += '<ul>' + res.components.map(c => '<li><strong>' + esc(c.group) + ':</strong> ' + esc(c.hint) + (c.expected ? '<br>Expected balances: ' + esc(c.expected.map(x => money(Math.abs(x)) + (x >= 0 ? ' Dr' : ' Cr')).join(', ')) + ' · yours: ' + esc(c.yours.map(x => money(Math.abs(x)) + (x >= 0 ? ' Dr' : ' Cr')).join(', ')) : '') + '</li>').join('') + '</ul>';
      if (res.status === 'differs' || res.status === 'invalid') out += '<p class="muted-text">Failed checks so far: ' + r.failed + (canReveal ? '' : ' · the figures unlock after 3 failed checks') + '</p>' + (canReveal && !st.reveal && res.status === 'differs' ? '<button type="button" class="btn btn-ghost" data-uae-action="tc-reveal">Show expected figures</button>' : '');
      out += '</div>';
    }
    if (ctx.role === 'admin' || r.passed) out += '<div class="panel" id="tcKey"><h2>Model solution ' + (ctx.role === 'admin' ? '(instructor)' : '(unlocked: you passed)') + '</h2>' + T().answerKey(tk).map(v => '<p><strong>' + esc((TYPES.find(t => t[0] === v.type) || [0, v.type])[1]) + '</strong> · ' + esc(v.date) + '</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Ledger</th><th>Group</th><th>Dr / Cr</th><th>AED</th></tr></thead><tbody>' + v.lines.map(x => '<tr><td>' + esc(x.ledger) + '</td><td>' + esc(x.group) + '</td><td>' + x.side + '</td><td>' + money(x.fils) + '</td></tr>').join('') + '</tbody></table></div>').join('') + '</div>';
    return out;
  }
  function change(ev, ctx) {
    const sel = ev.target.getAttribute && ev.target.getAttribute('data-tcsel'); if (sel) { if (sel === 'run') { st.runId = ev.target.value; st.taskId = ''; } else { st.taskId = ev.target.value; loadAttempt(ctx); } ctx.redraw(); return true; }
    if (ev.target.getAttribute && ev.target.getAttribute('data-tc')) { sync(document.getElementById('uaeRoot')); return true; } return false;
  }
  function click(a, b, ctx) {
    if (a.indexOf('tc-') !== 0) return false; const rootEl = document.getElementById('uaeRoot'); sync(rootEl); const i = +b.getAttribute('data-v'), j = +b.getAttribute('data-l'); const tk = task(ctx);
    if (a === 'tc-add-line') { st.vouchers[i].lines.push(newLine()); ctx.redraw(); return true; }
    if (a === 'tc-del-line') { if (st.vouchers[i].lines.length > 2) st.vouchers[i].lines.splice(j, 1); else Toast.show('A voucher needs at least two lines.', 'error'); ctx.redraw(); return true; }
    if (a === 'tc-add-voucher') { st.vouchers.push(newVoucher(tk ? T().lastDay(tk.period) : '')); ctx.redraw(); return true; }
    if (a === 'tc-del-voucher') { st.vouchers.splice(i, 1); if (!st.vouchers.length) st.vouchers.push(newVoucher(tk ? T().lastDay(tk.period) : '')); ctx.redraw(); return true; }
    if (a === 'tc-clear') { st.vouchers = [newVoucher(tk ? T().lastDay(tk.period) : '')]; st.result = null; st.reveal = false; ctx.redraw(); return true; }
    if (a === 'tc-reveal') { st.reveal = true; st.result = T().checkAttempt(tk, { vouchers: st.vouchers }, { reveal: true }); ctx.redraw(); return true; }
    if (a === 'tc-check') {
      const attempt = { vouchers: st.vouchers.map(v => ({ type: v.type, date: v.date, narration: v.narration, lines: v.lines.filter(l => l.ledger.trim() || l.aed.toString().trim()).map(l => ({ ledger: l.ledger, group: l.group, side: l.side, aed: l.aed })) })) };
      const res = T().checkAttempt(tk, attempt, { reveal: false }); st.result = res; st.reveal = false; const all = store(), k = keyOf(ctx); const r = all[k] || { attempts: 0, failed: 0, passed: false };
      if (res.status !== 'empty') { r.attempts += 1; if (res.status === 'pass') r.passed = true; else r.failed += 1; r.lastStatus = res.status; r.vouchers = JSON.parse(JSON.stringify(st.vouchers)); r.at = new Date().toISOString(); all[k] = r; Storage.set(KEY, all); }
      ctx.redraw(); return true;
    }
    return false;
  }
  root.AccTallyUI = { html, click, change, _state: () => st, _reset: () => { st = { runId: '', taskId: '', vouchers: [newVoucher()], result: null, reveal: false, msg: '' }; } };
})(typeof window !== 'undefined' ? window : globalThis);
