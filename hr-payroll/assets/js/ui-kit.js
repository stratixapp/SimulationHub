/* Dot Ecosystem UI kit — reusable, dependency-free, accessible components.
 * Dropdown (ARIA menu), DatePicker (progressive enhancement of input[type=date]), Table (sort + pagination), Form a11y wiring,
 * Modal (+ focus trap/return for every .modal-overlay), States (empty/loading/error/denied/success), Charts (bars, donut), busy buttons, announcer. */
(function (root) {
  'use strict';
  const D = root.document;
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || D).querySelector(s), $$ = (s, r) => Array.prototype.slice.call((r || D).querySelectorAll(s));
  let uid = 0; const nid = (p) => p + (++uid);
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const visible = (el) => !!(el.offsetParent !== null || el.getClientRects().length) || el.closest('[hidden]') === null;
  const fire = (el, type) => el.dispatchEvent(new root.Event(type, { bubbles: true }));

  /* ---------- announcer (screen readers) ---------- */
  function announce(msg) { let el = $('#dsAnnouncer'); if (!el) { el = D.createElement('div'); el.id = 'dsAnnouncer'; el.className = 'sr-only'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); D.body.appendChild(el); } el.textContent = ''; root.setTimeout(() => { el.textContent = msg; }, 30); }

  /* ---------- dropdown (WAI-ARIA menu button, radio items) ---------- */
  function dropdown(o) {
    const trigger = o.trigger; let menu = null, isOpen = false, typed = '', typedAt = 0;
    trigger.setAttribute('aria-haspopup', 'menu'); trigger.setAttribute('aria-expanded', 'false');
    const items = () => (menu ? $$('.ds-menu-item:not([disabled])', menu) : []);
    function build() {
      menu = D.createElement('div'); menu.className = 'ds-menu' + (o.align === 'end' ? ' ds-menu-end' : ''); menu.setAttribute('role', 'menu'); menu.id = nid('ds-menu-'); if (o.label) menu.setAttribute('aria-label', o.label); trigger.setAttribute('aria-controls', menu.id);
      menu.innerHTML = o.items().map((it) => '<button type="button" class="ds-menu-item" role="menuitemradio" tabindex="-1" aria-checked="' + (it.selected ? 'true' : 'false') + '" data-id="' + esc(it.id) + '"' + (it.disabled ? ' disabled' : '') + '><span class="ds-menu-check" aria-hidden="true">' + (it.selected ? '✓' : '') + '</span><span class="ds-menu-text"><span class="ds-menu-label">' + esc(it.label) + '</span>' + (it.sub ? '<span class="ds-menu-sub">' + esc(it.sub) + '</span>' : '') + '</span>' + (it.badge ? '<span class="ds-menu-badge">' + esc(it.badge) + '</span>' : '') + '</button>').join('');
      (trigger.parentNode.classList.contains('ds-menu-wrap') ? trigger.parentNode : trigger.parentNode).appendChild(menu);
      menu.addEventListener('click', (e) => { const b = e.target.closest('.ds-menu-item'); if (!b || b.disabled) return; close(true); o.onSelect(b.getAttribute('data-id')); });
      menu.addEventListener('keydown', onMenuKey);
    }
    function open(which) { if (isOpen) return; build(); isOpen = true; trigger.setAttribute('aria-expanded', 'true'); const it = items(); const sel = it.findIndex((b) => b.getAttribute('aria-checked') === 'true'); const idx = which === 'last' ? it.length - 1 : which === 'first' ? 0 : (sel >= 0 ? sel : 0); if (it[idx]) it[idx].focus(); D.addEventListener('mousedown', outside, true); }
    function close(refocus) { if (!isOpen) return; isOpen = false; trigger.setAttribute('aria-expanded', 'false'); if (menu && menu.parentNode) menu.parentNode.removeChild(menu); menu = null; D.removeEventListener('mousedown', outside, true); if (refocus) trigger.focus(); }
    function outside(e) { if (menu && !menu.contains(e.target) && !trigger.contains(e.target)) close(false); }
    function onMenuKey(e) {
      const it = items(); const i = it.indexOf(D.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); it[(i + 1) % it.length].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); it[(i - 1 + it.length) % it.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); it[0].focus(); } else if (e.key === 'End') { e.preventDefault(); it[it.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (e.key === 'Tab') { close(false); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { const now = Date.now(); typed = (now - typedAt > 700 ? '' : typed) + e.key.toLowerCase(); typedAt = now; const m = it.find((b) => b.textContent.replace('✓', '').trim().toLowerCase().indexOf(typed) === 0); if (m) m.focus(); }
    }
    trigger.addEventListener('click', () => { isOpen ? close(false) : open(); });
    trigger.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); open('first'); } else if (e.key === 'ArrowUp') { e.preventDefault(); open('last'); } else if (e.key === 'Escape' && isOpen) { e.stopPropagation(); close(true); } });
    return { open, close, isOpen: () => isOpen };
  }

  /* ---------- date picker (enhances native date inputs; the input stays the source of truth) ---------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const pad = (n) => String(n).padStart(2, '0'); const isoOf = (y, m, d) => y + '-' + pad(m + 1) + '-' + pad(d);
  const parseIso = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null; };
  let calOpen = null;
  function closeCal(refocus) { if (!calOpen) return; const c = calOpen; calOpen = null; D.removeEventListener('mousedown', c.outside, true); c.el.remove(); if (refocus) c.btn.focus(); }
  function openCal(input, btn) {
    closeCal(false); const start = parseIso(input.value) || (() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; })(); let view = { y: start.y, m: start.m }; let focusDay = start.d;
    const min = parseIso(input.min), max = parseIso(input.max); const el = D.createElement('div'); el.className = 'ds-cal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Choose date'); el.id = nid('ds-cal-');
    const inRange = (y, m, d) => { const k = isoOf(y, m, d); return (!min || k >= isoOf(min.y, min.m, min.d)) && (!max || k <= isoOf(max.y, max.m, max.d)); };
    function render() {
      const first = new Date(Date.UTC(view.y, view.m, 1)); const lead = (first.getUTCDay() + 6) % 7; const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate(); const cur = parseIso(input.value); const t = new Date();
      let cells = ''; for (let i = 0; i < lead; i++) cells += '<span></span>';
      for (let d = 1; d <= days; d++) { const sel = cur && cur.y === view.y && cur.m === view.m && cur.d === d; const today = t.getFullYear() === view.y && t.getMonth() === view.m && t.getDate() === d; const ok = inRange(view.y, view.m, d);
        cells += '<button type="button" class="ds-cal-day' + (sel ? ' is-selected' : '') + (today ? ' is-today' : '') + '" data-d="' + d + '" tabindex="' + (d === focusDay ? 0 : -1) + '"' + (ok ? '' : ' disabled') + (sel ? ' aria-pressed="true"' : '') + ' aria-label="' + d + ' ' + MONTHS[view.m] + ' ' + view.y + '">' + d + '</button>'; }
      el.innerHTML = '<div class="ds-cal-head"><button type="button" class="ds-cal-nav" data-nav="-1" aria-label="Previous month">‹</button><div class="ds-cal-title" aria-live="polite">' + MONTHS[view.m] + ' ' + view.y + '</div><button type="button" class="ds-cal-nav" data-nav="1" aria-label="Next month">›</button></div>' +
        '<div class="ds-cal-grid" role="group" aria-label="' + MONTHS[view.m] + ' ' + view.y + '">' + DOW.map((x) => '<span class="ds-cal-dow" aria-hidden="true">' + x + '</span>').join('') + cells + '</div><div class="ds-cal-foot"><button type="button" class="btn btn-ghost btn-sm" data-act="today">Today</button><button type="button" class="btn btn-ghost btn-sm" data-act="clear">Clear</button><button type="button" class="btn btn-ghost btn-sm" data-act="close">Close</button></div>';
    }
    function pick(d) { input.value = isoOf(view.y, view.m, d); fire(input, 'input'); fire(input, 'change'); closeCal(true); }
    function shift(days) { const t = new Date(Date.UTC(view.y, view.m, focusDay + days)); view = { y: t.getUTCFullYear(), m: t.getUTCMonth() }; focusDay = t.getUTCDate(); render(); const b = $('.ds-cal-day[data-d="' + focusDay + '"]', el); if (b) b.focus(); }
    function month(n) { const t = new Date(Date.UTC(view.y, view.m + n, 1)); view = { y: t.getUTCFullYear(), m: t.getUTCMonth() }; focusDay = Math.min(focusDay, new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate()); render(); }
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.d) pick(+b.dataset.d); else if (b.dataset.nav) { month(+b.dataset.nav); const x = $('.ds-cal-nav[data-nav="' + b.dataset.nav + '"]', el); if (x) x.focus(); } else if (b.dataset.act === 'today') { const n = new Date(); view = { y: n.getFullYear(), m: n.getMonth() }; pick(n.getDate()); } else if (b.dataset.act === 'clear') { input.value = ''; fire(input, 'input'); fire(input, 'change'); closeCal(true); } else if (b.dataset.act === 'close') closeCal(true); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCal(true); return; } if (!e.target.classList.contains('ds-cal-day')) { if (e.key === 'Tab' && !e.shiftKey && e.target.dataset.act === 'close') { e.preventDefault(); const f = $('.ds-cal-nav', el); if (f) f.focus(); } return; }
      const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }; if (e.key in map) { e.preventDefault(); shift(map[e.key]); } else if (e.key === 'Home') { e.preventDefault(); shift(-((new Date(Date.UTC(view.y, view.m, focusDay)).getUTCDay() + 6) % 7)); } else if (e.key === 'End') { e.preventDefault(); shift(6 - ((new Date(Date.UTC(view.y, view.m, focusDay)).getUTCDay() + 6) % 7)); } else if (e.key === 'PageUp') { e.preventDefault(); month(e.shiftKey ? -12 : -1); const b = $('.ds-cal-day[data-d="' + focusDay + '"]', el); if (b) b.focus(); } else if (e.key === 'PageDown') { e.preventDefault(); month(e.shiftKey ? 12 : 1); const b = $('.ds-cal-day[data-d="' + focusDay + '"]', el); if (b) b.focus(); } });
    render(); btn.parentNode.appendChild(el); const outside = (e) => { if (!el.contains(e.target) && !btn.contains(e.target)) closeCal(false); }; D.addEventListener('mousedown', outside, true); calOpen = { el, btn, outside };
    const f = $('.ds-cal-day[tabindex="0"]', el) || $('.ds-cal-day:not([disabled])', el); if (f) f.focus();
  }
  function enhanceDate(input) {
    if (input.dataset.dsDate || input.dataset.noPicker || input.closest('.ds-cal')) return; input.dataset.dsDate = '1';
    const wrap = D.createElement('span'); wrap.className = 'ds-date'; input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    const btn = D.createElement('button'); btn.type = 'button'; btn.className = 'ds-date-btn'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-label', 'Choose date' + (input.id ? ' for ' + (($('label[for="' + input.id + '"]') || {}).textContent || 'field').trim() : ''));
    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    btn.addEventListener('click', () => { calOpen && calOpen.btn === btn ? closeCal(true) : openCal(input, btn); }); wrap.appendChild(btn);
  }

  /* ---------- tables: sortable headers + client-side pagination (rows always stay in the DOM) ---------- */
  const cellKey = (td) => { const t = (td ? td.textContent : '').trim(); const n = parseFloat(t.replace(/[,\s]/g, '').replace(/^[-−]/, '-')); if (/^[-−]?[\d,]+(\.\d+)?(\s*(AED|%))?$/.test(t) && !isNaN(n)) return { n }; if (/^\d{4}-\d{2}-\d{2}/.test(t)) return { s: t.slice(0, 10) }; return { s: t.toLowerCase() }; };
  function enhanceTable(t) {
    if (t.dataset.dsEnh || !t.tBodies[0] || !t.tHead || !t.tHead.rows[0]) return; const body = t.tBodies[0]; const rows0 = Array.prototype.slice.call(body.rows);
    if (rows0.length < 2 || rows0.some((r) => Array.prototype.some.call(r.cells, (c) => c.colSpan > 1))) return; t.dataset.dsEnh = '1';
    const size = parseInt(t.dataset.dsPage || '10', 10); let page = 1, sortCol = -1, dir = 'none'; let pager = null; const ths = Array.prototype.slice.call(t.tHead.rows[0].cells);
    function apply() { const rows = Array.prototype.slice.call(body.rows); const pages = Math.max(1, Math.ceil(rows.length / size)); page = Math.min(page, pages); rows.forEach((r, i) => { r.hidden = !(i >= (page - 1) * size && i < page * size); });
      if (rows.length <= size) { if (pager) { pager.remove(); pager = null; } return; } if (!pager) { pager = D.createElement('div'); pager.className = 'ds-pager'; const host = t.closest('.table-scroll') || t; host.parentNode.insertBefore(pager, host.nextSibling); pager.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; page = b.dataset.p === 'prev' ? page - 1 : b.dataset.p === 'next' ? page + 1 : +b.dataset.p; apply(); const nb = pager.querySelector('[aria-current="page"]'); if (nb) nb.focus(); }); }
      const a = (page - 1) * size + 1, z = Math.min(rows.length, page * size); let nums = ''; for (let p = 1; p <= pages; p++) nums += '<button type="button" data-p="' + p + '"' + (p === page ? ' aria-current="page"' : '') + ' aria-label="Page ' + p + '">' + p + '</button>';
      pager.setAttribute('role', 'navigation'); pager.setAttribute('aria-label', 'Table pagination'); pager.innerHTML = '<span>Showing <strong>' + a + '–' + z + '</strong> of <strong>' + rows.length + '</strong></span><span class="ds-pager-btns"><button type="button" data-p="prev"' + (page === 1 ? ' disabled' : '') + ' aria-label="Previous page">‹</button>' + nums + '<button type="button" data-p="next"' + (page === pages ? ' disabled' : '') + ' aria-label="Next page">›</button></span>'; }
    function sort(ci) { dir = sortCol === ci && dir === 'ascending' ? 'descending' : 'ascending'; sortCol = ci; const rows = Array.prototype.slice.call(body.rows); const keyed = rows.map((r, i) => ({ r, i, k: cellKey(r.cells[ci]) }));
      keyed.sort((x, y) => { let c; if (x.k.n !== undefined && y.k.n !== undefined) c = x.k.n - y.k.n; else c = String(x.k.s !== undefined ? x.k.s : x.k.n).localeCompare(String(y.k.s !== undefined ? y.k.s : y.k.n), undefined, { numeric: true }); return (dir === 'ascending' ? c : -c) || x.i - y.i; }); keyed.forEach((o) => body.appendChild(o.r));
      ths.forEach((th, i) => th.setAttribute('aria-sort', i === ci ? dir : 'none')); page = 1; apply(); announce('Sorted by ' + ths[ci].textContent.trim() + ', ' + dir); }
    ths.forEach((th, ci) => { if (!th.textContent.trim()) return; th.classList.add('ds-sortable'); th.tabIndex = 0; th.setAttribute('aria-sort', 'none'); th.addEventListener('click', () => sort(ci)); th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort(ci); } }); });
    apply();
  }

  /* ---------- forms: wire visible errors / required markers / names to ARIA ---------- */
  function wireForms(scope) {
    $$('.form-field', scope).forEach((ff) => { const ctl = $('input:not([type="hidden"]),select,textarea', ff); if (!ctl) return; const err = $(':scope > .field-error', ff); const live = err && !err.hidden && err.textContent.trim();
      if (live) { if (!err.id) err.id = nid('ds-err-'); ctl.setAttribute('aria-invalid', 'true'); const ids = (ctl.getAttribute('aria-describedby') || '').split(' ').filter(Boolean); if (ids.indexOf(err.id) < 0) ids.push(err.id); ctl.setAttribute('aria-describedby', ids.join(' ')); }
      else if (ctl.getAttribute('aria-invalid') === 'true' && ctl.dataset.dsInvalid !== 'manual') { ctl.removeAttribute('aria-invalid'); const ids = (ctl.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x.indexOf('ds-err-') !== 0); ids.length ? ctl.setAttribute('aria-describedby', ids.join(' ')) : ctl.removeAttribute('aria-describedby'); }
      const lab = $('label', ff); if (lab && $('.req', lab) && !ctl.hasAttribute('aria-required')) ctl.setAttribute('aria-required', 'true'); });
    $$('input:not([type="hidden"]),select,textarea', scope).forEach((c) => { if (c.getAttribute('aria-label') || c.getAttribute('aria-labelledby') || c.title) return; if (c.id && $('label[for="' + c.id + '"]', D)) return; if (c.closest('label')) return; const ff = c.closest('.form-field'); const fl = ff && $('label', ff); const n = (fl && fl.textContent.trim()) || c.getAttribute('placeholder') || c.getAttribute('name') || c.id; if (n) c.setAttribute('aria-label', n.replace(/[_-]+/g, ' ')); });
  }

  /* ---------- modal: programmatic dialog + focus management for every overlay ---------- */
  let lastFocus = null;
  function trap(overlay) { const dlg = $('.modal', overlay) || overlay; lastFocus = D.activeElement; const f = $('[autofocus]', dlg) || $(FOCUSABLE, dlg); if (f) root.setTimeout(() => f.focus(), 0); overlay._trap = (e) => { if (e.key !== 'Tab') return; const els = $$(FOCUSABLE, dlg).filter((x) => x.offsetParent !== null || x === D.activeElement); if (!els.length) return; const first = els[0], last = els[els.length - 1]; if (e.shiftKey && D.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus(); } }; D.addEventListener('keydown', overlay._trap); }
  function untrap(overlay) { if (overlay._trap) { D.removeEventListener('keydown', overlay._trap); overlay._trap = null; } if (lastFocus && D.contains(lastFocus) && typeof lastFocus.focus === 'function') lastFocus.focus(); lastFocus = null; }
  function watchOverlays() { new root.MutationObserver((muts) => { muts.forEach((m) => { if (m.type !== 'attributes' || m.attributeName !== 'hidden' || !m.target.classList || !m.target.classList.contains('modal-overlay')) return; m.target.hidden ? untrap(m.target) : trap(m.target); }); }).observe(D.body, { attributes: true, subtree: true, attributeFilter: ['hidden'] }); }
  function modal(o) {
    const ov = D.createElement('div'); ov.className = 'modal-overlay'; const idT = nid('ds-modal-title-'); ov.innerHTML = '<div class="modal ' + (o.size === 'lg' ? 'modal-lg' : o.size === 'sm' ? 'modal-sm' : '') + '" role="dialog" aria-modal="true" aria-labelledby="' + idT + '"><div class="modal-header"><h3 id="' + idT + '">' + esc(o.title) + '</h3><button type="button" class="icon-btn" data-close aria-label="Close dialog">✕</button></div><div class="modal-body">' + (o.bodyHtml || '') + '</div><div class="modal-footer"></div></div>';
    const foot = $('.modal-footer', ov); (o.actions || [{ label: 'Close', variant: 'ghost' }]).forEach((a) => { const b = D.createElement('button'); b.type = 'button'; b.className = 'btn btn-' + (a.variant || 'ghost'); b.textContent = a.label; b.addEventListener('click', () => { if (a.onClick) a.onClick(); if (a.close !== false) close(); }); foot.appendChild(b); });
    function close() { if (!ov.parentNode) return; ov.hidden = true; ov.remove(); if (o.onClose) o.onClose(); } ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); }); $('[data-close]', ov).addEventListener('click', close); ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    ov.hidden = true; D.body.appendChild(ov); ov.hidden = false; return { close, el: ov };
  }

  /* ---------- states ---------- */
  const ICON = { empty: '∅', error: '!', denied: '⛔', success: '✓', loading: '' };
  function state(kind, title, text, actionHtml) { return '<div class="ds-state" data-kind="' + kind + '" role="' + (kind === 'error' ? 'alert' : 'status') + '"><div class="ds-state-icon" aria-hidden="true">' + (ICON[kind] || '') + '</div><h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '') + (actionHtml || '') + '</div>'; }
  const states = { empty: (t, x, a) => state('empty', t, x, a), error: (t, x, a) => state('error', t, x, a), denied: (t, x, a) => state('denied', t || 'Permission denied', x || 'Your role does not allow this action.', a), success: (t, x, a) => state('success', t, x, a),
    loading: (rows) => '<div class="ds-state" data-kind="loading" role="status" aria-busy="true" aria-label="Loading"><span class="sr-only">Loading…</span>' + Array.apply(null, Array(rows || 3)).map((_, i) => '<span class="ds-skeleton" style="width:' + (92 - i * 14) + '%;height:14px"></span>').join('') + '</div>' };
  async function busy(btn, fn) { btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true'); btn.disabled = true; try { return await fn(); } finally { btn.classList.remove('is-busy'); btn.removeAttribute('aria-busy'); btn.disabled = false; } }

  /* ---------- charts (accessible: values are always present as text) ---------- */
  function bars(items, o) { o = o || {}; const max = Math.max.apply(null, items.map((i) => i.value).concat([1])); const f = o.format || ((v) => String(v));
    return '<ul class="ds-bars" role="list"' + (o.label ? ' aria-label="' + esc(o.label) + '"' : '') + '>' + items.map((i) => '<li><span class="ds-bar-label">' + esc(i.label) + '</span><span class="ds-bar-track" aria-hidden="true"><span class="ds-bar-fill" style="width:' + Math.max(2, Math.round(i.value / max * 100)) + '%"></span></span><span class="ds-bar-value ds-num">' + esc(f(i.value)) + '</span></li>').join('') + '</ul>'; }
  function donut(parts, o) { o = o || {}; const total = parts.reduce((a, p) => a + p.value, 0); const r = 42, c = 2 * Math.PI * r; let off = 0; const cols = ['var(--ds-charcoal-800)', 'var(--ds-gold-500)', 'var(--ds-charcoal-400)', 'var(--ds-gold-300)'];
    const segs = total ? parts.map((p, i) => { const len = p.value / total * c; const s = '<circle r="' + r + '" cx="60" cy="60" fill="none" stroke="' + cols[i % cols.length] + '" stroke-width="16" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 60 60)"></circle>'; off += len; return s; }).join('') : '<circle r="' + r + '" cx="60" cy="60" fill="none" stroke="var(--ds-border)" stroke-width="16"></circle>';
    return '<div class="ds-donut"><svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" focusable="false">' + segs + '<text x="60" y="64" text-anchor="middle" class="ds-donut-total">' + total + '</text></svg><ul class="ds-legend" role="list"' + (o.label ? ' aria-label="' + esc(o.label) + '"' : '') + '>' + parts.map((p, i) => '<li><span class="ds-swatch" style="background:' + cols[i % cols.length] + '"></span>' + esc(p.label) + ' <strong class="ds-num">' + p.value + '</strong></li>').join('') + '</ul></div>'; }

  /* ---------- app shell: expose collapse / mobile drawer state to assistive tech and manage focus ---------- */
  function wireShell() {
    const shell = $('#appShell'); if (!shell || shell.dataset.dsWired) return; shell.dataset.dsWired = '1'; const cb = $('#sidebarCollapseBtn'), mb = $('#mobileMenuBtn');
    const sync = () => { const col = shell.classList.contains('sidebar-collapsed'), open = shell.classList.contains('sidebar-mobile-open'); if (cb) { cb.setAttribute('aria-expanded', String(!col)); cb.setAttribute('aria-label', col ? 'Expand sidebar' : 'Collapse sidebar'); cb.title = col ? 'Expand sidebar' : 'Collapse sidebar'; } if (mb) { mb.setAttribute('aria-expanded', String(open)); mb.setAttribute('aria-controls', 'sidebarNav'); } return open; };
    let was = sync(); new root.MutationObserver(() => { const now = sync(); if (now && !was) { const f = $('.nav-item.active', shell) || $('.nav-item', shell); if (f) f.focus(); } else if (!now && was && shell.contains(D.activeElement) && mb && mb.offsetParent) mb.focus(); was = now; }).observe(shell, { attributes: true, attributeFilter: ['class'] });
    D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shell.classList.contains('sidebar-mobile-open')) shell.classList.remove('sidebar-mobile-open'); });
  }
  /* ---------- auto-enhancement ---------- */
  function enhance(scope) {
    scope = scope || D; $$('input[type="date"]', scope).forEach(enhanceDate); $$('table.data-table', scope).forEach((t) => { if (t.querySelector('td.col-actions')) t.classList.add('has-actions'); enhanceTable(t); }); wireForms(scope);
    const tc = $('#toastContainer'); if (tc && !tc.getAttribute('aria-live')) { tc.setAttribute('aria-live', 'polite'); tc.setAttribute('role', 'status'); }
    $$('.nav-item', scope).forEach((n) => { n.classList.contains('active') ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current'); });
  }
  let timer = null; function schedule() { if (timer) return; timer = root.setTimeout(() => { timer = null; enhance(); }, 25); }
  function init() { if (init.done) return; init.done = true; enhance(); wireShell(); watchOverlays(); new root.MutationObserver(schedule).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && calOpen) { closeCal(true); return; }
      if (e.key !== 'Escape' || e.defaultPrevented) return; const ovs = $$('.modal-overlay').filter((o) => !o.hidden); const top = ovs[ovs.length - 1]; if (!top) return; const b = $('#confirmCancelBtn', top) || $('.modal-header .icon-btn[aria-label="Close"]', top) || $('[data-close]', top); if (b) { e.preventDefault(); b.click(); } }); }
  const api = { esc, announce, dropdown, enhanceDate, enhanceTable, wireForms, enhance, modal, states, busy, charts: { bars, donut }, init };
  root.UiKit = api; if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
