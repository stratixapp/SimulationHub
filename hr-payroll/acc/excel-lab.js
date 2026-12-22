/* Dot Ecosystem Accounts Lab — "Excel Check": the student downloads the closed payroll run as a real Excel workbook (.xlsx, built here with no library),
 * works the questions out in Excel (SUM, SUMIF, COUNTIFS, XLOOKUP/INDEX-MATCH, pivot tables) and types the answers here. The app checks them against
 * its own figures for the same run. Hints first; the answers only after 3 checks with a wrong answer. Training tool, figures are fictional. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const AccTally = req ? require('./acc-tally.js') : root.AccTally;

  /* ---------- figures ---------- */
  const R2 = (f) => Math.round(f) / 100;                       // fils -> AED number with 2 decimals
  const monthEnd = (period) => AccTally.lastDay(period);
  const prevMonthEnd = (period) => { const y = +period.slice(0, 4), m = +period.slice(5, 7); const p = m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); return monthEnd(p); };
  const hoursOf = (o) => { const t = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); }; let d = t(o.end) - t(o.start); if (d <= 0) d += 1440; return Math.round(d / 60 * 100) / 100; };

  function registerRows(run, emps) {
    const out = [];
    Object.keys(run.results || {}).sort().forEach(no => {
      if (!run.included || !run.included[no]) return; const r = run.results[no]; const e = (emps || []).find(x => x.empNo === no) || {};
      const row = { empNo: no, name: e.name || r.name || no, department: e.department || '', category: e.category || '', basic: 0, housing: 0, transport: 0, otherFixed: 0, otherEarn: 0, overtime: 0, gross: 0, gpssa: 0, unpaid: 0, otherDed: 0, totalDed: 0, net: r.netFils || 0, employerPension: (r.employer && r.employer.employerFils) || 0 };
      (r.lines || []).forEach(l => {
        if (l.type === 'earning') { const k = l.category === 'overtime' ? 'overtime' : l.code === 'BASIC' ? 'basic' : l.code === 'HOUSING' ? 'housing' : l.code === 'TRANSPORT' ? 'transport' : l.code === 'OTHER_FIXED' ? 'otherFixed' : 'otherEarn'; row[k] += l.fils; row.gross += l.fils; }
        else if (l.type === 'reimbursement') { row.otherEarn += l.fils; row.gross += l.fils; }
        else if (l.type === 'deduction') { const k = l.code === 'GPSSA_EMP' ? 'gpssa' : l.category === 'unpaid-leave' ? 'unpaid' : 'otherDed'; row[k] += l.fils; row.totalDed += l.fils; }
      });
      out.push(row);
    });
    return out;
  }
  function gratuityRows(run, emps) {
    const end = monthEnd(run.period), prev = prevMonthEnd(run.period);
    return (emps || []).filter(e => run.included && run.included[e.empNo]).map(e => { const c = AccTally.gratuityAt(e, end), o = AccTally.gratuityAt(e, prev); return { empNo: e.empNo, name: e.name, category: e.category, joinDate: e.joinDate, basic: Math.round((e.basic || 0) * 100), close: c, open: o, movement: c - o }; });
  }
  function overtimeRows(run) {
    return (run.overtime || []).filter(o => run.included && run.included[o.empNo]).map(o => ({ empNo: o.empNo, date: o.date, start: o.start, end: o.end, dayType: o.dayType || o.day || '', approved: o.approved === true || o.approved === 'true', hours: hoursOf(o) }));
  }

  /* ---------- the data pack (sheets) ---------- */
  function pack(run, emps, meta) {
    meta = meta || {}; const reg = registerRows(run, emps), gr = gratuityRows(run, emps), ot = overtimeRows(run);
    const empSheet = [['Emp No', 'Name', 'Department', 'Job title', 'Category', 'Join date', 'Contract end', 'Work permit expiry', 'Basic (AED)', 'Housing (AED)', 'Transport (AED)', 'Other fixed (AED)', 'Monthly package (AED)']]
      .concat((emps || []).map(e => [e.empNo, e.name, e.department || '', e.title || '', e.category || '', { date: e.joinDate }, { date: e.contractEnd }, { date: e.permitExpiry }, +e.basic || 0, +e.housing || 0, +e.transport || 0, +e.otherFixed || 0, (+e.basic || 0) + (+e.housing || 0) + (+e.transport || 0) + (+e.otherFixed || 0)]));
    const regSheet = [['Emp No', 'Name', 'Department', 'Category', 'Basic', 'Housing', 'Transport', 'Other fixed', 'Other earnings', 'Overtime', 'Gross earnings', 'Pension (employee)', 'Unpaid leave', 'Other deductions', 'Total deductions', 'Net pay', 'Employer pension']]
      .concat(reg.map(r => [r.empNo, r.name, r.department, r.category, R2(r.basic), R2(r.housing), R2(r.transport), R2(r.otherFixed), R2(r.otherEarn), R2(r.overtime), R2(r.gross), R2(r.gpssa), R2(r.unpaid), R2(r.otherDed), R2(r.totalDed), R2(r.net), R2(r.employerPension)]));
    const otSheet = [['Emp No', 'Date', 'Start', 'End', 'Day type', 'Approved', 'Hours']].concat(ot.map(o => [o.empNo, { date: o.date }, o.start, o.end, o.dayType, o.approved ? 'Yes' : 'No', o.hours]));
    const bankSheet = [['Emp No', 'Name', 'Account (training)', 'Amount (AED)']].concat(reg.map(r => { const e = (emps || []).find(x => x.empNo === r.empNo) || {}; return [r.empNo, r.name, e.iban || '', R2(r.net)]; }));
    const grSheet = [['Emp No', 'Name', 'Category', 'Join date', 'Basic (AED)', 'Gratuity earned at ' + prevMonthEnd(run.period) + ' (AED)', 'Gratuity earned at ' + monthEnd(run.period) + ' (AED)']].concat(gr.map(g => [g.empNo, g.name, g.category, { date: g.joinDate }, R2(g.basic), R2(g.open), R2(g.close)]));
    const readMe = [['Dot Ecosystem practice data pack'], ['Company', meta.company || ''], ['Payroll month', run.period], ['Run status', run.status || ''], ['Downloaded', new Date().toISOString().slice(0, 10)],
      ['Currency', 'AED. Amounts have 2 decimals (fils).'], [''], ['Sheets'], ['Employees', 'The Employee Master: every employee of the company, paid this month or not.'], ['Payroll register', 'One row per employee paid in this run.'],
      ['Overtime', 'Overtime entered in this run.'], ['Bank WPS', 'What the bank file pays to each employee.'], ['Gratuity', 'End-of-service gratuity each paid employee has earned at the two month-ends (this lab\u2019s policy: as if the employee left that day).'], [''],
      ['Do not change the figures. Work in new columns or a new sheet, then type your answers in the app: UAE Payroll Lab > Excel Check.'], ['All names, accounts and figures are fictional, for training only.']];
    return { fileName: 'payroll-' + run.period + '-data-pack.xlsx', sheets: [{ name: 'Read me', rows: readMe, widths: [22, 90] }, { name: 'Employees', rows: empSheet }, { name: 'Payroll register', rows: regSheet }, { name: 'Overtime', rows: otSheet }, { name: 'Bank WPS', rows: bankSheet }, { name: 'Gratuity', rows: grSheet }] };
  }

  /* ---------- the questions ---------- */
  function questions(run, emps) {
    const reg = registerRows(run, emps), gr = gratuityRows(run, emps), ot = overtimeRows(run), sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
    const end = monthEnd(run.period), endPlus60 = new Date(Date.parse(end + 'T00:00:00Z') + 60 * 86400000).toISOString().slice(0, 10);
    const top = reg.slice().sort((a, b) => b.net - a.net || a.empNo.localeCompare(b.empNo))[0];
    const depts = Array.from(new Set(reg.map(r => r.department))).sort();
    const bigDept = depts.map(d => ({ d, n: sum(reg.filter(r => r.department === d), r => r.gross) })).sort((a, b) => b.n - a.n || a.d.localeCompare(b.d))[0];
    const q = [];
    const add = (id, text, kind, value, hint, formula) => q.push({ id, text, kind, value, hint, formula });
    add('Q1', 'Total net pay of the run (sheet Payroll register). Does it equal the total of the sheet Bank WPS?', 'aed', R2(sum(reg, r => r.net)), 'Add up the Net pay column only. Then add up Amount on Bank WPS: the two totals must be the same, or the bank file is wrong.', '=SUM(\'Payroll register\'!P:P)');
    add('Q2', 'Total gross earnings of the run.', 'aed', R2(sum(reg, r => r.gross)), 'Gross earnings is before any deduction. Use the Gross earnings column, not the Employees sheet (the register has this month\u2019s pro-rated figures).', '=SUM(\'Payroll register\'!K:K)');
    add('Q3', 'Total net pay of the Operations department.', 'aed', R2(sum(reg.filter(r => r.department === 'Operations'), r => r.net)), 'Add only the rows whose Department is Operations. SUMIF takes the range to test, the condition, then the range to add.', '=SUMIF(\'Payroll register\'!C:C,"Operations",\'Payroll register\'!P:P)');
    add('Q4', 'How many employees on this run take home more than AED 10,000?', 'count', reg.filter(r => r.net > 1000000).length, 'Count the Net pay cells greater than 10000. The condition goes in quotes: ">10000".', '=COUNTIF(\'Payroll register\'!P:P,">10000")');
    add('Q5', 'Which employee (Emp No) has the highest net pay?', 'text', top ? top.empNo : '', 'First find the largest net pay with MAX, then look up the Emp No on the same row.', '=INDEX(\'Payroll register\'!A:A,MATCH(MAX(\'Payroll register\'!P:P),\'Payroll register\'!P:P,0))   or   =XLOOKUP(MAX(P:P),P:P,A:A)');
    add('Q6', 'Average gross earnings per employee paid, rounded to 2 decimals.', 'aed', reg.length ? Math.round(sum(reg, r => r.gross) / reg.length) / 100 : 0, 'AVERAGE over the Gross earnings column, then ROUND(...,2). Count only the employees on the register.', '=ROUND(AVERAGE(\'Payroll register\'!K2:K' + (reg.length + 1) + '),2)');
    add('Q7', 'Total pension deducted from employees this month.', 'aed', R2(sum(reg, r => r.gpssa)), 'Only UAE nationals pay pension. Use the Pension (employee) column.', '=SUM(\'Payroll register\'!L:L)');
    add('Q8', 'Total overtime hours entered in this run, and check: are they all approved?', 'hours', Math.round(sum(ot, o => o.hours) * 100) / 100, 'Use the Hours column of the Overtime sheet. An entry that crosses midnight still counts its real hours.', '=SUM(Overtime!G:G)');
    add('Q9', 'Total salary cost to the company for the month (gross earnings plus employer pension).', 'aed', R2(sum(reg, r => r.gross + r.employerPension)), 'The company pays the gross and, for nationals, its own pension share on top. The employee share is inside the gross already.', '=SUM(\'Payroll register\'!K:K)+SUM(\'Payroll register\'!Q:Q)');
    add('Q10', 'Gratuity provision movement for the month (earned at this month-end minus earned at the previous month-end, all paid employees).', 'aed', R2(sum(gr, g => g.movement)), 'Total the last column, total the column before it, and subtract. Nationals are not on gratuity in this lab (they are on pension).', '=SUM(Gratuity!G:G)-SUM(Gratuity!F:F)');
    add('Q11', 'How many employees in the Employee Master have a work permit that expires on or before ' + endPlus60 + ' (60 days after the month-end)?', 'count', (emps || []).filter(e => e.permitExpiry && e.permitExpiry <= endPlus60).length, 'The permit column holds real dates. COUNTIFS with "<="&DATE(...) or with a cell that holds the date. Blank cells are not counted.', '=COUNTIFS(Employees!H:H,"<="&DATE(' + endPlus60.slice(0, 4) + ',' + (+endPlus60.slice(5, 7)) + ',' + (+endPlus60.slice(8, 10)) + '),Employees!H:H,"<>")');
    add('Q12', 'Which department has the largest total gross earnings this month? (Use a pivot table: Department in Rows, Gross earnings as Sum.)', 'text', bigDept ? bigDept.d : '', 'Insert > PivotTable on the Payroll register, Department to Rows, Gross earnings to Values (Sum). Sort largest to smallest.', 'PivotTable, or =SUMIF(C:C,"<department>",K:K) for each department');
    add('Q13', 'Housing allowance as a percentage of total gross earnings, rounded to 2 decimals (type 23.45 for 23.45%).', 'pct', (() => { const g = sum(reg, r => r.gross); return g ? Math.round(sum(reg, r => r.housing) / g * 10000) / 100 : 0; })(), 'Total of the Housing column divided by the total of Gross earnings, times 100, rounded to 2 decimals.', '=ROUND(SUM(\'Payroll register\'!F:F)/SUM(\'Payroll register\'!K:K)*100,2)');
    return q;
  }
  function checkAnswer(qn, typed) {
    const s = String(typed === undefined || typed === null ? '' : typed).trim(); if (!s) return 'empty';
    if (qn.kind === 'text') return s.toLowerCase() === String(qn.value).toLowerCase() ? 'right' : 'wrong';
    const n = Number(s.replace(/,/g, '').replace(/%$/, '').replace(/^AED\s*/i, '')); if (!isFinite(n)) return 'wrong';
    const tol = qn.kind === 'count' ? 0 : 0.005; return Math.abs(n - qn.value) <= tol + 1e-9 ? 'right' : 'wrong';
  }

  /* ---------- .xlsx writer (stored zip, no compression, no library) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const utf8 = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(Buffer.from(s, 'utf8')));
  function zip(files) {
    const parts = [], central = []; let off = 0;
    const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach(f => { const name = utf8(f.name), data = utf8(f.data), crc = crc32(data);
      const head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(Uint8Array.from(head), name, data);
      central.push(Uint8Array.from([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += head.length + name.length + data.length; });
    const cSize = central.reduce((x, b) => x + b.length, 0);
    const end = Uint8Array.from([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cSize), u32(off), u16(0)));
    const all = parts.concat(central, [end]), out = new Uint8Array(all.reduce((x, b) => x + b.length, 0)); let p = 0; all.forEach(b => { out.set(b, p); p += b.length; }); return out;
  }
  const xesc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const serial = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000);
  function sheetXml(sh) {
    const rows = sh.rows, ncol = Math.max.apply(null, rows.map(r => r.length).concat([1]));
    const widths = sh.widths || Array.from({ length: ncol }, (_, c) => Math.min(40, Math.max(9, ...rows.map(r => { const v = r[c]; return v && v.date ? 11 : String(v === undefined || v === null ? '' : v).length + 2; }))));
    const body = rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => { const ref = colName(ci) + (ri + 1), hs = ri === 0 && sh.name !== 'Read me' ? ' s="1"' : '';
      if (v && typeof v === 'object' && 'date' in v) return v.date && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? '<c r="' + ref + '" s="2"><v>' + serial(v.date) + '</v></c>' : '<c r="' + ref + '"/>';
      if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + (ri ? (/hours/i.test(String(rows[0][ci])) || sh.name === 'Read me' ? '' : ' s="3"') : hs) + '><v>' + v + '</v></c>';
      if (v === '' || v === null || v === undefined) return '<c r="' + ref + '"' + hs + '/>';
      let s = String(v); if (/^[=+\-@]/.test(s)) s = '\u2019' + s; return '<c r="' + ref + '" t="inlineStr"' + hs + '><is><t xml:space="preserve">' + xesc(s) + '</t></is></c>'; }).join('') + '</row>').join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">' + (sh.name !== 'Read me' ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + body + '</sheetData></worksheet>';
  }
  function xlsx(sheets) {
    const W = 'http://schemas.openxmlformats.org/', files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="' + W + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + W + 'package/2006/relationships"><Relationship Id="rId1" Type="' + W + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + W + 'spreadsheetml/2006/main" xmlns:r="' + W + 'officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + xesc(s.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + W + 'package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + W + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + W + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + W + 'spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F1EE"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' }
    ].concat(sheets.map((s, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) })));
    return zip(files);
  }

  const api = { registerRows, gratuityRows, overtimeRows, pack, questions, checkAnswer, xlsx, crc32, MAX_FREE_TRIES: 3 };
  if (req) module.exports = api; else root.AccExcel = api;

  /* ---------- UI: the "Excel Check" tab of the UAE Payroll Lab ---------- */
  if (req) return;
  const X = () => root.AccExcel; const esc = (s) => Utils.escapeHtml(s === undefined || s === null ? '' : String(s)); const KEY = 'uae_excel';
  let st = { runId: '', typed: {}, result: null, reveal: false, msg: '' };
  const store = () => Storage.get(KEY, {}); const keyOf = (ctx) => ctx.user + '|' + st.runId;
  const eligible = (ctx) => (ctx.runs || []).filter(r => r.results && Object.keys(r.results).length && r.approvals && r.approvals.payroll).sort((a, b) => b.period.localeCompare(a.period));
  const run = (ctx) => (ctx.runs || []).find(r => r.id === st.runId) || null;
  function ensure(ctx) { const rs = eligible(ctx); if (!rs.find(r => r.id === st.runId)) { st.runId = rs.length ? rs[0].id : ''; const rec = store()[keyOf(ctx)]; st.typed = rec && rec.typed ? Object.assign({}, rec.typed) : {}; st.result = null; st.reveal = false; } }
  function html(ctx) {
    ensure(ctx); const rs = eligible(ctx);
    const intro = '<div class="panel"><h2>Excel Check</h2><p>Download the payroll month as an Excel workbook, work the questions out <b>in Excel</b> (formulas, not a calculator), then type your answers here. The app checks them against its own figures for the same run. After ' + X().MAX_FREE_TRIES + ' checks with a wrong answer you may show the answers.</p></div>';
    if (!rs.length) return intro + '<div class="panel"><p>No approved payroll run yet. Approve a run (manager and finance) first: the Excel data pack is built from an approved run.</p></div>';
    const r = run(ctx), qs = X().questions(r, ctx.emps), rec = store()[keyOf(ctx)] || { checks: 0, failed: 0, passed: false };
    const sel = '<div class="panel"><div class="form-grid"><div class="form-field"><label for="xl_run">Payroll run</label><select id="xl_run" data-xlsel="run">' + rs.map(x => '<option value="' + esc(x.id) + '"' + (x.id === st.runId ? ' selected' : '') + '>' + esc(x.period + ' · ' + x.status) + '</option>').join('') + '</select></div></div>' +
      '<p><button type="button" class="btn btn-primary" data-uae-action="xl-download">Download Excel data pack</button> <span class="muted-text">' + esc(X().pack(r, ctx.emps).fileName) + ' · 6 sheets</span></p>' +
      (st.msg ? '<p role="status"><b>' + esc(st.msg) + '</b></p>' : '') + '<p class="muted-text">Checks so far: ' + rec.checks + (rec.passed ? ' · <b>All answers right</b>' : '') + '</p></div>';
    const res = st.result || {};
    const rows = qs.map(q => { const v = res[q.id]; const mark = v === 'right' ? '<span class="badge badge-success">Right</span>' : v === 'wrong' ? '<span class="badge badge-danger">Check again</span>' : '';
      return '<tr><td><b>' + esc(q.id) + '</b></td><td>' + esc(q.text) + (v === 'wrong' ? '<div class="muted-text">Hint: ' + esc(q.hint) + '</div>' : '') + (st.reveal ? '<div class="muted-text">Answer: <b>' + esc(q.kind === 'aed' ? Number(q.value).toFixed(2) : q.value) + '</b> · ' + esc(q.formula) + '</div>' : '') + '</td>' +
        '<td><label class="sr-only" for="xl_a_' + esc(q.id) + '">Answer ' + esc(q.id) + '</label><input id="xl_a_' + esc(q.id) + '" data-xl="' + esc(q.id) + '" value="' + esc(st.typed[q.id] || '') + '" inputmode="' + (q.kind === 'text' ? 'text' : 'decimal') + '" style="width:9rem"></td><td>' + mark + '</td></tr>'; }).join('');
    const canReveal = rec.failed >= X().MAX_FREE_TRIES || ctx.role === 'admin';
    return intro + sel + '<div class="panel"><h2>Questions</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Question</th><th>Your answer</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p><button type="button" class="btn btn-primary" data-uae-action="xl-check">Check my answers</button>' + (canReveal ? ' <button type="button" class="btn" data-uae-action="xl-reveal">Show the answers</button>' : '') + '</p></div>';
  }
  function sync() { document.querySelectorAll('#uaeRoot [data-xl]').forEach(el => { st.typed[el.getAttribute('data-xl')] = el.value; }); }
  function change(ev, ctx) {
    const t = ev.target; if (t.getAttribute && t.getAttribute('data-xlsel') === 'run') { st.runId = t.value; const rec = store()[keyOf(ctx)]; st.typed = rec && rec.typed ? Object.assign({}, rec.typed) : {}; st.result = null; st.reveal = false; st.msg = ''; ctx.redraw(); return true; }
    if (t.getAttribute && t.getAttribute('data-xl')) { sync(); return true; } return false;
  }
  function click(a, b, ctx) {
    if (a.indexOf('xl-') !== 0) return false; sync(); const r = run(ctx); if (!r) return true;
    if (a === 'xl-download') {
      const org = (root.Shell && root.Shell.ORG && root.Shell.ORG.companies || []).find(c => c.id === 'AE-01'); const p = X().pack(r, ctx.emps, { company: org ? org.name : '' });
      try { const url = URL.createObjectURL(new Blob([X().xlsx(p.sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); const an = document.createElement('a'); an.href = url; an.download = p.fileName; document.body.appendChild(an); an.click(); an.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) { /* jsdom */ }
      st.msg = 'Excel data pack downloaded: ' + p.fileName; Toast.show(st.msg, 'success'); ctx.redraw(); return true;
    }
    if (a === 'xl-reveal') { const rec = store()[keyOf(ctx)] || { failed: 0 }; if (rec.failed >= X().MAX_FREE_TRIES || ctx.role === 'admin') { st.reveal = true; ctx.redraw(); } return true; }
    if (a === 'xl-check') {
      const qs = X().questions(r, ctx.emps), res = {}; qs.forEach(q => { res[q.id] = X().checkAnswer(q, st.typed[q.id]); });
      const vals = Object.keys(res).map(k => res[k]); if (vals.every(v => v === 'empty')) { Toast.show('Type at least one answer first.', 'error'); return true; }
      st.result = res; const all = store(), k = keyOf(ctx), rec = all[k] || { checks: 0, failed: 0, passed: false };
      rec.checks += 1; const right = vals.filter(v => v === 'right').length; if (right === qs.length) rec.passed = true; else rec.failed += 1; rec.typed = Object.assign({}, st.typed); rec.lastRight = right; rec.at = new Date().toISOString(); all[k] = rec; Storage.set(KEY, all);
      st.msg = right + ' of ' + qs.length + ' answers are right.'; Toast.show(st.msg, right === qs.length ? 'success' : 'info'); ctx.redraw(); return true;
    }
    return false;
  }
  root.AccExcelUI = { html, click, change, _state: () => st, _reset: () => { st = { runId: '', typed: {}, result: null, reveal: false, msg: '' }; } };
})(typeof self !== 'undefined' ? self : this);
