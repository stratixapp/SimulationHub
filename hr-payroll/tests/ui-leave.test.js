/* UI end-to-end test for the Leave tab in jsdom. Usage: node tests/ui-leave.test.js <dir containing node_modules/jsdom> */
const path = require('path'), http = require('http'), fs = require('fs');
const J = require(path.resolve(process.argv[2] || '.', 'node_modules/jsdom')); const { JSDOM, VirtualConsole } = J;
const root = path.resolve(__dirname, '..'); const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const plus = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
srv.listen(0, async () => {
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Could not load (link|stylesheet)|fonts\.g|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromURL('http://localhost:' + srv.address().port + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(win) { const u = require('util'); win.TextEncoder = win.TextEncoder || u.TextEncoder; win.TextDecoder = win.TextDecoder || u.TextDecoder; }, virtualConsole: vc });
  const w = dom.window, d = w.document; await (async () => { for (let i = 0; i < 400 && !(w.Utils && w.Router && w.Auth && w.EmployeeModule && w.document.getElementById('loginForm')); i++) await sleep(50); await sleep(150); })();
  const click = (sel) => { const el = typeof sel === 'string' ? d.querySelector(sel) : sel; if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const setv = (id, v) => { const el = d.getElementById(id); if (!el) throw new Error('missing #' + id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const R = () => d.getElementById('uaeRoot').textContent; const as = async (u, role) => { w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"' + u + '", role:"' + role + '"}))'); w.eval('Router.go("uae-payroll")'); await sleep(60); };
  const rows = () => d.querySelectorAll('#uaeRoot .panel.table-panel')[1] ? d.querySelectorAll('#uaeRoot .panel.table-panel')[1].querySelectorAll('tbody tr').length : -1;
  const recRow = (id) => Array.from(d.querySelectorAll('#uaeRoot tbody tr')).find(tr => tr.children[0] && tr.children[0].textContent === id);
  const newReq = (o) => { setv('uae_lv_emp', o.emp); setv('uae_lv_type', o.type); setv('uae_lv_from', o.from); setv('uae_lv_to', o.to); if (o.medical) setv('uae_lv_medical', o.medical); if (o.notified !== undefined) setv('uae_lv_notified', o.notified); if (o.proof) setv('uae_lv_proof', o.proof); click('[data-uae-action="lv-request"]'); };
  const lastId = () => { const l = JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__uae_leave'))) || '[]'); return l.length ? l[l.length - 1].id : null; };
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123'; d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    click('[data-nav-route="uae-payroll"]'); await sleep(100); await as('hr', 'hr'); click('[data-tab="leave"]');
    t('Leave tab shows a balance row for each employee with a "how?" explanation', d.querySelectorAll('#uaeRoot tbody tr').length >= 6 && /how\?/.test(R()));
    t('national / free-zone employees: the national is covered by the Decree-Law leave rules; the free-zone one is flagged unsupported', /Unsupported:/.test(R()) && (R().match(/Unsupported:/g) || []).length === 1);
    newReq({ emp: 'UAE-E001', type: 'annual', from: plus(40), to: plus(44) }); const id1 = lastId();
    t('annual leave request created in status Requested', !!id1 && /Requested/.test(recRow(id1).textContent));
    newReq({ emp: 'UAE-E001', type: 'annual', from: plus(42), to: plus(46) }); t('overlapping request is refused with the clashing id', /Overlaps LV-/.test(R()));
    t('after a refused request the form keeps what was typed', d.getElementById('uae_lv_from').value === plus(42) && d.getElementById('uae_lv_to').value === plus(46) && d.getElementById('uae_lv_emp').value === 'UAE-E001');
    click('[data-uae-action="lv-approve"]'); click('[data-uae-action="lv-confirm"]'); t('maker-checker: requester (hr) cannot approve own leave', /cannot decide their own/.test(R()) && /Requested/.test(recRow(id1).textContent));
    await as('admin', 'admin'); click('[data-uae-action="lv-approve"]'); click('[data-uae-action="lv-confirm"]'); t('a different user approves; status Approved', /Approved/.test(recRow(id1).textContent));
    t('approved future leave shows as Booked (5) in the balance table', /\b5\b/.test(d.querySelector('#uaeRoot tbody tr').children[3].textContent));
    click('[data-uae-action="lv-cancel"]'); click('[data-uae-action="lv-confirm"]'); t('cancel without a reason is refused', /reason is required/i.test(R()));
    setv('uae_lv_note', 'plans changed'); click('[data-uae-action="lv-confirm"]'); t('cancel with a reason works', /Cancelled/.test(recRow(id1).textContent));
    await as('hr', 'hr'); click('[data-tab="leave"]');
    newReq({ emp: 'UAE-E001', type: 'annual', from: plus(60), to: plus(200) }); t('request above the available balance is refused (nothing created)', /available after pending requests/.test(R()) && lastId() === id1);
    newReq({ emp: 'UAE-E003', type: 'sick', from: '2026-01-05', to: '2026-01-06', medical: 'none', notified: '2026-01-05' }); const sid = lastId();
    t('sick leave without a medical report is saved with a visible compliance note', /SICK_NO_MEDICAL_REPORT/.test(R()) && !!recRow(sid));
    newReq({ emp: 'UAE-E001', type: 'bereavement', from: '2026-03-02', to: '2026-03-03' }); t('bereavement without a relation is refused (nothing created)', /Relation must be spouse or relative/.test(R()) && lastId() === sid);
    setv('uae_lv_relation', 'spouse'); newReq({ emp: 'UAE-E001', type: 'bereavement', from: '2026-03-02', to: '2026-03-03' }); const bid2 = lastId(); t('bereavement with a relation is created and warns that proof is needed', bid2 !== sid && !!recRow(bid2) && /PROOF_REQUIRED/.test(R()));
    await as('admin', 'admin'); click('[data-uae-action="lv-approve"][data-id="' + bid2 + '"]'); click('[data-uae-action="lv-confirm"]'); t('bereavement cannot be approved without proof (Art. 32(4))', /Proof from the concerned authority/.test(R()) && /Requested/.test(recRow(bid2).textContent));
    click('[data-uae-action="lv-act-cancel"]');
    setv('uae_en_emp', 'UAE-E001'); setv('uae_ts_end', plus(0)); click('[data-uae-action="lv-terminate"]');
    t('termination calculator: balance, payout and the basic-wage basis shown with steps', /payout/i.test(R()) && /basic wage/i.test(R()) && /Payout = basic/.test(R()));
    setv('uae_en_days', '10'); click('[data-uae-action="lv-salary"]'); t('leave-salary comparison shows two different bases', /Full Wage/.test(R()) && /Basic wage/.test(R()));
    setv('uae_en_days', '2'); click('[data-uae-action="lv-encash"]'); t('encashment is blocked while policy forbids it', /does not allow in-service cash/.test(R()));
    click('[data-tab="config"]'); setv('uae_encashmentAllowed', 'true'); setv('uae_holidays', 'not-a-date'); click('[data-uae-action="save-config"]'); t('invalid holiday date rejected on the config form', /unique valid dates/.test(R()));
    setv('uae_holidays', '2026-12-02\n2026-12-03'); click('[data-uae-action="save-config"]');
    t('valid holidays and policy flag persisted as data', (() => { const c = JSON.parse(w.localStorage.getItem(Object.keys(w.localStorage).find(k => k.endsWith('__uae_config')))); return c.holidays.length === 2 && c.encashmentAllowed === true && c.holidays[0] === '2026-12-02'; })());
    click('[data-tab="leave"]'); setv('uae_en_emp', 'UAE-E001'); setv('uae_en_days', '2'); click('[data-uae-action="lv-encash"]'); t('encashment recorded when policy allows (full wage ÷ 30)', /Encashment recorded/.test(R()) && /encashment/.test(R()));
    // payroll integration through the UI
    await as('hr', 'hr'); click('[data-tab="leave"]'); newReq({ emp: 'UAE-E001', type: 'unpaid', from: '2026-01-12', to: '2026-01-14' }); const uid = lastId();
    await as('admin', 'admin'); click('[data-uae-action="lv-approve"][data-id="' + uid + '"]'); click('[data-uae-action="lv-confirm"]'); t('unpaid leave approval needs a documented basis', /employer's approval basis/.test(R()));
    setv('uae_lv_note', 'agreed in writing with HR'); click('[data-uae-action="lv-confirm"]'); t('unpaid leave approved', /Approved/.test(recRow(uid).textContent));
    await as('hr', 'hr'); click('[data-tab="runs"]'); setv('uae_newRunMonth', '2026-01'); click('[data-uae-action="run-create"]'); for (let i = 0; i < 6; i++) click('[data-uae-action="run-advance"]');
    t('payroll run picks the approved unpaid leave up automatically: E001 UNPAID_LEAVE line of 1,693.55 (3 days of 17,500)', /UNPAID_LEAVE[^]{0,40}1,693\.55/.test(R()));
    t('the still-pending sick leave of E003 is a blocking MISSING_LEAVE_APPROVAL exception naming the record', new RegExp('MISSING_LEAVE_APPROVAL[^]*' + sid).test(R()) || (R().includes('MISSING_LEAVE_APPROVAL') && R().includes(sid)));
    // output encoding
    w.eval('(function(){var e=Storage.get("uae_employees",[]); e[1].name="<img src=x onerror=window.__lx=1>"; Storage.set("uae_employees",e);})()'); await as('hr', 'hr'); click('[data-tab="leave"]');
    t('HTML in an employee name is shown as text in the leave screens', !w.__lx && !d.querySelector('#uaeRoot img') && R().includes('<img src=x'));
    w.eval('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {username:"m", role:"manager"}))'); w.eval('Router.go("uae-payroll")'); await sleep(60);
    t('manager role cannot open the UAE lab', d.getElementById('view-uae-payroll').hidden === true);
    t('no unexpected script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
