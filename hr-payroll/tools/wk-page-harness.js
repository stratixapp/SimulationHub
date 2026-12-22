/* In-page version of tools/wk-harness.js for a REAL browser run (tools/wk-browser.js). Same API as the jsdom harness, but clicks are real mouse clicks at the
 * centre of the element (an element that is covered, hidden or off-screen is reported as a layout issue), and layout is checked after every task. */
(function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  const visible = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { if (e.hidden || (e.style && e.style.display === 'none')) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
  const desc = (e) => !e ? 'nothing' : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + norm(e.textContent || '').slice(0, 30) + '"';
  const errors = window.__errs = window.__errs || []; const toasts = []; const issues = window.__issues = [];
  const T = Toast; const orig = T.show.bind(T); T.show = (m, t, du) => { toasts.push({ type: t || 'info', message: m }); return orig(m, t, du); };
  const A = { w: window, d: document, errors, toasts, sleep, visible, norm,
    el: (sel) => (typeof sel === 'string' ? document.querySelector(sel) : sel),
    async waitFor(fn, ms) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > (ms || 4000)) return null; await sleep(40); } },
    async _real(el, label) {
      if (window.__trace) window.__trace('click ' + (label || desc(el)));
      el.scrollIntoView({ block: 'center', inline: 'center' }); await sleep(25); const r = el.getBoundingClientRect(); const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
      const top = document.elementFromPoint(x, y); const ok = top && (top === el || el.contains(top) || top.contains(el));
      if (r.width === 0 || r.height === 0) issues.push({ kind: 'zero-size', what: label || desc(el) });
      if (!ok && top && /toast/.test(String(top.className) + String((top.parentElement || {}).className)) && getComputedStyle(top.closest('.toast-container') || top).pointerEvents === 'none') { await window.__mouse(x, y); } else if (!ok) { issues.push({ kind: 'covered', what: (label || desc(el)), by: desc(top), route: window.Router && Router.current }); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
      else await window.__mouse(x, y);
      await sleep(70);
    },
    click(sel) { if (sel === '#logoutBtn') { const pb = document.getElementById('profileBtn'); const lb = document.getElementById('logoutBtn'); if (pb && lb && lb.getBoundingClientRect().width === 0) return (async () => { await A._real(pb, '#profileBtn (open the profile menu)'); return A._real(document.getElementById('logoutBtn'), '#logoutBtn'); })(); } const now = typeof sel === 'string' ? document.querySelector(sel) : sel; if (now) return A._real(now, typeof sel === 'string' ? sel : undefined); return (async () => { const e2 = await A.waitFor(() => document.querySelector(sel)); if (!e2) throw new Error('missing ' + sel); return A._real(e2, sel); })(); },
    btn(text, scope) { const re = text instanceof RegExp ? text : new RegExp('^\\s*' + String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i'); const root = scope ? A.el(scope) : document; const c = Array.from(root.querySelectorAll('button,a,[role=button],[role=tab]')).filter((e) => visible(e) && re.test(norm(e.textContent))); return c[0] || null; },
    async clickText(text, scope) { const b = A.btn(text, scope); if (!b) throw new Error('no visible button "' + text + '"' + (scope ? ' in ' + scope : '')); return A.click(b); },
    async go(route) { Router.go(route); await sleep(150); },
    set(id, v) { const el = document.getElementById(id); if (!el) throw new Error('no field #' + id); if (el.tagName === 'SELECT') { const opt = Array.from(el.options).find((x) => x.value === String(v) || norm(x.textContent) === String(v)) || Array.from(el.options).find((x) => norm(x.textContent).toLowerCase().indexOf(String(v).toLowerCase()) === 0); if (!opt) throw new Error('#' + id + ' has no option "' + v + '"'); el.value = opt.value; } else if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el; },
    fill(m) { Object.keys(m).forEach((k) => A.set(k, m[k])); },
    val: (id) => { const el = document.getElementById(id); return el ? el.value : null; },
    text: (sel) => norm((sel ? document.querySelector(sel) : document.body).textContent),
    last: () => (toasts.length ? toasts[toasts.length - 1] : null), clearToasts: () => { toasts.length = 0; },
    store: (key) => { let ws = null; try { ws = (Auth.getSession() || {}).workspace || null; } catch (e) { /* none */ } const keys = Object.keys(localStorage); const k = (ws && keys.find((x) => x === 'ws__' + ws + '__' + key)) || keys.find((x) => x === key || x.endsWith('__' + key)); return k ? JSON.parse(localStorage.getItem(k)) : null; },
    async ctx(company) { Shell.setContext({ country: company.slice(0, 2) === 'AE' ? 'AE' : 'IN', company }); Shell.renderContext && Shell.renderContext(); await sleep(80); },
    async login(u, p) { document.getElementById('login_username').value = u; document.getElementById('login_password').value = p; document.getElementById('loginForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await sleep(400); },
    async close() { /* the page stays open */ },
    layout() {
      const out = []; const W = window.innerWidth; const de = document.documentElement;
      if (de.scrollWidth > W + 1) { const off = []; document.querySelectorAll('body *').forEach((e) => { if (off.length > 4 || !visible(e)) return; const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1) { let p = e.parentElement, inScroll = false; while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { inScroll = true; break; } p = p.parentElement; } if (!inScroll) off.push(desc(e) + ' right=' + Math.round(r.right)); } }); out.push({ kind: 'h-scroll', width: de.scrollWidth, viewport: W, offenders: off }); }
      document.querySelectorAll('button, .btn, a.nav-item, .gx-tile, .gx-mod-btn').forEach((b) => { if (!visible(b)) return; const cs = getComputedStyle(b); if ((cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis') && b.scrollWidth > b.clientWidth + 2) out.push({ kind: 'clipped-text', what: desc(b) }); });
      document.querySelectorAll('img').forEach((i) => { if (visible(i) && i.complete && i.naturalWidth === 0) out.push({ kind: 'broken-image', what: i.getAttribute('src') }); });
      document.querySelectorAll('[role=dialog]').forEach((dlg) => { const r = dlg.getBoundingClientRect(); if (r.width > W + 1 || r.height > window.innerHeight + 1) out.push({ kind: 'dialog-bigger-than-screen', what: desc(dlg), w: Math.round(r.width), h: Math.round(r.height) }); });
      return out;
    },
    /* Programmatic helper steps (do:) click several things in a row without waiting: they get an immediate click, like the jsdom harness. The visible steps use real clicks. */
    forDo() { return Object.create(A, { click: { value(sel) { const fire = (el) => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); return sleep(70); }; const now = typeof sel === 'string' ? document.querySelector(sel) : sel; if (now) return fire(now); return (async () => { const e2 = await A.waitFor(() => document.querySelector(sel)); if (!e2) throw new Error('missing ' + sel); return fire(e2); })(); } } }); },
    async onTask(t, res) { const lay = A.layout(); if (lay.length) issues.push({ kind: 'layout', task: t.id, route: Router.current, items: lay }); await window.__shot(t.id.replace(/\./g, '_')); window.__taskDone(t.id, res.ok); }
  };
  /* The app reloads the page when a person signs out, which would end this walkthrough: do what the reload leads to (session gone, sign-in screen shown) without it. */
  Auth.logout = function () { Storage.remove(STORAGE_KEYS.session); document.getElementById('appShell').hidden = true; document.getElementById('authShell').hidden = false; };
  window.__A = A;
})();
