/* Dot Ecosystem EPFO ECR 2.0 file builder (P11). Pure, no DOM, no storage. Money in, whole rupees out.
 * Format source (PRIMARY, read 2026-11-21): EPFO "Introduction - Electronic Challan cum Return Version II" (epfindia.gov.in,
 * Introduction_ECR2.0.pdf): monthly file = one line per member, 11 fields, separator #~#; arrear file = 8 fields.
 * TRAINING output: the real portal also checks the UAN against the establishment, joining/exit dates and names, which cannot be simulated. */
(function (root) {
  'use strict';
  const Rules = (typeof require === 'function' && typeof module === 'object') ? require('./in-rules.js') : root.InRules;
  const SEP = '#~#', DISCLAIMER = 'TRAINING file in the EPFO ECR 2.0 layout. The portal performs further checks (UAN linked to the establishment, joining/exit dates). Not for upload.';
  const MONTHLY_FIELDS = ['UAN', 'MEMBER_NAME', 'GROSS_WAGES', 'EPF_WAGES', 'EPS_WAGES', 'EDLI_WAGES', 'EPF_CONTRI_REMITTED', 'EPS_CONTRI_REMITTED', 'EPF_EPS_DIFF_REMITTED', 'NCP_DAYS', 'REFUND_OF_ADVANCES'];
  const ARREAR_FIELDS = ['UAN', 'MEMBER_NAME', 'ARREAR_EPF_WAGES', 'ARREAR_EPS_WAGES', 'ARREAR_EDLI_WAGES', 'ARREAR_EPF_EE_SHARE', 'ARREAR_EPF_ER_SHARE', 'ARREAR_EPS_SHARE'];
  const isInt = Number.isInteger;
  const halfUp = (num, den) => Math.floor((2 * num + den) / (2 * den));

  // paise -> whole rupees (the file allows no decimals); rounding is reported, never silent
  function rupees(paise, label, warnings) {
    if (!isInt(paise) || paise < 0) return null;
    if (paise % 100 !== 0) warnings.push(label + ' ' + (paise / 100).toFixed(2) + ' rounded to whole rupees');
    return halfUp(paise, 100);
  }
  function cleanName(name, warnings) {
    const raw = String(name || '').trim(), cleaned = raw.replace(/[^A-Za-z .]/g, '').replace(/\s+/g, ' ').trim().slice(0, 85);
    if (cleaned !== raw) warnings.push('name written as "' + cleaned + '" (letters, spaces and . only, 85 characters at most - from the older EPFO file-structure note)');
    return cleaned;
  }

  /* NCP days (non-contributory period): whole days on which no wages were earned. A day with wages for half of it is not an NCP day, so half days are dropped
   * (rounded DOWN), and the count never goes above the days of the month. The ECR file accepts whole numbers only. */
  function ncpFromLopDays(lopDays, daysInMonth) {
    const d = (lopDays === undefined || lopDays === null || lopDays === '') ? 0 : Number(lopDays), cap = daysInMonth === undefined ? 31 : daysInMonth;
    if (!isFinite(d) || d < 0 || !Number.isInteger(cap) || cap < 28 || cap > 31) throw new Error('LOP days must be zero or more and the days of the month 28 to 31');
    return Math.min(Math.floor(d), cap);
  }

  /* rows: [{id, uan, name, grossPaise, epfWagesPaise, epsWagesPaise, edliWagesPaise, eePaise, epsPaise, erPaise, ncpDays, refundPaise}] */
  function monthly(rows, opts) {
    const o = Object.assign({ daysInMonth: 30, month: null }, opts), ceil = Rules.pfCeilingForMonth(o.month), P = Rules.rule('IN-PF').params;
    const lines = [], included = [], errors = [], seen = new Set(); let tot = { gross: 0, epf: 0, eps: 0, edli: 0, ee: 0, epsC: 0, er: 0, ncp: 0 };
    (rows || []).forEach((r, i) => {
      const who = (r.name || r.id || 'row ' + (i + 1)), bad = (field, msg) => errors.push({ id: r.id, name: who, field, message: msg }), warnings = [];
      if (!/^\d{12}$/.test(String(r.uan || ''))) { bad('UAN', r.uan ? 'UAN must be exactly 12 digits' : 'No UAN on the employee record'); return; }
      if (seen.has(r.uan)) { bad('UAN', 'UAN appears more than once in the file (an older EPFO note says a UAN may appear once per file)'); return; }
      const v = { gross: rupees(r.grossPaise, 'Gross wages', warnings), epf: rupees(r.epfWagesPaise, 'EPF wages', warnings), eps: rupees(r.epsWagesPaise, 'EPS wages', warnings), edli: rupees(r.edliWagesPaise, 'EDLI wages', warnings),
        ee: rupees(r.eePaise, 'EPF contribution', warnings), epsC: rupees(r.epsPaise, 'EPS contribution', warnings), er: rupees(r.erPaise, 'Employer EPF share', warnings), refund: rupees(r.refundPaise || 0, 'Refund of advances', warnings) };
      for (const k of Object.keys(v)) if (v[k] === null) { bad(k, 'must be a non-negative amount'); return; }
      const ncp = r.ncpDays === undefined ? 0 : r.ncpDays, ceilR = ceil / 100; let fail = false; const e = (f, m) => { bad(f, m); fail = true; };
      if (!isInt(ncp) || ncp < 0 || ncp > o.daysInMonth) e('NCP_DAYS', 'NCP days must be a whole number from 0 to ' + o.daysInMonth);
      if (v.epf > v.gross) e('EPF_WAGES', 'EPF wages cannot be more than gross wages');
      if (v.epf === 0 && v.gross > 0) e('EPF_WAGES', '0 EPF wages is allowed only when the member earned no wages in the month');
      if (v.eps > v.epf) e('EPS_WAGES', 'EPS wages cannot be more than EPF wages');
      if (v.eps > ceilR) e('EPS_WAGES', 'EPS wages cannot be more than the ' + ceilR + ' wage ceiling');
      if (v.edli > ceilR) e('EDLI_WAGES', 'EDLI wages cannot be more than ' + ceilR);
      if (v.edli > v.epf) e('EDLI_WAGES', 'EDLI wages cannot be more than EPF wages');
      if (v.edli > 0 && v.edli < Math.min(v.epf, ceilR)) e('EDLI_WAGES', 'EDLI wages cannot be less than EPF wages (up to ' + ceilR + ')');
      if (v.ee > v.gross) e('EPF_CONTRI_REMITTED', 'Employee share cannot be more than gross wages');
      if (v.epsC > halfUp(v.eps * P.epsPctTimes100, 10000)) e('EPS_CONTRI_REMITTED', 'EPS contribution cannot be more than 8.33% of EPS wages (rounded)');
      if (v.gross === 0 && ncp !== o.daysInMonth) e('NCP_DAYS', 'With zero wages NCP days must equal the days in the month (' + o.daysInMonth + ')');
      if (ncp === o.daysInMonth && (v.gross !== 0 || v.epf !== 0 || v.eps !== 0 || v.edli !== 0)) e('NCP_DAYS', 'NCP days equal to the days in the month mean no wages were payable: gross, EPF, EPS and EDLI wages must all be 0 (EPFO ECR 2.0 FAQ Q4)');
      if (fail) return;
      seen.add(r.uan);
      lines.push([r.uan, cleanName(r.name, warnings), v.gross, v.epf, v.eps, v.edli, v.ee, v.epsC, v.er, ncp, v.refund].join(SEP));
      included.push({ id: r.id, name: who, warnings });
      tot.gross += v.gross; tot.epf += v.epf; tot.eps += v.eps; tot.edli += v.edli; tot.ee += v.ee; tot.epsC += v.epsC; tot.er += v.er; tot.ncp += ncp;
    });
    return { fields: MONTHLY_FIELDS, lines, text: lines.join('\n'), included, errors, totals: tot, ok: errors.length === 0, disclaimer: DISCLAIMER };
  }

  /* arrear rows: [{id, uan, name, epfWagesPaise, epsWagesPaise, edliWagesPaise, eePaise, erPaise, epsPaise}] */
  function arrear(rows) {
    const lines = [], included = [], errors = []; let tot = { epf: 0, eps: 0, edli: 0, ee: 0, er: 0, epsC: 0 };
    (rows || []).forEach((r, i) => {
      const who = (r.name || r.id || 'row ' + (i + 1)), bad = (field, msg) => errors.push({ id: r.id, name: who, field, message: msg }), warnings = [];
      if (!/^\d{12}$/.test(String(r.uan || ''))) { bad('UAN', r.uan ? 'UAN must be exactly 12 digits' : 'No UAN on the employee record'); return; }
      const v = { epf: rupees(r.epfWagesPaise, 'Arrear EPF wages', warnings), eps: rupees(r.epsWagesPaise, 'Arrear EPS wages', warnings), edli: rupees(r.edliWagesPaise, 'Arrear EDLI wages', warnings), ee: rupees(r.eePaise, 'Arrear employee share', warnings), er: rupees(r.erPaise, 'Arrear employer share', warnings), epsC: rupees(r.epsPaise, 'Arrear EPS share', warnings) };
      for (const k of Object.keys(v)) if (v[k] === null) { bad(k, 'must be a non-negative amount'); return; }
      lines.push([r.uan, cleanName(r.name, warnings), v.epf, v.eps, v.edli, v.ee, v.er, v.epsC].join(SEP)); included.push({ id: r.id, name: who, warnings });
      tot.epf += v.epf; tot.eps += v.eps; tot.edli += v.edli; tot.ee += v.ee; tot.er += v.er; tot.epsC += v.epsC;
    });
    return { fields: ARREAR_FIELDS, lines, text: lines.join('\n'), included, errors, totals: tot, ok: errors.length === 0, disclaimer: DISCLAIMER };
  }

  const api = { SEP, MONTHLY_FIELDS, ARREAR_FIELDS, monthly, arrear, ncpFromLopDays, DISCLAIMER };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.InEcr = api;
})(typeof self !== 'undefined' ? self : this);
