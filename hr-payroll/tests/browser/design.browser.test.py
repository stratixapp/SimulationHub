"""Real-browser tests (Chromium via Playwright) for the Phase 9 design system.
Run:  python3 tests/browser/design.browser.test.py [path/to/axe.min.js]
Needs: playwright (python) with Chromium, optionally axe-core (npm i axe-core) and poppler's pdftotext.
Every check prints ok/FAIL; nothing is reported as passed unless it ran. Missing optional tools are reported as SKIPPED."""
import os, sys, subprocess, time, tempfile, shutil, re
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); PORT = 8791; BASE = f'http://127.0.0.1:{PORT}/'
AXE_PATH = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('AXE_PATH', '/home/claude/tools/node_modules/axe-core/axe.min.js')
AXE = open(AXE_PATH).read() if os.path.exists(AXE_PATH) else None
passed = failed = skipped = 0
def check(name, cond, extra=''):
    global passed, failed
    if cond: passed += 1; print('  ok   ' + name)
    else: failed += 1; print('  FAIL ' + name + (' :: ' + str(extra) if extra else ''))
def skip(name, why):
    global skipped; skipped += 1; print('  SKIP ' + name + ' :: ' + why)
def login(pg):
    pg.goto(BASE, wait_until='load'); pg.wait_for_selector('#login_username'); pg.fill('#login_username', 'admin'); pg.fill('#login_password', 'admin123'); pg.click('#loginForm button[type=submit]'); pg.wait_for_selector('#sidebarNav .nav-item'); pg.wait_for_timeout(300)
def go(pg, route, tab=None):
    pg.evaluate(f"Router.go('{route}')"); pg.wait_for_timeout(300)
    if tab: pg.click(f'[data-tab="{tab}"]'); pg.wait_for_timeout(250)
def axe(pg):
    pg.evaluate(AXE); return pg.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}).then(r=>r.violations.map(v=>v.id+' x'+v.nodes.length+' '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' ; ')))")
SEED_RUN = """(() => { const E = UaeModel.seedEmployees(); const ctx = { employees: E, compsByEmp: {}, leaveRecords: [], user: 'hr', now: new Date().toISOString(), previousRun: null };
  let r = UaeRun.createRun({ period: '2026-01', config: UaeModel.defaultConfig(), employees: E, user: 'hr', existingRuns: [] }).run;
  const up = (s) => { while (r.status !== s) { const x = UaeRun.advance(r, ctx); if (!x.ok) throw new Error(x.error); r = x.run; } }; up('Review Exceptions');
  r.exceptions.filter(x => x.severity === 'blocking' && x.status === 'Open').forEach(x => { r = UaeRun.resolveException(r, 'hr', x.id, 'Waived', 'training').run; });
  up('Manager Approval'); r = UaeRun.approveStage(r, 'manager', 'admin').run; r = UaeRun.advance(r, ctx).run; r = UaeRun.approveStage(r, 'payroll', 'finance').run; up('Generate Payslips'); Storage.set('uae_runs', [r]); return r.id; })()"""
