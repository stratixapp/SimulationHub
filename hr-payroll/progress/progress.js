/* Dot Ecosystem progress files and class roster (pure: no DOM, no storage).
 * A student exports a small JSON "progress file"; the instructor imports many and sees a roster. The checksum (SHA-256 of the canonical
 * content) only catches accidental damage and casual edits - a student who recomputes it can still forge a file, and the milestone flags are
 * re-derived from the counts so a flag edited by hand is reported as inconsistent. It is evidence of progress, not proof of who did the work. */
(function (root) {
  'use strict';
  const SCHEMA = 'skelora-progress/1';

  /* ---- SHA-256 (synchronous, so it also works where crypto.subtle does not) ---- */
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function utf8(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) { const d = str.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
      if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function sha256(str) {
    const b = utf8(String(str)), bitLen = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
    const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0; for (const v of [hi, lo]) b.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
    let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]; const w = new Array(64), rr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < b.length; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, bb, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) { const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) | 0, S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0; hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0; }
      h = [(h[0] + a) | 0, (h[1] + bb) | 0, (h[2] + c) | 0, (h[3] + d) | 0, (h[4] + e) | 0, (h[5] + f) | 0, (h[6] + g) | 0, (h[7] + hh) | 0];
    }
    return h.map(x => ('00000000' + (x >>> 0).toString(16)).slice(-8)).join('');
  }
  const canonical = (v) => Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}' : JSON.stringify(v);

  /* ---- milestones: each is decided from plain counts, so the instructor side can re-derive it ---- */
  const MILESTONES = [
    { id: 'in-emps', area: 'India', title: 'Onboard at least 3 employees', test: c => c.employees >= 3 },
    { id: 'in-payroll', area: 'India', title: 'Generate a monthly payroll', test: c => c.payrollRegular >= 1 },
    { id: 'in-processed', area: 'India', title: 'Take a payroll to Processed or Paid', test: c => c.payrollProcessedOrPaid >= 1 },
    { id: 'in-arrears', area: 'India', title: 'Create a supplementary (arrears) record', test: c => c.payrollArrears >= 1 },
    { id: 'in-bonus', area: 'India', title: 'Create a statutory bonus record', test: c => c.payrollBonus >= 1 },
    { id: 'in-reimb', area: 'India', title: 'Record a reimbursement', test: c => c.payrollReimbursement >= 1 },
    { id: 'in-attendance', area: 'India', title: 'Record attendance', test: c => c.attendanceRecords >= 1 },
    { id: 'in-leave', area: 'India', title: 'Raise a leave request', test: c => c.leaveRequests >= 1 },
    { id: 'in-exit', area: 'India', title: 'Complete an exit with a final settlement', test: c => c.exits >= 1 && c.settlements >= 1 },
    { id: 'uae-run', area: 'UAE', title: 'Create a UAE payroll run', test: c => c.uaeRuns >= 1 },
    { id: 'uae-approved', area: 'UAE', title: 'Take a UAE run past payroll approval', test: c => c.uaeRunsPastApproval >= 1 },
    { id: 'uae-closed', area: 'UAE', title: 'Close a UAE payroll period', test: c => c.uaeRunsClosed >= 1 },
    { id: 'uae-leave', area: 'UAE', title: 'Record UAE leave', test: c => c.uaeLeave >= 1 },
    { id: 'uae-exit', area: 'UAE', title: 'Calculate a UAE final settlement', test: c => c.uaeExits >= 1 }
  ];
  const COUNT_KEYS = ['employees', 'payrollRegular', 'payrollProcessedOrPaid', 'payrollArrears', 'payrollBonus', 'payrollReimbursement', 'attendanceRecords', 'leaveRequests', 'exits', 'settlements', 'uaeRuns', 'uaeRunsPastApproval', 'uaeRunsClosed', 'uaeLeave', 'uaeExits'];
  const TOTAL_KEYS = ['indiaGrossTotal', 'indiaNetTotal', 'indiaTdsTotal'];
  const nn = (v) => (Number.isFinite(v) && v >= 0) ? Math.round(v) : 0;
  const clean = (s, max) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const milestonesFor = (counts) => MILESTONES.map(m => ({ id: m.id, done: !!m.test(counts) }));

  function build({ student, counts, totals, appVersion, exportedAt }) {
    const name = clean(student && student.name, 60), batch = clean(student && student.batch, 30);
    if (!name) return { error: 'Enter the student name.' };
    const c = {}, t = {}; COUNT_KEYS.forEach(k => { c[k] = nn(counts && counts[k]); }); TOTAL_KEYS.forEach(k => { t[k] = nn(totals && totals[k]); });
    const payload = { schema: SCHEMA, appVersion: clean(appVersion || '', 30), exportedAt: exportedAt || new Date().toISOString(), student: { name, batch }, counts: c, totals: t, milestones: milestonesFor(c) };
    return { file: Object.assign({}, payload, { checksum: sha256(canonical(payload)) }) };
  }

  /* status: ok | checksum-mismatch | inconsistent | unsupported-schema | invalid */
  function verify(file) {
    if (!file || typeof file !== 'object' || Array.isArray(file)) return { status: 'invalid', problems: ['Not a progress file'] };
    if (file.schema !== SCHEMA) return { status: 'unsupported-schema', problems: ['Unknown schema ' + clean(file.schema, 40)] };
    if (!file.student || !clean(file.student.name, 60) || !file.counts || typeof file.counts !== 'object' || !Array.isArray(file.milestones) || typeof file.checksum !== 'string' || typeof file.exportedAt !== 'string') return { status: 'invalid', problems: ['Missing student, counts, milestones, checksum or date'] };
    const payload = Object.assign({}, file); delete payload.checksum;
    if (sha256(canonical(payload)) !== file.checksum) return { status: 'checksum-mismatch', problems: ['The file was changed after it was exported'] };
    const c = {}; COUNT_KEYS.forEach(k => { c[k] = nn(file.counts[k]); }); const want = milestonesFor(c), have = new Map(file.milestones.map(m => [m.id, !!m.done]));
    const off = want.filter(m => have.get(m.id) !== m.done).map(m => m.id);
    if (off.length) return { status: 'inconsistent', problems: ['Milestone flags do not match the counts: ' + off.join(', ')] };
    return { status: 'ok', problems: [] };
  }

  /* files: already-parsed objects. One row per student (name + batch); the latest export wins. */
  function aggregate(files) {
    const rows = new Map(), skipped = []; let duplicates = 0;
    (files || []).forEach((f, i) => {
      const v = verify(f); if (v.status === 'invalid' || v.status === 'unsupported-schema') { skipped.push({ index: i, status: v.status, problems: v.problems }); return; }
      const name = clean(f.student.name, 60), batch = clean(f.student.batch, 30), key = name.toLowerCase() + '|' + batch.toLowerCase();
      const c = {}; COUNT_KEYS.forEach(k => { c[k] = nn(f.counts[k]); }); const ms = milestonesFor(c), done = ms.filter(m => m.done).length;
      const row = { key, name, batch, exportedAt: f.exportedAt, appVersion: clean(f.appVersion, 30), integrity: v.status, problems: v.problems, counts: c, totals: Object.fromEntries(TOTAL_KEYS.map(k => [k, nn(f.totals && f.totals[k])])), milestones: ms, done, total: MILESTONES.length, pct: Math.round(done * 100 / MILESTONES.length) };
      const old = rows.get(key); if (old) { duplicates++; if (old.exportedAt >= row.exportedAt) return; } rows.set(key, row);
    });
    const students = [...rows.values()].sort((a, b) => a.batch.localeCompare(b.batch) || a.name.localeCompare(b.name));
    const perMilestone = MILESTONES.map(m => ({ id: m.id, area: m.area, title: m.title, done: students.filter(s => s.milestones.find(x => x.id === m.id).done).length, total: students.length }));
    return { students, skipped, duplicates, count: students.length, averagePct: students.length ? Math.round(students.reduce((a, s) => a + s.pct, 0) / students.length) : 0,
      flagged: students.filter(s => s.integrity !== 'ok').length, perMilestone };
  }

  function toCsv(agg) {
    const q = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['Student', 'Batch', 'Exported at', 'Milestones done', 'Of', 'Progress %', 'Integrity'].concat(MILESTONES.map(m => m.id));
    const rows = agg.students.map(s => [s.name, s.batch, s.exportedAt, s.done, s.total, s.pct, s.integrity].concat(s.milestones.map(m => m.done ? 1 : 0)));
    return [head].concat(rows).map(r => r.map(q).join(',')).join('\n');
  }

  const api = { SCHEMA, MILESTONES, COUNT_KEYS, TOTAL_KEYS, sha256, canonical, build, verify, aggregate, toCsv, milestonesFor };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Progress = api;
})(typeof self !== 'undefined' ? self : this);
