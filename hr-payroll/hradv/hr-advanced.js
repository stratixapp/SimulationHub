/* Dot Ecosystem HR Advanced Desk: engine (pure, no screen). Five areas: employee relations (show-cause to dismissal with law checks, maker-checker),
 * loans and advances (schedule, 50% deduction cap, approval), grades and salary bands (compa-ratio, revision impact), training and certificates (expiry,
 * mandatory gaps) and workforce analytics (attrition, joiners and leavers, tenure, probation). TRAINING ONLY: policy numbers are practice values and the
 * law notes are summaries, not legal advice. */
(function (root) {
  'use strict';
  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const day = (iso) => Date.parse(iso + 'T00:00:00Z');
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(day(s) + n * 86400000);
  const addMonths = (s, n) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, last))); };
  const diffDays = (a, b) => Math.round((day(b) - day(a)) / 86400000);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && iso(day(s)) === s;
  const str = (v) => (v === undefined || v === null ? '' : String(v)).trim();
  const ctrl = /[\u0000-\u001f\u007f]/;

  /* ======================= 1. Employee relations ======================= */
  const ER_TYPES = ['Misconduct', 'Absence without leave', 'Poor performance', 'Policy breach', 'Grievance by employee', 'Harassment complaint'];
  const ER_DECISIONS = ['No action', 'Verbal warning', 'Written warning', 'Final warning', 'Suspension', 'Dismissal'];
  const NEEDS_APPROVAL = ['Final warning', 'Suspension', 'Dismissal'];
  const UAE_GROUNDS = ['Forged documents or false identity to get the job', 'Deliberate act causing serious loss to the employer', 'Serious breach of safety instructions', 'Disclosure of business secrets', 'Unexcused absence: more than 20 intermittent days in a year or more than 7 consecutive days', 'Working for another employer during the notice period', 'Assault or serious insult of the employer, manager or a colleague at work', 'Being found under the influence of alcohol or drugs at work'];
  const STAGES = ['Raised', 'Investigating', 'Show-cause issued', 'Hearing held', 'Decided', 'Approved', 'Closed'];
  const POLICY_REPLY_DAYS = 2; /* practice policy: at least 2 calendar days to answer a show-cause notice */
  const history = (c, by, at, action, note) => c.history.push({ at, by, action, note: str(note) });

  function erNew(d, existing, actor, now) {
    const e = {}; const today = now || iso(Date.now());
    if (!str(d.empKey)) e.empKey = 'Choose the employee';
    if (!ER_TYPES.includes(d.type)) e.type = 'Choose the type of case';
    if (str(d.description).length < 10) e.description = 'Describe what happened in at least 10 characters'; else if (str(d.description).length > 1000 || ctrl.test(str(d.description).replace(/[\n\r\t]/g, ''))) e.description = 'Description too long or has control characters';
    if (!isDate(d.incidentDate)) e.incidentDate = 'Enter the incident date'; else if (d.incidentDate > today) e.incidentDate = 'The incident date cannot be in the future';
    if (Object.keys(e).length) return { ok: false, errors: e };
    const n = (existing || []).reduce((m, c) => Math.max(m, Number(String(c.id).slice(3)) || 0), 0) + 1;
    const c = { id: 'ER-' + String(n).padStart(4, '0'), country: d.country, empKey: d.empKey, empName: str(d.empName), type: d.type, description: str(d.description), incidentDate: d.incidentDate, raisedBy: actor, raisedAt: today, stage: 'Raised', history: [], showCause: null, hearing: null, decision: null, approval: null, appeal: null, closedAt: null };
    history(c, actor, today, 'Raised', d.type);
    return { ok: true, case: c };
  }
  const fail = (error) => ({ ok: false, error });
  /* actions: investigate, showcause, hearing, decide, approve, appeal, close */
  function erAdvance(c0, action, p, actor, now) {
    const c = JSON.parse(JSON.stringify(c0)); const today = now || iso(Date.now()); p = p || {};
    if (c.stage === 'Closed') return fail('The case is closed');
    if (action === 'investigate') {
      if (c.stage !== 'Raised') return fail('Investigation starts from a new case'); if (str(p.note).length < 10) return fail('Write what was checked (at least 10 characters)');
      c.stage = 'Investigating'; c.findings = str(p.note); history(c, actor, today, 'Investigation', p.note); return { ok: true, case: c };
    }
    if (action === 'showcause') {
      if (c.stage !== 'Investigating') return fail('Investigate first, then issue the show-cause notice'); if (c.type === 'Harassment complaint' && c.country === 'IN') return fail('A sexual-harassment complaint in India goes to the Internal Committee, not to a show-cause notice from HR');
      if (!isDate(p.replyDue)) return fail('Enter the date by which the employee must reply'); if (diffDays(today, p.replyDue) < POLICY_REPLY_DAYS) return fail('Give the employee at least ' + POLICY_REPLY_DAYS + ' days to reply (practice policy)');
      if (str(p.charge).length < 10) return fail('State the allegation clearly (at least 10 characters)');
      c.showCause = { issuedOn: today, replyDue: p.replyDue, charge: str(p.charge), reply: null }; c.stage = 'Show-cause issued'; history(c, actor, today, 'Show-cause issued', 'reply due ' + p.replyDue); return { ok: true, case: c };
    }
    if (action === 'hearing') {
      if (c.stage !== 'Show-cause issued') return fail('Issue a show-cause notice before the hearing'); if (!isDate(p.date)) return fail('Enter the hearing date'); if (p.date < c.showCause.replyDue) return fail('The hearing cannot be before the reply date (' + c.showCause.replyDue + ')');
      if (p.date > today) return fail('Record the hearing after it has taken place (date cannot be in the future)'); if (str(p.summary).length < 10) return fail('Write a summary of the hearing (at least 10 characters)');
      c.showCause.reply = str(p.employeeReply); c.hearing = { date: p.date, attended: p.attended !== false, summary: str(p.summary), witness: str(p.witness) }; c.stage = 'Hearing held'; history(c, actor, today, 'Hearing held', p.date + (c.hearing.attended ? '' : ' (employee absent)')); return { ok: true, case: c };
    }
    if (action === 'decide') {
      if (c.stage !== 'Hearing held') return fail('Hold the hearing before a decision'); if (!ER_DECISIONS.includes(p.decision)) return fail('Choose a decision'); if (str(p.reasoning).length < 20) return fail('Give the reasons for the decision (at least 20 characters)');
      if (p.decision === 'Dismissal' && c.country === 'AE' && p.summary !== true && !UAE_GROUNDS.includes(p.ground) && p.ground !== 'none') return fail('For a UAE dismissal choose the legal ground, or "none: dismissal with notice"');
      if (p.decision === 'Dismissal' && c.type === 'Grievance by employee') return fail('A grievance raised by the employee is not a reason to dismiss them');
      c.decision = { decision: p.decision, reasoning: str(p.reasoning), ground: p.decision === 'Dismissal' && c.country === 'AE' ? p.ground : '', by: actor, on: today }; c.stage = 'Decided'; history(c, actor, today, 'Decision', p.decision);
      if (!NEEDS_APPROVAL.includes(p.decision)) { c.stage = 'Approved'; c.approval = { by: 'not needed', on: today }; } return { ok: true, case: c };
    }
    if (action === 'approve') {
      if (c.stage !== 'Decided') return fail('Nothing is waiting for approval'); if (actor === c.decision.by) return fail('Maker-checker: the person who decided cannot approve');
      if (p.role !== 'manager' && p.role !== 'admin' && p.role !== 'hr') return fail('Only HR, a manager or an administrator can approve'); c.approval = { by: actor, on: today }; c.stage = 'Approved'; history(c, actor, today, 'Approved', c.decision.decision); return { ok: true, case: c };
    }
    if (action === 'appeal') {
      if (c.stage !== 'Approved' || !c.decision || c.decision.decision === 'No action') return fail('There is no penalty to appeal'); if (c.appeal) return fail('An appeal was already recorded'); if (str(p.grounds).length < 10) return fail('State the grounds of the appeal');
      const from = c.approval && c.approval.on ? c.approval.on : today; if (diffDays(from, today) > 7) return fail('The appeal window of 7 days (practice policy) has passed'); c.appeal = { on: today, grounds: str(p.grounds), outcome: '' }; history(c, actor, today, 'Appeal filed', p.grounds); return { ok: true, case: c };
    }
    if (action === 'close') {
      if (c.stage !== 'Approved') return fail('Only an approved case can be closed'); if (c.appeal && !c.appeal.outcome) { if (str(p.appealOutcome).length < 5) return fail('Record the outcome of the appeal first'); c.appeal.outcome = str(p.appealOutcome); }
      c.stage = 'Closed'; c.closedAt = today; history(c, actor, today, 'Closed', ''); return { ok: true, case: c };
    }
    return fail('Unknown action');
  }
  /* TRAINING helper: a classroom cannot wait for the reply period, so the case dates move back by n days (history records it). */
  function erSkip(c0, n, actor, now) { const c = JSON.parse(JSON.stringify(c0)); if (c.stage !== 'Show-cause issued' || !c.showCause) return fail('Only a case waiting for the reply period can be moved on'); const k = Math.max(1, Math.min(30, Math.round(n || 3))); c.showCause.issuedOn = addDays(c.showCause.issuedOn, -k); c.showCause.replyDue = addDays(c.showCause.replyDue, -k); history(c, actor, now || iso(Date.now()), 'Training: time moved on', k + ' day(s) passed'); return { ok: true, case: c }; }
  /* What a careful HR officer would check before each step: a list of { ok, text }. */
  function erChecks(c) {
    const out = []; const add = (ok, text) => out.push({ ok, text });
    add(c.stage !== 'Raised', 'The facts were looked into before any notice');
    add(!!c.showCause, 'The employee received a written show-cause notice naming the allegation');
    if (c.showCause) add(diffDays(c.showCause.issuedOn, c.showCause.replyDue) >= POLICY_REPLY_DAYS, 'The employee had at least ' + POLICY_REPLY_DAYS + ' days to reply');
    add(!!c.hearing, 'The employee was heard (hearing recorded)'); if (c.hearing) add(c.hearing.attended, c.hearing.attended ? 'The employee attended' : 'The employee did not attend: the invitation must be on file');
    if (c.decision) { add(NEEDS_APPROVAL.includes(c.decision.decision) ? c.stage !== 'Decided' : true, 'Serious penalties approved by a second person'); add(c.decision.reasoning.length >= 20, 'Reasons for the decision are written down');
      if (c.country === 'AE' && c.decision.decision === 'Dismissal') add(UAE_GROUNDS.includes(c.decision.ground), UAE_GROUNDS.includes(c.decision.ground) ? 'Legal ground for dismissal without notice recorded' : 'No legal ground: notice and end-of-service dues apply, and an arbitrary-dismissal claim (up to 3 months\u2019 wage) is possible');
      if (c.country === 'IN' && c.decision.decision === 'Dismissal') add(!!c.hearing, 'Natural justice: charge sheet, reasonable time to reply, hearing (domestic enquiry) before dismissal'); }
    if (c.type === 'Harassment complaint') add(c.country !== 'IN', 'India: complaints of sexual harassment must go to the Internal Committee (POSH Act); do not decide them here');
    return out;
  }
  function erLetter(c, kind, company) {
    const co = company || 'the Company'; const head = 'Date: ' + (c.history[c.history.length - 1].at) + '\nTo: ' + c.empName + ' (' + c.empKey + ')\nFrom: Human Resources, ' + co + '\nReference: ' + c.id + '\n\n';
    if (kind === 'showcause') { if (!c.showCause) return ''; return head + 'Subject: Show-cause notice\n\nIt is alleged that: ' + c.showCause.charge + '\n(Incident date: ' + c.incidentDate + ')\n\nYou are asked to explain in writing why action should not be taken. Please reply by ' + c.showCause.replyDue + '. You will also be given a chance to be heard before any decision is made.\n\nHuman Resources\n'; }
    if (kind === 'decision') { if (!c.decision) return ''; const d = c.decision; const body = d.decision === 'No action' ? 'After the hearing no action will be taken.' : d.decision === 'Dismissal' ? 'Your employment ends. ' + (d.ground ? 'Ground recorded: ' + d.ground + '.' : 'Notice and end-of-service dues will be paid as the contract and the law require.') : 'The decision is a ' + d.decision.toLowerCase() + '.'; return head + 'Subject: Outcome of the disciplinary process\n\n' + body + '\nReasons: ' + d.reasoning + '\n' + (NEEDS_APPROVAL.includes(d.decision) ? 'Approved by: ' + (c.approval && c.approval.by) + '\n' : '') + 'You may appeal in writing within 7 days.\n\nHuman Resources\n'; }
    return '';
  }

  /* ======================= 2. Loans and advances ======================= */
  const LOAN = { maxMonths: 36, maxMultiple: 6, deductionCapPct: 50 };
  function loanSchedule(p) {
    const principal = Number(p.principal), months = Math.round(Number(p.months)), rate = Number(p.ratePct || 0);
    if (!(principal > 0) || !(months >= 1)) return []; const interest = r2(principal * rate / 100 * months / 12); const total = r2(principal + interest);
    let emi = r2(total / months), left = total, prinLeft = principal; const rows = [];
    for (let i = 0; i < months; i++) { const pay = i === months - 1 ? r2(left) : emi; const intPart = i === months - 1 ? r2(interest - rows.reduce((x, r) => x + r.interest, 0)) : r2(interest / months); const prin = r2(pay - intPart); left = r2(left - pay); prinLeft = r2(prinLeft - prin); rows.push({ n: i + 1, month: addMonths(p.start + '-01', i).slice(0, 7), emi: pay, principal: prin, interest: intPart, balance: Math.max(0, left) }); }
    return rows;
  }
  function loanValidate(l, monthlyPay, otherDeductions) {
    const e = {}; if (!(Number(l.principal) > 0)) e.principal = 'Enter the amount'; if (!(l.months >= 1 && l.months <= LOAN.maxMonths && Number.isInteger(+l.months))) e.months = 'Tenure 1 to ' + LOAN.maxMonths + ' months'; if (!(Number(l.ratePct || 0) >= 0 && Number(l.ratePct || 0) <= 24)) e.ratePct = 'Interest 0 to 24% a year';
    if (!/^\d{4}-\d{2}$/.test(str(l.start))) e.start = 'Enter the first deduction month';
    if (!e.principal && monthlyPay > 0 && Number(l.principal) > monthlyPay * LOAN.maxMultiple) e.principal = 'Practice policy: at most ' + LOAN.maxMultiple + ' months\u2019 pay (' + r2(monthlyPay * LOAN.maxMultiple) + ')';
    if (!e.principal && !e.months && !e.ratePct && monthlyPay > 0) { const rows = loanSchedule(l); const emi = rows.length ? rows[0].emi : 0; const room = r2(monthlyPay * LOAN.deductionCapPct / 100 - (otherDeductions || 0)); if (emi > room) e.months = 'The EMI ' + emi + ' is more than the room left under the ' + LOAN.deductionCapPct + '% deduction cap (' + Math.max(0, room) + '). Lengthen the tenure or lower the amount'; }
    return e;
  }
  const loanOutstanding = (l, asOfMonth) => { const rows = loanSchedule(l); if (l.closedEarly && l.closedEarly.month <= asOfMonth) return 0; const paid = rows.filter((r) => r.month <= asOfMonth); return paid.length ? paid[paid.length - 1].balance : r2(rows.length ? rows[rows.length - 1].balance + rows.reduce((x, r) => x + r.emi, 0) : 0); };
  const loanEmiFor = (loans, empKey, month) => r2(loans.filter((l) => l.empKey === empKey && l.status === 'Active').reduce((x, l) => { const r = loanSchedule(l).find((y) => y.month === month); return x + (r && !(l.closedEarly && l.closedEarly.month < month) ? r.emi : 0); }, 0));

  /* ======================= 3. Grades and salary bands ======================= */
  const BANDS = { IN: { currency: 'INR', rows: [['G1', 18000, 25000, 32000], ['G2', 28000, 38000, 48000], ['G3', 42000, 55000, 68000], ['G4', 60000, 80000, 100000], ['G5', 90000, 120000, 150000], ['G6', 130000, 170000, 210000], ['G7', 190000, 250000, 310000]] },
    AE: { currency: 'AED', rows: [['G1', 2500, 3500, 4500], ['G2', 4000, 5500, 7000], ['G3', 6000, 8000, 10000], ['G4', 9000, 12000, 15000], ['G5', 13000, 17000, 21000], ['G6', 19000, 25000, 31000], ['G7', 28000, 36000, 44000]] } };
  const bandOf = (country, g) => { const r = (BANDS[country] || BANDS.IN).rows.find((x) => x[0] === g); return r ? { grade: r[0], min: r[1], mid: r[2], max: r[3] } : null; };
  function placement(pay, b) { if (!b || !(pay > 0)) return null; const compa = r2(pay / b.mid * 100) / 100; const pos = r2((pay - b.min) / (b.max - b.min) * 100); return { compa: r2(compa), position: pos, status: pay < b.min ? 'Below minimum' : pay > b.max ? 'Above maximum' : pos < 25 ? 'Lower quartile' : pos < 75 ? 'Middle' : 'Upper quartile' }; }
  function revision(pay, pct, b) { const np = r2(pay * (1 + pct / 100)); const capped = b && np > b.max; return { newPay: np, increase: r2(np - pay), annualCost: r2((np - pay) * 12), exceedsMax: !!capped, placement: placement(np, b) }; }

  /* ======================= 4. Training and certificates ======================= */
  const COURSES = { AE: [['T-HSE', 'Health and safety induction', 24, true], ['T-FIRE', 'Fire safety and evacuation', 12, true], ['T-DATA', 'Data protection and confidentiality', 24, true], ['T-WPS', 'WPS and payroll compliance', 24, false], ['T-FA', 'First aid', 36, false]],
    IN: [['T-POSH', 'POSH awareness', 12, true], ['T-FIRE', 'Fire safety and evacuation', 12, true], ['T-COC', 'Code of conduct', 24, true], ['T-PFESI', 'PF, ESI and Labour Codes update', 12, false], ['T-FA', 'First aid', 36, false]] };
  const courseList = (country) => (COURSES[country] || COURSES.IN).map((c) => ({ id: c[0], name: c[1], validityMonths: c[2], mandatory: c[3] }));
  function trainingStatus(rec, course, today) { if (!rec) return { status: course.mandatory ? 'Missing' : 'Not taken', expires: null, days: null }; const exp = addMonths(rec.completedOn, course.validityMonths); const d = diffDays(today, exp); return { status: d < 0 ? 'Expired' : d <= 60 ? 'Expiring' : 'Valid', expires: exp, days: d }; }
  function trainingGaps(people, courses, records, today) { const out = []; people.forEach((p) => courses.filter((c) => c.mandatory).forEach((c) => { const rec = records.filter((r) => r.empKey === p.key && r.courseId === c.id).sort((a, b) => b.completedOn.localeCompare(a.completedOn))[0]; const s = trainingStatus(rec, c, today); if (s.status === 'Missing' || s.status === 'Expired' || s.status === 'Expiring') out.push({ empKey: p.key, name: p.name, course: c.name, status: s.status, expires: s.expires, days: s.days }); })); return out.sort((a, b) => (a.status === b.status ? 0 : a.status === 'Expired' ? -1 : b.status === 'Expired' ? 1 : a.status === 'Missing' ? -1 : 1)); }

  /* ======================= 5. Analytics ======================= */
  /* people: [{ key, name, department, joinDate, exitDate|null }] */
  function headcountAt(people, date) { return people.filter((p) => p.joinDate && p.joinDate <= date && (!p.exitDate || p.exitDate > date)).length; }
  function attrition(people, today) {
    const from = addDays(today, -365); const leavers = people.filter((p) => p.exitDate && p.exitDate > from && p.exitDate <= today).length; const joiners = people.filter((p) => p.joinDate && p.joinDate > from && p.joinDate <= today).length;
    const avg = (headcountAt(people, from) + headcountAt(people, today)) / 2; const monthly = []; for (let i = 11; i >= 0; i--) { const m = addMonths(today.slice(0, 7) + '-01', -i).slice(0, 7); monthly.push({ month: m, joiners: people.filter((p) => p.joinDate && p.joinDate.slice(0, 7) === m).length, leavers: people.filter((p) => p.exitDate && p.exitDate.slice(0, 7) === m).length, headcount: headcountAt(people, addMonths(m + '-01', 1).slice(0, 7) + '-01') }); }
    return { leavers, joiners, averageHeadcount: r2(avg), attritionPct: avg ? r2(leavers / avg * 100) : 0, monthly };
  }
  function tenureBands(people, today) { const b = { 'Under 1 year': 0, '1 to 3 years': 0, '3 to 5 years': 0, 'Over 5 years': 0 }; people.filter((p) => p.joinDate && (!p.exitDate || p.exitDate > today)).forEach((p) => { const y = diffDays(p.joinDate, today) / 365.25; b[y < 1 ? 'Under 1 year' : y < 3 ? '1 to 3 years' : y < 5 ? '3 to 5 years' : 'Over 5 years']++; }); return b; }
  const probationEnding = (people, today, probationMonths, withinDays) => people.filter((p) => p.joinDate && !p.exitDate).map((p) => ({ key: p.key, name: p.name, ends: addMonths(p.joinDate, probationMonths || 6) })).filter((x) => { const d = diffDays(today, x.ends); return d >= 0 && d <= (withinDays || 30); }).sort((a, b) => a.ends.localeCompare(b.ends));
  const byDepartment = (people) => { const m = {}; people.filter((p) => !p.exitDate).forEach((p) => { const k = p.department || 'Unassigned'; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map((k) => ({ department: k, count: m[k] })).sort((a, b) => b.count - a.count || a.department.localeCompare(b.department)); };

  const api = { ER_TYPES, ER_DECISIONS, NEEDS_APPROVAL, UAE_GROUNDS, STAGES, POLICY_REPLY_DAYS, erNew, erAdvance, erSkip, erChecks, erLetter, LOAN, loanSchedule, loanValidate, loanOutstanding, loanEmiFor, BANDS, bandOf, placement, revision, COURSES, courseList, trainingStatus, trainingGaps, headcountAt, attrition, tenureBands, probationEnding, byDepartment, addMonths, addDays, diffDays, isDate };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.HrAdv = api;
})(typeof self !== 'undefined' ? self : this);
