/* Dot Ecosystem India payroll engine (P11) - pure, deterministic, no DOM, no storage.
 * Money is integer PAISE. Every result carries steps[] and warnings[]. TRAINING / SIMULATED only.
 * Replaces the float-based TaxEngine in script.js once wired in (not wired yet). */
(function (root) {
  'use strict';
  const Rules = (typeof require === 'function' && typeof module === 'object') ? require('./in-rules.js') : root.InRules;
  const DISCLAIMER = 'TRAINING / SIMULATED estimate. Rules are Needs Review; not legal or tax advice.';
  const fail = (m) => { throw new Error(m); };
  const isInt = Number.isInteger;

  const Money = {
    toPaise(rupees) { if (typeof rupees !== 'number' || !isFinite(rupees)) fail('Invalid rupee amount'); return Math.round(rupees * 100); },
    fmt(p) { return 'INR ' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
    divRound(num, den) { if (num < 0) fail('divRound: negative'); return Math.floor((2 * num + den) / (2 * den)); },     // half-up
    divCeil(num, den) { return Math.floor((num + den - 1) / den); },
    roundToRupee(p) { return Money.divRound(p, 100) * 100; },
    ceilToRupee(p) { return Money.divCeil(p, 100) * 100; },
    roundTo10Rupees(p) { return Money.divRound(p, 1000) * 1000; },
    // Income-tax Act 2025 s.516: ignore paise, then to the nearest multiple of INR 10 (last figure 5 or more: up; less than 5: down)
    roundS516(p) { const r = Math.floor(p / 100), d = r % 10; return (d >= 5 ? r + 10 - d : r - d) * 100; }
  };
  const need = (v, name) => { if (!isInt(v) || v < 0) fail(name + ' must be a non-negative integer (paise)'); return v; };

  /* ---- Labour Code wages (rule IN-LC-WAGES-2025) ----
   * components: [{code, kind:'wage'|'excluded', paise}]. kind 'wage' = basic, DA, retaining allowance.
   * Policy 'CODE': excluded components above 50% of total remuneration are added back to wages.
   * Policy 'LEGACY': wages = the 'wage' components only (pre-Code employer-defined basic). */
  function wages(components, policy) {
    const pol = policy || 'CODE'; if (!['CODE', 'LEGACY'].includes(pol)) fail('Unknown policy');
    if (!Array.isArray(components) || !components.length) fail('components required');
    let w = 0, x = 0, rt = 0; const seen = new Set();   // rt: 'retirement' = clauses (j) and (k) of s.2(88): gratuity, retrenchment pay - inside total remuneration, outside the one-half test (MoLE FAQ Q7)
    for (const c of components) {
      if (!c || !c.code || seen.has(c.code)) fail('Duplicate or missing component code'); seen.add(c.code);
      if (!['wage', 'excluded', 'retirement'].includes(c.kind)) fail('Component kind must be wage|excluded|retirement');
      need(c.paise, 'component ' + c.code); if (c.kind === 'wage') w += c.paise; else if (c.kind === 'retirement') rt += c.paise; else x += c.paise;
    }
    const total = w + x + rt, pct = Rules.rule('IN-LC-WAGES-2025').params.excludedCapPct;
    const steps = [`Wage components = ${Money.fmt(w)}; excluded components = ${Money.fmt(x)}${rt ? '; gratuity / retrenchment type = ' + Money.fmt(rt) : ''}; total remuneration = ${Money.fmt(total)}`];
    let addBack = 0;
    if (pol === 'CODE') {
      const allowedExcluded = Math.floor(total * pct / 100);        // 50% of total, floored to the paisa
      addBack = Math.max(0, x - allowedExcluded);
      steps.push(`Excluded cap = ${pct}% of total = ${Money.fmt(allowedExcluded)}; add-back = ${Money.fmt(addBack)}`);
    } else steps.push('LEGACY policy: no add-back');
    return { wagesPaise: w + addBack, excludedPaise: x - addBack, addBackPaise: addBack, totalRemunerationPaise: total, policy: pol, wagesShareBp: total ? Math.round((w + addBack) * 10000 / total) : 0, steps, warnings: pol === 'LEGACY' ? ['LEGACY policy ignores the Labour Code 50% rule in force since 2025-11-21'] : [], disclaimer: DISCLAIMER };
  }

  /* ---- EPS membership (rule IN-PF; EPFO FAQ on the wage ceiling Q9, Q12, Q13, Q22, Q29, Q31; EPS amendment of 22 Aug 2014).
   * Membership of EPS is open only to employees whose wage ON THE DATE OF JOINING, or on the date the new ceiling took effect (17 Sep 2026), does not exceed
   * the ceiling then in force. A person who joined before 1 Sep 2014 is a member. A member stays a member when later wages pass the ceiling (contribution is
   * then on the ceiling). Someone who joined earlier and was excluded for a wage above 15,000 becomes a member from 17 Sep 2026 if the wage then is up to 25,000.
   * Input: joinDate 'YYYY-MM-DD', wageAtJoiningPaise (basic + DA at joining), wagePaise (the wage in the pay month, used for the 17 Sep 2026 test), month 'YYYY-MM'.
   * Without a joining date and joining wage the old inference is kept (from the change: member only if the wage is up to the ceiling) and a warning says so. ---- */
  function epsMembership({ joinDate, wageAtJoiningPaise, wagePaise, month }) {
    const P = Rules.rule('IN-PF').params, E = P.eps, ceil = (d) => P.ceilings.filter(c => c.from <= d).slice(-1)[0].paise, implMonth = E.implementationDate.slice(0, 7);
    if (month !== undefined && month !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail('month must be YYYY-MM');
    const after = month === undefined || month === null || month >= implMonth;   // the pay month includes or follows 17 Sep 2026
    if (!joinDate || wageAtJoiningPaise === undefined || wageAtJoiningPaise === null || wageAtJoiningPaise === '') {
      const c = after ? ceil(E.implementationDate) : Rules.pfCeilingForMonth(month);
      return { member: after ? (wagePaise === undefined ? true : wagePaise <= c) : true, memberBefore: true, basis: 'inferred', steps: ['EPS membership inferred from the current wage (no joining date and joining wage recorded)'], warnings: ['Joining date and wage at joining are not recorded: EPS membership is inferred from the current wage'] };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(joinDate)) fail('joinDate must be YYYY-MM-DD');
    need(wageAtJoiningPaise, 'wage at joining');
    if (joinDate < E.newMemberRuleFrom) return { member: true, memberBefore: true, basis: 'joined-before-2014', steps: [`Joined ${joinDate}, before ${E.newMemberRuleFrom}: EPS member`], warnings: [] };
    const cj = ceil(joinDate);
    if (wageAtJoiningPaise <= cj) return { member: true, memberBefore: joinDate < E.implementationDate, basis: 'wage-at-joining', steps: [`Wage at joining ${Money.fmt(wageAtJoiningPaise)} <= ceiling ${Money.fmt(cj)} on ${joinDate}: EPS member from joining (stays a member when later wages pass the ceiling)`], warnings: [] };
    if (joinDate < E.implementationDate && after) {
      const c2 = ceil(E.implementationDate), ok = wagePaise === undefined ? false : wagePaise <= c2;
      return { member: ok, memberBefore: false, basis: 'implementation-date', steps: [`Excluded at joining (wage ${Money.fmt(wageAtJoiningPaise)} > ceiling ${Money.fmt(cj)}); on ${E.implementationDate} the ceiling is ${Money.fmt(c2)}: ${ok ? 'member from that date' : 'wage above it, not a member'}`], warnings: [] };
    }
    return { member: false, memberBefore: false, basis: 'wage-at-joining', steps: [`Wage at joining ${Money.fmt(wageAtJoiningPaise)} > ceiling ${Money.fmt(cj)} on ${joinDate}: not an EPS member`], warnings: [] };
  }

  /* ---- PF (rule IN-PF). mode 'ceiling' = contribute on min(wage, ceiling); 'actual' = on the full wage.
   * opts.month 'YYYY-MM' picks the ceiling in force (15,000 to 2026-08, 25,000 from 2026-10); null = the latest. September 2026 is a transition month
   * worked out in two periods (1-16 old ceiling, 17-30 new) exactly as in the EPFO FAQ and returned in paise.
   * opts.status (September 2026 only): 'existing' (member of EPF, EPS and EDLI on the old ceiling), 'new-from-17' (not covered before the 17th),
   * 'existing-higher-wage-no-eps' (EPF and EDLI member already contributing on the full wage, joins EPS from the 17th).
   * opts.epsMember overrides the default: before the change everybody is an EPS member; from it only wages up to the ceiling are. ---- */
  function pf(wagePaise, opts) {
    need(wagePaise, 'wage'); const o = Object.assign({ mode: 'ceiling', month: null, status: 'existing' }, opts), P = Rules.rule('IN-PF').params, T = P.transition;
    if (!['ceiling', 'actual'].includes(o.mode)) fail('Unknown PF mode');
    if (o.month !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(o.month)) fail('month must be YYYY-MM');
    if (o.month === T.month) return pfTransition(wagePaise, o, P);
    const ceiling = Rules.pfCeilingForMonth(o.month), afterChange = o.month === null || o.month > T.month;
    const base = o.mode === 'ceiling' ? Math.min(wagePaise, ceiling) : wagePaise;
    const epsMember = o.epsMember !== undefined ? !!o.epsMember : (afterChange ? wagePaise <= ceiling : true);
    const epsBase = epsMember ? Math.min(base, ceiling) : 0, edliBase = Math.min(base, ceiling);
    const employee = Money.roundToRupee(Math.floor(base * P.employeePct12 / 100));
    const employerTotal = Money.roundToRupee(Math.floor(base * P.employerPct / 100));
    const eps = Money.roundToRupee(Math.floor(epsBase * P.epsPctTimes100 / 10000));
    const epf = employerTotal - eps;
    const admin = Money.roundToRupee(Math.floor(base * P.adminPctTimes100 / 10000));   // per member; the INR 500 minimum applies per establishment (see liability())
    const edli = Money.roundToRupee(Math.floor(edliBase * P.edliPctTimes100 / 10000));
    return { basePaise: base, epfWagesPaise: base, epsWagesPaise: epsBase, edliWagesPaise: edliBase, ceilingPaise: ceiling, epsMember, employeePaise: employee, employerEpfPaise: epf, employerEpsPaise: eps, employerTotalPaise: employerTotal, adminChargesPaise: admin, edliPaise: edli,
      steps: [`PF base = ${Money.fmt(base)} (${o.mode}, ceiling ${Money.fmt(ceiling)})`, `Employee 12% = ${Money.fmt(employee)}; employer 12% = ${Money.fmt(employerTotal)} (EPS ${Money.fmt(eps)}${epsMember ? '' : ', not an EPS member'} + EPF ${Money.fmt(epf)})`],
      warnings: o.mode === 'actual' && wagePaise > ceiling ? ['Contributing above the statutory ceiling (voluntary / employer policy)'] : [], disclaimer: DISCLAIMER };
  }
  function pfTransition(wagePaise, o, P) {
    const T = P.transition, c1 = Rules.pfCeilingOnDate('2026-09-16'), c2 = Rules.pfCeilingOnDate('2026-09-17'), pr = (paise, days) => Money.divRound(paise * days, T.monthDays);
    if (!['existing', 'new-from-17', 'existing-higher-wage-no-eps'].includes(o.status)) fail('Unknown September 2026 status');
    const baseOld = o.status === 'new-from-17' ? 0 : o.status === 'existing-higher-wage-no-eps' ? pr(wagePaise, T.oldDays) : pr(Math.min(wagePaise, c1), T.oldDays);
    const baseNew = pr(o.mode === 'actual' ? wagePaise : Math.min(wagePaise, c2), T.newDays);
    const epsOld = o.status === 'existing' ? baseOld : 0, epsMemberNew = o.epsMember !== undefined ? !!o.epsMember : wagePaise <= c2, epsNew = epsMemberNew ? baseNew : 0;
    const epfWages = baseOld + baseNew, epsWages = epsOld + epsNew;
    const employee = Money.divRound(epfWages * P.employeePct12, 100), eps = Money.divRound(epsWages * P.epsPctTimes100, 10000), epf = employee - eps;
    const edli = Money.divRound(epfWages * P.edliPctTimes100, 10000), admin = Money.divRound(epfWages * P.adminPctTimes100, 10000);
    return { basePaise: epfWages, epfWagesPaise: epfWages, epsWagesPaise: epsWages, edliWagesPaise: epfWages, ceilingPaise: c2, epsMember: epsMemberNew, transition: true, status: o.status, employeePaise: employee, employerEpfPaise: epf, employerEpsPaise: eps, employerTotalPaise: employee, adminChargesPaise: admin, edliPaise: edli,
      steps: [`September 2026 in two periods: 1-16 Sept (${T.oldDays} days, ceiling ${Money.fmt(c1)}) wages ${Money.fmt(baseOld)}; 17-30 Sept (${T.newDays} days, ceiling ${Money.fmt(c2)}) wages ${Money.fmt(baseNew)}; EPF wages ${Money.fmt(epfWages)}, EPS wages ${Money.fmt(epsWages)}`, `Employee 12% = ${Money.fmt(employee)}; EPS 8.33% = ${Money.fmt(eps)}; employer EPF = ${Money.fmt(epf)}; EDLI ${Money.fmt(edli)}; admin ${Money.fmt(admin)}`],
      warnings: ['September 2026 amounts carry paise as in the EPFO FAQ'], disclaimer: DISCLAIMER };
  }

  /* ---- ESI (rule IN-ESI). coveredInPeriod: employee already covered earlier in the contribution period stays covered.
   * disability: ceiling is the higher INR 25,000. wageDays: days of the wage period; when given, an employee whose daily average
   * wage (wage / wageDays) is up to INR 176 pays no employee share (the employer still pays his 3.25%). ---- */
  function esi(wagePaise, opts) {
    need(wagePaise, 'wage'); const o = Object.assign({ coveredInPeriod: false, ceilingPaise: null, disability: false, wageDays: null }, opts), P = Rules.rule('IN-ESI').params;
    const ceiling = o.ceilingPaise !== null ? need(o.ceilingPaise, 'ceiling') : (o.disability ? P.ceilingDisabilityPaise : P.ceilingPaise);
    const eligible = wagePaise <= ceiling || o.coveredInPeriod;
    if (!eligible) return { eligible: false, employeeExempt: false, employeePaise: 0, employerPaise: 0, steps: [`Wage ${Money.fmt(wagePaise)} > ceiling ${Money.fmt(ceiling)}: not covered`], warnings: [], disclaimer: DISCLAIMER };
    if (o.wageDays !== null && !(Number.isInteger(o.wageDays) && o.wageDays >= 1 && o.wageDays <= 31)) throw new Error('wageDays must be a whole number from 1 to 31');
    const exempt = o.wageDays !== null && wagePaise <= P.exemptDailyWagePaise * o.wageDays;
    const emp = exempt ? 0 : Money.ceilToRupee(Math.ceil(wagePaise * P.employeePctTimes100 / 10000)), er = Money.ceilToRupee(Math.ceil(wagePaise * P.employerPctTimes100 / 10000));
    const steps = [exempt ? `Daily average wage up to ${Money.fmt(P.exemptDailyWagePaise)} (${Money.fmt(wagePaise)} over ${o.wageDays} days): no employee share; employer 3.25% = ${Money.fmt(er)} (rounded up to the rupee)` : `Employee 0.75% = ${Money.fmt(emp)}; employer 3.25% = ${Money.fmt(er)} (rounded up to the rupee)`];
    return { eligible: true, employeeExempt: exempt, employeePaise: emp, employerPaise: er, steps,
      warnings: wagePaise > ceiling ? ['Above ceiling but covered for the rest of the contribution period'] : [], disclaimer: DISCLAIMER };
  }

  /* ---- Income tax (rules IN-TAX-NEW / IN-TAX-OLD). Input is TAXABLE income (after deductions). ---- */
  function slabTax(income, slabs) {
    let num = 0, last = 0; const rows = [];
    for (const [upto, pct] of slabs) { if (income <= last) break; const slice = Math.min(income, upto) - last; num += slice * pct; rows.push({ fromPaise: last, toPaise: Math.min(income, upto), pct, slice }); last = upto; }
    return { taxPaise: Money.divRound(num, 100), rows };
  }
  function taxBeforeCess(income, cfg) {           // slab tax -> rebate (+marginal relief) -> surcharge (+marginal relief)
    const s = slabTax(income, cfg.slabs); let tax = s.taxPaise, rebate = 0, rebateRelief = 0;
    const rb = cfg.rebate;
    if (income <= rb.maxTaxablePaise) { rebate = Math.min(tax, rb.maxRebatePaise); tax -= rebate; }
    else if (rb.marginalRelief && tax > income - rb.maxTaxablePaise) { rebateRelief = tax - (income - rb.maxTaxablePaise); tax -= rebateRelief; }
    const band = cfg.surcharge.find(b => income <= b[0]); const idx = cfg.surcharge.indexOf(band); const pct = band[1];
    let surcharge = Money.divRound(tax * pct, 100), surchargeRelief = 0;
    if (pct > 0) {
      const T = cfg.surcharge[idx - 1][0], atT = taxBeforeCess(T, cfg).totalPaise;       // tax incl. lower-band surcharge at the threshold
      const maxTotal = atT + (income - T);
      if (tax + surcharge > maxTotal) { const s2 = Math.max(0, maxTotal - tax); surchargeRelief = surcharge - s2; surcharge = s2; }
    }
    return { slabTaxPaise: s.taxPaise, rows: s.rows, rebatePaise: rebate, rebateMarginalReliefPaise: rebateRelief, surchargePaise: surcharge, surchargeMarginalReliefPaise: surchargeRelief, surchargePct: pct, totalPaise: tax + surcharge };
  }
  function incomeTax(taxableIncomePaise, regime) {
    need(taxableIncomePaise, 'taxable income'); if (!['new', 'old'].includes(regime)) fail('Unknown regime');
    const unroundedIncomePaise = taxableIncomePaise; taxableIncomePaise = Money.roundS516(taxableIncomePaise);   // s.516: total income is rounded before tax is worked out
    const rule = Rules.rule(regime === 'new' ? 'IN-TAX-NEW' : 'IN-TAX-OLD'), cfg = rule.params;
    const r = taxBeforeCess(taxableIncomePaise, cfg);
    const cess = Money.divRound(r.totalPaise * cfg.cessPct, 100), total = r.totalPaise + cess;
    const steps = []; if (unroundedIncomePaise !== taxableIncomePaise) steps.push(`Total income ${Money.fmt(unroundedIncomePaise)} rounded to ${Money.fmt(taxableIncomePaise)} (s.516)`);
    steps.push(`Slab tax on ${Money.fmt(taxableIncomePaise)} = ${Money.fmt(r.slabTaxPaise)}`);
    if (r.rebatePaise) steps.push(`Rebate 87A-type = ${Money.fmt(r.rebatePaise)}`);
    if (r.rebateMarginalReliefPaise) steps.push(`Rebate marginal relief = ${Money.fmt(r.rebateMarginalReliefPaise)}`);
    if (r.surchargePct) steps.push(`Surcharge ${r.surchargePct}% = ${Money.fmt(r.surchargePaise)} (marginal relief ${Money.fmt(r.surchargeMarginalReliefPaise)})`);
    steps.push(`Cess ${cfg.cessPct}% = ${Money.fmt(cess)}; total = ${Money.fmt(total)}`);
    return Object.assign({ regime, taxableIncomePaise, cessPaise: cess, totalTaxPaise: total, roundedIncomePaise: taxableIncomePaise, payableRoundedTo10Paise: Money.roundS516(total), ruleStatus: rule.status, steps, warnings: rule.status !== 'Verified' ? ['Tax rule status: ' + rule.status] : [], disclaimer: DISCLAIMER }, r);
  }
  /* Taxable income from salary. HRA (old regime only): least of received, rent-10% of (basic+DA), 50%/40% of (basic+DA). */
  /* Rule IN-HRA (Income-tax Rules 2026 rule 279): is the work city one of the places with the 50% limit? month 'YYYY-MM' (optional): months before 2026-04 use the old four-city list; no month = the current list. Case-insensitive. */
  function hraMetro(city, month) {
    const P = Rules.rule('IN-HRA').params, list = (month && /^\d{4}-\d{2}$/.test(month) && month < P.metroFromMonth) ? P.legacyMetroCities : P.metroCities;
    return typeof city === 'string' && list.some(c => c.toLowerCase() === city.trim().toLowerCase());
  }
  function hraExemption({ hraReceivedPaise, basicPlusDaPaise, rentPaidPaise, metro }) {
    need(hraReceivedPaise, 'HRA'); need(basicPlusDaPaise, 'basic+DA'); need(rentPaidPaise, 'rent');
    if (!rentPaidPaise) return 0; const a = hraReceivedPaise, b = Math.max(0, rentPaidPaise - Math.floor(basicPlusDaPaise / 10)), c = Math.floor(basicPlusDaPaise * (metro ? 50 : 40) / 100);
    return Math.min(a, b, c);
  }
  /* Employer NPS deduction (rule IN-NPS): min(employer contribution, cap% x (basic + DA)). Annual paise in, paise out. */
  function npsEmployerDeduction({ employerContributionPaise, basicPlusDaPaise, regime, sector = 'private' }) {
    need(employerContributionPaise, 'employer NPS'); need(basicPlusDaPaise, 'basic+DA');
    if (!['new', 'old'].includes(regime)) fail('Unknown regime'); if (!['private', 'govt'].includes(sector)) fail('Unknown sector');
    const pct = Rules.rule('IN-NPS').params.employerCapPct[regime][sector], cap = Math.floor(basicPlusDaPaise * pct / 100), allowed = Math.min(employerContributionPaise, cap);
    return { deductiblePaise: allowed, capPaise: cap, capPct: pct, excessPaise: employerContributionPaise - allowed, steps: [`Cap = ${pct}% x ${Money.fmt(basicPlusDaPaise)} = ${Money.fmt(cap)}; deductible = ${Money.fmt(allowed)}`], warnings: employerContributionPaise > cap ? ['Employer NPS above the cap: the excess is taxable'] : [], disclaimer: DISCLAIMER };
  }
  function salaryTaxable({ grossAnnualPaise, regime, professionalTaxAnnualPaise = 0, hraExemptionPaise = 0, deduction80CPaise = 0, employerNpsDeductionPaise = 0, ownNps1BPaise = 0, perquisitesPaise = 0 }) {
    need(grossAnnualPaise, 'gross'); const cfg = Rules.rule(regime === 'new' ? 'IN-TAX-NEW' : 'IN-TAX-OLD').params;
    // Professional tax (section 19(1) Table Sl. No. 1) is deductible only in the old regime; section 202(2)(a)(iv) removes it in the new regime. Employer NPS is allowed in both.
    let t = grossAnnualPaise + need(perquisitesPaise, 'perquisites') - cfg.standardDeductionPaise - (cfg.professionalTaxDeductible ? need(professionalTaxAnnualPaise, 'professional tax') : 0) - need(employerNpsDeductionPaise, 'employer NPS deduction');
    if (regime === 'old') t -= hraExemptionPaise + Math.min(deduction80CPaise, cfg.max80CPaise) + Math.min(need(ownNps1BPaise, 'own NPS'), Rules.rule('IN-NPS').params.ownExtraCapOldPaise);
    return Math.max(0, t);
  }

  /* ---- Perquisite: interest-free / concessional loan (rule IN-PERQ-LOAN) ----
   * monthEndBalancesPaise: outstanding balance for each month of the year (12 entries, 0 when no loan).
   * benchmarkRatePctX100 (e.g. 1000 = 10.00%) is supplied by the caller; chargedRatePctX100 is what the employee pays. */
  function loanPerquisite({ monthEndBalancesPaise, benchmarkRatePctX100, chargedRatePctX100 = 0, medical = false }) {
    if (!Array.isArray(monthEndBalancesPaise) || monthEndBalancesPaise.length !== 12) fail('12 monthly balances required');
    monthEndBalancesPaise.forEach((b, i) => need(b, 'balance ' + (i + 1))); need(benchmarkRatePctX100, 'benchmark rate'); need(chargedRatePctX100, 'charged rate');
    const P = Rules.rule('IN-PERQ-LOAN').params, maxBal = Math.max(...monthEndBalancesPaise);
    if (maxBal <= P.exemptTotalLoanPaise) return { perquisitePaise: 0, exempt: true, steps: [`Largest balance ${Money.fmt(maxBal)} <= ${Money.fmt(P.exemptTotalLoanPaise)}: exempt`], warnings: [], disclaimer: DISCLAIMER };
    if (medical) return { perquisitePaise: 0, exempt: true, steps: ['Medical-treatment loan treated as exempt (simplified)'], warnings: ['Medical exemption conditions are not checked'], disclaimer: DISCLAIMER };
    const diff = Math.max(0, benchmarkRatePctX100 - chargedRatePctX100);
    const num = monthEndBalancesPaise.reduce((a, b) => a + b * diff, 0);                  // balance x (bps) summed over months
    const perq = Money.divRound(num, 10000 * 12);
    return { perquisitePaise: perq, exempt: false, steps: [`Sum of monthly balances x (${(benchmarkRatePctX100 / 100).toFixed(2)}% - ${(chargedRatePctX100 / 100).toFixed(2)}%) / 12 = ${Money.fmt(perq)}`], warnings: ['Benchmark rate is a caller input'], disclaimer: DISCLAIMER };
  }

  /* ---- Reimbursement taxability. No exemption limits are hard-coded: each item carries its own cap and the regimes
   * in which an exemption exists. exempt = min(paid, bills, cap) when the regime allows it, else 0. ---- */
  function reimbursements(items, regime) {
    if (!Array.isArray(items)) fail('items required'); if (!['new', 'old'].includes(regime)) fail('Unknown regime');
    let paid = 0, exempt = 0; const lines = [];
    for (const it of items) {
      if (!it || !it.code) fail('Item code required'); need(it.paidPaise, it.code + ' paid'); need(it.billsPaise, it.code + ' bills');
      const allowed = Array.isArray(it.exemptIn) && it.exemptIn.includes(regime), cap = it.capPaise === undefined || it.capPaise === null ? Infinity : need(it.capPaise, it.code + ' cap');
      const ex = allowed ? Math.min(it.paidPaise, it.billsPaise, cap) : 0;
      lines.push({ code: it.code, paidPaise: it.paidPaise, exemptPaise: ex, taxablePaise: it.paidPaise - ex, reason: !allowed ? 'no exemption in ' + regime + ' regime' : (ex < it.paidPaise ? 'limited by bills/cap' : 'fully exempt') });
      paid += it.paidPaise; exempt += ex;
    }
    return { paidPaise: paid, exemptPaise: exempt, taxablePaise: paid - exempt, lines, steps: lines.map(l => `${l.code}: paid ${Money.fmt(l.paidPaise)}, exempt ${Money.fmt(l.exemptPaise)} (${l.reason})`), warnings: [], disclaimer: DISCLAIMER };
  }

  /* ---- Statutory bonus (rule IN-BONUS). monthlyWagesPaise: the wage for each month actually worked in the accounting year.
   * Months with wages above the eligibility ceiling are not counted; each counted month uses min(wage, max(7,000, minimum wage)). ---- */
  function bonus({ monthlyWagesPaise, ratePctX100, minimumWagePaise = 0, daysWorked, disqualified = false }) {
    if (!Array.isArray(monthlyWagesPaise)) fail('monthlyWagesPaise required'); const P = Rules.rule('IN-BONUS').params;
    monthlyWagesPaise.forEach((w, i) => need(w, 'wage of month ' + (i + 1))); need(minimumWagePaise, 'minimum wage');
    if (!isInt(ratePctX100) || ratePctX100 < P.minPctX100 || ratePctX100 > P.maxPctX100) fail('Bonus rate must be between 8.33% and 20%');
    const days = daysWorked === undefined ? monthlyWagesPaise.length * 30 : need(daysWorked, 'days worked');
    const ceil = Math.max(P.calcCeilingPaise, minimumWagePaise), none = (why) => ({ eligible: false, bonusPaise: 0, eligibleMonths: 0, calcBasePaise: 0, steps: [why], warnings: [], disclaimer: DISCLAIMER });
    if (disqualified === true) return none('Dismissed for fraud, riotous or violent behaviour on the premises, theft / misappropriation / sabotage of property, or conviction for sexual harassment: disqualified from bonus (Code on Wages s.29)');
    if (days < P.minDaysWorked) return none(`Worked ${days} day(s) < ${P.minDaysWorked}: not eligible`);
    const counted = monthlyWagesPaise.filter(w => w > 0 && w <= P.eligibilityCeilingPaise); if (!counted.length) return none('No month with wages up to ' + Money.fmt(P.eligibilityCeilingPaise) + ': not eligible');
    const base = counted.reduce((a, w) => a + Math.min(w, ceil), 0), raw = Money.divRound(base * ratePctX100, 10000), pay = Money.roundToRupee(Math.max(raw, P.minAmountPaise));
    const dropped = monthlyWagesPaise.filter(w => w > P.eligibilityCeilingPaise).length;
    return { eligible: true, eligibleMonths: counted.length, calcBasePaise: base, calcCeilingPaise: ceil, ratePctX100, bonusPaise: pay,
      steps: [`${counted.length} eligible month(s); wage base capped at ${Money.fmt(ceil)} a month = ${Money.fmt(base)}`, `${(ratePctX100 / 100).toFixed(2)}% = ${Money.fmt(raw)}${raw < P.minAmountPaise ? '; raised to the INR 100 minimum' : ''}; payable ${Money.fmt(pay)}`],
      warnings: dropped ? [`${dropped} month(s) with wages above ${Money.fmt(P.eligibilityCeilingPaise)} were left out`] : [], disclaimer: DISCLAIMER };
  }

  /* Code on Wages s.39(1): bonus is credited to the bank account within eight months of the close of the accounting year (which starts on 1 April);
   * only the appropriate Government can extend it, by up to two years in total. year = '2025-26' -> close 31 Mar 2026 -> last month for payment 2026-11. */
  function bonusPaymentDeadline(year) {
    if (typeof year !== 'string' || !/^\d{4}-\d{2}$/.test(year) || Number(year.slice(5)) !== (Number(year.slice(0, 4)) + 1) % 100) fail('Accounting year like 2025-26 required');
    const endY = Number(year.slice(0, 4)) + 1, P = Rules.rule('IN-BONUS').params, d = new Date(Date.UTC(endY, 2 + P.paymentMonthsAfterYearEnd, 1)); // 1st of the month 8 months after March
    return { closeDate: endY + '-03-31', lastMonth: d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'), months: P.paymentMonthsAfterYearEnd };
  }

  /* ---- Labour Welfare Fund (strict table; unknown state = not modelled, never guessed) ---- */
  function lwf({ state, month }) {
    if (!isInt(month) || month < 1 || month > 12) fail('month 1-12 required');
    const st = Rules.LWF.states[state];
    if (!st) return { modelled: false, employeePaise: 0, employerPaise: 0, steps: [`${state || '(blank)'}: LWF not modelled in this table - check the state board`], warnings: ['LWF not modelled for this state'], disclaimer: DISCLAIMER };
    const due = st.months.includes(month);
    return { modelled: true, due, employeePaise: due ? st.employeePaise : 0, employerPaise: due ? st.employerPaise : 0, steps: [due ? `${state}: employee ${Money.fmt(st.employeePaise)} + employer ${Money.fmt(st.employerPaise)} in month ${month}` : `${state}: nothing due in month ${month} (cycle months ${st.months.join(',')})`], warnings: [], disclaimer: DISCLAIMER };
  }

  /* ---- Arrears (rule IN-ARREARS). months: [{month, paidGrossPaise, revisedGrossPaise, paidWagesPaise, revisedWagesPaise}] ----
   * PF and ESI are recomputed month by month on paid vs revised Code wages; only increases are charged. */
  function arrears(months, opts) {
    if (!Array.isArray(months) || !months.length) fail('months required'); const o = Object.assign({ pfMode: 'ceiling' }, opts);
    let gross = 0, pfEmp = 0, pfErEpf = 0, pfEps = 0, esiEmp = 0, esiEr = 0, arrW = 0, arrEpsW = 0; const rows = [];
    for (const m of months) {
      if (!m || !m.month) fail('month label required'); ['paidGrossPaise', 'revisedGrossPaise', 'paidWagesPaise', 'revisedWagesPaise'].forEach(k => need(m[k], m.month + ' ' + k));
      if (m.revisedGrossPaise < m.paidGrossPaise) fail(m.month + ': revised gross is below paid gross (recovery, not arrears)');
      const g = m.revisedGrossPaise - m.paidGrossPaise, a = pf(m.paidWagesPaise, { mode: o.pfMode, month: m.month }), b = pf(m.revisedWagesPaise, { mode: o.pfMode, month: m.month });
      const ea = esi(m.paidWagesPaise), eb = esi(m.revisedWagesPaise);   // ESI is on the Code wages (s.2(88)), like PF; the INR 176 exemption is not applied to arrears
      const dEmp = Math.max(0, b.employeePaise - a.employeePaise), dEpf = Math.max(0, b.employerEpfPaise - a.employerEpfPaise), dEps = Math.max(0, b.employerEpsPaise - a.employerEpsPaise);
      const dEsiE = eb.eligible ? Math.max(0, eb.employeePaise - ea.employeePaise) : 0, dEsiR = eb.eligible ? Math.max(0, eb.employerPaise - ea.employerPaise) : 0;
      const dEpfW = Math.max(0, b.epfWagesPaise - a.epfWagesPaise), dEpsW = Math.max(0, b.epsWagesPaise - a.epsWagesPaise); arrW += dEpfW; arrEpsW += dEpsW;
      gross += g; pfEmp += dEmp; pfErEpf += dEpf; pfEps += dEps; esiEmp += dEsiE; esiEr += dEsiR;
      rows.push({ month: m.month, arrearsPaise: g, pfEmployeePaise: dEmp, esiEmployeePaise: dEsiE });
    }
    return { arrearsGrossPaise: gross, arrearEpfWagesPaise: arrW, arrearEpsWagesPaise: arrEpsW, pfEmployeePaise: pfEmp, pfEmployerEpfPaise: pfErEpf, pfEmployerEpsPaise: pfEps, esiEmployeePaise: esiEmp, esiEmployerPaise: esiEr, rows,
      steps: rows.map(r => `${r.month}: arrears ${Money.fmt(r.arrearsPaise)}, PF ${Money.fmt(r.pfEmployeePaise)}, ESI ${Money.fmt(r.esiEmployeePaise)}`),
      warnings: ['Relief under s.89 (Form 10E) is not modelled'], disclaimer: DISCLAIMER };
  }
  /* Tax on a one-off addition (arrears, bonus): tax(after) - tax(before), optionally spread over the months left. */
  function incrementalTax({ taxableBeforePaise, addedTaxablePaise, regime, monthsLeft = 1 }) {
    need(taxableBeforePaise, 'before'); need(addedTaxablePaise, 'added'); if (!isInt(monthsLeft) || monthsLeft < 1 || monthsLeft > 12) fail('monthsLeft 1-12');
    const a = incomeTax(taxableBeforePaise, regime).totalTaxPaise, b = incomeTax(taxableBeforePaise + addedTaxablePaise, regime).totalTaxPaise, extra = b - a;
    return { taxBeforePaise: a, taxAfterPaise: b, extraTaxPaise: extra, perMonthPaise: Money.roundToRupee(Money.divRound(extra, monthsLeft)), monthsLeft, steps: [`Tax before ${Money.fmt(a)}; after adding ${Money.fmt(addedTaxablePaise)} = ${Money.fmt(b)}; extra ${Money.fmt(extra)}`], warnings: ['Relief under s.89 is not modelled'], disclaimer: DISCLAIMER };
  }

  /* ---- Tax on a salary-arrears payment (supplementary run) and relief under section 157(1) (rule 73 of the Income-tax Rules 2026; was section 89 / rule 21A).
   * Input (all paise): newAnnualPaise / oldAnnualPaise = the taxable income of the year at the revised / the old salary; stackPaise = taxable pay of earlier supplementary
   * runs of the same tax year; currentYearMonths = arrears months that belong to the tax year of payment; priorYears = [{ months, addPerMonthPaise, oldAnnualPaise }] the arrears
   * months of each EARLIER tax year with that year's taxable income at the old salary.
   * 1) Months of the same tax year are already inside the year's income at the revised salary; the months paid at the old salary came with less tax deducted, so the shortfall
   *    is (tax at revised - tax at old) / 12 for each such month (catch-up).
   * 2) Arrears of earlier years are new income of this year: tax(new + stack + arrears) - tax(new + stack).
   * 3) With Form 39 (rule 73(4): the employee gives it to the payer): relief = A - B if A > B, A = the tax on those arrears in this year (step 2), B = for each earlier year the
   *    tax the same amount adds to that year's own income. The relief reduces the tax recovered; it is never negative. ---- */
  function arrearsTax({ regime, newAnnualPaise, oldAnnualPaise, stackPaise = 0, currentYearMonths = 0, priorYears = [], form39 = false }) {
    need(newAnnualPaise, 'new annual'); need(oldAnnualPaise, 'old annual'); need(stackPaise, 'stack');
    if (!isInt(currentYearMonths) || currentYearMonths < 0 || currentYearMonths > 12) fail('currentYearMonths 0-12');
    if (!Array.isArray(priorYears)) fail('priorYears must be a list');
    const T = (x) => incomeTax(x, regime).totalTaxPaise, py = priorYears.map(y => { if (!isInt(y.months) || y.months < 1) fail('months of an earlier year must be a whole number of 1 or more'); need(y.addPerMonthPaise, 'add per month'); need(y.oldAnnualPaise, 'old annual of the earlier year'); return { months: y.months, addPaise: y.months * y.addPerMonthPaise, oldAnnualPaise: y.oldAnnualPaise }; });
    const priorGross = py.reduce((a, y) => a + y.addPaise, 0);
    const catchUp = Money.divRound(currentYearMonths * Math.max(0, T(newAnnualPaise) - T(oldAnnualPaise)), 12);
    const A = priorGross > 0 ? T(newAnnualPaise + stackPaise + priorGross) - T(newAnnualPaise + stackPaise) : 0;
    const B = py.reduce((a, y) => a + (T(y.oldAnnualPaise + y.addPaise) - T(y.oldAnnualPaise)), 0);
    const relief = form39 && A > B ? A - B : 0, extra = Math.max(0, catchUp + A - relief);
    const steps = [`Same-year months ${currentYearMonths}: catch-up ${Money.fmt(catchUp)} (tax at the revised salary ${Money.fmt(T(newAnnualPaise))} less at the old ${Money.fmt(T(oldAnnualPaise))}, x ${currentYearMonths}/12)`, `Arrears of earlier years ${Money.fmt(priorGross)}: tax on them this year A = ${Money.fmt(A)}`];
    if (form39) steps.push(`Form 39 (s.157(1), rule 73): tax on the same arrears in their own years B = ${Money.fmt(B)}; relief ${Money.fmt(relief)}`);
    return { catchUpPaise: catchUp, priorGrossPaise: priorGross, aPaise: A, bPaise: B, reliefPaise: relief, extraTaxPaise: extra, steps, warnings: priorGross > 0 ? ['The tax of the earlier years is worked out with the current rules and the current projection of that year, not with that year\'s own slabs'] : [], disclaimer: DISCLAIMER };
  }

  /* ---- Professional tax (strict: unknown state is an error; no silent Karnataka fallback). ---- */
  function professionalTax({ state, grossMonthlyPaise, month, gender, spread = false, city }) {
    let st = Rules.PT.states[state]; if (!st) fail('Unknown state for professional tax: ' + state);
    // Some states leave the rates to the local body (Tamil Nadu: Greater Chennai Corporation has its own table): a city variant replaces the slabs
    const cv = st.cityVariants && typeof city === 'string' ? Object.keys(st.cityVariants).find(k => k.toLowerCase() === city.trim().toLowerCase()) : undefined;
    if (cv) st = Object.assign({}, st, st.cityVariants[cv], { cityVariantName: cv });
    need(grossMonthlyPaise, 'gross'); if (!isInt(month) || month < 1 || month > 12) fail('month 1-12 required');
    if (st.mode === 'none') return { paise: 0, steps: [state + ': no professional tax'], warnings: [], disclaimer: DISCLAIMER };
    if (st.womenExemptUpToPaise !== undefined && gender === 'F' && grossMonthlyPaise <= st.womenExemptUpToPaise) return { paise: 0, steps: [state + ': women exemption (monthly pay up to ' + Money.fmt(st.womenExemptUpToPaise) + ')'], warnings: [], disclaimer: DISCLAIMER };
    const slab = (g) => st.slabs.find(s => g <= s[0])[1];
    if (st.mode === 'monthly') { let a = slab(grossMonthlyPaise); if (st.febBump && month === 2 && a === st.slabs[st.slabs.length - 1][1]) a = st.febBump; if (st.marBumps && month === 3 && st.marBumps[a] !== undefined) a = st.marBumps[a]; return { paise: a, steps: [`${state} monthly slab = ${Money.fmt(a)}`], warnings: [], disclaimer: DISCLAIMER }; }
    const half = slab(grossMonthlyPaise * 6);   // half-yearly liability on 6 months' gross
    if (spread) return { paise: Money.roundToRupee(Money.divRound(half, 6)), halfYearlyLiabilityPaise: half, steps: [`${state}${st.cityVariantName ? ' (' + st.cityVariantName + ')' : ''} half-yearly liability ${Money.fmt(half)} spread over 6 months`], warnings: [], disclaimer: DISCLAIMER };
    return { paise: st.lumpMonths.includes(month) ? half : 0, halfYearlyLiabilityPaise: half, steps: [`${state} half-yearly liability ${Money.fmt(half)} deducted in months ${st.lumpMonths.join(',')}`], warnings: [], disclaimer: DISCLAIMER };
  }

  /* ---- Gratuity (rule IN-GRATUITY). Service given as completed years + extra months. ---- */
  function gratuity({ lastWagePaise, years, extraMonths = 0, fixedTerm = false, exitReason = 'resignation' }) {
    need(lastWagePaise, 'last wage'); if (!isInt(years) || years < 0 || !isInt(extraMonths) || extraMonths < 0 || extraMonths > 11) fail('Invalid service');
    const P = Rules.rule('IN-GRATUITY').params, minYears = fixedTerm ? P.minYearsFixedTerm : P.minYearsPermanent;
    const waived = ['death', 'disability'].includes(exitReason);
    const counted = years + (extraMonths > P.roundUpAfterMonths ? 1 : 0);
    if (years < minYears && !waived) return { eligible: false, amountPaise: 0, steps: [`Service ${years}y ${extraMonths}m < ${minYears}y minimum (${fixedTerm ? 'fixed-term' : 'permanent'})`], warnings: [], disclaimer: DISCLAIMER };
    const raw = Money.divRound(lastWagePaise * P.daysPerYear * counted, P.monthDivisor), amt = Math.min(raw, P.capPaise);
    return { eligible: true, countedYears: counted, uncappedPaise: raw, amountPaise: amt, capped: raw > P.capPaise, steps: [`${Money.fmt(lastWagePaise)} x 15/26 x ${counted} = ${Money.fmt(raw)}`, raw > P.capPaise ? `Capped at ${Money.fmt(P.capPaise)}` : 'Within cap'], warnings: Rules.rule('IN-GRATUITY').status !== 'Verified' ? ['Gratuity rule status: Needs Review'] : [], disclaimer: DISCLAIMER };
  }

  /* ---- Monthly statutory liability register (challan amounts). rows: one per payroll record, all paise:
   * {pfBasePaise, pfEmployeePaise, pfEmployerEpfPaise, pfEmployerEpsPaise, esiEmployeePaise, esiEmployerPaise, ptPaise, lwfPaise, lwfEmployerPaise, tdsPaise}
   * Admin charge and EDLI are computed ONCE on the establishment total (admin has an INR 500 minimum per establishment, not per employee). ---- */
  function liability(rows) {
    if (!Array.isArray(rows)) fail('rows required'); const P = Rules.rule('IN-PF').params;
    const sum = (k) => rows.reduce((a, r) => a + (need(r[k] || 0, k), r[k] || 0), 0);
    const base = sum('pfBasePaise'), pfEmp = sum('pfEmployeePaise'), epf = sum('pfEmployerEpfPaise'), eps = sum('pfEmployerEpsPaise');
    const admin = base > 0 ? Math.max(Money.roundToRupee(Math.floor(base * P.adminPctTimes100 / 10000)), P.adminMinPaise) : 0;
    const edli = Money.roundToRupee(Math.floor(base * P.edliPctTimes100 / 10000));
    const esiE = sum('esiEmployeePaise'), esiR = sum('esiEmployerPaise'), pt = sum('ptPaise'), lwfE = sum('lwfPaise'), lwfR = sum('lwfEmployerPaise'), tds = sum('tdsPaise');
    const lines = [
      { code: 'EPF-AC01', head: 'EPF A/c 01 (employee 12% + employer EPF share)', paise: pfEmp + epf },
      { code: 'EPS-AC10', head: 'EPS A/c 10 (employer pension share)', paise: eps },
      { code: 'ADMIN-AC02', head: 'EPF administration charges A/c 02', paise: admin },
      { code: 'EDLI-AC21', head: 'EDLI contribution A/c 21', paise: edli },
      { code: 'ESI', head: 'ESI (employee + employer)', paise: esiE + esiR },
      { code: 'PT', head: 'Professional tax', paise: pt },
      { code: 'LWF', head: 'Labour Welfare Fund (employee + employer)', paise: lwfE + lwfR },
      { code: 'TDS-192', head: 'TDS on salary (s.192)', paise: tds }
    ];
    const total = lines.reduce((a, l) => a + l.paise, 0);
    return { lines, totalPaise: total, pfWageBasePaise: base, employeeSharePaise: pfEmp + esiE + pt + lwfE + tds, employerSharePaise: epf + eps + admin + edli + esiR + lwfR,
      steps: lines.map(l => `${l.head}: ${Money.fmt(l.paise)}`), warnings: ['Account heads and rates are Needs Review; arrears add no admin/EDLI base here'], disclaimer: DISCLAIMER };
  }

  const api = { Money, wages, pf, esi, slabTax, incomeTax, hraExemption, npsEmployerDeduction, salaryTaxable, loanPerquisite, reimbursements, bonus, bonusPaymentDeadline, hraMetro, epsMembership, arrearsTax, lwf, arrears, incrementalTax, liability, professionalTax, gratuity, DISCLAIMER };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.InEngine = api;
})(typeof self !== 'undefined' ? self : this);
