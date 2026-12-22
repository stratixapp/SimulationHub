/* Run: node tests/uae-engine.test.js
 * Expected values come from an independent Python exact-fraction calculation (see TEST_REPORT.md).
 * They prove the JS engine matches the DOCUMENTED formula; they do NOT prove the formula is legally correct. */
const E = require('../uae/uae-engine.js'), R = require('../uae/uae-rules.js');
let pass = 0, fail = 0; const failures = [];
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; failures.push(name); console.log('  FAIL ' + name + ' :: ' + e.message); } }
const eq = (a, b, m) => { if (a !== b) throw new Error((m || '') + ' expected ' + b + ' got ' + a); };
const has = (arr, s) => { if (!arr.some(x => String(x.code || x).includes(s))) throw new Error('missing ' + s + ' in ' + JSON.stringify(arr)); };
const G = (o) => E.gratuity(Object.assign({ regime: 'mainland-private', basicMonthly: 5000, scenario: 'resignation' }, o));
const O = (o) => E.overtime(Object.assign({ regime: 'mainland-private', workDate: '2025-03-10', basicMonthly: 6000, eligible: true, approved: true, dayType: 'regular' }, o));

console.log('# money & dates');
t('toFils rounds', () => eq(E.Money.toFils(10.005), 1001));
t('toFils rejects NaN', () => { try { E.Money.toFils(NaN); throw 0; } catch (e) { if (e === 0) throw new Error('no throw'); } });
t('inclusive days single day', () => eq(E.D.inclusiveDays('2025-01-01', '2025-01-01'), 1));
t('invalid calendar date rejected', () => eq(E.D.parse('2025-02-30'), null));
t('leap day accepted', () => eq(E.D.parse('2024-02-29') !== null, true));
t('proRata 17/31 of 5000', () => eq(E.proRata(500000, 17, 31).fils, 274194));
t('proRata out of range throws', () => { try { E.proRata(1, 32, 31); throw 0; } catch (e) { if (e === 0) throw new Error('no throw'); } });

console.log('# gratuity (current rule, Needs Review)');
t('364 days → not eligible (boundary)', () => { const r = G({ startDate: '2023-01-01', endDate: '2023-12-30' }); eq(r.eligible, false); eq(r.grossFils, 0); });
t('365 days → eligible, 3500.00 AED', () => { const r = G({ startDate: '2023-01-01', endDate: '2023-12-31' }); eq(r.eligible, true); eq(r.grossFils, 350000); });
t('731 days (leap) → 7009.59 AED', () => eq(G({ startDate: '2023-01-01', endDate: '2024-12-31' }).grossFils, 700959));
t('1826 days crosses 5-year tier', () => eq(G({ startDate: '2019-01-01', endDate: '2023-12-31' }).grossFils, 1751370));
t('30 years capped at 24 months basic', () => { const r = G({ basicMonthly: 10000, startDate: '1995-01-01', endDate: '2024-12-31' }); eq(r.capped, true); eq(r.grossFils, 24000000); });
t('unpaid absence reduces service below threshold', () => eq(G({ startDate: '2023-01-01', endDate: '2023-12-31', unpaidAbsenceDays: 10 }).eligible, false));
t('deductions reduce net, gross unchanged', () => { const r = G({ startDate: '2023-01-01', endDate: '2023-12-31', deductions: 500 }); eq(r.grossFils, 350000); eq(r.netFils, 300000); });
t('resignation does NOT reduce under current rule', () => eq(G({ startDate: '2023-01-01', endDate: '2023-12-31', scenario: 'resignation' }).grossFils, G({ startDate: '2023-01-01', endDate: '2023-12-31', scenario: 'termination' }).grossFils));
t('unverified warning always present', () => has(G({ startDate: '2023-01-01', endDate: '2023-12-31' }).warnings, 'Needs Review'));
t('missing date → error', () => has(G({ startDate: '', endDate: '2023-12-31' }).errors, 'INVALID_DATE'));
t('end before start → error', () => has(G({ startDate: '2024-01-02', endDate: '2024-01-01' }).errors, 'DATE_ORDER'));
t('unpaid > period → error', () => has(G({ startDate: '2024-01-01', endDate: '2024-01-10', unpaidAbsenceDays: 99 }).errors, 'UNPAID_EXCEEDS_SERVICE'));
t('free-zone regime unsupported (no silent fallback)', () => has(G({ regime: 'free-zone', startDate: '2023-01-01', endDate: '2023-12-31' }).errors, 'UNSUPPORTED_REGIME'));
t('missing basic → error', () => has(G({ basicMonthly: 0, startDate: '2023-01-01', endDate: '2023-12-31' }).errors, 'MISSING_BASIC'));
console.log('# gratuity (historical rule version)');
t('end date 2022-01-04 selects legacy rule', () => eq(R.ruleForDate('gratuity', 'mainland-private', '2022-01-04').id, 'UAE-GRAT-LEGACY'));
t('end date 2022-02-02 selects current rule', () => eq(R.ruleForDate('gratuity', 'mainland-private', '2022-02-02').id, 'UAE-GRAT-2022'));
t('legacy resignation 1100 days → 2/3 band = 7031.97 AED', () => eq(G({ startDate: '2019-01-01', endDate: '2022-01-04' }).grossFils, 703197));
t('pinning ruleId keeps historical result stable', () => eq(G({ startDate: '2019-01-01', endDate: '2022-01-04', ruleId: 'UAE-GRAT-LEGACY' }).grossFils, 703197));
t('out-of-window rule pin warns', () => has(G({ startDate: '2023-01-01', endDate: '2023-12-31', ruleId: 'UAE-GRAT-LEGACY' }).warnings, 'outside rule'));

