/* UI end-to-end test: WPS lab, payslips (admin/HR) and employee self-service. Usage: node tests/ui-wps.test.js <dir containing node_modules/jsdom> */
const path = require('path'), http = require('http'), fs = require('fs');
const J = require(path.resolve(process.argv[2] || '.', 'node_modules/jsdom')); const { JSDOM, VirtualConsole } = J;
const root = path.resolve(__dirname, '..'); const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
srv.listen(0, async () => {
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Could not load (link|stylesheet)|fonts\.g|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromURL('http://localhost:' + srv.address().port + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(win) { const u = require('util'); win.TextEncoder = win.TextEncoder || u.TextEncoder; win.TextDecoder = win.TextDecoder || u.TextDecoder; }, virtualConsole: vc });
  const w = dom.window, d = w.document; await (async () => { for (let i = 0; i < 400 && !(w.Utils && w.Router && w.Auth && w.EmployeeModule && w.document.getElementById('loginForm')); i++) await sleep(50); await sleep(150); })();
  const click = (sel) => { const el = typeof sel === 'string' ? d.querySelector(sel) : sel; if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const setv = (id, v) => { const el = d.getElementById(id); if (!el) throw new Error('missing #' + id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const R = () => d.getElementById('uaeRoot').textContent; const MY = () => d.getElementById('uaeMyRoot').textContent; const status = () => (d.getElementById('wpsStatus') || {}).textContent;
  const as = async (u, role) => { w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"' + u + '", role:"' + role + '"}))'); w.eval('Router.go("uae-payroll")'); await sleep(60); };
  const waiveAll = () => { for (let g = 0; g < 20; g++) { const b = Array.from(d.querySelectorAll('[data-uae-action="ex-waive"]')).find(x => x.closest('tr').children[1].textContent === 'blocking'); if (!b) break; setv('uae_exn_' + b.getAttribute('data-id'), 'training waiver'); click(b); } };
  const text = async (blob) => new Promise((res) => { const fr = new w.FileReader(); fr.onload = () => res(fr.result); fr.readAsText(blob); });
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123'; d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    click('[data-nav-route="uae-payroll"]'); await sleep(100); await as('hr', 'hr'); click('[data-tab="wps"]');
    t('WPS tab with no approved run: clear empty state and the TRAINING banner', /No payroll-approved run yet/.test(R()) && /NOT A WPS SIF FILE/.test(R()) && d.querySelector('[data-uae-action="wps-open"]').disabled === true);
    // approved payroll run through the UI
    click('[data-tab="runs"]'); setv('uae_newRunMonth', '2026-01'); click('[data-uae-action="run-create"]'); for (let i = 0; i < 6; i++) click('[data-uae-action="run-advance"]'); waiveAll(); click('[data-uae-action="run-advance"]'); click('[data-uae-action="run-advance"]');
    await as('admin', 'admin'); click('[data-uae-action="run-approve-manager"]'); click('[data-uae-action="run-advance"]'); await as('finance', 'admin'); click('[data-uae-action="run-approve-payroll"]'); click('[data-uae-action="run-advance"]');
    t('run reached Generate Payslips', /Generate Payslips/.test(d.querySelector('[aria-current="step"]').textContent));
    await as('hr', 'hr'); click('[data-tab="wps"]'); t('the approved run is offered for WPS preparation', /2026-01/.test(d.getElementById('uae_wps_run').textContent));
    click('[data-uae-action="wps-open"]'); t('batch created in Draft', status() === 'Draft');
    click('[data-uae-action="wps-prepare"]'); t('prepared: Validated, 6 records, reconciliation 66,112.10 with zero differences', status() === 'Validated' && /Payment records \(6\)/.test(R()) && (R().match(/66,112\.10/g) || []).length >= 2 && /0 ✓/.test(R()) && /0\.00 ✓/.test(R()));
    t('TRAINING / not-a-SIF wording is on the page', /NOT A WPS SIF FILE/.test(R()) && /does not submit payroll to a bank, MOHRE or any authority/.test(R()));
    // faults and corrections
    setv('uae_wps_f_kind', 'bad-payment-id'); setv('uae_wps_f_emp', 'UAE-E002'); click('[data-uae-action="wps-fault"]');
    t('fault injected → Validation failed; error list names record, field, issue and correction; submit is disabled', status() === 'Validation failed' && /INVALID_PAYMENT_ID/.test(R()) && /synthetic format/.test(R()) && d.querySelector('[data-uae-action="wps-submit"]').disabled === true);
    click('[data-uae-action="wps-edit"][data-emp="UAE-E002"]'); setv('uae_wps_pid', 'TRAINING-IBAN-0002'); click('[data-uae-action="wps-save"]'); t('a correction without a reason is refused and the typed value is kept', /reason is required/i.test(R()) && d.getElementById('uae_wps_pid').value === 'TRAINING-IBAN-0002');
    setv('uae_wps_reason', 'restored from Employee Master'); click('[data-uae-action="wps-save"]'); t('correction with a reason → Validated again', status() === 'Validated');
    setv('uae_wps_f_kind', 'duplicate-record'); setv('uae_wps_f_emp', 'UAE-E003'); click('[data-uae-action="wps-fault"]'); t('duplicate record detected (DUPLICATE_RECORD and total/count mismatch)', /DUPLICATE_RECORD/.test(R()) && /COUNT_MISMATCH/.test(R()) && /TOTAL_MISMATCH/.test(R()));
    const rows = d.querySelectorAll('[data-uae-action="wps-remove"]'); const last = rows[rows.length - 1]; setv('uae_wps_rm_' + last.getAttribute('data-i'), 'duplicate line'); click(last); t('duplicate removed with a reason → Validated', status() === 'Validated' && /Payment records \(6\)/.test(R()));
    setv('uae_wps_f_kind', 'missing-record'); setv('uae_wps_f_emp', 'UAE-E004'); click('[data-uae-action="wps-fault"]'); t('missing record is reported and can be restored from payroll', /MISSING_PAYMENT_RECORD/.test(R()) && !!d.querySelector('[data-uae-action="wps-restore"]'));
    click('[data-uae-action="wps-restore"]'); t('restored → Validated', status() === 'Validated');
    setv('uae_wps_f_kind', 'wrong-amount'); setv('uae_wps_f_emp', 'UAE-E001'); click('[data-uae-action="wps-fault"]'); t('wrong amount → AMOUNT_MISMATCH and the register comparison says DIFFERS', /AMOUNT_MISMATCH/.test(R()) && /DIFFERS/.test(R()));
    click('[data-uae-action="wps-prepare"]'); t('re-preparing from payroll discards the fault', status() === 'Validated' && /discarded/.test(R()));
    // simulated submission / rejection
    click('[data-uae-action="wps-submit"]'); t('submitted in the simulation only', status() === 'Simulated submitted');
    setv('uae_wps_rej_emp', 'UAE-E003'); setv('uae_wps_rej_code', 'SIM-001'); click('[data-uae-action="wps-reject"]'); t('simulated rejection with a fictitious training code', status() === 'Simulated rejected' && /SIM-001/.test(R()) && /TRAINING: account not found/.test(R()));
    click('[data-uae-action="wps-submit"]'); t('resubmit blocked until the rejected record is corrected', /Correct every rejected record/.test(R()));
    click('[data-uae-action="wps-edit"][data-emp="UAE-E003"]'); setv('uae_wps_bank', 'Dot Training Bank (fictional)'); setv('uae_wps_reason', 'account re-verified'); click('[data-uae-action="wps-save"]'); t('rejected record corrected with a reason', /Corrected — account re-verified/.test(R()));
    click('[data-uae-action="wps-submit"]'); click('[data-uae-action="wps-accept"]'); t('resubmitted and accepted IN THE SIMULATION; batch locked', status() === 'Simulated accepted' && d.querySelector('[data-uae-action="wps-prepare"]').disabled === true && !d.querySelector('[data-uae-action="wps-edit"]'));
    t('audit trail lists every attempt and action', (R().match(/Training fault injected/g) || []).length >= 4 && /Record corrected/.test(R()) && /Record removed/.test(R()) && /Resubmitted \(SIMULATED\)/.test(R()) && /ACCEPTED \(training only/.test(R()));
    w.URL.createObjectURL = (b) => { w.__blob = b; return 'blob:test'; }; w.URL.revokeObjectURL = () => {}; click('[data-uae-action="wps-csv"]'); await sleep(50); const csv = w.__blob ? await text(w.__blob) : '';
    t('downloaded CSV is the TRAINING register: labelled, 6 rows, formatted amounts', /^# TRAINING \/ SIMULATED — NOT A WPS SIF FILE/.test(csv) && csv.trim().split(/\r?\n/).length === 10 && /UAE-E002,.*6500\.00/.test(csv));
    // payslips admin/HR
    click('[data-tab="payslips"]'); t('payslip list shows all six employees for HR', d.querySelectorAll('#uaeRoot tbody tr').length === 6);
    click('[data-uae-action="ps-view"][data-emp="UAE-E002"]'); t('payslip preview has the required sections and the simulated payment status', !!d.getElementById('uaePayslipPaper') && /Omar Siddiq/.test(R()) && /Net payable/.test(R()) && /6,500\.00/.test(R()) && /Paid \(SIMULATED — no money moved\)/.test(R()) && /Calculation notes/.test(R()));
    let printed = 0, classDuring = false; w.print = () => { printed++; classDuring = d.body.classList.contains('uae-printing'); }; click('[data-uae-action="ps-print"]'); t('Print targets only the payslip (print class set while printing)', printed === 1 && classDuring === true);
    w.__pdf = null; const origPdf = w.UaePayslip.payslipPdf; w.UaePayslip.payslipPdf = function (C, m) { const doc = origPdf(C, m); doc.save = function (n) { w.__pdf = { name: n, bytes: doc.output('arraybuffer').byteLength, pages: doc.getNumberOfPages() }; }; return doc; }; click('[data-uae-action="ps-pdf"]'); t('PDF export builds a vector PDF with a TRAINING file name', !!w.__pdf && w.__pdf.name === 'UAE-payslip-UAE-E002-2026-01-TRAINING.pdf' && w.__pdf.bytes > 1500 && w.__pdf.pages === 1);
    // employee self-service
    w.eval('(function(){var u=Auth.getUsers(); u.push({id:"USR-9001",username:"priya",password:"pw1",role:"employee",employeeId:null,displayName:"Priya",active:true,createdAt:Date.now(),workspace:"default"}); Storage.set(STORAGE_KEYS.users,u);})()');
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"priya", role:"employee"}))'); w.eval('Router.buildSidebar(); Router.go("uae-my-payslips")'); await sleep(80);
    t('employee sidebar offers My UAE Payslips and the route opens', !!d.querySelector('[data-nav-route="uae-my-payslips"]') && d.getElementById('view-uae-my-payslips').hidden === false);
    t('the employee sees exactly one payslip: their own (UAE-E003)', d.querySelectorAll('#uaeMyRoot tbody tr').length === 1 && /UAE-E003/.test(MY()) && !/UAE-E001|Layla|Omar/.test(MY()));
    click('#uaeMyRoot [data-uae-action="ps-view"]'); t('own payslip opens with their data only', /Priya Nair/.test(MY()) && !!d.getElementById('uaePayslipPaper') && !/Layla|Omar|Tariq/.test(MY()));
    const fake = d.createElement('button'); fake.setAttribute('data-uae-action', 'ps-view'); fake.setAttribute('data-run', 'RUN-2026-01-01'); fake.setAttribute('data-emp', 'UAE-E001'); d.getElementById('uaeMyRoot').appendChild(fake); click(fake);
    t('tampering: requesting another employee\'s payslip shows Permission denied and leaks nothing', /Permission denied/.test(MY()) && !/Layla/.test(MY()) && !d.getElementById('uaeMyRoot').querySelector('#uaePayslipPaper') && d.querySelectorAll('#uaePayslipPaper').length === 0);
    w.__pdf = null; const fp = d.createElement('button'); fp.setAttribute('data-uae-action', 'ps-pdf'); d.getElementById('uaeMyRoot').appendChild(fp); click(fp); t('a forged PDF export of the forbidden selection is refused (nothing generated), and the admin\'s earlier selection is not exported either', w.__pdf === null);
    w.eval('Router.go("uae-payroll")'); await sleep(60); t('the employee cannot open the admin UAE lab', d.getElementById('view-uae-payroll').hidden === true);
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"layla", role:"manager"}))'); w.eval('Router.go("uae-my-payslips")'); await sleep(60); t('a manager cannot open the payslip self-service route', d.getElementById('view-uae-my-payslips').hidden === true);
    // employee master link + encoding
    await as('hr', 'hr'); click('[data-tab="employees"]'); click('[data-uae-action="edit"][data-emp="UAE-E002"]'); setv('uae_loginUser', 'LAYLA'); click('[data-uae-action="save-emp"]'); t('Employee Master refuses a login already linked to another employee', /already linked/.test(R()));
    click('[data-uae-action="cancel-emp"]'); w.eval('(function(){var e=Storage.get("uae_employees",[]); e[2].name="<img src=x onerror=window.__px=1>"; Storage.set("uae_employees",e);})()');
    const runs0 = JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__uae_runs')))); runs0[0].payslips.find(p => p.empNo === 'UAE-E003').name = '<img src=x onerror=window.__px=1>'; w.localStorage.setItem(Object.keys(w.localStorage).find(k => k.endsWith('__uae_runs')), JSON.stringify(runs0));
    click('[data-tab="payslips"]'); click('[data-uae-action="ps-view"][data-emp="UAE-E003"]'); t('HTML in a name is encoded on the payslip and the WPS screens', !w.__px && !d.querySelector('#uaeRoot img') && R().includes('<img src=x'));
    t('no unexpected script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
