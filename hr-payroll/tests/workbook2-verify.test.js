/* Run: node tests/workbook2-verify.test.js <dir with node_modules/jsdom> — executes EVERY step of the Office Operations Workbook against the real app. A task that cannot be done as printed fails the test. */
const path = require('path'); const { runAll } = require('../workbook2/dsl.js');
const jsd = process.argv[2] || '/home/claude/jsd';
const parts = ['p1', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'].flatMap(p => require('../workbook2/parts/' + p + '.js'));
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra ? ' :: ' + extra : '')); } };
(async () => {
  const r = await runAll(parts, jsd); const by = {}; r.results.forEach(x => { by[x.part] = by[x.part] || []; by[x.part].push(x); });
  Object.keys(by).forEach(p => { const bad = by[p].filter(x => !x.ok); t('Part ' + p + ': all ' + by[p].length + ' tasks can be done exactly as printed', bad.length === 0, bad.map(x => x.id + ' @' + x.at + ' ' + x.error).join(' | ').slice(0, 300)); });
  t('every task has an explanation, steps, an expected result and at least one common mistake', r.results.every(x => x.explain.length >= 1 && x.steps.filter(s => s.kind !== 'note').length >= 2 && x.result && x.mistakes.length >= 1));
  t('every task names who signs in', r.results.every(x => x.role && x.role.length));
  t('no printed step contains a code selector or a script', r.results.every(x => x.steps.every(s => !/data-[a-z]+-action|\[data-|querySelector|=>/.test(s.text))));
  t('only yourself, your practice manager and your practice finance controller are ever used (no fixed practice logins in the printed text)', r.results.every(x => x.steps.every(s => !/admin123|hr123|fin123|sign in as <b>(admin|hr|finance)\b/.test(s.text))));
  t('no unexpected script errors in the app while the tasks ran', r.scriptErrors.length === 0, r.scriptErrors.slice(0, 2).join(' | '));
  t('hiring created the employee that payroll then paid (UAE-E007 is on a closed run)', !!r.state.empId && r.state.empId === 'UAE-E007');
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
