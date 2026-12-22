/* Dot Ecosystem UAE termination, notice and final settlement. Pure (no DOM/storage). Money = integer fils. TRAINING / SIMULATED.
 * Every worksheet line is tagged statutory | contractual | policy | scenario so obligations are never blurred. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const Pay = req ? require('./uae-payroll.js') : root.UaePayroll;
  const Leave = req ? require('./uae-leave.js') : root.UaeLeave;
  const Rules = req ? require('./uae-rules.js') : root.UaeRules;
  const Model = req ? require('./uae-model.js') : root.UaeModel;
  const { Money, D } = Engine;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fail = (code, error, extra) => Object.assign({ ok: false, code, error }, extra || {});
  const hist = (c, by, action, note, now) => { c.history = (c.history || []).concat([{ at: now || new Date().toISOString(), by, action, note: note || '' }]); return c; };
  const REASONS = {
    'resignation': { label: 'Resignation with notice (Art. 43)', notice: 'contract', owes: 'worker' },
    'employer-termination': { label: 'Termination by the employer with notice (Art. 43)', notice: 'contract', owes: 'employer' },
    'contract-expiry': { label: 'Expiry of the contract term (Art. 42(2))', notice: 'none', expiry: true },
    'mutual-agreement': { label: 'Written agreement of both parties (Art. 42(1))', notice: 'agreed' },
    'probation-employer': { label: 'Employer ends probation (Art. 9(1): 14 days written notice)', notice: 'fixed', days: 14, owes: 'employer', probation: true },
    'probation-worker-leaves-state': { label: 'Worker ends probation to leave the UAE (Art. 9(4): 14 days)', notice: 'fixed', days: 14, owes: 'worker', probation: true },
    'probation-worker-moves': { label: 'Worker moves to another UAE employer in probation (Art. 9(3): one month)', notice: 'fixed', days: 30, owes: 'worker', probation: true },
    'dismissal-art44': { label: 'Dismissal without notice for a listed cause (Art. 44)', notice: 'none', needsDoc: true },
    'quit-art45': { label: 'Worker quits without notice for a listed employer breach (Art. 45)', notice: 'none' },
    'death': { label: 'Death of the worker (Arts. 15, 42(5)): entitlements due within 10 days', notice: 'none', dueDays: 10 },
    'absconding-art50': { label: 'Unlawful absence (Art. 50) — gratuity treatment needs legal review', notice: 'none', review: true }
  };
  const SUGGEST = {
    UNSUPPORTED_REGIME: 'No verified rule set for this regime/category: statutory lines are NOT computed. Waive with a documented manual treatment, or exclude the case.',
    FINAL_SALARY_DOUBLE_PAYMENT_RISK: 'A payroll run for the final month already includes this employee. Choose "final salary already in payroll" or confirm the settlement must carry it.',
    MISSING_LEAVE_APPROVAL: 'Approve or reject the pending leave request before settling.',
    DEDUCTION_NO_CONSENT: 'Loans need the worker\'s written consent on file (Art. 25(1)(a)).',
    DEDUCTION_NO_LEGAL_BASIS: 'A deduction from end-of-service benefits needs a stated legal basis (law or judgment, Art. 51(7)).',
    UNEXPECTED_GRATUITY_RESULT: 'The independent cross-check disagrees with the engine, or the result contradicts eligibility; do not approve until explained.',
    NEGATIVE_NET_SETTLEMENT: 'Deductions exceed entitlements: the employee owes the balance. Recover separately lawfully, or waive with a documented reason.',
    GRATUITY_NOT_ELIGIBLE: 'Less than one year of continuous service: no gratuity (Art. 51(2)).',
    NOTICE_NOT_SERVED: 'Notice was not fully served; an allowance equal to the wage for the remaining notice applies (Art. 43(3)).',
    LEAVE_NEGATIVE_BALANCE: 'Leave taken in advance exceeds entitlement; any recovery is an overpayment deduction capped at 20% of wage (Art. 25(1)(b)).',
    OPEN_RULE_ISSUES: 'The rule behind this figure is Needs Review; obtain professional review before relying on it.',
    DEDUCTION_NOTICE_RECOVERY_NOT_LISTED: 'Notice-period compensation owed by the worker is not among the amounts Art. 29(1) lists as deductible from end-of-service pay; recover it from final salary within the Art. 25 limits, or document a court judgment or the worker\'s written agreement.',
    DEDUCTION_CATEGORY_NOT_LISTED: 'Only the amounts listed in Cabinet Res. 1/2022 Art. 29(1) may be deducted from end-of-service pay: loans/overpayments, pension or insurance repayments, approved penalties, court debts, damage caused by the worker.',
    DEDUCTION_DUE_DATE_MISSING: 'Penalty and damage deductions must be taken within 3 months of the date the amount became due (Art. 29(2)); record that date.',
    DEDUCTION_OLDER_THAN_3_MONTHS: 'More than 3 months have passed since the amount became due (Art. 29(2)); deduct only if the worker agreed otherwise, and record that agreement.',
    REVIEW_SCENARIO: 'This scenario is not settled by the text read; obtain legal advice.',
    PERMIT_CANCELLATION: 'Remember to cancel the work permit and arrange repatriation where applicable (Art. 13(12)).',
    NATIONAL_PENSION_EOSB: 'A UAE national\'s end-of-service benefit follows the pension law (Art. 51(1)), not the Art. 51(2) gratuity formula. Confirm GPSSA contributions are settled and the pension/lump-sum position with GPSSA; nothing is computed here.',
    LATE_SETTLEMENT: 'Payment was made later than 14 days after the end of the contract (Art. 53).'
  };
  const EOSB_DEDUCTIBLE = { loan: 'Art. 29(1)(a)', advance: 'Art. 29(1)(a)', overpayment: 'Art. 29(1)(a)', pension: 'Art. 29(1)(b)', violation: 'Art. 29(1)(c)', court: 'Art. 29(1)(d)', damage: 'Art. 29(1)(e)' };
  const EOSB_THREE_MONTH = { violation: true, damage: true };
  function addMonthsIso(iso, n) { const d = new Date(Engine.D.parse(iso)); const y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate(); const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(day, dim))).toISOString().slice(0, 10); }
  const BLOCKING = new Set(['UNSUPPORTED_REGIME', 'FINAL_SALARY_DOUBLE_PAYMENT_RISK', 'MISSING_LEAVE_APPROVAL', 'DEDUCTION_NO_CONSENT', 'DEDUCTION_NO_LEGAL_BASIS', 'DEDUCTION_CATEGORY_NOT_LISTED', 'DEDUCTION_OLDER_THAN_3_MONTHS', 'UNEXPECTED_GRATUITY_RESULT', 'NEGATIVE_NET_SETTLEMENT']);
  const isBlocking = (code) => BLOCKING.has(code) || code.indexOf('DEDUCTION_LIMIT_') === 0;
  const exKey = (x) => x.code + '|' + x.msg;
  function addEx(list, code, msg) { list.push({ id: '', code, severity: isBlocking(code) ? 'blocking' : 'warning', msg, suggestion: SUGGEST[code] || 'Review and document.', status: 'Open', note: '', resolvedBy: '' }); }
  function finishEx(list, memory) { const seen = new Set(); const out = list.filter(x => { const k = exKey(x); if (seen.has(k)) return false; seen.add(k); return true; });
    out.forEach((x, i) => { x.id = 'X-' + String(i + 1).padStart(2, '0'); const m = memory && memory[exKey(x)]; if (m) { x.status = m.status; x.note = m.note; x.resolvedBy = m.resolvedBy; } }); return out; }

  /* Monthly fixed pay at a date: BASIC (Art. 51(5) "last basic wage") and the full Wage (Art. 1; Art. 43(4) "last wage"). */
  function monthlyFixedAt(emp, comps, date) {
    const live = (c) => c.status === 'Approved' && c.type === 'earning' && c.frequency === 'monthly' && c.calc === 'fixed' && c.effectiveFrom <= date && (!c.effectiveTo || c.effectiveTo >= date);
    const explicit = new Set((comps || []).filter(c => c.status !== 'Rejected').map(c => c.code)); let basic = 0, full = 0;
    (comps || []).filter(live).forEach(c => { const amt = Money.toFils(c.amount); if (c.category === 'basic') basic += amt; if (c.affectsGross !== false && c.category !== 'reimbursement') full += amt; });
    [['BASIC', emp.basic], ['HOUSING', emp.housing], ['TRANSPORT', emp.transport], ['OTHER_FIXED', emp.otherFixed]].forEach(([code, amt]) => { if (amt > 0 && !explicit.has(code)) { const f = Money.toFils(amt); if (code === 'BASIC') basic += f; full += f; } });
    return { basicFils: basic, fullFils: full };
  }
  function salaryHistory(emp, comps) { const rows = (comps || []).filter(c => c.status === 'Approved' && c.category === 'basic').map(c => ({ from: c.effectiveFrom, to: c.effectiveTo || null, aed: c.amount })).sort((a, b) => a.from.localeCompare(b.from));
    return rows.length ? rows : [{ from: emp.joinDate, to: null, aed: emp.basic, implicit: true }]; }

  function validateCase(emp, c) {
    const e = {}; const P = D.parse; const r = REASONS[c.reason];
    if (!r) { e.reason = 'Choose a termination reason'; return e; }
    if (P(c.lastWorkingDay) === null) e.lastWorkingDay = 'Valid last working day required'; else if (P(c.lastWorkingDay) < P(emp.joinDate)) e.lastWorkingDay = 'Last working day is before the joining date';
    if (r.notice === 'contract' || r.notice === 'fixed') {
      if (P(c.noticeGivenOn) === null) e.noticeGivenOn = 'Date notice was given is required'; else if (P(c.noticeGivenOn) < P(emp.joinDate)) e.noticeGivenOn = 'Notice cannot be given before joining'; else if (!e.lastWorkingDay && P(c.noticeGivenOn) > P(c.lastWorkingDay)) e.noticeGivenOn = 'Notice was given after the last working day';
      if (r.notice === 'contract' && !(Number.isInteger(c.noticeDays) && c.noticeDays >= 30 && c.noticeDays <= 90)) e.noticeDays = 'Contract notice must be 30–90 days (Art. 43(1))'; }
    if (r.expiry && !e.lastWorkingDay && c.lastWorkingDay !== emp.contractEnd) e.lastWorkingDay = 'Contract-expiry needs the last working day to equal the contract end date (' + emp.contractEnd + ')';
    if (r.probation && !e.lastWorkingDay) { const pe = Leave.addDays(emp.joinDate, (emp.probationMonths || 0) * 30); if (c.lastWorkingDay >= pe) e.reason = 'Probation reasons need a last working day inside probation (probation ends ' + pe + ')'; }
    if (!['none', 'agreed-exemption'].includes((c.noticeWaiver || { type: 'none' }).type)) e.noticeWaiver = 'Invalid waiver type';
    if (c.jobSearchDaysTaken !== undefined && c.jobSearchDaysTaken !== 0) { const max = Math.floor((c.noticeDays || 0) / 7); if (c.reason !== 'employer-termination') e.jobSearchDaysTaken = 'Job-search days apply only when the employer terminates (Art. 43(5))'; else if (!Number.isInteger(c.jobSearchDaysTaken) || c.jobSearchDaysTaken < 0 || c.jobSearchDaysTaken > max) e.jobSearchDaysTaken = 'Whole days, at most one per week of notice (' + max + ')'; }
    if (c.priorGratuityAed !== undefined && !(typeof c.priorGratuityAed === 'number' && c.priorGratuityAed >= 0)) e.priorGratuityAed = 'Prior settlements must be ≥ 0';
    if (!['in-settlement', 'already-in-payroll'].includes(c.finalSalaryHandling || 'in-settlement')) e.finalSalaryHandling = 'Invalid choice';
    (c.otherEarnings || []).forEach((x, i) => { if (!x.description || !(typeof x.aed === 'number' && x.aed > 0) || !['contractual', 'policy', 'scenario'].includes(x.basis)) e['earning' + i] = 'Each extra earning needs a description, an amount > 0 and a basis'; });
    (c.deductions || []).forEach((x, i) => { if (!x.description || !(typeof x.aed === 'number' && x.aed > 0) || !Pay.DED_CATS[x.category] || !['salary', 'eosb'].includes(x.against)) e['deduction' + i] = 'Each deduction needs a description, an amount > 0, a category and where it is taken from'; });
    return e;
  }

  function noticeCalc(emp, comps, c, leaveRecords) {
    const r = REASONS[c.reason]; const steps = []; const out = { required: false, days: 0, servedDays: 0, remainingDays: 0, owedBy: null, allowanceFils: 0, steps, basis: 'statutory' };
    if (r.notice === 'none') { steps.push('No notice required for this reason (' + r.label + ')'); return out; }
    if (r.notice === 'agreed') { steps.push('Ended by written agreement; any notice terms are whatever both parties agreed (Art. 42(1))'); out.basis = 'contractual'; return out; }
    const days = r.notice === 'fixed' ? r.days : c.noticeDays; out.required = true; out.days = days;
    const ns = Leave.noticeStart(c.noticeGivenOn, leaveRecords, emp.empNo); const start = ns.startDate !== c.noticeGivenOn ? ns.startDate : Leave.addDays(c.noticeGivenOn, 1);
    const end = Leave.addDays(start, days - 1); out.start = start; out.end = end; steps.push('Notice period: ' + days + ' days from ' + start + ' to ' + end + (ns.startDate !== c.noticeGivenOn ? ' — ' + ns.note : ' (starts the day after notice is given: assumption; Art. 67 counts days)'));
    const served = c.lastWorkingDay < start ? 0 : Math.min(days, D.inclusiveDays(start, c.lastWorkingDay)); out.servedDays = served; out.remainingDays = days - served; steps.push('Served ' + served + ' day(s); remaining ' + out.remainingDays);
    if (out.remainingDays === 0) return out;
    const w = monthlyFixedAt(emp, comps, c.lastWorkingDay); out.lastWageFils = w.fullFils; const fils = Money.divRound(w.fullFils * out.remainingDays, 30); const wv = c.noticeWaiver || { type: 'none' };
    if (wv.type === 'agreed-exemption') { out.basis = 'scenario'; if (wv.payInLieu) { out.owedBy = 'employer'; out.allowanceFils = fils; steps.push('Notice waived by agreement but the worker keeps the wage for the waived days (Art. 43(2): rights preserved) — scenario assumption: pay in lieu = ' + Money.fmt(fils)); }
      else { steps.push('Notice waived by agreement with NO pay in lieu — instructor/company scenario assumption; statute preserves the worker\'s rights for the agreed notice period (Art. 43(2)): verify'); } return out; }
    out.owedBy = r.owes; out.allowanceFils = fils; steps.push('Allowance = last wage ' + Money.fmt(w.fullFils) + ' / 30 × ' + out.remainingDays + ' remaining days = ' + Money.fmt(fils) + ' (Art. 43(3)-(4), Art. 9(5); month = 30 days, Art. 67); payable by the ' + r.owes + ' who did not serve/give the notice'); return out;
  }

  /* Independent re-computation of gratuity with BigInt rationals (a different arithmetic path from the engine). */
  function gratuityCrossCheck(serviceDays, basicFils, p, scenario) {
    if (serviceDays < p.minServiceDays) return 0; const t1 = BigInt(p.firstTierYears * p.yearBasisDays), sd = BigInt(serviceDays); const d1 = sd < t1 ? sd : t1, d2 = sd > t1 ? sd - t1 : 0n;
    const num = BigInt(basicFils) * (BigInt(p.daysPerYearFirstTier) * d1 + BigInt(p.daysPerYearSecondTier) * d2), den = BigInt(p.yearBasisDays) * BigInt(p.dayBasis);
    let amt = (2n * num + den) / (2n * den);
    if (p.resignationReduction && scenario === 'resignation') { const band = p.resignationBands.find(b => serviceDays >= b[0] && serviceDays < b[1]); const bn = BigInt(Math.round(band[2] * 3)); amt = (2n * amt * bn + 3n) / 6n; } // band factors are thirds (1/3, 2/3, 1)
    const cap = BigInt(basicFils) * BigInt(p.capMonthsOfBasic); if (amt > cap) amt = cap; return Number(amt);
  }

  /* Build the final-settlement worksheet. ctx: {emp, comps, leaveRecords, runs, cfg, baseline:{date,days}, case} */
  function buildWorksheet(ctx) {
    const emp = ctx.emp, c = ctx.case, cfg = ctx.cfg || {}; const errs = validateCase(emp, c); if (Object.keys(errs).length) return fail('INVALID_CASE', 'Fix the highlighted case fields first', { errors: errs });
    const r = REASONS[c.reason]; const lwd = c.lastWorkingDay; const lines = [], ex = [], notes = []; const sup = Model.engineSupport(emp); const comps = ctx.comps || [], recs = ctx.leaveRecords || [];
    const line = (code, label, kind, fils, basis, ref, against, steps, detail) => lines.push({ code, label, kind, fils, basis, ref, against: against || 'n/a', steps: steps || [], detail: detail || null });
    const y = +lwd.slice(0, 4), m = +lwd.slice(5, 7); const fixed = monthlyFixedAt(emp, comps, lwd); const lastBasic = fixed.basicFils / 100;
    const hist = salaryHistory(emp, comps); const dueDays = r.dueDays || 14; const dueBy = Leave.addDays(lwd, dueDays);
    // leave impact in the final month + job-search days
    const lm = Leave.payrollImpact({ records: recs, period: y + '-' + String(m).padStart(2, '0'), joinDate: emp.joinDate, probationMonths: emp.probationMonths, sickYearBasis: cfg.sickYearBasis });
    lm.issues.forEach(i => { if (i.code === 'MISSING_LEAVE_APPROVAL') addEx(ex, 'MISSING_LEAVE_APPROVAL', i.msg); });
    const notice = noticeCalc(emp, comps, c, recs);
    // 1. final salary
    const monthRuns = (ctx.runs || []).filter(x => x.period === y + '-' + String(m).padStart(2, '0') && x.included && x.included[emp.empNo]);
    const handling = c.finalSalaryHandling || 'in-settlement'; let finalWage = 0;
    const res = Pay.resolveMonth(Object.assign({}, emp, { lastWorkingDay: lwd }), comps, y, m, { proRataBasis: cfg.proRataBasis || 'calendar', unpaidLeaveDays: lm.unpaidDays + (c.jobSearchDaysTaken || 0), halfPayDays: lm.halfPayDays });
    finalWage = res.grossFils;
    if (handling === 'already-in-payroll') notes.push('Final-month salary is excluded: it is already in payroll (' + (monthRuns.map(x => x.id).join(', ') || 'declared by the preparer') + ').');
    else { if (monthRuns.length) addEx(ex, 'FINAL_SALARY_DOUBLE_PAYMENT_RISK', 'Payroll run ' + monthRuns.map(x => x.id).join(', ') + ' for ' + y + '-' + String(m).padStart(2, '0') + ' already includes ' + emp.empNo);
      res.lines.forEach(l => { const kind = l.type; if (l.category === 'unpaid-leave' || l.type === 'earning' || l.type === 'deduction') line('SAL_' + l.code, l.description + ' (final month)', kind, l.fils, l.category === 'unpaid-leave' ? 'statutory' : 'contractual', l.category === 'unpaid-leave' ? 'Arts. 31/33' : 'Art. 22', kind === 'deduction' ? 'salary' : 'n/a', [l.formula, l.explanation], { inputs: l.inputs }); });
      res.exceptions.forEach(x => { if (/^DEDUCTION_LIMIT_|DEDUCTION_NO_CONSENT/.test(x.code)) addEx(ex, x.code, x.msg); else if (x.code === 'MISSING_BASIC') addEx(ex, 'UNSUPPORTED_REGIME', 'No basic salary in the final period: ' + x.msg); }); }
    if (c.jobSearchDaysTaken) notes.push(c.jobSearchDaysTaken + ' job-search day(s) taken without pay during notice (Art. 43(5)) are included as unpaid days in the final salary.');
    // 2-3. statutory lines
    let gratuityInfo = null, leaveInfo = null;
    if (!sup.supported) { addEx(ex, 'UNSUPPORTED_REGIME', emp.empNo + ': ' + sup.reason + ' — gratuity and leave payout are NOT computed'); }
    else {
      const baseline = ctx.baseline || null;
      leaveInfo = Leave.terminationSettlement({ regime: emp.regime, workerCategory: emp.category, joinDate: emp.joinDate, probationMonths: emp.probationMonths, restDay: emp.restDay, holidays: cfg.holidays || [], records: recs, baseline, endDate: lwd, basicMonthly: lastBasic });
      if (!leaveInfo.ok) addEx(ex, 'UNSUPPORTED_REGIME', 'Leave payout not computed: ' + leaveInfo.error);
      else { if (leaveInfo.payoutFils > 0) line('LEAVE_PAYOUT', 'Accrued annual leave payout', 'earning', leaveInfo.payoutFils, 'statutory', 'Art. 29(9)', 'n/a', leaveInfo.steps);
        else notes.push('Annual-leave payout is zero (balance ' + leaveInfo.balanceDays.toFixed(2) + ' days).'); leaveInfo.warnings.forEach(w => { if (/NEGATIVE_LEAVE_BALANCE/.test(w)) addEx(ex, 'LEAVE_NEGATIVE_BALANCE', w); if (/BOOKED_LEAVE_AFTER_END/.test(w)) notes.push(w); }); }
      if (emp.category === 'national') {
        addEx(ex, 'NATIONAL_PENSION_EOSB', emp.empNo + ': UAE national - no Art. 51(2) gratuity');
        notes.push('UAE national: the end-of-service benefit is paid under the pension and social security legislation (Decree-Law 33/2021 Art. 51(1)); no gratuity line is computed. Final salary, accrued leave and notice are calculated as for any worker (Art. 3).');
      } else {
      const unpaid = c.unpaidAbsenceOverride !== undefined && c.unpaidAbsenceOverride !== null ? c.unpaidAbsenceOverride : Leave.unpaidAbsenceDaysForGratuity(recs, lwd, emp.joinDate, emp.probationMonths, cfg.sickYearBasis);
      const gIn = { regime: emp.regime, workerCategory: emp.category, startDate: emp.joinDate, endDate: lwd, scenario: c.reason === 'resignation' ? 'resignation' : 'termination', basicMonthly: lastBasic, unpaidAbsenceDays: unpaid, ruleId: c.legacyCalculation ? 'UAE-GRAT-LEGACY' : undefined };
      const g = Engine.gratuity(gIn); gratuityInfo = g;
      if (!g.ok) addEx(ex, 'UNSUPPORTED_REGIME', 'Gratuity not computed: ' + g.errors[0].msg);
      else { const rule = Rules.getRule(g.ruleId); const steps = g.steps.concat(['Calculation base: LAST basic wage ' + Money.fmt(fixed.basicFils) + ' (Art. 51(5)) — earlier salary levels do not average in; unpaid absence days excluded: ' + unpaid + ' (assumption: unpaid leave + unpaid sick days, Art. 33(2)/51(4))']);
        if (g.eligible) line('GRATUITY', 'End-of-service gratuity', 'earning', g.grossFils, 'statutory', 'Art. 51', 'n/a', steps, { entitledDays: g.entitledDays, serviceDays: g.serviceDays, ruleId: g.ruleId }); else { addEx(ex, 'GRATUITY_NOT_ELIGIBLE', 'Service ' + g.serviceDays + ' day(s) < 365: no gratuity'); notes.push('Gratuity: ' + g.steps.join(' | ')); }
        if (rule && rule.status !== 'Verified') addEx(ex, 'OPEN_RULE_ISSUES', 'Rule ' + rule.id + ' is "' + rule.status + '" with ' + (rule.openIssues || []).length + ' open issue(s)');
        if (c.legacyCalculation) notes.push('Legacy (Federal Law 8/1980) calculation selected under Art. 68(3) for an undefined-term contract — scenario/contractual choice; rule UAE-GRAT-LEGACY is Needs Review and its text was not read.');
        { const x = Rules.getRule(g.ruleId).params; const cross = gratuityCrossCheck(g.serviceDays, Money.toFils(lastBasic), x, gIn.scenario);
          if (cross !== g.grossFils) addEx(ex, 'UNEXPECTED_GRATUITY_RESULT', 'Independent cross-check ' + Money.fmt(cross) + ' ≠ engine ' + Money.fmt(g.grossFils)); }
        if (g.eligible && g.serviceDays < 365) addEx(ex, 'UNEXPECTED_GRATUITY_RESULT', 'Gratuity paid with service below 365 days'); if (!g.eligible && g.serviceDays >= 365) addEx(ex, 'UNEXPECTED_GRATUITY_RESULT', 'No gratuity although service is at least 365 days'); }
      }
      const lr = Rules.ruleForDate('annualLeave', 'mainland-private', lwd); if (lr && lr.status !== 'Verified') addEx(ex, 'OPEN_RULE_ISSUES', 'Rule ' + lr.id + ' is "' + lr.status + '" with ' + lr.openIssues.length + ' open issue(s)');
    }
    // 4. notice allowance
    if (notice.required && notice.remainingDays > 0) { addEx(ex, 'NOTICE_NOT_SERVED', notice.remainingDays + ' of ' + notice.days + ' notice day(s) not served (' + (notice.owedBy ? notice.owedBy + ' owes ' + Money.fmt(notice.allowanceFils) : 'no allowance under the stated waiver') + ')');
      if (notice.allowanceFils > 0 && notice.owedBy === 'employer') line('NOTICE_ALLOWANCE', 'Notice-period allowance payable to the worker', 'earning', notice.allowanceFils, notice.basis, c.reason.indexOf('probation') === 0 ? 'Art. 9(5)' : 'Art. 43(3)', 'n/a', notice.steps);
      if (notice.allowanceFils > 0 && notice.owedBy === 'worker') { if ((c.noticeRecovery || 'recover') === 'recover') { line('NOTICE_ALLOWANCE_OWED', 'Notice-period allowance owed by the worker (recovery)', 'deduction', notice.allowanceFils, notice.basis, c.reason.indexOf('probation') === 0 ? 'Art. 9(5)' : 'Art. 43(3)', emp.category === 'national' ? 'salary' : 'eosb', notice.steps); addEx(ex, 'DEDUCTION_NOTICE_RECOVERY_NOT_LISTED', 'Recovering the notice allowance from end-of-service benefits: not one of the amounts listed in Cabinet Res. 1/2022 Art. 29(1)'); } else notes.push('Notice allowance of ' + Money.fmt(notice.allowanceFils) + ' owed by the worker is WAIVED by the company (scenario/policy decision).'); } }
    // 5-6. manual lines
    (c.otherEarnings || []).forEach((x, i) => line('EXTRA_' + (i + 1), x.description, 'earning', Money.toFils(x.aed), x.basis, x.ref || 'as stated', 'n/a', ['Entered by the preparer; basis: ' + x.basis]));
    if (c.priorGratuityAed > 0) line('PRIOR_SETTLEMENT', 'Gratuity already paid earlier (adjustment)', 'deduction', Money.toFils(c.priorGratuityAed), 'scenario', 'adjustment', 'adjustment', ['Previously paid end-of-service amount; the cap applies to the total benefit']);
    (c.deductions || []).forEach((x, i) => { line('DED_' + (i + 1), x.description, 'deduction', Money.toFils(x.aed), x.basis || 'policy', x.legalBasis || 'none stated', x.against, ['Category: ' + Pay.DED_CATS[x.category] + '; taken from ' + (x.against === 'salary' ? 'the final salary' : 'end-of-service benefits')], { category: x.category });
      if (x.category === 'loan' && !x.consentOnFile) addEx(ex, 'DEDUCTION_NO_CONSENT', x.description + ': no written consent on file'); if (x.against === 'eosb') { if (!(x.legalBasis || '').trim()) addEx(ex, 'DEDUCTION_NO_LEGAL_BASIS', x.description + ': no legal basis stated');
        /* Cabinet Res. 1/2022 Art. 29(1): only loans/overpayments, pension & insurance repayments, penalties under the approved list, court debts and damage caused by the worker */
        if (!EOSB_DEDUCTIBLE[x.category]) addEx(ex, 'DEDUCTION_CATEGORY_NOT_LISTED', x.description + ': category "' + (Pay.DED_CATS[x.category] || x.category) + '" is not one of the amounts that may be deducted from end-of-service pay');
        else if (EOSB_THREE_MONTH[x.category]) { /* Art. 29(2): within 3 months of the date the amount became due, unless otherwise agreed */
          if (!x.dueDate || Engine.D.parse(x.dueDate) === null) addEx(ex, 'DEDUCTION_DUE_DATE_MISSING', x.description + ': the date the amount became due is not recorded');
          else if (!x.agreedOtherwise && lwd && lwd > addMonthsIso(x.dueDate, 3)) addEx(ex, 'DEDUCTION_OLDER_THAN_3_MONTHS', x.description + ': became due ' + x.dueDate + ', more than 3 months before settlement ' + lwd); } } });
    const salDeds = lines.filter(l => l.kind === 'deduction' && l.against === 'salary' && l.detail && l.detail.category).map(l => ({ category: l.detail.category, fils: l.fils }));
    const compDeds = res.lines.filter(l => l.type === 'deduction' && l.category !== 'unpaid-leave' && handling !== 'already-in-payroll').map(l => ({ category: l.category, fils: l.fils }));
    if (handling !== 'already-in-payroll') Pay.checkDeductionLimits(finalWage, salDeds.concat(compDeds.filter(d => !salDeds.some(s => s.category === d.category && s.fils === d.fils)))).forEach(v => { if (!ex.some(e => e.code === v.code && e.msg === v.msg)) addEx(ex, v.code, v.msg + ' (final-month wage ' + Money.fmt(finalWage) + ')'); });
    if (r.review) addEx(ex, 'REVIEW_SCENARIO', r.label); if (r.needsDoc) notes.push('Dismissal without notice needs a written investigation and a justified written decision (Art. 44); gratuity is preserved (Art. 39(1)(g)).');
    addEx(ex, 'PERMIT_CANCELLATION', 'Work-permit cancellation and repatriation arrangements are outside the calculation');
    const earn = lines.filter(l => l.kind === 'earning').reduce((a, l) => a + l.fils, 0), ded = lines.filter(l => l.kind === 'deduction').reduce((a, l) => a + l.fils, 0); const net = earn - ded;
    if (net < 0) addEx(ex, 'NEGATIVE_NET_SETTLEMENT', 'Net settlement is ' + Money.fmt(net) + ': the employee owes ' + Money.fmt(-net));
    const rs = Rules.RULES.filter(x => x.version > 0).map(x => ({ id: x.id, version: x.version, status: x.status }));
    return { ok: true, lines, exceptions: finishEx(ex, c.exMemory), notes, totals: { earningsFils: earn, deductionsFils: ded, netFils: net, payableFils: Math.max(net, 0), owedByEmployeeFils: Math.max(-net, 0) }, dueBy, dueDays, notice, gratuity: gratuityInfo && gratuityInfo.ok ? { eligible: gratuityInfo.eligible, serviceDays: gratuityInfo.serviceDays, entitledDays: gratuityInfo.entitledDays, grossFils: gratuityInfo.grossFils, capped: gratuityInfo.capped, ruleId: gratuityInfo.ruleId } : null, leave: leaveInfo && leaveInfo.ok ? { balanceDays: leaveInfo.balanceDays, payoutFils: leaveInfo.payoutFils } : null,
      lastBasicFils: fixed.basicFils, lastWageFils: fixed.fullFils, salaryHistory: hist, ruleSnapshot: rs, builtAt: ctx.now || new Date().toISOString(), disclaimer: 'TRAINING / SIMULATED estimate. Requires professional review. No payment is made by this simulator.' };
  }

  /* ---------------- case workflow ---------------- */
  const DEFAULT_ASSETS = ['Laptop / devices', 'ID and access cards', 'Keys', 'Company credit card', 'Uniform / PPE', 'Documents and files'];
  const DEFAULT_DOCS = ['Experience certificate (Art. 13(11))', 'Final settlement statement', 'Work-permit cancellation record', 'Repatriation arrangement (Art. 13(12))'];
  function newCase(a) { // {id, emp, by, patch}
    const c = Object.assign({ id: a.id, empNo: a.emp.empNo, status: 'Draft', createdBy: a.by, createdAt: a.now || new Date().toISOString(), reason: 'resignation', noticeGivenOn: '', lastWorkingDay: '', noticeDays: a.emp.noticeDays || 30, noticeWaiver: { type: 'none', payInLieu: false }, noticeRecovery: 'recover',
      jobSearchDaysTaken: 0, finalSalaryHandling: 'in-settlement', priorGratuityAed: 0, otherEarnings: [], deductions: [], assets: DEFAULT_ASSETS.map(i => ({ item: i, status: 'Pending', note: '' })), documents: DEFAULT_DOCS.map(i => ({ name: i, status: 'Pending' })),
      exitInterview: { status: 'Pending', date: '', reasonCategory: '', feedback: '', rating: null, wouldRejoin: null, declinedNote: '' }, worksheet: null, exMemory: {}, history: [], assumptions: [] }, a.patch || {});
    return hist(c, a.by, 'Case opened', c.reason, a.now);
  }
  const locked = (c) => ['Pending Approval', 'Approved', 'Paid', 'Closed'].includes(c.status);
  function update(c, by, patch) { if (locked(c)) return fail('LOCKED', 'Case is ' + c.status + '; reject it back to Draft (with a reason) to change it'); const n = Object.assign(clone(c), patch); n.worksheet = null; n.status = 'Draft'; return { ok: true, case: hist(n, by, 'Edited', Object.keys(patch).join(', ')) }; }
  function calculate(c, ctx, by) { if (locked(c)) return fail('LOCKED', 'Case is ' + c.status); const w = buildWorksheet(Object.assign({}, ctx, { case: c })); if (!w.ok) return w; const n = clone(c); n.worksheet = w; n.status = 'Calculated'; return { ok: true, case: hist(n, by, 'Worksheet calculated', 'net ' + Money.fmt(w.totals.netFils), ctx.now) }; }
  function resolveException(c, by, id, status, note) { if (locked(c) && c.status !== 'Draft') return fail('LOCKED', 'Case is ' + c.status); if (!c.worksheet) return fail('NO_WORKSHEET', 'Calculate first'); if (!['Resolved', 'Waived'].includes(status)) return fail('INVALID', 'Resolved or Waived');
    if (!(note || '').trim()) return fail('NOTE_REQUIRED', 'A note is required'); const n = clone(c); const x = n.worksheet.exceptions.find(e => e.id === id); if (!x) return fail('NOT_FOUND', 'Exception not found'); x.status = status; x.note = note; x.resolvedBy = by; n.exMemory[exKey(x)] = { status, note, resolvedBy: by }; return { ok: true, case: hist(n, by, 'Exception ' + status.toLowerCase(), id + ' ' + x.code + ': ' + note) }; }
  function setAsset(c, by, i, status, note) { if (['Approved', 'Paid', 'Closed'].includes(c.status)) return fail('LOCKED', 'Case is ' + c.status); if (!c.assets[i]) return fail('NOT_FOUND', 'No such item'); if (!['Pending', 'Returned', 'Missing', 'Waived', 'N/A'].includes(status)) return fail('INVALID', 'Invalid status');
    if ((status === 'Missing' || status === 'Waived') && !(note || '').trim()) return fail('NOTE_REQUIRED', 'A note is required for Missing/Waived items (any recovery needs a lawful deduction)'); const n = clone(c); n.assets[i] = { item: n.assets[i].item, status, note: note || '' }; return { ok: true, case: hist(n, by, 'Asset ' + status.toLowerCase(), n.assets[i].item) }; }
  function setExitInterview(c, by, v) { if (['Approved', 'Paid', 'Closed'].includes(c.status)) return fail('LOCKED', 'Case is ' + c.status); if (!['Completed', 'Declined'].includes(v.status)) return fail('INVALID', 'Completed or Declined');
    if (v.status === 'Declined' && !(v.declinedNote || '').trim()) return fail('NOTE_REQUIRED', 'Record that the employee declined, with a note'); if (v.status === 'Completed') { if (D.parse(v.date) === null) return fail('INVALID_DATE', 'Interview date required'); if (v.rating !== null && !(Number.isInteger(v.rating) && v.rating >= 1 && v.rating <= 5)) return fail('INVALID_RATING', 'Rating 1–5'); }
    const n = clone(c); n.exitInterview = Object.assign({}, n.exitInterview, v); return { ok: true, case: hist(n, by, 'Exit interview ' + v.status.toLowerCase(), '') }; }
  function submit(c, by) { if (c.status !== 'Calculated' || !c.worksheet) return fail('NOT_CALCULATED', 'Calculate the worksheet first (edits reset it)'); const w = c.worksheet;
    const open = w.exceptions.filter(x => x.severity === 'blocking' && x.status === 'Open'); if (open.length) return fail('BLOCKING_EXCEPTIONS', open.length + ' blocking exception(s) still Open'); const pend = c.assets.filter(a => a.status === 'Pending'); if (pend.length) return fail('ASSETS_PENDING', pend.length + ' asset item(s) still Pending');
    if (c.exitInterview.status === 'Pending') return fail('EXIT_INTERVIEW_PENDING', 'Record the exit interview as Completed or Declined'); const n = clone(c); n.status = 'Pending Approval'; n.submittedBy = by; return { ok: true, case: hist(n, by, 'Submitted for approval', '') }; }
  function approve(c, by) { if (c.status !== 'Pending Approval') return fail('NOT_PENDING', 'Not awaiting approval'); if (by === c.createdBy || by === c.submittedBy) return fail('MAKER_CHECKER', 'The approver must differ from the creator and the submitter'); const n = clone(c); n.status = 'Approved'; n.approvedBy = by; return { ok: true, case: hist(n, by, 'Settlement approved', 'locked') }; }
  function reject(c, by, reason) { if (c.status !== 'Pending Approval' && c.status !== 'Approved') return fail('NOT_PENDING', 'Nothing to reject'); if (!(reason || '').trim()) return fail('REASON_REQUIRED', 'A reason is required'); const n = clone(c); n.status = 'Draft'; n.worksheet = null; n.approvedBy = null; n.submittedBy = null; return { ok: true, case: hist(n, by, 'Returned to Draft', reason) }; }
  function recordPayment(c, by, date, ref) { if (c.status !== 'Approved') return fail('NOT_APPROVED', 'Only an approved settlement can be marked paid'); if (D.parse(date) === null) return fail('INVALID_DATE', 'Valid payment date required'); if (!(ref || '').trim()) return fail('REF_REQUIRED', 'Payment reference (training) required');
    const n = clone(c); n.status = 'Paid'; n.payment = { date, ref, by, late: date > c.worksheet.dueBy, dueBy: c.worksheet.dueBy, simulated: true }; return { ok: true, case: hist(n, by, 'Marked paid (SIMULATED — no money moved)', ref + (n.payment.late ? ' — LATE vs ' + c.worksheet.dueBy : '')), late: n.payment.late }; }
  function setDocument(c, by, i, status) { if (c.status === 'Closed') return fail('LOCKED', 'Closed'); if (!c.documents[i]) return fail('NOT_FOUND', 'No such document'); if (!['Pending', 'Issued', 'N/A'].includes(status)) return fail('INVALID', 'Invalid status'); const n = clone(c); n.documents[i].status = status; return { ok: true, case: hist(n, by, 'Document ' + status.toLowerCase(), n.documents[i].name) }; }
  function close(c, by) { if (c.status !== 'Paid') return fail('NOT_PAID', 'Mark the settlement paid first'); const exp = c.documents.find(d => /Experience certificate/.test(d.name)); if (!exp || exp.status !== 'Issued') return fail('CERTIFICATE_REQUIRED', 'The experience certificate (Art. 13(11)) must be issued'); if (c.documents.some(d => d.status === 'Pending')) return fail('DOCUMENTS_PENDING', 'Some final documents are still Pending'); const n = clone(c); n.status = 'Closed'; return { ok: true, case: hist(n, by, 'Case closed', '') }; }
  function experienceCertificate(emp, c, ws, unpaidDays) { const r = REASONS[c.reason]; return { title: 'Certificate of experience (training sample)', lines: ['Employee: ' + emp.name + ' (' + emp.empNo + ')', 'Date of commencement of work: ' + emp.joinDate, 'Date of end of work: ' + c.lastWorkingDay, 'Total service term: ' + (D.inclusiveDays(emp.joinDate, c.lastWorkingDay) - (unpaidDays || 0)) + ' days', 'Job title: ' + emp.title, 'Last wage: ' + Money.fmt(ws ? ws.lastWageFils : monthlyFixedAt(emp, [], c.lastWorkingDay).fullFils) + ' per month', 'Reason for termination: ' + r.label],
    note: 'Art. 13(11): issued on request without fees; must not include anything that could harm the worker\'s reputation or job prospects. TRAINING / SIMULATED — fictional data.' }; }
  const api = { REASONS, DEFAULT_ASSETS, DEFAULT_DOCS, monthlyFixedAt, salaryHistory, validateCase, noticeCalc, gratuityCrossCheck, buildWorksheet, newCase, update, calculate, resolveException, setAsset, setExitInterview, submit, approve, reject, recordPayment, setDocument, close, experienceCertificate };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeTermination = api;
})(typeof self !== 'undefined' ? self : this);
