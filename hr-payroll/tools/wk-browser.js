/* Runs the COMPLETE workbook in a REAL headless Chromium as a student would: real mouse clicks, real layout, screenshots after every task, layout and console checks.
 * Usage: BR=<dir with node_modules/@sparticuz/chromium and puppeteer-core> node tools/wk-browser.js [outDir] [width] [height]
 * Writes <outDir>/report.json and <outDir>/shots/*.jpg. Training tool: the run is the same plan as workbook2/run-complete.js. */
const path = require('path'), http = require('http'), fs = require('fs');
const BR = process.env.BR || '/tmp/br'; const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] || '/tmp/wkb'; const VW = +(process.argv[3] || 1366), VH = +(process.argv[4] || 900);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PLAN = [['p1', null], ['p3', null], ['p4', null], ['p5', null], ['p6', null], ['p7', null], ['p9', '8 Excel desk'], ['p13', null], ['p10', '9 Accounts in Tally'], ['p8', '9 Accounts in Tally'], ['p11', null], ['p12', null], ['p14', null]];
(async () => {
  const chromium = (await import(path.join(BR, 'node_modules/@sparticuz/chromium/build/index.js'))).default; const puppeteer = require(path.join(BR, 'node_modules/puppeteer-core'));
  fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
  await new Promise((r) => srv.listen(0, r)); const port = srv.address().port;
  const browser = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: 'shell', protocolTimeout: 1800000, defaultViewport: { width: VW, height: VH } });
  const page = await browser.newPage(); const log = global.__log = { console: [], pageErrors: [], failed: [], tasks: [] };
  page.on('pageerror', (e) => log.pageErrors.push(String(e.message || e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') log.console.push(m.text().slice(0, 300)); });
  page.on('requestfailed', (r) => { if (!/fonts\.g/.test(r.url())) log.failed.push(r.url().slice(0, 150)); });
  await page.exposeFunction('__mouse', async (x, y) => { await page.mouse.click(x, y); });
  await page.exposeFunction('__trace', (m) => { if (process.env.TRACE) process.stderr.write('  ' + m + '\n'); });
  await page.exposeFunction('__shot', async (name) => { await page.screenshot({ path: path.join(OUT, 'shots', name + '.jpg'), type: 'jpeg', quality: 55 }); });
  await page.exposeFunction('__taskDone', (id, ok) => { log.tasks.push({ id, ok }); process.stderr.write((ok ? 'OK   ' : 'FAIL ') + id + '\n'); });
  /* The app reloads the page on sign-out. A reload would wipe the walkthrough that is running inside the page, so reload requests are cancelled (counted) after the first load. */
  let loaded = false; log.reloads = 0; await page.setRequestInterception(true);
  page.on('framenavigated', (f) => process.stderr.write('NAV ' + Date.now() % 100000 + ' ' + f.url() + '\n')); page.on('request', (r) => { if (loaded && r.isNavigationRequest()) process.stderr.write('REQ ' + Date.now() % 100000 + ' ' + r.resourceType() + ' ' + r.url() + '\n'); if (loaded && r.isNavigationRequest() && r.resourceType() === 'document') { log.reloads++; return r.abort(); } r.continue(); });
  await page.goto('http://localhost:' + port + '/', { waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 9000)); process.stderr.write('READY ' + Date.now() % 100000 + '\n'); await page.waitForSelector('#loginForm'); loaded = true;
  await page.evaluate(fs.readFileSync(path.join(__dirname, 'wk-page-harness.js'), 'utf8'));
  const src = { dsl: fs.readFileSync(path.join(ROOT, 'workbook2/dsl.js'), 'utf8'), parts: {} }; PLAN.forEach(([f]) => { src.parts[f] = fs.readFileSync(path.join(ROOT, 'workbook2/parts/' + f + '.js'), 'utf8'); });
  page.on('error', (e) => process.stderr.write('PAGE CRASH ' + e.message + '\n')); page.on('close', () => process.stderr.write('PAGE CLOSED\n')); page.on('framedetached', () => process.stderr.write('FRAME DETACHED\n'));
  const result = await page.evaluate(async (src, PLAN, LIMIT) => {
    const mod = (code, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', code)(m, m.exports, req); return m.exports; };
    const dsl = mod(src.dsl, (p) => (/wk-harness/.test(p) ? { boot: async () => window.__A } : null));
    const tasks = PLAN.flatMap(([f, part]) => mod(src.parts[f], () => null).map((t) => Object.assign({}, t, part ? { part } : {})));
    const counter = {}; tasks.forEach((t) => { const n = t.part.split(' ')[0]; counter[n] = (counter[n] || 0) + 1; t.id = n + '.' + counter[n]; });
    const lim = +(LIMIT || 0); const r = await dsl.runAll(lim ? tasks.slice(0, lim) : tasks, '', {});
    return { results: r.results.map((x) => ({ id: x.id, title: x.title, ok: x.ok, error: x.error, at: x.at })), issues: window.__issues, toastErrors: window.__A.toasts.filter((t) => t.type === 'error').map((t) => t.message) };
  }, src, PLAN, process.env.LIMIT || 0);
  log.results = result.results; log.issues = result.issues; log.toastErrors = result.toastErrors; log.viewport = [VW, VH];
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(log, null, 1)); await browser.close(); srv.close();
  const bad = result.results.filter((x) => !x.ok); console.log('tasks', result.results.length, 'failed', bad.length, 'issues', result.issues.length, 'pageErrors', log.pageErrors.length, 'consoleErrors', log.console.length);
  process.exit(0);
})().catch((e) => { console.error('RUNNER ERROR', e.message); console.error('CONSOLE', JSON.stringify(global.__log || {}).slice(0, 1500)); process.exit(2); });
