/* UI test, UAE GPSSA pension + Emiratisation (Step 3). Usage: node tests/ui-pension.test.js <jsdom-dir>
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
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123';
    d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    click('[data-nav-route="uae-payroll"]'); await sleep(100); await as('hr', 'hr'); click('[data-tab="employees"]');
    const P = w.UaePension, today = new w.Date().toISOString().slice(0, 10); const panel = () => d.getElementById('uaeEmiratisation').textContent;
    t('Emiratisation & GPSSA panel is shown and names both rules as Needs Review', !!d.getElementById('uaeEmiratisation') && /Needs Review/.test(panel()));
    const ev0 = P.evaluateEmiratisation({ asOf: today, employees: store('uae_employees') });
    t('real 6-person company: track and counts equal the model (' + ev0.track + ', headcount ' + ev0.headcount + ')', new RegExp('Track ' + ev0.track.replace(/[+]/g, '\\+') + ' · headcount ' + ev0.headcount).test(panel()));
    t('E005 (national, 2021 joiner) is on Federal Law 7/1999 and GPSSA is 1,075.00 / 2,687.50 / 537.50', /UAE-E005/.test(panel()) && /Federal Law 7\/1999/.test(panel()) && /1,075\.00 \/ 2,687\.50 \/ 537\.50/.test(panel()));
    t('the panel only lists nationals (no foreign employee number appears in it)', !/UAE-E001/.test(panel()) && !/UAE-E003/.test(panel()));
    t('E005 counts for the target (skilled, registered, ≥ AED 6,000)', /Counts for target[\s\S]*Yes/.test(panel()) || /UAE-E005[\s\S]{0,200}Yes/.test(panel()));
    // simulate a bigger company in Setup
    click('[data-tab="config"]'); setv('uae_emiratisationHeadcountOverride', '6.5'); click('[data-uae-action="save-config"]');
    t('a fractional override is rejected with a message', /Whole number from 0 to 100000/.test(R()));
    setv('uae_emiratisationHeadcountOverride', '60'); setv('uae_emiratisationSkilledOverride', '50'); click('[data-uae-action="save-config"]');
    const c = store('uae_config'); t('overrides saved as numbers', c.emiratisationHeadcountOverride === 60 && c.emiratisationSkilledOverride === 50);
    click('[data-tab="employees"]'); const ev1 = P.evaluateEmiratisation({ asOf: today, employees: store('uae_employees'), headcountOverride: 60, skilledOverride: 50 });
    t('50+ track shown with the model’s required / shortfall (' + ev1.required + ' / ' + ev1.shortfall + ')', /Track 50\+/.test(panel()) && new RegExp('required ' + ev1.required + ' · shortfall ' + ev1.shortfall).test(panel()) && /training override/.test(panel()));
    if (ev1.monthlyContributionFils) t('contribution per month is shown (' + ev1.monthlyContributionFils / 100 + ')', panel().indexOf((ev1.monthlyContributionFils / 100).toLocaleString('en-AE', { minimumFractionDigits: 2 })) >= 0);
    click('[data-tab="config"]'); setv('uae_emiratisationHeadcountOverride', ''); setv('uae_emiratisationSkilledOverride', ''); click('[data-uae-action="save-config"]'); click('[data-tab="employees"]');
    // employee form
    click('[data-uae-action="edit"][data-emp="UAE-E005"]');
    t('national form shows GPSSA fields and the skilled-job selector', !!d.getElementById('uae_gpssaFirstInsuredDate') && d.getElementById('uae_gpssaFirstInsuredDate').value === '2021-09-01' && d.getElementById('uae_skilledJob').value === 'true');
    setv('uae_gpssaRegisteredSalary', '20000'); click('[data-uae-action="save-emp"]'); await sleep(80);
    t('registered contribution salary saved and the panel recalculates (20,000 → 1,000.00 employee)', store('uae_employees').find(e => e.empNo === 'UAE-E005').gpssaRegisteredSalary === 20000 && /1,000\.00 \/ 2,500\.00 \/ 500\.00/.test(panel()));
    click('[data-uae-action="edit"][data-emp="UAE-E005"]'); setv('uae_gpssaRegisteredSalary', ''); setv('uae_gpssaFirstInsuredDate', ''); click('[data-uae-action="save-emp"]'); await sleep(80);
    t('removing the first-insured date shows Not registered and E005 stops counting', /Not registered/.test(panel()) && /no GPSSA registration recorded/.test(panel()));
    click('[data-uae-action="edit"][data-emp="UAE-E005"]'); setv('uae_gpssaFirstInsuredDate', '2024-02-01'); click('[data-uae-action="save-emp"]'); await sleep(80);
    t('a first-insured date after 31 Oct 2023 switches to Decree-Law 57/2023 (11% of 21,500 = 2,365.00)', /Decree-Law 57\/2023/.test(panel()) && /2,365\.00/.test(panel()));
    click('[data-uae-action="edit"][data-emp="UAE-E005"]'); setv('uae_gpssaFirstInsuredDate', '2021-09-01'); click('[data-uae-action="save-emp"]'); await sleep(80);
    // non-national cannot be given GPSSA data
    click('[data-uae-action="edit"][data-emp="UAE-E001"]'); setv('uae_gpssaFirstInsuredDate', '2022-03-01'); click('[data-uae-action="save-emp"]');
    t('a foreign employee cannot be given a GPSSA date', /GPSSA applies to UAE nationals only/.test(R()) && !store('uae_employees').find(e => e.empNo === 'UAE-E001').gpssaFirstInsuredDate);
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
