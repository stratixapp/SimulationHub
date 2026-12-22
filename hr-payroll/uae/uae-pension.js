/* Dot Ecosystem UAE workspace — GPSSA pension contributions for UAE nationals + Emiratisation target model (Step 3). Pure; no DOM/storage.
 * Sources and doubts are in rules UAE-GPSSA-2023 and UAE-EMIRATISATION-2022 (both "Needs Review"). Training use only. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const Rules = req ? require('./uae-rules.js') : root.UaeRules;
  const { Money, D } = Engine; const DAYMS = 86400000;
  const gp = () => Rules.getRule('UAE-GPSSA-2023').params, em = () => Rules.getRule('UAE-EMIRATISATION-2022').params;
  const ok = (o) => Object.assign({ ok: true }, o), fail = (code, error) => ({ ok: false, code, error });
  const dn = (s) => Math.round(D.parse(s) / DAYMS), iso = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
  const bp = (fils, rate) => Money.divRound(fils * rate, 10000);

  /* ---- which law applies: decided by the date the person was FIRST insured, not by the current employer ---- */
  function regimeFor(firstInsuredDate) {
    if (D.parse(firstInsuredDate) === null) return null;
    return firstInsuredDate < gp().firstInsuredCutoff ? 'law-1999' : 'law-2023';
  }
  const REGIME_LABEL = { 'law-1999': 'Federal Law 7/1999 (insured before 31 Oct 2023)', 'law-2023': 'Federal Decree-Law 57/2023 (first insured from 31 Oct 2023)' };

  /* Contribution account salary: fixed contractual salary (or the registered January salary), floored and capped. */
  function contributionSalary(inp) { // {regime, fixedAed, registeredAed}
    const p = gp()[inp.regime === 'law-2023' ? 'law2023' : 'law1999']; const steps = [], warnings = [];
    if (inp.regime !== 'law-1999' && inp.regime !== 'law-2023') return fail('NO_REGIME', 'Pension regime unknown: enter the date the employee was first insured with GPSSA');
    const reg = inp.registeredAed !== undefined && inp.registeredAed !== null && inp.registeredAed !== '' ? Number(inp.registeredAed) : null;
    let base = reg !== null ? reg : Number(inp.fixedAed); if (!(base > 0)) return fail('MISSING_SALARY', 'A fixed monthly salary is required');
    steps.push(reg !== null ? 'Registered contribution salary (set in January / at joining): ' + Money.fmt(Money.toFils(reg)) : 'Fixed contractual salary (basic + housing + transport + other fixed): ' + Money.fmt(Money.toFils(base)) + ' — no registered salary entered');
    if (reg !== null && Math.abs(reg - Number(inp.fixedAed)) > 0.004 && inp.fixedAed > 0) warnings.push('SALARY_DIFFERS_FROM_REGISTERED: current fixed pay ' + Number(inp.fixedAed).toFixed(2) + ' differs from the registered ' + reg.toFixed(2) + '; changes only take effect in the next January (1999 regime, official FAQ)');
    if (reg === null) warnings.push('NO_REGISTERED_SALARY: the January / joining-month salary registered with GPSSA is not recorded; current fixed pay used');
    let capped = false, floored = false;
    if (base > p.capAed) { base = p.capAed; capped = true; steps.push('Capped at AED ' + p.capAed.toLocaleString('en-US') + ' (private sector)'); }
    if (base < p.floorAed) { base = p.floorAed; floored = true; steps.push('Raised to the minimum AED ' + p.floorAed.toLocaleString('en-US')); if (inp.regime === 'law-2023') warnings.push('FLOOR_FROM_GPSSA_STATEMENT: the AED 3,000 minimum under the 2023 law comes from a GPSSA statement carried by WAM and Zawya and from law-firm summaries; the text of Decree-Law 57/2023 itself was not read'); }
    if (inp.regime === 'law-2023') warnings.push('BASIS_UNCERTAIN: sources differ on whether bonuses/commissions are part of the 2023-law contribution salary; only fixed pay is used');
    return ok({ salaryFils: Money.toFils(base), capped, floored, steps, warnings });
  }

  /* One month's contribution split. Employer "cash" excludes the government's support. */
  function contribution(inp) { // {regime, salaryFils}
    if (inp.regime !== 'law-1999' && inp.regime !== 'law-2023') return fail('NO_REGIME', 'Pension regime unknown');
    const P = gp()[inp.regime === 'law-2023' ? 'law2023' : 'law1999']; const S = inp.salaryFils; if (!(S > 0)) return fail('MISSING_SALARY', 'Contribution salary required');
    const employee = bp(S, P.employeeBp); let employerShare, gov, employerCash;
    if (inp.regime === 'law-1999') { employerCash = bp(S, P.employerBp); gov = bp(S, P.governmentBp); employerShare = employerCash + gov; }
    else { employerShare = bp(S, P.employerBp); const below = S < Money.toFils(P.governmentBelowAed); gov = below ? bp(S, P.governmentBp) : 0; employerCash = employerShare - gov; }
    const steps = [REGIME_LABEL[inp.regime], 'Employee ' + P.employeeBp / 100 + '% of ' + Money.fmt(S) + ' = ' + Money.fmt(employee) + ' (deducted from salary)',
      inp.regime === 'law-1999' ? 'Employer ' + P.employerBp / 100 + '% = ' + Money.fmt(employerCash) + ' + government support ' + P.governmentBp / 100 + '% = ' + Money.fmt(gov)
        : 'Employer share ' + P.employerBp / 100 + '% = ' + Money.fmt(employerShare) + (gov ? '; government bears ' + P.governmentBp / 100 + ' points (salary below AED ' + P.governmentBelowAed.toLocaleString('en-US') + ') = ' + Money.fmt(gov) + ' → employer pays ' + Money.fmt(employerCash) : '; salary is not below AED ' + P.governmentBelowAed.toLocaleString('en-US') + ' so the employer pays the full share'),
      'Total contribution credited to the insured = ' + Money.fmt(employee + employerCash + gov) + ' (the employer remits the employee and employer shares; the government support is paid by the government — payment mechanics not read, assumption)'];
    return ok({ employeeFils: employee, employerFils: employerCash, governmentFils: gov, employerShareFils: employerShare, totalFils: employee + employerCash + gov, steps });
  }

  /* Is a contribution due for a payroll period? Joining month: whole month. Month in which service ends: none (official FAQ). */
  function dueInPeriod(period, joinDate, lastWorkingDay) {
    const from = period + '-01', dim = D.daysInMonth(+period.slice(0, 4), +period.slice(5, 7)), to = period + '-' + String(dim).padStart(2, '0');
    if (D.parse(joinDate) !== null && joinDate > to) return { due: false, reason: 'Not yet joined in this month' };
    if (lastWorkingDay && D.parse(lastWorkingDay) !== null) { if (lastWorkingDay < from) return { due: false, reason: 'Service ended before this month' }; if (lastWorkingDay <= to) return { due: false, reason: 'Month in which service ends: no contribution due (GPSSA FAQ)' }; }
    const joined = D.parse(joinDate) !== null && joinDate >= from && joinDate <= to;
    return { due: true, reason: joined ? 'Joining month: contribution due for the whole month (GPSSA FAQ)' : 'Full month' };
  }

  /* Full monthly figure for an employee record. */
  function monthly(emp, period) {
    if (emp.category !== 'national') return fail('NOT_NATIONAL', 'GPSSA contributions apply to UAE nationals only');
    const regime = regimeFor(emp.gpssaFirstInsuredDate); if (!regime) return fail('NOT_REGISTERED', 'No GPSSA first-insured date recorded');
    const due = dueInPeriod(period, emp.joinDate, emp.lastWorkingDay); if (!due.due) return ok({ due: false, reason: due.reason, regime });
    const fixed = (emp.basic || 0) + (emp.housing || 0) + (emp.transport || 0) + (emp.otherFixed || 0);
    const cs = contributionSalary({ regime, fixedAed: fixed, registeredAed: emp.gpssaRegisteredSalary }); if (!cs.ok) return cs;
    const c = contribution({ regime, salaryFils: cs.salaryFils }); if (!c.ok) return c;
    return ok({ due: true, reason: due.reason, regime, salaryFils: cs.salaryFils, employeeFils: c.employeeFils, employerFils: c.employerFils, governmentFils: c.governmentFils, employerShareFils: c.employerShareFils, totalFils: c.totalFils,
      steps: [due.reason].concat(cs.steps, c.steps), warnings: cs.warnings });
  }

  /* Late amount: 0.1% of the overdue contribution per day after the 15th of the following month, never more than the contribution. */
  function lateAmount(inp) { // {dueFils, month:'YYYY-MM', paidOn:'YYYY-MM-DD'}
    const p = gp(); if (D.parse(inp.paidOn) === null || !/^\d{4}-\d{2}$/.test(inp.month || '')) return fail('INVALID_DATE', 'Month and payment date are required');
    const y = +inp.month.slice(0, 4), m = +inp.month.slice(5, 7); const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    const deadline = ny + '-' + String(nm).padStart(2, '0') + '-' + String(p.graceDay).padStart(2, '0'); const late = Math.max(0, dn(inp.paidOn) - dn(deadline));
    const raw = Money.divRound(inp.dueFils * late * p.lateBpPerDay, 10000); const amt = Math.min(raw, inp.dueFils);
    return ok({ deadline, daysLate: late, amountFils: amt, capped: raw > inp.dueFils, steps: ['Deadline (extended) ' + deadline + '; paid ' + inp.paidOn + ' → ' + late + ' day(s) late', 'Late amount = ' + Money.fmt(inp.dueFils) + ' × 0.1% × ' + late + ' = ' + Money.fmt(raw) + (raw > inp.dueFils ? ' → capped at the contribution due' : '')] });
  }
  const registrationDeadline = (joinDate) => D.parse(joinDate) === null ? null : iso(dn(joinDate) + gp().registrationDays);

  /* ---------------- Emiratisation ---------------- */
  /* Cumulative target at the most recent checkpoint on/before a date: end of year Y = 2 x (Y-2021)%, capped at 10; June of Y = end of Y-1 + 1. */
  function targetAt(date) {
    const p = em(); if (D.parse(date) === null) return null; const y = +date.slice(0, 4);
    const endOf = (Y) => Y < p.firstYear ? 0 : Math.min(p.finalTargetPct, p.pointsPerYear * (Y - p.firstYear + 1));
    if (date >= y + '-' + p.checkpointH2) return { pct: endOf(y), checkpoint: y + '-' + p.checkpointH2 };
    if (date >= y + '-' + p.checkpointH1) return { pct: Math.min(p.finalTargetPct, endOf(y - 1) + p.pointsPerHalf), checkpoint: y + '-' + p.checkpointH1 };
    return { pct: endOf(y - 1), checkpoint: (y - 1) + '-' + p.checkpointH2 };
  }
  const grossFixed = (e) => (e.basic || 0) + (e.housing || 0) + (e.transport || 0) + (e.otherFixed || 0);
  const isActive = (e, date) => e.status !== 'Terminated' && (!e.lastWorkingDay || e.lastWorkingDay >= date) && (!e.joinDate || e.joinDate <= date);
  function counted(e, date) { // does this employee count towards the Emiratisation target?
    const p = em(); const why = [];
    if (e.category !== 'national') return { counts: false, why: ['not a UAE national'] };
    if (!e.skilledJob) why.push('not in a skilled job'); if (!isActive(e, date)) why.push('not active on ' + date);
    if (D.parse(e.gpssaFirstInsuredDate) === null) why.push('no GPSSA registration recorded');
    if (date >= p.notCountedBelowFrom && grossFixed(e) < p.minEmiratiSalaryAed) why.push('paid below AED ' + p.minEmiratiSalaryAed.toLocaleString('en-US') + ' (not counted from ' + p.notCountedBelowFrom + ')');
    return { counts: why.length === 0, why };
  }
  function evaluateEmiratisation(inp) { // {asOf, employees, headcountOverride, skilledOverride}
    const p = em(); if (D.parse(inp.asOf) === null) return fail('INVALID_DATE', 'As-of date required');
    const act = (inp.employees || []).filter(e => e.regime === 'mainland-private' && isActive(e, inp.asOf));
    const headcount = inp.headcountOverride > 0 ? Math.floor(inp.headcountOverride) : act.length; const skilled = inp.skilledOverride >= 0 && inp.skilledOverride !== '' && inp.skilledOverride !== undefined && inp.skilledOverride !== null ? Math.floor(inp.skilledOverride) : act.filter(e => e.skilledJob).length;
    const rows = act.filter(e => e.category === 'national').map(e => { const c = counted(e, inp.asOf); return { empNo: e.empNo, name: e.name, counts: c.counts, why: c.why, salaryAed: grossFixed(e) }; });
    const nCounted = rows.filter(r => r.counts).length; const t = targetAt(inp.asOf); const steps = [];
    let track, covered = false;
    if (headcount >= p.minEmployees) { track = '50+'; covered = true; } else if (headcount >= p.smallTrackMin) track = '20-49'; else track = '<20';
    steps.push('Headcount ' + headcount + (inp.headcountOverride > 0 ? ' (training override)' : '') + ' → track ' + track);
    const out = { ok: true, asOf: inp.asOf, headcount, skilled, track, covered, rows, counted: nCounted, targetPct: t.pct, checkpoint: t.checkpoint, steps };
    if (!covered) { steps.push(track === '20-49' ? 'Establishments with 20-49 employees follow a separate 14-sector track (one, then two Emiratis) that this lab does not model' : 'Fewer than 20 employees: no Emiratisation target in these rules'); out.required = 0; out.shortfall = 0; out.monthlyContributionFils = 0; return out; }
    out.required = Math.ceil(skilled * t.pct / 100 - 1e-9); out.shortfall = Math.max(0, out.required - nCounted);
    steps.push('Target at ' + t.checkpoint + ' = ' + t.pct + '% of ' + skilled + ' skilled jobs = ' + (skilled * t.pct / 100).toFixed(2) + ' → ' + out.required + ' Emirati(s) required (rounded up); counted ' + nCounted + '; shortfall ' + out.shortfall);
    if (inp.asOf >= p.contributionFrom) { out.monthlyContributionFils = out.shortfall * Money.toFils(p.contributionPerMonthAed); steps.push('Contribution = ' + out.shortfall + ' × AED ' + p.contributionPerMonthAed.toLocaleString('en-US') + ' per month = ' + Money.fmt(out.monthlyContributionFils) + ' (rate reported for 1 July 2026 onwards)'); }
    else { out.monthlyContributionFils = null; steps.push('Contribution rate before ' + p.contributionFrom + ' is not modelled (sources disagree on earlier years)'); }
    return out;
  }
  const api = { REGIME_LABEL, regimeFor, contributionSalary, contribution, dueInPeriod, monthly, lateAmount, registrationDeadline, targetAt, counted, evaluateEmiratisation, grossFixed };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaePension = api;
})(typeof window !== 'undefined' ? window : globalThis);
