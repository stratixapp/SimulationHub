/* UI end-to-end test for the Exit & Settlement tab in jsdom. Usage: node tests/ui-exit.test.js <dir containing node_modules/jsdom> */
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
  const R = () => d.getElementById('uaeRoot').textContent; const as = async (u, role) => { w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"' + u + '", role:"' + role + '"}))'); w.eval('Router.go("uae-payroll")'); await sleep(60); };
  const stored = (suffix) => JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__' + suffix))) || 'null');
  const emp = (no) => stored('uae_employees').find(e => e.empNo === no);
  const openCase = (e, reason, given, lwd) => { const bk = d.querySelector('[data-uae-action="xc-back"]'); if (bk) click(bk); setv('uae_xn_emp', e); setv('uae_xn_reason', reason); setv('uae_xn_given', given); setv('uae_xn_lwd', lwd); click('[data-uae-action="xc-create"]'); };
  const prepare = () => { d.querySelectorAll('[data-uae-action="xc-asset"]').forEach(() => {}); for (let i = 0; i < 6; i++) { setv('uae_xa_st_' + i, 'Returned'); click('[data-uae-action="xc-asset"][data-i="' + i + '"]'); } setv('uae_xi_status', 'Completed'); setv('uae_xi_date', '2025-09-14'); setv('uae_xi_rating', '4'); click('[data-uae-action="xc-interview"]'); };
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123'; d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    click('[data-nav-route="uae-payroll"]'); await sleep(100); await as('hr', 'hr'); click('[data-tab="exit"]');
    t('Exit tab shows the gratuity workspace and the case list', !!d.getElementById('uae_gw_emp') && /No exit cases yet/.test(R()));
    setv('uae_gw_emp', 'UAE-E001'); setv('uae_gw_end', '2025-12-31'); setv('uae_gw_sc', 'resignation'); click('[data-uae-action="gw-calc"]');
    t('gratuity workspace: 1,402 days, 80.6630 eligible days, gross 32,265.21 on last basic 12,000.00', /1402/.test(R()) && /80\.6630/.test(R()) && /32,265\.21/.test(R()) && /12,000\.00/.test(R()));
    t('the workspace form keeps typed values after Calculate (employee, date, scenario)', d.getElementById('uae_gw_end').value === '2025-12-31' && d.getElementById('uae_gw_emp').value === 'UAE-E001' && d.getElementById('uae_gw_sc').value === 'resignation');
    t('workspace shows rule status/effective window, open issues, cross-check match and formula steps', /UAE-GRAT-2022 \(Needs Review, effective 2022-02-02/.test(R()) && /Open issues on this rule/.test(R()) && /matches/.test(R()) && /Formula steps/.test(R()));
    click('[data-uae-action="gw-compare"]'); t('compare shows both rule versions; legacy resignation band applies (21,510.14) with an out-of-window warning', /Current rule/.test(R()) && /Historical rule/.test(R()) && /21,510\.14/.test(R()) && /outside rule UAE-GRAT-LEGACY/.test(R()));
    setv('uae_gw_emp', 'UAE-E005'); setv('uae_gw_end', '2025-12-31'); click('[data-uae-action="gw-calc"]'); t('UAE national: gratuity workspace refuses (pension law)', /pension/i.test(R()));
    setv('uae_gw_emp', 'UAE-E001'); setv('uae_gw_end', '2021-01-01'); click('[data-uae-action="gw-calc"]'); t('end date before joining is rejected', /before start date/i.test(R()));
    // case 1
    openCase('UAE-E003', 'resignation', '', ''); t('opening a case without dates is refused', /Valid last working day|Date notice was given/.test(R()) && /No exit cases yet/.test(R()));
    setv('uae_xn_emp', 'UAE-E003'); setv('uae_xn_given', '2025-08-31'); setv('uae_xn_lwd', '2025-09-15'); click('[data-uae-action="xc-create"]');
    t('case opened in Draft with inputs form', /Draft/.test(R()) && !!d.getElementById('uae_xc_reason'));
    click('[data-uae-action="xc-calc"]');
    t('worksheet: net 19,258.91; gratuity 7,930.14; leave payout 11,328.77; notice allowance owed 3,500.00 (from end-of-service benefits)', /19,258\.91/.test(R()) && /7,930\.14/.test(R()) && /11,328\.77/.test(R()) && /NOTICE_ALLOWANCE_OWED/.test(R()) && /3,500\.00/.test(R()));
    t('every line carries a basis tag; due date 2025-09-29 (14 days, Art. 53)', /statutory/.test(R()) && /contractual/.test(R()) && /2025-09-29/.test(R()));
    t('rule pinning and disclaimer shown', /Pinned rules: .*UAE-GRAT-2022 \(Needs Review\)/.test(R()) && /TRAINING \/ SIMULATED/.test(R()));
    click('[data-uae-action="xc-submit"]'); t('submit blocked while asset items are Pending', /asset item\(s\) still Pending/.test(R()));
    for (let i = 0; i < 6; i++) { setv('uae_xa_st_' + i, 'Returned'); click('[data-uae-action="xc-asset"][data-i="' + i + '"]'); }
    click('[data-uae-action="xc-submit"]'); t('submit blocked until the exit interview is recorded', /exit interview/i.test(R()));
    setv('uae_xi_status', 'Completed'); setv('uae_xi_date', '2025-09-14'); setv('uae_xi_rating', '9'); click('[data-uae-action="xc-interview"]'); t('invalid rating rejected', /Rating 1–5/.test(R()));
    setv('uae_xi_rating', '4'); click('[data-uae-action="xc-interview"]'); click('[data-uae-action="xc-submit"]'); t('submitted: Pending Approval', /Pending Approval/.test(d.querySelector('#uaeRoot h2').textContent));
    click('[data-uae-action="xc-approve"]'); t('maker-checker: creator/submitter (hr) cannot approve', /must differ from the creator/.test(R()));
    await as('admin', 'admin'); click('[data-uae-action="xc-approve"]'); t('different user approves; status Approved', /Approved/.test(d.querySelector('#uaeRoot h2').textContent));
    t('inputs locked after approval', d.getElementById('uae_xc_reason').disabled === true && d.getElementById('uae_xc_lwd').disabled === true);
    t('Employee Master synchronised: status Exiting and last working day set', emp('UAE-E003').status === 'Exiting' && emp('UAE-E003').lastWorkingDay === '2025-09-15');
    click('[data-uae-action="xc-pay"]'); t('payment needs a date and a reference', /valid payment date|reference/i.test(R()));
    setv('uae_xp_date', '2025-09-30'); setv('uae_xp_ref', 'TRAIN-PAY-1'); click('[data-uae-action="xc-pay"]'); t('payment recorded as SIMULATED and flagged LATE vs 2025-09-29', /Paid/.test(d.querySelector('#uaeRoot h2').textContent) && /simulated/i.test(R()) && /LATE vs 2025-09-29/.test(R()));
    t('Employee Master now Exited', emp('UAE-E003').status === 'Exited');
    click('[data-uae-action="xc-close"]'); t('closing needs the experience certificate', /experience certificate/i.test(R()));
    t('experience certificate preview lists Art. 13(11) fields', /Date of commencement of work: 2023-06-12/.test(R()) && /Last wage: 7,000\.00 AED/.test(R()));
    click('[data-uae-action="xc-doc"][data-i="0"][data-st="Issued"]'); click('[data-uae-action="xc-close"]'); t('closing blocked while other documents are Pending', /documents are still Pending/.test(R()));
    click('[data-uae-action="xc-doc"][data-i="1"][data-st="Issued"]'); click('[data-uae-action="xc-doc"][data-i="2"][data-st="Issued"]'); click('[data-uae-action="xc-doc"][data-i="3"][data-st="N/A"]'); click('[data-uae-action="xc-close"]'); t('case closed', /Closed/.test(d.querySelector('#uaeRoot h2').textContent));
    // case 2: blocking exception, waiver, return to draft
    await as('hr', 'hr'); openCase('UAE-E001', 'employer-termination', '2026-02-01', '2026-02-20'); click('[data-uae-action="xc-calc"]');
    setv('uae_xd_desc', 'Staff loan'); setv('uae_xd_aed', '500'); setv('uae_xd_cat', 'loan'); setv('uae_xd_against', 'salary'); setv('uae_xd_consent', 'false'); click('[data-uae-action="xc-add-deduction"]'); click('[data-uae-action="xc-calc"]');
    t('loan without consent raises a blocking exception with a suggested correction', /DEDUCTION_NO_CONSENT/.test(R()) && /written consent on file/.test(R()));
    const waive = d.querySelector('[data-uae-action="xc-ex-waive"]'); const exId = waive.getAttribute('data-id'); click(waive); t('waiving needs a note', /note is required/i.test(R()));
    const blockId = Array.from(d.querySelectorAll('[data-uae-action="xc-ex-waive"]')).find(b => b.closest('tr').children[1].textContent === 'blocking').getAttribute('data-id'); setv('uae_xx_' + blockId, 'consent form being filed'); click('[data-uae-action="xc-ex-waive"][data-id="' + blockId + '"]'); t('blocking exception waived with a note', /Waived/.test(R()) && /consent form being filed/.test(R()));
    prepare(); click('[data-uae-action="xc-submit"]'); t('submit succeeds once the blocking exception is waived', /Pending Approval/.test(d.querySelector('#uaeRoot h2').textContent));
    await as('admin', 'admin'); click('[data-uae-action="xc-reject-start"]'); click('[data-uae-action="xc-reject-ok"]'); t('returning to Draft needs a reason', /reason is required/i.test(R()));
    setv('uae_xr_reason', 'notice date wrong'); click('[data-uae-action="xc-reject-ok"]'); t('returned to Draft; worksheet cleared', /Draft/.test(d.querySelector('#uaeRoot h2').textContent) && /Not calculated yet/.test(R()));
    t('employee master untouched for a case that never reached Approved', emp('UAE-E001').lastWorkingDay === undefined && emp('UAE-E001').status === 'Active');
    // unsupported
    await as('hr', 'hr'); openCase('UAE-E005', 'resignation', '2025-08-31', '2025-09-30'); click('[data-uae-action="xc-calc"]');
    t('UAE national: no gratuity line, no blocking UNSUPPORTED_REGIME; NATIONAL_PENSION_EOSB warning, salary and leave payout listed', !/UNSUPPORTED_REGIME/.test(R()) && !/GRATUITY\b.*End-of-service gratuity/.test(R()) && /NATIONAL_PENSION_EOSB/.test(R()) && /SAL_BASIC/.test(R()) && /LEAVE_PAYOUT/.test(R()));
    // output encoding
    w.eval('(function(){var e=Storage.get("uae_employees",[]); e[1].name="<img src=x onerror=window.__xx=1>"; Storage.set("uae_employees",e);})()'); await as('hr', 'hr'); click('[data-uae-action="xc-back"]'); t('HTML in an employee name is encoded on the exit screens', !w.__xx && !d.querySelector('#uaeRoot img') && R().includes('<img src=x'));
    t('case list shows all cases with their statuses', d.querySelectorAll('#uaeRoot .table-panel tbody tr').length === 3);
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"m", role:"manager"}))'); w.eval('Router.go("uae-payroll")'); await sleep(60); t('manager role cannot open the UAE lab', d.getElementById('view-uae-payroll').hidden === true);
    t('no unexpected script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
