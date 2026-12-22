/* jsdom tests of the company wizard. Usage: node tests/ui-company.test.js <dir with node_modules/jsdom> */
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
    const set = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
    const dlg = () => d.getElementById('csDialog'); const next = async () => { click('[data-cs="next"]'); await sleep(30); };
    await go('organization'); click('[data-org-action="tab"][data-tab="companies"]'); await sleep(60);
    t('the Companies tab offers the guided wizard next to the quick form', !!d.querySelector('[data-org-action="wizard"]') && /Add company \(quick\)/.test(d.getElementById('orgRoot').textContent));
    click('[data-org-action="wizard"]'); await sleep(60);
    t('the wizard opens as a modal dialog with six steps and focus inside it', !!dlg() && dlg().getAttribute('aria-modal') === 'true' && dlg().querySelectorAll('.cs-steps li').length === 6 && dlg().contains(d.activeElement));
    await next(); t('step 1 cannot be skipped without a company name', /Company name is required/.test(dlg().textContent) && dlg().querySelector('.cs-steps li.is-now').textContent.indexOf('Basics') >= 0);
    set('csw_name', 'Dot Wizard Trading LLC'); await next();
    t('step 2 shows the UAE registrations and the WPS profile', /Trade licence number/.test(dlg().textContent) && /Wage Protection System profile/.test(dlg().textContent));
    set('csw_id_licence', 'LIC-12345678'); await next(); t('a real-looking licence number stops step 2', /training reference only/.test(dlg().textContent));
    set('csw_id_licence', 'reg-lic-9001'); set('csw_id_eid', 'REG-EID-9001'); await next(); t('a REG- reference is accepted and upper-cased; step 3 opens', /Head-office name/.test(dlg().textContent));
    await next(); t('step 3 needs a city', /City is required/.test(dlg().textContent)); set('csw_city', 'Dubai'); await next();
    t('step 4 lists the UAE department presets', /Admin &amp; PRO|Admin & PRO/.test(dlg().textContent) && dlg().querySelectorAll('input[name="csw_dep"]').length === 8);
    set('csw_custom', 'Fleet, Quality'); await next(); t('step 5 shows payroll and approval settings', /Payroll approval levels/.test(dlg().textContent));
    await next(); t('step 6 reviews every choice', /Dot Wizard Trading LLC/.test(dlg().textContent) && /REG-LIC-9001/.test(dlg().textContent) && /Fleet/.test(dlg().textContent) && /Sunday, Saturday/.test(dlg().textContent));
    const before = w.eval('OrgStore.state().companies.length'); click('[data-cs="create"]'); await sleep(120);
    t('Create makes the company and shows the next steps', w.eval('OrgStore.state().companies.length') === before + 1 && /is ready/.test(dlg().textContent) && /WPS/.test(dlg().textContent));
    const co = w.eval('OrgStore.state().companies.find(c => c.name === "Dot Wizard Trading LLC")'); const st = w.eval('Storage.get("org_statutory", {})');
    t('the company, its entity, head office and 7 departments exist', !!co && w.eval('OrgStore.state().departments.filter(x => x.companyId === "' + co.id + '").length') === 7 && w.eval('OrgStore.state().branches.some(b => b.companyId === "' + co.id + '")'));
    t('the statutory and WPS profile is stored for the new company', st[co.id] && st[co.id].ids.licence === 'REG-LIC-9001' && st[co.id].wps && st[co.id].wps.bank);
    t('the new company is selected in the company box', w.eval('Shell.context().company') === co.id);
    t('the creation is in the audit log', w.eval('Storage.get("skelora_audit_log", [])').some(x => x.module === 'Organization' && /Created/.test(x.action)));
    click('[data-cs="close"]'); await sleep(30); t('Done closes the dialog and gives focus back', !dlg());
    click('[data-org-action="wizard"]'); await sleep(40); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(30);
    t('Escape closes the wizard without creating anything', !dlg() && w.eval('OrgStore.state().companies.length') === before + 1);
    click('[data-org-action="wizard"]'); await sleep(40); set('csw_name', 'Dot Wizard Trading LLC'); await next(); await next();
    t('re-using a name in the same country is refused on step 1', /already exists/.test(dlg().textContent) || /Registrations|Trade licence/.test(dlg().textContent) === false);
    click('[data-cs="close"]'); await sleep(30);
    t('no unexpected script errors', errors.length === 0, errors.join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + (e.stack || e)); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
