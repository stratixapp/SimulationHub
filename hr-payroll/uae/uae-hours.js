/* Dot Ecosystem UAE workspace — working-hours helpers (Step 2). Pure functions; no DOM, no storage.
 * Sources: Cabinet Resolution No. 1 of 2022, Art. 15 (read in full on the UAE Legislation portal, 2026-11-01):
 *   15(2) normal hours reduced by two hours in Ramadan; 15(3) extra hours <= 2/day and total <= 144 hours per 3 weeks;
 *   15(4) categories excluded from the maximum-hours provisions. Midday break: MOHRE announcements (Ministerial Resolution 44/2022 text NOT read).
 * Ramadan dates are NEVER hard-coded: they depend on moon sighting and are entered by HR from the official announcement. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const Rules = req ? require('./uae-rules.js') : root.UaeRules;
  const D = Engine.D, DAYMS = 86400000;
  const dn = (s) => Math.round(D.parse(s) / DAYMS);
  const params = () => Rules.getRule('UAE-HOURS-2022').params;
  const HOURS_CATEGORIES = { standard: 'Standard (maximum-hours rules apply)', board: 'Chairman / board member', supervisory: 'Supervisory post with employer capacity',
    maritime: 'Maritime crew / worker employed at sea', shift: 'Successive shifts or rounds (average ≤ 56 h/week)', preparatory: 'Preparatory / supplementary activity outside general hours' };
  const isExempt = (cat) => !!cat && cat !== 'standard' && HOURS_CATEGORIES[cat] !== undefined;
  const toMin = (t) => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return null; const h = +m[1], mi = +m[2]; return (h > 23 || mi > 59) ? null : h * 60 + mi; };
  const fmt = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  const lenMin = (s, e) => { const a = toMin(s), b = toMin(e); if (a === null || b === null || a === b) return null; return ((b - a) + 1440) % 1440; };

  /* "2027-02-08 to 2027-03-09" per line; also accepts "..", "–", "→" or a comma as separator */
  function parsePeriodsText(text) {
    const periods = [], errors = [];
    String(text || '').split(/\n|;/).map(l => l.trim()).filter(Boolean).forEach((l, i) => {
      const m = /^(\d{4}-\d{2}-\d{2})\s*(?:to|\.\.|–|—|→|,)\s*(\d{4}-\d{2}-\d{2})$/i.exec(l);
      if (!m) { errors.push('Line ' + (i + 1) + ': use "YYYY-MM-DD to YYYY-MM-DD"'); return; } periods.push({ from: m[1], to: m[2] }); });
    return { periods, errors };
  }
  const periodsText = (periods) => (periods || []).map(p => p.from + ' to ' + p.to).join('\n');
  function validatePeriods(periods) {
    const errs = []; if (!Array.isArray(periods)) return ['Ramadan periods must be a list'];
    const ok = [];
    periods.forEach((p, i) => { const a = D.parse(p && p.from), b = D.parse(p && p.to);
      if (a === null || b === null) { errs.push('Period ' + (i + 1) + ': invalid date'); return; }
      if (b < a) { errs.push('Period ' + (i + 1) + ': end is before start'); return; }
      const len = dn(p.to) - dn(p.from) + 1; if (len !== 29 && len !== 30) errs.push('Period ' + (i + 1) + ': Ramadan lasts 29 or 30 days, this has ' + len + ' — copy the dates from the official announcement');
      ok.push(p); });
    const s = ok.slice().sort((x, y) => x.from.localeCompare(y.from)); for (let i = 1; i < s.length; i++) if (s[i].from <= s[i - 1].to) errs.push('Ramadan periods overlap: ' + s[i - 1].from + ' and ' + s[i].from);
    return errs;
  }
  const isRamadan = (date, periods) => (periods || []).some(p => date >= p.from && date <= p.to);
  function normalHoursOn(date, cfg) { const n = (cfg && cfg.normalHoursPerDay) || 8; return isRamadan(date, cfg && cfg.ramadanPeriods) ? Math.max(0, n - params().ramadanReductionHours) : n; }

  /* Overtime derived from hours actually worked on a day. Assumes no unpaid break inside the span; adjust the start time if there is one. */
  function deriveOvertime(inp) { // {date, shiftStart:'HH:MM', hoursWorked, cfg}
    const steps = []; const fail = (code, msg) => ({ ok: false, code, error: msg, steps });
    if (D.parse(inp.date) === null) return fail('INVALID_DATE', 'Valid date required');
    const s = toMin(inp.shiftStart); if (s === null) return fail('INVALID_TIME', 'Shift start must be HH:MM');
    const hw = Number(inp.hoursWorked); if (!(hw > 0 && hw <= 24)) return fail('INVALID_HOURS', 'Hours worked must be between 0 and 24');
    const normal = normalHoursOn(inp.date, inp.cfg), ram = isRamadan(inp.date, inp.cfg && inp.cfg.ramadanPeriods);
    steps.push('Normal hours on ' + inp.date + ' = ' + normal + 'h' + (ram ? ' (Ramadan: ' + ((inp.cfg && inp.cfg.normalHoursPerDay) || 8) + 'h − ' + params().ramadanReductionHours + 'h, Cabinet Res. 1/2022 Art. 15(2))' : ''));
    const ot = Math.round((hw - normal) * 60); if (ot <= 0) { steps.push('Hours worked ' + hw + 'h ≤ normal ' + normal + 'h → no overtime'); return { ok: true, otMinutes: 0, normalHours: normal, ramadan: ram, steps }; }
    const start = s + Math.round(normal * 60), end = start + ot; if (end > 1440) return fail('OT_CROSSES_MIDNIGHT', 'Derived overtime runs past midnight (' + fmt(start % 1440) + '–' + fmt(end % 1440) + '); enter the entry manually');
    steps.push('Overtime = ' + hw + 'h − ' + normal + 'h = ' + (ot / 60) + 'h, from ' + fmt(start) + ' to ' + fmt(end));
    return { ok: true, otMinutes: ot, normalHours: normal, ramadan: ram, start: fmt(start), end: fmt(end % 1440 === 0 && end === 1440 ? 0 : end), steps };
  }

  /* Total working hours (scheduled normal hours + overtime) in any 21-day window; limit 144 (Art. 15(3)). The scheduled-hours figure is an
   * APPROXIMATION: days/week x normal hours x 3, less the Ramadan reduction pro-rated by days/week / 7. */
  function threeWeekHours(entries, cfg) { // entries: [{date,start,end}]
    const p = params(), sdw = (cfg && cfg.scheduledDaysPerWeek) || 5, nh = (cfg && cfg.normalHoursPerDay) || 8; const W = p.windowDays;
    const list = (entries || []).filter(e => D.parse(e.date) !== null && lenMin(e.start, e.end) !== null).map(e => ({ d: dn(e.date), h: lenMin(e.start, e.end) / 60, date: e.date }));
    if (!list.length) return { ok: true, max: null, exceeded: false, steps: ['No overtime entries'] };
    const anchors = new Set(); list.forEach(e => { anchors.add(e.d); anchors.add(e.d - (W - 1)); });
    let best = null;
    anchors.forEach(a => { const to = a + W - 1; const inW = list.filter(e => e.d >= a && e.d <= to); if (!inW.length) return; const otH = inW.reduce((x, e) => x + e.h, 0);
      let ramDays = 0; for (let d = a; d <= to; d++) { const iso = new Date(d * DAYMS).toISOString().slice(0, 10); if (isRamadan(iso, cfg && cfg.ramadanPeriods)) ramDays++; }
      const sched = W / 7 * sdw * nh - ramDays * (sdw / 7) * p.ramadanReductionHours; const total = sched + otH;
      if (!best || total > best.total) best = { total, sched, otH, ramDays, from: new Date(a * DAYMS).toISOString().slice(0, 10), to: new Date(to * DAYMS).toISOString().slice(0, 10) }; });
    const r = (x) => Math.round(x * 100) / 100;
    return { ok: true, max: r(best.total), scheduled: r(best.sched), overtime: r(best.otH), ramadanDays: best.ramDays, window: best.from + ' → ' + best.to, limit: p.maxHoursPer3Weeks, exceeded: best.total > p.maxHoursPer3Weeks + 1e-9,
      steps: ['Window ' + best.from + ' → ' + best.to + ': scheduled ≈ ' + r(best.sched) + 'h (' + sdw + ' days/week × ' + nh + 'h × 3 weeks' + (best.ramDays ? ', less Ramadan reduction' : '') + ') + overtime ' + r(best.otH) + 'h = ' + r(best.total) + 'h vs limit ' + p.maxHoursPer3Weeks + 'h'] };
  }

  /* Minutes of an overtime entry that fall inside the midday-break window on a date inside the break season. */
  function middayOverlap(date, start, end) {
    const p = params(); if (D.parse(date) === null) return 0; const md = date.slice(5); if (md < p.middayFrom || md > p.middayTo) return 0;
    const s = toMin(start), L = lenMin(start, end); if (s === null || L === null) return 0; const a = toMin(p.middayStart), b = toMin(p.middayEnd);
    return Math.max(0, Math.min(s + L, b) - Math.max(s, a));
  }
  const api = { HOURS_CATEGORIES, isExempt, toMin, fmt, lenMin, parsePeriodsText, periodsText, validatePeriods, isRamadan, normalHoursOn, deriveOvertime, threeWeekHours, middayOverlap, params };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeHours = api;
})(typeof window !== 'undefined' ? window : globalThis);
