/* Run: node tests/workbook-complete-verify.test.js <dir containing node_modules/jsdom>
 * Carries out every task of the complete GCC edition on the real app (workbook2/run-complete.js) and checks the printed text. */
const { spawnSync } = require('child_process'); const path = require('path'); const fs = require('fs');
const jsd = process.argv[2] || '/home/claude/jsd'; let pass = 0, fail = 0; const t = (n, ok, x) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const r = spawnSync('node', [path.join(__dirname, '..', 'workbook2', 'run-complete.js')], { env: Object.assign({}, process.env, { JSD: jsd }), encoding: 'utf8', timeout: 280000 });
t('every task of the complete edition runs on the app', r.status === 0, (r.stdout || '').split('\n').filter(l => !/^OK/.test(l)).join(' | ').slice(0, 400));
const R = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workbook2', 'result-complete.json'), 'utf8'));
t('72 tasks in 13 parts, ids renumbered in order', R.results.length === 72 && new Set(R.results.map(x => x.part.split(' ')[0])).size === 13 && R.results[R.results.length - 1].id === '13.3');
const txt = R.results.map(x => x.explain.join(' ') + ' ' + x.steps.map(s => s.text || '').join(' ')).join(' ');
t('no code selectors or arrow functions in the printed text', !/\[data-|data-[a-z]+-action|querySelector|=>/.test(txt));
t('part references point at the new numbering', !/see Part 8\)|accounting workbook explains/.test(txt));
t('every question has an answer for the key', R.results.every(x => x.steps.filter(s => s.kind === 'ask').every(s => s.answer && (s.answer.value || s.answer.table || s.answer.vouchers || s.answer.grid))));
t('13 Excel questions, 8 extra drills, 6 Tally answers, 12 labour-law case answers, 10 calculation tables', R.results.flatMap(x => x.steps).filter(s => s.kind === 'ask' && /^Q/.test(s.qid)).length === 13 && R.results.flatMap(x => x.steps).filter(s => s.kind === 'ask' && /^T/.test(s.qid)).length === 6 && R.results.flatMap(x => x.steps).filter(s => s.kind === 'ask' && /^X\d/.test(s.qid)).length === 8 && R.results.flatMap(x => x.steps).filter(s => s.kind === 'ask' && /^(UAE|IND)-/.test(s.qid)).length === 12 && R.results.flatMap(x => x.steps).filter(s => s.kind === 'ask' && s.grid).length === 10);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
