/* Dot Ecosystem UAE Payroll calculation engine — pure, deterministic, no DOM, no storage.
 * Money is integer FILS (1 AED = 100 fils). Every result carries steps[] and warnings[].
 * All outputs are TRAINING / SIMULATED estimates. */
(function (root) {
  'use strict';
  const Rules = (typeof require === 'function' && typeof module === 'object') ? require('./uae-rules.js') : root.UaeRules;
  const DISCLAIMER = 'TRAINING / SIMULATED estimate. Not legal advice; requires professional review.';

  const Money = {
    toFils(aed) { if (typeof aed !== 'number' || !isFinite(aed)) throw new Error('Invalid AED amount'); return Math.round(aed * 100); },
    fmt(fils) { return (fils / 100).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' AED'; },
    // integer rounding of num/den, half-up (positive values)
    divRound(num, den) { return Math.floor((2 * num + den) / (2 * den)); }
  };

  const D = {
    parse(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return null;
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); const d = new Date(t);
      return (d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]) ? t : null; },
    inclusiveDays(a, b) { return Math.round((D.parse(b) - D.parse(a)) / 86400000) + 1; },
    daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  };

  const toMin = (hhmm) => { const m = /^(\d{2}):(\d{2})$/.exec(hhmm || ''); if (!m || +m[1] > 24 || +m[2] > 59) return null; return +m[1] * 60 + +m[2]; };

  /* Minutes of [start,end) that fall inside the night window (supports crossing midnight). */
  function nightMinutes(start, end, nStart, nEnd) {
    let s = toMin(start), e = toMin(end); const ns = toMin(nStart), ne = toMin(nEnd);
    if ([s, e, ns, ne].includes(null)) throw new Error('Invalid time');
    if (e <= s) e += 1440;
    let n = 0;
    for (let t = s; t < e; t++) { const x = t % 1440; if (ns > ne ? (x >= ns || x < ne) : (x >= ns && x < ne)) n++; }
    return { total: e - s, night: n };
  }

  /* Pro-rata monthly amount. method: payable/calendar days. */
  function proRata(monthlyFils, payableDays, calendarDays) {
    if (payableDays < 0 || payableDays > calendarDays) throw new Error('Payable days out of range');
    return { fils: Money.divRound(monthlyFils * payableDays, calendarDays),
      steps: [`${Money.fmt(monthlyFils)} x ${payableDays} / ${calendarDays} days`], rounding: 'half-up to 1 fils' };
  }

  function guardRule(rule, scope, warnings) {
    if (!rule) return { ok: false, code: 'UNSUPPORTED_REGIME', msg: 'No applicable rule for regime "' + scope + '" on this date' };
    if (rule.status !== 'Verified') warnings.push(`Rule ${rule.id} status is "${rule.status}" — result is an unverified estimate.`);
    if (rule.status === 'Superseded') warnings.push(`Rule ${rule.id} is superseded.`);
    return { ok: true };
  }

  function gratuity(inp) {
    const warnings = [], steps = [], errors = [];
    const fail = (code, msg) => ({ ok: false, errors: [{ code, msg }], warnings, steps, disclaimer: DISCLAIMER });
    const s = D.parse(inp.startDate), e = D.parse(inp.endDate);
    if (s === null || e === null) return fail('INVALID_DATE', 'Start or end date is missing or invalid');
    if (e < s) return fail('DATE_ORDER', 'End date is before start date');
    if (inp.regime !== 'mainland-private') return fail('UNSUPPORTED_REGIME', 'Regime "' + inp.regime + '" is not supported; configure and verify its rule first');
    const cat = inp.workerCategory || 'foreign-full-time';
    if (cat === 'national') return fail('NATIONAL_WORKER_PENSION', 'UAE nationals follow the pension/social-security law (Decree-Law 33/2021 Art. 51(1)); not modelled');
    let ptA = null, ptF = null; /* Cabinet Res. 1/2022 Art. 30: part-time / employment-sharing pay = (annual contract hours / full-time annual hours) x the full-time benefit; none for temporary contracts or service under a year */
    if (cat === 'part-time') {
      if (inp.workPattern === 'temporary') return { ok: true, eligible: false, serviceDays: 0, grossFils: 0, netFils: 0, ruleId: null, steps: ['Temporary employment model: end-of-service pay does not apply (Cabinet Res. 1/2022 Art. 30(2))'], warnings, disclaimer: DISCLAIMER };
      ptA = Number(inp.annualContractHours); ptF = Number(inp.fullTimeAnnualHours);
      if (!(ptA > 0 && ptF > 0)) return fail('PART_TIME_HOURS_REQUIRED', 'Part-time gratuity needs the annual contract hours and the full-time annual hours (Cabinet Res. 1/2022 Art. 30(1))');
      if (ptA > ptF) return fail('PART_TIME_HOURS_INVALID', 'Annual contract hours cannot exceed the full-time annual hours');
    } else if (cat !== 'foreign-full-time') return fail('UNSUPPORTED_WORK_PATTERN', 'Work pattern "' + cat + '" is not modelled');
    const rule = inp.ruleId ? Rules.getRule(inp.ruleId) : Rules.ruleForDate('gratuity', inp.regime, inp.endDate);
    const g = guardRule(rule, inp.regime, warnings); if (!g.ok) return fail(g.code, g.msg);
    if (inp.endDate > (rule.effectiveTo || '9999-12-31') || inp.endDate < rule.effectiveFrom)
      warnings.push(`End date is outside rule ${rule.id} effective window.`);
    const p = rule.params;
    const unpaid = inp.unpaidAbsenceDays || 0; if (unpaid < 0) return fail('NEGATIVE_UNPAID', 'Unpaid absence days cannot be negative');
    const gross = D.inclusiveDays(inp.startDate, inp.endDate);
    const service = gross - unpaid; steps.push(`Service days = ${gross} (inclusive) - ${unpaid} unpaid = ${service}`);
    if (service < 0) return fail('UNPAID_EXCEEDS_SERVICE', 'Unpaid absence exceeds the employment period');
    const basicFils = Money.toFils(inp.basicMonthly); if (basicFils <= 0) return fail('MISSING_BASIC', 'Basic salary (calculation base) is required');
    steps.push(`Calculation base: ${p.calculationBase} = ${Money.fmt(basicFils)} per month (NOT gross/WPS salary)`);
    if (service < p.minServiceDays) { steps.push(`Service ${service} < minimum ${p.minServiceDays} days → not eligible`);
      return { ok: true, eligible: false, serviceDays: service, grossFils: 0, netFils: 0, ruleId: rule.id, steps, warnings, disclaimer: DISCLAIMER }; }
    const t1 = p.firstTierYears * p.yearBasisDays, d1 = Math.min(service, t1), d2 = Math.max(service - t1, 0);
    const numerator = basicFils * (p.daysPerYearFirstTier * d1 + p.daysPerYearSecondTier * d2);
    const den = p.yearBasisDays * p.dayBasis;
    let amount = Money.divRound(numerator, den);
    steps.push(`Entitled days = (${p.daysPerYearFirstTier} x ${d1} + ${p.daysPerYearSecondTier} x ${d2}) / ${p.yearBasisDays}`);
    steps.push(`Amount = basic / ${p.dayBasis} x entitled days = ${Money.fmt(amount)} (half-up to 1 fils)`);
    if (p.resignationReduction && inp.scenario === 'resignation') {
      const band = p.resignationBands.find(b => service >= b[0] && service < b[1]);
      amount = Math.round(amount * band[2]); steps.push(`Legacy resignation band factor ${band[2].toFixed(4)} → ${Money.fmt(amount)}`);
    }
    const cap = basicFils * p.capMonthsOfBasic; let capped = false;
    if (amount > cap) { amount = cap; capped = true; steps.push(`Capped at ${p.capMonthsOfBasic} months of basic = ${Money.fmt(cap)}`); }
    if (ptA !== null) { const ft = amount; amount = Money.divRound(ft * Math.round(ptA * 100), Math.round(ptF * 100)); steps.push('Part-time / sharing pattern (Cabinet Res. 1/2022 Art. 30(1)): ' + ptA + ' / ' + ptF + ' annual hours = ' + (ptA / ptF * 100).toFixed(2) + '% x full-time benefit ' + Money.fmt(ft) + ' = ' + Money.fmt(amount)); }
    if (rule.openIssues && rule.openIssues.length) warnings.push('Open issues on rule ' + rule.id + ': ' + rule.openIssues.length + ' (see rules register).');
    steps.push('Payment is due within 14 days of contract end (Art. 53) — informational only.');
    const prior = Money.toFils(inp.priorSettlements || 0); if (prior < 0) return fail('NEGATIVE_PRIOR', 'Prior settlements cannot be negative');
    const deductions = Money.toFils(inp.deductions || 0); const net = amount - prior - deductions;
    if (prior) steps.push('Less prior settlements ' + Money.fmt(prior) + ' (cap applied to the TOTAL benefit before this step)');
    if (deductions) steps.push('Less approved deductions ' + Money.fmt(deductions) + ' → ' + Money.fmt(net));
    if (net < 0) warnings.push('Net settlement is negative — review deductions (legal limits not modelled).');
    const entitledNum = p.daysPerYearFirstTier * d1 + p.daysPerYearSecondTier * d2;
    return { ok: true, eligible: true, serviceDays: service, tier1ServiceDays: d1, tier2ServiceDays: d2, entitledDays: entitledNum / p.yearBasisDays, entitledDaysNumerator: entitledNum, dailyBasicFils: basicFils / p.dayBasis, capFils: cap, grossFils: amount, capped, priorSettlementsFils: prior, netFils: net, ruleId: rule.id, ruleEffectiveFrom: rule.effectiveFrom, ruleEffectiveTo: rule.effectiveTo, steps, warnings, disclaimer: DISCLAIMER };
  }

  function overtime(inp) {
    const warnings = [], steps = [];
    const fail = (code, msg) => ({ ok: false, errors: [{ code, msg }], warnings, steps, disclaimer: DISCLAIMER });
    if (inp.regime !== 'mainland-private') return fail('UNSUPPORTED_REGIME', 'Regime "' + inp.regime + '" not supported');
    if (D.parse(inp.workDate) === null) return fail('INVALID_DATE', 'Invalid work date');
    const rule = inp.ruleId ? Rules.getRule(inp.ruleId) : Rules.ruleForDate('overtime', inp.regime, inp.workDate);
    const g = guardRule(rule, inp.regime, warnings); if (!g.ok) return fail(g.code, g.msg);
    const p = rule.params;
    if (!inp.eligible) { steps.push('Employee not overtime-eligible → 0'); return { ok: true, payFils: 0, steps, warnings: warnings.concat('Employee excluded from overtime'), disclaimer: DISCLAIMER }; }
    if (!inp.approved) { steps.push('No approval → not payable'); return { ok: true, payFils: 0, steps, warnings: warnings.concat('UNAPPROVED_OVERTIME'), disclaimer: DISCLAIMER }; }
    let w; try { w = nightMinutes(inp.startTime, inp.endTime, p.nightStart, p.nightEnd); } catch (e) { return fail('INVALID_TIME', 'Invalid start or end time'); }
    const basicFils = Money.toFils(inp.basicMonthly); if (basicFils <= 0) return fail('MISSING_BASIC', 'Basic salary required');
    const hourlyDen = p.daysPerMonth * p.hoursPerDay; // hourly = basic / (days x hours)
    steps.push(`Hourly basic = ${Money.fmt(basicFils)} / (${p.daysPerMonth} x ${p.hoursPerDay}) = ${(basicFils / hourlyDen / 100).toFixed(4)} AED (unrounded)`);
    const dayType = inp.dayType || 'regular'; let pay = 0;
    if (!(dayType in p.premium)) return fail('INVALID_DAY_TYPE', 'dayType must be one of ' + Object.keys(p.premium).join(', '));
    if ((dayType === 'restDay' || dayType === 'publicHoliday') && inp.compensation === 'time-off') {
      steps.push('Paid day off granted in lieu (Art. 19(4)/28(2)) → no cash premium');
      return { ok: true, payFils: 0, minutes: w.total, nightMinutes: w.night, ruleId: rule.id, steps, warnings: warnings.concat('Compensated by time off'), disclaimer: DISCLAIMER };
    }
    // premiums are statutory MINIMUMS; a contract may give more, never less
    const prem = (k) => { const stat = p.premium[k]; const c = inp.contractPremium && inp.contractPremium[k];
      if (c === undefined || c === null) return stat;
      if (c < stat) { warnings.push(`CONTRACT_BELOW_STATUTORY_MIN: ${k} ${c} < ${stat}; statutory minimum applied`); return stat; } return c; };
    const part = (mins, pr, label) => { if (!mins) return; const f = Money.divRound(Math.round(basicFils * mins * (100 + pr * 100)), hourlyDen * 60 * 100);
      steps.push(`${label}: ${mins} min x (1 + ${pr}) → ${Money.fmt(f)}`); pay += f; };
    if (dayType === 'regular') {
      // Art. 19(3): shift workers are excluded from the night-premium clause
      const nightMins = inp.shiftWorker ? 0 : w.night; if (inp.shiftWorker && w.night) steps.push('Shift worker: night premium clause (Art. 19(3)) does not apply');
      part(w.total - nightMins, prem('regular'), 'Regular-hours OT'); part(nightMins, prem('night'), 'Night-window OT'); }
    else part(w.total, prem(dayType), dayType + ' OT');
    warnings.push('NOT_CHECKED (single entry): the 144-hours-per-3-weeks limit (Art. 19(1) / Cabinet Res. 1/2022 Art. 15(3)) is checked across entries at payroll-run level.');
    const hours = w.total / 60; if (hours > p.dailyCapHours) warnings.push(`EXCEEDS_DAILY_CAP: ${hours}h > ${p.dailyCapHours}h configured cap`);
    steps.push('Premium is applied on top of normal hourly basic; the pay shown is the full OT amount (base + premium).');
    return { ok: true, payFils: pay, minutes: w.total, nightMinutes: w.night, ruleId: rule.id, steps, warnings, disclaimer: DISCLAIMER };
  }

  /* One employee payroll line. All inputs in fils. Flags negative net pay. */
  function payrollLine(l) {
    const earn = (l.earnings || []).reduce((a, x) => a + x.fils, 0), ded = (l.deductions || []).reduce((a, x) => a + x.fils, 0);
    const exceptions = []; const net = earn - ded;
    if (net < 0) exceptions.push({ code: 'NEGATIVE_NET_PAY', msg: 'Deductions exceed earnings' });
    if (!(l.earnings || []).some(x => x.code === 'BASIC')) exceptions.push({ code: 'MISSING_BASIC', msg: 'No basic salary component' });
    return { grossFils: earn, deductionsFils: ded, netFils: net, exceptions, steps: [`Net = ${Money.fmt(earn)} - ${Money.fmt(ded)} = ${Money.fmt(net)}`] };
  }

  function findDuplicates(records, keyFn) {
    const seen = new Map(), dups = [];
    records.forEach((r, i) => { const k = keyFn(r); if (seen.has(k)) dups.push({ key: k, firstIndex: seen.get(k), duplicateIndex: i }); else seen.set(k, i); });
    return dups;
  }

  const api = { Money, D, nightMinutes, proRata, gratuity, overtime, payrollLine, findDuplicates, DISCLAIMER };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeEngine = api;
})(typeof self !== 'undefined' ? self : this);
