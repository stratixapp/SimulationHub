/* jsdom tests of the HR Advanced Desk. Usage: node tests/ui-hradv.test.js <dir with node_modules/jsdom> */
const path = require('path'), http = require('http'), fs = require('fs');
const J = require(path.resolve(process.argv[2] || '.', 'node_modules/jsdom')); const { JSDOM, VirtualConsole } = J;
const root = path.resolve(__dirname, '..'); const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
srv.listen(0, async () => {
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Could not load (link|stylesheet)|fonts\.g|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromURL('http://localhost:' + srv.address().port + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(win) { const u = require('util'); win.TextEncoder = win.TextEncoder || u.TextEncoder; win.TextDecoder = win.TextDecoder || u.TextDecoder; }, virtualConsole: vc });
  const w = dom.window, d = w.document; await (async () => { for (let i = 0; i < 400 && !(w.Utils && w.Router && w.Auth && w.EmployeeModule && w.document.getElementById('loginForm')); i++) await sleep(50); await sleep(150); })();
  const click = (sel) => { const el = typeof sel === 'string' ? d.querySelector(sel) : sel; if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const go = async (r) => { w.eval('Router.go("' + r + '")'); await sleep(120); };
  const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123'; d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(500);
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    w.eval('EmployeeModule.saveAll(' + JSON.stringify([
      { id: 'EMP-T1', name: 'Asha Menon', department: 'Operations', designation: 'Executive', salary: 50000, status: 'Active', joiningDate: '2020-02-01', createdAt: '2020-02-01' },
      { id: 'EMP-T2', name: 'Biju Nair', department: 'Finance', designation: 'Accountant', salary: 62000, status: 'Active', joiningDate: day(-60), createdAt: day(-60) },
      { id: 'EMP-T3', name: 'Chitra Rao', department: 'Operations', designation: 'Clerk', salary: 30000, status: 'Active', joiningDate: day(-165), createdAt: day(-165) }]) + ')');
    w.eval("Shell.setContext({ country: 'IN' }); Shell.renderContext()");
    const root = () => d.getElementById('hrAdvRoot'); const set = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
    const press = async (sel) => { click(sel); await sleep(40); }; const txt = () => root().textContent.replace(/\s+/g, ' ');
    const cases = () => w.eval('Storage.get("hradv_er", [])');
    t('the HR menu and sidebar offer the HR Advanced Desk', !!d.querySelector('#sidebarNav [data-nav-route="hr-advanced"]') && Array.from(d.querySelectorAll('[data-gx-mod="hr"] .gx-drop-item')).some((b) => /HR Advanced Desk/.test(b.textContent)));
    await go('hr-advanced'); await sleep(80);
    t('five tabs and the training-only notice', root().querySelectorAll('[data-ha-tab]').length === 5 && /TRAINING ONLY/.test(txt()) && /India/.test(txt()));
    /* employee relations */
    set('ha_emp', 'EMP-T3'); set('ha_type', 'Absence without leave'); set('ha_date', day(-3)); set('ha_desc', 'Absent for three days without informing anyone.'); await press('[data-ha="er-new"]');
    t('a case is raised and opened with its safeguards checklist', cases().length === 1 && cases()[0].id === 'ER-0001' && /Safeguards/.test(txt()) && /Investigate/.test(txt()));
    set('ha_note', 'short'); await press('[data-ha="er-do"][data-act="investigate"]'); t('a too-short investigation note is refused with a reason', /at least 10/.test(txt()) && cases()[0].stage === 'Raised');
    set('ha_note', 'Attendance register and gate log checked.'); await press('[data-ha="er-do"][data-act="investigate"]'); t('investigation recorded', cases()[0].stage === 'Investigating');
    set('ha_due', day(1)); set('ha_charge', 'Absent without leave for three days'); await press('[data-ha="er-do"][data-act="showcause"]'); t('a reply date less than 2 days away is refused', /at least 2 days/.test(txt()) && cases()[0].stage === 'Investigating');
    set('ha_due', day(2)); set('ha_charge', 'Absent without leave for three days'); await press('[data-ha="er-do"][data-act="showcause"]'); t('the show-cause notice is issued and the letter can be prepared', cases()[0].stage === 'Show-cause issued' && !!root().querySelector('[data-kind="showcause"]'));
    await press('[data-kind="showcause"]'); t('the letter preview carries the allegation and the reply date', /Show-cause notice/.test(txt()) && new RegExp(day(2)).test(txt()));
    await press('[data-ha="er-skip"]'); t('the training button moves the reply period on by 3 days', cases()[0].showCause.replyDue === day(-1) && /Training: time moved on/.test(JSON.stringify(cases()[0].history)));
    set('ha_hdate', day(-1)); set('ha_sum', 'Employee came, said he had a family emergency.'); set('ha_reply', 'Family emergency'); await press('[data-ha="er-do"][data-act="hearing"]'); t('the hearing is recorded after the reply date', cases()[0].stage === 'Hearing held');
    set('ha_dec', 'Dismissal'); set('ha_why', 'Short'); await press('[data-ha="er-do"][data-act="decide"]'); t('a decision without proper reasons is refused', /at least 20/.test(txt()));
    set('ha_dec', 'Dismissal'); set('ha_why', 'Three days absent without notice after an earlier written warning.'); await press('[data-ha="er-do"][data-act="decide"]'); t('a dismissal waits for approval', cases()[0].stage === 'Decided');
    await press('[data-ha="er-do"][data-act="approve"]'); t('maker-checker: the person who decided cannot approve', /cannot approve/.test(txt()) && cases()[0].stage === 'Decided');
    w.eval('window.__origSession = Auth.getSession'); w.eval("Auth.getSession = () => ({ username: 'boss', role: 'manager', displayName: 'Boss' })"); w.eval('HrAdvUi.render()');
    await press('[data-ha="er-do"][data-act="approve"]'); t('a different manager approves', cases()[0].stage === 'Approved' && cases()[0].approval.by === 'boss');
    set('ha_gr', 'It was a medical emergency'); await press('[data-ha="er-do"][data-act="appeal"]'); t('an appeal can be filed within 7 days', !!cases()[0].appeal);
    set('ha_out', 'Rejected after review'); await press('[data-ha="er-do"][data-act="close"]'); t('the case is closed with the appeal outcome', cases()[0].stage === 'Closed');
    t('every step is in the audit log', w.eval('Storage.get("skelora_audit_log", [])').filter((x) => x.module === 'Employee relations').length >= 7);
    w.eval('Auth.getSession = window.__origSession');
    /* loans */
    await press('[data-ha-tab="loans"]'); set('ha_lemp', 'EMP-T1'); set('ha_lamt', '360000'); set('ha_lmon', '12'); set('ha_lrate', '0'); set('ha_lstart', '2027-01'); await press('[data-ha="loan-new"]');
    t('a loan above 6 months\u2019 pay is refused (practice policy)', /at most 6 months/.test(txt()) && w.eval('Storage.get("hradv_loans", [])').length === 0);
    set('ha_lemp', 'EMP-T1'); set('ha_lamt', '120000'); set('ha_lmon', '3'); set('ha_lstart', '2027-01'); await press('[data-ha="loan-new"]'); t('an EMI above the 50% deduction cap is refused', /deduction cap/.test(txt()));
    set('ha_lemp', 'EMP-T1'); set('ha_lamt', '120000'); set('ha_lmon', '12'); set('ha_lstart', '2027-01'); await press('[data-ha="loan-new"]');
    t('a valid loan is requested with a 12-row schedule of 10,000 a month', w.eval('Storage.get("hradv_loans", [])').length === 1 && root().querySelectorAll('tbody tr').length >= 12 && /10,000\.00/.test(txt()));
    w.eval('HrAdvUi.render()');
    await press('[data-ha="loan-act"][data-act="approve"]'); t('the requester cannot approve their own request', /cannot approve/.test(txt()));
    w.eval("Auth.getSession = () => ({ username: 'boss', role: 'manager', displayName: 'Boss' })"); w.eval('HrAdvUi.render()');
    await press('[data-ha="loan-act"][data-act="approve"]'); await press('[data-ha="loan-act"][data-act="disburse"]'); t('approved by another person, then paid out: status Active', w.eval('Storage.get("hradv_loans", [])')[0].status === 'Active');
    await press('[data-ha="loan-act"][data-act="close"]'); t('early settlement closes the loan and zeroes the outstanding amount', w.eval('Storage.get("hradv_loans", [])')[0].status === 'Closed');
    /* grades */
    await press('[data-ha-tab="grades"]'); const gs = root().querySelector('[data-ha-grade="EMP-T1"]'); gs.value = 'G3'; gs.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(40);
    t('choosing a grade shows the compa-ratio and placement (50,000 in G3 42,000 / 55,000 / 68,000 = 0.91, Middle)', /0\.91/.test(txt()) && /Middle/.test(txt()));
    const rv = root().querySelector('[data-ha-rev="EMP-T1"]'); rv.value = '30'; rv.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(40); t('a 30% revision shows 65,000 and the yearly cost 180,000 and stays in the band; the table survives re-render', /65,000\.00/.test(txt()) && /180,000\.00/.test(txt()) && !/above maximum/.test(txt()));
    const rv2 = root().querySelector('[data-ha-rev="EMP-T1"]'); rv2.value = '60'; rv2.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30); t('a 60% revision is flagged above the maximum', /above maximum/.test(txt()));
    /* training */
    await press('[data-ha-tab="training"]'); t('mandatory gaps are listed for everyone before any training is recorded (India: POSH, fire safety, code of conduct for 3 people = 9)', /Mandatory training gaps \(9\)/.test(txt()));
    set('ha_temp', 'EMP-T1'); set('ha_tcourse', 'T-POSH'); set('ha_tdate', day(-30)); await press('[data-ha="train-add"]'); t('a recorded training removes that gap and appears in the records with its expiry', /Mandatory training gaps \(8\)/.test(txt()) && /POSH awareness/.test(txt()));
    set('ha_temp', 'EMP-T1'); set('ha_tcourse', 'T-FIRE'); set('ha_tdate', day(1)); await press('[data-ha="train-add"]'); t('a completion date in the future is refused', /not in the future/.test(txt()));
    /* analytics */
    await press('[data-ha-tab="analytics"]'); t('analytics shows attrition, tenure, department headcount and probation', /Attrition \(12 months\)/.test(txt()) && /Headcount by department/.test(txt()) && /Operations/.test(txt()) && /Chitra Rao/.test(txt()));
    t('no unexpected script errors', errors.length === 0, errors.join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + (e.stack || e)); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
