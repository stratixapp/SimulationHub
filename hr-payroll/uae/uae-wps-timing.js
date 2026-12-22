/* Dot Ecosystem UAE WPS timing and compliance (Ministerial Resolution No. 340 of 2026). Pure: no DOM, no storage. Money = integer fils.
 * TRAINING / SIMULATED. Source: official UAE Government portal text provided by MoHRE (rule UAE-WPS-2026). */
(function (root) {
  'use strict';
  const Rules = (typeof require === 'function' && typeof module === 'object') ? require('./uae-rules.js') : root.UaeRules;
  const RULE = () => Rules.getRule('UAE-WPS-2026'), P = () => RULE().params;
  const isInt = Number.isInteger;
  const iso = (y, m, d) => String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const parse = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null; const [y, m, d] = s.split('-').map(Number), t = Date.UTC(y, m - 1, d); const x = new Date(t); return (x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d) ? t : null; };
  const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);   // b - a in days
  const checkPeriod = (period) => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) throw new Error('period must be YYYY-MM'); };

  /* The wages of a month are due on the first day of the next Gregorian month. */
  function dueDate(period) { checkPeriod(period); let [y, m] = period.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return iso(y, m, P().dueDay); }
  /* Which regime applies to the wages of this period. Due dates before 2026-06-01 fall under the earlier resolution (80%, contractual due date). */
  function regimeFor(period) { const due = dueDate(period), nw = due >= P().newRegimeFromDueDate; return { id: nw ? 'MR-340-2026' : 'MR-598-2022', thresholdPct: nw ? P().thresholdPct : P().legacyThresholdPct, unifiedDueDate: nw, dueDate: nw ? due : null }; }
  const thresholdPct = (period) => regimeFor(period).thresholdPct;

  /* Per worker: paid through WPS must be at least the threshold share of the wage due. Exact integer test. */
  function workerCheck({ period, wageDueFils, paidFils }) {
    const thr = thresholdPct(period);
    if (!isInt(wageDueFils) || wageDueFils < 0 || !isInt(paidFils) || paidFils < 0) throw new Error('amounts must be non-negative whole fils');
    const minPaid = Math.ceil(wageDueFils * thr / 100), ok = paidFils >= minPaid;
    return { ok, thresholdPct: thr, wageDueFils, paidFils, minPaidFils: minPaid, maxDeductionFils: wageDueFils - minPaid, deductionPct: wageDueFils ? Math.round((wageDueFils - paidFils) * 10000 / wageDueFils) / 100 : 0,
      steps: [`Wage due ${wageDueFils / 100}; at least ${thr}% = ${minPaid / 100} must be paid; paid ${paidFils / 100}: ${ok ? 'meets' : 'BELOW'} the threshold`] };
  }
  /* Establishment: compliant if the wages transferred on time are at least the threshold share of all wages due. */
  function establishmentCheck({ period, wagesDueFils, paidOnTimeFils }) {
    const thr = thresholdPct(period); if (!isInt(wagesDueFils) || wagesDueFils < 0 || !isInt(paidOnTimeFils) || paidOnTimeFils < 0) throw new Error('amounts must be non-negative whole fils');
    const minPaid = Math.ceil(wagesDueFils * thr / 100);
    return { compliant: paidOnTimeFils >= minPaid, thresholdPct: thr, minPaidFils: minPaid, paidPct: wagesDueFils ? Math.round(paidOnTimeFils * 10000 / wagesDueFils) / 100 : 100 };
  }
  /* Payment date against the due date. Early payment is compliant (law-firm reading, not in the portal text). daysLate counts days after the due date. */
  function timing({ period, paymentDate }) {
    const reg = regimeFor(period); if (!reg.unifiedDueDate) return { regime: reg.id, dueDate: null, applicable: false, note: 'Before 1 June 2026 the due date follows the employment contract; no unified due date.' };
    if (parse(paymentDate) === null) throw new Error('paymentDate must be YYYY-MM-DD');
    const n = dayDiff(reg.dueDate, paymentDate), late = n > 0;
    return { regime: reg.id, applicable: true, dueDate: reg.dueDate, paymentDate, daysLate: late ? n : 0, late, daysEarly: n < 0 ? -n : 0 };
  }
  const SECTORS = ['construction', 'transport and storage', 'security services', 'cleaning services', 'recruitment agencies', 'domestic worker recruitment offices'];
  /* The six-step table. daysLate = days after the due date (the due date is day 0). ctx: {workers, repeatedWithin6Months, repeatedWithin2Months, listedSector, sameOwnerUnpaidWorkers, labourMarketRisk} */
  function enforcement(daysLate, ctx) {
    const c = Object.assign({ workers: 0, repeatedWithin6Months: false, repeatedWithin2Months: false, listedSector: false, sameOwnerUnpaidWorkers: 0, labourMarketRisk: false }, ctx), S = P().steps, out = [];
    if (!isInt(daysLate) || daysLate < 0) throw new Error('daysLate must be a non-negative whole number');
    const add = (day, text, why) => out.push({ day, measure: text, condition: why });
    if (daysLate >= 0) add(0, 'Electronic monitoring until payment is proven', 'all establishments');
    if (daysLate >= S.notify) add(S.notify, 'Notifications and alerts to pay the wages', 'non-compliant establishments');
    if (daysLate >= S.suspendPermits) add(S.suspendPermits, 'Suspension of new work permits, with notice and a warning to pay', 'non-compliant establishments');
    if (daysLate >= S.fineAndThirdCategory && c.repeatedWithin6Months) add(S.fineAndThirdCategory, 'Administrative fine (Cabinet Resolution 21 of 2020) and reclassification to the Third Category (Ministerial Resolution 209 of 2022)', 'repeated violation within six months');
    const disputeA = c.workers >= P().disputeMinWorkers, disputeB = c.listedSector && c.sameOwnerUnpaidWorkers >= P().disputeMinWorkers;
    if (daysLate >= S.autoDispute && (disputeA || disputeB)) add(S.autoDispute, 'Automatic registration of an individual or collective labour dispute and suspension of work permits', disputeA ? '25 or more workers' : 'same-owner units with 25 or more unpaid workers in a listed sector');
    if (daysLate >= S.severe) {
      const targeted = c.workers >= P().collectiveMinWorkers || (c.listedSector && c.sameOwnerUnpaidWorkers >= P().collectiveMinWorkers) || c.labourMarketRisk;
      if (c.workers < P().collectiveMinWorkers) add(S.severe, 'Executive instrument for the payment of the workers\' wages', 'fewer than 50 workers');
      else add(S.severe, 'Collective labour dispute registration', '50 or more workers');
      if (targeted) { add(S.severe, 'Precautionary attachment procedures against the establishment', 'targeted establishment'); add(S.severe, 'Travel ban on the person in charge of the establishment', 'targeted establishment'); }
      if (c.workers > P().collectiveMinWorkers && c.repeatedWithin2Months) add(S.severe, 'Notification of the Public Prosecution and competent authorities', 'more than 50 workers and a repeated violation within two consecutive months');
    }
    return out;
  }
  const EXCLUDED_WORKERS = ['wage-related labour complaint referred to the judiciary', "'work abandonment' report", 'freedom restricted by an order or judgment (ministry notified, documents submitted)', 'unpaid leave (documents submitted to MoHRE)', 'seafarers on vessels (on the establishment\'s request, per the ministry\'s decision)', 'foreign workers of foreign establishments or branches paid outside the UAE (on request and with the workers\' approval)', 'mission work permit not exceeding three months'];
  const EXCLUDED_EMPLOYERS = ['UAE nationals owning fishing boats', 'UAE nationals owning public taxis', 'banks and financial institutions', 'houses of worship'];

  const api = { RULE_ID: 'UAE-WPS-2026', dueDate, regimeFor, thresholdPct, workerCheck, establishmentCheck, timing, enforcement, SECTORS, EXCLUDED_WORKERS, EXCLUDED_EMPLOYERS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeWpsTiming = api;
})(typeof self !== 'undefined' ? self : this);
