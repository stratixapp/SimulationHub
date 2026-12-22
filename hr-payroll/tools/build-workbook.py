# Builds the printed workbook (Student Edition and Instructor Key) from workbook/data.json. Usage: python3 tools/build-workbook.py
import json, os, sys
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, NextPageTemplate
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(ROOT, 'workbook', 'data.json')))
FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', FD + 'DejaVuSans.ttf')); pdfmetrics.registerFont(TTFont('DVB', FD + 'DejaVuSans-Bold.ttf')); pdfmetrics.registerFont(TTFont('DVI', FD + 'DejaVuSans-Oblique.ttf'))
from reportlab.pdfbase.pdfmetrics import registerFontFamily
registerFontFamily('DV', normal='DV', bold='DVB', italic='DVI', boldItalic='DVB')
INK = colors.HexColor('#1f2937'); ACC = colors.HexColor('#0f5c4d'); LIGHT = colors.HexColor('#e8f1ee'); GRID = colors.HexColor('#9aa5a1'); WARN = colors.HexColor('#fff4d6')
S = {
 'title': ParagraphStyle('title', fontName='DVB', fontSize=24, leading=30, textColor=ACC, spaceAfter=8),
 'sub': ParagraphStyle('sub', fontName='DV', fontSize=12, leading=17, textColor=INK, spaceAfter=6),
 'h1': ParagraphStyle('h1', fontName='DVB', fontSize=16, leading=21, textColor=ACC, spaceBefore=4, spaceAfter=6),
 'h2': ParagraphStyle('h2', fontName='DVB', fontSize=11.5, leading=15, textColor=INK, spaceBefore=8, spaceAfter=3),
 'p': ParagraphStyle('p', fontName='DV', fontSize=9.4, leading=13.4, textColor=INK, spaceAfter=4),
 'small': ParagraphStyle('small', fontName='DV', fontSize=8, leading=11, textColor=colors.HexColor('#4b5563')),
 'cell': ParagraphStyle('cell', fontName='DV', fontSize=8.6, leading=11.2, textColor=INK),
 'cellb': ParagraphStyle('cellb', fontName='DVB', fontSize=8.6, leading=11.2, textColor=INK),
 'cellr': ParagraphStyle('cellr', fontName='DV', fontSize=8.6, leading=11.2, textColor=INK, alignment=2),
 'bul': ParagraphStyle('bul', fontName='DV', fontSize=9.4, leading=13.4, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
}
TYPE = {'journal': 'Journal (F7)', 'payment': 'Payment (F5)', 'receipt': 'Receipt (F6)', 'contra': 'Contra (F4)', 'sales': 'Sales (F8)', 'purchase': 'Purchase (F9)', 'creditNote': 'Credit Note (Ctrl+F8)', 'debitNote': 'Debit Note (Ctrl+F9)'}
def P(t, st='p'): return Paragraph(t, S[st])
def B(items): return [Paragraph(i, S['bul'], bulletText='\u2022') for i in items]
def esc(t): return str(t).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
def tbl(rows, widths, head=True, zebra=False, font=8.6):
    t = Table(rows, colWidths=widths, repeatRows=1 if head else 0)
    st = [('GRID', (0, 0), (-1, -1), 0.5, GRID), ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3), ('LEFTPADDING', (0, 0), (-1, -1), 4), ('RIGHTPADDING', (0, 0), (-1, -1), 4)]
    if head: st += [('BACKGROUND', (0, 0), (-1, 0), LIGHT)]
    t.setStyle(TableStyle(st)); return t
def c(t, b=False, r=False): return Paragraph(esc(t), S['cellb' if b else ('cellr' if r else 'cell')])
def box(flow, bg=LIGHT):
    t = Table([[flow]], colWidths=[174 * mm]); t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), bg), ('BOX', (0, 0), (-1, -1), 0.6, GRID), ('LEFTPADDING', (0, 0), (-1, -1), 8), ('RIGHTPADDING', (0, 0), (-1, -1), 8), ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6)])); return t
