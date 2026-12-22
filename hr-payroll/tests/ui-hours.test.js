/* UI test, UAE working hours + Hajj leave (Step 2). Usage: node tests/ui-hours.test.js <jsdom-dir>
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
    click('[data-nav-route="uae-payroll"]'); await sleep(100); await as('hr', 'hr'); click('[data-tab="config"]');
    t('config shows the Ramadan field with the Art. 15(2) reference and 5 days/week default', /Cabinet Res\. 1\/2022 Art\. 15\(2\)/.test(R()) && d.getElementById('uae_scheduledDaysPerWeek').value === '5');
    setv('uae_ramadanPeriods', '2026-01-05 to 2026-01-20'); click('[data-uae-action="save-config"]');
    t('a 16-day Ramadan period is rejected with an explanation and the text is kept', /29 or 30 days/.test(R()) && d.getElementById('uae_ramadanPeriods').value === '2026-01-05 to 2026-01-20');
    setv('uae_ramadanPeriods', 'Ramadan 2026'); click('[data-uae-action="save-config"]'); t('unparseable text is rejected', /use "YYYY-MM-DD to YYYY-MM-DD"/.test(R()));
    setv('uae_scheduledDaysPerWeek', '7'); setv('uae_ramadanPeriods', '2026-01-05 to 2026-02-03'); click('[data-uae-action="save-config"]'); t('7 working days per week is rejected', /from 1 to 6/.test(R()));
    setv('uae_scheduledDaysPerWeek', '5'); click('[data-uae-action="save-config"]');
    const c = store('uae_config'); t('valid Ramadan period saved as data (array of {from,to})', c && c.ramadanPeriods.length === 1 && c.ramadanPeriods[0].from === '2026-01-05' && c.ramadanPeriods[0].to === '2026-02-03' && c.scheduledDaysPerWeek === 5);
    // employee fields
    click('[data-tab="employees"]'); click('[data-uae-action="edit"][data-emp="UAE-E003"]');
    t('E003 (seeded outdoor worker) shows Outdoor = Yes and category Standard', d.getElementById('uae_outdoorWorker').value === 'true' && d.getElementById('uae_hoursCategory').value === 'standard');
    click('[data-uae-action="cancel-emp"]'); click('[data-uae-action="edit"][data-emp="UAE-E002"]'); setv('uae_hoursCategory', 'board'); click('[data-uae-action="save-emp"]'); await sleep(80);
    t('working-hours category saved on the employee', store('uae_employees').find(e => e.empNo === 'UAE-E002').hoursCategory === 'board');
    click('[data-uae-action="edit"][data-emp="UAE-E002"]'); setv('uae_hoursCategory', 'standard'); click('[data-uae-action="save-emp"]'); await sleep(80);
    // add part-time employee needs hours
    click('[data-uae-action="add"]'); setv('uae_empNo', 'UAE-E031'); setv('uae_name', 'Part Timer'); setv('uae_department', 'Ops'); setv('uae_title', 'Clerk'); setv('uae_joinDate', '2025-01-05'); setv('uae_contractStart', '2025-01-05'); setv('uae_contractEnd', '2028-01-04'); setv('uae_basic', '2000'); setv('uae_iban', 'TRAINING-IBAN-3131'); setv('uae_category', 'part-time'); click('[data-uae-action="save-emp"]');
    t('part-time employee without hours is rejected with a clear message', /Annual contract hours are required/.test(R()));
    click('[data-uae-action="cancel-emp"]');
    // run + overtime helper
    click('[data-tab="runs"]'); setv('uae_newRunMonth', '2026-01'); click('[data-uae-action="run-create"]');
    t('run pins the Ramadan period and the OT form has the derive helper', store('uae_runs').some(r => r.hoursSettings && r.hoursSettings.ramadanPeriods.length === 1) && !!d.querySelector('[data-uae-action="run-ot-derive"]'));
    setv('uae_ot_emp', 'UAE-E002'); setv('uae_ot_date', '2026-01-12'); setv('uae_ot_shiftstart', '08:00'); setv('uae_ot_hours', '8'); click('[data-uae-action="run-ot-derive"]');
    t('Ramadan 12 Jan: 8h worked from 08:00 derives overtime 14:00–16:00', d.getElementById('uae_ot_start').value === '14:00' && d.getElementById('uae_ot_end').value === '16:00');
    setv('uae_ot_date', '2026-02-10'); setv('uae_ot_start', ''); setv('uae_ot_end', ''); click('[data-uae-action="run-ot-derive"]');
    t('outside Ramadan the same day derives nothing (start/end stay empty)', d.getElementById('uae_ot_start').value === '' && d.getElementById('uae_ot_end').value === '');
    setv('uae_ot_date', '2026-01-12'); setv('uae_ot_start', '14:00'); setv('uae_ot_end', '16:00'); click('[data-uae-action="run-ot-add"]');
    t('overtime entry saved on the run', store('uae_runs')[0].overtime.some(o => o.empNo === 'UAE-E002' && o.date === '2026-01-12' && o.start === '14:00'));
    for (let i = 0; i < 14 && !/Review Exceptions/.test((d.querySelector('[aria-current="step"]') || {}).textContent || ''); i++) click('[data-uae-action="run-advance"]');
    t('Review Exceptions shows the Ramadan overtime review warning', /Review Exceptions/.test(d.querySelector('[aria-current="step"]').textContent) && /is in Ramadan: normal hours that day are 6h/.test(R()));
    // Hajj leave
    click('[data-uae-action="run-back"]'); click('[data-tab="leave"]');
    const req = (o) => { setv('uae_lv_emp', o.emp); setv('uae_lv_type', 'hajj'); setv('uae_lv_from', o.from); setv('uae_lv_to', o.to); setv('uae_lv_hajj', o.decl); click('[data-uae-action="lv-request"]'); };
    t('leave form offers Hajj leave and the declaration field', !!d.querySelector('#uae_lv_type option[value="hajj"]') && !!d.getElementById('uae_lv_hajj'));
    req({ emp: 'UAE-E004', from: '2026-06-01', to: '2026-06-30', decl: 'false' }); t('Hajj without the declaration is refused', /declared the leave is for performing Hajj/.test(R()));
    req({ emp: 'UAE-E004', from: '2026-06-01', to: '2026-07-05', decl: 'true' }); t('Hajj over 30 days is refused', /may not exceed 30 days/.test(R()));
    req({ emp: 'UAE-E004', from: '2026-06-01', to: '2026-06-30', decl: 'true' }); t('30-day Hajj request is recorded as Requested, unpaid', store('uae_leave').some(l => l.type === 'hajj' && l.empNo === 'UAE-E004' && l.status === 'Requested' && l.days === 30));
    req({ emp: 'UAE-E004', from: '2027-06-01', to: '2027-06-10', decl: 'true' }); t('a second Hajj request is refused while the first exists', /already exists|once during the employment/.test(R()) && store('uae_leave').filter(l => l.type === 'hajj').length === 1);
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
