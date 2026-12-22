/* Run: node tests/uae-payroll.test.js  — expected values from an independent Python exact-fraction calculation. */
const P = require('../uae/uae-payroll.js'), M = require('../uae/uae-model.js');
let pass = 0, fail = 0; const t = (n, f) => { try { f(); pass++; console.log('  ok   ' + n); } catch (e) { fail++; console.log('  FAIL ' + n + ' :: ' + e.message); } };
const eq = (a, b, m) => { if (a !== b) throw new Error((m || '') + ' expected ' + b + ' got ' + a); };
const has = (arr, s) => { if (!arr.some(x => String(x.code || x).includes(s))) throw new Error('missing ' + s + ' in ' + JSON.stringify(arr)); };
const seed = M.seedEmployees(); const byNo = (n) => seed.find(e => e.empNo === n);
const line = (r, code) => r.lines.find(l => l.code === code);
const comp = (o) => Object.assign({ id: 'c' + Math.random(), code: 'BONUS1', description: 'x', type: 'earning', category: 'commission', calc: 'fixed', amount: 100, frequency: 'per-period', effectiveFrom: '2026-01-01', effectiveTo: null, affectsGross: true, approvalRequired: false, status: 'Approved', createdBy: 'hr' }, o);

console.log('# month resolution');
t('full month, 31 days: gross = 12000+4000+1000+500 = 17,500', () => { const r = P.resolveMonth(byNo('UAE-E001'), [], 2026, 1); eq(r.grossFils, 1750000); eq(r.netFils, 1750000); eq(r.exceptions.length, 0); });
t('mid-month joiner (16 of 31 days): basic 2322.58, housing 774.19, transport 258.06', () => { const r = P.resolveMonth(byNo('UAE-E002'), [], 2025, 10); eq(line(r, 'BASIC').fils, 232258); eq(line(r, 'HOUSING').fils, 77419); eq(line(r, 'TRANSPORT').fils, 25806); eq(r.employmentDaysInMonth, 16); });
t('30-day basis: joiner 16/30 = 2400.00', () => eq(line(P.resolveMonth(byNo('UAE-E002'), [], 2025, 10, { proRataBasis: '30-day' }), 'BASIC').fils, 240000));
t('30-day basis: full 31-day month is capped at 30/30 (no overpay)', () => eq(line(P.resolveMonth(byNo('UAE-E002'), [], 2025, 12, { proRataBasis: '30-day' }), 'BASIC').fils, 450000));
t('leaver: contract ends 10 Mar → 10/31 of 12000 = 3870.97', () => { const e = Object.assign({}, byNo('UAE-E001'), { contractEnd: '2026-03-10' }); eq(line(P.resolveMonth(e, [], 2026, 3), 'BASIC').fils, 387097); });
t('not employed in period → exception, zero pay', () => { const r = P.resolveMonth(byNo('UAE-E002'), [], 2025, 9); eq(r.netFils, 0); has(r.exceptions, 'NOT_EMPLOYED_IN_PERIOD'); });
t('mid-period salary revision: 5000 to 14 Mar, 5500 from 15 Mar = 5274.19 (segments rounded separately)', () => {
  const e = Object.assign({}, byNo('UAE-E001'), { housing: 0, transport: 0, otherFixed: 0, joinDate: '2020-01-01', contractEnd: '2030-01-01' });
  const v1 = comp({ code: 'BASIC', category: 'basic', amount: 5000, frequency: 'monthly', effectiveFrom: '2020-01-01', effectiveTo: '2026-03-14', gratuityBase: true });
  const v2 = comp({ code: 'BASIC', category: 'basic', amount: 5500, frequency: 'monthly', effectiveFrom: '2026-03-15', gratuityBase: true });
  const r = P.resolveMonth(e, [v1, v2], 2026, 3); const b = r.lines.filter(l => l.code === 'BASIC'); eq(b.length, 2); eq(b[0].fils, 225806); eq(b[1].fils, 301613); eq(r.grossFils, 527419); });
