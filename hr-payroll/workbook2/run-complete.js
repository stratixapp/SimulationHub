/* Runs the COMPLETE edition (every part, in office order) against the real app and writes workbook2/result-complete.json.
 * Order: 1-7 as in the Office Operations Workbook, 8 Excel desk (p9), 9 Accounts in Tally (p10 method, then the Tally Check tasks of p8). Task ids are renumbered; Part 10 (p11) is the advanced desk: company wizard, WPS SIF, labour law. */
const path = require('path'); const fs = require('fs'); const { runAll } = require('./dsl.js');
const PLAN = [['p1', null], ['p3', null], ['p4', null], ['p5', null], ['p6', null], ['p7', null], ['p9', '8 Excel desk'], ['p13', null], ['p10', '9 Accounts in Tally'], ['p8', '9 Accounts in Tally'], ['p11', null], ['p12', null], ['p14', null]];
const tasks = PLAN.flatMap(([f, part]) => require('./parts/' + f + '.js').map(t => Object.assign({}, t, part ? { part } : {})));
const counter = {}; tasks.forEach(t => { const n = t.part.split(' ')[0]; counter[n] = (counter[n] || 0) + 1; t.id = n + '.' + counter[n]; });
const FIX = [[/see Part 8\)/g, 'see Part 9)'], [/The accounting workbook explains the method in detail\./g, 'Tasks 9.1 to 9.5 explain the method in Tally step by step.']];
(async () => { const r = await runAll(tasks, process.env.JSD || '/home/claude/jsd', { stopOnFail: process.env.STOP === '1' });
  r.results.forEach(x => { x.explain = x.explain.map(s => FIX.reduce((a, [re, b]) => a.replace(re, b), s)); x.steps.forEach(s => { if (s.text) s.text = FIX.reduce((a, [re, b]) => a.replace(re, b), s.text); }); });
  r.results.forEach(x => console.log((x.ok ? 'OK   ' : 'FAIL ') + x.id + ' ' + x.title + (x.ok ? '' : ' @step ' + x.at + ' :: ' + x.error.slice(0, 220))));
  if (r.scriptErrors.length) console.log('script errors:', r.scriptErrors.slice(0, 3));
  r.builtFor = new Date().toISOString().slice(0, 10); fs.writeFileSync(path.join(__dirname, 'result-complete.json'), JSON.stringify(r, null, 1)); process.exit(r.results.every(x => x.ok) && !r.scriptErrors.length ? 0 : 1); })();
