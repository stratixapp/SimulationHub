/* Dot Ecosystem Workforce engine — pure (no DOM, no storage). Shifts and rosters, day classification from the company calendar, punch analysis
 * (duplicates, missed punches, late entry, half day, overtime candidates), corrections and overtime requests (maker-checker via EmpEngine),
 * loss-of-pay summary, configurable leave types with accrual / carry-forward, half-day and overlap validation.
 * Leave quantities are integer HALF-DAYS (1 day = 2); time is integer minutes. No floats in any entitlement or LOP arithmetic.
 * Training logic: leave/attendance policies here are company configuration, not statutory rules. Fictional practice data. */
(function (root) {
  'use strict';
  const Org = (typeof require === 'function' && typeof module === 'object') ? require('../org/org-engine.js') : root.OrgEngine;
  const Emp = (typeof require === 'function' && typeof module === 'object') ? require('../org/emp-engine.js') : root.EmpEngine;
  const ed = Org.epochDay; const ctrl = /[\u0000-\u001f\u007f]/; const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const iso = (e) => new Date(e * 86400000).toISOString().slice(0, 10);
  const PARTS = ['full', 'first-half', 'second-half'];
  const LIMITS = { dupWindowMin: 2, correctionBackDays: 31, otMaxPerDayMin: 240, otMaxPerMonthMin: 3600, leaveBackDays: 30 };

  /* ---------- time ---------- */
  function parseTime(s) { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(typeof s === 'string' ? s : ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
  const fmtTime = (m) => String(Math.floor((m % 1440) / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  /* ---------- shifts & rosters ---------- */
  const shiftSpan = (s) => { const a = parseTime(s.start), b = parseTime(s.end); return a === null || b === null ? null : (b - a + 1440) % 1440; };
  function validateShift(s, existing) {
    const e = {}; if (!str(s.name) || ctrl.test(s.name) || s.name.length < 2 || s.name.length > 40) e.name = 'Name is required (2–40 characters)';
    else if ((existing || []).some((x) => x.id !== s.id && x.name.trim().toLowerCase() === s.name.trim().toLowerCase())) e.name = 'A shift with this name already exists';
    if (parseTime(s.start) === null) e.start = 'Start time must be HH:MM (24-hour)'; if (parseTime(s.end) === null) e.end = 'End time must be HH:MM (24-hour)';
    const span = shiftSpan(s); if (span !== null && (span < 240 || span > 840)) e.end = 'A shift must be between 4 and 14 hours long';
    const int = (k, lo, hi, label) => { if (!Number.isInteger(s[k]) || s[k] < lo || s[k] > hi) e[k] = label + ' must be a whole number ' + lo + '–' + hi; };
    int('graceMin', 0, 120, 'Grace minutes'); int('breakMin', 0, 180, 'Break minutes'); int('halfDayMin', 60, 840, 'Half-day minimum'); int('fullDayMin', 120, 840, 'Full-day minimum');
    if (span !== null && !e.breakMin && s.breakMin >= span) e.breakMin = 'Break must be shorter than the shift';
    if (!e.halfDayMin && !e.fullDayMin && s.halfDayMin >= s.fullDayMin) e.halfDayMin = 'Half-day minimum must be below the full-day minimum';
    if (span !== null && !e.fullDayMin && s.fullDayMin > span - (s.breakMin || 0)) e.fullDayMin = 'Full-day minimum cannot exceed the shift length minus the break';
    if (!['Active', 'Inactive'].includes(s.status)) e.status = 'Invalid status'; return e;
  }
  /* A roster entry assigns a shift to one employee for an inclusive date range. Ranges of one employee must not overlap. */
  function validateRoster(r, ctx) {
    const e = {}; if (!r.empKey || !/^(IN|AE):.+/.test(r.empKey)) e.empKey = 'Choose an employee'; if (!(ctx.shifts || []).some((s) => s.id === r.shiftId && s.status === 'Active')) e.shiftId = 'Choose an active shift';
    const a = ed(r.from), b = ed(r.to); if (a === null) e.from = 'Valid start date required'; if (b === null) e.to = 'Valid end date required'; if (a !== null && b !== null && b < a) e.to = 'End date is before start date'; else if (a !== null && b !== null && b - a > 366) e.to = 'A roster entry can cover at most one year';
    if (!e.from && !e.to && !e.empKey && (ctx.roster || []).some((x) => x.id !== r.id && x.empKey === r.empKey && !(ed(x.to) < a || ed(x.from) > b))) e.from = 'This employee already has a shift on some of these dates';
    return e;
  }
  const shiftFor = (roster, shifts, empKey, date) => { const e = ed(date); const r = (roster || []).find((x) => x.empKey === empKey && ed(x.from) <= e && e <= ed(x.to)); return r ? (shifts || []).find((s) => s.id === r.shiftId) || null : null; };
  function dayType(cal, date) { if (ed(date) === null) return null; if (Org.isWeeklyOff(cal, date)) return 'Weekly off'; if (Org.isHoliday(cal, date)) return 'Holiday'; return 'Working'; }

  /* ---------- punches ---------- */
  /* Returns the day's attendance result. punches: ['HH:MM', ...] for the shift day (night shifts: times after midnight belong to the same shift day). */
  function analyzeDay(o) {
    const sh = o.shift, steps = [], warnings = []; const win = o.dupWindowMin === undefined ? LIMITS.dupWindowMin : o.dupWindowMin; const start = parseTime(sh.start); const crosses = shiftSpan(sh) !== null && parseTime(sh.end) < start;
    const bad = (o.punches || []).filter((p) => parseTime(p) === null); if (bad.length) return { ok: false, error: 'Invalid punch time: ' + bad.map((b) => String(b).slice(0, 10)).join(', ') };
    let ts = (o.punches || []).map((p) => { let m = parseTime(p); if (crosses && m < start - 360) m += 1440; return { m, p }; }).sort((a, b) => a.m - b.m); const dups = [], keep = [];
    ts.forEach((x) => { const last = keep[keep.length - 1]; if (last && x.m - last.m <= win) dups.push(x.p); else keep.push(x); });
    if (dups.length) { steps.push(dups.length + ' duplicate punch(es) within ' + win + ' min ignored: ' + dups.join(', ')); warnings.push('DUPLICATE_PUNCH'); }
    const clean = keep.map((x) => x.p); const type = o.dayType || 'Working'; const res = { ok: true, punches: clean, duplicates: dups, dayType: type, inMin: null, outMin: null, workedMin: 0, lateMin: 0, otCandidateMin: 0, missed: false, status: '', steps, warnings };
    if (!keep.length) { res.status = type === 'Working' ? (o.leave === 'full' ? 'On Leave' : 'Absent') : type === 'Weekly off' ? 'Weekend' : 'Holiday'; steps.push('No punches' + (type === 'Working' ? '' : ' on a ' + type.toLowerCase())); return res; }
    if (keep.length === 1) { res.missed = true; res.status = 'Missed Punch'; res.inMin = keep[0].m; steps.push('Only one punch (' + keep[0].p + '): the other punch is missing — a correction is needed'); warnings.push('MISSED_PUNCH'); return res; }
    res.inMin = keep[0].m; res.outMin = keep[keep.length - 1].m; const span = res.outMin - res.inMin; res.workedMin = Math.max(0, span - (sh.breakMin || 0)); steps.push('First punch ' + keep[0].p + ', last punch ' + keep[keep.length - 1].p + ': span ' + span + ' min − break ' + (sh.breakMin || 0) + ' = ' + res.workedMin + ' min worked');
    if (keep.length > 2) { warnings.push('MULTIPLE_PUNCHES'); steps.push('More than two punches: first and last are used'); }
    if (type !== 'Working') { res.status = type === 'Weekly off' ? 'Weekend' : 'Holiday'; res.otCandidateMin = res.workedMin; warnings.push('WORKED_ON_' + (type === 'Weekly off' ? 'WEEKLY_OFF' : 'HOLIDAY')); steps.push('Worked on a ' + type.toLowerCase() + ': ' + res.workedMin + ' min are overtime candidates (need an approved request)'); return res; }
    res.lateMin = Math.max(0, res.inMin - (start + sh.graceMin)) > 0 ? res.inMin - start : 0;
    const half = o.leave === 'first-half' || o.leave === 'second-half';
    const full = half ? Math.floor(sh.fullDayMin / 2) : sh.fullDayMin, hd = half ? 0 : sh.halfDayMin;
    if (res.workedMin >= full) res.status = res.lateMin > 0 ? 'Late Entry' : 'Present'; else if (res.workedMin >= hd && !half) res.status = 'Half Day'; else res.status = 'Absent';
    if (res.status === 'Absent') warnings.push('INSUFFICIENT_HOURS'); if (half) steps.push('Approved half-day leave: required hours halved (' + full + ' min)');
    const otAfter = sh.otAfterMin !== undefined ? sh.otAfterMin : shiftSpan(sh) - (sh.breakMin || 0); res.otCandidateMin = Math.max(0, res.workedMin - otAfter); if (res.otCandidateMin) steps.push('Beyond ' + otAfter + ' min: ' + res.otCandidateMin + ' min overtime candidate');
    return res;
  }

  /* ---------- requests: corrections & overtime (maker-checker via EmpEngine) ---------- */
  function mkRequest(kind, rec, actor, levels, now) { const r = clone(rec); r.kind = kind; r.status = 'Pending'; r.createdBy = actor; r.createdAt = now || new Date().toISOString(); r.approvals = []; r.rejection = null; r.requiredLevels = Number.isInteger(levels) && levels >= 1 && levels <= 3 ? levels : 1; return r; }
  function validateCorrection(c, ctx) {
    const e = {}; const d = ed(c.date), asOf = ed(ctx.asOf); if (d === null) e.date = 'Valid date required'; else { if (d > asOf) e.date = 'Cannot correct a future date'; else if (asOf - d > (ctx.backDays || LIMITS.correctionBackDays)) e.date = 'Corrections are limited to the last ' + (ctx.backDays || LIMITS.correctionBackDays) + ' days'; if (ctx.joinDate && ed(ctx.joinDate) !== null && d < ed(ctx.joinDate)) e.date = 'Date is before joining'; }
    if (!c.newIn && !c.newOut) e.newIn = 'Enter the corrected in-time, out-time, or both'; if (c.newIn && parseTime(c.newIn) === null) e.newIn = 'Time must be HH:MM (24-hour)'; if (c.newOut && parseTime(c.newOut) === null) e.newOut = 'Time must be HH:MM (24-hour)';
    if (c.newIn && c.newOut && !e.newIn && !e.newOut && ctx.shift && shiftSpan(ctx.shift) !== null && parseTime(ctx.shift.end) > parseTime(ctx.shift.start) && parseTime(c.newOut) <= parseTime(c.newIn)) e.newOut = 'Out-time must be after in-time';
    if (!str(c.reason) || ctrl.test(c.reason) || c.reason.length > 200) e.reason = 'Reason is required (max 200 characters)';
    if ((ctx.existing || []).some((x) => x.empKey === c.empKey && x.date === c.date && x.status === 'Pending')) e._ = 'A correction for this date is already pending'; return e;
  }
  function validateOvertime(o, ctx) {
    const e = {}; const d = ed(o.date), asOf = ed(ctx.asOf); if (d === null) e.date = 'Valid date required'; else if (d > asOf) e.date = 'Overtime can only be requested for today or past dates'; else if (asOf - d > 31) e.date = 'Overtime requests are limited to the last 31 days';
    if (!Number.isInteger(o.minutes) || o.minutes < 15 || o.minutes % 15) e.minutes = 'Minutes must be a multiple of 15 (minimum 15)'; else if (o.minutes > LIMITS.otMaxPerDayMin) e.minutes = 'At most ' + LIMITS.otMaxPerDayMin + ' minutes per day';
    if (!str(o.reason) || ctrl.test(o.reason) || o.reason.length > 200) e.reason = 'Reason is required (max 200 characters)';
    const live = (ctx.existing || []).filter((x) => x.empKey === o.empKey && (x.status === 'Pending' || x.status === 'Approved'));
    if (live.some((x) => x.date === o.date)) e._ = 'An overtime request for this date already exists'; else if (!e.minutes && d !== null) { const ym = o.date.slice(0, 7); const used = live.filter((x) => x.date.slice(0, 7) === ym).reduce((s, x) => s + x.minutes, 0); if (used + o.minutes > LIMITS.otMaxPerMonthMin) e.minutes = 'Monthly overtime cap of ' + LIMITS.otMaxPerMonthMin / 60 + ' hours would be exceeded (already ' + used / 60 + ' h requested)'; }
    if (ctx.candidateMin !== undefined && !e.minutes && o.minutes > ctx.candidateMin) e.minutes = 'The punches show only ' + ctx.candidateMin + ' minutes beyond the standard hours on this date'; return e;
  }
  /* Overtime that can be paid: approved minutes, never more than the punches support. */
  const payableOt = (approvedMin, candidateMin) => Math.max(0, Math.min(approvedMin, candidateMin));

  /* ---------- loss-of-pay summary ---------- */
  /* days: [{date, status}] attendance statuses (a missing date is unmarked). leaves: APPROVED [{start,end,part,paid}]. Everything in half-days.
   * Per working day up to asOf: Present/Late = no LOP; Half Day = the missing half is LOP unless covered by paid leave; Absent / On Leave = the day
   * (2 half-days) minus paid-leave cover is LOP (unpaid leave and uncovered absence are both LOP); Missed Punch / unmarked = unresolved, never LOP. */
  function lopSummary(o) {
    const asOf = ed(o.asOf), first = ed(o.month + '-01'); if (first === null) return { ok: false, error: 'Invalid month' };
    const y = Number(o.month.slice(0, 4)), m = Number(o.month.slice(5, 7)); const last = Date.UTC(y, m, 0) / 86400000; const to = Math.min(last, asOf); const rec = {}; (o.days || []).forEach((d) => { rec[d.date] = d.status; });
    const out = { ok: true, month: o.month, workingDays: 0, presentHalf: 0, lopHalf: 0, paidLeaveHalf: 0, unresolved: 0, details: [] };
    for (let e = first; e <= to; e++) {
      const date = iso(e); if (dayType(o.cal, date) !== 'Working') continue; out.workingDays++;
      let paidH = 0, anyH = 0; (o.leaves || []).filter((l) => ed(l.start) <= e && e <= ed(l.end)).forEach((l) => { const h = l.part === 'full' ? 2 : 1; anyH += h; if (l.paid) paidH += h; }); paidH = Math.min(2, paidH); anyH = Math.min(2, anyH);
      const st = rec[date]; let lop = 0, paid = 0, note = '';
      if (st === 'Present' || st === 'Late Entry') { out.presentHalf += 2; note = 'Present'; }
      else if (st === 'Half Day') { out.presentHalf += 1; paid = Math.min(1, paidH); lop = 1 - paid; note = lop ? 'Half day, missing half not covered by paid leave' : 'Half day, missing half covered by paid leave'; }
      else if (st === 'Absent' || st === 'On Leave' || (st === undefined && anyH === 2)) { paid = paidH; lop = 2 - paidH; note = lop ? (anyH > paidH ? 'Unpaid leave' : 'Absent') + (paidH ? ' (partly covered by paid leave)' : '') : 'Covered by paid leave'; }
      else { out.unresolved++; note = st === 'Missed Punch' ? 'Missed punch awaiting correction' : 'Unmarked'; }
      out.lopHalf += lop; out.paidLeaveHalf += paid; out.details.push({ date, status: st || 'Unmarked', lopHalf: lop, note });
    }
    out.lopDays = out.lopHalf / 2; out.presentDays = out.presentHalf / 2; return out;
  }

  /* ---------- leave ---------- */
  function validateLeaveType(t, existing) {
    const e = {}; if (!str(t.name) || ctrl.test(t.name) || t.name.length < 2 || t.name.length > 40) e.name = 'Name is required (2–40 characters)'; else if ((existing || []).some((x) => x.id !== t.id && x.name.trim().toLowerCase() === t.name.trim().toLowerCase())) e.name = 'A leave type with this name already exists';
    if (typeof t.paid !== 'boolean') e.paid = 'Choose paid or unpaid'; if (!['upfront', 'monthly'].includes(t.accrual)) e.accrual = 'Choose an accrual method';
    if (!Number.isInteger(t.annualHalfDays) || t.annualHalfDays < 0 || t.annualHalfDays > 730) e.annualHalfDays = 'Annual entitlement must be 0–365 days in half-day steps'; if (!Number.isInteger(t.carryForwardMaxHalfDays) || t.carryForwardMaxHalfDays < 0 || (Number.isInteger(t.annualHalfDays) && t.carryForwardMaxHalfDays > t.annualHalfDays * 2)) e.carryForwardMaxHalfDays = 'Carry-forward must be a whole number of half-days and at most twice the annual entitlement';
    if (typeof t.halfDayAllowed !== 'boolean') e.halfDayAllowed = 'Choose whether half-days are allowed'; if (!t.paid && t.annualHalfDays !== 0) e.annualHalfDays = 'Unpaid leave has no entitlement (use 0); it is not balance-limited'; if (!['Active', 'Inactive'].includes(t.status)) e.status = 'Invalid status'; return e;
  }
  const daysToHalf = (txt) => { const m = /^(\d{1,3})(?:\.(0|5))?$/.exec(String(txt === undefined || txt === null ? '' : txt).trim()); return m ? Number(m[1]) * 2 + (m[2] === '5' ? 1 : 0) : null; };
  /* Leave year containing `date` for a year that starts in month `startMonth` (1–12). */
  function leaveYear(date, startMonth) { const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7)); const sy = m >= startMonth ? y : y - 1; const start = sy + '-' + String(startMonth).padStart(2, '0') + '-01'; const endE = ed(start) + (Date.UTC(sy + 1, startMonth - 1, 1) - Date.UTC(sy, startMonth - 1, 1)) / 86400000 - 1; return { start, end: iso(endE), label: startMonth === 1 ? String(sy) : sy + '/' + String(sy + 1).slice(2) }; }
  const monthIdx = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
  /* Half-days credited in the leave year containing asOf. Months are counted from max(year start, joining month) to the as-of month, inclusive;
   * upfront types credit the year's full pro-rated entitlement (to the end of the year), monthly types credit as months pass. Floor to half-days. */
  function accruedHalfDays(type, joinDate, asOf, startMonth) {
    const yr = leaveYear(asOf, startMonth); const from = Math.max(monthIdx(yr.start), monthIdx(joinDate)); if (monthIdx(joinDate) > monthIdx(asOf)) return 0;
    const endIdx = type.accrual === 'upfront' ? monthIdx(yr.end) : monthIdx(asOf); const months = Math.max(0, endIdx - from + 1); return Math.floor((type.annualHalfDays * months) / 12);
  }
  const carryForward = (type, closingHalf) => Math.min(Math.max(0, closingHalf), type.carryForwardMaxHalfDays);
  /* usedHalf / pendingHalf: approved / pending half-days inside the leave year. */
  const balanceHalf = (o) => o.openingHalf + accruedHalfDays(o.type, o.joinDate, o.asOf, o.startMonth) - o.usedHalf - (o.pendingHalf || 0);

  /* Days charged: working days (company calendar) in the range; a half-day part is 1 half-day on a single working day. */
  function leaveHalfDays(cal, start, end, part) {
    const a = ed(start), b = ed(end); if (a === null || b === null) return { ok: false, error: 'Invalid date' }; if (b < a) return { ok: false, error: 'End date is before start date' };
    if (!PARTS.includes(part)) return { ok: false, error: 'Invalid day part' }; if (part !== 'full' && a !== b) return { ok: false, error: 'A half-day leave must be a single day' };
    let n = 0, skipped = 0; for (let e = a; e <= b; e++) { if (dayType(cal, iso(e)) === 'Working') n++; else skipped++; } if (!n) return { ok: false, error: 'No working days in this range (only weekly offs or holidays)' };
    return { ok: true, workingDays: n, skippedDays: skipped, halfDays: part === 'full' ? n * 2 : 1 };
  }
  /* Two leave requests overlap when they share a day and the parts on that day collide (full collides with anything; the two halves do not collide). */
  function overlaps(a, b) {
    const x1 = ed(a.start), x2 = ed(a.end), y1 = ed(b.start), y2 = ed(b.end); if (x2 < y1 || y2 < x1) return false;
    const pa = x1 === x2 ? a.part : 'full', pb = y1 === y2 ? b.part : 'full'; return pa === 'full' || pb === 'full' || pa === pb;
  }
  /* ctx: { asOf, cal, type, joinDate, existing[] (same employee, status Pending|Approved), balanceHalf } */
  function validateLeaveRequest(r, ctx) {
    const e = {}; const asOf = ed(ctx.asOf); if (!ctx.type || ctx.type.status !== 'Active') { e.typeId = 'Choose an active leave type'; return e; }
    const a = ed(r.start), b = ed(r.end); if (a === null) e.start = 'Valid start date required'; if (b === null) e.end = 'Valid end date required'; if (a === null || b === null) return e;
    if (b < a) { e.end = 'End date is before start date'; return e; } if (ctx.joinDate && ed(ctx.joinDate) !== null && a < ed(ctx.joinDate)) e.start = 'Leave cannot start before the joining date';
    else if (asOf - a > LIMITS.leaveBackDays) e.start = 'Back-dated leave is limited to ' + LIMITS.leaveBackDays + ' days'; else if (a - asOf > 366) e.start = 'Leave cannot start more than a year ahead';
    if (!PARTS.includes(r.part)) e.part = 'Invalid day part'; else if (r.part !== 'full' && !ctx.type.halfDayAllowed) e.part = ctx.type.name + ' does not allow half-days';
    if (!str(r.reason) || ctrl.test(r.reason) || r.reason.length > 200) e.reason = 'Reason is required (max 200 characters)';
    if (Object.keys(e).length) return e; const h = leaveHalfDays(ctx.cal, r.start, r.end, r.part); if (!h.ok) { e[h.error.indexOf('half-day') >= 0 ? 'part' : 'start'] = h.error; return e; }
    const clash = (ctx.existing || []).find((x) => (x.status === 'Pending' || x.status === 'Approved') && x.id !== r.id && overlaps({ start: x.start, end: x.end, part: x.part }, r)); if (clash) { e.start = 'Overlaps your ' + (clash.status === 'Approved' ? 'approved' : 'pending') + ' leave ' + clash.start + (clash.end !== clash.start ? ' to ' + clash.end : '') + (clash.part !== 'full' ? ' (' + clash.part + ')' : ''); return e; }
    if (ctx.type.paid && ctx.balanceHalf !== undefined && h.halfDays > ctx.balanceHalf) e.end = 'Insufficient ' + ctx.type.name + ' balance: ' + ctx.balanceHalf / 2 + ' day(s) available, ' + h.halfDays / 2 + ' requested'; return e;
  }
  /* A request already Approved may be cancelled before it starts; once started it needs HR correction. */
  function cancelApproved(rec, user, asOf) { if (rec.status !== 'Approved') return { ok: false, error: 'Only an approved leave can be cancelled this way' }; if (ed(rec.start) <= ed(asOf)) return { ok: false, error: 'Leave that has started cannot be cancelled; ask HR to correct it' }; const n = clone(rec); n.status = 'Cancelled'; n.cancelledBy = user; return { ok: true, event: n }; }

  const api = { PARTS, LIMITS, parseTime, fmtTime, shiftSpan, validateShift, validateRoster, shiftFor, dayType, analyzeDay, mkRequest, validateCorrection, validateOvertime, payableOt, lopSummary, validateLeaveType, daysToHalf, leaveYear, accruedHalfDays, carryForward, balanceHalf, leaveHalfDays, overlaps, validateLeaveRequest, cancelApproved, approve: Emp.approve, reject: Emp.reject, cancel: Emp.cancel };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.WfEngine = api;
})(typeof self !== 'undefined' ? self : this);