t('explicit component replaces the implicit Employee Master value for that code', () => { const e = Object.assign({}, byNo('UAE-E001'), { housing: 0, transport: 0, otherFixed: 0 }); const c = comp({ code: 'BASIC', category: 'basic', amount: 8000, frequency: 'monthly', effectiveFrom: '2020-01-01' });
  const r = P.resolveMonth(e, [c], 2026, 1); eq(r.lines.filter(l => l.code === 'BASIC').length, 1); eq(line(r, 'BASIC').fils, 800000); eq(line(r, 'BASIC').source, 'Salary Structure'); });
t('% of basic uses the pro-rated basic line (10% of 2322.58 = 232.26)', () => { const c = comp({ code: 'PERF', category: 'variable', calc: 'pct-of-basic', pct: 10, amount: undefined, frequency: 'monthly', effectiveFrom: '2025-10-01' }); eq(line(P.resolveMonth(byNo('UAE-E002'), [c], 2025, 10), 'PERF').fils, 23226); });
t('per-period incentive applies only in its effective month', () => { const c = comp({ code: 'INCENT', amount: 1000, effectiveFrom: '2026-02-10' }); eq(!!line(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 2), 'INCENT'), true); eq(!!line(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 3), 'INCENT'), false); });
t('reimbursement is paid but does not count toward gross', () => { const c = comp({ code: 'TAXI', category: 'reimbursement', amount: 200, effectiveFrom: '2026-01-05' }); const r = P.resolveMonth(byNo('UAE-E001'), [c], 2026, 1); eq(r.grossFils, 1750000); eq(r.netFils, 1770000); });
t('unpaid leave 2 days: 17,500 × 2/31 = 1129.03 deducted', () => { const r = P.resolveMonth(byNo('UAE-E001'), [], 2026, 1, { unpaidLeaveDays: 2 }); eq(line(r, 'UNPAID_LEAVE').fils, 112903); eq(r.netFils, 1750000 - 112903); });
t('every line shows inputs, formula, rounding, explanation', () => P.resolveMonth(byNo('UAE-E001'), [], 2026, 1).lines.forEach(l => { if (!l.inputs || !l.formula || !l.rounding || !l.explanation) throw new Error(l.code); }));
t('totals equal sum of lines (reconciliation)', () => { const r = P.resolveMonth(byNo('UAE-E002'), [comp({ code: 'ADV', type: 'deduction', category: 'advance', amount: 500, effectiveFrom: '2025-10-20' })], 2025, 10);
  eq(r.netFils, r.lines.reduce((a, l) => a + (l.type === 'earning' ? l.fils : -l.fils), 0)); });
t('same inputs → identical output (deterministic)', () => eq(JSON.stringify(P.resolveMonth(byNo('UAE-E001'), [], 2026, 1)), JSON.stringify(P.resolveMonth(byNo('UAE-E001'), [], 2026, 1))));