console.log('# overtime (Needs Review)');
t('2h regular → 62.50 AED', () => eq(O({ startTime: '18:00', endTime: '20:00' }).payFils, 6250));
t('2h fully in night window → 75.00 AED', () => eq(O({ startTime: '23:00', endTime: '01:00' }).payFils, 7500));
t('21:00-23:00 splits 1h regular + 1h night = 68.75 AED', () => { const r = O({ startTime: '21:00', endTime: '23:00' }); eq(r.payFils, 6875); eq(r.nightMinutes, 60); });
t('boundary: ends exactly at 22:00 → all regular', () => eq(O({ startTime: '20:00', endTime: '22:00' }).nightMinutes, 0));
t('rest day 2h uses restDay premium', () => eq(O({ startTime: '09:00', endTime: '11:00', dayType: 'restDay' }).payFils, 7500));
t('ineligible employee → 0 + warning', () => { const r = O({ eligible: false, startTime: '18:00', endTime: '20:00' }); eq(r.payFils, 0); has(r.warnings, 'excluded'); });
t('missing approval → 0 + UNAPPROVED_OVERTIME', () => { const r = O({ approved: false, startTime: '18:00', endTime: '20:00' }); eq(r.payFils, 0); has(r.warnings, 'UNAPPROVED_OVERTIME'); });
t('3h exceeds daily cap warning', () => has(O({ startTime: '18:00', endTime: '21:00' }).warnings, 'EXCEEDS_DAILY_CAP'));
t('bad time rejected', () => has(O({ startTime: '25:99', endTime: '20:00' }).errors, 'INVALID_TIME'));
t('unsupported regime rejected', () => has(O({ regime: 'government', startTime: '18:00', endTime: '20:00' }).errors, 'UNSUPPORTED_REGIME'));

