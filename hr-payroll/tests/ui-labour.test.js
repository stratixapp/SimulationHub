/* jsdom tests of the Labour Law Lab and the menu entries. Usage: node tests/ui-labour.test.js <dir with node_modules/jsdom> */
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
    const root = () => d.getElementById('labourRoot'); const cards = () => root().querySelectorAll('.ll-case');
    const sel = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
    t('the sidebar and the HR menu offer the Labour Law Lab', !!d.querySelector('#sidebarNav [data-nav-route="labour-law"]') && Array.from(d.querySelectorAll('[data-gx-mod="hr"] .gx-drop-item')).some((b) => /Labour Law Lab/.test(b.textContent)));
    await go('labour-law'); await sleep(100);
    t('the lab opens with all 39 cases and the training-only notice', cards().length === 39 && /TRAINING ONLY/.test(root().textContent) && /0 of 39 solved/.test(root().textContent));
    sel('ll_country', 'IN'); t('filtering by country shows the 16 India cases and India topics only', cards().length === 16 && !/UAE-0/.test(root().textContent));
    sel('ll_country', 'AE'); sel('ll_topic', 'Probation'); t('filtering by topic shows the 2 UAE probation cases', cards().length === 2);
    sel('ll_topic', ''); sel('ll_level', 'Advanced'); const adv = cards().length; t('filtering by level works (every shown case is Advanced)', adv > 0 && Array.from(cards()).every((c) => /Advanced/.test(c.querySelector('.gx-tag').textContent)));
    sel('ll_level', ''); sel('ll_country', '');
    const card = (id) => root().querySelector('[data-case="' + id + '"]'); const chk = async (id) => { card(id).querySelector('[data-ll-act="check"]').click(); await sleep(20); };
    const radio = (id, i) => { const r = card(id).querySelector('input[type=radio][value="' + i + '"]'); r.checked = true; r.dispatchEvent(new w.Event('change', { bubbles: true })); };
    await chk('UAE-01'); t('checking an empty answer asks for one and does not count as a try', /first/.test(card('UAE-01').textContent) && w.eval('Storage.get("labour_progress", {})').admin === undefined);
    radio('UAE-01', 2); await chk('UAE-01'); t('a wrong choice says Not yet and shows the hint, not the answer', /Not yet/.test(card('UAE-01').textContent) && /Hint:/.test(card('UAE-01').textContent) && !/Why:/.test(card('UAE-01').textContent));
    radio('UAE-01', 1); await chk('UAE-01'); t('the right choice is marked Right, the explanation and reference appear and the case is locked', /Right/.test(card('UAE-01').textContent) && /Why:/.test(card('UAE-01').textContent) && /Reference:/.test(card('UAE-01').textContent) && card('UAE-01').querySelector('[data-ll-act="check"]').disabled);
    const num = (id, v) => { const el = card(id).querySelector('input[data-ll-num]'); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    num('UAE-13', '27000'); await chk('UAE-13'); num('UAE-13', '27100'); await chk('UAE-13');
    t('after two wrong checks the explanation can be shown', !!card('UAE-13').querySelector('[data-ll-act="reveal"]'));
    card('UAE-13').querySelector('[data-ll-act="reveal"]').click(); await sleep(20); t('revealing shows the correct figure and why', /Answer: 27,500\.00 AED/.test(card('UAE-13').textContent) && /165 days/.test(card('UAE-13').textContent));
    num('UAE-09', 'AED 46.88'); await chk('UAE-09'); t('a number with a unit prefix is accepted', /Right/.test(card('UAE-09').textContent));
    t('progress is stored per user and shown in the summary', /2 of 39 solved/.test(root().textContent) && w.eval('Storage.get("labour_progress", {})["' + w.eval('Auth.getSession().username') + '"]["UAE-01"].solved') === true);
    w.eval('LabourLabUi._reset()'); await go('dashboard'); await go('labour-law'); await sleep(50); t('progress survives leaving and re-opening the lab', /2 of 39 solved/.test(root().textContent));
    t('managers may open the lab (role routes)', w.eval('ROLE_ROUTES.manager.includes("labour-law") && ROLE_ROUTES.hr.includes("labour-law")'));
    click('[data-gx-go="hr:0"]'); await sleep(10);
    const item = Array.from(d.querySelectorAll('[data-gx-mod="settings"] .gx-drop-item')).find((b) => /Create Company/.test(b.textContent)); t('Settings has a Create Company (guided) item', !!item);
    click('[data-gx-toggle="settings"]'); const it2 = Array.from(d.querySelectorAll('[data-gx-mod="settings"] .gx-drop-item')).find((b) => /Create Company/.test(b.textContent)); click(it2); await sleep(300);
    t('that item opens the Organization screen and the company wizard', w.eval('Router.current') === 'organization' && !!d.getElementById('csDialog')); click('[data-cs="close"]'); await sleep(20);
    t('no unexpected script errors', errors.length === 0, errors.join(' | '));
  } catch (e) { fail++; console.log('  FAIL exception :: ' + (e.stack || e)); }
  console.log(`\n${pass} passed, ${fail} failed`); srv.close(); dom.window.close(); process.exit(fail ? 1 : 0);
});