t('instalment deduction starting mid-month is charged in full, not pro-rated', () => { const c = comp({ code: 'ADV2', type: 'deduction', category: 'advance', amount: 500, frequency: 'monthly', effectiveFrom: '2026-01-20' }); eq(line(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 1), 'ADV2').fils, 50000); eq(line(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 2), 'ADV2').fils, 50000); eq(!!line(P.resolveMonth(byNo('UAE-E001'), [c], 2025, 12), 'ADV2'), false); });
t('unpaid-leave base excludes one-off incentives (17,500 × 2/31 even with a 1,000 bonus)', () => { const c = comp({ code: 'INCENT', amount: 1000, effectiveFrom: '2026-01-10' }); eq(line(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 1, { unpaidLeaveDays: 2 }), 'UNPAID_LEAVE').fils, 112903); });
t('half-pay leave days: 17,500 × 3 / (2×31) = 846.77 deducted, tagged as unpaid-leave category', () => { const r = P.resolveMonth(byNo('UAE-E001'), [], 2026, 1, { halfPayDays: 3 }); const l = line(r, 'HALF_PAY_LEAVE'); eq(l.fils, 84677); eq(l.category, 'unpaid-leave'); eq(r.netFils, 1750000 - 84677); });
t('unpaid + half-pay together; unpaid base excludes one-off items', () => { const r = P.resolveMonth(byNo('UAE-E001'), [], 2026, 1, { unpaidLeaveDays: 3, halfPayDays: 3 }); eq(line(r, 'UNPAID_LEAVE').fils, 169355); eq(line(r, 'HALF_PAY_LEAVE').fils, 84677); eq(r.netFils, 1750000 - 169355 - 84677); });
t('leave days above the days employed in the period are an exception', () => { has(P.resolveMonth(byNo('UAE-E001'), [], 2026, 1, { unpaidLeaveDays: 20, halfPayDays: 15 }).exceptions, 'LEAVE_DAYS_EXCEED_PERIOD'); const leaver = Object.assign({}, byNo('UAE-E001'), { contractEnd: '2026-01-07' }); has(P.resolveMonth(leaver, [], 2026, 1, { unpaidLeaveDays: 8 }).exceptions, 'LEAVE_DAYS_EXCEED_PERIOD'); eq(P.resolveMonth(leaver, [], 2026, 1, { unpaidLeaveDays: 7 }).exceptions.length, 0); });
t('half-pay days never trigger the Art. 25 percentage limits (statutory pay reduction, not a deduction from wage)', () => { const r = P.resolveMonth(byNo('UAE-E001'), [], 2026, 1, { halfPayDays: 30 }); eq(r.exceptions.some(e => /DEDUCTION_LIMIT/.test(e.code)), false); });
console.log('# approval workflow');
t('pending/draft components are excluded and flagged', () => { const c = comp({ code: 'INCENT', amount: 1000, effectiveFrom: '2026-02-10', status: 'Pending Approval' }); const r = P.resolveMonth(byNo('UAE-E001'), [c], 2026, 2); eq(!!line(r, 'INCENT'), false); has(r.warnings, 'PENDING_COMPONENT'); });
t('rejected components are ignored entirely', () => { const c = comp({ code: 'INCENT', amount: 1000, effectiveFrom: '2026-02-10', status: 'Rejected' }); eq(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 2).warnings.length, 0); });
t('maker-checker: creator cannot approve own component', () => { const c = P.create(comp({ approvalRequired: true, createdBy: undefined }), 'hr'); const s = P.submit(c, 'hr'); eq(s.ok, true); eq(P.approve(s.comp, 'hr').ok, false); eq(P.approve(s.comp, 'admin').ok, true); });
t('component not requiring approval is auto-approved with history', () => { const c = P.create(comp({ approvalRequired: false }), 'hr'); eq(c.status, 'Approved'); eq(c.history.length, 2); });
t('reject requires a reason', () => { const s = P.submit(P.create(comp({ approvalRequired: true }), 'hr'), 'hr').comp; eq(P.reject(s, 'admin', ' ').ok, false); eq(P.reject(s, 'admin', 'wrong amount').ok, true); });
t('approved version is immutable; end-dating logged; cannot extend', () => { const a = P.create(comp({ frequency: 'monthly', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' }), 'hr'); eq(P.canEdit(a), false); const r = P.endDate(a, 'hr', '2026-06-30'); eq(r.ok, true); eq(r.comp.history.slice(-1)[0].action, 'End-dated'); eq(P.endDate(a, 'hr', '2027-01-31').ok, false); });
t('history is append-only (original untouched)', () => { const a = P.create(comp({ approvalRequired: true }), 'hr'); const n = a.history.length; P.submit(a, 'hr'); eq(a.history.length, n); });

console.log('# component validation');
const ok = () => comp({ code: 'TEST1', frequency: 'monthly', effectiveFrom: '2026-01-01' });
t('valid component passes', () => eq(Object.keys(P.validateComponent(ok(), [])).length, 0));
t('bad code rejected', () => ['', 'a1', '1ABC', 'HAS SPACE'].forEach(c => eq(!!P.validateComponent(Object.assign(ok(), { code: c }), []).code, true)));
t('zero / negative amount rejected', () => [0, -1].forEach(a => eq(!!P.validateComponent(Object.assign(ok(), { amount: a }), []).amount, true)));
t('pct above 100 rejected', () => eq(!!P.validateComponent(Object.assign(ok(), { calc: 'pct-of-basic', pct: 101 }), []).pct, true));
t('effective-to before effective-from rejected', () => eq(!!P.validateComponent(Object.assign(ok(), { effectiveTo: '2025-12-31' }), []).effectiveTo, true));
t('overlapping versions of one code rejected, adjacent allowed', () => { const a = comp({ code: 'HOUSING', category: 'allowance', frequency: 'monthly', effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' });
  eq(!!P.validateComponent(comp({ code: 'HOUSING', category: 'allowance', frequency: 'monthly', effectiveFrom: '2026-06-30' }), [a]).effectiveFrom, true);
  eq(!!P.validateComponent(comp({ code: 'HOUSING', category: 'allowance', frequency: 'monthly', effectiveFrom: '2026-07-01' }), [a]).effectiveFrom, false); });
t('legal-base flag only allowed on basic salary', () => { eq(!!P.validateComponent(Object.assign(ok(), { category: 'allowance', gratuityBase: true }), []).legalBase, true); eq(!!P.validateComponent(Object.assign(ok(), { category: 'basic', gratuityBase: true, calc: 'fixed' }), []).legalBase, false); });
t('type/category mismatch rejected', () => eq(!!P.validateComponent(Object.assign(ok(), { type: 'earning', category: 'loan' }), []).category, true));
t('loan without consent rejected', () => eq(!!P.validateComponent(Object.assign(ok(), { type: 'deduction', category: 'loan', consentOnFile: false }), []).consentOnFile, true));
t('basic must be fixed', () => eq(!!P.validateComponent(Object.assign(ok(), { category: 'basic', calc: 'pct-of-basic', pct: 10 }), []).calc, true));

console.log('# deduction limits (Art. 25) — boundaries');
const W = 1000000; const D = (category, fils) => ({ category, fils });
t('overpayment exactly 20% OK, +1 fils fails', () => { eq(P.checkDeductionLimits(W, [D('overpayment', 200000)]).length, 0); has(P.checkDeductionLimits(W, [D('overpayment', 200001)]), 'OVERPAYMENT'); });
t('violation 5% OK, +1 fils fails', () => { eq(P.checkDeductionLimits(W, [D('violation', 50000)]).length, 0); has(P.checkDeductionLimits(W, [D('violation', 50001)]), 'VIOLATION'); });
t('court debt 25% OK, +1 fils fails', () => { eq(P.checkDeductionLimits(W, [D('court', 250000)]).length, 0); has(P.checkDeductionLimits(W, [D('court', 250001)]), 'COURT'); });
t('damage: 5 days = 1666.66 AED OK, +1 fils fails', () => { eq(P.checkDeductionLimits(W, [D('damage', 166666)]).length, 0); has(P.checkDeductionLimits(W, [D('damage', 166667)]), 'DAMAGE'); });
t('combined total above 50% fails even if each category is within limit', () => { const r = P.checkDeductionLimits(W, [D('court', 250000), D('overpayment', 200000), D('advance', 60000)]); has(r, 'TOTAL'); eq(r.length, 1); });
t('total exactly 50% OK', () => eq(P.checkDeductionLimits(W, [D('advance', 500000)]).length, 0));
t('resolveMonth surfaces the limit exception end-to-end', () => { const c = comp({ code: 'OVERPAY', type: 'deduction', category: 'overpayment', amount: 4000, effectiveFrom: '2026-01-05' }); has(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 1).exceptions, 'DEDUCTION_LIMIT_OVERPAYMENT'); });
t('negative net pay flagged', () => { const c = comp({ code: 'ADV1', type: 'deduction', category: 'advance', amount: 20000, effectiveFrom: '2026-01-05' }); has(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 1).exceptions, 'NEGATIVE_NET_PAY'); });
t('loan deduction with consent missing is flagged at run time', () => { const c = comp({ code: 'LOAN1', type: 'deduction', category: 'loan', amount: 300, effectiveFrom: '2026-01-05', consentOnFile: false }); has(P.resolveMonth(byNo('UAE-E001'), [c], 2026, 1).exceptions, 'DEDUCTION_NO_CONSENT'); });

console.log('# WPS 85% check (Ministerial Resolution 340 of 2026)');
{ const e1 = byNo('UAE-E001');   // gross 17,500.00 in January 2026
  const adv = (aed, from) => comp({ code: 'ADV', type: 'deduction', category: 'advance', amount: aed, frequency: 'monthly', effectiveFrom: from || '2026-01-01' });
  const wpsEx = (r) => r.exceptions.filter(x => x.code === 'WPS_NET_BELOW_THRESHOLD');
  // Wages for May 2026 and later are due 1 June 2026 or later: 85% rule. 15% of 17,500.00 = 2,625.00.
  t('May 2026: deducting exactly 15% (2,625.00 of 17,500.00) leaves 85% - no WPS exception', () => eq(wpsEx(P.resolveMonth(e1, [adv(2625, '2026-05-01')], 2026, 5)).length, 0));
  t('May 2026: 2,625.01 deducted leaves 14,874.99, below the 14,875.00 minimum - WPS exception', () => { const r = P.resolveMonth(e1, [adv(2625.01, '2026-05-01')], 2026, 5); eq(wpsEx(r).length, 1); eq(/85%/.test(wpsEx(r)[0].msg), true); eq(/2,625\.00/.test(wpsEx(r)[0].msg), true); });
  // April 2026 wages were due before 1 June 2026: the earlier 80% threshold (20% = 3,500.00).
  t('April 2026: deducting 20% (3,500.00) still meets the earlier 80% threshold; 3,500.01 does not', () => { eq(wpsEx(P.resolveMonth(e1, [adv(3500, '2026-04-01')], 2026, 4)).length, 0); eq(wpsEx(P.resolveMonth(e1, [adv(3500.01, '2026-04-01')], 2026, 4)).length, 1); eq(/80%/.test(wpsEx(P.resolveMonth(e1, [adv(3500.01, '2026-04-01')], 2026, 4))[0].msg), true); });
  t('no deductions: no WPS exception', () => eq(wpsEx(P.resolveMonth(e1, [], 2026, 6)).length, 0));
  // Unpaid leave lowers the wage due: 2 days = 1,129.03 off 17,500 -> wage due 16,370.97; 85% = 13,915.3245 -> at least 13,915.33; paid = wage due - advance
  t('unpaid leave reduces the wage due before the 85% test: wage due 16,370.97, minimum 13,915.33 (rounded up)', () => { const ok = P.resolveMonth(e1, [adv(2455.64, '2026-05-01')], 2026, 5, { unpaidLeaveDays: 2 }); eq(wpsEx(ok).length, 0); const bad = P.resolveMonth(e1, [adv(2455.66, '2026-05-01')], 2026, 5, { unpaidLeaveDays: 2 }); eq(wpsEx(bad).length, 1); });
  t('unpaid leave alone never triggers the WPS exception (it is not a deduction from wages due)', () => eq(wpsEx(P.resolveMonth(e1, [], 2026, 5, { unpaidLeaveDays: 20 })).length, 0));
  t('reimbursements are not wages: a 5,000 reimbursement does not help a worker whose deductions are over 15%', () => { const reimb = comp({ code: 'TAXI', category: 'reimbursement', amount: 5000, effectiveFrom: '2026-05-01' }); eq(wpsEx(P.resolveMonth(e1, [adv(3000, '2026-05-01'), reimb], 2026, 5)).length, 1); });
}

console.log(`\n${pass} passed, ${fail} failed`); if (fail) process.exit(1);
