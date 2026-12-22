/* UI test, Tally Check tab. Usage: node tests/ui-tally.test.js <jsdom-dir>
 * Starts a static server on the project folder, logs in as the seeded admin, opens the UAE Lab and exercises it. */
const path = require('path'), http = require('http'), fs = require('fs');
const { JSDOM } = require(path.resolve(process.argv[2] || '.', 'node_modules/jsdom'));
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
srv.listen(0, async () => {
  const port = srv.address().port; const errors = [];
  const vc = new (require(path.resolve(process.argv[2] || '.', 'node_modules/jsdom')).VirtualConsole)(); vc.on('jsdomError', e => { if (!/Could not load (link|stylesheet)|fonts\.g|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromURL('http://localhost:' + port + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(win) { const u = require('util'); win.TextEncoder = win.TextEncoder || u.TextEncoder; win.TextDecoder = win.TextDecoder || u.TextDecoder; }, virtualConsole: vc });
  const w = dom.window, d = w.document; await (async () => { for (let i = 0; i < 400 && !(w.Utils && w.Router && w.Auth && w.EmployeeModule && w.document.getElementById('loginForm')); i++) await sleep(50); await sleep(150); })();
  const click = (sel) => { const el = typeof sel === 'string' ? d.querySelector(sel) : sel; if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const setv = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const as = async (u, role) => { w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"' + u + '", role:"' + role + '"}))'); w.eval('Router.go("uae-payroll")'); await sleep(60); };
  const R = () => d.getElementById('uaeRoot').textContent; const store = (suffix) => JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__' + suffix))) || 'null');
  const T = () => w.AccTally;
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123';
    d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    click('[data-nav-route="uae-payroll"]'); await sleep(100); await as('hr', 'hr');
    click('[data-tab="tally"]');
    t('before any run exists the tab explains what to do', /No payroll run has reached/.test(R()) && /real Tally/.test(R()));
    click('[data-tab="runs"]'); setv('uae_newRunMonth', '2026-01'); click('[data-uae-action="run-create"]');
    for (let i = 0; i < 14 && !/Review Exceptions/.test((d.querySelector('[aria-current="step"]') || {}).textContent || ''); i++) click('[data-uae-action="run-advance"]');
    click('[data-uae-action="run-back"]'); click('[data-tab="tally"]');
    const run = () => store('uae_runs')[0]; const emps = () => store('uae_employees'); const tasks = () => T().tasks(run(), emps()); const task = (id) => tasks().find(x => x.id === id);
    t('the tab lists the four accounting tasks for the run', ['accrual', 'wps-payment', 'gpssa-remittance', 'gratuity-provision'].every(id => !!d.querySelector('#tc_task option[value="' + id + '"]')));
    const f = T().payrollFacts(run()); const m = (x) => (x / 100).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    t('the task card shows the figures from the student’s own run, with no Dr/Cr wording', R().indexOf(m(f.netFils)) >= 0 && R().indexOf(m(f.employeeGpssaFils)) >= 0 && /Figures from your payroll run/.test(R()) && !/Dr \/ Cr hint|debit this/i.test(R()));
    t('the model solution is hidden from a non-admin who has not passed', !d.getElementById('tcKey'));
    const fill = (v, l, o) => { ['ledger', 'group', 'side', 'aed'].forEach(k => { const el = d.getElementById('tc_v' + v + '_l' + l + '_' + k); if (el && o[k] !== undefined) el.value = o[k]; }); };
    // wrong first attempt: Journal touching the bank
    d.getElementById('tc_task').value = 'wps-payment'; d.getElementById('tc_task').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30);
    d.getElementById('tc_v0_type').value = 'journal'; fill(0, 0, { ledger: 'Salary Payable', group: 'Current Liabilities', side: 'Dr', aed: m(f.netFils) }); fill(0, 1, { ledger: 'Mashreq', group: 'Bank Accounts', side: 'Cr', aed: m(f.netFils) });
    click('[data-uae-action="tc-check"]');
    t('Journal with a bank line is refused with the Tally-style rule and a hint', /Result: Entries need fixing/.test(R()) && /Cash and Bank ledgers cannot be used in a Journal/.test(R()) && /Hint:/.test(R()));
    t('a failed check is counted and stored for this user, run and task', (() => { const s = store('uae_tally'); const k = Object.keys(s).find(x => /wps-payment/.test(x)); return !!k && s[k].attempts === 1 && s[k].failed === 1 && s[k].passed === false; })());
    // second wrong attempt: wrong amount
    d.getElementById('tc_v0_type').value = 'payment'; fill(0, 0, { aed: m(f.netFils - 100) }); fill(0, 1, { aed: m(f.netFils - 100) }); click('[data-uae-action="tc-check"]');
    t('wrong amount: “Not matching yet”, hints shown, and the result panel does NOT contain the correct figure or an Expected column', /Not matching yet/.test(R()) && /✗ differs/.test(R()) && !/Expected<\/th>/.test(d.getElementById('tcResult').innerHTML) && d.getElementById('tcResult').textContent.indexOf(m(f.netFils)) < 0);
    t('reveal button is not offered after only two failed checks', !d.querySelector('[data-uae-action="tc-reveal"]') && /unlock after 3 failed checks/.test(R()));
    fill(0, 0, { aed: m(f.netFils - 200) }); fill(0, 1, { aed: m(f.netFils - 200) }); click('[data-uae-action="tc-check"]');
    t('after three failed checks the reveal button appears; clicking it shows expected vs yours with Dr/Cr', !!d.querySelector('[data-uae-action="tc-reveal"]')); click('[data-uae-action="tc-reveal"]');
    t('revealed table has the expected net pay on the liability row', /Expected/.test(d.getElementById('tcResult').textContent) && d.getElementById('tcResult').textContent.indexOf(m(f.netFils)) >= 0);
    // correct attempt
    fill(0, 0, { aed: m(f.netFils) }); fill(0, 1, { aed: m(f.netFils) }); click('[data-uae-action="tc-check"]');
    t('correct entry passes, the model solution unlocks and attempts show 4 with Passed', /Result: Matches the model/.test(R()) && !!d.getElementById('tcKey') && /Passed/.test(R()) && /Attempts: 4/.test(R()));
    // accrual in two vouchers with different names
    d.getElementById('tc_task').value = 'accrual'; d.getElementById('tc_task').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30);
    const key = T().answerKey(task('accrual'))[0]; key.lines.forEach((x, j) => { if (j >= 2) click('[data-uae-action="tc-add-line"][data-v="0"]'); });
    key.lines.forEach((x, j) => fill(0, j, { ledger: x.ledger + ' (mine)', group: x.group, side: x.side, aed: String(x.fils / 100) })); click('[data-uae-action="tc-check"]');
    t('accrual typed in the UI with the student’s own ledger names passes', /Result: Matches the model/.test(R()), R().slice(R().indexOf('Result'), R().indexOf('Result') + 300));
    // remove-line guard and voucher management
    click('[data-uae-action="tc-add-voucher"]'); t('a second voucher can be added', !!d.getElementById('tc_v1_type')); click('[data-uae-action="tc-del-voucher"][data-v="1"]'); t('and removed again', !d.getElementById('tc_v1_type'));
    d.getElementById('tc_task').value = 'gpssa-remittance'; d.getElementById('tc_task').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30);
    click('[data-uae-action="tc-del-line"][data-v="0"][data-l="0"]'); click('[data-uae-action="tc-del-line"][data-v="0"][data-l="0"]');
    t('a voucher keeps at least two lines', d.querySelectorAll('#tc_v0_l0_ledger, #tc_v0_l1_ledger').length === 2);
    // markup injection
    d.getElementById('tc_v0_type').value = 'payment'; fill(0, 0, { ledger: '<img src=x onerror=alert(1)>', group: 'Current Liabilities', side: 'Dr', aed: '1' }); fill(0, 1, { ledger: 'B', group: 'Bank Accounts', side: 'Cr', aed: '1' }); click('[data-uae-action="tc-check"]');
    t('markup typed as a ledger name is escaped (no <img> element created)', d.querySelectorAll('#uaeRoot img').length === 0);
    t('every entry control has a label or aria-label', Array.from(d.querySelectorAll('#uaeRoot [data-tc]')).every(el => el.getAttribute('aria-label') || d.querySelector('label[for="' + el.id + '"]')));
    // persistence of the last attempt when coming back
    click('[data-tab="rules"]'); click('[data-tab="tally"]'); t('coming back keeps the draft vouchers', d.getElementById('tc_v0_l1_ledger').value === 'B');
    // admin sees the key without passing
    await as('admin', 'admin'); click('[data-tab="tally"]'); d.getElementById('tc_task').value = 'gratuity-provision'; d.getElementById('tc_task').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30);
    t('an admin (instructor) sees the model solution for a task that has not been attempted', !!d.getElementById('tcKey') && /instructor/.test(d.getElementById('tcKey').textContent));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
