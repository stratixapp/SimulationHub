/* Dot Ecosystem UAE salary structure + monthly resolution. Pure (no DOM/storage). Money = integer fils.
 * TRAINING / SIMULATED. Pro-rata method is a POLICY choice (not statutory) and is configurable. */
(function (root) {
  'use strict';
  const Engine = (typeof require === 'function' && typeof module === 'object') ? require('./uae-engine.js') : root.UaeEngine;
  const { Money, D } = Engine;
  const Wps = (typeof require === 'function' && typeof module === 'object') ? require('./uae-wps-timing.js') : root.UaeWpsTiming;
  const EARN_CATS = { basic: 'Basic salary', allowance: 'Fixed allowance', variable: 'Variable allowance', commission: 'Commission / incentive', overtime: 'Overtime earnings', reimbursement: 'Approved reimbursement', arrears: 'Arrears / retroactive adjustment', other: 'Other earning' };
  const DED_CATS = { advance: 'Salary advance', loan: 'Loan repayment', overpayment: 'Recovery of overpayment', violation: 'Disciplinary deduction', court: 'Court-ordered debt', damage: 'Damage recovery', pension: 'Repayment of pension / insurance contributions', 'unpaid-leave': 'Unpaid leave adjustment', other: 'Other approved deduction' };
  const ISO = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const dayNum = (iso) => Math.round(D.parse(iso) / 86400000);
  const overlapDays = (aFrom, aTo, bFrom, bTo) => { const s = Math.max(dayNum(aFrom), dayNum(bFrom)), e = Math.min(dayNum(aTo || '9999-12-31'), dayNum(bTo || '9999-12-31')); return Math.max(0, e - s + 1); };

  function validateComponent(c, siblings) {
    const e = {}; const P = D.parse;
    if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(c.code || '')) e.code = 'Code: 2–20 chars, A–Z 0–9 _, starting with a letter';
    if (!c.description || !c.description.trim()) e.description = 'Description required';
    if (!['earning', 'deduction'].includes(c.type)) e.type = 'Choose earning or deduction';
    else if (c.type === 'earning' && !EARN_CATS[c.category]) e.category = 'Invalid earning category';
    else if (c.type === 'deduction' && !DED_CATS[c.category]) e.category = 'Invalid deduction category';
    if (!['fixed', 'pct-of-basic'].includes(c.calc)) e.calc = 'Choose fixed or % of basic';
    else if (c.calc === 'fixed' && !(typeof c.amount === 'number' && c.amount > 0 && c.amount <= 10000000)) e.amount = 'Amount must be > 0 AED';
    else if (c.calc === 'pct-of-basic' && !(typeof c.pct === 'number' && c.pct > 0 && c.pct <= 100)) e.pct = 'Percentage must be >0 and ≤100';
    if (!['monthly', 'per-period'].includes(c.frequency)) e.frequency = 'Choose monthly or per-period';
    if (P(c.effectiveFrom) === null) e.effectiveFrom = 'Valid date required';
    if (c.effectiveTo && P(c.effectiveTo) === null) e.effectiveTo = 'Valid date or empty';
    else if (c.effectiveTo && !e.effectiveFrom && P(c.effectiveTo) < P(c.effectiveFrom)) e.effectiveTo = 'Effective-to is before effective-from';
    if ((c.gratuityBase || c.overtimeBase) && !(c.type === 'earning' && c.category === 'basic'))
      e.legalBase = 'Only the basic-salary component may be flagged as a gratuity/overtime base (Decree-Law 33/2021 Arts. 19, 51); other bases are unverified';
    if (c.type === 'deduction' && c.category === 'loan' && !c.consentOnFile) e.consentOnFile = 'Loans need the worker\'s written consent on file (Art. 25(1)(a))';
    if (c.type === 'earning' && c.category === 'basic' && c.calc !== 'fixed') e.calc = 'Basic must be a fixed amount';
    if (!e.code && !e.effectiveFrom && !e.effectiveTo) {
      const clash = (siblings || []).find(s => s.id !== c.id && s.code === c.code && s.status !== 'Rejected' && s.frequency === 'monthly' && c.frequency === 'monthly' &&
        overlapDays(s.effectiveFrom, s.effectiveTo, c.effectiveFrom, c.effectiveTo) > 0);
      if (clash) e.effectiveFrom = 'Overlaps another version of ' + c.code + ' (' + clash.effectiveFrom + ' → ' + (clash.effectiveTo || 'open') + ')';
    }
    return e;
  }
  /* Approval workflow (maker-checker). Approved versions are immutable; end-dating is a logged action. */
  const hist = (c, by, action, note) => { c.history = (c.history || []).concat([{ at: new Date().toISOString(), by, action, note: note || '' }]); return c; };
  function create(c, by) { const x = Object.assign({}, c, { createdBy: by, status: c.approvalRequired ? 'Draft' : 'Approved' }); hist(x, by, 'Created'); if (!c.approvalRequired) hist(x, by, 'Auto-approved', 'approval not required for this component'); return x; }
  function submit(c, by) { if (c.status !== 'Draft') return { ok: false, error: 'Only Draft can be submitted' }; const x = Object.assign({}, c, { status: 'Pending Approval' }); return { ok: true, comp: hist(x, by, 'Submitted') }; }
  function approve(c, by) { if (c.status !== 'Pending Approval') return { ok: false, error: 'Not pending approval' }; if (by === c.createdBy) return { ok: false, error: 'Maker-checker: the creator cannot approve their own component' };
    const x = Object.assign({}, c, { status: 'Approved', approvedBy: by }); return { ok: true, comp: hist(x, by, 'Approved') }; }
  function reject(c, by, reason) { if (c.status !== 'Pending Approval') return { ok: false, error: 'Not pending approval' }; if (!reason || !reason.trim()) return { ok: false, error: 'A rejection reason is required' };
    return { ok: true, comp: hist(Object.assign({}, c, { status: 'Rejected' }), by, 'Rejected', reason) }; }
  function endDate(c, by, iso) { if (c.status !== 'Approved') return { ok: false, error: 'Only Approved components can be end-dated' }; if (D.parse(iso) === null || D.parse(iso) < D.parse(c.effectiveFrom)) return { ok: false, error: 'Invalid end date' };
    if (c.effectiveTo && D.parse(iso) > D.parse(c.effectiveTo)) return { ok: false, error: 'Cannot extend an approved version; create a new one' };
    return { ok: true, comp: hist(Object.assign({}, c, { effectiveTo: iso }), by, 'End-dated', 'to ' + iso) }; }
  const canEdit = (c) => c.status === 'Draft' || c.status === 'Rejected';

  /* Art. 25 deduction limits. wage = monthly cash wage (fixed earnings that affect gross). Percent limits are of that wage. */
  function checkDeductionLimits(wageFils, deds) {
    const out = []; const total = deds.reduce((a, d) => a + d.fils, 0); const by = (cat) => deds.filter(d => d.category === cat).reduce((a, d) => a + d.fils, 0);
    const lim = (cat, pctNum, pctDen, label) => { const cap = Math.floor(wageFils * pctNum / pctDen); if (by(cat) > cap) out.push({ code: 'DEDUCTION_LIMIT_' + cat.toUpperCase(), msg: label + ' ' + Money.fmt(by(cat)) + ' exceeds ' + Money.fmt(cap) }); };
    lim('overpayment', 20, 100, 'Overpayment recovery (max 20% of wage, Art. 25(1)(b))'); lim('violation', 5, 100, 'Disciplinary deductions (max 5%, Art. 25(1)(f))');
    lim('court', 25, 100, 'Court-ordered debts (max 25%, Art. 25(1)(g); alimony may exceed)'); lim('damage', 5, 30, 'Damage recovery (max 5 days wage/month, Art. 25(1)(h); day = wage/30 assumed)');
    if (total > Math.floor(wageFils / 2)) out.push({ code: 'DEDUCTION_LIMIT_TOTAL', msg: 'Total deductions ' + Money.fmt(total) + ' exceed 50% of wage ' + Money.fmt(Math.floor(wageFils / 2)) + ' (Art. 25(2))' });
    return out;
  }

  /* Resolve one employee's month. opts: {proRataBasis:'calendar'|'30-day', unpaidLeaveDays:number}. */
  function resolveMonth(emp, comps, year, month, opts) {
    opts = opts || {}; const basis = opts.proRataBasis || 'calendar';
    const dim = D.daysInMonth(year, month), mFrom = ISO(year, month, 1), mTo = ISO(year, month, dim);
    const divisor = basis === '30-day' ? 30 : dim; const exceptions = [], warnings = [], lines = [];
    const wFrom = emp.joinDate, wTo = emp.lastWorkingDay || emp.contractEnd;
    const empDays = overlapDays(mFrom, mTo, wFrom, wTo);
    const base = { period: year + '-' + String(month).padStart(2, '0'), basis, divisor, employmentDaysInMonth: empDays };
    if (empDays === 0) { exceptions.push({ code: 'NOT_EMPLOYED_IN_PERIOD', msg: 'No employment days in this period' }); return Object.assign(base, { lines, grossFils: 0, deductionsFils: 0, netFils: 0, exceptions, warnings }); }
    const all = (comps || []).filter(c => c.status !== 'Rejected');
    all.filter(c => c.status === 'Draft' || c.status === 'Pending Approval').forEach(c => { if (overlapDays(mFrom, mTo, c.effectiveFrom, c.effectiveTo) > 0) warnings.push('PENDING_COMPONENT: ' + c.code + ' (' + c.status + ') is NOT included until approved'); });
    let active = all.filter(c => c.status === 'Approved');
    // implicit fixed pay from Employee Master only for codes with no explicit component at all
    const implicit = [['BASIC', 'Basic salary', 'basic', emp.basic], ['HOUSING', 'Housing allowance', 'allowance', emp.housing], ['TRANSPORT', 'Transport allowance', 'allowance', emp.transport], ['OTHER_FIXED', 'Other fixed allowances', 'allowance', emp.otherFixed]]
      .filter(([code, , , amt]) => amt > 0 && !all.some(c => c.code === code))
      .map(([code, description, category, amount]) => ({ id: 'implicit-' + code, code, description, type: 'earning', category, calc: 'fixed', amount, frequency: 'monthly', effectiveFrom: wFrom, effectiveTo: null, affectsGross: true, gratuityBase: code === 'BASIC', overtimeBase: code === 'BASIC', status: 'Approved', source: 'Employee Master' }));
    active = active.concat(implicit);
    const monthlyAmt = (c, activeDays) => { const d = Math.min(activeDays, divisor); return Money.divRound(Money.toFils(c.amount) * d, divisor); };
    const segs = (c) => { // monthly segments of one component clipped to month and employment
      const f = D.parse(c.effectiveFrom) > D.parse(wFrom) ? c.effectiveFrom : wFrom; const t0 = c.effectiveTo || '9999-12-31'; const t = D.parse(t0) < D.parse(wTo) ? t0 : wTo;
      return overlapDays(mFrom, mTo, f, t); };
    const line = (c, fils, inputs, formula, explanation) => lines.push({ code: c.code, description: c.description, type: c.type, category: c.category, frequency: c.frequency, affectsGross: c.type === 'earning' ? c.affectsGross !== false && c.category !== 'reimbursement' : false, source: c.source || 'Salary Structure', fils, inputs, formula, rounding: 'half-up to 1 fils', explanation });
    let basicFils = 0;
    const fixedFirst = active.filter(c => c.calc === 'fixed' && c.type === 'earning' && c.frequency === 'monthly').sort((a, b) => (a.category === 'basic' ? -1 : 1) - (b.category === 'basic' ? -1 : 1));
    fixedFirst.forEach(c => { const days = segs(c); if (!days) return; const f = monthlyAmt(c, days);
      line(c, f, { monthlyAmountAed: c.amount, activeDays: days, divisor }, 'amount × min(activeDays, ' + divisor + ') / ' + divisor, Money.fmt(Money.toFils(c.amount)) + ' × ' + Math.min(days, divisor) + '/' + divisor + ' days (' + basis + ' basis)');
      if (c.category === 'basic') basicFils += f; });
    active.filter(c => !(c.calc === 'fixed' && c.type === 'earning' && c.frequency === 'monthly')).forEach(c => {
      if (c.frequency === 'per-period') { if (!(D.parse(c.effectiveFrom) >= D.parse(mFrom) && D.parse(c.effectiveFrom) <= D.parse(mTo))) return; }
      else if (!segs(c)) return;
      let f, inputs, formula, expl;
      if (c.calc === 'pct-of-basic') { const bp = Math.round(c.pct * 100); f = Money.divRound(basicFils * bp, 10000); inputs = { pct: c.pct, basicLineFils: basicFils }; formula = 'basic (this period, after pro-rata) × pct / 100'; expl = c.pct + '% of ' + Money.fmt(basicFils); }
      else if (c.frequency === 'per-period') { f = Money.toFils(c.amount); inputs = { amountAed: c.amount }; formula = 'one-off amount in effective month'; expl = 'Applies once, in the month of ' + c.effectiveFrom; }
      else if (c.type === 'deduction' && c.frequency === 'monthly') { f = Money.toFils(c.amount); inputs = { instalmentAed: c.amount }; formula = 'full instalment in every month the deduction is active (not pro-rated)'; expl = 'Instalment-type deductions are charged in full per payroll month (policy choice)'; }
      else { const days = segs(c); f = monthlyAmt(c, days); inputs = { monthlyAmountAed: c.amount, activeDays: days, divisor }; formula = 'amount × min(activeDays, ' + divisor + ') / ' + divisor; expl = Money.fmt(Money.toFils(c.amount)) + ' × ' + Math.min(days, divisor) + '/' + divisor; }
      line(c, f, inputs, formula, expl); });
    const earnings = lines.filter(l => l.type === 'earning'); const gross = earnings.filter(l => l.affectsGross).reduce((a, l) => a + l.fils, 0);
    const reimb = earnings.filter(l => !l.affectsGross).reduce((a, l) => a + l.fils, 0);
    if (!lines.some(l => l.category === 'basic')) exceptions.push({ code: 'MISSING_BASIC', msg: 'No basic salary component in this period' });
    if (opts.unpaidLeaveDays > 0) { const fixedWage = lines.filter(l => l.type === 'earning' && l.affectsGross && l.frequency === 'monthly').reduce((a, l) => a + l.fils, 0);
      const f = Money.divRound(fixedWage * opts.unpaidLeaveDays, divisor);
      lines.push({ code: 'UNPAID_LEAVE', description: 'Unpaid leave adjustment', type: 'deduction', category: 'unpaid-leave', affectsGross: false, source: 'Attendance input', fils: f, inputs: { unpaidLeaveDays: opts.unpaidLeaveDays, wageFils: fixedWage, divisor }, formula: 'earned wage × unpaidDays / ' + divisor, rounding: 'half-up to 1 fils', explanation: 'Base = earned MONTHLY wage only (one-off items excluded). Method is a policy assumption (statute: unpaid leave is not part of service; Art. 33).' }); }
    if (opts.halfPayDays > 0) { const fixedWage2 = lines.filter(l => l.type === 'earning' && l.affectsGross && l.frequency === 'monthly').reduce((a, l) => a + l.fils, 0);
      const f = Money.divRound(fixedWage2 * opts.halfPayDays, 2 * divisor);
      lines.push({ code: 'HALF_PAY_LEAVE', description: 'Half-pay leave days (sick days 16–45 / maternity days 46–60)', type: 'deduction', category: 'unpaid-leave', frequency: 'monthly', affectsGross: false, source: 'Leave records', fils: f, inputs: { halfPayDays: opts.halfPayDays, wageFils: fixedWage2, divisor }, formula: 'earned monthly wage × halfPayDays / (2 × ' + divisor + ')', rounding: 'half-up to 1 fils', explanation: 'Half of the daily wage is withheld for each half-pay day (Art. 31(3)(b), Art. 30(1)(b)); wage = earned MONTHLY wage, divisor per pro-rata policy.' }); }
    if ((opts.unpaidLeaveDays || 0) + (opts.halfPayDays || 0) > empDays) exceptions.push({ code: 'LEAVE_DAYS_EXCEED_PERIOD', msg: 'Unpaid (' + (opts.unpaidLeaveDays || 0) + ') + half-pay (' + (opts.halfPayDays || 0) + ') leave days exceed the ' + empDays + ' employment day(s) in this period' });
    const deds = lines.filter(l => l.type === 'deduction'); const dedTotal = deds.reduce((a, l) => a + l.fils, 0);
    deds.filter(l => l.category === 'loan').forEach(l => { const c = active.find(x => x.code === l.code); if (c && !c.consentOnFile) exceptions.push({ code: 'DEDUCTION_NO_CONSENT', msg: l.code + ': no written consent on file' }); });
    checkDeductionLimits(gross, deds.filter(l => l.category !== 'unpaid-leave')).forEach(v => exceptions.push(v));
    // WPS (Ministerial Resolution 340 of 2026): the worker must receive at least 85% (80% for wages due before 1 June 2026) of the wage due.
    // Wage due = gross less unpaid / half-pay leave adjustments; paid = wage due less the other deductions (reimbursements are not wages).
    { const unpaidAdj = deds.filter(l => l.category === 'unpaid-leave').reduce((a2, l) => a2 + l.fils, 0), wageDue = gross - unpaidAdj, paidFils = gross - dedTotal;
      if (wageDue > 0 && Wps) { const w = Wps.workerCheck({ period: year + '-' + String(month).padStart(2, '0'), wageDueFils: wageDue, paidFils: Math.max(0, paidFils) });
        if (!w.ok) exceptions.push({ code: 'WPS_NET_BELOW_THRESHOLD', msg: 'Transfer would be ' + Money.fmt(Math.max(0, paidFils)) + ' of ' + Money.fmt(wageDue) + ' wage due (' + (100 - w.deductionPct).toFixed(2) + '%); WPS needs at least ' + w.thresholdPct + '% (' + Money.fmt(w.minPaidFils) + '). Deductions above ' + (100 - w.thresholdPct) + '% (' + Money.fmt(w.maxDeductionFils) + ') leave the worker unpaid for WPS even when each deduction is lawful' }); } }
    const net = gross + reimb - dedTotal; if (net < 0) exceptions.push({ code: 'NEGATIVE_NET_PAY', msg: 'Net pay is negative: ' + Money.fmt(net) });
    return Object.assign(base, { lines, grossFils: gross, reimbursementsFils: reimb, deductionsFils: dedTotal, netFils: net, basicFils, exceptions, warnings });
  }
  const api = { EARN_CATS, DED_CATS, validateComponent, create, submit, approve, reject, endDate, canEdit, checkDeductionLimits, resolveMonth, overlapDays };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaePayroll = api;
})(typeof self !== 'undefined' ? self : this);
