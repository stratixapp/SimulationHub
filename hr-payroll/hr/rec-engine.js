/* Dot Ecosystem Recruitment & Onboarding engine — pure (no DOM, no storage). Vacancy approval with headcount control, candidate pipeline with stage gates,
 * safe CV upload validation (metadata + signature, never trusts the extension alone), interviewer scorecards, offers with salary-band control and
 * approval, hiring report, onboarding case (checklist, documents, induction, policy acknowledgement, employee creation gate, probation review).
 * Money = integer minor units; scorecard maths = integers (x100); dates strict YYYY-MM-DD. Fictional practice data only. */
(function (root) {
  'use strict';
  const Org = (typeof require === 'function' && typeof module === 'object') ? require('../org/org-engine.js') : root.OrgEngine;
  const Emp = (typeof require === 'function' && typeof module === 'object') ? require('../org/emp-engine.js') : root.EmpEngine;
  const ed = Org.epochDay; const ctrl = /[\u0000-\u001f\u007f]/; const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const clone = (x) => JSON.parse(JSON.stringify(x)); const iso = (e) => new Date(e * 86400000).toISOString().slice(0, 10);
  const STAGES = ['Applied', 'Screening', 'Shortlisted', 'Interview', 'Selected', 'Offer', 'Hired', 'Rejected'];
  const FLOW = STAGES.slice(0, 7); const CRITERIA = ['Role skills', 'Problem solving', 'Communication', 'Culture fit', 'Relevant experience'];
  const RECS = ['Strong hire', 'Hire', 'No hire', 'Strong no hire']; const ROUNDS = ['Technical', 'HR', 'Final'];
  const EMP_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern']; const SOURCES = ['Referral', 'Job portal', 'Campus', 'Agency', 'Walk-in', 'Website'];
  const MAX_MINOR = 10000000000; const MIN_SELECT_AVG100 = 300; const MIN_CARDS = 2;
  const field = (o, k, label, min, max, e) => { const v = str(o[k]); if (!v) e[k] = label + ' is required'; else if (ctrl.test(v)) e[k] = label + ' contains control characters'; else if (v.length < min) e[k] = label + ' is too short'; else if (v.length > max) e[k] = label + ' is too long (max ' + max + ')'; };

  /* ---------- vacancies ---------- */
  /* ctx: { orgState, reservedOthers (openings still unfilled on other live vacancies for the same position), filled (employees in the position) } */
  function validateVacancy(v, ctx) {
    const e = {}; const s = ctx.orgState; const co = Org.get(s, 'company', v.companyId); if (!co) e.companyId = 'Choose a company';
    const p = Org.get(s, 'position', v.positionId); if (!p) e.positionId = 'Choose a position'; else if (co && p.companyId !== co.id) e.positionId = 'Position belongs to another company'; else if (p.status !== 'Active') e.positionId = 'Position is inactive';
    field(v, 'title', 'Title', 2, 80, e); if (!EMP_TYPES.includes(v.employmentType)) e.employmentType = 'Choose an employment type';
    if (!Number.isInteger(v.openings) || v.openings < 1 || v.openings > 50) e.openings = 'Openings must be a whole number 1–50';
    else if (p && !e.positionId) { const avail = p.headcount - (ctx.filled || 0) - (ctx.reservedOthers || 0); if (v.openings > avail) e.openings = 'Only ' + Math.max(0, avail) + ' unfilled approved headcount remain for this position (approved ' + p.headcount + ', filled ' + (ctx.filled || 0) + ', reserved by other vacancies ' + (ctx.reservedOthers || 0) + ')'; }
    const bad = (x) => !Number.isInteger(x) || x <= 0 || x > MAX_MINOR; if (bad(v.salaryMinMinor)) e.salaryMinMinor = 'Minimum monthly salary must be a positive amount (max 2 decimals)'; if (bad(v.salaryMaxMinor)) e.salaryMaxMinor = 'Maximum monthly salary must be a positive amount (max 2 decimals)';
    if (!e.salaryMinMinor && !e.salaryMaxMinor && v.salaryMinMinor > v.salaryMaxMinor) e.salaryMaxMinor = 'Maximum is below the minimum';
    field(v, 'justification', 'Justification', 5, 300, e); const c = ed(v.closeDate); if (c === null) e.closeDate = 'Valid closing date required'; else if (ctx.asOf && c < ed(ctx.asOf)) e.closeDate = 'Closing date is in the past'; else if (ctx.asOf && c > ed(ctx.asOf) + 365) e.closeDate = 'Closing date is more than a year ahead';
    return e;
  }
  const reserved = (vacancies, positionId, exceptId) => vacancies.filter((v) => v.positionId === positionId && v.id !== exceptId && ['Pending', 'Approved', 'Open'].includes(v.status)).reduce((n, v) => n + Math.max(0, v.openings - (v.hired || 0)), 0);

  function createVacancy(v, ctx, actor, baseLevels, at) {
    const e = validateVacancy(v, ctx); if (Object.keys(e).length) return { ok: false, errors: e }; const r = clone(v); r.title = r.title.trim(); r.justification = r.justification.trim(); r.status = 'Draft'; r.createdBy = actor; r.createdAt = at || new Date().toISOString(); r.approvals = []; r.rejection = null; r.hired = 0;
    r.requiredLevels = Number.isInteger(baseLevels) && baseLevels >= 1 && baseLevels <= 3 ? baseLevels : 1; return { ok: true, vacancy: r };
  }
  const submitVacancy = (v) => (v.status === 'Draft' ? { ok: true, vacancy: Object.assign(clone(v), { status: 'Pending' }) } : { ok: false, error: 'Only a draft can be submitted for approval' });
  const publishVacancy = (v, asOf) => (v.status !== 'Approved' ? { ok: false, error: 'Only an approved vacancy can be opened' } : ed(v.closeDate) < ed(asOf) ? { ok: false, error: 'The closing date has passed' } : { ok: true, vacancy: Object.assign(clone(v), { status: 'Open' }) });
  function closeVacancy(v, reason) { if (!['Open', 'Approved'].includes(v.status)) return { ok: false, error: 'Only an open or approved vacancy can be closed' }; if (!str(reason) || ctrl.test(reason) || reason.length > 200) return { ok: false, error: 'A closing reason is required' }; return { ok: true, vacancy: Object.assign(clone(v), { status: 'Closed', closeReason: reason.trim() }) }; }

  /* ---------- CV upload ---------- */
  const EXT = { pdf: { mime: ['application/pdf'], sig: [[0x25, 0x50, 0x44, 0x46, 0x2d]] }, docx: { mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], sig: [[0x50, 0x4b, 0x03, 0x04]] }, doc: { mime: ['application/msword'], sig: [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]] }, txt: { mime: ['text/plain'], sig: null } };
  const DANGEROUS = ['exe', 'dll', 'bat', 'cmd', 'com', 'scr', 'msi', 'js', 'mjs', 'vbs', 'ps1', 'sh', 'jar', 'html', 'htm', 'svg', 'xml', 'php', 'asp', 'aspx', 'jsp', 'lnk', 'iso', 'zip', 'rar', '7z', 'hta', 'app', 'apk'];
  const MAX_CV = 2000000;
  function safeName(name) { let n = String(name === undefined || name === null ? '' : name).replace(/^.*[\\/]/, ''); n = n.normalize ? n.normalize('NFKC') : n; n = n.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/[^A-Za-z0-9 ._()\-]/g, '_'); return n.slice(0, 100); }
  /* head: first bytes of the file as an array of numbers (up to 16 are enough). Rejects on any mismatch; never trusts the extension or the MIME alone. */
  function validateUpload(f) {
    const e = []; const raw = String(f && f.name === undefined ? '' : f && f.name); const name = safeName(raw); const parts = name.toLowerCase().split('.'); const ext = parts.length > 1 ? parts[parts.length - 1] : '';
    if (!name || name === '.' || name.startsWith('.')) e.push('The file needs a normal name'); else if (!ext) e.push('The file has no extension');
    else { if (DANGEROUS.includes(ext)) e.push('.' + ext + ' files are not accepted'); else if (!EXT[ext]) e.push('Only PDF, DOC, DOCX or TXT résumés are accepted'); if (parts.slice(1, -1).some((x) => DANGEROUS.includes(x))) e.push('The name hides a dangerous extension (double extension)'); }
    if (/[/\\]/.test(raw) && /\.\.[/\\]|[/\\]\.\./.test(raw)) e.push('The file name contains path traversal');
    if (!Number.isInteger(f && f.size) || f.size < 1) e.push('The file is empty'); else if (f.size > MAX_CV) e.push('The file is larger than ' + MAX_CV / 1000000 + ' MB');
    const spec = EXT[ext]; const head = (f && f.head) || [];
    if (spec) { if (f.type && !spec.mime.includes(String(f.type).toLowerCase())) e.push('The declared type “' + String(f.type).slice(0, 60) + '” does not match a .' + ext + ' file');
      if (spec.sig) { if (!head.length) e.push('The file content could not be checked'); else if (!spec.sig.some((s) => s.every((b, i) => head[i] === b))) e.push('The content is not a real ' + ext.toUpperCase() + ' file (signature mismatch)'); }
      else { if (head.includes(0)) e.push('The text file contains binary data'); const txt = String.fromCharCode.apply(null, head.slice(0, 16)).toLowerCase(); if (head[0] === 0x4d && head[1] === 0x5a) e.push('The content is an executable'); if (head[0] === 0x7f && head[1] === 0x45) e.push('The content is an executable'); if (/^\s*(<\s*(html|script|\?php|svg)|#!)/.test(txt)) e.push('The text file contains active content'); } }
    return { ok: e.length === 0, errors: e, safeName: name, ext, size: f && f.size };
  }

  /* ---------- candidates and stages ---------- */
  function validateCandidate(c, ctx) {
    const e = {}; field(c, 'name', 'Name', 2, 80, e); if (!/^[^\s@,;<>"']+@[^\s@,;<>"']+\.[A-Za-z]{2,}$/.test(str(c.email))) e.email = 'A valid email is required'; if (!/^\+?\d[\d ]{6,14}$/.test(str(c.phone))) e.phone = 'Phone must be 7–15 digits (optional leading +)';
    if (!SOURCES.includes(c.source)) e.source = 'Choose a source'; if (!Number.isInteger(c.experienceYears) || c.experienceYears < 0 || c.experienceYears > 50) e.experienceYears = 'Experience must be a whole number of years 0–50';
    if (!ctx.vacancy || ctx.vacancy.status !== 'Open') e.vacancyId = 'Applications are accepted only for Open vacancies';
    if (!e.email && (ctx.existing || []).some((x) => x.id !== c.id && x.vacancyId === c.vacancyId && x.email.toLowerCase() === c.email.trim().toLowerCase() && x.stage !== 'Rejected')) e.email = 'This email already has an active application for this vacancy';
    if (c.notes && (ctrl.test(c.notes.replace(/\n/g, ' ')) || c.notes.length > 500)) e.notes = 'Notes max 500 characters, no control characters'; return e;
  }
  const otherActive = (cands, c) => cands.filter((x) => x.id !== c.id && x.email.toLowerCase() === c.email.trim().toLowerCase() && x.stage !== 'Rejected' && x.vacancyId !== c.vacancyId).length;
  /* ctx: { cards (scorecards of this candidate), offer (latest offer or null), override } */
  function moveStage(c, to, ctx, actor, at) {
    const from = c.stage; if (!STAGES.includes(to)) return { ok: false, error: 'Unknown stage' }; if (from === 'Hired' || from === 'Rejected') return { ok: false, error: from + ' is final' };
    if (to === 'Rejected') { if (!str(ctx.reason) || ctrl.test(ctx.reason) || ctx.reason.length > 200) return { ok: false, error: 'A rejection reason is required' }; }
    else if (FLOW.indexOf(to) !== FLOW.indexOf(from) + 1) return { ok: false, error: 'A candidate moves one stage at a time: ' + from + ' → ' + (FLOW[FLOW.indexOf(from) + 1] || '—') };
    const warnings = [];
    if (to === 'Selected') { const agg = aggregate(ctx.cards || []); if (agg.count < MIN_CARDS || agg.overall100 < MIN_SELECT_AVG100) { if (!str(ctx.override) || ctx.override.length > 200) return { ok: false, error: 'Selection needs at least ' + MIN_CARDS + ' scorecards averaging ' + MIN_SELECT_AVG100 / 100 + '.00 or more (now ' + agg.count + ' card(s), average ' + (agg.count ? (agg.overall100 / 100).toFixed(2) : '—') + '). Give an override reason to select anyway.' }; warnings.push('Selected by override: ' + ctx.override.trim()); } }
    if (to === 'Offer' && !(ctx.offer && ['Approved', 'Sent'].includes(ctx.offer.status))) return { ok: false, error: 'An approved offer is required before the Offer stage' };
    if (to === 'Hired' && !(ctx.offer && ctx.offer.status === 'Accepted')) return { ok: false, error: 'The candidate must have accepted the offer' };
    const n = clone(c); n.stage = to; n.history = (n.history || []).concat([{ from, to, by: actor, at: at || new Date().toISOString(), note: to === 'Rejected' ? ctx.reason.trim() : (warnings[0] || '') }]); if (to === 'Rejected') n.rejectedFrom = from; return { ok: true, candidate: n, warnings };
  }
  /* back from Offer to Selected when an offer is declined/expired/withdrawn (system move, recorded) */
  function revertToSelected(c, why, actor, at) { if (c.stage !== 'Offer') return { ok: false, error: 'Only a candidate at the Offer stage can go back' }; const n = clone(c); n.stage = 'Selected'; n.history = (n.history || []).concat([{ from: 'Offer', to: 'Selected', by: actor, at: at || new Date().toISOString(), note: why }]); return { ok: true, candidate: n }; }

  /* ---------- scorecards ---------- */
  function validateScorecard(s, ctx) {
    const e = {}; if (!ROUNDS.includes(s.round)) e.round = 'Choose a round'; field(s, 'interviewer', 'Interviewer', 2, 60, e); if (ctx.candidate && !['Interview', 'Selected'].includes(ctx.candidate.stage)) e._ = 'Scorecards can be added while the candidate is at the Interview stage';
    CRITERIA.forEach((k) => { const r = (s.ratings || {})[k]; if (!Number.isInteger(r) || r < 1 || r > 5) e['ratings.' + k] = 'Rate 1–5 (whole numbers)'; }); if (!RECS.includes(s.recommendation)) e.recommendation = 'Choose a recommendation';
    if (s.comment && (ctrl.test(s.comment.replace(/\n/g, ' ')) || s.comment.length > 300)) e.comment = 'Comment max 300 characters, no control characters';
    if (!e.round && !e.interviewer && (ctx.existing || []).some((x) => (s.id === undefined || x.id !== s.id) && x.candidateId === s.candidateId && x.round === s.round && x.interviewer.trim().toLowerCase() === s.interviewer.trim().toLowerCase())) e.interviewer = 'This interviewer has already scored this round';
    const rs = s.recommendation; const sum = CRITERIA.reduce((n, k) => n + ((s.ratings || {})[k] || 0), 0); if (!Object.keys(e).some((k) => k.startsWith('ratings')) && !e.recommendation) { if ((rs === 'Strong hire' || rs === 'Hire') && sum * 20 < 250) e.recommendation = 'A hire recommendation conflicts with an average rating below 2.50'; if ((rs === 'Strong no hire' || rs === 'No hire') && sum * 20 > 400) e.recommendation = 'A no-hire recommendation conflicts with an average rating above 4.00'; }
    return e;
  }
  const cardSum = (c) => CRITERIA.reduce((n, k) => n + c.ratings[k], 0); const halfUp = (num, den) => Math.floor((2 * num + den) / (2 * den));
  /* All averages are integers x100 (4.25 → 425), rounded half up; per-card average is exact (sum*20). */
  function aggregate(cards) {
    const n = cards.length; if (!n) return { count: 0, overall100: 0, perCriterion100: {}, recs: {}, spread100: 0, disagreement: false };
    const per = {}; CRITERIA.forEach((k) => { per[k] = halfUp(cards.reduce((s, c) => s + c.ratings[k], 0) * 100, n); }); const sums = cards.map(cardSum); const total = sums.reduce((a, b) => a + b, 0); const recs = {}; cards.forEach((c) => { recs[c.recommendation] = (recs[c.recommendation] || 0) + 1; });
    const spread = (Math.max.apply(null, sums) - Math.min.apply(null, sums)) * 20; return { count: n, overall100: halfUp(total * 20, n), perCriterion100: per, recs, spread100: spread, disagreement: spread >= 200 || (!!(recs['Strong hire'] || recs.Hire) && !!(recs['No hire'] || recs['Strong no hire'])) };
  }

  /* ---------- offers ---------- */
  function validateOffer(o, ctx) {
    const e = {}; const asOf = ed(ctx.asOf); if (!ctx.candidate || ctx.candidate.stage !== 'Selected') e._ = 'An offer can be drafted only for a Selected candidate';
    if (!Number.isInteger(o.salaryMinor) || o.salaryMinor <= 0 || o.salaryMinor > MAX_MINOR) e.salaryMinor = 'Monthly salary must be a positive amount with at most 2 decimals';
    else if (ctx.vacancy && (o.salaryMinor < ctx.vacancy.salaryMinMinor || o.salaryMinor > ctx.vacancy.salaryMaxMinor) && !str(o.exceptionReason)) e.salaryMinor = 'Outside the vacancy salary band — give an exception reason to proceed (it adds an approval level)';
    const j = ed(o.joiningDate); if (j === null) e.joiningDate = 'Valid joining date required'; else if (j < asOf) e.joiningDate = 'Joining date is in the past'; else if (j > asOf + 180) e.joiningDate = 'Joining date is more than 180 days ahead';
    const x = ed(o.expiryDate); if (x === null) e.expiryDate = 'Valid expiry date required'; else if (x < asOf) e.expiryDate = 'Expiry date is in the past'; else if (j !== null && x > j) e.expiryDate = 'The offer must expire on or before the joining date';
    if (!Number.isInteger(o.probationMonths) || o.probationMonths < 0 || o.probationMonths > 6) e.probationMonths = 'Probation must be 0–6 months'; if (o.exceptionReason && (ctrl.test(o.exceptionReason) || o.exceptionReason.length > 200)) e.exceptionReason = 'Exception reason max 200 characters';
    if ((ctx.existing || []).some((y) => y.candidateId === o.candidateId && y.id !== o.id && ['Draft', 'Pending', 'Approved', 'Sent'].includes(y.status))) e._ = 'This candidate already has a live offer'; return e;
  }
  function createOffer(o, ctx, actor, baseLevels, at) {
    const e = validateOffer(o, ctx); if (Object.keys(e).length) return { ok: false, errors: e }; const r = clone(o); const outside = ctx.vacancy && (r.salaryMinor < ctx.vacancy.salaryMinMinor || r.salaryMinor > ctx.vacancy.salaryMaxMinor);
    r.status = 'Draft'; r.createdBy = actor; r.createdAt = at || new Date().toISOString(); r.approvals = []; r.rejection = null; r.outsideBand = !!outside; r.requiredLevels = Math.min(3, (Number.isInteger(baseLevels) && baseLevels >= 1 ? baseLevels : 1) + (outside ? 1 : 0)); return { ok: true, offer: r };
  }
  const submitOffer = (o) => (o.status === 'Draft' ? { ok: true, offer: Object.assign(clone(o), { status: 'Pending' }) } : { ok: false, error: 'Only a draft can be submitted' });
  const sendOffer = (o) => (o.status === 'Approved' ? { ok: true, offer: Object.assign(clone(o), { status: 'Sent' }) } : { ok: false, error: 'Only an approved offer can be sent' });
  function respondOffer(o, answer, date, asOf) {
    if (o.status !== 'Sent') return { ok: false, error: 'Only a sent offer can be answered' }; if (!['Accepted', 'Declined'].includes(answer)) return { ok: false, error: 'Answer must be Accepted or Declined' }; if (ed(date) === null) return { ok: false, error: 'Valid response date required' };
    if (ed(date) > ed(asOf)) return { ok: false, error: 'The response date is in the future' }; if (answer === 'Accepted' && ed(date) > ed(o.expiryDate)) return { ok: false, error: 'The offer expired on ' + o.expiryDate + '; it cannot be accepted' }; return { ok: true, offer: Object.assign(clone(o), { status: answer, respondedOn: date }) };
  }
  const expireOffer = (o, asOf) => (o.status === 'Sent' && ed(asOf) > ed(o.expiryDate) ? { ok: true, offer: Object.assign(clone(o), { status: 'Expired' }) } : { ok: false });
  function withdrawOffer(o, reason) { if (!['Draft', 'Pending', 'Approved', 'Sent'].includes(o.status)) return { ok: false, error: 'This offer can no longer be withdrawn' }; if (!str(reason) || ctrl.test(reason) || reason.length > 200) return { ok: false, error: 'A withdrawal reason is required' }; return { ok: true, offer: Object.assign(clone(o), { status: 'Withdrawn', withdrawReason: reason.trim() }) }; }
  /* approvals reuse the employee-engine maker-checker, which operates on status 'Pending' → 'Approved' */
  const approve = Emp.approve, reject = Emp.reject, cancel = Emp.cancel;

  /* ---------- hiring report ---------- */
  const bp = (n, d) => (d ? halfUp(n * 10000, d) : null);
  function hiringReport(cands, offers, vacancies) {
    const reached = {}; STAGES.slice(0, 7).forEach((s) => { reached[s] = 0; }); cands.forEach((c) => { const seen = new Set(['Applied']); (c.history || []).forEach((h) => { seen.add(h.from); seen.add(h.to); }); seen.add(c.stage); FLOW.forEach((s) => { if (seen.has(s)) reached[s]++; }); });
    const conv = {}; for (let i = 1; i < FLOW.length; i++) conv[FLOW[i - 1] + '→' + FLOW[i]] = bp(reached[FLOW[i]], reached[FLOW[i - 1]]);
    const days = cands.filter((c) => c.stage === 'Hired').map((c) => { const h = (c.history || []).find((x) => x.to === 'Hired'); return h ? ed(h.at.slice(0, 10)) - ed(c.appliedOn) : null; }).filter((x) => x !== null).sort((a, b) => a - b);
    const med = days.length ? (days.length % 2 ? days[(days.length - 1) / 2] : halfUp(days[days.length / 2 - 1] + days[days.length / 2], 2)) : null; const answered = offers.filter((o) => ['Accepted', 'Declined', 'Expired'].includes(o.status));
    const src = {}; cands.forEach((c) => { src[c.source] = (src[c.source] || 0) + 1; }); const stages = {}; STAGES.forEach((s) => { stages[s] = cands.filter((c) => c.stage === s).length; });
    return { total: cands.length, stages, reached, conversionBp: conv, hired: stages.Hired, timeToHireAvg: days.length ? halfUp(days.reduce((a, b) => a + b, 0), days.length) : null, timeToHireMedian: med, offersAnswered: answered.length, offerAcceptanceBp: bp(offers.filter((o) => o.status === 'Accepted').length, answered.length), sources: src, vacancies: vacancies.map((v) => ({ id: v.id, openings: v.openings, hired: cands.filter((c) => c.vacancyId === v.id && c.stage === 'Hired').length })) };
  }

  /* ---------- onboarding ---------- */
  const CHECKLIST = [['offer-signed', 'Signed offer / contract received', true], ['id-verified', 'Identity documents verified', true], ['bank-form', 'Bank details form received', true], ['it-assets', 'Laptop, email and access provisioned', false], ['workstation', 'Workstation / locker assigned', false], ['buddy', 'Buddy / mentor assigned', false], ['emergency', 'Emergency contact recorded', true]];
  const MANDATORY_DOCS = { IN: ['Photo ID (reference only)', 'Signed offer letter', 'Bank details form'], AE: ['Passport copy', 'Signed employment contract', 'Bank details form'] };
  function addMonths(date, n) { const e = ed(date); if (e === null) return null; const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7)) - 1, d = Number(date.slice(8, 10)); const t = y * 12 + m + n; const ny = Math.floor(t / 12), nm = t % 12; const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate(); return ny + '-' + String(nm + 1).padStart(2, '0') + '-' + String(Math.min(d, last)).padStart(2, '0'); }
  function buildCase(o) {
    const c = { candidateId: o.candidateId, companyId: o.companyId, country: o.country, name: o.name, title: o.title, joiningDate: o.joiningDate, salaryMinor: o.salaryMinor, probationMonths: o.probationMonths, status: 'In progress', employeeId: null,
      checklist: CHECKLIST.map(([key, label, mandatory]) => ({ key, label, mandatory, status: 'Pending' })), docs: {}, induction: [], policies: (o.policies || []).map((p) => ({ id: p.id, title: p.title, version: p.version, ack: null })),
      probation: o.probationMonths > 0 ? { dueDate: addMonths(o.joiningDate, o.probationMonths), months: o.probationMonths, status: 'Scheduled', outcome: null, history: [] } : { dueDate: null, months: 0, status: 'Not applicable', outcome: null, history: [] } }; return c;
  }
  function setChecklist(c, key, status, user, reason, at) {
    const i = c.checklist.findIndex((x) => x.key === key); if (i < 0) return { ok: false, error: 'Unknown checklist item' }; if (!['Pending', 'Done', 'Waived'].includes(status)) return { ok: false, error: 'Invalid status' }; const it = c.checklist[i];
    if (status === 'Waived' && it.mandatory) return { ok: false, error: 'A mandatory item cannot be waived' }; if (status === 'Waived' && (!str(reason) || reason.length > 200)) return { ok: false, error: 'A waiver needs a reason' };
    const n = clone(c); n.checklist[i] = Object.assign({}, it, { status, by: user, at: at || new Date().toISOString(), reason: status === 'Waived' ? reason.trim() : '' }); return { ok: true, case: n };
  }
  function validateInduction(t, c) {
    const e = {}; field(t, 'title', 'Title', 2, 80, e); field(t, 'trainer', 'Trainer', 2, 60, e); const d = ed(t.dueDate), j = ed(c.joiningDate); if (d === null) e.dueDate = 'Valid due date required'; else if (d < j) e.dueDate = 'Due date is before the joining date'; else if (d > j + 90) e.dueDate = 'Induction items are due within 90 days of joining';
    if (!e.title && c.induction.some((x) => x.id !== t.id && x.title.trim().toLowerCase() === t.title.trim().toLowerCase())) e.title = 'This item is already assigned'; return e;
  }
  const inductionStatus = (t, asOf) => (t.completedOn ? 'Completed' : ed(asOf) > ed(t.dueDate) ? 'Overdue' : 'Assigned');
  function acknowledge(c, policyId, version, user, at) {
    const i = c.policies.findIndex((p) => p.id === policyId); if (i < 0) return { ok: false, error: 'Unknown policy' }; if (c.policies[i].version !== version) return { ok: false, error: 'The policy changed to version ' + c.policies[i].version + '; acknowledge the current version' };
    const n = clone(c); n.policies[i].ack = { by: user, at: at || new Date().toISOString(), version }; return { ok: true, case: n };
  }
  /* The employee record may be created only when the mandatory checklist and mandatory documents are complete. */
  function canCreateEmployee(c, asOf) {
    const b = []; if (c.employeeId) return { ok: false, blockers: ['An employee record already exists (' + c.employeeId + ')'] };
    c.checklist.filter((x) => x.mandatory && x.status !== 'Done').forEach((x) => b.push('Checklist: ' + x.label));
    const sum = Emp.docSummary(c.country, c.docs, asOf); (MANDATORY_DOCS[c.country] || []).forEach((t) => { const r = sum.rows.find((x) => x.type === t); if (!r || r.status !== 'Verified') b.push('Document not verified: ' + t); else if (r.expired) b.push('Document expired: ' + t); });
    if (ed(c.joiningDate) > ed(asOf) + 14) b.push('Joining date is more than 14 days away'); return { ok: b.length === 0, blockers: b };
  }
  /* decision ∈ Confirmed | Extended | Not confirmed. Review window opens 14 days before the due date. */
  function reviewProbation(c, d, user, asOf, at) {
    const p = c.probation; if (!p.dueDate) return { ok: false, error: 'This employee has no probation period' }; if (['Confirmed', 'Not confirmed'].includes(p.status)) return { ok: false, error: 'The probation review is already closed (' + p.status + ')' };
    if (!c.employeeId) return { ok: false, error: 'Create the employee record first' }; if (ed(asOf) < ed(p.dueDate) - 14) return { ok: false, error: 'The review opens on ' + iso(ed(p.dueDate) - 14) };
    if (!['Confirmed', 'Extended', 'Not confirmed'].includes(d.outcome)) return { ok: false, error: 'Choose an outcome' }; if (!str(d.notes) || ctrl.test(d.notes.replace(/\n/g, ' ')) || d.notes.length > 300) return { ok: false, error: 'Review notes are required (max 300 characters)' };
    const n = clone(c); const h = { outcome: d.outcome, by: user, at: at || new Date().toISOString(), notes: d.notes.trim(), dueDate: p.dueDate };
    if (d.outcome === 'Extended') { if (!Number.isInteger(d.extendMonths) || d.extendMonths < 1 || d.extendMonths > 3) return { ok: false, error: 'Extend by 1–3 months' }; const total = p.months + d.extendMonths; if (total > 6) return { ok: false, error: 'Total probation cannot exceed 6 months (now ' + p.months + ')' }; n.probation.months = total; n.probation.dueDate = addMonths(c.joiningDate, total); n.probation.status = 'Extended'; h.extendedTo = n.probation.dueDate; }
    else { n.probation.status = d.outcome; n.probation.outcome = d.outcome; if (d.outcome === 'Confirmed') n.probation.confirmedOn = asOf; }
    n.probation.history = (n.probation.history || []).concat([h]); return { ok: true, case: n };
  }

  const api = { STAGES, FLOW, CRITERIA, RECS, ROUNDS, EMP_TYPES, SOURCES, CHECKLIST, MANDATORY_DOCS, MIN_SELECT_AVG100, MIN_CARDS, MAX_CV, validateVacancy, reserved, safeName, validateUpload, validateCandidate, otherActive, moveStage, revertToSelected, validateScorecard, aggregate, validateOffer, createOffer, submitOffer, sendOffer, respondOffer, expireOffer, withdrawOffer, approve, reject, cancel, hiringReport, addMonths, buildCase, setChecklist, validateInduction, inductionStatus, acknowledge, canCreateEmployee, reviewProbation, createVacancy, submitVacancy, publishVacancy, closeVacancy };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.RecEngine = api;
})(typeof self !== 'undefined' ? self : this);
