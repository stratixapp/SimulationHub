/* Boots the real app in jsdom for workbook walkthroughs. Every workbook task is executed through this harness so that the steps printed in the book are proven to work.
 * Usage: const { boot } = require('./wk-harness.js'); const A = await boot('/path/containing/node_modules'); */
const path = require('path'), http = require('http'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function boot(jsdomDir, o) {
  o = o || {}; const { JSDOM, VirtualConsole } = require(path.resolve(jsdomDir, 'node_modules/jsdom'));
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port; const errors = [];
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Could not load (link|stylesheet)|fonts\.g|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromURL('http://localhost:' + port + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(win) { const u = require('util'); win.TextEncoder = win.TextEncoder || u.TextEncoder; win.TextDecoder = win.TextDecoder || u.TextDecoder; }, virtualConsole: vc });
  const w = dom.window, d = w.document; for (let i = 0; i < 400 && !(w.Utils && w.Router && w.Auth && w.EmployeeModule && d.getElementById('loginForm')); i++) await sleep(50); await sleep(150);
  const toasts = []; const T = w.eval('Toast'); const origShow = T.show.bind(T); T.show = (m, t, du) => { toasts.push({ type: t || 'info', message: m }); return origShow(m, t, du); };
  const visible = (el) => { for (let e = el; e && e !== d.body; e = e.parentElement) { if (e.hidden || (e.style && e.style.display === 'none')) return false; } return true; };
  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  const A = { w, d, errors, toasts, sleep, visible, norm,
    el: (sel) => (typeof sel === 'string' ? d.querySelector(sel) : sel),
    async waitFor(fn, ms) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > (ms || 4000)) return null; await sleep(40); } },
    click(sel) { const fire = (el) => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); return A.sleep(70); }; const now = typeof sel === 'string' ? d.querySelector(sel) : sel; if (now) return fire(now); return (async () => { const e2 = await A.waitFor(() => d.querySelector(sel)); if (!e2) throw new Error('missing ' + sel); return fire(e2); })(); },
    btn(text, scope) { const re = text instanceof RegExp ? text : new RegExp('^\\s*' + String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i'); const root = scope ? A.el(scope) : d; const c = Array.from(root.querySelectorAll('button,a,[role=button],[role=tab]')).filter(e => visible(e) && re.test(norm(e.textContent))); return c[0] || null; },
    async clickText(text, scope) { const b = A.btn(text, scope); if (!b) throw new Error('no visible button "' + text + '"' + (scope ? ' in ' + scope : '')); return A.click(b); },
    async go(route) { w.eval('Router.go("' + route + '")'); await sleep(150); },
    set(id, v) { const el = d.getElementById(id); if (!el) throw new Error('no field #' + id); if (el.tagName === 'SELECT') { const opt = Array.from(el.options).find(x => x.value === String(v) || norm(x.textContent) === String(v)) || Array.from(el.options).find(x => norm(x.textContent).toLowerCase().indexOf(String(v).toLowerCase()) === 0); if (!opt) throw new Error('#' + id + ' has no option "' + v + '" (has: ' + Array.from(el.options).map(x => x.textContent.trim()).join(' / ') + ')'); el.value = opt.value; } else if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); return el; },
    fill(m) { Object.keys(m).forEach(k => A.set(k, m[k])); },
    val: (id) => { const el = d.getElementById(id); return el ? el.value : null; },
    text: (sel) => norm((sel ? d.querySelector(sel) : d.body).textContent),
    last: () => toasts.length ? toasts[toasts.length - 1] : null,
    clearToasts: () => { toasts.length = 0; },
    store: (key) => { let ws = null; try { ws = w.eval('(Auth.getSession() || {}).workspace || null'); } catch (e) {} const keys = Object.keys(w.localStorage); const k = (ws && keys.find(x => x === 'ws__' + ws + '__' + key)) || keys.find(x => x === key || x.endsWith('__' + key)); return k ? JSON.parse(w.localStorage.getItem(k)) : null; },
    async ctx(company) { w.Shell.setContext({ country: company.slice(0, 2) === 'AE' ? 'AE' : 'IN', company }); w.Shell.renderContext && w.Shell.renderContext(); await sleep(80); },
    async login(u, p) { d.getElementById('login_username').value = u; d.getElementById('login_password').value = p; d.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(400); },
    async close() { srv.close(); dom.window.close(); } };
  return A;
}
module.exports = { boot };
