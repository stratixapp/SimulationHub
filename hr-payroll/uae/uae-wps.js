/* Dot Ecosystem UAE WPS preparation & validation LAB — TRAINING / SIMULATED. Pure (no DOM/storage). Money = integer fils.
 * This is NOT a SIF generator: no official SIF specification was retrieved (rule UAE-WPS-SIF is Unverified). Records, rules and
 * rejection codes here are LAB constructs, clearly labelled, and nothing is ever submitted to a bank, MOHRE or any authority. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const { Money, D } = Engine;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fail = (code, error, extra) => Object.assign({ ok: false, code, error }, extra || {});
  const LABEL = 'TRAINING / SIMULATED — NOT A WPS SIF FILE — NOT SUBMITTED TO ANY BANK OR AUTHORITY';
  const SPEC = 'None: the official SIF specification has not been retrieved (rule UAE-WPS-SIF is Unverified). Lab validation rules below are training constructs.';
  const MAX_AMOUNT_FILS = 500000000; // 5,000,000.00 AED sanity limit (lab rule)
  const SIM_REASONS = { 'SIM-001': 'TRAINING: account not found', 'SIM-002': 'TRAINING: name does not match the account', 'SIM-003': 'TRAINING: amount outside the training limits' };
  const FAULTS = { 'duplicate-record': 'Duplicate payment record', 'bad-payment-id': 'Invalid payment identifier', 'missing-record': 'Missing payment record', 'wrong-amount': 'Amount differs from payroll', 'wrong-period': 'Payment period outside the payroll month', 'empty-bank': 'Missing bank name' };
  const SUGGEST = {
    REQUIRED_FIELD: 'Fill the missing field on the record (or correct it in Employee Master and re-prepare).',
    INVALID_PAYMENT_ID: 'Use the synthetic format TRAINING-IBAN-####; real bank numbers must never be entered.',
    INVALID_AMOUNT: 'Amounts must be positive and within the lab limit; re-prepare from the approved payroll.',
    PERIOD_INVALID: 'Payment period start/end must be valid dates with start ≤ end.',
    PERIOD_OUTSIDE_MONTH: 'Payment period must lie inside the payroll month of the run.',
    DUPLICATE_PAYMENT_ID: 'Each employee needs a unique payment identifier; correct one of them with a reason.',
    DUPLICATE_RECORD: 'Remove the duplicate record (with a reason).',
    DUPLICATE_EMPLOYEE_RECORD: 'An employee appears twice with different data; remove the wrong record.',
    RECORD_NOT_IN_PAYROLL: 'Remove the record: the employee is not paid in this payroll run.',
    AMOUNT_MISMATCH: 'Amounts must equal the approved payroll net; re-prepare from payroll (amounts cannot be edited here).',
    MISSING_PAYMENT_RECORD: 'Restore the record from payroll or re-prepare the batch.',
    COUNT_MISMATCH: 'Employee count differs from the payroll; fix missing/duplicate records.',
    TOTAL_MISMATCH: 'Total differs from the payroll net total; fix the differing records.',
    MASTER_DIFFERS: 'The record differs from Employee Master; update the master too, or accept the difference knowingly.',
    ZERO_NET_EMPLOYEE: 'Employees with zero net pay are not in the file (information only).'
  };
  const periodBounds = (period) => { const y = +period.slice(0, 4), m = +period.slice(5, 7); return { from: period + '-01', to: period + '-' + String(D.daysInMonth(y, m)).padStart(2, '0') }; };
  const log = (b, by, action, detail, now) => { const last = b.trail.length ? b.trail[b.trail.length - 1].seq : 0; b.trail.push({ seq: last + 1, at: now || new Date().toISOString(), by, action, detail: detail || '', status: b.status, recordCount: b.records.length, totalFils: b.records.reduce((a, r) => a + (r.amountFils || 0), 0), errors: (b.validation && b.validation.errors.filter(e => e.severity === 'error').length) || 0, warnings: (b.validation && b.validation.errors.filter(e => e.severity !== 'error').length) || 0 }); return b; };

  function eligibleRun(run) {
    if (!run || !run.results) return fail('NO_RESULTS', 'The payroll run has no calculated results yet');
    if (!(run.approvals && run.approvals.payroll)) return fail('NOT_APPROVED', 'A WPS batch needs a payroll-approved run (amounts must be final)');
    return { ok: true };
  }
  function buildRecords(run, employees) {
    const b = periodBounds(run.period); const recs = [], zero = [];
    employees.filter(e => run.included[e.empNo] && run.results[e.empNo]).forEach(e => { const net = run.results[e.empNo].netFils;
      if (net > 0) recs.push({ empNo: e.empNo, name: e.name, paymentId: e.iban, bankName: e.bankName, periodStart: b.from, periodEnd: b.to, amountFils: net }); else zero.push(e.empNo); });
    return { recs, zero };
  }
  function validate(batch, run, employees) {
    const errors = []; const add = (code, severity, ref, field, msg) => errors.push({ id: '', code, severity, recordRef: ref, field: field || '', msg, suggestion: SUGGEST[code] });
    const b = periodBounds(run.period); const payNet = {}; let payCount = 0, payTotal = 0, zero = [];
    employees.filter(e => run.included[e.empNo] && run.results[e.empNo]).forEach(e => { const n = run.results[e.empNo].netFils; payNet[e.empNo] = n; if (n > 0) { payCount++; payTotal += n; } else zero.push(e.empNo); });
    const byPid = {}, byEmp = {};
    batch.records.forEach((r, i) => {
      const ref = r.empNo || ('record #' + (i + 1)); ['empNo', 'name', 'paymentId', 'bankName', 'periodStart', 'periodEnd'].forEach(f => { if (!r[f] || !String(r[f]).trim()) add('REQUIRED_FIELD', 'error', ref, f, 'Required field "' + f + '" is empty'); });
      if (r.paymentId && !/^TRAINING-IBAN-\d{4}$/.test(r.paymentId)) add('INVALID_PAYMENT_ID', 'error', ref, 'paymentId', 'Payment identifier "' + r.paymentId + '" is not in the synthetic training format');
      if (!(Number.isInteger(r.amountFils) && r.amountFils > 0 && r.amountFils <= MAX_AMOUNT_FILS)) add('INVALID_AMOUNT', 'error', ref, 'amountFils', 'Amount must be a positive amount up to ' + Money.fmt(MAX_AMOUNT_FILS));
      if (r.periodStart && r.periodEnd) { if (D.parse(r.periodStart) === null || D.parse(r.periodEnd) === null || r.periodStart > r.periodEnd) add('PERIOD_INVALID', 'error', ref, 'periodStart', 'Invalid payment period ' + r.periodStart + ' → ' + r.periodEnd); else if (r.periodStart < b.from || r.periodEnd > b.to) add('PERIOD_OUTSIDE_MONTH', 'error', ref, 'periodEnd', 'Payment period ' + r.periodStart + ' → ' + r.periodEnd + ' is outside ' + run.period); }
      if (r.empNo) { (byEmp[r.empNo] = byEmp[r.empNo] || []).push(r); if (!(r.empNo in payNet)) add('RECORD_NOT_IN_PAYROLL', 'error', ref, 'empNo', 'Employee is not part of payroll run ' + run.id); else if (payNet[r.empNo] > 0 && r.amountFils !== payNet[r.empNo]) add('AMOUNT_MISMATCH', 'error', ref, 'amountFils', 'Record ' + Money.fmt(r.amountFils || 0) + ' ≠ payroll net ' + Money.fmt(payNet[r.empNo]));
        const e = employees.find(x => x.empNo === r.empNo); if (e && ((r.paymentId && r.paymentId !== e.iban) || (r.bankName && r.bankName !== e.bankName))) add('MASTER_DIFFERS', 'warning', ref, 'paymentId', 'Record differs from Employee Master (payment ID or bank)'); }
      if (r.paymentId) (byPid[r.paymentId] = byPid[r.paymentId] || []).push(r);
    });
    Object.keys(byPid).forEach(k => { if (byPid[k].length > 1) byPid[k].forEach(r => add('DUPLICATE_PAYMENT_ID', 'error', r.empNo, 'paymentId', 'Payment identifier ' + k + ' is used by ' + byPid[k].length + ' records')); });
    Object.keys(byEmp).forEach(k => { const g = byEmp[k]; if (g.length > 1) { const exact = g.every(r => r.amountFils === g[0].amountFils && r.periodStart === g[0].periodStart && r.periodEnd === g[0].periodEnd && r.paymentId === g[0].paymentId); add(exact ? 'DUPLICATE_RECORD' : 'DUPLICATE_EMPLOYEE_RECORD', 'error', k, 'empNo', 'Employee ' + k + ' appears ' + g.length + ' times'); } });
    Object.keys(payNet).forEach(k => { if (payNet[k] > 0 && !byEmp[k]) add('MISSING_PAYMENT_RECORD', 'error', k, 'empNo', 'Employee ' + k + ' is paid ' + Money.fmt(payNet[k]) + ' in payroll but has no record'); });
    zero.forEach(k => add('ZERO_NET_EMPLOYEE', 'info', k, 'amountFils', 'Net pay is zero: not included in the file'));
    const fileCount = batch.records.length, fileTotal = batch.records.reduce((a, r) => a + (Number.isInteger(r.amountFils) ? r.amountFils : 0), 0);
    if (fileCount !== payCount) add('COUNT_MISMATCH', 'error', 'batch', 'count', 'Employee count: file ' + fileCount + ' vs payroll ' + payCount);
    if (fileTotal !== payTotal) add('TOTAL_MISMATCH', 'error', 'batch', 'total', 'Total: file ' + Money.fmt(fileTotal) + ' vs payroll ' + Money.fmt(payTotal));
    errors.forEach((e, i) => { e.id = 'W-' + String(i + 1).padStart(3, '0'); });
    return { errors, reconciliation: { payrollCount: payCount, payrollTotalFils: payTotal, fileCount, fileTotalFils: fileTotal, countDiff: fileCount - payCount, totalDiffFils: fileTotal - payTotal, period: run.period } };
  }
  function refresh(b, run, employees) { b.validation = validate(b, run, employees); const blocking = b.validation.errors.some(e => e.severity === 'error'); if (['Draft', 'Prepared', 'Validated', 'Validation failed'].includes(b.status)) b.status = blocking ? 'Validation failed' : 'Validated'; return b; }
  const editable = (b) => ['Draft', 'Validation failed', 'Validated', 'Simulated rejected'].includes(b.status);

  function createBatch(a) { const el = eligibleRun(a.run); if (!el.ok) return el; const b = { id: 'WPS-' + a.run.id, runId: a.run.id, period: a.run.period, entity: a.run.payrollEntity, status: 'Draft', records: [], zeroNet: [], validation: null, simRejections: [], trail: [], label: LABEL };
    log(b, a.by, 'Batch created', 'from ' + a.run.id, a.now); return { ok: true, batch: b }; }
  function prepare(batch, run, employees, by, now) { if (batch.status === 'Simulated accepted') return fail('LOCKED', 'Batch is simulated-accepted and locked'); if (batch.status === 'Simulated submitted') return fail('SUBMITTED', 'Batch is awaiting a simulated outcome; accept or reject it first');
    const el = eligibleRun(run); if (!el.ok) return el; const b = clone(batch); const { recs, zero } = buildRecords(run, employees); const hadCorrections = b.trail.some(t => /Record corrected|fault injected|Record removed/.test(t.action));
    b.records = recs; b.zeroNet = zero; b.simRejections = []; b.status = 'Prepared'; refresh(b, run, employees); log(b, by, 'Prepared from payroll', recs.length + ' records' + (hadCorrections ? ' (earlier corrections/faults discarded)' : ''), now); return { ok: true, batch: b }; }
  function validateNow(batch, run, employees, by, now) { const b = clone(batch); refresh(b, run, employees); log(b, by, 'Validated', b.validation.errors.filter(e => e.severity === 'error').length + ' error(s)', now); return { ok: true, batch: b }; }
  function correctRecord(batch, run, employees, by, empNo, patch, reason, now) {
    if (!editable(batch)) return fail('LOCKED', 'Batch is ' + batch.status + '; corrections are not allowed now'); if (!(reason || '').trim()) return fail('REASON_REQUIRED', 'A reason is required for every correction');
    if ('amountFils' in patch) return fail('AMOUNT_LOCKED', 'Amounts come from the approved payroll and cannot be edited here; re-prepare from payroll'); const allowed = ['paymentId', 'bankName', 'periodStart', 'periodEnd', 'name'];
    if (Object.keys(patch).some(k => !allowed.includes(k))) return fail('FIELD_NOT_EDITABLE', 'Only ' + allowed.join(', ') + ' can be corrected'); const b = clone(batch); const i = b.records.findIndex(r => r.empNo === empNo); if (i < 0) return fail('NOT_FOUND', 'No record for ' + empNo);
    const before = JSON.stringify(allowed.map(k => b.records[i][k])); Object.assign(b.records[i], patch); b.simRejections.forEach(r => { if (r.empNo === empNo && r.status === 'Rejected') { r.status = 'Corrected'; r.correctedBy = by; r.correctionReason = reason; } });
    refresh(b, run, employees); log(b, by, 'Record corrected', empNo + ': ' + Object.keys(patch).join(', ') + ' — ' + reason + ' (was ' + before + ')', now); return { ok: true, batch: b }; }
  function removeRecord(batch, run, employees, by, index, reason, now) { if (!editable(batch)) return fail('LOCKED', 'Batch is ' + batch.status); if (!(reason || '').trim()) return fail('REASON_REQUIRED', 'A reason is required'); if (!batch.records[index]) return fail('NOT_FOUND', 'No such record');
    const b = clone(batch); const r = b.records.splice(index, 1)[0]; refresh(b, run, employees); log(b, by, 'Record removed', r.empNo + ' — ' + reason, now); return { ok: true, batch: b }; }
  function restoreRecord(batch, run, employees, by, empNo, now) { if (!editable(batch)) return fail('LOCKED', 'Batch is ' + batch.status); const { recs } = buildRecords(run, employees); const r = recs.find(x => x.empNo === empNo); if (!r) return fail('NOT_FOUND', empNo + ' has no payable amount in this run');
    if (batch.records.some(x => x.empNo === empNo)) return fail('ALREADY_PRESENT', empNo + ' already has a record'); const b = clone(batch); b.records.push(r); refresh(b, run, employees); log(b, by, 'Record restored from payroll', empNo, now); return { ok: true, batch: b }; }
  function injectFault(batch, run, employees, by, kind, empNo, now) { if (!FAULTS[kind]) return fail('INVALID_FAULT', 'Unknown fault'); if (!['Validated', 'Validation failed', 'Draft'].includes(batch.status)) return fail('LOCKED', 'Faults can only be injected before submission'); const b = clone(batch); const i = b.records.findIndex(r => r.empNo === empNo); if (i < 0) return fail('NOT_FOUND', 'No record for ' + empNo); const r = b.records[i];
    if (kind === 'duplicate-record') b.records.push(clone(r)); else if (kind === 'bad-payment-id') r.paymentId = 'AE-NOT-TRAINING-1'; else if (kind === 'missing-record') b.records.splice(i, 1); else if (kind === 'wrong-amount') r.amountFils += 100000; else if (kind === 'wrong-period') r.periodEnd = D.parse(r.periodEnd) !== null ? new Date(D.parse(r.periodEnd) + 40 * 86400000).toISOString().slice(0, 10) : r.periodEnd; else if (kind === 'empty-bank') r.bankName = '';
    refresh(b, run, employees); log(b, by, 'Training fault injected', FAULTS[kind] + ' on ' + empNo, now); return { ok: true, batch: b }; }
  function simulateSubmit(batch, by, now) { if (!['Validated', 'Simulated rejected'].includes(batch.status)) return fail('NOT_READY', 'Only a validated (or corrected-after-rejection) batch can be submitted in the simulation'); if (batch.validation.errors.some(e => e.severity === 'error')) return fail('VALIDATION_ERRORS', 'Clear all validation errors first');
    if (batch.status === 'Simulated rejected' && batch.simRejections.some(r => r.status === 'Rejected')) return fail('REJECTIONS_OPEN', 'Correct every rejected record before resubmitting'); const b = clone(batch); b.status = 'Simulated submitted'; log(b, by, batch.status === 'Simulated rejected' ? 'Resubmitted (SIMULATED)' : 'Submitted (SIMULATED — nothing was sent anywhere)', '', now); return { ok: true, batch: b }; }
  function simulateAccept(batch, by, now) { if (batch.status !== 'Simulated submitted') return fail('NOT_SUBMITTED', 'Nothing awaits a simulated outcome'); const b = clone(batch); b.status = 'Simulated accepted'; log(b, by, 'Simulated outcome: ACCEPTED (training only — no payment made)', '', now); return { ok: true, batch: b }; }
  function simulateReject(batch, by, empNo, code, now) { if (batch.status !== 'Simulated submitted') return fail('NOT_SUBMITTED', 'Nothing awaits a simulated outcome'); if (!SIM_REASONS[code]) return fail('INVALID_REASON', 'Unknown training reason code'); if (!batch.records.some(r => r.empNo === empNo)) return fail('NOT_FOUND', 'No record for ' + empNo);
    const b = clone(batch); b.simRejections.push({ empNo, code, msg: SIM_REASONS[code], status: 'Rejected', at: now || new Date().toISOString() }); b.status = 'Simulated rejected'; log(b, by, 'Simulated outcome: REJECTED', empNo + ' ' + code + ' ' + SIM_REASONS[code] + ' (fictitious training code)', now); return { ok: true, batch: b }; }
  function comparison(batch, run, employees) { const rows = []; employees.filter(e => run.included[e.empNo] && run.results[e.empNo]).forEach(e => { const n = run.results[e.empNo].netFils; const recs = batch.records.filter(r => r.empNo === e.empNo); const amt = recs.reduce((a, r) => a + (r.amountFils || 0), 0);
      rows.push({ empNo: e.empNo, name: e.name, payrollNetFils: n, fileAmountFils: amt, diffFils: amt - (n > 0 ? n : 0), records: recs.length, status: n <= 0 ? 'not paid (zero net)' : recs.length === 0 ? 'MISSING' : recs.length > 1 ? 'DUPLICATE' : amt === n ? 'matches' : 'DIFFERS' }); }); return rows; }
  function batchCsv(batch) {
    const cell = (v) => { let x = String(v === undefined || v === null ? '' : v); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const errs = batch.validation ? batch.validation.errors.filter(e => e.severity === 'error').length : 0;
    const head = ['# ' + LABEL, '# Specification: ' + SPEC, '# Batch ' + batch.id + ' | period ' + batch.period + ' | ' + batch.entity + ' | AED | ' + batch.records.length + ' records | total ' + Money.fmt(batch.records.reduce((a, r) => a + (r.amountFils || 0), 0)) + ' | status: ' + batch.status + (errs ? ' | DRAFT — ' + errs + ' VALIDATION ERROR(S)' : '')];
    return head.map(cell).concat(['employee_no,employee_name,synthetic_payment_id,bank_name,period_start,period_end,amount_aed'], batch.records.map(r => [r.empNo, r.name, r.paymentId, r.bankName, r.periodStart, r.periodEnd, Number.isInteger(r.amountFils) ? (r.amountFils / 100).toFixed(2) : ''].map(cell).join(','))).join('\r\n') + '\r\n';
  }
  /* ---- SIF (Salary Information File), TRAINING LAYOUT. EDR = employee detail record, SCR = salary control record. The field order follows the public description of
   * the UAE WPS file (EDR: person id, agent routing code, account, pay start, pay end, days in period, fixed income, variable income, days on leave;
   * SCR: employer id, employer routing code, file date, file time, salary month MMYYYY, EDR count, total salary, currency, reference). All ids here are fictional and
   * numeric only because the real file is numeric: a bank or exchange house always gives the current specification, and this file is never sent anywhere. ---- */
  const digits = (v, n) => String(v === undefined || v === null ? '' : v).replace(/\D/g, '').slice(-n).padStart(n, '0');
  const sifMoney = (f) => (f / 100).toFixed(2);
  const two = (n) => String(n).padStart(2, '0');
  const VARIABLE = ['overtime', 'bonus', 'commission', 'incentive'];
  function sifFileName(profile, now) { const d = now ? new Date(now) : new Date(); return 'TRAINING-' + digits(profile && profile.employerEid, 13) + String(d.getFullYear()).slice(2) + two(d.getMonth() + 1) + two(d.getDate()) + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds()) + '.SIF'; }
  function batchSif(batch, run, employees, profile, now) {
    const d = now ? new Date(now) : new Date(); const pf = profile || {}; const eid = digits(pf.employerEid, 13), rtg = digits(pf.employerRouting, 9);
    const first = batch.records[0]; const month = batch.period.slice(5, 7) + batch.period.slice(0, 4);
    let total = 0; const edr = batch.records.map((r) => {
      const e = (employees || []).find((x) => x.empNo === r.empNo) || {}; const res = ((run && run.results) || {})[r.empNo] || {}; let variable = 0;
      (res.lines || []).forEach((l) => { if (l.type === 'earning' && VARIABLE.includes(l.category)) variable += l.fils; });
      variable = Math.max(0, Math.min(variable, r.amountFils || 0)); const fixed = (r.amountFils || 0) - variable; total += fixed + variable;
      const days = Number(r.periodEnd.slice(8, 10)); const leave = Number(res.unpaidLeaveDays || 0);
      return ['EDR', digits(e.labourCardNo || r.empNo, 14), rtg, r.paymentId || '', r.periodStart, r.periodEnd, days, sifMoney(fixed), sifMoney(variable), leave].join(',');
    });
    const scr = ['SCR', eid, rtg, d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()), two(d.getHours()) + two(d.getMinutes()), month, batch.records.length, sifMoney(total), 'AED', 'TRAINING'].join(',');
    return edr.concat([scr]).join('\r\n') + '\r\n';
  }
  /* Reads a SIF back and checks what the bank would check first: field counts, the EDR count, the total, dates and one SCR at the end. */
  function sifCheck(text) {
    const errors = []; const lines = String(text).split(/\r?\n/).filter(Boolean); const edr = lines.filter((l) => l.startsWith('EDR,')), scr = lines.filter((l) => l.startsWith('SCR,'));
    if (scr.length !== 1) errors.push('Exactly one SCR line is required (found ' + scr.length + ')'); else if (lines[lines.length - 1] !== scr[0]) errors.push('The SCR line must be the last line');
    let sum = 0; edr.forEach((l, i) => { const f = l.split(','); if (f.length !== 10) errors.push('EDR ' + (i + 1) + ': 10 fields expected, found ' + f.length); else { if (!/^\d{14}$/.test(f[1])) errors.push('EDR ' + (i + 1) + ': person id must be 14 digits'); if (!/^\d{9}$/.test(f[2])) errors.push('EDR ' + (i + 1) + ': routing code must be 9 digits'); if (!/^\d{4}-\d{2}-\d{2}$/.test(f[4]) || !/^\d{4}-\d{2}-\d{2}$/.test(f[5])) errors.push('EDR ' + (i + 1) + ': dates must be YYYY-MM-DD'); if (!/^\d+\.\d{2}$/.test(f[7]) || !/^\d+\.\d{2}$/.test(f[8])) errors.push('EDR ' + (i + 1) + ': amounts need 2 decimals'); sum += Math.round(Number(f[7]) * 100) + Math.round(Number(f[8]) * 100); } });
    if (scr.length === 1) { const f = scr[0].split(','); if (f.length !== 10) errors.push('SCR: 10 fields expected, found ' + f.length); else { if (!/^\d{13}$/.test(f[1])) errors.push('SCR: employer id must be 13 digits'); if (!/^\d{9}$/.test(f[2])) errors.push('SCR: routing code must be 9 digits'); if (!/^\d{6}$/.test(f[5])) errors.push('SCR: salary month must be MMYYYY'); if (Number(f[6]) !== edr.length) errors.push('SCR says ' + f[6] + ' employee records, the file has ' + edr.length); if (Math.round(Number(f[7]) * 100) !== sum) errors.push('SCR total ' + f[7] + ' does not equal the sum of the employee records ' + (sum / 100).toFixed(2)); } }
    return { ok: !errors.length, errors, records: edr.length, totalFils: sum };
  }
  const paymentStatusFor = (batch) => batch && batch.status === 'Simulated accepted' ? 'Paid (SIMULATED — no money moved)' : batch && batch.status === 'Simulated submitted' ? 'Submitted in simulation (training)' : 'Prepared (training — no payment made)';
  const api = { LABEL, SPEC, SIM_REASONS, FAULTS, MAX_AMOUNT_FILS, eligibleRun, buildRecords, validate, createBatch, prepare, validateNow, correctRecord, removeRecord, restoreRecord, injectFault, simulateSubmit, simulateAccept, simulateReject, comparison, batchCsv, batchSif, sifFileName, sifCheck, paymentStatusFor, periodBounds };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeWps = api;
})(typeof self !== 'undefined' ? self : this);
