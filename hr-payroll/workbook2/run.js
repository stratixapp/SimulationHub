const path = require('path'); const { runAll } = require('./dsl.js');
const parts = (process.env.PARTS || 'p1').split(',').flatMap(p => require('./parts/' + p + '.js'));
(async () => { const r = await runAll(parts, process.env.JSD || '/home/claude/jsd', { stopOnFail: process.env.STOP === '1' });
  r.results.forEach(x => console.log((x.ok ? 'OK   ' : 'FAIL ') + x.id + ' ' + x.title + (x.ok ? '' : ' @step ' + x.at + ' :: ' + x.error.slice(0, 220))));
  if (r.scriptErrors.length) console.log('script errors:', r.scriptErrors.slice(0, 3)); require('fs').writeFileSync(path.join(__dirname, 'result.json'), JSON.stringify(r, null, 1)); process.exit(r.results.every(x => x.ok) ? 0 : 1); })();