def blank_voucher(n, rows=6):
    hdr = Table([[c('Voucher %d' % n, True), c('Type: ______________________'), c('Date: ______________'), c('Vch no.: ________')], [c('Narration: ' + '_' * 78, False), '', '', '']], colWidths=[26 * mm, 62 * mm, 44 * mm, 42 * mm])
    hdr.setStyle(TableStyle([('SPAN', (0, 1), (-1, 1)), ('BOX', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT), ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4)]))
    body = tbl([[c('Ledger name (as created in Tally)', True), c('Tally group', True), c('Debit (AED)', True), c('Credit (AED)', True)]] + [['', '', '', ''] for _ in range(rows)], [64 * mm, 50 * mm, 30 * mm, 30 * mm])
    body.setStyle(TableStyle([('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white])] + [('BOTTOMPADDING', (0, 1), (-1, -1), 6), ('TOPPADDING', (0, 1), (-1, -1), 6)]))
    return KeepTogether([hdr, body, Spacer(1, 5)])
def lines(n=4):
    t = Table([[''] for _ in range(n)], colWidths=[174 * mm], rowHeights=[8.5 * mm] * n); t.setStyle(TableStyle([('LINEBELOW', (0, 0), (-1, -1), 0.5, GRID)])); return [t]

def build(path, instructor):
    ed = 'INSTRUCTOR KEY - not for students' if instructor else 'Student Edition'
    def deco(canvas, doc):
        canvas.saveState(); canvas.setFont('DV', 7.5); canvas.setFillColor(colors.HexColor('#6b7280'))
        canvas.drawString(18 * mm, 10 * mm, 'UAE Office Accounting & Payroll Practice Workbook - ' + ed); canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, 'Page %d' % doc.page)
        canvas.setStrokeColor(GRID); canvas.line(18 * mm, 14 * mm, A4[0] - 18 * mm, 14 * mm)
        if instructor: canvas.setFillColor(colors.HexColor('#b91c1c')); canvas.setFont('DVB', 8); canvas.drawString(18 * mm, A4[1] - 11 * mm, 'INSTRUCTOR COPY - contains model answers')
        canvas.restoreState()
    doc = BaseDocTemplate(path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm, title='UAE Office Accounting & Payroll Practice Workbook - ' + ed, author='SKELORA practice lab')
    doc.addPageTemplates([PageTemplate(id='main', frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')], onPage=deco)])
    st = []
    # ---------- cover ----------
    st += [Spacer(1, 28 * mm), P('UAE Office Accounting &amp; Payroll<br/>Practice Workbook', 'title'), P('Learn the work by doing it: HR app &rarr; Tally &rarr; check', 'sub'), Spacer(1, 6 * mm),
           P('<b>' + ed + '</b>', 'sub'), Spacer(1, 10 * mm),
           box([P('<b>Name:</b> ______________________________________________', 'p'), P('<b>Batch / roll no.:</b> ______________________________', 'p'), P('<b>Start date:</b> ______________   <b>Instructor:</b> ______________________', 'p')]), Spacer(1, 12 * mm),
           P('For students of accounting and office administration who will work in a UAE office. The exercises use a practice HR and payroll app (the UAE Payroll Lab) and real Tally accounting software.', 'p'),
           P('Tally and TallyPrime are trademarks of Tally Solutions Pvt. Ltd. This workbook is independent and is not endorsed by or affiliated with them. Menu names can differ between Tally versions: ask your instructor if a screen looks different. All company names, people and numbers in this workbook are fictional. Nothing in it is legal, tax or accounting advice.', 'small'), PageBreak()]
    # ---------- contents ----------
    toc = [('1', 'How this workbook works'), ('2', 'Working in a UAE office: orientation notes'), ('3', 'Tally quick reference'), ('S1', 'Planning your ledgers')] + [(s['id'], s['title']) for s in D['scenarios']] + [('A', 'Progress tracker'), ('B', 'Extra blank vouchers and T-accounts'), ('C', 'Sources and honest limits')]
    st += [P('Contents', 'h1'), tbl([[c(a, True), c(b)] for a, b in toc], [14 * mm, 160 * mm], head=False), PageBreak()]
    if instructor:
        st += [P('Teaching guide', 'h1'), P('This copy contains the model answers. Keep it away from students.', 'p'), P('Suggested course plan (six sessions of about three hours)', 'h2'),
               tbl([[c('Session', True), c('Content', True), c('Output to collect', True)], [c('1'), c('Orientation, UAE office notes, Tally groups and vouchers, S1 ledger planning'), c('S1 sheet with groups and reasons')], [c('2'), c('S2 payroll accrual and S3 WPS payment (app + Tally + Tally Check)'), c('Vouchers, attempts count')],
               [c('3'), c('S4 GPSSA payment and S5 gratuity provision'), c('Vouchers, reflection')], [c('4'), c('S6 salary advance and S7 gratuity payout'), c('Vouchers, check figures')], [c('5'), c('S8 petty cash, S9 purchase, S10 sales (VAT)'), c('Three Tally companies, Day Book printouts')],
               [c('6'), c('S11 VAT settlement, S12 bank reconciliation, S13 capstone and review'), c('Reconciliation statement, completed reports')]], [20 * mm, 100 * mm, 54 * mm]),
               P('Before the first class', 'h2')] + B(['Install Tally on every machine and note the version; the workbook names screens generically. Open the UAE Payroll Lab in a modern browser.', 'The app keeps each browser\'s data separately. Give each student their own browser profile (or machine) and use the Reset buttons between batches.', 'Log in as an administrator yourself: in the Tally Check tab an administrator sees the model entry without passing.', 'Print the Student Workbook single-sided so that students can tear out completed scenarios.']) + [
               P('What the Tally Check tab does and does not check', 'h2')] + B(['It posts the student\'s vouchers into a small Tally-style engine, so the same voucher rules apply (for example a Journal cannot touch the bank). Each refusal carries a hint.', 'It compares the financial effect with the model: the expense total, and each liability, asset and bank account. It does <b>not</b> compare ledger names, narrations or dates, and it accepts a different sub-group of the right primary group.', 'It does not check that the student really used Tally; ask for Day Book printouts.', 'Hints come first. After three failed checks the figures appear; after a pass the model entry appears.']) + [
               P('Marking', 'h2'), P('Each scenario carries 10 marks (voucher types 2, groups 2, Dr/Cr and amounts 3, date and narration 1, check figures 1, reflection 1). S1 and S13 can carry double marks. A pass in the app is evidence for the amounts and groups; the workbook pages are evidence for the rest.', 'p'), PageBreak()]
    # ---------- 1 how it works ----------
    st += [P('1  How this workbook works', 'h1'), P('Every scenario is a real piece of daily office work. You do the work in three places and each place teaches something different.', 'p')]
    st += [tbl([[c('Step', True), c('Where', True), c('What you do', True)],
        [c('1'), c('UAE Payroll Lab (the app)'), c('Do the HR / payroll work: create the payroll run, add overtime, read the register. The figures you need for accounting come from here.')],
        [c('2'), c('Tally'), c('Decide for yourself how to record it: which ledgers, which Tally groups, which voucher type, which side (Dr or Cr). Pass the vouchers in Tally. Nobody tells you the entries first.')],
        [c('3'), c('This workbook'), c('Write your vouchers on the blank forms. Compare your Tally reports with the check figures in the box at the end of each scenario.')],
        [c('4'), c('Tally Check tab (in the app)'), c('For scenarios S2 to S5 type the vouchers you passed. The app checks the financial effect and gives hints, not answers. After three failed checks it shows the figures; after you pass it shows the model entry.')]], [14 * mm, 42 * mm, 118 * mm])]
    st += [Spacer(1, 4), P('Rules of the game', 'h2')] + B(['Try first. A wrong entry that you find yourself teaches more than a right entry that you copy.', 'Use your own ledger names. The app compares what your entries <i>do</i> to the accounts, not what you call them.', 'Read the hint, change one thing, check again. Write down what you changed in the reflection box.', 'Keep one Tally company per block: S2 to S5 share one company; every other scenario starts a new company with the opening balances printed on its page.', 'Ask your instructor when a Tally screen differs from what you expect. Do not enter real personal or company data anywhere in this lab.'])
    st += [P('The two golden checks', 'h2')] + B(['Every voucher: total debit = total credit. Tally will not accept it otherwise.', 'Every scenario: your Tally reports must match the check figures. If they do not, one of your vouchers is wrong or missing: look at the Day Book in Tally and compare each voucher with the source figures.']) + [PageBreak()]
    # ---------- 2 culture ----------
    st += [P('2  Working in a UAE office: orientation notes', 'h1'), P('These notes are general orientation for people who are new to working in the UAE. They are not legal advice. Where a rule is mentioned, the source is named so that you can check it. Ask your instructor if you are unsure.', 'p'),
        tbl([[c('Topic', True), c('What to know', True), c('Why it matters in accounts and payroll', True)],
        [c('Working week and hours'), c('Hours and the working week differ from company to company; confirm yours on your first day. In Ramadan, normal working hours in the private sector are reduced by two hours (Cabinet Resolution 1/2022, Art. 15(2)). Ramadan dates are announced each year.'), c('Overtime is calculated against the normal hours of that day, so Ramadan changes the figures. The Payroll Lab has a Ramadan setting.')],
        [c('Salaries through WPS'), c('Private-sector salaries are paid through the Wage Protection System: a bank file that shows who was paid how much and when.'), c('Payroll has real cut-off and payment dates. The bank payment must equal the payroll total.')],
        [c('Approvals and hierarchy'), c('Titles matter and decisions are usually approved in writing by the right manager. Be polite and formal in e-mail ("Dear Mr./Ms. ..."); escalate respectfully and in writing.'), c('The person who prepares a payment is not the person who approves it (maker and checker). Never post a voucher without the approval on file.')],
        [c('Confidential salary data'), c('Salaries, advances and deductions are private. Share them only with people who are authorised.'), c('Payslips and registers contain personal data. Do not leave them on a shared screen or printer.')],
        [c('Identity and permit documents'), c('Each foreign employee normally has an Emirates ID, a passport, a residence visa and a work permit, each with an expiry date.'), c('Admin staff track expiry dates and renew early. The Payroll Lab warns when a document expires; renewal fees are an expense.')],
        [c('Pension for UAE nationals'), c('UAE nationals are registered with the pension authority (GPSSA) within 30 days of joining; contributions are normally due by the 15th of the following month (GPSSA official FAQ).'), c('Part of the contribution is deducted from the employee, part is the employer\'s cost, part is paid by the government. Only some of it is the employer\'s expense (scenarios S2 and S4).')],
        [c('Emiratisation'), c('Private companies above a size threshold have targets for employing UAE nationals; the rules change and are announced by the ministry.'), c('HR and accounts must record nationals correctly (skilled job, pension registration, salary).')],
        [c('VAT'), c('The standard rate of VAT is 5%. Businesses above the registration threshold charge VAT on sales and recover VAT on purchases (check the tax authority\'s website for current rules).'), c('VAT is collected for the government. It never belongs in sales or expense totals (scenarios S8 to S11).')],
        [c('Respect for religion and culture'), c('Prayer times and Ramadan shape the working day. Eid holidays are announced shortly before they start. A common courtesy is not to eat or drink openly in front of colleagues who are fasting.'), c('Plan payroll and leave around announced holidays; salaries should still reach employees on time.')],
        [c('A multicultural team'), c('Colleagues come from many countries. English is widely used in offices. Spell names exactly as on the passport or Emirates ID.'), c('Wrong spellings cause rejected bank transfers and visa problems.')]],
        [32 * mm, 80 * mm, 62 * mm]), PageBreak()]
    # ---------- 3 tally reference ----------
    st += [P('3  Tally quick reference', 'h1'), P('Tally keeps books in <b>groups</b> (the headings of the reports), <b>ledgers</b> (the accounts) and <b>vouchers</b> (the entries). A ledger always sits under a group, and the group decides where it appears in the Balance Sheet or the Profit &amp; Loss account.', 'p'),
        P('Tally has 28 ready-made groups: 15 primary groups and 13 sub-groups (from the manufacturer\'s own help pages).', 'h2'),
        tbl([[c('Primary group', True), c('Report', True), c('Sub-groups', True)],
        [c('Capital Account'), c('Balance Sheet'), c('Reserves & Surplus')], [c('Loans (Liability)'), c('Balance Sheet'), c('Bank OD A/c, Secured Loans, Unsecured Loans')], [c('Current Liabilities'), c('Balance Sheet'), c('Duties & Taxes, Provisions, Sundry Creditors')],
        [c('Fixed Assets'), c('Balance Sheet'), c('')], [c('Investments'), c('Balance Sheet'), c('')], [c('Current Assets'), c('Balance Sheet'), c('Bank Accounts, Cash-in-hand, Deposits (Asset), Loans & Advances (Asset), Stock-in-hand, Sundry Debtors')],
        [c('Misc. Expenses (ASSET)'), c('Balance Sheet'), c('')], [c('Branch / Divisions'), c('Balance Sheet'), c('')], [c('Suspense A/c'), c('Balance Sheet'), c('')],
        [c('Sales Accounts, Purchase Accounts, Direct Incomes, Direct Expenses, Indirect Incomes, Indirect Expenses'), c('Profit & Loss'), c('Six primary groups; none has sub-groups in the ready-made list')]], [88 * mm, 28 * mm, 58 * mm]),
        P('Vouchers and their keys', 'h2'),
        tbl([[c('Voucher', True), c('Key', True), c('Use it for', True), c('Rule you will meet', True)],
        [c('Contra'), c('F4'), c('Cash deposited or withdrawn; bank to bank'), c('Only cash and bank ledgers')], [c('Payment'), c('F5'), c('Money going out'), c('A cash or bank ledger is credited')], [c('Receipt'), c('F6'), c('Money coming in'), c('A cash or bank ledger is debited')],
        [c('Journal'), c('F7'), c('Adjustments with no cash or bank'), c('Cash and bank ledgers not allowed')], [c('Sales'), c('F8'), c('Invoice to a customer'), c('Customer debited, sales credited')], [c('Purchase'), c('F9'), c('Bill from a supplier'), c('Supplier credited, purchases debited')],
        [c('Credit Note'), c('Ctrl+F8'), c('Goods returned by a customer'), c('Reverses a sale')], [c('Debit Note'), c('Ctrl+F9'), c('Goods returned to a supplier'), c('Reverses a purchase')]], [26 * mm, 20 * mm, 62 * mm, 66 * mm]),
        P('Debit and credit in one sentence each', 'h2')] + B(['<b>Person or party:</b> debit the one who receives, credit the one who gives. <b>Things the business owns:</b> debit what comes in, credit what goes out.', '<b>Expenses and losses:</b> debit. <b>Incomes and gains:</b> credit. So assets and expenses normally carry debit balances; liabilities, capital and incomes credit balances.']) + [
        P('Reports to know', 'h2')] + B(['<b>Day Book:</b> every voucher in date order; your first stop when something is wrong. <b>Ledger</b> and <b>Group Summary:</b> drill into one account or group.', '<b>Trial Balance:</b> closing balance of every group; the two sides must be equal. <b>Profit &amp; Loss</b> and <b>Balance Sheet:</b> the summary of the year (closing stock is entered by the owner).']) + [PageBreak()]
    # ---------- S1 planning ----------
    st += [P('S1  Planning your ledgers', 'h1'), P('Before you pass a single voucher, an accountant decides where each account lives. Write the Tally <b>group</b> for each ledger in the empty column. Use the list on the previous page. There may be more than one sensible answer for some items; be ready to explain yours.', 'p'),
           tbl([[c('Ledger', True), c('Model group' if instructor else 'Your Tally group', True), c('Why?', True)]] + [[c(x['item']), c(x['group'] if instructor else ''), c('')] for x in D['planning']], [62 * mm, 56 * mm, 56 * mm])]
    st[-1].setStyle(TableStyle([('TOPPADDING', (0, 1), (-1, -1), 6), ('BOTTOMPADDING', (0, 1), (-1, -1), 6)]))
    if instructor: st += [P('Accept Salary Payable and GPSSA Payable directly under Current Liabilities or in the sub-groups Provisions / Duties &amp; Taxes if the student can explain the choice. Input VAT, Output VAT and VAT Payable all belong under Duties &amp; Taxes. Stock-in-hand is not used in these scenarios except S13.', 'small')]
    st += [Spacer(1, 6), P('Create these ledgers in Tally before you start S2. Your instructor will compare your groups with the model plan.', 'small'), PageBreak()]
    # ---------- scenarios ----------
    for s in D['scenarios']:
        st += scenario_pages(s, instructor)
    # ---------- appendix ----------
    st += [P('A  Progress tracker', 'h1'), tbl([[c('Scenario', True), c('Tally Check attempts', True), c('Passed (Y/N)', True), c('Check figures matched (Y/N)', True), c('Instructor initials', True)]] + [[c(s['id'] + ' ' + s['title'][:48]), c(''), c(''), c(''), c('')] for s in D['scenarios']], [64 * mm, 28 * mm, 22 * mm, 34 * mm, 26 * mm]), PageBreak()]
    st += [P('B  Extra blank vouchers and T-accounts', 'h1')] + [blank_voucher(i + 1, 6) for i in range(3)] + [PageBreak(), P('T-accounts for rough work', 'h2')]
    tt = Table([[c('Account: ____________________'), c('Account: ____________________')], [c('Dr' + ' ' * 40 + '|' + ' ' * 10 + 'Cr'), c('Dr' + ' ' * 40 + '|' + ' ' * 10 + 'Cr')]] + [[c(''), c('')] for _ in range(10)], colWidths=[87 * mm, 87 * mm])
    tt.setStyle(TableStyle([('BOX', (0, 0), (0, -1), 0.6, GRID), ('BOX', (1, 0), (1, -1), 0.6, GRID), ('LINEBELOW', (0, 1), (-1, 1), 0.6, GRID), ('TOPPADDING', (0, 2), (-1, -1), 9), ('BOTTOMPADDING', (0, 2), (-1, -1), 9)]))
    st += [tt, PageBreak()]
    # ---------- sources ----------
    st += [P('C  Sources and honest limits', 'h1'), P('This lab teaches the <i>method</i>. Rules change; always check the official source before you apply a figure at work.', 'p')]
    st += B(['<b>Tally groups and voucher types:</b> manufacturer\'s published help pages. Menu paths and screens differ between versions.', '<b>UAE Labour Law and its Implementing Regulation (Cabinet Resolution 1/2022):</b> official legislation portal text (Ramadan hours, deductions from end-of-service pay, part-time gratuity, annual leave).', '<b>GPSSA contributions:</b> the authority\'s official FAQ for the older law and its announcement of the 2023 law. Rates for new joiners from 31 Oct 2023 are 11% (employee) and 15% (employer), with government support below AED 20,000.', '<b>Emiratisation and midday break:</b> press reports of the ministry\'s announcements. Not read from the ministry\'s own circulars: treat as <b>needs review</b>.', '<b>VAT:</b> standard rate 5% from secondary sources. The tax authority\'s pages were not read: treat as <b>needs review</b>. Corporate tax and the VAT return form are <b>not</b> covered.', '<b>Gratuity provision:</b> the lab\'s own accounting policy (provide as if the employee left at month end). Your employer\'s auditors may use a different method.', 'Every number in the scenarios was produced by the same calculation engine that the app uses and was cross-checked by hand; the instructor key lists the model entries.'])
    doc.build(st)

def tx_table(s):
    if not s.get('transactions'): return []
    return [P('Transactions of the quarter', 'h2'), tbl([[c('Date (2026)', True), c('What happened', True)]] + [[c(a), c(b)] for a, b in s['transactions']], [24 * mm, 150 * mm])]
def src_table(s):
    if not s.get('source'): return []
    return [P('Source documents and figures', 'h2'), tbl([[c('Figure', True), c('AED', True)]] + [[c(x['label']), c(x['aed'], r=True)] for x in s['source']], [134 * mm, 40 * mm])]
def open_table(s):
    if not s.get('opening'): return []
    return [P('Opening balances for the new Tally company (financial year 1 Jan 2026 to 31 Dec 2026)', 'h2'), tbl([[c('Ledger', True), c('Group', True), c('Dr / Cr', True), c('AED', True)]] + [[c(x['ledger']), c(x['group']), c(x['side']), c(x['aed'], r=True)] for x in s['opening']], [56 * mm, 56 * mm, 20 * mm, 42 * mm])]
def scenario_pages(s, instructor):
    f = [P(s['id'] + '  ' + s['title'], 'h1')]
    f += [box([P('<b>Situation.</b> ' + esc(s['story']), 'p'), P('<b>' + esc(s['why']) + '</b>', 'p')])]
    if s.get('steps'): f += [P('In the HR app', 'h2')] + B([esc(x) for x in s['steps']])
    f += [P('In Tally', 'h2'), P(esc(s.get('cumulative', '')), 'p')] + open_table(s) + tx_table(s) + src_table(s)
    f += [P('Your task', 'h2'), P(esc(s.get('task', '')), 'p')]
    if s.get('appTask'): f += [P('When your Tally entries are done, open the app: <b>UAE Payroll Lab &rarr; Tally Check</b>, choose the run for 2026-01 and the task for this scenario, and record your vouchers.', 'p')]
    if not instructor:
        vs = s['vouchers']
        for i, v in enumerate(vs): f.append(blank_voucher(i + 1, max(3, len(v['lines']) + 1)))
        f += [KeepTogether([P('Check your Tally reports', 'h2'), box([P(('&bull; <b>%s:</b> %s' % (esc(x['label']), esc(x['value']))), 'p') for x in s.get('check', [])], WARN)])]
        if s['id'] == 'S12': f += [P('Reconciliation statement', 'h2'), tbl([[c('Item', True), c('AED', True)], [c('Balance as per books (after all entries)'), c('')], [c('Add: cheques issued but not yet presented to the bank'), c('')], [c('Balance as per bank statement (must equal the statement)'), c('')]], [134 * mm, 40 * mm])]
        if s['id'] == 'S13':
            f += [P('Fill in the reports from Tally', 'h2'), tbl([[c('Profit & Loss', True), c('AED', True), c('Balance Sheet', True), c('AED', True)], [c('Sales (net of returns)'), c(''), c('Capital Account'), c('')], [c('Purchases'), c(''), c('Profit & Loss A/c'), c('')], [c('Opening stock'), c(''), c('Current Liabilities'), c('')], [c('Closing stock'), c(''), c('Total liabilities side'), c('')], [c('Gross profit'), c(''), c('Fixed Assets'), c('')], [c('Indirect expenses'), c(''), c('Current Assets'), c('')], [c('Net profit'), c(''), c('Total assets side'), c('')]], [48 * mm, 36 * mm, 54 * mm, 36 * mm])]
        f += [KeepTogether([P('Reflection', 'h2'), P('What was your first wrong idea in this scenario, and what made you change it?', 'p')] + lines(3) + ([P('Discuss with a partner: ' + ' / '.join(esc(x) for x in s.get('discuss', [])), 'small')] if s.get('discuss') else []))]
        f += [PageBreak()]
    else:
        f += [P('Model answer', 'h2')]
        for i, v in enumerate(s['vouchers']):
            f += [KeepTogether([P('<b>Voucher %d - %s - %s</b> - %s' % (i + 1, TYPE.get(v['type'], v['type']), esc(v['date']), esc(v.get('narration', ''))), 'p'),
                  tbl([[c('Ledger', True), c('Tally group', True), c('Debit', True), c('Credit', True)]] + [[c(x['ledger']), c(x['group']), c(x['aed'] if x['side'] == 'Dr' else '', r=True), c(x['aed'] if x['side'] == 'Cr' else '', r=True)] for x in v['lines']], [58 * mm, 54 * mm, 31 * mm, 31 * mm])])]
        f += [P('Check figures', 'h2'), box([P('&bull; %s: <b>%s</b>' % (esc(x['label']), esc(x['value'])), 'p') for x in s.get('check', [])], WARN)]
        if s.get('appTask'): f += [P('App task id: <b>' + s['appTask'] + '</b>. The checker accepts any ledger names and any sub-group of the right primary group, but compares the liability, asset and bank accounts one by one.', 'p')]
        if s.get('mistakes'): f += [P('Typical mistakes', 'h2')] + B([esc(x) for x in s['mistakes']])
        if s.get('discuss'): f += [P('Discussion points', 'h2')] + B([esc(x) for x in s['discuss']])
        f += [P('Marking (10 marks)', 'h2'), tbl([[c('Voucher types', True), c('Groups', True), c('Dr/Cr and amounts', True), c('Date and narration', True), c('Check figures matched', True), c('Reflection', True)], [c('2'), c('2'), c('3'), c('1'), c('1'), c('1')]], [29 * mm, 25 * mm, 36 * mm, 32 * mm, 30 * mm, 22 * mm]), PageBreak()]
    return f

def instructor_front():
    return []
if __name__ == '__main__':
    out = os.path.join(ROOT, 'workbook'); os.makedirs(out, exist_ok=True)
    build(os.path.join(out, 'Student_Workbook.pdf'), False); build(os.path.join(out, 'Instructor_Key.pdf'), True); print('built')