t('shift worker: night hours paid at regular premium (Art.19(3) exclusion) = 62.50', () => eq(O({ startTime: '23:00', endTime: '01:00', shiftWorker: true }).payFils, 6250));
t('rest day compensated by time off → 0 cash', () => eq(O({ startTime: '09:00', endTime: '11:00', dayType: 'restDay', compensation: 'time-off' }).payFils, 0));
t('contract premium above minimum is honoured (regular 40% → 70.00)', () => eq(O({ startTime: '18:00', endTime: '20:00', contractPremium: { regular: 0.4 } }).payFils, 7000));
t('contract premium below statutory minimum → minimum applied + warning', () => { const r = O({ startTime: '18:00', endTime: '20:00', contractPremium: { regular: 0.1 } }); eq(r.payFils, 6250); has(r.warnings, 'CONTRACT_BELOW_STATUTORY_MIN'); });
t('invalid dayType rejected', () => has(O({ startTime: '18:00', endTime: '20:00', dayType: 'bogus' }).errors, 'INVALID_DAY_TYPE'));
t('144h/3-week limit is flagged as not checked', () => has(O({ startTime: '18:00', endTime: '20:00' }).warnings, 'NOT_CHECKED'));
console.log('# gratuity scope (Art. 51(1),(2), 52)');
t('UAE national → pension law, not modelled', () => has(G({ workerCategory: 'national', startDate: '2023-01-01', endDate: '2023-12-31' }).errors, 'NATIONAL_WORKER_PENSION'));
t('part-time pattern without hours → needs the hours (Art. 30)', () => has(G({ workerCategory: 'part-time', startDate: '2023-01-01', endDate: '2023-12-31' }).errors, 'PART_TIME_HOURS_REQUIRED'));
t('open-issue warning surfaces on gratuity result', () => has(G({ startDate: '2023-01-01', endDate: '2023-12-31' }).warnings, 'Open issues'));
console.log('# rules register integrity');
t('rules with sourceUrl have verifiedOn; rules without are not Verified', () => R.RULES.forEach(r => { if (r.sourceUrl && !r.verifiedOn) throw new Error(r.id + ' url without date'); if (!r.sourceUrl && r.status === 'Verified') throw new Error(r.id); }));
t('Needs Review rules must list open issues', () => R.RULES.forEach(r => { if (r.status === 'Needs Review' && !(r.openIssues && r.openIssues.length)) throw new Error(r.id + ' has no openIssues'); }));
t('Verified rules must have no open issues', () => R.RULES.forEach(r => { if (r.status === 'Verified' && r.openIssues && r.openIssues.length) throw new Error(r.id); }));
t('official source URL is https u.ae for current rules', () => ['UAE-GRAT-2022', 'UAE-OT-2022'].forEach(id => { if (!/^https:\/\/u\.ae\//.test(R.getRule(id).sourceUrl)) throw new Error(id); }));
console.log('# gratuity outputs (Phase 6)');
t('result exposes eligible service tiers, entitled days, daily rate, cap', () => { const r = G({ startDate: '2019-01-01', endDate: '2023-12-31' }); eq(r.tier1ServiceDays, 1825); eq(r.tier2ServiceDays, 1); eq(r.entitledDaysNumerator, 38355); eq(r.entitledDays.toFixed(4), '105.0822'); eq(Math.round(r.dailyBasicFils * 1000) / 1000, 16666.667); eq(r.capFils, 12000000); });
t('prior settlements are deducted after the cap: 3,500 − 1,000 = 2,500', () => { const r = G({ startDate: '2023-01-01', endDate: '2023-12-31', priorSettlements: 1000 }); eq(r.grossFils, 350000); eq(r.netFils, 250000); eq(r.priorSettlementsFils, 100000); });
t('negative prior settlements rejected', () => has(G({ startDate: '2023-01-01', endDate: '2023-12-31', priorSettlements: -5 }).errors, 'NEGATIVE_PRIOR'));
t('cap is compared with the total benefit, not the net after prior settlements', () => { const r = G({ basicMonthly: 10000, startDate: '1995-01-01', endDate: '2024-12-31', priorSettlements: 50000 }); eq(r.grossFils, 24000000); eq(r.netFils, 24000000 - 5000000); });
t('result reports the rule version and its effective window', () => { const r = G({ startDate: '2019-01-01', endDate: '2022-01-04' }); eq(r.ruleId, 'UAE-GRAT-LEGACY'); eq(r.ruleEffectiveTo, '2022-02-01'); });
console.log('# payroll line & duplicates');
t('net = earnings - deductions', () => eq(E.payrollLine({ earnings: [{ code: 'BASIC', fils: 500000 }], deductions: [{ code: 'ADV', fils: 100000 }] }).netFils, 400000));
t('negative net flagged', () => has(E.payrollLine({ earnings: [{ code: 'BASIC', fils: 100 }], deductions: [{ code: 'ADV', fils: 200 }] }).exceptions, 'NEGATIVE_NET_PAY'));
t('missing basic flagged', () => has(E.payrollLine({ earnings: [{ code: 'HRA', fils: 100 }], deductions: [] }).exceptions, 'MISSING_BASIC'));
t('totals = sum of employee lines (reconciliation)', () => { const L = [400000, 250000, 1].map(n => E.payrollLine({ earnings: [{ code: 'BASIC', fils: n }], deductions: [] }).netFils); eq(L.reduce((a, b) => a + b, 0), 650001); });
t('duplicate payment id detected', () => eq(E.findDuplicates([{ id: 'A' }, { id: 'B' }, { id: 'A' }], r => r.id).length, 1));
t('no duplicates → empty', () => eq(E.findDuplicates([{ id: 'A' }, { id: 'B' }], r => r.id).length, 0));
t('every rule is non-Verified until sourced', () => R.RULES.forEach(r => { if (r.status === 'Verified' && !(r.sourceUrl && r.verifiedOn)) throw new Error(r.id + ' falsely Verified'); }));


console.log('# part-time / sharing gratuity (Cabinet Res. 1/2022 Art. 30)');
const PT = (o) => G(Object.assign({ workerCategory: 'part-time', startDate: '2020-01-01', endDate: '2022-12-31', annualContractHours: 1040, fullTimeAnnualHours: 2080 }, o));
const FT = G({ startDate: '2020-01-01', endDate: '2022-12-31' });
const hu = (fils, a, f) => Number((BigInt(fils) * BigInt(a) * 2n + BigInt(f)) / (2n * BigInt(f)));
t('hours are required and must be consistent', () => { has(PT({ annualContractHours: 0 }).errors, 'PART_TIME_HOURS_REQUIRED'); has(PT({ fullTimeAnnualHours: undefined }).errors, 'PART_TIME_HOURS_REQUIRED'); has(PT({ annualContractHours: 2100 }).errors, 'PART_TIME_HOURS_INVALID'); });
t('50% pattern pays exactly half of the full-time benefit (half-up to 1 fils)', () => { const r = PT(); eq(r.ok, true); eq(r.grossFils, hu(FT.grossFils, 1040, 2080)); eq(r.steps.some(s => /Art\. 30\(1\)/.test(s)), true); });
t('75% and 20% patterns match an independent BigInt calculation', () => { eq(PT({ annualContractHours: 1560 }).grossFils, hu(FT.grossFils, 1560, 2080)); eq(PT({ annualContractHours: 416 }).grossFils, hu(FT.grossFils, 416, 2080)); });
t('ratio of 100% equals the full-time benefit', () => eq(PT({ annualContractHours: 2080 }).grossFils, FT.grossFils));
t('the full-time cap is applied BEFORE the ratio (capped benefit x 50%)', () => { const long = { startDate: '1990-01-01', endDate: '2022-12-31' }; const f = G(long), p = PT(long); eq(f.capped, true); eq(p.grossFils, hu(f.grossFils, 1040, 2080)); });
t('temporary employment model: no end-of-service pay (Art. 30(2))', () => { const r = PT({ workPattern: 'temporary' }); eq(r.ok, true); eq(r.eligible, false); eq(r.grossFils, 0); });
t('part-time with under one year of service is not eligible', () => { const r = PT({ startDate: '2022-06-01', endDate: '2022-12-31' }); eq(r.ok, true); eq(r.eligible, false); });
t('full-time results are unaffected by stray hours fields', () => eq(G({ startDate: '2020-01-01', endDate: '2022-12-31', annualContractHours: 1, fullTimeAnnualHours: 2 }).grossFils, FT.grossFils));
t('nationals and other regimes are still refused for part-time input', () => { has(PT({ workerCategory: 'national' }).errors, 'NATIONAL_WORKER_PENSION'); has(PT({ regime: 'free-zone' }).errors, 'UNSUPPORTED_REGIME'); });

console.log(`\n${pass} passed, ${fail} failed`); if (fail) { console.log('Failures: ' + failures.join('; ')); process.exit(1); }
