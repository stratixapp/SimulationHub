/* Prints what a student can see and click on a screen: node tools/wk-probe.js <route> [tab-or-click-selector ...]  (uses /home/claude/jsd for jsdom) */
const { boot } = require('./wk-harness.js');
(async () => { const A = await boot(process.env.JSD || '/home/claude/jsd'); await A.login('admin', 'admin123'); const args = process.argv.slice(2); for (const a of args) if (a.startsWith('ctx:')) await A.ctx(a.slice(4)); await A.go(args[0]);
  for (const a of args.slice(1)) { if (a.startsWith('ctx:')) { } else if (a.startsWith('click:')) await A.click(a.slice(6)); else if (a.startsWith('text:')) await A.clickText(a.slice(5)); }
  const v = (e) => A.visible(e); const n = A.norm;
  const acts = Array.from(A.d.querySelectorAll('button,a[role=button],[role=tab]')).filter(v).filter(e => !e.closest('#sidebarNav,header,.topbar')).map(e => { const at = Array.from(e.attributes).filter(x => /^data-.*(action|tab|id|to)$/.test(x.name) && x.name !== 'data-nav-route').map(x => x.name.replace('data-', '') + '=' + x.value).join(' '); return n(e.textContent).slice(0, 40) + (at ? ' {' + at.slice(0, 70) + '}' : ''); });
  console.log('BUTTONS:', Array.from(new Set(acts)).slice(0, 45).join(' | '));
  const f = Array.from(A.d.querySelectorAll('input,select,textarea')).filter(e => v(e) && e.type !== 'hidden' && e.id && !/^login_/.test(e.id)).map(e => { const l = A.d.querySelector('label[for="' + e.id + '"]'); return e.id + ':' + (l ? n(l.textContent).slice(0, 38) : '?'); });
  console.log('FIELDS:', f.slice(0, 40).join(' | '));
  console.log('HEADINGS:', Array.from(A.d.querySelectorAll('h1,h2,h3')).filter(v).filter(e => !e.closest('#sidebarNav')).map(e => n(e.textContent).slice(0, 50)).slice(0, 12).join(' | '));
  await A.close(); process.exit(0); })();
