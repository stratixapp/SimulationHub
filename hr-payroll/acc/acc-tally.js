/* Dot Ecosystem Accounts Lab — "Tally check": the student passes the accounting entries for an HR/payroll task in REAL Tally (or any accounting package),
 * records the vouchers here, and this module checks the financial effect against a model solution derived from the app's own payroll run.
 * It never shows the answer first: the first attempts give hints only. Tally-style practice tool, not affiliated with Tally Solutions. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Acc = req ? require('./acc-engine.js') : root.AccEngine;
  const UaeEngine = req ? require('../uae/uae-engine.js') : root.UaeEngine;
  const { Money, D } = UaeEngine;
  const GROUPS = Acc.newBook().groups.map(g => g.name);
  const ROLE = { salaries: ['Salaries & Wages', 'Indirect Expenses'], overtime: ['Overtime', 'Indirect Expenses'], reimb: ['Staff Reimbursements', 'Indirect Expenses'], erGpssa: ['Employer GPSSA Contribution', 'Indirect Expenses'],
    gratExp: ['Gratuity Expense', 'Indirect Expenses'], salPay: ['Salary Payable', 'Current Liabilities'], gpssaPay: ['GPSSA Payable', 'Current Liabilities'], staffAdv: ['Staff Loans & Advances', 'Loans & Advances (Asset)'],
    otherDed: ['Other Deductions Payable', 'Current Liabilities'], gratProv: ['Provision for Gratuity', 'Provisions'], bank: ['Bank Account', 'Bank Accounts'] };
  const lastDay = (period) => period + '-' + String(D.daysInMonth(+period.slice(0, 4), +period.slice(5, 7))).padStart(2, '0');
  const addDays = (iso, n) => new Date(Math.round(D.parse(iso) / 86400000 + n) * 86400000).toISOString().slice(0, 10);
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);

  /* Figures a payroll clerk reads from the register: nothing here says how to account for them. */
  function payrollFacts(run) {
    const f = { period: run.period, employees: 0, salariesFils: 0, overtimeFils: 0, reimbFils: 0, employeeGpssaFils: 0, staffRecoveryFils: 0, otherDeductionsFils: 0, netFils: 0, employerGpssaFils: 0, governmentGpssaFils: 0 };
    Object.keys(run.results || {}).forEach(no => {
      if (!run.included || !run.included[no]) return; const r = run.results[no]; f.employees++; f.netFils += r.netFils;
      (r.lines || []).forEach(l => { if (l.type === 'earning') { if (l.category === 'overtime') f.overtimeFils += l.fils; else f.salariesFils += l.fils; }
        else if (l.type === 'reimbursement') f.reimbFils += l.fils;
        else if (l.type === 'deduction') { if (l.code === 'GPSSA_EMP') f.employeeGpssaFils += l.fils; else if (l.category === 'loan' || l.category === 'advance') f.staffRecoveryFils += l.fils; else f.otherDeductionsFils += l.fils; } });
      if (r.employer) { f.employerGpssaFils += r.employer.employerFils || 0; f.governmentGpssaFils += r.employer.governmentFils || 0; } });
    return f;
  }
  function gratuityAt(emp, date) {
    if (emp.category !== 'foreign-full-time' || emp.regime !== 'mainland-private' || !emp.joinDate || emp.joinDate > date) return 0;
    const g = UaeEngine.gratuity({ regime: emp.regime, workerCategory: emp.category, startDate: emp.joinDate, endDate: date, scenario: 'termination', basicMonthly: emp.basic }); return g.ok && g.eligible ? g.grossFils : 0;
  }
  function gratuityMovement(run, employees) {
    const from = run.period + '-01', prev = addDays(from, -1), end = lastDay(run.period); let close = 0, open = 0;
    (employees || []).forEach(e => { if (!run.included || !run.included[e.empNo]) return; close += gratuityAt(e, end); open += gratuityAt(e, prev); }); return { closeFils: close, openFils: open, movementFils: close - open };
  }
  const L = (role, side, fils) => ({ role, side, fils });
  const doc = (label, fils) => ({ label, fils });

  function tasks(run, employees) {
    if (!run || !run.results || !Object.keys(run.results).length) return [];
    const f = payrollFacts(run), end = lastDay(run.period), year = +run.period.slice(0, 4), remit = f.employeeGpssaFils + f.employerGpssaFils; const out = [];
    const accr = [L('salaries', 'Dr', f.salariesFils), L('overtime', 'Dr', f.overtimeFils), L('reimb', 'Dr', f.reimbFils), L('erGpssa', 'Dr', f.employerGpssaFils),
      L('salPay', 'Cr', f.netFils), L('gpssaPay', 'Cr', remit), L('staffAdv', 'Cr', f.staffRecoveryFils), L('otherDed', 'Cr', f.otherDeductionsFils)].filter(x => x.fils > 0);
    out.push({ id: 'accrual', year, period: run.period, title: 'Payroll for ' + run.period + ': record the cost of the month', applicable: true,
      brief: 'The payroll for ' + run.period + ' has been calculated but nothing has been paid yet. Pass the entry (or entries) that put the month\'s payroll into the books on ' + end + '. Use the figures in your payroll register.',
      documents: [doc('Basic salary and allowances (earnings, excluding overtime)', f.salariesFils), doc('Overtime', f.overtimeFils), doc('Reimbursements', f.reimbFils), doc('Employee pension (GPSSA) deducted from salaries', f.employeeGpssaFils), doc('Loan / advance recoveries deducted', f.staffRecoveryFils), doc('Other deductions', f.otherDeductionsFils), doc('Net pay to employees (WPS total)', f.netFils), doc('Employer GPSSA contribution (cash share)', f.employerGpssaFils), doc('Government GPSSA support (paid by the government)', f.governmentGpssaFils)].filter(d => d.fils > 0),
      model: [{ type: 'journal', date: end, lines: accr }] });
    out.push({ id: 'wps-payment', year, period: run.period, title: 'Salaries paid through WPS', applicable: f.netFils > 0,
      brief: 'The WPS file for ' + run.period + ' was accepted by the bank and the salaries have reached the employees\' accounts. Pass the entry for the payment.',
      documents: [doc('WPS file total (net pay)', f.netFils)], model: [{ type: 'payment', date: end, lines: [L('salPay', 'Dr', f.netFils), L('bank', 'Cr', f.netFils)] }] });
    out.push({ id: 'gpssa-remittance', year, period: run.period, title: 'Pension contribution paid to GPSSA', applicable: remit > 0,
      brief: 'The employer paid the month\'s GPSSA contribution through the bank. Pass the entry for the payment.',
      documents: [doc('Employee share collected from salaries', f.employeeGpssaFils), doc('Employer share', f.employerGpssaFils), doc('Government support (not paid by the employer)', f.governmentGpssaFils)].filter(d => d.fils > 0),
      model: [{ type: 'payment', date: end, lines: [L('gpssaPay', 'Dr', remit), L('bank', 'Cr', remit)] }] });
    const g = gratuityMovement(run, employees);
    out.push({ id: 'gratuity-provision', year, period: run.period, title: 'End-of-service (gratuity) provision for ' + run.period, applicable: g.movementFils !== 0,
      brief: 'Management provides for gratuity as if each eligible employee left on the last day of the month (accounting policy of this lab). Pass the entry for the month\'s movement in the provision.',
      documents: [doc('Gratuity liability at the end of the previous month', g.openFils), doc('Gratuity liability at the end of ' + run.period, g.closeFils)].filter(d => d.fils > 0),
      model: [{ type: 'journal', date: end, lines: g.movementFils > 0 ? [L('gratExp', 'Dr', g.movementFils), L('gratProv', 'Cr', g.movementFils)] : [L('gratProv', 'Dr', -g.movementFils), L('gratExp', 'Cr', -g.movementFils)] }] });
    return out;
  }

  /* ---- books from vouchers ---- */
  const classOf = (b, led) => Acc.isCashBank(b, led) ? 'Bank & Cash' : (led.special === 'pl' ? Acc.PL_LEDGER : Acc.primaryOf(b, led.group));
  function effects(b) { const m = {}; b.vouchers.forEach(v => v.lines.forEach(x => { const led = Acc.ledgerOf(b, x.ledger); const k = classOf(b, led); m[k] = (m[k] || 0) + (x.side === 'Dr' ? x.amountFils : -x.amountFils); })); Object.keys(m).forEach(k => { if (m[k] === 0) delete m[k]; }); return m; }
  /* Balance-sheet style classes are also compared account by account (net per ledger), so two different obligations cannot be merged into one ledger.
   * Expenses are compared in total only: combining overtime with salaries in one ledger is ordinary practice. */
  const TOTAL_ONLY = new Set(['Indirect Expenses', 'Direct Expenses', 'Purchase Accounts', 'Sales Accounts', 'Direct Incomes', 'Indirect Incomes']);
  function componentSets(b) {
    const net = {}; b.vouchers.forEach(v => v.lines.forEach(x => { net[x.ledger] = (net[x.ledger] || 0) + (x.side === 'Dr' ? x.amountFils : -x.amountFils); }));
    const out = {}; Object.keys(net).forEach(n => { if (net[n] === 0) return; const k = classOf(b, Acc.ledgerOf(b, n)); if (TOTAL_ONLY.has(k)) return; (out[k] = out[k] || []).push(net[n]); }); Object.keys(out).forEach(k => out[k].sort((a, c) => a - c)); return out;
  }
  function modelBook(task) {
    let b = Acc.newBook({ year: task.year }); const made = {};
    task.model.forEach(v => v.lines.forEach(x => { if (!made[x.role]) { const r = Acc.createLedger(b, { name: ROLE[x.role][0], group: ROLE[x.role][1] }); if (!r.ok) throw new Error('model ledger: ' + r.error); b = r.book; made[x.role] = true; } }));
    task.model.forEach(v => { const r = Acc.postVoucher(b, { type: v.type, date: v.date, narration: 'Model', lines: v.lines.map(x => ({ ledger: ROLE[x.role][0], side: x.side, aed: x.fils / 100 })) }); if (!r.ok) throw new Error('model voucher: ' + r.code + ' ' + r.error); b = r.book; });
    return b;
  }
  function studentBook(task, attempt) {
    let b = Acc.newBook({ year: task.year }); const errors = [], groupOf = {}; const gset = new Set(GROUPS.map(x => x.toLowerCase()));
    (attempt.vouchers || []).forEach((v, vi) => (v.lines || []).forEach((x, li) => { const name = String(x.ledger || '').trim(); const grp = GROUPS.find(g => g.toLowerCase() === String(x.group || '').toLowerCase());
      if (!name) { errors.push({ voucher: vi, code: 'LEDGER_REQUIRED', msg: 'Voucher ' + (vi + 1) + ', line ' + (li + 1) + ': enter the ledger name', hint: 'Use the ledger names you created in Tally.' }); return; }
      const low = name.toLowerCase(); if (low === 'cash' || low === Acc.PL_LEDGER.toLowerCase()) { groupOf[low] = low === 'cash' ? 'Cash-in-hand' : null; return; }
      if (!grp) { errors.push({ voucher: vi, code: 'GROUP_REQUIRED', msg: 'Voucher ' + (vi + 1) + ', line ' + (li + 1) + ': choose the Tally group of "' + name + '"', hint: 'The group decides how the ledger appears in the reports.' }); return; }
      if (groupOf[low] && groupOf[low] !== grp) errors.push({ voucher: vi, code: 'LEDGER_GROUP_CONFLICT', msg: 'Ledger "' + name + '" was given two different groups (' + groupOf[low] + ' and ' + grp + ')', hint: 'A ledger belongs to one group only.' }); else groupOf[low] = grp; }));
    if (errors.length) return { errors, book: null };
    Object.keys(groupOf).forEach(low => { if (low === 'cash' || low === Acc.PL_LEDGER.toLowerCase()) return; const name = (attempt.vouchers.flatMap(v => v.lines).find(x => String(x.ledger).trim().toLowerCase() === low)).ledger.trim(); const r = Acc.createLedger(b, { name, group: groupOf[low] }); if (!r.ok) errors.push({ voucher: -1, code: r.code, msg: r.error, hint: r.hint }); else b = r.book; });
    (attempt.vouchers || []).forEach((v, vi) => { if (errors.length) return; const r = Acc.postVoucher(b, { type: v.type, date: v.date, narration: v.narration, lines: v.lines.map(x => ({ ledger: String(x.ledger).trim(), side: x.side, aed: x.aed })) }); if (!r.ok) (r.errors && r.errors.length ? r.errors : [{ code: r.code, msg: r.error, hint: r.hint }]).forEach(e => errors.push({ voucher: vi, code: e.code, msg: 'Voucher ' + (vi + 1) + ' (' + (Acc.VOUCHER_TYPES[v.type] || { label: v.type }).label + '): ' + e.msg, hint: e.hint || '' })); else b = r.book; });
    return { errors, book: errors.length ? null : b };
  }
  const HINTS = {
    'Indirect Expenses': 'The costs recognised for the month are different from what the register supports. Which register figures are a cost to the employer, and which are only amounts withheld from employees or paid by someone else?',
    'Direct Expenses': 'Direct Expenses is not expected to move in this task: payroll of an office is normally an indirect cost.',
    'Current Liabilities': 'The amounts still owed at the end of the entry are different. Think about who is owed what: employees, the pension authority, anyone else?',
    'Bank & Cash': 'Money should leave the bank only when it is actually paid. Check the amount and the direction of the bank line.',
    'Current Assets': 'Recoveries of loans or advances from employees reduce an asset (what employees owe the company); look at which account type that is.',
    '_extra': 'This type of account is not expected to move in this task. Check the group you chose for that ledger.',
    '_missing': 'Something expected in this task has not been recorded yet.' };
  function checkAttempt(task, attempt, opts) {
    opts = opts || {}; if (!attempt || !(attempt.vouchers || []).length) return { status: 'empty', groups: [], voucherErrors: [], message: 'Enter at least one voucher.' };
    const sb = studentBook(task, attempt); if (sb.errors.length) return { status: 'invalid', groups: [], voucherErrors: sb.errors, message: 'Fix the entries first; the check compares only valid vouchers.' };
    const m = effects(modelBook(task)), s = effects(sb.book); const keys = Array.from(new Set(Object.keys(m).concat(Object.keys(s)))).sort(); const groups = [];
    keys.forEach(k => { const exp = m[k] || 0, got = s[k] || 0; const status = exp === got ? 'match' : (!(k in m) ? 'extra' : (!(k in s) ? 'missing' : 'differs'));
      const row = { group: k, status }; if (status !== 'match') row.hint = status === 'extra' ? HINTS._extra : (status === 'missing' ? HINTS._missing + ' ' + (HINTS[k] || '') : (HINTS[k] || 'The total effect on this group differs.'));
      if (opts.reveal) { row.expectedFils = exp; row.yourFils = got; row.expectedSide = exp >= 0 ? 'Dr' : 'Cr'; row.yourSide = got >= 0 ? 'Dr' : 'Cr'; } groups.push(row); });
    const cm = componentSets(modelBook(task)), cs = componentSets(sb.book); const ck = Array.from(new Set(Object.keys(cm).concat(Object.keys(cs)))).sort(); const compRows = [];
    ck.forEach(k => { const a = JSON.stringify(cm[k] || []), c = JSON.stringify(cs[k] || []); if (a !== c) { const row = { group: k, hint: 'The group total may be right, but the accounts inside it are not: the register shows separate amounts owed or recovered. Is each one in its own ledger?' }; if (opts.reveal) { row.expected = (cm[k] || []).slice(); row.yours = (cs[k] || []).slice(); } compRows.push(row); } });
    const pass = groups.every(g => g.status === 'match') && compRows.length === 0;
    return { status: pass ? 'pass' : 'differs', groups, components: compRows, voucherErrors: [], warnings: [], message: pass ? 'The financial effect matches the model solution.' : (groups.every(g => g.status === 'match') ? 'The totals match, but the accounts inside some groups do not.' : 'Some account groups do not match yet.'), balanced: true };
  }
  function answerKey(task) { return task.model.map(v => ({ type: v.type, date: v.date, lines: v.lines.map(x => ({ ledger: ROLE[x.role][0], group: ROLE[x.role][1], side: x.side, fils: x.fils })) })); }
  const api = { componentSets, GROUPS, ROLE, lastDay, payrollFacts, gratuityAt, gratuityMovement, tasks, effects, modelBook, studentBook, checkAttempt, answerKey };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AccTally = api;
})(typeof window !== 'undefined' ? window : globalThis);
