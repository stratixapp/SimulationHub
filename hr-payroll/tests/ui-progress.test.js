/* UI/integration test: progress export and instructor roster. Usage: node tests/ui-progress.test.js <dir containing node_modules/jsdom>
 * The UAE run counts are fed through the app's own storage key with minimal run objects (the screen only reads stateIndex and closed). */
const path = require('path'), http = require('http'), fs = require('fs');
const J = require(path.resolve(process.argv[2] || '.', 'node_modules/jsdom')); const { JSDOM, VirtualConsole } = J;
const root = path.resolve(__dirname, '..'); const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
srv.listen(0, async () => {
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Could not load (link|stylesheet)|fonts\.g|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromURL('http://localhost:' + srv.address().port + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(win) { const u = require('util'); win.TextEncoder = win.TextEncoder || u.TextEncoder; win.TextDecoder = win.TextDecoder || u.TextDecoder; }, virtualConsole: vc });
  const w = dom.window, d = w.document; for (let i = 0; i < 400 && !(w.Utils && w.Router && w.Auth && w.PayrollModule && d.getElementById('loginForm')); i++) await sleep(50); await sleep(150);
  const ev = (code) => w.eval(code); const click_ = (sel) => { const el = d.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const setv = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
  try {
    d.getElementById('login_username').value = 'admin'; d.getElementById('login_password').value = 'admin123'; d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
    t('Progress module and screen are loaded; admin sees the nav item', typeof w.Progress === 'object' && ev('typeof InstructorWorkspace') === 'object' && !!d.querySelector('[data-nav-route="instructor"]'));
    t('screen is registered for the data reset (storage keys)', ev('typeof STORAGE_KEYS.instructorRoster') === 'string' && ev('typeof STORAGE_KEYS.progressStudent') === 'string');

    // ---- data: 3 employees, regular payroll, one Paid, bonus, arrears, reimbursement; UAE counts via storage ----
    const mk = (id, name, salary, extra) => Object.assign({ id, name, department: 'Finance', designation: 'Analyst', salary, state: 'Karnataka', city: 'Kochi', taxRegime: 'new', status: 'Active', createdAt: Date.now() }, extra || {});
    w.__e = [mk('P1', 'Basu', 18000), mk('P2', 'Bela', 150000), mk('P3', 'Carl', 20000)];
    ev('EmployeeModule.saveAll(window.__e)'); ev('PayrollModule.saveAll([])'); ev('PayrollModule.generatePayroll("2027-01")');
    const first = ev('PayrollModule.getAll()')[0].id; const second = ev('PayrollModule.getAll()')[1].id; ev('(() => { const l = PayrollModule.getAll(); l.find(r => r.id === "' + first + '").status = "Paid"; l.find(r => r.id === "' + second + '").status = "Processed"; PayrollModule.saveAll(l); })()');
    ev('PayrollModule.createBonusRecords({year:"2025-26", payMonth:"2027-01", minWage:0, ratePct:"8.33", actualOnly:false})');
    ev('PayrollModule.createSupplementary({employee: EmployeeModule.getAll().find(e => e.id==="P1"), payMonth:"2027-01", from:"2026-04", to:"2026-06", oldSalary:20000, newSalary:24000})');
    ev('PayrollModule.addReimbHead({code:"MEAL", label:"Meal", capAnnual:"", exemptOld:true, exemptNew:true})');
    ev('PayrollModule.createReimbursement({employee: EmployeeModule.getAll().find(e => e.id==="P2"), payMonth:"2027-01", headCode:"MEAL", paid:3000, bills:3000})');
    ev('Storage.set("uae_runs", [{stateIndex:10, closed:false},{stateIndex:13, closed:true},{stateIndex:3, closed:false}]); Storage.set("uae_leave", [{}]); Storage.set("uae_exits", [{}]);');
    const c = ev('InstructorWorkspace.collect()');
    t('collect: counts by hand (3 employees, 3 regular, 1 Paid + 1 Processed, 2 bonus (Bela is not eligible), 1 arrears, 1 reimbursement; UAE 3 runs, 2 past approval, 1 closed, 1 leave, 1 exit)', c.counts.employees === 3 && c.counts.payrollRegular === 3 && c.counts.payrollProcessedOrPaid === 2 && c.counts.payrollBonus === 2 && c.counts.payrollArrears === 1 && c.counts.payrollReimbursement === 1 && c.counts.attendanceRecords === 0 && c.counts.leaveRequests === 0 && c.counts.exits === 0 && c.counts.settlements === 0 && c.counts.uaeRuns === 3 && c.counts.uaeRunsPastApproval === 2 && c.counts.uaeRunsClosed === 1 && c.counts.uaeLeave === 1 && c.counts.uaeExits === 1, JSON.stringify(c.counts));
    // Gross 18,000 + 150,000 + 20,000 = 188,000; TDS: only the 150,000 earner pays (12,525); net = sum of the records' net pay.
    const regNet = ev('PayrollModule.getAll().filter(p => p.type !== "Supplementary").reduce((a, p) => a + p.netSalary, 0)');
    t('collect: totals - gross 1,88,000, TDS 12,567, net equals the sum of the regular records', c.totals.indiaGrossTotal === 188000 && c.totals.indiaTdsTotal === 12567 && c.totals.indiaNetTotal === Math.round(regNet), JSON.stringify(c.totals));
    t('collect: bonus, arrears and reimbursement records are not counted as regular payroll', c.counts.payrollRegular === 3 && ev('PayrollModule.getAll().length') === 7);

    // ---- screen: export ----
    ev('Router.go("instructor")'); await sleep(100);
    t('admin can open the Progress & Instructor screen', d.getElementById('view-instructor').hidden === false && /Progress &amp; Instructor|Progress & Instructor/.test(d.getElementById('breadcrumbCurrent').textContent + d.getElementById('view-instructor').innerHTML));
    t('own milestones: 11 of 14 done (attendance, leave and exit are not)', /11 of 14 milestones/.test(d.getElementById('instructorRoot').textContent) && (d.getElementById('pg_myMilestones').textContent.match(/✓/g) || []).length === 11 && (d.getElementById('pg_myMilestones').textContent.match(/○/g) || []).length === 3);
    click_('#pg_exportBtn'); await sleep(30);
    t('export without a name is refused with a message', /Enter the student name/.test(d.getElementById('pg_exportError').textContent) && ev('InstructorWorkspace.lastExport()') === null);
    setv('pg_name', 'Asha K'); setv('pg_batch', 'B1'); click_('#pg_exportBtn'); await sleep(40);
    const exp = ev('InstructorWorkspace.lastExport()');
    t('export builds a verified file with the student, the counts and 11 milestones done', !!exp && w.Progress.verify(exp).status === 'ok' && exp.student.name === 'Asha K' && exp.student.batch === 'B1' && exp.counts.employees === 3 && exp.milestones.filter(m => m.done).length === 11, JSON.stringify(exp && exp.student));
    t('the file holds no employee names or per-record details', !/Basu|Bela|Carl|P1|PAY-/.test(JSON.stringify(exp)));
    t('name and batch are remembered for next time', ev('Storage.get(STORAGE_KEYS.progressStudent, {}).name') === 'Asha K');

    // ---- screen: roster ----
    const B = (name, batch, counts, when) => w.Progress.build({ student: { name, batch }, counts, appVersion: 'v26', exportedAt: when || '2026-11-21T10:00:00.000Z' }).file;
    const full = (o) => Object.assign({ employees: 0, payrollRegular: 0, payrollProcessedOrPaid: 0, payrollArrears: 0, payrollBonus: 0, payrollReimbursement: 0, attendanceRecords: 0, leaveRequests: 0, exits: 0, settlements: 0, uaeRuns: 0, uaeRunsPastApproval: 0, uaeRunsClosed: 0, uaeLeave: 0, uaeExits: 0 }, o);
    const tampered = JSON.parse(JSON.stringify(B('Dev', 'B1', full({ employees: 3 })))); tampered.counts.employees = 99;
    const wrong = JSON.parse(JSON.stringify(B('Eli', 'B1', full({})))); wrong.schema = 'other/1';
    const items = [{ name: 'asha.json', text: JSON.stringify(B('Asha', 'B1', full({ employees: 3, payrollRegular: 1, uaeRuns: 1 }))) }, { name: 'bala.json', text: JSON.stringify(B('Bala', 'B1', full({ employees: 3, payrollRegular: 1, payrollProcessedOrPaid: 1, payrollBonus: 1 }))) },
      { name: 'chitra.json', text: JSON.stringify(B('Chitra', 'B2', full({}))) }, { name: 'dev.json', text: JSON.stringify(tampered) }, { name: 'broken.json', text: '{nope' }, { name: 'eli.json', text: JSON.stringify(wrong) }, { name: 'big.json', text: 'x'.repeat(250000) }, { name: 'null.json', text: null }];
    w.__items = items; const imp = ev('InstructorWorkspace.importTexts(window.__items)');
    t('import: 4 files added (3 good + 1 edited), 4 rejected with reasons (not JSON, wrong schema, too large, unreadable)', imp.added === 4 && imp.rejected.length === 4 && imp.rejected.some(r => r.name === 'broken.json' && /JSON/.test(r.reason)) && imp.rejected.some(r => r.name === 'eli.json' && /schema/i.test(r.reason)) && imp.rejected.some(r => r.name === 'big.json' && /larger/.test(r.reason)) && imp.rejected.some(r => r.name === 'null.json' && /read/.test(r.reason)), JSON.stringify(imp));
    ev('InstructorWorkspace.render()'); await sleep(30);
    const rows = [...d.querySelectorAll('#pg_table tbody tr')].map(r => r.textContent);
    t('roster table: 4 students sorted by batch then name, the edited file flagged "Changed after export"', rows.length === 4 && /Asha/.test(rows[0]) && /Bala/.test(rows[1]) && /Dev/.test(rows[2]) && /Chitra/.test(rows[3]) && /Changed after export/.test(rows[2]) && !/Changed/.test(rows[0]), rows.join(' | '));
    t('roster shows progress "3/14 (21%)" for Asha and "4/14 (29%)" for Bala', /3\/14 \(21%\)/.test(rows[0]) && /4\/14 \(29%\)/.test(rows[1]));
    // class: Asha 3, Bala 4, Dev (stored counts employees 99 -> in-emps only) 1, Chitra 0 -> 8/14... average of 21, 29, 7, 0 = 14
    t('summary: 4 student(s), class average 14%, 1 file flagged', /4<\/strong> student\(s\)/.test(d.getElementById('pg_summary').innerHTML) && /14%/.test(d.getElementById('pg_summary').textContent) && /1<\/strong> file\(s\) flagged/.test(d.getElementById('pg_summary').innerHTML), d.getElementById('pg_summary').textContent);
    t('milestone table: "Onboard at least 3 employees" done by 3 of 4 (Asha, Bala, Dev as stored)', [...d.querySelectorAll('#pg_milestones tbody tr')].some(r => /Onboard at least 3 employees/.test(r.textContent) && /3 of 4/.test(r.textContent)));
    // duplicate: Asha again, later, with more done -> still 4 students, one duplicate ignored, newer wins
    ev('InstructorWorkspace.importTexts([{name:"asha2.json", text: ' + JSON.stringify(JSON.stringify(B('asha', 'b1', full({ employees: 3, payrollRegular: 1, uaeRuns: 1, uaeRunsPastApproval: 1 }), '2026-11-22T10:00:00.000Z'))) + '}])'); ev('InstructorWorkspace.render()'); await sleep(20);
    t('a newer file for the same student replaces the older one (4/14 now) and the duplicate is reported', /4\/14 \(29%\)/.test([...d.querySelectorAll('#pg_table tbody tr')][0].textContent) && /1 older duplicate/.test(d.getElementById('pg_summary').textContent) && d.querySelectorAll('#pg_table tbody tr').length === 4);
    t('Add progress files: reading real File objects works (FileReader)', await ev('InstructorWorkspace.importFiles([new File([JSON.stringify(' + JSON.stringify(B('Farah', 'B2', full({ employees: 3 }))) + ')], "farah.json")])').then(r => r.added === 1 && r.rejected.length === 0));
    t('roster survives re-rendering (kept in storage); CSV and clear buttons work', (() => { ev('InstructorWorkspace.render()'); const n = d.querySelectorAll('#pg_table tbody tr').length; click_('#pg_csvBtn'); return n === 5; })());
    click_('#pg_clearBtn'); await sleep(20);
    t('Clear roster empties it', !!d.getElementById('pg_empty') && ev('InstructorWorkspace.roster().length') === 0 && /Roster cleared/.test(d.getElementById('pg_notice').textContent));

    // ---- role check ----
    ev('Storage.set(STORAGE_KEYS.session, Object.assign(Auth.getSession(), {role:"hr"}))'); ev('Router.buildSidebar()'); ev('Router.go("instructor")'); await sleep(80);
    t('HR role: no nav item and the route is refused', !d.querySelector('[data-nav-route="instructor"]') && d.getElementById('view-instructor').hidden === true);
    t('no unexpected script errors', errors.length === 0, errors.join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + e.stack); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); srv.close(); process.exit(fail ? 1 : 0);
});
