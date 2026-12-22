/* Dot Ecosystem Performance engine — pure (no DOM, no storage). Review cycles, KPI/KRA goals with weights, appraisal state machine (goals → approval →
 * self-appraisal → manager review → HR sign-off), weighted rating in integers, calibration gap, performance improvement plans (PIP), skills matrix.
 * Training logic: rating bands and thresholds are company configuration, not statutory. Ratings are integers 1–5; the overall rating is x100.
 * Fictional practice data only. Courses, quizzes and training completion are intentionally out of scope. */
(function (root) {
  'use strict';
  const Org = (typeof require === 'function' && typeof module === 'object') ? require('../org/org-engine.js') : root.OrgEngine;
  const ed = Org.epochDay; const ctrl = /[\u0000-\u001f\u007f]/; const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const clone = (x) => JSON.parse(JSON.stringify(x)); const iso = (e) => new Date(e * 86400000).toISOString().slice(0, 10);
  const BANDS = [[450, 'Outstanding'], [350, 'Exceeds expectations'], [250, 'Meets expectations'], [150, 'Needs improvement'], [0, 'Unsatisfactory']];
  const STATES = ['Goals draft', 'Goals submitted', 'Goals approved', 'Self-appraisal submitted', 'Manager reviewed', 'Finalised'];
  const SKILL_CATS = ['Technical', 'Functional', 'Behavioural', 'Compliance']; const LEVELS = ['None', 'Basic', 'Working', 'Advanced', 'Expert'];
  const halfUp = (n, d) => Math.floor((2 * n + d) / (2 * d));
  const txt = (o, k, label, min, max, e) => { const v = str(o[k]); if (!v) e[k] = label + ' is required'; else if (ctrl.test(v.replace(/\n/g, ' '))) e[k] = label + ' contains control characters'; else if (v.length < min) e[k] = label + ' is too short (min ' + min + ')'; else if (v.length > max) e[k] = label + ' is too long (max ' + max + ')'; };

  /* ---------- cycles ---------- */
  function validateCycle(c, existing) {
    const e = {}; txt(c, 'name', 'Name', 3, 60, e); if (!e.name && (existing || []).some((x) => x.id !== c.id && x.companyId === c.companyId && x.name.trim().toLowerCase() === c.name.trim().toLowerCase())) e.name = 'A cycle with this name already exists';
    const a = ed(c.periodStart), b = ed(c.periodEnd); if (a === null) e.periodStart = 'Valid start date required'; if (b === null) e.periodEnd = 'Valid end date required'; if (a !== null && b !== null) { if (b <= a) e.periodEnd = 'The period must end after it starts'; else if (b - a > 366) e.periodEnd = 'A cycle cannot be longer than a year'; }
    const s = ed(c.selfDue), m = ed(c.managerDue); if (s === null) e.selfDue = 'Valid self-appraisal due date required'; else if (a !== null && s < a) e.selfDue = 'Self-appraisal cannot be due before the period starts'; if (m === null) e.managerDue = 'Valid manager-review due date required'; else if (s !== null && m <= s) e.managerDue = 'The manager review must be due after the self-appraisal';
    if (!['Draft', 'Open', 'Closed'].includes(c.status)) e.status = 'Invalid status'; return e;
  }
  /* ---------- goals ---------- */
  function validateGoal(g, ctx) {
    const e = {}; if (!['KPI', 'KRA'].includes(g.kind)) e.kind = 'Choose KPI or KRA'; txt(g, 'title', 'Title', 3, 100, e); if (g.description) { if (ctrl.test(g.description.replace(/\n/g, ' ')) || g.description.length > 300) e.description = 'Description max 300 characters'; }
    if (!Number.isInteger(g.weight) || g.weight < 5 || g.weight > 100) e.weight = 'Weight must be a whole number 5–100'; if (g.kind === 'KPI') { if (!Number.isInteger(g.target) || g.target <= 0 || g.target > 1000000000) e.target = 'Target must be a positive whole number'; txt(g, 'unit', 'Unit', 1, 20, e); }
    const others = (ctx.existing || []).filter((x) => x.id !== g.id); if (others.length >= 10) e._ = 'At most 10 goals per employee per cycle'; if (!e.weight) { const total = others.reduce((n, x) => n + x.weight, 0) + g.weight; if (total > 100) e.weight = 'Weights would total ' + total + '% (the maximum is 100%)'; }
    if (!e.title && others.some((x) => x.title.trim().toLowerCase() === g.title.trim().toLowerCase())) e.title = 'This goal already exists for the cycle'; return e;
  }
  const weightTotal = (goals) => goals.reduce((n, g) => n + g.weight, 0);
  const goalsReady = (goals) => (!goals.length ? { ok: false, error: 'Add at least one goal' } : weightTotal(goals) !== 100 ? { ok: false, error: 'Goal weights total ' + weightTotal(goals) + '%; they must total exactly 100%' } : { ok: true });
  /* KPI achievement in basis points (actual / target), half-up, capped at 200%. */
  const achievementBp = (target, actual) => (!Number.isInteger(target) || target <= 0 || !Number.isInteger(actual) || actual < 0 ? null : Math.min(20000, halfUp(actual * 10000, target)));
  function validateRating(r, goal) {
    const e = {}; if (!Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5) e.rating = 'Rate 1–5 (whole numbers)'; txt(r, 'comment', 'Comment', 5, 300, e);
    if (goal && goal.kind === 'KPI' && r.actual !== undefined && r.actual !== '' && r.actual !== null && (!Number.isInteger(r.actual) || r.actual < 0 || r.actual > 1000000000)) e.actual = 'Actual must be a whole number ≥ 0'; return e;
  }
  /* overall rating x100 = Σ weight × rating (weights total 100, so no division and no rounding). */
  function overall100(goals, ratings) { if (goalsReady(goals).ok === false) return null; let t = 0; for (const g of goals) { const r = ratings[g.id]; if (!Number.isInteger(r) || r < 1 || r > 5) return null; t += g.weight * r; } return t; }
  const band = (o) => (o === null ? null : BANDS.find((b) => o >= b[0])[1]);
  const calibrationGap100 = (a, b) => (a === null || b === null ? null : Math.abs(a - b));
  /* Appraisal progression. ctx: { goals, selfRatings, mgrRatings, actor, employee, reviewer } */
  function canAdvance(state, to, ctx) {
    const i = STATES.indexOf(state), j = STATES.indexOf(to); if (i < 0 || j < 0 || j !== i + 1) return { ok: false, error: 'The next step after “' + state + '” is “' + (STATES[i + 1] || '—') + '”' };
    const goals = ctx.goals || []; const all = (m) => goals.length > 0 && goals.every((g) => m && Number.isInteger(m[g.id]));
    if (to === 'Goals submitted') { const r = goalsReady(goals); if (!r.ok) return r; }
    if (to === 'Goals approved') { if (ctx.actor === ctx.employee) return { ok: false, error: 'You cannot approve your own goals' }; }
    if (to === 'Self-appraisal submitted') { if (ctx.actor !== ctx.employee) return { ok: false, error: 'Only the employee submits the self-appraisal' }; if (!all(ctx.selfRatings)) return { ok: false, error: 'Rate every goal before submitting' }; }
    if (to === 'Manager reviewed') { if (ctx.actor === ctx.employee) return { ok: false, error: 'You cannot review yourself' }; if (!all(ctx.mgrRatings)) return { ok: false, error: 'Rate every goal before completing the review' }; }
    if (to === 'Finalised') { if (ctx.actor === ctx.employee) return { ok: false, error: 'You cannot sign off your own appraisal' }; if (ctx.actor === ctx.reviewer) return { ok: false, error: 'Maker-checker: the manager who reviewed cannot also sign off' }; }
    return { ok: true };
  }
  function summary(goals, selfRatings, mgrRatings) { const s = overall100(goals, selfRatings || {}), m = overall100(goals, mgrRatings || {}); return { self100: s, manager100: m, selfBand: band(s), managerBand: band(m), gap100: calibrationGap100(s, m), discuss: calibrationGap100(s, m) !== null && calibrationGap100(s, m) >= 100 }; }

  /* ---------- PIP ---------- */
  function validatePip(p, ctx) {
    const e = {}; txt(p, 'reason', 'Reason', 10, 300, e); const a = ed(p.startDate), b = ed(p.endDate), asOf = ed(ctx.asOf); if (a === null) e.startDate = 'Valid start date required'; else if (a < asOf - 7) e.startDate = 'A PIP cannot start more than 7 days in the past';
    if (b === null) e.endDate = 'Valid end date required'; else if (a !== null && (b - a < 30 || b - a > 90)) e.endDate = 'A PIP lasts 30–90 days';
    const o = p.objectives || []; if (!o.length || o.length > 5) e.objectives = 'Add 1–5 objectives'; else for (let i = 0; i < o.length; i++) { const x = o[i]; if (!str(x.text) || ctrl.test(x.text) || x.text.length < 5 || x.text.length > 200) { e.objectives = 'Objective ' + (i + 1) + ': 5–200 characters'; break; } const d = ed(x.dueDate); if (d === null || (a !== null && d < a) || (b !== null && d > b)) { e.objectives = 'Objective ' + (i + 1) + ': due date must fall inside the PIP period'; break; } }
    if ((ctx.existing || []).some((x) => x.empKey === p.empKey && x.id !== p.id && ['Pending', 'Active', 'Extended'].includes(x.status))) e._ = 'This employee already has an open PIP'; return e;
  }
  function pipOutcome(p, outcome, note, user, asOf) {
    if (!['Active', 'Extended'].includes(p.status)) return { ok: false, error: 'Only an active PIP can be closed' }; if (!['Successful', 'Not successful'].includes(outcome)) return { ok: false, error: 'Choose an outcome' };
    if (!str(note) || ctrl.test(note) || note.length < 10 || note.length > 300) return { ok: false, error: 'An outcome note of 10–300 characters is required' }; if (ed(asOf) < ed(p.startDate)) return { ok: false, error: 'The PIP has not started' };
    if (user === p.createdBy) return { ok: false, error: 'Maker-checker: the person who created the PIP cannot close it' }; if (user === p.empUser) return { ok: false, error: 'The employee cannot close their own PIP' };
    const n = clone(p); n.status = outcome; n.outcome = { by: user, at: asOf, note: note.trim() }; return { ok: true, pip: n };
  }
  function pipExtend(p, days, user) { if (p.status !== 'Active') return { ok: false, error: p.status === 'Extended' ? 'A PIP can be extended only once' : 'Only an active PIP can be extended' }; if (!Number.isInteger(days) || days < 7 || days > 30) return { ok: false, error: 'Extend by 7–30 days' }; if (user === p.createdBy) return { ok: false, error: 'Maker-checker: the person who created the PIP cannot extend it' }; const n = clone(p); n.endDate = iso(ed(p.endDate) + days); n.status = 'Extended'; n.extendedBy = user; return { ok: true, pip: n }; }

  /* ---------- skills matrix ---------- */
  const validateSkill = (s, existing) => { const e = {}; txt(s, 'name', 'Skill name', 2, 40, e); if (!SKILL_CATS.includes(s.category)) e.category = 'Choose a category'; if (!e.name && (existing || []).some((x) => x.id !== s.id && x.name.trim().toLowerCase() === s.name.trim().toLowerCase())) e.name = 'This skill already exists'; return e; };
  const validateLevel = (l) => (Number.isInteger(l) && l >= 0 && l <= 4 ? {} : { level: 'Level must be 0–4 (' + LEVELS.join(', ') + ')' });
  /* requirements: { skillId: requiredLevel } for the employee's position; ratings: { skillId: level }. A skill without a rating is "unrated", not "gap". */
  function gaps(requirements, ratings) { const out = []; Object.keys(requirements || {}).forEach((k) => { const need = requirements[k]; const has = (ratings || {})[k]; out.push({ skillId: k, required: need, current: has === undefined ? null : has, status: has === undefined ? 'Unrated' : has >= need ? 'Met' : 'Gap', shortfall: has === undefined ? null : Math.max(0, need - has) }); }); return out; }
  const gapSummary = (g) => ({ required: g.length, met: g.filter((x) => x.status === 'Met').length, gap: g.filter((x) => x.status === 'Gap').length, unrated: g.filter((x) => x.status === 'Unrated').length, shortfallTotal: g.reduce((n, x) => n + (x.shortfall || 0), 0) });

  const api = { BANDS, STATES, SKILL_CATS, LEVELS, validateCycle, validateGoal, weightTotal, goalsReady, achievementBp, validateRating, overall100, band, calibrationGap100, canAdvance, summary, validatePip, pipOutcome, pipExtend, validateSkill, validateLevel, gaps, gapSummary };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.PerfEngine = api;
})(typeof self !== 'undefined' ? self : this);
