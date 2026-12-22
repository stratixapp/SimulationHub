/* UI smoke test in jsdom against the real index.html. Usage: node tests/ui-smoke.test.js <jsdom-dir>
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
  try {
    t('page loaded, login form present', !!d.getElementById('loginForm'));
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123';
    d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    const navItem = d.querySelector('[data-nav-route="uae-payroll"]');
    t('admin sidebar shows UAE Payroll Lab', !!navItem);
    t('existing nav items still present (employee, payroll, settlement)', ['employee', 'payroll', 'settlement', 'vacancy'].every(r => d.querySelector('[data-nav-route="' + r + '"]')));
    click(navItem); await sleep(200);
    t('UAE view is visible and others hidden', d.getElementById('view-uae-payroll').hidden === false && d.getElementById('view-dashboard').hidden === true);
    t('breadcrumb shows title', d.getElementById('breadcrumbCurrent').textContent === 'UAE Payroll Lab');
    t('training banner shown', /TRAINING \/ SIMULATED/.test(d.getElementById('uaeRoot').textContent));
    t('config tab renders with regime select', !!d.getElementById('uae_regime'));
    // config validation
    setv('uae_cutOffDay', '0'); click('[data-uae-action="save-config"]');
    t('invalid cut-off day shows inline error', /1–31/.test(d.getElementById('uaeRoot').textContent));
    setv('uae_cutOffDay', '20'); setv('uae_policyVersion', 'POLICY-TEST'); click('[data-uae-action="save-config"]');
    t('valid config saves and persists', JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__uae_config')))).policyVersion === 'POLICY-TEST');
    // free zone unsupported banner
    setv('uae_regime', 'free-zone'); setv('uae_freeZoneName', 'Practice Free Zone Authority'); click('[data-uae-action="save-config"]');
    t('free-zone shows unsupported-regime warning', /unsupported/.test(d.getElementById('uaeRoot').textContent));
    setv('uae_regime', 'mainland-private'); click('[data-uae-action="save-config"]');
    // employees
    click('[data-tab="employees"]');
    t('6 seeded employees listed', d.querySelectorAll('#uaeEmpBody tr').length === 6);
    t('only the free-zone employee shows an Unsupported engine; the national shows "Supported (no gratuity)"', d.querySelectorAll('#uaeEmpBody strong').length === 1 && /Supported \(no gratuity\)/.test(d.getElementById('uaeEmpBody').innerHTML));
    setv('uaeSearch', 'priya'); t('search filters to 1 row', d.querySelectorAll('#uaeEmpBody tr').length === 1);
    setv('uaeSearch', 'zzz'); t('search with no match shows empty state', /No employees match/.test(d.getElementById('uaeEmpBody').textContent));
    setv('uaeSearch', '');
    click('[data-uae-action="add"]'); click('[data-uae-action="save-emp"]');
    t('empty new-employee form shows validation errors', d.querySelectorAll('#uaeRoot .field-error').length >= 8);
    setv('uae_empNo', 'UAE-E001'); setv('uae_name', 'Test Person'); setv('uae_department', 'QA'); setv('uae_title', 'Tester'); setv('uae_joinDate', '2026-01-05'); setv('uae_contractStart', '2026-01-05'); setv('uae_contractEnd', '2028-01-04'); setv('uae_basic', '3000'); setv('uae_iban', 'TRAINING-IBAN-0007');
    click('[data-uae-action="save-emp"]'); t('duplicate employee number rejected', /already exists/.test(d.getElementById('uaeRoot').textContent));
    setv('uae_empNo', 'UAE-E007'); click('[data-uae-action="save-emp"]'); await sleep(100);
    t('new employee saved and listed (7 rows)', d.querySelectorAll('#uaeEmpBody tr').length === 7);
    click('[data-uae-action="edit"][data-emp="UAE-E007"]'); setv('uae_basic', '3500'); click('[data-uae-action="save-emp"]');
    t('edit persists new basic salary', /3,500\.00/.test(d.getElementById('uaeEmpBody').textContent));
    click('[data-uae-action="delete"][data-emp="UAE-E001"]'); await sleep(50);
    t('deleting a manager with reports is blocked (still 7 rows, no confirm opened)', d.querySelectorAll('#uaeEmpBody tr').length === 7 && d.getElementById('confirmOverlay').hidden === true);
    click('[data-uae-action="delete"][data-emp="UAE-E007"]'); await sleep(50); t('delete opens the app confirm dialog', d.getElementById('confirmOverlay').hidden === false);
    click('#confirmOkBtn'); await sleep(100); t('confirmed delete removes the row (6 rows)', d.querySelectorAll('#uaeEmpBody tr').length === 6);
    // XSS output encoding
    click('[data-uae-action="add"]'); setv('uae_empNo', 'UAE-E008'); setv('uae_name', '<img src=x onerror=window.__xss=1>'); setv('uae_department', 'QA'); setv('uae_title', 'T'); setv('uae_joinDate', '2026-01-05'); setv('uae_contractStart', '2026-01-05'); setv('uae_contractEnd', '2028-01-04'); setv('uae_basic', '3000'); setv('uae_iban', 'TRAINING-IBAN-0008'); click('[data-uae-action="save-emp"]');
    t('HTML in name is encoded, not executed', !w.__xss && !d.querySelector('#uaeEmpBody img') && /<img/.test(d.getElementById('uaeEmpBody').textContent));
    // rules
    click('[data-tab="rules"]');
    const rows = d.querySelectorAll('#uaeRoot tbody tr');
    t('rules library lists every rule incl. WPS placeholder', rows.length === w.UaeRules.RULES.length && /UAE-WPS-SIF/.test(d.getElementById('uaeRoot').textContent));
    t('official source link is https + noopener', !!d.querySelector('#uaeRoot a[href^="https://u.ae/"][rel~="noopener"]'));
    t('no rule displays as Verified', !/>Verified</.test(d.getElementById('uaeRoot').innerHTML));
    // ---- Phase 4a: salary structure ----
    const chg = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
    const R = () => d.getElementById('uaeRoot').textContent;
    click('[data-tab="structure"]');
    t('structure tab renders employee + month selectors', !!d.getElementById('uae_structEmp') && !!d.getElementById('uae_structMonth'));
    chg('uae_structMonth', '2026-01'); t('preview: Jan 2026 gross for UAE-E001 is 17,500.00', /Gross \(wage\): 17,500\.00/.test(R()));
    chg('uae_structEmp', 'UAE-E002'); chg('uae_structMonth', '2025-10'); t('preview: mid-month joiner basic pro-rated to 2,322.58', /2,322\.58/.test(R()));
    chg('uae_structEmp', 'UAE-E001'); chg('uae_structMonth', '2026-01');
    click('[data-uae-action="comp-add"]'); click('[data-uae-action="save-comp"]');
    t('empty component form shows validation errors', d.querySelectorAll('#uaeRoot .field-error').length >= 3);
    setv('uae_code', 'incent'); setv('uae_description', 'Q1 incentive'); d.getElementById('uae_category').value = 'commission'; d.getElementById('uae_frequency').value = 'per-period'; setv('uae_amount', '1000'); setv('uae_effectiveFrom', '2026-01-10');
    d.getElementById('uae_gratuityBase').value = 'true'; click('[data-uae-action="save-comp"]');
    t('gratuity-base flag on a non-basic component is rejected', /Only the basic-salary/.test(R()));
    d.getElementById('uae_gratuityBase').value = 'false'; click('[data-uae-action="save-comp"]');
    t('component saved as Draft and excluded from the preview with a warning', /Draft/.test(R()) && /Gross \(wage\): 17,500\.00/.test(R()) && /PENDING_COMPONENT/.test(R()));
    click('[data-uae-action="comp-submit"]'); t('submitted → Pending Approval', /Pending Approval/.test(R()));
    click('[data-uae-action="comp-approve"]'); t('maker-checker: creator (admin) cannot approve own component', /Pending Approval/.test(R()) && !/Approved/.test(d.querySelector('#uaeRoot tbody').textContent));
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"hr", role:"hr"}))'); w.eval('Router.go("uae-payroll")'); await sleep(100);
    click('[data-uae-action="comp-approve"]'); t('a different user (hr) can approve', /Approved/.test(d.querySelector('#uaeRoot tbody').textContent));
    t('approved component now in the preview: gross 18,500.00', /Gross \(wage\): 18,500\.00/.test(R()));
    t('audit history lists Created/Submitted/Approved', /3 events|4 events/.test(R()));
    click('[data-uae-action="comp-add"]'); d.getElementById('uae_type').value = 'deduction'; d.getElementById('uae_type').dispatchEvent(new w.Event('change', { bubbles: true }));
    setv('uae_code', 'OVERPAY'); setv('uae_description', 'Recover overpayment'); d.getElementById('uae_category').value = 'overpayment'; d.getElementById('uae_category').dispatchEvent(new w.Event('change', { bubbles: true }));
    setv('uae_code', 'OVERPAY'); setv('uae_description', 'Recover overpayment'); setv('uae_amount', '4000'); setv('uae_effectiveFrom', '2026-01-05'); d.getElementById('uae_approvalRequired').value = 'false'; click('[data-uae-action="save-comp"]');
    t('auto-approved deduction over 20% of wage raises Art. 25 exception in preview', /DEDUCTION_LIMIT_OVERPAYMENT/.test(R()));
    chg('uae_structUnpaid', '2'); t('unpaid leave days add a deduction line (1,129.03)', /1,129\.03/.test(R()));
    chg('uae_structBasis', '30-day'); t('30-day basis changes divisor in the preview', /divisor 30/.test(R()));
    click('[data-uae-action="comp-end"]'); t('end-date prompt appears for approved component', !!d.getElementById('uae_endDate'));
    click('[data-uae-action="comp-end-cancel"]');
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"admin", role:"admin"}))');
    // persistence + role isolation
    t('audit trail recorded changes (incl. component events)', JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__uae_audit')))).some(x => /component/i.test(x.action)));
    click('[data-nav-route="employee"]'); await sleep(100); t('existing Employee Master still opens', d.getElementById('view-employee').hidden === false);
    click('[data-nav-route="payroll"]'); await sleep(100); t('existing (India) Payroll still opens', d.getElementById('view-payroll').hidden === false);
    // permission: manager role cannot reach UAE route
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {role:"manager"}))');
    w.eval('Router.go("uae-payroll")'); await sleep(100);
    t('manager is redirected away from UAE Lab (role check)', d.getElementById('view-uae-payroll').hidden === true);
    t('no unexpected script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
