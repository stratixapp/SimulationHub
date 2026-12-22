/* Dot Ecosystem UAE payslip: access control, view-model, HTML and vector PDF. Pure (no DOM/storage). TRAINING / SIMULATED, fictional data. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('./uae-engine.js') : root.UaeEngine;
  const Wps = req ? require('./uae-wps.js') : root.UaeWps;
  const { Money } = Engine;
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DISCLAIMER = 'TRAINING / SIMULATED payslip. All names, amounts and bank details are fictional. Figures are estimates and not legal, payroll or tax advice. No payment is made by this simulator.';
  const fmt = (fils) => (fils < 0 ? '-' : '') + (Math.abs(fils) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* ---------- access control (deny by default) ---------- */
  function linkedEmpNo(session, employees) { if (!session || !session.username) return null; const u = String(session.username).trim().toLowerCase(); const e = (employees || []).find(x => x.loginUser && String(x.loginUser).toLowerCase() === u); return e ? e.empNo : null; }
  function canView(session, empNo, employees) {
    if (!session || !session.role || !session.username || !empNo) return false;
    if (session.role === 'admin' || session.role === 'hr') return true;
    if (session.role === 'employee') return linkedEmpNo(session, employees) === empNo;
    return false; // managers and unknown roles never see payslips
  }
  const hasPayslips = (run) => !!(run && Array.isArray(run.payslips) && run.payslips.length);
  function visiblePayslips(session, runs, employees) { const out = []; (runs || []).forEach(r => { if (!hasPayslips(r)) return; r.payslips.forEach(p => { if (canView(session, p.empNo, employees)) out.push({ runId: r.id, period: r.period, empNo: p.empNo, closed: !!r.closed }); }); }); return out; }
  function getPayslip(session, runs, employees, runId, empNo) {
    if (!canView(session, empNo, employees)) return { ok: false, code: 'FORBIDDEN', error: 'You are not allowed to view this payslip' };
    const run = (runs || []).find(r => r.id === runId); const ps = run && hasPayslips(run) ? run.payslips.find(p => p.empNo === empNo) : null; if (!ps) return { ok: false, code: 'NOT_FOUND', error: 'Payslip not found' }; return { ok: true, run, payslip: ps };
  }

  /* ---------- model ---------- */
  const GROUPS = [['basic', 'Basic salary'], ['allowance', 'Allowances'], ['variable', 'Variable earnings'], ['commission', 'Variable earnings'], ['overtime', 'Overtime'], ['arrears', 'Arrears and adjustments'], ['other', 'Arrears and adjustments'], ['reimbursement', 'Reimbursements (not part of wage)']];
  function buildModel(ps, ctx) { // ctx: {employee, run, batch}
    const emp = ctx.employee || {}; const run = ctx.run || {}; const groups = []; const idx = {};
    ps.lines.filter(l => l.type === 'earning').forEach(l => { const g = (GROUPS.find(x => x[0] === l.category) || [null, 'Other earnings'])[1]; if (!(g in idx)) { idx[g] = groups.length; groups.push({ title: g, lines: [] }); } groups[idx[g]].lines.push({ code: l.code, description: l.description, fils: l.fils, note: l.explanation || '' }); });
    const order = ['Basic salary', 'Allowances', 'Variable earnings', 'Overtime', 'Arrears and adjustments', 'Reimbursements (not part of wage)', 'Other earnings']; groups.sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title));
    const deductions = ps.lines.filter(l => l.type === 'deduction').map(l => ({ code: l.code, description: l.description, fils: l.fils, note: l.explanation || '', formula: l.formula || '' }));
    const ls = (run.leaveSnapshot || {})[ps.empNo] || {}; const unp = ((run.inputs || {})[ps.empNo] || {}).unpaidLeaveDays || 0;
    const notes = []; if (run.proRataBasis) notes.push('Pro-rata basis: ' + (run.proRataBasis === '30-day' ? '30-day month (Art. 67)' : 'calendar days in the month') + '.');
    if (unp + (ls.unpaidDays || 0) > 0) notes.push('Unpaid leave days deducted: ' + (unp + (ls.unpaidDays || 0)) + '.'); if (ls.halfPayDays) notes.push('Half-pay leave days: ' + ls.halfPayDays + '.');
    const open = (ps.ruleSnapshot || []).filter(r => r.status !== 'Verified').length; if (open) notes.push(open + ' rule(s) used by this payroll are marked Needs Review/Unverified; treat figures as estimates.');
    notes.push('Gross (wage) excludes reimbursements. Basic salary, gross wage and any WPS salary are different measures.');
    return { title: 'PAYSLIP', period: ps.period, employer: { legal: ps.legalEntity, payroll: ps.payrollEntity }, employee: { empNo: ps.empNo, name: ps.name, department: ps.department, title: ps.title, joinDate: ps.joinDate || emp.joinDate || '', paymentId: ps.paymentId || emp.iban || '', bank: ps.bankName || emp.bankName || '' },
      earnings: groups, deductions, totals: { grossFils: ps.grossFils, reimbursementsFils: ps.reimbursementsFils || 0, deductionsFils: ps.deductionsFils, netFils: ps.netFils },
      paymentStatus: ctx.batch ? Wps.paymentStatusFor(ctx.batch) : (ps.paymentStatus || 'Prepared (training - no payment made)'), notes, disclaimer: DISCLAIMER, runId: run.id || '' };
  }
  const fileName = (m) => 'UAE-payslip-' + m.employee.empNo + '-' + m.period + '-TRAINING.pdf';

  /* ---------- HTML (screen + print) ---------- */
  function payslipHtml(m) {
    const row = (l, neg) => '<tr><td>' + esc(l.description) + (l.note ? '<div class="uae-ps-note">' + esc(l.note) + '</div>' : '') + '</td><td class="num">' + (neg ? '-' : '') + fmt(l.fils) + '</td></tr>';
    return '<div id="uaePayslipPaper" class="uae-payslip" role="document" aria-label="Payslip ' + esc(m.employee.empNo) + ' ' + esc(m.period) + '"><div class="uae-ps-stamp">TRAINING / SIMULATED</div>' +
      '<header class="uae-ps-head"><div><h2>' + esc(m.title) + '</h2><div>' + esc(m.employer.legal) + '</div><div class="uae-ps-note">Payroll entity: ' + esc(m.employer.payroll) + '</div></div><div class="uae-ps-period"><strong>Period</strong><div>' + esc(m.period) + '</div><div class="uae-ps-note">Currency: AED</div></div></header>' +
      '<section class="uae-ps-emp"><div><strong>Employee</strong><div>' + esc(m.employee.name) + '</div><div class="uae-ps-note">' + esc(m.employee.empNo) + ' &middot; ' + esc(m.employee.department) + ' &middot; ' + esc(m.employee.title) + '</div></div><div><strong>Payment</strong><div>' + esc(m.employee.bank) + '</div><div class="uae-ps-note">' + esc(m.employee.paymentId) + ' (synthetic)</div></div><div><strong>Status</strong><div>' + esc(m.paymentStatus) + '</div></div></section>' +
      '<table class="uae-ps-table"><thead><tr><th>Earnings</th><th class="num">AED</th></tr></thead><tbody>' + m.earnings.map(g => '<tr class="uae-ps-group"><td colspan="2">' + esc(g.title) + '</td></tr>' + g.lines.map(l => row(l, false)).join('')).join('') + '</tbody></table>' +
      '<table class="uae-ps-table"><thead><tr><th>Deductions</th><th class="num">AED</th></tr></thead><tbody>' + (m.deductions.length ? m.deductions.map(l => row(l, true)).join('') : '<tr><td colspan="2" class="uae-ps-note">No deductions</td></tr>') + '</tbody></table>' +
      '<section class="uae-ps-totals"><div><span>Gross wage</span><strong>' + fmt(m.totals.grossFils) + '</strong></div><div><span>Reimbursements</span><strong>' + fmt(m.totals.reimbursementsFils) + '</strong></div><div><span>Total deductions</span><strong>' + (m.totals.deductionsFils ? '-' : '') + fmt(m.totals.deductionsFils) + '</strong></div><div class="uae-ps-net"><span>Net payable</span><strong>' + fmt(m.totals.netFils) + ' AED</strong></div></section>' +
      '<section class="uae-ps-notes"><strong>Calculation notes</strong><ul>' + m.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul><p class="uae-ps-note">' + esc(m.disclaimer) + '</p></section></div>';
  }

  /* ---------- vector PDF (selectable text) ---------- */
  const ascii = (s) => String(s === undefined || s === null ? '' : s).replace(/[\u2013\u2014\u2212]/g, '-').replace(/\u2192/g, '->').replace(/[\u00b7\u2022]/g, '|').replace(/\u00d7/g, 'x').replace(/\u00f7/g, '/').replace(/\u2264/g, '<=').replace(/\u2265/g, '>=').replace(/[^\x20-\x7e]/g, '?');
  function payslipPdf(JsPDF, m) {
    const doc = new JsPDF({ unit: 'mm', format: 'a4' }); const W = 210, L = 15, Rr = 195; let y = 20;
    doc.setProperties({ title: 'UAE payslip ' + m.employee.empNo + ' ' + m.period + ' (TRAINING)', subject: 'TRAINING / SIMULATED payslip', author: 'Dot Ecosystem HR Training Suite' });
    doc.setTextColor(232, 232, 232); doc.setFont('helvetica', 'bold'); doc.setFontSize(54); doc.text('TRAINING / SIMULATED', W / 2, 160, { angle: 35, align: 'center' }); doc.setTextColor(30, 30, 30);
    const text = (s, x, yy, o) => doc.text(ascii(s), x, yy, o);
    doc.setFontSize(18); doc.setFont('helvetica', 'bold'); text(m.title, L, y); doc.setFontSize(10); doc.setFont('helvetica', 'normal'); text(m.employer.legal, L, y + 6); text('Payroll entity: ' + m.employer.payroll, L, y + 11);
    doc.setFont('helvetica', 'bold'); text('Period', Rr, y, { align: 'right' }); doc.setFont('helvetica', 'normal'); text(m.period + '  |  AED', Rr, y + 6, { align: 'right' }); y += 18; doc.setDrawColor(150, 120, 40); doc.setLineWidth(0.6); doc.line(L, y, Rr, y); y += 6;
    doc.setFont('helvetica', 'bold'); text('Employee', L, y); text('Payment', 85, y); text('Status', 140, y); doc.setFont('helvetica', 'normal'); y += 5;
    text(m.employee.name, L, y); text(m.employee.bank, 85, y); const st = doc.splitTextToSize(ascii(m.paymentStatus), 55); doc.text(st, 140, y); y += 5; text(m.employee.empNo + ' | ' + m.employee.department, L, y); text(m.employee.paymentId + ' (synthetic)', 85, y); y += 5; text(m.employee.title, L, y); y += Math.max(6, st.length * 4.5);
    const need = (h) => { if (y + h > 275) { doc.addPage(); y = 20; } };
    const table = (title, groups, neg) => { need(16); doc.setFillColor(240, 236, 224); doc.rect(L, y - 4.5, Rr - L, 6.5, 'F'); doc.setFont('helvetica', 'bold'); text(title, L + 1.5, y); text('AED', Rr - 1.5, y, { align: 'right' }); y += 6; doc.setFont('helvetica', 'normal');
      groups.forEach(g => { if (g.title) { need(10); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); text(g.title, L + 1.5, y); doc.setFontSize(10); doc.setFont('helvetica', 'normal'); y += 5; }
        g.lines.forEach(l => { const d = doc.splitTextToSize(ascii(l.description), 120); const nt = l.note ? doc.splitTextToSize(ascii(l.note), 150) : []; need(d.length * 4.5 + nt.length * 3.6 + 2); doc.text(d, L + 4, y); text((neg && l.fils ? '-' : '') + fmt(l.fils), Rr - 1.5, y, { align: 'right' }); y += d.length * 4.5;
          if (nt.length) { doc.setFontSize(7.5); doc.setTextColor(95, 95, 95); doc.text(nt, L + 4, y - 0.5); doc.setTextColor(30, 30, 30); doc.setFontSize(10); y += nt.length * 3.4 + 1; } }); }); y += 3; };
    table('Earnings', m.earnings, false); table('Deductions', [{ title: '', lines: m.deductions.length ? m.deductions : [{ description: 'No deductions', fils: 0, note: '' }] }], true);
    need(34); doc.setDrawColor(150, 120, 40); doc.line(L, y - 2, Rr, y - 2); const tl = (k, v, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 12 : 10); text(k, 105, y); text(v, Rr - 1.5, y, { align: 'right' }); y += bold ? 7 : 5.5; };
    tl('Gross wage', fmt(m.totals.grossFils)); tl('Reimbursements', fmt(m.totals.reimbursementsFils)); tl('Total deductions', (m.totals.deductionsFils ? '-' : '') + fmt(m.totals.deductionsFils)); tl('Net payable (AED)', fmt(m.totals.netFils), true); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); y += 2;
    need(14 + m.notes.length * 5); doc.setFont('helvetica', 'bold'); text('Calculation notes', L, y); y += 5; doc.setFont('helvetica', 'normal'); m.notes.forEach(n => { const w = doc.splitTextToSize('- ' + ascii(n), 175); need(w.length * 4 + 1); doc.text(w, L, y); y += w.length * 4; }); y += 2;
    const dd = doc.splitTextToSize(ascii(m.disclaimer), 175); need(dd.length * 4 + 2); doc.setFontSize(8); doc.setTextColor(110, 110, 110); doc.text(dd, L, y); doc.setTextColor(30, 30, 30);
    return doc;
  }
  const api = { DISCLAIMER, fmt, linkedEmpNo, canView, visiblePayslips, getPayslip, buildModel, payslipHtml, payslipPdf, fileName, hasPayslips };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaePayslip = api;
})(typeof self !== 'undefined' ? self : this);
