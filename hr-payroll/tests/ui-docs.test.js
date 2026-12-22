/* UI test, UAE identity & permit documents (Step 1). Usage: node tests/ui-docs.test.js <jsdom-dir>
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
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123';
    d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    click(d.querySelector('[data-nav-route="uae-payroll"]')); await sleep(200); click('[data-tab="employees"]');
    const text = () => d.getElementById('uaeRoot').textContent;
    const M = w.UaeModel, seed = M.seedEmployees();
    t('employee list shows a masked Emirates ID for every employee', d.querySelectorAll('#uaeEmpBody tr').length === 6 && /EID 784-\*{4}-\*{4}\d{3}-\d/.test(text()));
    t('full Emirates ID, passport, visa and permit numbers are NOT in the page text', seed.every(e => [e.emiratesId, e.passportNo, e.visaNo, e.labourCardNo].filter(Boolean).every(v => text().indexOf(v) === -1)));
    const todayIso = new w.Date().toISOString().slice(0, 10), stored = () => w.eval('Storage.get("uae_employees", null)');
    const e4 = seed.find(e => e.empNo === 'UAE-E004'), s4 = M.documentSummary(e4, todayIso);
    t('documents column for E004 matches the model summary (' + s4.issues + ' issue(s), ' + s4.worst.code + ')', s4.issues >= 2 && new RegExp(s4.issues + ' issues · ' + s4.worst.label.replace(/[()]/g, '\\$&').replace(/\d+/g, '\\d+')).test(d.querySelector('#uaeEmpBody tr:nth-child(4)').textContent));
    const T = M.documentCompliance(stored(), todayIso).totals;
    t('compliance panel counts equal the model (' + T.expired + ' expired, ' + T.expiring + ' expiring, ' + T.missing + ' missing, ' + T.valid + ' valid)', text().indexOf(T.expired + ' expired · ' + T.expiring + ' expiring · ' + T.missing + ' missing · ' + T.valid + ' valid') >= 0);
    const firstModel = M.documentCompliance(stored(), todayIso).rows[0]; const firstRow = d.querySelector('#uaeDocCompliance tbody tr').textContent;
    t('compliance table is sorted worst-first and its first row equals the model’s first row for today (' + firstModel.empNo + ' ' + firstModel.status.code + ')', firstModel.status.code === 'EXPIRED' && firstRow.indexOf(firstModel.empNo) >= 0 && /EXPIRED/.test(firstRow));
    // add form is blank for documents (regression: used to copy employee #1's documents)
    click('[data-uae-action="add"]');
    t('new-employee form does not pre-fill another employee’s documents', ['emiratesId', 'passportNo', 'visaNo', 'labourCardNo', 'emiratesIdExpiry', 'passportExpiry', 'visaExpiry'].every(k => d.getElementById('uae_' + k).value === ''));
    t('form shows the “never enter real numbers” warning', /Never enter real identity or permit numbers/.test(text()));
    const fill = (no) => { setv('uae_empNo', no); setv('uae_name', 'Docs Person'); setv('uae_department', 'QA'); setv('uae_title', 'Tester'); setv('uae_joinDate', '2026-01-05'); setv('uae_contractStart', '2026-01-05'); setv('uae_contractEnd', '2028-01-04'); setv('uae_basic', '3000'); setv('uae_iban', 'TRAINING-IBAN-0707'); };
    fill('UAE-E007'); setv('uae_emiratesId', '784-1990-1234567-0');
    click('[data-uae-action="save-emp"]');
    t('a real-looking / wrong-check-digit Emirates ID is rejected with a message', /Check digit is wrong|Training only/.test(text()));
    fill('UAE-E007'); click('[data-uae-action="gen-eid"]');
    const gen = d.getElementById('uae_emiratesId').value;
    t('Generate button fills a valid training ID and keeps what was typed', M.eidError(gen) === null && /^784-0000-\d{7}-\d$/.test(gen) && d.getElementById('uae_name').value === 'Docs Person' && d.getElementById('uae_basic').value === '3000');
    click('[data-uae-action="save-emp"]');
    t('number without expiry date is rejected', /Expiry date required when a number is entered/.test(text()));
    setv('uae_emiratesIdExpiry', '2030-01-01'); setv('uae_passportNo', 'trn777001'); setv('uae_passportExpiry', '2031-01-01'); setv('uae_visaNo', 'reg-v-7001'); setv('uae_visaExpiry', '2020-01-01'); setv('uae_labourCardNo', 'REG-WP-7001'); setv('uae_permitExpiry', '2027-01-01');
    click('[data-uae-action="save-emp"]'); await sleep(100);
    t('valid employee saved (7 rows) and documents normalised to upper case', d.querySelectorAll('#uaeEmpBody tr').length === 7 && /EID 784-\*{4}-\*{4}\d{3}-\d/.test(d.querySelector('#uaeEmpBody tr:nth-child(7)').textContent));
    const saved = w.eval('JSON.stringify((Storage.get("uae_employees", null) || []).find(e => e.empNo === "UAE-E007"))');
    t('stored record has upper-cased passport/visa and dashed Emirates ID', /"passportNo":"TRN777001"/.test(saved) && /"visaNo":"REG-V-7001"/.test(saved) && /"emiratesId":"784-0000-\d{7}-\d"/.test(saved), saved);
    t('compliance panel now includes the new employee’s expired visa', /UAE-E007[\s\S]{0,80}Residence visa/.test(d.querySelector('#uaeDocCompliance tbody').textContent));
    // duplicate Emirates ID on another new employee
    click('[data-uae-action="add"]'); fill('UAE-E008'); setv('uae_iban', 'TRAINING-IBAN-0808'); setv('uae_emiratesId', gen); setv('uae_emiratesIdExpiry', '2030-01-01');
    click('[data-uae-action="save-emp"]'); t('duplicate Emirates ID is rejected', /already used by another employee/.test(text()));
    click('[data-uae-action="cancel-emp"]');
    // editing keeps the documents and re-validates against others (no false duplicate against itself)
    click('[data-uae-action="edit"][data-emp="UAE-E007"]'); setv('uae_basic', '3100'); click('[data-uae-action="save-emp"]'); await sleep(100);
    t('editing an employee with documents does not raise a false duplicate error', d.querySelectorAll('#uaeEmpBody tr').length === 7 && !/already used/.test(text()));
    // injection payload in a free-text field is rendered as text, never as markup
    click('[data-uae-action="edit"][data-emp="UAE-E007"]'); setv('uae_title', '<img src=x onerror=alert(1)>'); click('[data-uae-action="save-emp"]'); await sleep(100);
    t('markup in a text field is escaped in the list (no injected <img>)', d.querySelectorAll('#uaeEmpBody img').length === 0 && /<img src=x/.test(d.getElementById('uaeEmpBody').textContent));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
