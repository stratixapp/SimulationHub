/* Dot Ecosystem UAE leave engine — annual leave, leave pay, sick leave, maternity/bereavement/parental/study/unpaid leave.
 * Pure: no DOM, no storage. Dates are ISO strings. Day quantities are kept exact in units of 1/365 day where a fraction can
 * arise; money is integer fils. TRAINING / SIMULATED. Entitlement (days) and salary (money) are separate functions on purpose. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const Rules = req ? require('./uae-rules.js') : root.UaeRules;
  const { Money, D } = Engine;
  const DAYMS = 86400000, U = 365; // U = units per day
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dn = (s) => Math.round(D.parse(s) / DAYMS), iso = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(dn(s) + n);
  const eachDay = (a, b) => { const o = []; for (let i = dn(a); i <= dn(b); i++) o.push(iso(i)); return o; };
  const isRest = (s, rest) => WEEK[new Date(D.parse(s)).getUTCDay()] === rest;
  const fail = (code, msg, extra) => Object.assign({ ok: false, code, error: msg, errors: [{ code, msg }] }, extra || {});
  const ACTIVE = (r) => r.status === 'Requested' || r.status === 'Approved';
  const hist = (r, by, action, note) => { r.history = (r.history || []).concat([{ at: new Date().toISOString(), by, action, note: note || '' }]); return r; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fmtDays = (units) => (units / U).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');

  function scope(kind, inp, date, warnings) {
    if (inp.regime !== 'mainland-private') return fail('UNSUPPORTED_REGIME', 'Regime "' + inp.regime + '" has no verified leave rules');
    if ((inp.workerCategory || 'foreign-full-time') === 'part-time') return fail('UNSUPPORTED_WORK_PATTERN', 'Part-time leave follows the Implementing Regulation (Art. 29(2)); not modelled');
    const rule = Rules.ruleForDate(kind, inp.regime, date); if (!rule) return fail('NO_RULE', 'No ' + kind + ' rule effective on ' + date);
    if (rule.status !== 'Verified') (warnings || []).push('Rule ' + rule.id + ' status is "' + rule.status + '" (' + (rule.openIssues || []).length + ' open issues) — estimate only.');
    return { ok: true, rule };
  }

  /* ---------- day counting ---------- */
  function countDates(from, to, o) { // o: {basis:'calendar'|'working', restDay, holidays:[], holidaysCountAsLeave}
    const hol = new Set(o.holidays || []); return eachDay(from, to).filter(d => {
      if (o.basis === 'working') { if (isRest(d, o.restDay)) return false; if (hol.has(d) && !o.holidaysCountAsLeave) return false; }
      return true; }); }
  function workingDaysAfter(startIso, endIso, restDay, holidays) { // working days in (start, end]
    const hol = new Set(holidays || []); if (dn(endIso) <= dn(startIso)) return 0; return eachDay(addDays(startIso, 1), endIso).filter(d => !isRest(d, restDay) && !hol.has(d)).length; }

  /* ---------- annual leave entitlement (days x 365 units) ---------- */
  function accruedUnits(serviceDays, p, contractAnnualDays) {
    if (serviceDays <= p.shortYearMinServiceDays) return 0;
    if (serviceDays < p.yearDays) return p.shortYearDaysPerMonth * Math.floor(serviceDays / p.monthDays) * U;
    return Math.max(p.daysPerYear, contractAnnualDays || 0) * serviceDays; // days x 365 units == perYear * serviceDays
  }
  const unpaidServiceDays = (records, upTo) => records.filter(r => r.status === 'Approved' && (r.type === 'unpaid' || r.type === 'hajj')).reduce((a, r) => a + (r.countedDates || []).filter(d => d <= upTo).length, 0);
  function serviceDaysAt(inp, date) { if (D.parse(date) === null || dn(date) < dn(inp.joinDate)) return 0; return D.inclusiveDays(inp.joinDate, date) - unpaidServiceDays(inp.records || [], date); }
  function accruedAt(inp, date, p) { return accruedUnits(serviceDaysAt(inp, date), p, inp.contractAnnualDays); }

  function lastAnniversary(joinDate, asOf) {
    if (D.parse(joinDate) === null || D.parse(asOf) === null) return null; const j = new Date(D.parse(joinDate)); const jy = j.getUTCFullYear(), jm = j.getUTCMonth(), jd = j.getUTCDate(); let last = null;
    for (let k = 1; k < 80; k++) { const d = Math.min(jd, new Date(Date.UTC(jy + k, jm + 1, 0)).getUTCDate()); const iso = new Date(Date.UTC(jy + k, jm, d)).toISOString().slice(0, 10); if (iso > asOf) break; last = iso; } return last;
  }
  function annualBalance(inp) {
    const warnings = [], steps = []; const sc = scope('annualLeave', inp, inp.asOf, warnings); if (!sc.ok) return sc; const p = sc.rule.params;
    if (D.parse(inp.joinDate) === null || D.parse(inp.asOf) === null) return fail('INVALID_DATE', 'Joining date or as-of date invalid');
    if (inp.contractAnnualDays && inp.contractAnnualDays < p.daysPerYear) warnings.push('CONTRACT_BELOW_STATUTORY_MIN: contract gives ' + inp.contractAnnualDays + ' days/year; statutory minimum ' + p.daysPerYear + ' applied (Art. 65(1))');
    const recs = (inp.records || []).filter(r => r.id !== inp.excludeId);
    const bs = inp.baseline && inp.baseline.date && D.parse(inp.baseline.date) !== null && dn(inp.baseline.date) >= dn(inp.joinDate) && dn(inp.baseline.date) <= dn(inp.asOf) ? inp.baseline : null;
    const serviceNow = serviceDaysAt(Object.assign({}, inp, { records: recs }), inp.asOf);
    const accNow = accruedAt(Object.assign({}, inp, { records: recs }), inp.asOf, p);
    steps.push('Service to ' + inp.asOf + ' = ' + serviceNow + ' days (unpaid leave excluded, Art. 33(2))');
    steps.push(serviceNow <= p.shortYearMinServiceDays ? 'Service ≤ ' + p.shortYearMinServiceDays + ' days (6 months): no annual-leave entitlement yet (Art. 29(1)(b))' : serviceNow < p.yearDays ? 'First year: ' + p.shortYearDaysPerMonth + ' days × ' + Math.floor(serviceNow / p.monthDays) + ' completed 30-day months (Art. 29(1)(b), Art. 67)' : 'Entitlement = ' + Math.max(p.daysPerYear, inp.contractAnnualDays || 0) + ' days × ' + serviceNow + ' / 365 service days (pro-rata policy; Art. 29(1)(a),(c))');
    let earned = accNow; let after = '';
    if (bs) { const accBase = accruedAt(Object.assign({}, inp, { records: recs }), bs.date, p); earned = bs.days * U + (accNow - accBase); after = bs.date; steps.push('Baseline ' + bs.days + ' days at ' + bs.date + ' + accrual since (' + fmtDays(accNow - accBase) + ' days)'); }
    const live = recs.filter(r => r.type === 'annual' && ACTIVE(r)); const cut = (d) => !after || d > after;
    const count = (statusSet, pred) => live.filter(r => statusSet.includes(r.status)).reduce((a, r) => a + (r.countedDates || []).filter(d => cut(d) && pred(d)).length, 0);
    const taken = count(['Approved'], d => d <= inp.asOf), booked = count(['Approved'], d => d > inp.asOf), pending = count(['Requested'], () => true);
    const encashed = recs.filter(r => r.type === 'encashment' && r.status === 'Approved' && cut(r.date || '9999')).reduce((a, r) => a + r.days, 0);
    const adj = recs.filter(r => r.type === 'adjustment' && r.status === 'Approved' && cut(r.date || '9999')).reduce((a, r) => a + r.days, 0);
    const availUnits = earned + adj * U - (taken + booked) * U - encashed * U; const forRequest = availUnits - pending * U;
    steps.push('Available = earned ' + fmtDays(earned) + ' + adjustments ' + adj + ' − taken ' + taken + ' − booked ' + booked + ' − encashed ' + encashed + ' = ' + fmtDays(availUnits) + ' days (pending requests ' + pending + ' reserved separately)');
    if (availUnits < 0) warnings.push('NEGATIVE_LEAVE_BALANCE: ' + fmtDays(availUnits) + ' days');
    if (!inp.noCarryCheck) { const A = lastAnniversary(inp.joinDate, inp.asOf);
      if (A && (!bs || dn(A) >= dn(bs.date))) { const b = annualBalance(Object.assign({}, inp, { asOf: A, noCarryCheck: true })); const lim = p.daysPerYear * p.carryForwardMaxFraction * U;
        if (b.ok && b.availableUnits > lim) warnings.push('CARRY_FORWARD_EXCEEDS_HALF: at the service anniversary ' + A + ' the unused balance was ' + fmtDays(b.availableUnits) + ' days; a worker may carry forward at most half of the annual leave (' + fmtDays(lim) + ' days) or agree a cash equivalent with the employer (Cabinet Res. 1/2022 Art. 19(1))'); } }
    if (availUnits > p.warnBalanceDays * U) warnings.push('LARGE_BALANCE: more than ' + p.warnBalanceDays + ' days accrued — Art. 29(8): employer may not prevent use of leave accrued for over two years; consider approved carry-forward or cash-out');
    return { ok: true, ruleId: sc.rule.id, earnedUnits: earned, takenDays: taken, bookedDays: booked, pendingDays: pending, encashedDays: encashed, adjustedDays: adj, availableUnits: availUnits, availableDays: availUnits / U, availableForRequestUnits: forRequest, serviceDays: serviceNow, steps, warnings };
  }

  /* ---------- leave salary (money) — separate from entitlement ---------- */
  function leaveSalary(inp) { // inp: {fullWageMonthly, basicMonthly, days, method:'during-leave-full-wage'|'payout-basic'}
    const p = Rules.getRule('UAE-AL-2022').params; const days = inp.days; if (!(days >= 0)) return fail('INVALID_DAYS', 'Days must be ≥ 0'); // days are taken to 3 decimals (exact for halves/quarters)
    if (inp.method === 'during-leave-full-wage') { const w = Money.toFils(inp.fullWageMonthly); if (w <= 0) return fail('MISSING_WAGE', 'Full monthly wage required');
      return { ok: true, fils: Money.divRound(w * Math.round(days * 1000), p.monthDays * 1000), basis: 'Full Wage (basic + cash allowances) — Art. 29(1)/(6), Art. 1; day = monthly / 30 (Art. 67)', steps: ['Leave pay = ' + Money.fmt(w) + ' × ' + days + ' / 30'], note: 'Informational: normally salary simply continues in payroll; this is the amount for paying leave in advance.' }; }
    if (inp.method === 'payout-basic') { const b = Money.toFils(inp.basicMonthly); if (b <= 0) return fail('MISSING_BASIC', 'Basic salary required');
      return { ok: true, fils: Money.divRound(b * Math.round(days * 1000), p.monthDays * 1000), basis: 'Basic wage — Art. 29(9); day = basic / 30 (Art. 67)', steps: ['Payout = ' + Money.fmt(b) + ' × ' + days + ' / 30'] }; }
    return fail('INVALID_METHOD', 'Unknown method');
  }

  /* ---------- requests & workflow ---------- */
  function probationEndOf(inp, p) { return addDays(inp.joinDate, (inp.probationMonths || 0) * (p ? p.probationMonthDays : 30)); }
  function requestLeave(inp) {
    // inp: {id, empNo, type, from, to, by, joinDate, probationMonths, restDay, holidays, basis, holidaysCountAsLeave, records, baseline, asOf, regime, workerCategory, contractAnnualDays,
    //  probationAgreement, initiatedBy, requestDate, allowNegative, sick:{medicalReport, notifiedOn, misconduct, workInjury, employerUnpaidGrant}, relation, proofProvided, birthDate, nationalFlag}
    const warnings = [];
    if (!inp.id || !inp.empNo) return fail('INVALID', 'Request needs an id and employee');
    if (D.parse(inp.from) === null || D.parse(inp.to) === null) return fail('INVALID_DATE', 'Valid from/to dates are required');
    if (dn(inp.to) < dn(inp.from)) return fail('DATE_ORDER', 'End date is before start date');
    const types = ['annual', 'sick', 'unpaid', 'hajj', 'maternity', 'bereavement', 'parental', 'study']; if (!types.includes(inp.type)) return fail('INVALID_TYPE', 'Unknown leave type');
    const kind = inp.type === 'annual' ? 'annualLeave' : inp.type === 'sick' ? 'sickLeave' : 'specialLeave'; const sc = scope(kind, inp, inp.from, warnings); if (!sc.ok) return sc; const p = sc.rule.params;
    const clash = (inp.records || []).find(r => ACTIVE(r) && r.empNo === inp.empNo && r.id !== inp.id && ['annual', 'sick', 'unpaid', 'hajj', 'maternity', 'bereavement', 'parental', 'study'].includes(r.type) && dn(r.from) <= dn(inp.to) && dn(inp.from) <= dn(r.to));
    if (clash) return fail('OVERLAP', 'Overlaps ' + clash.id + ' (' + clash.type + ' ' + clash.from + ' → ' + clash.to + ')');
    const rec = { id: inp.id, empNo: inp.empNo, type: inp.type, from: inp.from, to: inp.to, status: 'Requested', requestedBy: inp.by, requestedAt: inp.requestDate || null, history: [] };
    const cal = eachDay(inp.from, inp.to); const opts = { basis: inp.basis || 'calendar', restDay: inp.restDay, holidays: inp.holidays, holidaysCountAsLeave: inp.holidaysCountAsLeave !== false };
    const working = (a, b) => eachDay(a, b).filter(d => !isRest(d, inp.restDay) && !(inp.holidays || []).includes(d));
    if (inp.type === 'annual') {
      const pe = probationEndOf(inp); if (dn(inp.from) < dn(pe) && !inp.probationAgreement) return fail('LEAVE_DURING_PROBATION', 'Annual leave during probation needs the employer\'s agreement (Art. 29(3)); probation ends ' + pe);
      rec.countedDates = countDates(inp.from, inp.to, opts); rec.countBasis = opts.basis;
      if (!rec.countedDates.length) return fail('NO_LEAVE_DAYS', 'The chosen dates contain no countable leave days');
      const bal = annualBalance({ regime: inp.regime, workerCategory: inp.workerCategory, joinDate: inp.joinDate, asOf: inp.asOf || inp.from, records: inp.records, baseline: inp.baseline, contractAnnualDays: inp.contractAnnualDays, excludeId: inp.id });
      if (!bal.ok) return bal; bal.warnings.forEach(w => warnings.push(w));
      if (!inp.allowNegative && rec.countedDates.length * U > bal.availableForRequestUnits) return fail('INSUFFICIENT_BALANCE', 'Requested ' + rec.countedDates.length + ' day(s) but only ' + fmtDays(Math.max(bal.availableForRequestUnits, 0)) + ' available after pending requests');
      if (inp.initiatedBy === 'employer' && inp.requestDate && dn(inp.from) - dn(inp.requestDate) < 30) warnings.push('EMPLOYER_NOTICE_LT_1_MONTH: employer-set leave dates must be notified at least a month ahead (Art. 29(4))');
    } else if (inp.type === 'sick') {
      const s = inp.sick || {}; if (s.workInjury) return fail('WORK_INJURY_NOT_MODELLED', 'Work injury / occupational disease follows Art. 37 and is not modelled here');
      rec.countedDates = cal; rec.sick = { medicalReport: s.medicalReport || 'none', notifiedOn: s.notifiedOn || null, misconduct: !!s.misconduct, employerUnpaidGrant: !!s.employerUnpaidGrant };
      if (rec.sick.notifiedOn && D.parse(rec.sick.notifiedOn) === null) return fail('INVALID_DATE', 'Notification date invalid');
      if (rec.sick.notifiedOn) { const late = workingDaysAfter(inp.from, rec.sick.notifiedOn, inp.restDay, inp.holidays); if (late > p.notifyWithinWorkingDays) rec.sick.late = true; if (late > p.notifyWithinWorkingDays) warnings.push('LATE_NOTIFICATION: notified ' + late + ' working days after sickness began (limit ' + p.notifyWithinWorkingDays + ', Art. 31(1))'); }
      else warnings.push('NOT_NOTIFIED: no notification date recorded (Art. 31(1) requires notice within ' + p.notifyWithinWorkingDays + ' working days)');
      if (rec.sick.medicalReport !== 'received') warnings.push('SICK_NO_MEDICAL_REPORT: a medical report from a medical entity is required (Art. 31(1))');
    } else if (inp.type === 'hajj') {
      /* Not in the text of Decree-Law 33/2021 (law-firm commentary notes its absence); u.ae guidance reports employer-granted special unpaid leave, max 30 days, once during service. Religion is not stored, so the requester declares eligibility. */
      if (!inp.hajjDeclaration) return fail('HAJJ_DECLARATION_REQUIRED', 'Record that the employee has declared the leave is for performing Hajj (religion is not stored in this lab)');
      if (cal.length > p.hajjMaxDays) return fail('HAJJ_EXCEEDS_LIMIT', 'Hajj leave may not exceed ' + p.hajjMaxDays + ' days (u.ae guidance, reported); requested ' + cal.length);
      const prior = (inp.records || []).find(r => ACTIVE(r) && r.empNo === inp.empNo && r.type === 'hajj' && r.id !== inp.id);
      if (prior) return fail('HAJJ_ALREADY_USED', 'Hajj leave is granted once during the employment with the same employer; ' + prior.id + ' (' + prior.from + ' → ' + prior.to + ') already exists');
      rec.countedDates = cal; rec.hajjDeclared = true;
      warnings.push('HAJJ_NOT_STATUTORY: this is employer-granted special unpaid leave (not found in Decree-Law 33/2021; u.ae guidance reports it) — unpaid days are deducted and, as unpaid leave, are not counted in the service term (Art. 33(2) applied by analogy)');
    } else if (inp.type === 'unpaid') { rec.countedDates = cal; warnings.push('Unpaid leave needs the employer\'s approval and is not counted in service (Art. 33)'); }
    else if (inp.type === 'maternity') { if (cal.length > p.maternityFullDays + p.maternityHalfDays) return fail('MATERNITY_EXCEEDS_60', 'Maternity leave is 60 days (45 full + 15 half pay); extensions are not modelled (Art. 30)'); rec.countedDates = cal; }
    else if (inp.type === 'bereavement') { const lim = inp.relation === 'spouse' ? p.bereavementSpouseDays : inp.relation === 'relative' ? p.bereavementRelativeDays : 0; if (!lim) return fail('RELATION_REQUIRED', 'Relation must be spouse or relative (parent, child, sibling, grandparent, grandchild)');
      if (cal.length > lim) return fail('BEREAVEMENT_EXCEEDS_LIMIT', 'Limit is ' + lim + ' day(s) for this relation (Art. 32(1)(a))'); rec.relation = inp.relation; rec.countedDates = cal; rec.proofProvided = !!inp.proofProvided; if (!rec.proofProvided) warnings.push('PROOF_REQUIRED: proof from the concerned authority is needed before approval (Art. 32(4))'); }
    else if (inp.type === 'parental') { if (D.parse(inp.birthDate) === null) return fail('BIRTH_DATE_REQUIRED', 'Child\'s birth date is required'); if (dn(inp.from) < dn(inp.birthDate) || dn(inp.to) > dn(inp.birthDate) + p.parentalWindowDays) return fail('PARENTAL_OUTSIDE_WINDOW', 'Parental leave must fall within 6 months (' + p.parentalWindowDays + ' days) of the birth (Art. 32(1)(b))');
      const wd = working(inp.from, inp.to); const used = (inp.records || []).filter(r => ACTIVE(r) && r.empNo === inp.empNo && r.type === 'parental' && r.birthDate === inp.birthDate).reduce((a, r) => a + r.countedDates.length, 0);
      if (used + wd.length > p.parentalWorkingDays) return fail('PARENTAL_EXCEEDS_LIMIT', 'Parental leave is ' + p.parentalWorkingDays + ' working days in total; ' + used + ' already used'); rec.birthDate = inp.birthDate; rec.countedDates = wd; rec.proofProvided = !!inp.proofProvided; if (!rec.proofProvided) warnings.push('PROOF_REQUIRED: proof is needed before approval (Art. 32(4))'); }
    else if (inp.type === 'study') { const svc = D.inclusiveDays(inp.joinDate, inp.from); if (svc < p.studyMinServiceDays) return fail('STUDY_SERVICE_TOO_SHORT', 'Study leave needs at least 2 years of service (Art. 32(2)); service is ' + svc + ' days');
      const wd = working(inp.from, inp.to); const yr = inp.from.slice(0, 4); const used = (inp.records || []).filter(r => ACTIVE(r) && r.empNo === inp.empNo && r.type === 'study' && r.from.slice(0, 4) === yr).reduce((a, r) => a + r.countedDates.length, 0);
      if (used + wd.length > p.studyWorkingDaysPerYear) return fail('STUDY_EXCEEDS_LIMIT', 'Study leave is ' + p.studyWorkingDaysPerYear + ' working days per year; ' + used + ' already used in ' + yr); rec.countedDates = wd; rec.proofProvided = !!inp.proofProvided; if (!rec.proofProvided) warnings.push('PROOF_REQUIRED: enrolment proof is needed before approval (Art. 32(4))'); }
    rec.days = rec.countedDates.length; hist(rec, inp.by, 'Requested', inp.type + ' ' + inp.from + ' → ' + inp.to + ' (' + rec.days + ' day(s))');
    return { ok: true, record: rec, warnings, ruleId: sc.rule.id };
  }
  function decide(rec, by, approve, note, ctx) { ctx = ctx || {};
    if (rec.status !== 'Requested') return fail('NOT_PENDING', 'Only a Requested leave can be decided');
    if (by === rec.requestedBy) return fail('MAKER_CHECKER', 'The requester cannot decide their own leave');
    if (!approve) { if (!(note || '').trim()) return fail('NOTE_REQUIRED', 'A rejection reason is required'); return { ok: true, record: hist(Object.assign(clone(rec), { status: 'Rejected' }), by, 'Rejected', note) }; }
    if (['bereavement', 'parental', 'study'].includes(rec.type) && !rec.proofProvided) return fail('PROOF_REQUIRED', 'Proof from the concerned authority must be provided before approval (Art. 32(4))');
    if (rec.type === 'annual' && ctx.availableForRequestUnits !== undefined && rec.countedDates.length * U > ctx.availableForRequestUnits && !ctx.allowNegative) return fail('INSUFFICIENT_BALANCE', 'Balance no longer covers this request');
    if ((rec.type === 'unpaid' || rec.type === 'hajj') && !(note || '').trim()) return fail('NOTE_REQUIRED', 'Record the employer\'s approval basis for ' + (rec.type === 'hajj' ? 'Hajj' : 'unpaid') + ' leave (Art. 33(1) / employer grant)');
    return { ok: true, record: hist(Object.assign(clone(rec), { status: 'Approved', approvedBy: by }), by, 'Approved', note) };
  }
  function cancel(rec, by, reason, today) {
    if (!['Requested', 'Approved'].includes(rec.status)) return fail('NOT_ACTIVE', 'Only Requested or Approved leave can be cancelled'); if (!(reason || '').trim()) return fail('REASON_REQUIRED', 'A reason is required');
    if (rec.status === 'Approved' && dn(rec.from) <= dn(today)) return fail('LEAVE_STARTED', 'Leave has already started; use "adjust" to shorten it'); return { ok: true, record: hist(Object.assign(clone(rec), { status: 'Cancelled' }), by, 'Cancelled', reason) };
  }
  function adjust(rec, by, newTo, reason) {
    if (!['Requested', 'Approved'].includes(rec.status)) return fail('NOT_ACTIVE', 'Only active leave can be adjusted'); if (!(reason || '').trim()) return fail('REASON_REQUIRED', 'A reason is required');
    if (D.parse(newTo) === null) return fail('INVALID_DATE', 'Invalid end date'); if (dn(newTo) >= dn(rec.to)) return fail('CANNOT_EXTEND', 'Adjusting can only shorten leave; submit a new request to extend'); if (dn(newTo) < dn(rec.from)) return fail('BEFORE_START', 'New end date is before the start; cancel instead');
    const r = clone(rec); const before = r.countedDates.length; r.to = newTo; r.countedDates = r.countedDates.filter(d => d <= newTo); r.days = r.countedDates.length; return { ok: true, record: hist(r, by, 'Adjusted (shortened)', reason + ' — ' + before + ' → ' + r.days + ' day(s)'), restoredDays: before - r.days };
  }
  function encash(inp) { // in-service cash allowance (Art. 29(8); Cabinet Res. 1/2022 Art. 19(1)): policy-dependent; paid on the FULL wage
    const warnings = []; if (!inp.policyAllows) return fail('ENCASHMENT_NOT_ALLOWED', 'Establishment policy does not allow in-service cash allowance (Art. 29(8) defers to establishment regulations)');
    if (!(inp.days > 0)) return fail('INVALID_DAYS', 'Days must be > 0'); if (!(Number(inp.fullWageMonthly) > 0)) return fail('MISSING_WAGE', 'Full monthly wage is required: in-service encashment is paid on the wage earned when the leave is due (Cabinet Res. 1/2022 Art. 19(1))'); const bal = annualBalance(inp); if (!bal.ok) return bal; if (inp.days * U > bal.availableForRequestUnits) return fail('INSUFFICIENT_BALANCE', 'Only ' + fmtDays(Math.max(bal.availableForRequestUnits, 0)) + ' days available');
    const pay = leaveSalary({ method: 'during-leave-full-wage', fullWageMonthly: inp.fullWageMonthly, days: inp.days }); if (!pay.ok) return pay; /* Cabinet Res. 1/2022 Art. 19(1): cash equivalent "in accordance with the wage he earns at the time the leave is due" — the full wage, unlike the basic-wage payout at termination (Art. 19(2)) */
    const rec = { id: inp.id, empNo: inp.empNo, type: 'encashment', status: 'Approved', days: inp.days, date: inp.asOf, fils: pay.fils, requestedBy: inp.by, approvedBy: inp.by, history: [] }; hist(rec, inp.by, 'Encashed', inp.days + ' day(s) = ' + Money.fmt(pay.fils) + ' (full wage / 30, Cabinet Res. 1/2022 Art. 19(1))');
    return { ok: true, record: rec, fils: pay.fils, steps: pay.steps, warnings: bal.warnings.concat(warnings) };
  }
  function noticeStart(noticeGivenOn, records, empNo, bothAgreeOtherwise) { // Art. 35
    if (bothAgreeOtherwise) return { startDate: noticeGivenOn, note: 'Both parties agreed otherwise (Art. 35)' };
    const r = (records || []).find(x => x.empNo === empNo && x.status === 'Approved' && ['annual', 'sick', 'unpaid', 'hajj', 'maternity', 'bereavement', 'parental', 'study'].includes(x.type) && dn(x.from) <= dn(noticeGivenOn) && dn(noticeGivenOn) <= dn(x.to));
    return r ? { startDate: addDays(r.to, 1), note: 'Notice given during leave ' + r.id + '; the notice period starts the day after the scheduled return (Art. 35)' } : { startDate: noticeGivenOn, note: 'Notice given outside leave' };
  }

  /* ---------- sick-leave tiers (per day) ---------- */
  function sickTiers(inp) { // {joinDate, probationMonths, yearBasis:'service-year'|'calendar', records}
    const p = Rules.getRule('UAE-SICK-2022').params; const pe = dn(addDays(inp.joinDate, (inp.probationMonths || 0) * p.probationMonthDays)); const basis = inp.yearBasis || 'service-year';
    const days = []; (inp.records || []).filter(r => r.type === 'sick' && r.status === 'Approved').forEach(r => r.countedDates.forEach(d => days.push({ d, r })));
    days.sort((a, b) => a.d.localeCompare(b.d)); const seen = new Set(); const out = {}; const counter = {};
    days.forEach(({ d, r }) => { if (seen.has(d)) return; seen.add(d); const key = basis === 'calendar' ? d.slice(0, 4) : 'S' + Math.floor((dn(d) - dn(inp.joinDate)) / U);
      let tier; if (dn(d) < pe) tier = r.sick.employerUnpaidGrant ? 'probation-unpaid' : 'probation-unauthorised';
      else if (r.sick.misconduct) tier = 'misconduct-unpaid';
      else { const i = counter[key] || 0; counter[key] = i + 1; tier = i < p.fullPayDays ? 'full' : i < p.fullPayDays + p.halfPayDays ? 'half' : i < p.maxDaysPerYear ? 'unpaid' : 'beyond'; }
      out[d] = { tier, year: key, recordId: r.id }; });
    return out;
  }
  function maternityTier(rec, date) { const p = Rules.getRule('UAE-LEAVE-OTHER-2022').params; const i = rec.countedDates.indexOf(date); return i < 0 ? null : i < p.maternityFullDays ? 'full' : 'half'; }

  /* ---------- payroll integration ---------- */
  function payrollImpact(inp) { // {records, period:'YYYY-MM', joinDate, probationMonths, sickYearBasis}
    const y = +inp.period.slice(0, 4), m = +inp.period.slice(5, 7); const dim = D.daysInMonth(y, m); const from = inp.period + '-01', to = inp.period + '-' + String(dim).padStart(2, '0');
    const inP = (d) => d >= from && d <= to; const tiers = sickTiers({ joinDate: inp.joinDate, probationMonths: inp.probationMonths, yearBasis: inp.sickYearBasis, records: inp.records });
    const out = { unpaidDays: 0, halfPayDays: 0, details: [], issues: [], pendingIds: [] };
    const addUnpaid = (d, why, id) => { out.unpaidDays++; out.details.push({ date: d, effect: 'unpaid', why, id }); }; const addHalf = (d, why, id) => { out.halfPayDays++; out.details.push({ date: d, effect: 'half-pay', why, id }); };
    (inp.records || []).forEach(r => { if (!ACTIVE(r) || !(r.countedDates || []).some(inP)) return;
      if (r.status === 'Requested') { out.pendingIds.push(r.id); out.issues.push({ code: 'MISSING_LEAVE_APPROVAL', empNo: r.empNo, id: r.id, msg: 'Leave ' + r.id + ' (' + r.type + ' ' + r.from + ' → ' + r.to + ') is still awaiting approval but overlaps this period' }); return; }
      if (r.type === 'unpaid') r.countedDates.filter(inP).forEach(d => addUnpaid(d, 'Unpaid leave (Art. 33)', r.id));
      else if (r.type === 'hajj') r.countedDates.filter(inP).forEach(d => addUnpaid(d, 'Hajj leave: unpaid, employer-granted (Needs Review)', r.id));
      else if (r.type === 'maternity') r.countedDates.filter(inP).forEach(d => { if (maternityTier(r, d) === 'half') addHalf(d, 'Maternity: days 46–60 at half pay (Art. 30(1)(b))', r.id); });
      else if (r.type === 'sick') { r.countedDates.filter(inP).forEach(d => { const t = tiers[d] ? tiers[d].tier : null; if (t === 'half') addHalf(d, 'Sick leave: days 16–45 at half pay (Art. 31(3)(b))', r.id); else if (t && t !== 'full') addUnpaid(d, 'Sick leave tier "' + t + '" is unpaid', r.id); });
        if (r.sick.medicalReport !== 'received') out.issues.push({ code: 'SICK_NO_MEDICAL_REPORT', empNo: r.empNo, id: r.id, msg: 'Sick leave ' + r.id + ' has no medical report on file (Art. 31(1))' });
        if (r.countedDates.some(d => tiers[d] && tiers[d].tier === 'beyond')) out.issues.push({ code: 'SICK_BEYOND_ENTITLEMENT', empNo: r.empNo, id: r.id, msg: 'Sick leave ' + r.id + ' exceeds the 90-day yearly entitlement; extra days are unpaid and unprotected' });
        if (r.countedDates.some(d => tiers[d] && tiers[d].tier === 'probation-unauthorised')) out.issues.push({ code: 'SICK_PROBATION_UNAUTHORISED', empNo: r.empNo, id: r.id, msg: 'Sick days fall in probation without an employer-granted unpaid leave (Art. 31(2))' });
        if (r.sick.late) out.issues.push({ code: 'LATE_NOTIFICATION', empNo: r.empNo, id: r.id, msg: 'Late notification on ' + r.id }); } });
    return out;
  }
  function unpaidAbsenceDaysForGratuity(records, upTo, joinDate, probationMonths, sickYearBasis) { // assumption: Art. 33(2) + Art. 51(4) "unpaid days of absence"
    const t = sickTiers({ joinDate, probationMonths, yearBasis: sickYearBasis, records }); let n = unpaidServiceDays(records, upTo);
    Object.keys(t).forEach(d => { if (d <= upTo && ['unpaid', 'beyond', 'misconduct-unpaid', 'probation-unpaid', 'probation-unauthorised'].includes(t[d].tier)) n++; }); return n;
  }

  /* ---------- leave balance at termination ---------- */
  function terminationSettlement(inp) { // {…annualBalance inputs…, endDate, basicMonthly}
    const warnings = []; const b = annualBalance(Object.assign({}, inp, { asOf: inp.endDate })); if (!b.ok) return b; b.warnings.forEach(w => warnings.push(w)); const steps = b.steps.slice();
    const future = (inp.records || []).filter(r => r.type === 'annual' && ACTIVE(r) && (r.countedDates || []).some(d => d > inp.endDate)); if (future.length) warnings.push('BOOKED_LEAVE_AFTER_END: ' + future.map(r => r.id).join(', ') + ' extend past the last day; days after the end date are not leave');
    const bookedAfter = b.bookedDays; const availUnits = b.availableUnits + bookedAfter * U; // days booked after the end date do not consume balance
    const days = Math.max(availUnits, 0); const pay = Money.divRound(Money.toFils(inp.basicMonthly) * days, 30 * U);
    steps.push('Balance at ' + inp.endDate + ' = ' + fmtDays(availUnits) + ' days' + (bookedAfter ? ' (ignoring ' + bookedAfter + ' booked day(s) after the end date)' : ''));
    if (availUnits < 0) warnings.push('NEGATIVE_LEAVE_BALANCE: ' + fmtDays(availUnits) + ' days taken in advance; recovery from final settlement is an overpayment deduction capped at 20% of wage (Art. 25(1)(b)) — not applied automatically');
    steps.push('Payout = basic ' + Money.fmt(Money.toFils(inp.basicMonthly)) + ' / 30 × ' + fmtDays(days) + ' days = ' + Money.fmt(pay) + ' (basic wage, Art. 29(9); half-up to 1 fils)');
    return { ok: true, balanceUnits: availUnits, balanceDays: availUnits / U, payoutFils: pay, steps, warnings, basis: 'basic wage (Art. 29(9))', ruleId: b.ruleId };
  }
  const api = { lastAnniversary, WEEK, addDays, eachDay, countDates, workingDaysAfter, accruedUnits, serviceDaysAt, annualBalance, leaveSalary, requestLeave, decide, cancel, adjust, encash, noticeStart, sickTiers, payrollImpact, unpaidAbsenceDaysForGratuity, terminationSettlement, UNITS: U };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeLeave = api;
})(typeof self !== 'undefined' ? self : this);
