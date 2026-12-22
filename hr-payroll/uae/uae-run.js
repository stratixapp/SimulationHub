/* Dot Ecosystem UAE monthly payroll run lifecycle. Pure: functions take/return plain objects (JSON-safe), no DOM/storage.
 * TRAINING / SIMULATED. The WPS register produced here is a TRAINING register, NOT a SIF file. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const Pay = req ? require('./uae-payroll.js') : root.UaePayroll;
  const Model = req ? require('./uae-model.js') : root.UaeModel;
  const Rules = req ? require('./uae-rules.js') : root.UaeRules;
  const Leave = req ? require('./uae-leave.js') : root.UaeLeave;
  const Hours = req ? require('./uae-hours.js') : root.UaeHours;
  const Pension = req ? require('./uae-pension.js') : root.UaePension;
  const Wps = req ? require('./uae-wps-timing.js') : root.UaeWpsTiming;
  const { Money, D } = Engine;
  const STATES = ['Draft', 'Import Inputs', 'Validate Employees', 'Calculate Earnings', 'Calculate Deductions', 'Apply Approved Adjustments', 'Review Exceptions',
    'Reconcile Totals', 'Manager Approval', 'Payroll Approval', 'Generate Payslips', 'Prepare WPS Output', 'Reconcile Output', 'Close Period'];
  const IX = (n) => STATES.indexOf(n);
  const SUGGEST = {
    MISSING_BASIC: 'Add an approved BASIC component or set basic salary in Employee Master.',
    INVALID_CONTRACT_DATES: 'Correct joining/contract dates in Employee Master (end must be after start).',
    MISSING_WORK_SCHEDULE: 'Set the weekly rest day / work schedule in Employee Master.',
    UNAPPROVED_OVERTIME: 'Obtain overtime approval and re-enter the entry, or remove the entry.',
    OT_INELIGIBLE: 'Employee is not overtime-eligible: remove the entry or change eligibility with justification.',
    NEGATIVE_NET_PAY: 'Reduce deductions/advance instalments or end-date the component; waive only with a documented reason.',
    WPS_NET_BELOW_THRESHOLD: 'Reduce or spread the deductions so that at least 85% of the wage due is transferred (80% for wages due before 1 June 2026), or document why the worker is excluded from WPS under Resolution 340 of 2026.',
    WPS_LATE_PAYMENT: 'Wages are due on the 1st of the next month. Pay by the due date; from the 2nd day MoHRE alerts, from the 5th new work permits are suspended. Record the reason if the delay is justified.',
    DUPLICATE_PAYMENT_ID: 'Each employee needs a unique payment identifier; correct it in Employee Master.',
    INVALID_BANK_DATA: 'Use the synthetic format TRAINING-IBAN-#### in Employee Master.',
    PAYROLL_MISMATCH: 'Totals do not reconcile; rewind and recalculate, then investigate the differing lines.',
    UNSUPPORTED_REGIME: 'No verified rule set for this regime/category. Exclude the employee or waive with a documented manual treatment.',
    RULE_NOT_VERIFIED: 'The rule behind this result is Needs Review; treat the figure as an estimate and obtain professional review.',
    PENDING_COMPONENT: 'Approve or reject the pending component, then recalculate.',
    EXCEEDS_DAILY_CAP: 'Overtime exceeds the configured daily cap; confirm an authorised exception.',
    PERMIT_EXPIRED: 'Renew the work permit / identity document or confirm the employee may be paid.',
    PERMIT_EXPIRING: 'Document expires within 60 days; schedule renewal.',
    EID_EXPIRED: 'Emirates ID is expired: renew it or confirm the employee may be paid (training policy, not a statutory rule).',
    EID_EXPIRING: 'Emirates ID expires within 60 days; schedule renewal.',
    PASSPORT_EXPIRED: 'Passport is expired: the employee must renew it; record the new details in Employee Master.',
    PASSPORT_EXPIRING: 'Passport expires within 60 days; ask the employee to renew it.',
    VISA_EXPIRED: 'Residence visa is expired: renew it or document the status before paying.',
    VISA_EXPIRING: 'Residence visa expires within 60 days; schedule renewal.',
    RAMADAN_OT_REVIEW: 'Normal hours are reduced by 2 in Ramadan (Art. 15(2)); confirm the entry covers only hours AFTER the reduced normal hours.',
    EXCEEDS_144H_3WEEKS: 'Total working hours in any 3-week window may not exceed 144 (Art. 15(3)) unless needed to prevent gross loss or a serious accident; reduce hours or document the exception.',
    OT_EXEMPT_CATEGORY: 'Employee is in a category excluded from the maximum working-hours provisions (Art. 15(4)); daily-cap and 144-hour checks were skipped, pay follows the contract.',
    MIDDAY_BREAK_CONFLICT: 'Outdoor work in direct sunlight is banned 12:30–15:00 from 15 June to 15 September; confirm the work is exempt (cannot be interrupted) and heat-safety measures are in place, or move the entry.',
    GPSSA_REGISTRATION_MISSING: 'UAE nationals must be registered with GPSSA within 30 days of joining (fine AED 5,000 per unregistered insured, GPSSA FAQ); record the first-insured date so the contribution can be calculated.',
    GPSSA_SALARY_CHANGED: 'Private-sector contributions follow the salary registered in January (or the joining month); a later change is ignored until next January. Confirm which salary GPSSA holds.',
    EMIRATI_BELOW_MIN_WAGE: 'The minimum monthly wage for Emiratis in the private sector is AED 6,000 from 1 Jan 2026 and below it the Emirati stops counting towards the target from 1 Jul 2026 (MOHRE, as reported); raise the salary or document the exception.',
    DOCUMENT_MISSING: 'A required identity/permit document has no expiry date on file; complete it in Employee Master.',
    CONTRACT_ENDS_IN_PERIOD: 'Employee leaves during this period; ensure final settlement is handled.',
    VARIANCE_VS_PREVIOUS: 'Net pay moved >20% vs the previous run; confirm the reason.',
    WPS_REGISTER_MISMATCH: 'Training register does not match the payroll; rewind to Review Exceptions and regenerate.',
    WPS_DUPLICATE_RECORD: 'Duplicate payment identifier in the training register.',
    WPS_MISSING_FIELD: 'A required register field is missing.',
    MISSING_LEAVE_APPROVAL: 'A leave request overlapping this period is still awaiting a decision: approve or reject it in the Leave tab, then recalculate.',
    SICK_NO_MEDICAL_REPORT: 'Obtain the medical report from a medical entity (Art. 31(1)) and update the leave record, or document why pay is treated otherwise.',
    LATE_NOTIFICATION: 'Sickness was notified later than 3 working days; the statute states no consequence, so confirm the company treatment and document it.',
    SICK_BEYOND_ENTITLEMENT: 'More than 90 sick days in the year: days beyond are unpaid and outside protected sick leave; review with HR/legal.',
    SICK_PROBATION_UNAUTHORISED: 'Sick days in probation need an employer-granted unpaid leave (Art. 31(2)); record the grant or treat as unauthorised absence.',
    LEAVE_DAYS_EXCEED_PERIOD: 'Leave days exceed the days employed in the period; check the leave dates or the contract dates.'
  };
  const BLOCKING = new Set(['MISSING_LEAVE_APPROVAL', 'SICK_NO_MEDICAL_REPORT', 'LEAVE_DAYS_EXCEED_PERIOD', 'MISSING_BASIC', 'INVALID_CONTRACT_DATES', 'MISSING_WORK_SCHEDULE', 'UNAPPROVED_OVERTIME', 'OT_INELIGIBLE', 'NEGATIVE_NET_PAY', 'DUPLICATE_PAYMENT_ID', 'INVALID_BANK_DATA', 'PAYROLL_MISMATCH', 'UNSUPPORTED_REGIME', 'DEDUCTION_NO_CONSENT', 'WPS_REGISTER_MISMATCH', 'WPS_DUPLICATE_RECORD', 'WPS_MISSING_FIELD']);
  const isBlocking = (code) => BLOCKING.has(code) || code.indexOf('DEDUCTION_LIMIT_') === 0;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const log = (run, by, action, note, now) => { run.history.push({ at: now || new Date().toISOString(), by, action, note: note || '' }); return run; };
  const fail = (error, code) => ({ ok: false, error, code });
  const periodDays = (period) => { const [y, m] = period.split('-').map(Number); const dim = D.daysInMonth(y, m); return { y, m, from: period + '-01', to: period + '-' + String(dim).padStart(2, '0') }; };
  const nextRunNo = (existing, period) => 'RUN-' + period + '-' + String(existing.filter(r => r.period === period).length + 1).padStart(2, '0');

  function createRun(a) { // {period, config, employees, user, existingRuns, now}
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(a.period || '')) return fail('Period must be YYYY-MM', 'INVALID_PERIOD');
    if (!a.config || !a.config.payrollEntity) return fail('Payroll entity is not configured', 'NO_ENTITY');
    if ((a.existingRuns || []).some(r => r.period === a.period && r.payrollEntity === a.config.payrollEntity)) return fail('A payroll run for ' + a.period + ' already exists for this entity (use the reopen workflow to correct a closed run)', 'DUPLICATE_RUN');
    const p = periodDays(a.period); const run = { id: nextRunNo(a.existingRuns || [], a.period), period: a.period, payrollEntity: a.config.payrollEntity, legalEntity: a.config.legalEntity, regime: a.config.regime,
      stateIndex: 0, status: STATES[0], closed: false, createdBy: a.user, createdAt: a.now || new Date().toISOString(), proRataBasis: a.config.proRataBasis || 'calendar', policyVersion: a.config.policyVersion,
      ruleSnapshot: Rules.RULES.map(r => ({ id: r.id, version: r.version, status: r.status })), hoursSettings: { normalHoursPerDay: a.config.normalHoursPerDay || 8, scheduledDaysPerWeek: a.config.scheduledDaysPerWeek || 5, ramadanPeriods: JSON.parse(JSON.stringify(a.config.ramadanPeriods || [])) }, leaveSettings: { sickYearBasis: a.config.sickYearBasis || 'service-year', holidays: (a.config.holidays || []).slice() }, leaveSnapshot: null, included: {}, exclusionReason: {}, inputs: {}, overtime: [], results: null, exceptions: [], reconciliation: null,
      approvals: {}, payslips: null, register: null, outputCheck: null, exMemory: {}, history: [], reopen: null, reopenCount: 0, versions: [] };
    (a.employees || []).forEach(e => { const days = Pay.overlapDays(p.from, p.to, e.joinDate, e.lastWorkingDay || e.contractEnd);
      if (days > 0) run.included[e.empNo] = true; else { run.included[e.empNo] = false; run.exclusionReason[e.empNo] = 'Not employed in ' + a.period + ' (auto-excluded)'; } });
    return { ok: true, run: log(run, a.user, 'Run created', run.id + ' · rules pinned: ' + run.ruleSnapshot.map(r => r.id + ' v' + r.version + ' ' + r.status).join(', '), a.now) };
  }
  const editable = (run) => run.closed ? fail('Run is closed; use the reopen workflow', 'RUN_CLOSED') : run.stateIndex >= IX('Payroll Approval') ? fail('Run is approved; rewind with a reason (audited) before changing it', 'RUN_APPROVED') : null;
  function resetDownstream(run, to) { // clear everything computed at or after stage `to`
    if (to <= IX('Calculate Earnings')) { run.results = null; }
    if (to <= IX('Import Inputs')) { run.leaveSnapshot = null; }
    run.reconciliation = null; run.approvals = {}; run.payslips = null; run.register = null; run.outputCheck = null; run.stateIndex = Math.min(run.stateIndex, to); run.status = STATES[run.stateIndex];
  }
  function mutate(run, by, action, note, fn) { const b = editable(run); if (b) return b; const r = clone(run); const err = fn(r); if (err) return err;
    if (r.stateIndex > IX('Import Inputs')) { resetDownstream(r, IX('Import Inputs')); log(r, by, 'Auto-rewind to Import Inputs', 'because: ' + action); }
    return { ok: true, run: log(r, by, action, note) }; }

  function setIncluded(run, by, empNo, flag, reason) {
    if (!(empNo in run.included)) return fail('Unknown employee', 'UNKNOWN_EMP'); if (!flag && !(reason || '').trim()) return fail('An exclusion reason is required', 'REASON_REQUIRED');
    return mutate(run, by, flag ? 'Included employee' : 'Excluded employee', empNo + (flag ? '' : ': ' + reason), (r) => { r.included[empNo] = !!flag; if (flag) delete r.exclusionReason[empNo]; else r.exclusionReason[empNo] = reason; }); }
  function setInput(run, by, empNo, input) {
    if (!run.included[empNo]) return fail('Employee is not included in this run', 'NOT_INCLUDED'); const u = input.unpaidLeaveDays;
    if (!(typeof u === 'number' && isFinite(u) && u >= 0 && u <= 31)) return fail('Unpaid leave days must be a number from 0 to 31', 'INVALID_INPUT');
    return mutate(run, by, 'Set unpaid leave days', empNo + ' = ' + u, (r) => { r.inputs[empNo] = Object.assign({}, r.inputs[empNo], { unpaidLeaveDays: u }); }); }
  function addOvertime(run, by, e) {
    const p = periodDays(run.period); if (!run.included[e.empNo]) return fail('Employee is not included in this run', 'NOT_INCLUDED');
    if (D.parse(e.date) === null || e.date < p.from || e.date > p.to) return fail('Overtime date must be inside ' + run.period, 'INVALID_INPUT');
    if (!/^\d{2}:\d{2}$/.test(e.start || '') || !/^\d{2}:\d{2}$/.test(e.end || '')) return fail('Start/end must be HH:MM', 'INVALID_INPUT');
    if (!['regular', 'restDay', 'publicHoliday'].includes(e.dayType)) return fail('Invalid day type', 'INVALID_INPUT');
    if (run.overtime.some(o => o.empNo === e.empNo && o.date === e.date && o.start === e.start && o.end === e.end)) return fail('Duplicate overtime entry (same employee, date and times)', 'DUPLICATE_OVERTIME_ENTRY');
    return mutate(run, by, 'Added overtime entry', e.empNo + ' ' + e.date + ' ' + e.start + '-' + e.end, (r) => { r.overtime.push({ id: 'OT-' + (r.overtime.length + 1) + '-' + e.date, empNo: e.empNo, date: e.date, start: e.start, end: e.end, dayType: e.dayType, approved: !!e.approved, shiftWorker: !!e.shiftWorker, compensation: e.compensation || 'cash' }); }); }
  function removeOvertime(run, by, id) { if (!run.overtime.some(o => o.id === id)) return fail('Entry not found', 'NOT_FOUND'); return mutate(run, by, 'Removed overtime entry', id, (r) => { r.overtime = r.overtime.filter(o => o.id !== id); }); }

  const exKey = (x) => x.code + '|' + x.empNo + '|' + x.msg;
  function addEx(list, code, empNo, msg, source) { list.push({ id: '', code, severity: isBlocking(code) ? 'blocking' : 'warning', empNo: empNo || '', msg, suggestion: SUGGEST[code] || 'Review and document the resolution.', status: 'Open', note: '', resolvedBy: '', source: source || 'system' }); }
  function carryOver(run, fresh) { const mem = run.exMemory || {}; fresh.forEach(x => { const o = mem[exKey(x)]; if (o) { x.status = o.status; x.note = o.note; x.resolvedBy = o.resolvedBy; } });
    const manual = run.exceptions.filter(x => x.source === 'manual'); const all = fresh.concat(manual); all.forEach((x, i) => { x.id = 'EX-' + String(i + 1).padStart(3, '0'); }); return all; }
  function basicAt(emp, comps, date) { const c = (comps || []).find(x => x.status === 'Approved' && x.category === 'basic' && x.effectiveFrom <= date && (!x.effectiveTo || x.effectiveTo >= date)); return c ? c.amount : emp.basic; }

  function validateEmployees(run, ctx) {
    const ex = []; const p = periodDays(run.period); const inc = ctx.employees.filter(e => run.included[e.empNo]); const ids = new Map();
    inc.forEach(e => { ids.set(e.iban, (ids.get(e.iban) || []).concat(e.empNo));
      const sd = D.parse(e.joinDate), cs = D.parse(e.contractStart), ce = D.parse(e.contractEnd);
      if (sd === null || cs === null || ce === null || ce <= cs) addEx(ex, 'INVALID_CONTRACT_DATES', e.empNo, 'Invalid or inconsistent joining/contract dates');
      if (!Model.DAYS.includes(e.restDay)) addEx(ex, 'MISSING_WORK_SCHEDULE', e.empNo, 'Weekly rest day / work schedule is missing');
      if (!/^TRAINING-IBAN-\d{4}$/.test(e.iban || '')) addEx(ex, 'INVALID_BANK_DATA', e.empNo, 'Payment identifier is not in the synthetic training format');
      const s = Model.engineSupport(e); if (!s.supported) addEx(ex, 'UNSUPPORTED_REGIME', e.empNo, s.reason);
      const d = Model.documentStatus(e.permitExpiry, p.to); if (d.code === 'EXPIRED') addEx(ex, 'PERMIT_EXPIRED', e.empNo, 'Work permit / ID ' + d.label + ' (relative to period end)'); else if (d.code === 'EXPIRING') addEx(ex, 'PERMIT_EXPIRING', e.empNo, 'Work permit / ID ' + d.label);
      [['emiratesId', 'EID'], ['passport', 'PASSPORT'], ['visa', 'VISA']].forEach(function (pr) { const T = Model.DOC_TYPES[pr[0]]; if (!T || !e[T.expField]) return; const ds = Model.documentStatus(e[T.expField], p.to);
        if (ds.code === 'EXPIRED') addEx(ex, pr[1] + '_EXPIRED', e.empNo, T.label + ' ' + ds.label + ' (relative to period end)'); else if (ds.code === 'EXPIRING') addEx(ex, pr[1] + '_EXPIRING', e.empNo, T.label + ' ' + ds.label); });
      if (e.category === 'national') { const gx = Pension.monthly(e, run.period); const pe = Rules.getRule('UAE-EMIRATISATION-2022').params;
        if (!e.gpssaFirstInsuredDate) { const dl = Pension.registrationDeadline(e.joinDate); addEx(ex, 'GPSSA_REGISTRATION_MISSING', e.empNo, 'No GPSSA registration recorded' + (dl && dl < p.to ? ' (registration was due by ' + dl + ')' : '')); }
        else if (gx.ok && gx.warnings && gx.warnings.some(w => /^SALARY_DIFFERS_FROM_REGISTERED/.test(w))) addEx(ex, 'GPSSA_SALARY_CHANGED', e.empNo, 'Current fixed pay differs from the registered contribution salary');
        if (p.to >= pe.minSalaryFrom && Pension.grossFixed(e) < pe.minEmiratiSalaryAed) addEx(ex, 'EMIRATI_BELOW_MIN_WAGE', e.empNo, 'Fixed monthly pay is below AED ' + pe.minEmiratiSalaryAed.toLocaleString('en-US')); }
      if (Model.documentChecks) Model.documentChecks(e, p.to).forEach(function (c) { if (c.required && c.status.code === 'MISSING' && c.type !== 'workPermit') addEx(ex, 'DOCUMENT_MISSING', e.empNo, c.label + ' expiry is not on file'); });
      if ((e.lastWorkingDay || e.contractEnd) >= p.from && (e.lastWorkingDay || e.contractEnd) < p.to) addEx(ex, 'CONTRACT_ENDS_IN_PERIOD', e.empNo, 'Employment ends ' + (e.lastWorkingDay || e.contractEnd) + ' (partial period)'); });
    ids.forEach((list, id) => { if (list.length > 1) list.forEach(n => addEx(ex, 'DUPLICATE_PAYMENT_ID', n, 'Payment identifier ' + id + ' is shared by ' + list.join(', '))); });
    return ex;
  }
  function hoursChecks(run, ctx, ex) {
    const cfg = Object.assign({ normalHoursPerDay: 8, scheduledDaysPerWeek: 5, ramadanPeriods: [] }, run.hoursSettings || {});
    const prevOt = (ctx.previousRun && ctx.previousRun.overtime) || []; const byEmp = {};
    run.overtime.forEach(o => { if (run.included[o.empNo]) (byEmp[o.empNo] = byEmp[o.empNo] || []).push(o); });
    Object.keys(byEmp).forEach(no => { const emp = ctx.employees.find(e => e.empNo === no); if (!emp) return; const list = byEmp[no];
      if (Hours.isExempt(emp.hoursCategory)) addEx(ex, 'OT_EXEMPT_CATEGORY', no, 'Category "' + Hours.HOURS_CATEGORIES[emp.hoursCategory] + '" is excluded from maximum working hours');
      else { list.forEach(o => { if (o.dayType === 'regular' && Hours.isRamadan(o.date, cfg.ramadanPeriods)) addEx(ex, 'RAMADAN_OT_REVIEW', no, 'Overtime ' + o.date + ' ' + o.start + '–' + o.end + ' is in Ramadan: normal hours that day are ' + Hours.normalHoursOn(o.date, cfg) + 'h'); });
        const t = Hours.threeWeekHours(list.concat(prevOt.filter(x => x.empNo === no)), cfg);
        if (t.exceeded) addEx(ex, 'EXCEEDS_144H_3WEEKS', no, 'About ' + t.max + 'h worked in ' + t.window + ' exceeds the ' + t.limit + 'h limit per 3 weeks'); }
      if (emp.outdoorWorker) list.forEach(o => { const m = Hours.middayOverlap(o.date, o.start, o.end); if (m > 0) addEx(ex, 'MIDDAY_BREAK_CONFLICT', no, 'Overtime ' + o.date + ' ' + o.start + '–' + o.end + ' overlaps the 12:30–15:00 midday break by ' + m + ' min'); }); });
  }
  function overtimeComps(run, ctx, ex) {
    const out = []; const warnedRule = new Set(); hoursChecks(run, ctx, ex);
    run.overtime.forEach((o, i) => { const emp = ctx.employees.find(e => e.empNo === o.empNo); if (!emp || !run.included[o.empNo]) return; const comps = ctx.compsByEmp[o.empNo] || [];
      const r = Engine.overtime({ regime: emp.regime, workerCategory: emp.category, workDate: o.date, basicMonthly: basicAt(emp, comps, o.date), eligible: emp.overtimeEligible, approved: o.approved, dayType: o.dayType, startTime: o.start, endTime: o.end, shiftWorker: o.shiftWorker, compensation: o.compensation });
      if (!r.ok) { addEx(ex, r.errors[0].code === 'UNSUPPORTED_REGIME' ? 'UNSUPPORTED_REGIME' : 'OT_INELIGIBLE', o.empNo, 'Overtime ' + o.date + ': ' + r.errors[0].msg); return; }
      (r.warnings || []).forEach(w => { if (/UNAPPROVED_OVERTIME/.test(w)) addEx(ex, 'UNAPPROVED_OVERTIME', o.empNo, 'Overtime ' + o.date + ' ' + o.start + '–' + o.end + ' has no approval'); else if (/excluded from overtime/.test(w)) addEx(ex, 'OT_INELIGIBLE', o.empNo, 'Employee is not overtime-eligible (entry ' + o.date + ')'); else if (/EXCEEDS_DAILY_CAP/.test(w)) addEx(ex, 'EXCEEDS_DAILY_CAP', o.empNo, 'Overtime ' + o.date + ': ' + w);
        else if (/status is/.test(w) && !warnedRule.has(r.ruleId)) { warnedRule.add(r.ruleId); addEx(ex, 'RULE_NOT_VERIFIED', '', w); } });
      if (r.payFils > 0) out.push({ empNo: o.empNo, comp: { id: 'ot-' + i, code: 'OT_' + (i + 1), description: 'Overtime ' + o.date + ' ' + o.start + '–' + o.end, type: 'earning', category: 'overtime', calc: 'fixed', amount: r.payFils / 100, frequency: 'per-period', effectiveFrom: o.date, effectiveTo: null, affectsGross: true, status: 'Approved', source: 'Overtime engine' }, detail: r }); });
    return out;
  }
  function leaveSnapshot(run, ctx, ex) {
    const snap = {}; const recsAll = ctx.leaveRecords || [];
    ctx.employees.filter(e => run.included[e.empNo]).forEach(e => { const imp = Leave.payrollImpact({ records: recsAll.filter(r => r.empNo === e.empNo), period: run.period, joinDate: e.joinDate, probationMonths: e.probationMonths, sickYearBasis: (run.leaveSettings || {}).sickYearBasis });
      snap[e.empNo] = { unpaidDays: imp.unpaidDays, halfPayDays: imp.halfPayDays, details: imp.details, pendingIds: imp.pendingIds };
      imp.issues.forEach(i => addEx(ex, i.code, e.empNo, i.msg)); });
    return snap;
  }
  function computeEmp(run, emp, ctx, ot, stage) {
    const y = +run.period.slice(0, 4), m = +run.period.slice(5, 7); let comps = (ctx.compsByEmp[emp.empNo] || []).slice();
    const mine = ot.filter(o => o.empNo === emp.empNo); comps = comps.concat(mine.map(o => o.comp)); if (stage === 'earnings') comps = comps.filter(c => c.type === 'earning');
    const ls = (run.leaveSnapshot || {})[emp.empNo] || { unpaidDays: 0, halfPayDays: 0 };
    const res = Pay.resolveMonth(emp, comps, y, m, { proRataBasis: run.proRataBasis, unpaidLeaveDays: stage === 'earnings' ? 0 : ((run.inputs[emp.empNo] || {}).unpaidLeaveDays || 0) + ls.unpaidDays, halfPayDays: stage === 'earnings' ? 0 : ls.halfPayDays });
    if (emp.category === 'national' && stage !== 'earnings' && res.employmentDaysInMonth > 0) { const gx = Pension.monthly(emp, run.period);
      if (gx.ok) { res.employer = { due: gx.due, regime: gx.regime, salaryFils: gx.salaryFils || 0, employerFils: gx.due ? gx.employerFils : 0, governmentFils: gx.due ? gx.governmentFils : 0, note: gx.reason };
        if (gx.due) { res.lines.push({ code: 'GPSSA_EMP', description: 'GPSSA pension contribution (employee share)', type: 'deduction', category: 'gpssa', frequency: 'monthly', affectsGross: false, source: 'Rule UAE-GPSSA-2023 (Needs Review)', fils: gx.employeeFils, inputs: { contributionSalaryFils: gx.salaryFils, regime: gx.regime }, formula: 'contribution salary × employee rate', rounding: 'half-up to 1 fils', explanation: gx.steps.join(' | ') }); res.deductionsFils += gx.employeeFils; res.netFils -= gx.employeeFils; } } }
    res.lines.forEach(l => { const o = mine.find(x => x.comp.code === l.code); if (o) { l.explanation = o.detail.steps.join(' | '); l.formula = 'Overtime engine (' + o.detail.ruleId + ')'; l.inputs = { minutes: o.detail.minutes, nightMinutes: o.detail.nightMinutes }; } });
    return res;
  }
  function reconcile(run, ctx) {
    const emps = ctx.employees.filter(e => run.included[e.empNo]); const rows = emps.map(e => ({ empNo: e.empNo, name: e.name, department: e.department, grossFils: run.results[e.empNo].grossFils, deductionsFils: run.results[e.empNo].deductionsFils, reimbursementsFils: run.results[e.empNo].reimbursementsFils || 0, netFils: run.results[e.empNo].netFils }));
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0); const lineNet = emps.reduce((a, e) => a + run.results[e.empNo].lines.reduce((s, l) => s + (l.type === 'earning' ? l.fils : -l.fils), 0), 0);
    const byDept = {}; rows.forEach(r => { const d = byDept[r.department] = byDept[r.department] || { count: 0, grossFils: 0, deductionsFils: 0, netFils: 0 }; d.count++; d.grossFils += r.grossFils; d.deductionsFils += r.deductionsFils; d.netFils += r.netFils; });
    let roundingFils = 0; emps.forEach(e => run.results[e.empNo].lines.forEach(l => { if (l.inputs && l.inputs.monthlyAmountAed !== undefined && l.inputs.activeDays !== undefined && l.inputs.divisor) { const exact = Money.toFils(l.inputs.monthlyAmountAed) * Math.min(l.inputs.activeDays, l.inputs.divisor) / l.inputs.divisor; roundingFils += (l.type === 'earning' ? 1 : -1) * (l.fils - exact); } }));
    const deptNet = Object.values(byDept).reduce((a, d) => a + d.netFils, 0);
    const prev = ctx.previousRun && ctx.previousRun.closed && ctx.previousRun.reconciliation ? ctx.previousRun.reconciliation : null; let comparison = null;
    if (prev) { const pm = new Map(prev.rows.map(r => [r.empNo, r])); const changes = rows.map(r => { const p0 = pm.get(r.empNo); return { empNo: r.empNo, previousNetFils: p0 ? p0.netFils : null, netFils: r.netFils, diffFils: r.netFils - (p0 ? p0.netFils : 0), status: p0 ? 'continuing' : 'new joiner' }; });
      prev.rows.forEach(p0 => { if (!rows.some(r => r.empNo === p0.empNo)) changes.push({ empNo: p0.empNo, previousNetFils: p0.netFils, netFils: 0, diffFils: -p0.netFils, status: 'left / excluded' }); });
      comparison = { previousRunId: ctx.previousRun.id, previousNetFils: prev.netFils, netFils: sum('netFils'), diffFils: sum('netFils') - prev.netFils, changes }; }
    return { rows, employeeCount: rows.length, grossFils: sum('grossFils'), deductionsFils: sum('deductionsFils'), reimbursementsFils: sum('reimbursementsFils'), netFils: sum('netFils'), employerPensionFils: emps.reduce((a, e) => a + ((run.results[e.empNo].employer || {}).employerFils || 0), 0), governmentPensionFils: emps.reduce((a, e) => a + ((run.results[e.empNo].employer || {}).governmentFils || 0), 0), sumOfLinesNetFils: lineNet, differenceFils: sum('netFils') - lineNet, deptDifferenceFils: sum('netFils') - deptNet, byDepartment: byDept, byLegalEntity: { [run.legalEntity]: sum('netFils') }, period: run.period, roundingDifferenceFils: Math.round(roundingFils * 1000) / 1000, comparison };
  }
  function buildPayslips(run, ctx) { return ctx.employees.filter(e => run.included[e.empNo]).map(e => { const r = run.results[e.empNo]; return { empNo: e.empNo, name: e.name, department: e.department, title: e.title, joinDate: e.joinDate, paymentId: e.iban, bankName: e.bankName, period: run.period, legalEntity: run.legalEntity, payrollEntity: run.payrollEntity, lines: clone(r.lines), grossFils: r.grossFils, reimbursementsFils: r.reimbursementsFils || 0, deductionsFils: r.deductionsFils, netFils: r.netFils, paymentStatus: 'Prepared (training — no payment made)', policyVersion: run.policyVersion, ruleSnapshot: run.ruleSnapshot, disclaimer: 'TRAINING / SIMULATED payslip. Fictional data.' }; }); }
  function buildRegister(run, ctx) { const rows = ctx.employees.filter(e => run.included[e.empNo] && run.results[e.empNo].netFils > 0).map(e => ({ empNo: e.empNo, name: e.name, paymentId: e.iban, netFils: run.results[e.empNo].netFils }));
    return { label: 'TRAINING / SIMULATED — NOT A WPS SIF FILE — NOT SUBMITTED TO ANY BANK OR AUTHORITY', specification: 'None: official SIF specification not retrieved (rule UAE-WPS-SIF is Unverified)', period: run.period, entity: run.payrollEntity, currency: 'AED', rows, count: rows.length, totalFils: rows.reduce((a, r) => a + r.netFils, 0) }; }
  function checkOutput(run) { const ex = []; const reg = run.register; const expected = Object.keys(run.results).filter(n => run.included[n] && run.results[n].netFils > 0);
    const expTotal = expected.reduce((a, n) => a + run.results[n].netFils, 0);
    if (!reg) addEx(ex, 'WPS_REGISTER_MISMATCH', '', 'No training register prepared'); else {
      if (reg.count !== expected.length || reg.rows.length !== expected.length) addEx(ex, 'WPS_REGISTER_MISMATCH', '', 'Employee count: register ' + reg.rows.length + ' vs payroll ' + expected.length);
      const total = reg.rows.reduce((a, r) => a + r.netFils, 0); if (total !== expTotal || reg.totalFils !== expTotal) addEx(ex, 'WPS_REGISTER_MISMATCH', '', 'Total: register ' + Money.fmt(total) + ' vs payroll ' + Money.fmt(expTotal));
      Engine.findDuplicates(reg.rows, r => r.paymentId).forEach(d => addEx(ex, 'WPS_DUPLICATE_RECORD', '', 'Duplicate payment identifier ' + d.key));
      reg.rows.forEach(r => { if (!r.paymentId || !r.empNo || !(r.netFils > 0)) addEx(ex, 'WPS_MISSING_FIELD', r.empNo, 'Missing identifier, employee number or amount'); }); }
    return { ok: ex.length === 0, exceptions: ex }; }

  /* Derived view of the WPS timing of a run (null until a payment date is recorded). Not an input to payroll, never blocks. */
  function wpsTiming(run, ctx) {
    if (!Wps || !run.wpsPaymentDate) return null; let tm; try { tm = Wps.timing({ period: run.period, paymentDate: run.wpsPaymentDate }); } catch (e) { return null; }
    const workers = ctx && ctx.employees ? ctx.employees.filter(e => run.included[e.empNo]).length : 0;
    return Object.assign({ thresholdPct: Wps.thresholdPct(run.period), workers, measures: tm.applicable && tm.late ? Wps.enforcement(tm.daysLate, { workers }) : [] }, tm);
  }
  const lateMsg = (tm) => 'Wages for the period were due ' + tm.dueDate + ' and are recorded as paid ' + tm.paymentDate + ' (' + tm.daysLate + ' day' + (tm.daysLate === 1 ? '' : 's') + ' late). ' + tm.measures.filter(x => x.day > 0).map(x => 'From day ' + x.day + ': ' + x.measure).join('; ');

  /* Record when the WPS transfer is made (not a payroll input, so it does not rewind the run). */
  function setPaymentDate(run, by, iso) {
    if (run.closed) return fail('Run is closed', 'RUN_CLOSED'); if (!Wps) return fail('WPS timing module not loaded', 'NO_MODULE');
    if (iso) { try { Wps.timing({ period: run.period, paymentDate: iso }); } catch (e) { return fail('Enter the payment date as YYYY-MM-DD', 'BAD_DATE'); } }
    const r = clone(run); r.wpsPaymentDate = iso || ''; return { ok: true, run: log(r, by, iso ? 'WPS payment date recorded' : 'WPS payment date cleared', iso || '') };
  }

  function blockingOpen(run) { return run.exceptions.filter(x => x.severity === 'blocking' && x.status === 'Open'); }
  function advance(run, ctx) {
    if (run.closed) return fail('Run is closed', 'RUN_CLOSED'); const r = clone(run); const by = ctx.user, now = ctx.now; const from = r.stateIndex, to = from + 1; if (to >= STATES.length) return fail('Already at the final state', 'FINAL');
    const target = STATES[to];
    if (target === 'Import Inputs') { if (!Object.values(r.included).some(Boolean)) return fail('Include at least one employee', 'NO_EMPLOYEES'); }
    if (target === 'Validate Employees') { const vex = validateEmployees(r, ctx); r.leaveSnapshot = leaveSnapshot(r, ctx, vex); r.exceptions = carryOver(r, vex); }
    if (target === 'Calculate Earnings') { const ot = overtimeComps(r, ctx, []); r.results = {}; ctx.employees.filter(e => r.included[e.empNo]).forEach(e => { const x = computeEmp(r, e, ctx, ot, 'earnings'); r.results[e.empNo] = { earningsFils: x.grossFils + (x.reimbursementsFils || 0), lines: x.lines, grossFils: x.grossFils, deductionsFils: 0, netFils: x.netFils, stage: 'earnings' }; }); }
    if (target === 'Calculate Deductions' || target === 'Apply Approved Adjustments') { const ex = []; const ot = overtimeComps(r, ctx, ex); ctx.employees.filter(e => r.included[e.empNo]).forEach(e => { const x = computeEmp(r, e, ctx, ot, 'full'); r.results[e.empNo] = { earningsFils: x.grossFils + (x.reimbursementsFils || 0), lines: x.lines, grossFils: x.grossFils, reimbursementsFils: x.reimbursementsFils || 0, deductionsFils: x.deductionsFils, netFils: x.netFils, employer: x.employer || null, stage: target === 'Calculate Deductions' ? 'deductions' : 'final', calc: { exceptions: x.exceptions, warnings: x.warnings } }; });
      if (target === 'Apply Approved Adjustments') { const fresh = r.exceptions.filter(x => x.source === 'system' && ['INVALID_CONTRACT_DATES', 'MISSING_WORK_SCHEDULE', 'INVALID_BANK_DATA', 'UNSUPPORTED_REGIME', 'PERMIT_EXPIRED', 'PERMIT_EXPIRING', 'GPSSA_REGISTRATION_MISSING', 'GPSSA_SALARY_CHANGED', 'EMIRATI_BELOW_MIN_WAGE', 'RAMADAN_OT_REVIEW', 'EXCEEDS_144H_3WEEKS', 'OT_EXEMPT_CATEGORY', 'MIDDAY_BREAK_CONFLICT', 'EID_EXPIRED', 'EID_EXPIRING', 'PASSPORT_EXPIRED', 'PASSPORT_EXPIRING', 'VISA_EXPIRED', 'VISA_EXPIRING', 'DOCUMENT_MISSING', 'CONTRACT_ENDS_IN_PERIOD', 'DUPLICATE_PAYMENT_ID', 'MISSING_LEAVE_APPROVAL', 'SICK_NO_MEDICAL_REPORT', 'LATE_NOTIFICATION', 'SICK_BEYOND_ENTITLEMENT', 'SICK_PROBATION_UNAUTHORISED'].includes(x.code) && !/^Overtime/.test(x.msg));
        const f2 = fresh.map(x => Object.assign({}, x)); ex.forEach(x => f2.push(x)); Object.keys(r.results).forEach(n => { r.results[n].calc.exceptions.forEach(x => addEx(f2, x.code, n, x.msg)); r.results[n].calc.warnings.forEach(w => addEx(f2, /PENDING_COMPONENT/.test(w) ? 'PENDING_COMPONENT' : 'RULE_NOT_VERIFIED', n, w)); });
        const seen = new Set(); const uniq = f2.filter(x => { const k = exKey(x); if (seen.has(k)) return false; seen.add(k); return true; }); r.exceptions = carryOver(r, uniq); } }
    if (target === 'Reconcile Totals') { if (blockingOpen(r).length) return fail(blockingOpen(r).length + ' blocking exception(s) are still Open; resolve or waive them (with a note) first', 'BLOCKING_EXCEPTIONS');
      const rec = reconcile(r, ctx); r.reconciliation = rec; if (rec.differenceFils !== 0 || rec.deptDifferenceFils !== 0) { addEx(r.exceptions, 'PAYROLL_MISMATCH', '', 'Net total ' + Money.fmt(rec.netFils) + ' vs sum of lines ' + Money.fmt(rec.sumOfLinesNetFils)); return fail('Totals do not reconcile', 'PAYROLL_MISMATCH'); }
      if (rec.comparison) rec.comparison.changes.forEach(c => { if (c.previousNetFils > 0 && Math.abs(c.diffFils) * 5 > c.previousNetFils) addEx(r.exceptions, 'VARIANCE_VS_PREVIOUS', c.empNo, 'Net changed ' + Money.fmt(c.diffFils) + ' vs previous run (' + c.status + ')'); }); }
    if (target === 'Manager Approval') { if (!r.reconciliation || r.reconciliation.differenceFils !== 0) return fail('Reconcile totals first', 'NOT_RECONCILED'); }
    if (target === 'Payroll Approval') { if (!r.approvals.manager) return fail('Manager approval is required', 'APPROVAL_REQUIRED'); }
    if (target === 'Generate Payslips') { if (!r.approvals.payroll) return fail('Payroll approval is required', 'APPROVAL_REQUIRED'); r.payslips = buildPayslips(r, ctx); }
    if (target === 'Prepare WPS Output') { r.register = buildRegister(r, ctx); }
    if (target === 'Reconcile Output') { const tm0 = wpsTiming(r, ctx); if (tm0 && tm0.applicable && tm0.late && !r.exceptions.some(x => x.code === 'WPS_LATE_PAYMENT')) { const lx = []; addEx(lx, 'WPS_LATE_PAYMENT', '', lateMsg(tm0)); r.exceptions.push(Object.assign(lx[0], { id: 'EX-' + String(r.exceptions.length + 1).padStart(3, '0') })); log(r, by, 'WPS late payment noted', tm0.daysLate + ' day(s) after ' + tm0.dueDate, now); } const c = checkOutput(r); r.outputCheck = { ok: c.ok, at: now || new Date().toISOString() }; if (!c.ok) { c.exceptions.forEach(x => { r.exceptions.push(Object.assign(x, { id: 'EX-' + String(r.exceptions.length + 1).padStart(3, '0') })); }); r.stateIndex = to; r.status = target; log(r, by, 'Output reconciliation FAILED', c.exceptions.map(x => x.msg).join('; '), now); return { ok: false, error: 'Output does not reconcile: ' + c.exceptions.map(x => x.msg).join('; '), code: 'OUTPUT_MISMATCH', run: r }; } }
    if (target === 'Close Period') { if (!r.outputCheck || !r.outputCheck.ok) return fail('Output reconciliation has not passed', 'OUTPUT_NOT_RECONCILED'); r.closed = true; r.closedAt = now || new Date().toISOString(); r.closedBy = by; }
    r.stateIndex = to; r.status = target; log(r, by, 'Moved to ' + target, '', now); return { ok: true, run: r };
  }
  function resolveException(run, by, id, status, note) { if (run.closed) return fail('Run is closed', 'RUN_CLOSED'); if (!['Resolved', 'Waived'].includes(status)) return fail('Status must be Resolved or Waived', 'INVALID');
    if (!(note || '').trim()) return fail('A note is required to ' + status.toLowerCase() + ' an exception', 'NOTE_REQUIRED'); const r = clone(run); const x = r.exceptions.find(e => e.id === id); if (!x) return fail('Exception not found', 'NOT_FOUND');
    if (r.approvals.manager || r.approvals.payroll) return fail('Run is approved; rewind first', 'RUN_APPROVED'); x.status = status; x.note = note; x.resolvedBy = by; r.exMemory = r.exMemory || {}; r.exMemory[exKey(x)] = { status, note, resolvedBy: by }; return { ok: true, run: log(r, by, 'Exception ' + status.toLowerCase(), id + ' ' + x.code + ': ' + note) }; }
  function approveStage(run, stage, by) { if (run.closed) return fail('Run is closed', 'RUN_CLOSED'); const r = clone(run);
    if (stage === 'manager') { if (r.status !== 'Manager Approval') return fail('Run is not awaiting manager approval', 'WRONG_STATE'); if (by === r.createdBy) return fail('Maker-checker: the run creator cannot give manager approval', 'MAKER_CHECKER'); r.approvals.manager = { by, at: new Date().toISOString() }; }
    else if (stage === 'payroll') { if (r.status !== 'Payroll Approval') return fail('Run is not awaiting payroll approval', 'WRONG_STATE'); if (by === r.createdBy || by === (r.approvals.manager || {}).by) return fail('Maker-checker: payroll approver must differ from the creator and the manager approver', 'MAKER_CHECKER'); r.approvals.payroll = { by, at: new Date().toISOString() }; }
    else return fail('Unknown stage', 'INVALID'); return { ok: true, run: log(r, by, stage + ' approval given') }; }
  function rewind(run, by, toState, reason) { if (run.closed) return fail('Run is closed; use the reopen workflow', 'RUN_CLOSED'); if (!(reason || '').trim()) return fail('A reason is required to rewind', 'REASON_REQUIRED');
    const to = IX(toState); if (to < IX('Import Inputs') || to >= run.stateIndex) return fail('Can only rewind to an earlier state from Import Inputs onward', 'INVALID'); const r = clone(run);
    if (r.payslips || r.register) r.versions.push({ archivedAt: new Date().toISOString(), reason: 'rewind: ' + reason, payslips: r.payslips, register: r.register, approvals: r.approvals });
    resetDownstream(r, to); return { ok: true, run: log(r, by, 'Rewound to ' + toState, reason) }; }
  function requestReopen(run, by, reason) { if (!run.closed) return fail('Only a closed run can be reopened', 'NOT_CLOSED'); if (!(reason || '').trim()) return fail('A reason is required', 'REASON_REQUIRED'); if (run.reopen && run.reopen.status === 'Requested') return fail('A reopen request is already pending', 'PENDING');
    const r = clone(run); r.reopen = { status: 'Requested', by, reason, at: new Date().toISOString() }; return { ok: true, run: log(r, by, 'Reopen requested', reason) }; }
  function decideReopen(run, by, approve, note) { if (!run.reopen || run.reopen.status !== 'Requested') return fail('No pending reopen request', 'NO_REQUEST'); if (by === run.reopen.by) return fail('Maker-checker: the requester cannot approve their own reopen', 'MAKER_CHECKER'); const r = clone(run);
    if (!approve) { r.reopen = Object.assign(r.reopen, { status: 'Denied', decidedBy: by, note: note || '' }); return { ok: true, run: log(r, by, 'Reopen denied', note) }; }
    r.versions.push({ version: r.reopenCount + 1, archivedAt: new Date().toISOString(), reason: r.reopen.reason, closedAt: r.closedAt, results: r.results, reconciliation: r.reconciliation, payslips: r.payslips, register: r.register, approvals: r.approvals });
    r.reopenCount++; r.closed = false; r.closedAt = null; r.reopen = Object.assign(r.reopen, { status: 'Approved', decidedBy: by }); resetDownstream(r, IX('Review Exceptions')); r.stateIndex = IX('Review Exceptions'); r.status = STATES[r.stateIndex];
    return { ok: true, run: log(r, by, 'Reopened for correction', 'version ' + r.reopenCount + ' archived; ' + r.reopen.reason) }; }
  /* Preview only: what would a fresh calculation give today, vs the frozen result? Never mutates the run. */
  function recalcPreview(run, ctx) { const fresh = clone(run); fresh.leaveSnapshot = leaveSnapshot(fresh, ctx, []); const ot = overtimeComps(fresh, ctx, []); const out = []; ctx.employees.filter(e => run.included[e.empNo]).forEach(e => { const cur = computeEmp(fresh, e, ctx, ot, 'full'); const frozen = run.results && run.results[e.empNo]; const f = frozen ? frozen.netFils : 0; if (cur.netFils !== f) out.push({ empNo: e.empNo, frozenNetFils: f, currentNetFils: cur.netFils, diffFils: cur.netFils - f }); }); return { changed: out, note: 'Preview only. The frozen result is unchanged; correct it via the audited reopen workflow.' }; }
  /* TRAINING register as CSV. Cells that a spreadsheet could treat as a formula are neutralised with a leading apostrophe. */
  function registerCsv(reg) {
    const cell = (v) => { let x = String(v === undefined || v === null ? '' : v); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const head = ['# ' + reg.label, '# Specification: ' + reg.specification, '# Period ' + reg.period + ' | ' + reg.entity + ' | ' + reg.currency + ' | ' + reg.count + ' records | total ' + Money.fmt(reg.totalFils)];
    return head.map(cell).concat(['employee_no,employee_name,synthetic_payment_id,amount_aed'], reg.rows.map(r => [r.empNo, r.name, r.paymentId, (r.netFils / 100).toFixed(2)].map(cell).join(','))).join('\r\n') + '\r\n';
  }
  const api = { registerCsv, STATES, createRun, setIncluded, setInput, setPaymentDate, wpsTiming, addOvertime, removeOvertime, advance, resolveException, approveStage, rewind, requestReopen, decideReopen, recalcPreview, blockingOpen, isBlocking };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeRun = api;
})(typeof self !== 'undefined' ? self : this);
