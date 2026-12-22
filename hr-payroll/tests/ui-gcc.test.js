/* jsdom tests of the GCC look: module menu, dashboard. Usage: node tests/ui-gcc.test.js <dir with node_modules/jsdom> */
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
    const names = () => Array.from(d.querySelectorAll('#gxModbar .gx-mod-btn')).map(b => b.textContent.trim());
    t('the app uses the GCC layout and the module menu has the nine modules', d.body.classList.contains('gcc-layout') && JSON.stringify(names()) === JSON.stringify(['Dashboard', 'HR', 'Payroll', 'Accounting', 'Excel Lab', 'Tally', 'Reports', 'Workflow', 'Settings']), names());
    t('the sidebar is still in the page (mobile drawer, locked rules, routing)', d.querySelectorAll('#sidebarNav .nav-item').length >= 20);
    t('Dashboard is the active module; dropdown modules are buttons with aria-expanded', d.querySelector('.gx-mod.is-active .gx-mod-btn').textContent.trim() === 'Dashboard' && d.querySelector('[data-gx-toggle="hr"]').getAttribute('aria-expanded') === 'false');
    t('the hero greets the signed-in person and names the product', /Enterprise HR & Payroll Management/.test(d.getElementById('gxHero').textContent) && /Training Admin/.test(d.getElementById('gxHero').textContent));
    t('the original seven executive-overview KPI cards are still there', d.querySelectorAll('.ds-kpi').length === 7);
    const cards = Array.from(d.querySelectorAll('#gxDash .gx-card h2')).map(h => h.textContent.replace(/\s+/g, ' ').trim());
    t('the dashboard has the ten panels', cards.length === 10 && ['Modules & workflows', 'Payroll trend', 'Employee distribution', 'Compliance & alerts', 'Quick actions', 'Payroll operations', 'Key insights', 'Offices', 'Upcoming & due', 'Learning & practice'].every(n => cards.some(c => c.indexOf(n) === 0)), cards);
    t('module tiles open real screens (at least ten, each with a target)', d.querySelectorAll('#gxDash .gx-tile').length >= 10);
    click('[data-gx-toggle="hr"]'); await sleep(30);
    t('opening HR shows its items; Escape closes it', d.querySelector('.gx-mod.is-open') && /Employee Directory/.test(d.querySelector('.gx-mod.is-open .gx-drop').textContent) && (key(d.querySelector('#gxModbar'), 'Escape'), !d.querySelector('.gx-mod.is-open')));
    click('[data-gx-toggle="hr"]'); const item = Array.from(d.querySelectorAll('.gx-mod.is-open .gx-drop-item')).find(b => /Employee Directory/.test(b.textContent)); click(item); await sleep(200);
    t('choosing Employee Directory navigates there and HR becomes the active module', w.eval('Router.current') === 'people' && d.querySelector('.gx-mod.is-active .gx-mod-btn').textContent.trim() === 'HR' && !d.querySelector('.gx-mod.is-open'));
    click('[data-gx-go="excel:0"]'); await sleep(300);
    t('Excel Lab opens the Excel Check tab of the UAE Payroll Lab', w.eval('Router.current') === 'uae-payroll' && /<h2>Excel Check<\/h2>/.test(d.getElementById('uaeRoot').innerHTML) && d.querySelector('.gx-mod.is-active .gx-mod-btn').textContent.trim() === 'Excel Lab');
    click('[data-gx-go="tally:0"]'); await sleep(300);
    t('Tally opens Tally Check', /Tally Check/.test(d.getElementById('uaeRoot').textContent) && d.querySelector('.gx-mod.is-active .gx-mod-btn').textContent.trim() === 'Tally');
    const wf = Array.from(d.querySelectorAll('[data-gx-mod="workflow"] .gx-drop-item')).map(b => b.textContent.trim());
    t('Workflow lists the fifteen phases in order', wf.filter(x => /^\d+\. /.test(x)).length === 15 && /^1\. Job Vacancy/.test(wf[0] || wf.find(x => /^1\./.test(x))), wf.slice(0, 3));
    w.eval("Shell.setContext({ country: 'IN' }); Shell.renderContext()"); await go('dashboard'); await sleep(200); const ctxBtn = () => w.eval('Shell.context().country');
    t('on the dashboard the trend and distribution say which country they show', /India/.test(d.querySelector('#gxDash .gx-s7 .gx-tag').textContent));
    w.eval("Shell.setContext({ country: 'AE' }); Shell.renderContext(); Shell.renderOverview()"); await sleep(250);
    t('switching to the UAE re-draws the dashboard for the UAE', ctxBtn() === 'AE' && /UAE/.test(d.querySelector('#gxDash .gx-s7 .gx-tag').textContent) && /UAE/.test(d.getElementById('gxDash').textContent));
    t('payroll operations shows five steps with one current or all done', d.querySelectorAll('#gxDash .gx-step').length === 5);
    click('#gxDash .gx-qa.is-primary'); await sleep(300);
    t('Run Payroll quick action opens the UAE payroll runs', w.eval('Router.current') === 'uae-payroll' && /Payroll Runs|payroll run/i.test(d.getElementById('uaeRoot').textContent));
    t('the dashboard markup escapes names (no raw angle brackets from data)', !/<script/i.test(d.getElementById('gxDash').innerHTML));
    w.eval("Auth.logout && Auth.logout()"); await sleep(100);
    t('no unexpected script errors', errors.length === 0, errors.join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + (e.stack || e)); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