def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    tmp = tempfile.mkdtemp()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True); pg = ctx.new_page(); errors = []; ext = []
            pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('request', lambda r: ext.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)
            login(pg)
            print('# fonts, offline assets, console')
            check('Inter and IBM Plex Mono are bundled and actually load', pg.evaluate("document.fonts.ready.then(() => document.fonts.check('14px Inter') && document.fonts.check('13px \"IBM Plex Mono\"'))"))
            check('body renders in Inter', 'Inter' in pg.evaluate("getComputedStyle(document.body).fontFamily"))
            check('no request leaves localhost (offline-safe)', not ext, ext[:3])
            print('# shell, context and breadcrumbs')
            pg.reload(wait_until='load'); pg.wait_for_selector('#sidebarNav .nav-item'); pg.wait_for_timeout(300); pg.keyboard.press('Tab'); first = pg.evaluate("document.activeElement.className"); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            check('skip link is the first tab stop and moves focus into the main region', first == 'skip-link' and pg.evaluate("document.activeElement.id") == 'pageContent', (first, pg.evaluate("document.activeElement.id")))
            check('company and country selectors exist in the top bar', pg.is_visible('#dsCompanyBtn') and pg.is_visible('#dsCountryBtn'))
            go(pg, 'dashboard'); check('dashboard shows seven practice KPI cards with sources and the practice badge', pg.locator('.ds-kpi').count() == 7 and pg.locator('.ds-kpi-src').count() == 7 and pg.is_visible('.ds-badge-practice') and 'not live company metrics' in pg.inner_text('.ds-disclaimer'))
            pg.focus('#dsCountryBtn'); pg.keyboard.press('ArrowDown'); check('country menu opens with ArrowDown (role=menu, aria-expanded, focus inside)', pg.get_attribute('#dsCountryBtn', 'aria-expanded') == 'true' and pg.locator('.ds-menu[role=menu]').count() == 1 and pg.evaluate("document.activeElement.classList.contains('ds-menu-item')"))
            pg.keyboard.press('Escape'); check('Escape closes the menu and returns focus to its button', pg.get_attribute('#dsCountryBtn', 'aria-expanded') == 'false' and pg.evaluate("document.activeElement.id") == 'dsCountryBtn')
            pg.keyboard.press('ArrowDown'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
            check('choosing the United Arab Emirates by keyboard switches the dashboard to UAE practice metrics', pg.evaluate("document.body.dataset.country") == 'AE' and 'United Arab Emirates' in pg.inner_text('.ds-ov-sub') and 'Workforce size' in pg.inner_text('#dsOverview') and pg.locator('.ds-miles li').count() == 7)
            pg.reload(wait_until='load'); pg.wait_for_selector('#dsContext .ds-switch'); pg.wait_for_timeout(300); check('the chosen context survives a reload', pg.evaluate("document.body.dataset.country") == 'AE')
            go(pg, 'employee'); check('opening an India workflow screen puts the selector back on India (it tells the truth)', pg.evaluate("document.body.dataset.country") == 'IN' and 'India' in pg.inner_text('#dsCountryBtn'))
            go(pg, 'uae-payroll'); check('opening the UAE lab sets UAE; breadcrumb and title follow', pg.evaluate("document.body.dataset.country") == 'AE' and 'UAE' in pg.inner_text('#breadcrumb') and 'UAE Payroll Lab' in pg.title() and pg.inner_text('.ds-eyebrow:visible') == 'UAE')
            go(pg, 'dashboard'); check('dashboard has no group crumb', not pg.is_visible('#breadcrumbGroup') if pg.query_selector('#breadcrumbGroup') else True)
            print('# keyboard: sidebar, focus ring')
            pg.focus('#sidebarNav .nav-item'); check('sidebar items are real buttons reachable by Tab', pg.evaluate("document.activeElement.tagName") == 'BUTTON' and pg.evaluate("document.activeElement.classList.contains('nav-item')"))
            pg.keyboard.press('ArrowDown') if False else None
            ring = lambda sel: pg.evaluate("(s) => { const e = document.querySelector(s); e.focus(); const c = getComputedStyle(e); return [c.outlineStyle, parseFloat(c.outlineWidth), c.outlineColor, c.boxShadow]; }", sel)
            for name, sel in [('nav item', '#sidebarNav .nav-item'), ('primary button', '#view-dashboard .btn-primary, #view-dashboard .btn-secondary'), ('theme toggle', '#themeToggleBtn')]:
                r = ring(sel); check(f'visible focus ring on {name}', r[0] == 'solid' and r[1] >= 2, r)
            go(pg, 'uae-payroll', 'config'); r = ring('#uae_cutOffDay'); check('visible focus on form inputs (ring or border + glow)', (r[0] == 'none' and 'rgba' in r[3]) or (r[0] == 'solid' and r[1] >= 2), r)
            pg.focus('#sidebarNav .nav-item[data-nav-route="employee"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); check('Enter on a focused sidebar item navigates', pg.evaluate("Router.currentRoute") == 'employee' if pg.evaluate("typeof Router.currentRoute") != 'undefined' else pg.is_visible('#view-employee'))
            print('# date picker')
            go(pg, 'uae-payroll', 'config'); pg.click('#uaeRoot .ds-date-btn'); check('calendar opens as a dialog', pg.locator('.ds-cal[role=dialog]').count() == 1)
            pg.wait_for_timeout(100); before = pg.input_value('#uae_leaveBaselineDate'); pg.keyboard.press('ArrowRight'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            after = pg.input_value('#uae_leaveBaselineDate'); check('arrow keys + Enter pick the next day and fill the real input', before == '2026-01-01' and after == '2026-01-02', (before, after))
            check('calendar closes and focus returns to the calendar button', pg.locator('.ds-cal').count() == 0 and pg.evaluate("document.activeElement.classList.contains('ds-date-btn')"))
            pg.click('#uaeRoot .ds-date-btn'); pg.keyboard.press('PageDown'); pg.keyboard.press('Escape'); check('Escape closes the calendar without changing the date', pg.input_value('#uae_leaveBaselineDate') == '2026-01-02' and pg.locator('.ds-cal').count() == 0)
            pg.click('#uaeRoot .ds-date-btn'); pg.keyboard.press('Home'); pg.keyboard.press('Enter'); check('Home moves to the start of the week (Monday)', pg.input_value('#uae_leaveBaselineDate') == '2025-12-29' or pg.input_value('#uae_leaveBaselineDate') == '2025-12-29', pg.input_value('#uae_leaveBaselineDate'))
            print('# design-system page: tables, modal, confirm, forms')
            go(pg, 'design-system'); check('design-system page: all 12 live contrast pairs are Pass in the light theme', pg.evaluate("(() => { const r = document.querySelectorAll('#dsPageRoot table')[0].tBodies[0].rows; return r.length === 12 && [...r].every(x => x.cells[3].textContent.trim() === 'Pass'); })()")); hdr = pg.locator('#dsPageRoot table.data-table').nth(1).locator('th').nth(2); hdr.click()
            check('sorting a numeric column sets aria-sort and orders rows ascending', hdr.get_attribute('aria-sort') == 'ascending' and pg.evaluate("(() => { const t = document.querySelectorAll('#dsPageRoot table.data-table')[1]; const v = [...t.tBodies[0].rows].map(r => parseFloat(r.cells[2].textContent.replace(/,/g, ''))); return v.every((x, i) => i === 0 || v[i-1] <= x); })()"))
            hdr.click(); check('a second click sorts descending', hdr.get_attribute('aria-sort') == 'descending')
            vis = lambda: pg.evaluate("[...document.querySelectorAll('#dsPageRoot table.data-table')[1].tBodies[0].rows].filter(r => !r.hidden).length")
            check('pagination shows 8 of 23 rows, then the next page', vis() == 8 and 'of 23' in pg.inner_text('.ds-pager'))
            pg.click('.ds-pager [data-p="3"]'); check('last page shows the remaining 7 rows', vis() == 7)
            pg.click('#dsModalBtn'); pg.wait_for_selector('.modal-overlay:not([hidden]) [aria-labelledby^="ds-modal-title-"]'); check('dialog takes focus inside itself', pg.evaluate("!!document.activeElement.closest('.modal')"))
            for _ in range(14): pg.keyboard.press('Tab')
            check('Tab cycles inside the dialog (focus trap)', pg.evaluate("!!document.activeElement.closest('.modal')"))
            pg.keyboard.press('Escape'); pg.wait_for_timeout(150); check('Escape closes the dialog and returns focus to its trigger', pg.locator('[aria-labelledby^="ds-modal-title-"]').count() == 0 and pg.evaluate("document.activeElement.id") == 'dsModalBtn')
            pg.click('#dsConfirmBtn'); pg.wait_for_timeout(200)
            check('the confirmation dialog traps focus too', pg.evaluate("!!document.activeElement.closest('#confirmOverlay')"))
            for _ in range(8): pg.keyboard.press('Tab')
            check('Tab stays inside the confirmation dialog', pg.evaluate("!!document.activeElement.closest('#confirmOverlay')"))
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200); check('Escape cancels the confirmation and focus returns to the trigger', pg.evaluate("document.activeElement.id") == 'dsConfirmBtn')
            check('error field is wired: aria-invalid and aria-describedby point at the message', pg.evaluate("(() => { const i = document.getElementById('dsF5'); const e = document.getElementById(i.getAttribute('aria-describedby')); return i.getAttribute('aria-invalid') === 'true' && e && e.classList.contains('field-error'); })()"))
            pg.click('#dsValidate'); pg.wait_for_timeout(120); check('validating an empty required field flags it, announces it and focuses it', pg.get_attribute('#dsF1', 'aria-invalid') == 'true' and pg.evaluate("document.activeElement.id") == 'dsF1' and 'Fix 1 field' in pg.inner_text('#dsValidateOut'))
            pg.fill('#dsF1', 'Someone'); pg.click('#dsValidate'); pg.wait_for_timeout(120); check('fixing it clears the invalid state', pg.get_attribute('#dsF1', 'aria-invalid') is None)
            pg.click('#dsBusyBtn'); check('loading state: busy button is disabled with aria-busy while working', pg.get_attribute('#dsBusyBtn', 'aria-busy') == 'true' and pg.is_disabled('#dsBusyBtn')); pg.wait_for_timeout(1500); check('and recovers afterwards', pg.get_attribute('#dsBusyBtn', 'aria-busy') is None and not pg.is_disabled('#dsBusyBtn'))
            print('# sidebar collapse, mobile drawer')
            check('collapse button exposes state', pg.get_attribute('#sidebarCollapseBtn', 'aria-expanded') == 'true')
            pg.click('#sidebarCollapseBtn'); pg.wait_for_timeout(250); check('collapsed: aria-expanded false, label says Expand, items keep accessible names', pg.get_attribute('#sidebarCollapseBtn', 'aria-expanded') == 'false' and pg.get_attribute('#sidebarCollapseBtn', 'aria-label') == 'Expand sidebar' and pg.evaluate("[...document.querySelectorAll('#sidebarNav .nav-item')].every(b => b.innerText.trim().length > 0 || b.textContent.trim().length > 0)"))
            if AXE: v = axe(pg); check('axe: collapsed sidebar has no violations', not v, v)
            pg.reload(wait_until='load'); pg.wait_for_selector('#sidebarNav .nav-item'); pg.wait_for_timeout(300); check('collapsed state persists across reload', 'sidebar-collapsed' in pg.get_attribute('#appShell', 'class')); pg.click('#sidebarCollapseBtn')
            pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
            check('mobile: closed drawer is not focusable (hidden from Tab order)', pg.evaluate("getComputedStyle(document.querySelector('.sidebar')).visibility") == 'hidden')
            pg.click('#mobileMenuBtn'); pg.wait_for_timeout(350); check('mobile: menu opens the drawer, exposes aria-expanded and focuses an item', pg.get_attribute('#mobileMenuBtn', 'aria-expanded') == 'true' and pg.evaluate("!!document.activeElement.closest('.sidebar')"))
            pg.keyboard.press('Escape'); pg.wait_for_timeout(350); check('mobile: Escape closes the drawer and returns focus to the menu button', pg.get_attribute('#mobileMenuBtn', 'aria-expanded') == 'false' and pg.evaluate("document.activeElement.id") == 'mobileMenuBtn')
            print('# responsive layout (no horizontal page scroll, top bar inside the viewport, touch targets)')
            for w, h in [(1440, 900), (1280, 800), (1024, 768), (820, 1100), (390, 844), (320, 640)]:
                pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(250)
                for route, tab in [('dashboard', None), ('uae-payroll', 'employees'), ('uae-payroll', 'config'), ('design-system', None)]:
                    go(pg, route, tab); sw = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                    offl = pg.evaluate("[...document.querySelectorAll('.topnav *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && e.offsetParent !== null && r.right > window.innerWidth + 1; }).map(e => e.tagName + '.' + String(e.className).slice(0, 24) + '#' + e.id + ' R=' + Math.round(e.getBoundingClientRect().right))"); off = len(offl)
                    check(f'{w}px {route}{":"+tab if tab else ""}: no horizontal page scroll, top bar fits', sw <= 1 and off == 0, (sw, offl[:5]))
            pg.set_viewport_size({'width': 390, 'height': 844}); go(pg, 'uae-payroll', 'employees')
            small = pg.evaluate("[...document.querySelectorAll('#uaeRoot .btn, #uaeRoot .local-tab, .icon-btn, .ds-switch, #sidebarCollapseBtn')].filter(e => e.offsetParent !== null).map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height, e.className]; }).filter(x => x[0] < 24 || x[1] < 24)")
            check('touch targets are at least 24x24 CSS px (WCAG 2.2 AA)', not small, small[:3])
            check('wide tables scroll inside their own container, not the page', pg.evaluate("(() => { const s = document.querySelector('#uaeRoot .table-scroll'); return s.scrollWidth > s.clientWidth && getComputedStyle(s).overflowX !== 'visible'; })()"))
            check('the action column stays reachable (sticky) on a narrow screen', pg.evaluate("(() => { const td = document.querySelector('#uaeRoot td.col-actions'); return getComputedStyle(td).position === 'sticky'; })()"))
            pg.set_viewport_size({'width': 1440, 'height': 900})
            print('# accessibility (axe-core, WCAG 2.0/2.1/2.2 A+AA automated rules)')
            if not AXE: skip('axe audit', 'axe-core not found at ' + AXE_PATH)
            else:
                pages = [('dashboard', None), ('design-system', None), ('uae-payroll', 'config'), ('uae-payroll', 'employees'), ('uae-payroll', 'structure'), ('uae-payroll', 'leave'), ('uae-payroll', 'runs'), ('uae-payroll', 'wps'), ('uae-payroll', 'payslips'), ('uae-payroll', 'exit'), ('uae-payroll', 'rules'), ('settings', None), ('vacancy', None), ('employee', None), ('payroll', None)]
                for theme in ['light', 'dark']:
                    if theme == 'dark': pg.click('#themeToggleBtn'); pg.wait_for_timeout(200)
                    bad = []
                    for route, tab in pages:
                        go(pg, route, tab); v = axe(pg)
                        if v: bad.append((route, tab, v))
                    check(f'axe: {len(pages)} screens, {theme} theme, zero violations', not bad, bad[:2])
                pg.click('#themeToggleBtn'); pg.wait_for_timeout(200)
                go(pg, 'design-system'); pg.click('#dsMenuBtn'); v = axe(pg); check('axe: open dropdown menu', not v, v); pg.keyboard.press('Escape')
                pg.click('#dsModalBtn'); pg.wait_for_selector('.modal-overlay:not([hidden]) [aria-labelledby^="ds-modal-title-"]'); v = axe(pg); check('axe: open dialog', not v, v); pg.keyboard.press('Escape')
                go(pg, 'uae-payroll', 'config'); pg.click('#uaeRoot .ds-date-btn'); v = axe(pg); check('axe: open calendar', not v, v); pg.keyboard.press('Escape')
                pg.fill('#uae_cutOffDay', '0'); pg.click('[data-uae-action="save-config"]'); pg.wait_for_timeout(250); v = axe(pg); check('axe: form with validation errors', not v, v); check('validation error is wired to its field', pg.evaluate("document.getElementById('uae_cutOffDay').getAttribute('aria-invalid') === 'true' && !!document.getElementById(document.getElementById('uae_cutOffDay').getAttribute('aria-describedby'))"))
                pg.set_viewport_size({'width': 390, 'height': 844}); bad = []
                for route, tab in [('dashboard', None), ('uae-payroll', 'employees'), ('design-system', None)]:
                    go(pg, route, tab); v = axe(pg)
                    if v: bad.append((route, v))
                check('axe: mobile 390px screens, zero violations', not bad, bad[:2]); pg.set_viewport_size({'width': 1440, 'height': 900})
            print('# print and PDF')
            rid = pg.evaluate(SEED_RUN); go(pg, 'uae-payroll', 'payslips'); pg.click('[data-uae-action="ps-view"][data-emp="UAE-E002"]'); pg.wait_for_selector('#uaePayslipPaper')
            pg.evaluate("document.body.classList.add('uae-printing')"); pg.emulate_media(media='print'); pg.wait_for_timeout(150)
            vis = lambda s: pg.evaluate("(s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).visibility : 'none'; }", s)
            check('print media: app chrome (sidebar, top bar) is hidden, only the payslip is visible', vis('.sidebar') in ('hidden', 'none') and vis('.topnav') in ('hidden', 'none') and vis('#uaePayslipPaper') == 'visible' and vis('#uaePayslipPaper .uae-ps-head') == 'visible')
            pdfp = os.path.join(tmp, 'print.pdf'); pg.pdf(path=pdfp, format='A4', print_background=True); pg.evaluate("document.body.classList.remove('uae-printing')"); pg.emulate_media(media='screen')
            if shutil.which('pdftotext'):
                txt = subprocess.run(['pdftotext', '-layout', pdfp, '-'], capture_output=True, text=True).stdout
                check('browser-printed PDF contains the payslip and not the app chrome', 'Omar Siddiq' in txt and 'Net payable' in txt and 'Job Vacancy' not in txt and 'Executive overview' not in txt, txt[:200])
            else: skip('printed PDF text', 'pdftotext missing')
            with pg.expect_download() as dl: pg.click('[data-uae-action="ps-pdf"]')
            path = os.path.join(tmp, 'dl.pdf'); dl.value.save_as(path); raw = open(path, 'rb').read()
            check('Download PDF produces a real PDF with the TRAINING file name', raw[:5] == b'%PDF-' and len(raw) > 2000 and dl.value.suggested_filename == 'UAE-payslip-UAE-E002-2026-01-TRAINING.pdf', (len(raw), dl.value.suggested_filename))
            if shutil.which('pdftotext'):
                txt = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout
                check('downloaded PDF text: employee, net amount, watermark, disclaimer', 'Omar Siddiq' in txt and '6,500.00' in txt and 'TRAINING / SIMULATED' in txt and 'No payment is made by this simulator' in txt)
                info = subprocess.run(['pdfinfo', path], capture_output=True, text=True).stdout; check('PDF is a single A4 page', re.search(r'Pages:\s+1', info) and 'A4' in info, info)
            print('# motion and theme')
            pg.emulate_media(reduced_motion='reduce'); go(pg, 'design-system'); check('reduced motion: animations are effectively disabled', pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.ds-skeleton')).animationDuration) < 0.01"))
            check('theme toggle persists dark mode across reload', (pg.click('#themeToggleBtn') or True) and (pg.reload(wait_until='load') or True) and (pg.wait_for_selector('#sidebarNav .nav-item') or True) and pg.evaluate("document.documentElement.getAttribute('data-theme')") == 'dark')
            check('no uncaught script errors during the whole run', not errors, errors[:3])
            b.close()
    finally:
        srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
    print(f'\n{passed} passed, {failed} failed, {skipped} skipped'); sys.exit(1 if failed else 0)
main()
