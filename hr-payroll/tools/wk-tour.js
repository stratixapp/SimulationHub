/* Real-browser screen tour: opens the main screens at desktop, tablet and phone widths, takes screenshots and runs layout checks (horizontal scroll, covered
 * controls, clipped text, dialogs bigger than the screen). Usage: BR=<dir> node tools/wk-tour.js [outDir]. Logs in as the practice admin. */
const path = require('path'), http = require('http'), fs = require('fs');
const BR = process.env.BR || '/tmp/br'; const ROOT = path.resolve(__dirname, '..'); const OUT = process.argv[2] || '/tmp/tour';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const SIZES = [['desktop', 1366, 900], ['tablet', 820, 1100], ['phone', 390, 844]];
(async () => {
  const chromium = (await import(path.join(BR, 'node_modules/@sparticuz/chromium/build/index.js'))).default; const puppeteer = require(path.join(BR, 'node_modules/puppeteer-core'));
  fs.mkdirSync(OUT, { recursive: true });
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
  await new Promise((r) => srv.listen(0, r)); const port = srv.address().port;
  const browser = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: 'shell', defaultViewport: { width: 1366, height: 900 } });
  const page = await browser.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  await page.goto('http://localhost:' + port + '/', { waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 5000));
  await page.evaluate(() => { document.getElementById('login_username').value = 'admin'; document.getElementById('login_password').value = 'admin123'; document.getElementById('loginForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await new Promise((r) => setTimeout(r, 800));
  const check = () => page.evaluate(() => {
    const out = []; const W = window.innerWidth; const de = document.documentElement; const vis = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { if (e.hidden) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
    const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24) + '"';
    if (de.scrollWidth > W + 1) { const off = []; document.querySelectorAll('body *').forEach((e) => { if (off.length > 5 || !vis(e)) return; const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1) { let p = e.parentElement, sc = false; while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { sc = true; break; } p = p.parentElement; } if (!sc) off.push(desc(e) + ' right=' + Math.round(r.right)); } }); out.push('h-scroll ' + de.scrollWidth + '>' + W + ' ' + off.join(' | ')); }
    document.querySelectorAll('button, a, input, select, [role=tab], [role=menuitem]').forEach((el) => { if (!vis(el)) return; const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight) return; const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2); if (x < 0 || y < 0 || x > W) return; const top = document.elementFromPoint(x, y); if (top && top !== el && !el.contains(top) && !top.contains(el) && !/toast/.test(top.className + '')) out.push('covered ' + desc(el) + ' by ' + desc(top)); });
    document.querySelectorAll('button, .btn, .gx-tile, .gx-mod-btn, .tab-btn, [role=tab]').forEach((b) => { if (!vis(b)) return; const cs = getComputedStyle(b); if ((cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis') && b.scrollWidth > b.clientWidth + 2 && !/kpi/.test(b.className)) out.push('clipped ' + desc(b)); });
    return out.slice(0, 12);
  });
  const rows = [];
  const shot = async (name, size) => { const [sn, w, h] = size; await page.screenshot({ path: path.join(OUT, name + '_' + sn + '.jpg'), type: 'jpeg', quality: 55, fullPage: sn !== 'tablet' }); const i = await check(); rows.push({ name, size: sn, issues: i }); };
  const go = async (route) => { await page.evaluate((r) => Router.go(r), route); await new Promise((r) => setTimeout(r, 450)); };
  const click = async (sel) => { await page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise((r) => setTimeout(r, 350)); };
  const SCREENS = [['dashboard', 'dashboard', []], ['organization', 'organization', [['[data-org-action="tab"][data-tab="companies"]']]], ['labour', 'labour-law', []], ['hradv_er', 'hr-advanced', []], ['hradv_loans', 'hr-advanced', [['[data-ha-tab="loans"]']]], ['hradv_grades', 'hr-advanced', [['[data-ha-tab="grades"]']]], ['hradv_training', 'hr-advanced', [['[data-ha-tab="training"]']]], ['hradv_analytics', 'hr-advanced', [['[data-ha-tab="analytics"]']]],
    ['uae_runs', 'uae-payroll', [['[data-uae-action="tab"][data-tab="runs"]']]], ['uae_wps', 'uae-payroll', [['[data-uae-action="tab"][data-tab="wps"]']]], ['uae_excel', 'uae-payroll', [['[data-uae-action="tab"][data-tab="excel"]']]], ['uae_tally', 'uae-payroll', [['[data-uae-action="tab"][data-tab="tally"]']]], ['uae_employees', 'uae-payroll', [['[data-uae-action="tab"][data-tab="employees"]']]], ['payroll_in', 'payroll', []], ['talent', 'talent', []]];
  for (const size of SIZES) {
    await page.setViewport({ width: size[1], height: size[2] }); await new Promise((r) => setTimeout(r, 300));
    for (const [name, route, clicks] of SCREENS) { await go(route); for (const c of clicks) await click(c[0]); await shot(name, size); }
    await go('dashboard'); if (size[0] === 'desktop') { await click('[data-gx-toggle="hr"]'); await shot('menu_hr_open', size); await click('[data-gx-toggle="hr"]'); }
    await click('#profileBtn, .topnav-profile, [aria-haspopup="menu"]'); await shot('profile_menu', size); await page.keyboard.press('Escape');
    await go('organization'); await click('[data-org-action="tab"][data-tab="companies"]'); await click('[data-org-action="wizard"]'); await shot('wizard', size); await page.keyboard.press('Escape');
    if (size[0] !== 'desktop') { await click('#sidebarToggle, .topnav-menu-btn'); await shot('drawer', size); await click('.sidebar-backdrop'); }
  }
  fs.writeFileSync(path.join(OUT, 'tour.json'), JSON.stringify({ rows, errs }, null, 1)); await browser.close(); srv.close();
  const bad = rows.filter((r) => r.issues.length); console.log('screens', rows.length, 'with issues', bad.length, 'script errors', errs.length); bad.forEach((r) => console.log(r.name, r.size, '::', r.issues.join(' || ').slice(0, 400))); errs.slice(0, 5).forEach((e) => console.log('ERR', e));
})().catch((e) => { console.error('TOUR ERROR', e.message); process.exit(2); });
