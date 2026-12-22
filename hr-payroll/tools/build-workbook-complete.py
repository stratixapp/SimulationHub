# Builds the COMPLETE edition of the Office Operations Workbook (Student Edition and Instructor Key) from workbook2/result-complete.json,
# which workbook2/run-complete.js produces by carrying out every step on the real app. Usage:
#   JSD=<dir with node_modules/jsdom> node workbook2/run-complete.js && python3 tools/build-workbook-complete.py
import json, os, importlib.util
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, CondPageBreak, HRFlowable
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('wb2', os.path.join(ROOT, 'tools', 'build-workbook2.py')); W = importlib.util.module_from_spec(spec); spec.loader.exec_module(W)
P, box, tbl, c, S, ACC, LIGHT, GRID, WARN, INK = W.P, W.box, W.tbl, W.c, W.S, W.ACC, W.LIGHT, W.GRID, W.WARN, W.INK
R = json.load(open(os.path.join(ROOT, 'workbook2', 'result-complete.json')))
_sp = importlib.util.spec_from_file_location('wbx', os.path.join(ROOT, 'tools', 'wb_extras.py')); _wx = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(_wx)
KEY = colors.HexColor('#fde8e8'); KEYINK = colors.HexColor('#9b1c1c'); XL = colors.HexColor('#1d6f42'); TL = colors.HexColor('#1e4e8c')
def esc(s): return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
def cx(s, b=False): return Paragraph(esc(s), ParagraphStyle('cx', parent=S['cell'], fontName='DVB' if b else 'DV'))
EX = _wx.make(dict(P=P, c=c, box=box, tbl=tbl, S=S, esc=esc, KEY=KEY, KEYINK=KEYINK, LIGHT=LIGHT, GRID=GRID, WARN=WARN, ParagraphStyle=ParagraphStyle, ROOT=ROOT))
BUILT = R.get('builtFor', '')
MONTHS = 'January February March April May June July August September October November December'.split()
def month_name(iso): return MONTHS[int(iso[5:7]) - 1] + ' ' + iso[:4] if iso else ''
RUNMONTH = ''
for t in R['results']:
    for s in t['steps']:
        if s.get('kind') == 'ask' and isinstance(s.get('answer'), dict) and s['answer'].get('vouchers'):
            RUNMONTH = RUNMONTH or s['answer']['vouchers'][0]['date'][:7]

def gw(g):
    cols = g['head'] + g['answerHead']; w = []
    for i, h in enumerate(cols):
        cells = [str(r[i]) for r in g['inputs'] if i < len(r)]
        w.append(max(max(len(x) for x in h.split()), max([len(x) for x in cells] + [5])) + 3)
    tot = sum(w); return [158 * mm * x / tot for x in w]

def answer_flow(s):
    a = s.get('answer') or {}
    f = [Paragraph('<b>Answer key</b> (' + ('worked out by the software\u2019s own calculation engines' if s.get('grid') else 'verification run, payroll month %s' % month_name(RUNMONTH)) + ')', ParagraphStyle('k', parent=S['cell'], textColor=KEYINK))]
    if 'value' in a: f.append(c('<b>' + esc(a['value']) + '</b>' + (('&nbsp;&nbsp;&nbsp;' + ('Excel: ' if str(s.get('qid', '')).startswith('Q') else 'Why: ') + '<font face="DV">' + esc(a['formula']) + '</font>') if a.get('formula') else '')))
    if 'table' in a: f.append(tbl([[cx(x, i == 0) for x in row] for i, row in enumerate(a['table'])], [70 * mm, 70 * mm]))
    if 'grid' in a:
        g = s['grid']; small = ParagraphStyle('gk', parent=S['cell'], fontSize=7.5, leading=9, textColor=KEYINK); head = g['head'] + g['answerHead']; n = len(head)
        rows = [[Paragraph('<b>%s</b>' % esc(h), small) for h in head]] + [[Paragraph(esc(v), small) for v in (list(inp) + list(ans))] for inp, ans in zip(g['inputs'], a['grid'])]
        t = Table(rows, colWidths=gw(g)); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.4, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT)])); f.append(t)
        if a.get('formula'): f.append(Paragraph('Method: ' + esc(a['formula']), small))
    for v in a.get('vouchers', []):
        f.append(c('<b>' + esc(v['type']) + '</b>, dated ' + esc(v['date'])))
        f.append(tbl([[c('Ledger', True), c('Group', True), c('Dr (AED)', True), c('Cr (AED)', True)]] + [[cx(x) for x in l] for l in v['lines']], [60 * mm, 46 * mm, 30 * mm, 30 * mm]))
    return box(f, KEY)

def blank_flow(s):
    a = s.get('answer') or {}; f = []
    if s.get('text'): f.append(c(s['text']))
    if s.get('blank') == 'voucher':
        f.append(c('Voucher type: ____________________   Date: ______________'))
        rows = [[c('Ledger', True), c('Group', True), c('Dr (AED)', True), c('Cr (AED)', True)]] + [[c(''), c(''), c(''), c('')] for _ in range(s.get('rows') or 4)]
        t = Table(rows, colWidths=[60 * mm, 46 * mm, 30 * mm, 30 * mm], rowHeights=[None] + [7 * mm] * (len(rows) - 1)); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT)])); f.append(t)
    elif s.get('blank') == 'grid':
        g = s['grid']; small = ParagraphStyle('gb', parent=S['cell'], fontSize=7.5, leading=9); head = g['head'] + g['answerHead']; n = len(head)
        rows = [[Paragraph('<b>%s</b>' % esc(h), small) for h in head]] + [[Paragraph(esc(v), small) for v in inp] + [Paragraph('', small)] * len(g['answerHead']) for inp in g['inputs']]
        t = Table(rows, colWidths=gw(g), rowHeights=[None] + [7.5 * mm] * len(g['inputs'])); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE')])); f.append(t)
    elif s.get('blank') == 'ledgers':
        rows = [[c('Ledger', True), c('Group (Under)', True)]] + [[cx(r[0]), c('')] for r in a.get('table', [])[1:]]
        t = Table(rows, colWidths=[70 * mm, 70 * mm], rowHeights=[None] + [7 * mm] * (len(rows) - 1)); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT)])); f.append(t)
    return box(f, colors.white)

def steps_table(steps, key):
    rows = []; n = 0; extra = []
    for st in steps:
        k = st['kind']
        if k == 'note': rows.append([c(''), c('<i>' + st['text'] + '</i>')]); continue
        if k == 'ask':
            rows.append([c(''), blank_flow(st)])
            if key: rows.append([c(''), answer_flow(st)])
            continue
        n += 1; tag = ''
        if k == 'manual': tag = '<font color="%s"><b>%s</b></font>&nbsp; ' % ((XL, 'EXCEL') if st.get('app') == 'excel' else (TL, 'TALLY'))
        rows.append([c('%d' % n, True), c(tag + st['text'])])
    t = Table(rows, colWidths=[9 * mm, 165 * mm]); t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.25, colors.HexColor('#d1d5db')), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)])); return t

def task_flow(t, key):
    meta = Table([[c('<b>Time</b> about %s min' % t['minutes']), c('<b>Who</b> %s' % t['role']), c('<b>Done</b> [   ]  date ________  initials _____')]], colWidths=[40 * mm, 48 * mm, 86 * mm])
    meta.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, -1), LIGHT), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)]))
    f = [KeepTogether([P('Task %s  %s' % (t['id'], t['title']), 'h1'), meta, P('Why this matters', 'h2'), P(t['explain'][0])])] + [P(x) for x in t['explain'][1:]]
    f += [P('Steps', 'h2'), steps_table(t['steps'], key)]
    if t.get('result'): f.append(KeepTogether([P('What you should have at the end', 'h2'), box(P(t['result']), WARN)]))
    if t.get('mistakes'): f.append(KeepTogether([P('Common mistakes', 'h2')] + [Paragraph(m, S['p'], bulletText='\u2022') for m in t['mistakes']]))
    nt = Table([[''], ['']], colWidths=[174 * mm], rowHeights=[7 * mm, 7 * mm]); nt.setStyle(TableStyle([('LINEBELOW', (0, 0), (-1, -1), 0.5, GRID)]))
    if not key: f.append(KeepTogether([P('Your notes', 'h2'), nt]))
    return f

def front(key, tasks):
    hours = round(sum(int(t['minutes']) for t in tasks) / 60)
    st = [Spacer(1, 22 * mm), P('Dot Ecosystem HR Training Suite', 'sub'), P('Working in a GCC Office<br/>HR, Payroll, Excel and Tally', 'title'),
          P('The complete workbook: one month of Dot Gulf Trading LLC, from the first sign-in to the books in Tally', 'sub'),
          P('<b>%s</b>' % ('INSTRUCTOR KEY - keep away from students' if key else 'Student Edition'), 'sub'), Spacer(1, 8 * mm),
          box([P('<b>Name:</b> ____________________________________', 'p'), P('<b>Batch / roll no.:</b> ______________________', 'p'), P('<b>Start date:</b> __________   <b>Instructor:</b> ____________________', 'p')]), Spacer(1, 8 * mm),
          P('Every software step in this book was carried out on the real practice software before printing: the button and field names are the ones on your screen. The Excel and Tally steps were checked against the same payroll figures. All people, companies, accounts and figures are fictional practice data. Nothing in this book is legal, tax or accounting advice; rules differ between GCC countries and change over time.', 'p'),
          P('Tally and TallyPrime are trademarks of Tally Solutions Pvt. Ltd.; Excel is a trademark of Microsoft. This workbook is independent and not endorsed by either. Menu names can differ between versions: ask your instructor if a screen looks different.', 'small'), PageBreak()]
    if key:
        st += [P('About this key', 'h1'), P('This edition prints every student page with the answers in red boxes under the questions. The answers come from the verification run of the book (payroll month <b>%s</b>, built %s).' % (month_name(RUNMONTH), BUILT), 'p'),
               box(P('<b>Students who work in another month will have different figures.</b> The new employee\u2019s first salary is paid from her joining day, which the software sets relative to the day the student does Part 3; the gratuity and the permit-expiry count move with the month as well. Do not mark against the printed numbers: mark against the software. <b>Excel Check</b> (UAE Payroll Lab) and <b>Tally Check</b> work the answers out from the student\u2019s own run and show Right / Passed. The printed key shows the method and the shape of each answer.'), WARN),
               P('Marking guide', 'h2'), tbl([[c('Part', True), c('What to look at', True), c('Pass', True)],
                 [c('1 to 7'), c('The Done boxes and the result of each task on the student\u2019s screen (run closed, payslips, WPS accepted, settlement).'), c('Result matches')],
                 [c('8 Excel desk'), c('The student\u2019s Excel file (formulas, not typed numbers; the pivot table; the expiry tracker) and Excel Check: 13 of 13 right. The number of checks is shown under the run.'), c('13/13, formulas visible')],
                 [c('9 Accounts in Tally'), c('The Tally company (List of Accounts, Day Book, Trial Balance) and Tally Check: all four tasks Passed.'), c('4 Passed, TB agrees')],
                 [c('10 Advanced desk'), c('The new company (Organization, Companies), the SIF file whose SCR total equals the WPS batch, the Labour Law Lab progress (12 of 39 after tasks 10.3 to 10.5), ER-0001 Closed with a second approver, loan LN-0001 Active, a grade and a training record on the HR Advanced Desk.'), c('Company exists, SIF total agrees, cases Right')],
                 [c('11 to 13 Case book and calculations'), c('The lab shows 39 of 39 solved; the by-hand tables (India and UAE) agree with the key. Marks come from the answer key of each table.'), c('39/39; tables right')],
                 [c('14 Final assessment'), c('40 questions, pass mark 28; the answer key is at the end of the part.'), c('28 or more')]], [30 * mm, 110 * mm, 34 * mm]), PageBreak()]
    st += [P('How to use this workbook', 'h1'), P('The software is a practice HR and payroll office. Each task is one piece of real office work. Do the tasks <b>in the order printed</b>: later tasks use what you created in earlier ones. Parts 8 and 9 use the payroll month you closed in Part 6.', 'p'),
           tbl([[c('In each task', True), c('Meaning', True)], [c('Why this matters'), c('What the work is and why an office in the Gulf does it.')], [c('Steps'), c('Numbered actions. <b>Bold</b> words are the exact names on screen. <font color="#1d6f42"><b>EXCEL</b></font> and <font color="#1e4e8c"><b>TALLY</b></font> steps are done in those programs, not in the practice software. Italics are advice, not clicks.')],
                [c('Question boxes'), c('Write your answer in the box. The software checks your Excel answers (Excel Check) and your Tally vouchers (Tally Check).')], [c('What you should have'), c('Check this before you move on. If it does not match, repeat the last step.')], [c('Common mistakes'), c('What other students got wrong.')], [c('Done box'), c('Tick it, add the date and your initials.')]], [40 * mm, 134 * mm]),
           P('What you need', 'h2'), P('A computer with a modern browser (the practice software), Microsoft Excel 2016 or later (Excel 365 for XLOOKUP; INDEX/MATCH is given as well) and TallyPrime (the free educational mode is enough). Paper and a pen for the question boxes.', 'p'),
           P('Your own account and your practice team', 'h2'), P('Task 1.1 makes you create your own account. The software then creates two practice colleagues: <b>your username.manager</b> and <b>your username.finance</b>, with <b>the same password as you</b>. Where an approval is needed, the person who prepared the item cannot approve it, so a task tells you to sign out and sign in as your manager or your finance controller. Everything stays inside your own practice office.', 'p'), PageBreak()]
    st += [P('Your job in a GCC office', 'h1'),
           P('Most graduates who join a company in the UAE, Saudi Arabia, Qatar, Oman, Bahrain or Kuwait as an <b>office administrator</b>, <b>HR and payroll assistant</b> or <b>junior accountant</b> do the same cycle every month. Small companies give all of it to one or two people. This book walks you through that cycle in a UAE mainland company.', 'p'),
           tbl([[c('When', True), c('Work', True), c('Where in this book', True)],
                [c('Every day'), c('Attendance, leave requests, new joiners\u2019 papers, document expiry reminders, phone questions from managers.'), c('Parts 3, 4, 5; task 8.7')],
                [c('Around the cut-off day'), c('Collect the month\u2019s changes: joiners and leavers, unpaid leave, approved overtime, allowances, deductions.'), c('Tasks 6.1 to 6.4')],
                [c('Payroll week'), c('Calculate, check two or three employees by hand, clear exceptions, get two approvals, issue payslips.'), c('Tasks 6.5 to 6.8')],
                [c('Pay day'), c('Send the salary file (WPS in the UAE) to the bank and confirm it was accepted.'), c('Task 6.9')],
                [c('After pay day'), c('Close the month, prove the bank file equals the payroll, answer management questions in Excel.'), c('Task 6.10, Part 8')],
                [c('Month-end close'), c('Pass the payroll, payment, pension and gratuity entries in Tally and check the Trial Balance.'), c('Part 9')],
                [c('When someone leaves'), c('Notice, final settlement (salary to the last day, leave, gratuity), cancellation of papers.'), c('Part 7')],
                [c('Whenever a rule is questioned'), c('Is this allowed? Probation, notice, overtime, gratuity, dismissal, the Labour Codes; a disciplinary case, a salary advance, pay bands, training records; and opening a new company in the system.'), c('Part 10')]], [32 * mm, 104 * mm, 38 * mm]),
           P('Words you will hear on the first day', 'h2'),
           tbl([[c('Term', True), c('Meaning', True)],
                [c('AED, fils'), c('UAE dirham; 100 fils = 1 dirham. Payroll is exact to the fils.')],
                [c('MOHRE'), c('Ministry of Human Resources and Emiratisation: work permits and labour contracts of the private sector.')],
                [c('WPS'), c('Wage Protection System: private-sector salaries are paid through approved banks and exchange houses in an electronic file, so the authority can see who was paid, how much and when.')],
                [c('Basic / gross / net'), c('Basic is the base wage. Gross is basic plus allowances. Net is what reaches the bank after deductions. Gratuity and overtime are worked out on basic.')],
                [c('Gratuity (end of service)'), c('Paid to a foreign employee when service ends: in the UAE private sector, 21 days\u2019 basic for each of the first five years and 30 days\u2019 basic for each year after, capped at two years\u2019 wage.')],
                [c('GPSSA'), c('The UAE federal pension authority. UAE nationals and their employers contribute every month instead of gratuity. Other GCC countries have their own bodies, for example GOSI in Saudi Arabia.')],
                [c('PRO'), c('Public relations officer: handles visas, work permits, Emirates ID and other government transactions for the company.')],
                [c('Maker-checker'), c('One person prepares, a different person approves. Payroll needs three people: maker, manager approver, payroll approver.')]], [38 * mm, 136 * mm]),
           P('The rules the software uses are marked <b>Needs Review</b> in its Rules Library: they were read from official sources for practice, but a real office always checks the current law and its own contracts.', 'small'), PageBreak()]
    parts = []
    for t in tasks:
        if t['part'] not in parts: parts.append(t['part'])
    st += [P('The story', 'h1'), P('You work in the back office of <b>Dot Gulf Trading LLC</b>, a small trading company on the UAE mainland. You find your way around, set up the organisation, hire a new colleague, complete her records, record leave, run the payroll for the month, settle an employee who leaves, analyse the month in Excel and put it into the books in Tally.', 'p'),
           tbl([[c('Who', True), c('Username', True), c('Plays the part of', True)], [c('You'), c('the username you choose'), c('HR, payroll and office administration: you prepare vacancies, offers, payroll, leave and exit cases, the Excel analysis and the Tally entries')], [c('Your manager'), c('your username.manager'), c('First approver: vacancies, offers, leave, exit settlements; manager approval of payroll')], [c('Your finance controller'), c('your username.finance'), c('Second approver of vacancies and offers; final payroll approver')]], [40 * mm, 46 * mm, 88 * mm]),
           P('What is in this book', 'h2'), P(', '.join('Part ' + p for p in parts) + '. %d tasks, about %d hours of practice, then Part 14 Final assessment (40 questions) and three appendices.' % (len(tasks), hours), 'p'),
           P('The India company', 'h2'), P('The software also contains an India head office (15-phase hiring-to-exit workflow and the India payroll). Parts 1 to 9 are about the Gulf office: leave the company selector on Dot Gulf Trading LLC. Part 10 adds India to the labour-law practice.', 'p'), PageBreak()]
    toc = [[c('Task', True), c('Title', True), c('Minutes', True)]]; last = None
    for t in tasks:
        if t['part'] != last: toc.append([c('<b>Part ' + t['part'] + '</b>'), c(''), c('')]); last = t['part']
        toc.append([c(t['id']), c(t['title']), c(str(t['minutes']))])
    st += [P('Contents', 'h1'), tbl(toc, [34 * mm, 120 * mm, 20 * mm]), PageBreak()]
    return st

def appendices(tasks):
    st = [PageBreak(), P('Appendix A  Excel formulas used in this book', 'h1'),
          tbl([[c('Formula', True), c('What it does', True), c('Example', True)],
               [c('SUM'), c('Adds a range.'), c('=SUM(tblReg[Net pay])')], [c('SUMIF'), c('Adds the rows that meet one condition.'), c('=SUMIF(tblReg[Department],"Operations",tblReg[Net pay])')],
               [c('COUNTIF / COUNTIFS'), c('Counts the rows that meet one / several conditions.'), c('=COUNTIF(tblReg[Net pay],">10000")')], [c('AVERAGE, ROUND'), c('Average; round to n decimals.'), c('=ROUND(AVERAGE(tblReg[Gross earnings]),2)')],
               [c('MAX / MIN'), c('Largest / smallest value.'), c('=MAX(tblReg[Net pay])')], [c('XLOOKUP'), c('Finds a value and returns another column of the same row (Excel 365).'), c('=XLOOKUP(MAX(tblReg[Net pay]),tblReg[Net pay],tblReg[Emp No])')],
               [c('INDEX + MATCH'), c('The same in every Excel version.'), c('=INDEX(tblReg[Emp No],MATCH(MAX(tblReg[Net pay]),tblReg[Net pay],0))')], [c('IF'), c('One result if true, another if false.'), c('=IF(H2="","",H2-DATE(2026,12,31))')],
               [c('DATE'), c('Builds a date from year, month, day.'), c('=DATE(2026,12,31)+60')], [c('Structured reference'), c('A column of a table, by name; grows with the table.'), c('tblReg[Gross earnings], [@[Gross earnings]]')]], [34 * mm, 62 * mm, 78 * mm]),
          P('Keys: <b>Ctrl+T</b> make a table; <b>Ctrl+1</b> format cells; <b>Ctrl+Shift+L</b> filter on/off; <b>F4</b> fix a reference ($A$1); <b>Ctrl+`</b> show formulas (your instructor will press it).', 'p'),
          P('Appendix B  TallyPrime keys used in this book', 'h1'),
          tbl([[c('Key', True), c('Action', True)], [c('Alt+K'), c('Company menu: create, select, alter a company')], [c('Alt+G'), c('Go To any screen by typing its name')], [c('F7 / F5 / F4 / F6'), c('Journal / Payment / Contra / Receipt voucher')],
               [c('F2 / Alt+F2'), c('Change the date / the period of a report')], [c('Ctrl+A'), c('Accept (save) the screen')], [c('Esc'), c('Go back without saving the current line')], [c('Alt+D'), c('Delete the voucher or master on screen')], [c('Alt+C'), c('Create a master (ledger) from inside a voucher')]], [40 * mm, 134 * mm]),
          P('Appendix C  Month-end checklist for the payroll and accounts desk', 'h1'),
          tbl([[c('Check', True), c('Done', True)]] + [[c(x), c('[   ]')] for x in ['All joiners and leavers of the month are on (or off) the run', 'Unpaid leave and approved overtime entered before the cut-off', 'Two or three employees recalculated by hand', 'Every blocking exception resolved or waived with a written note',
               'Manager and payroll approvals by two different people (not the maker)', 'Payslips issued to every paid employee', 'WPS file total = payroll net total, file accepted by the bank', 'Month closed in the payroll software',
               'Data pack downloaded; department costs and cost to company reported', 'Documents expiring in the next 60 days sent to the PRO', 'Accrual, WPS payment, pension payment and gratuity provision passed in Tally', 'Salary Payable nil; Trial Balance agrees']], [150 * mm, 24 * mm]),
          PageBreak(), P('Progress tracker', 'h1'), tbl([[c('Task', True), c('Title', True), c('Done', True), c('Initials', True)]] + [[c(t['id']), c(t['title'][:70]), c('[   ]'), c('')] for t in tasks], [16 * mm, 118 * mm, 20 * mm, 20 * mm])]
    return st

def part_band(name):
    band = Table([[Paragraph('Part ' + name, S['part'])]], colWidths=[174 * mm], rowHeights=[16 * mm]); band.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), ACC), ('LEFTPADDING', (0, 0), (-1, -1), 10), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE')]))
    return [PageBreak(), band, Spacer(1, 6)] if name.startswith('14') else [band, Spacer(1, 6)]

def build(path, key):
    def deco(cv, doc):
        cv.saveState(); cv.setFont('DV', 7.5); cv.setFillColor(colors.HexColor('#6b7280')); cv.drawString(18 * mm, 10 * mm, 'Working in a GCC Office - complete workbook' + (' - INSTRUCTOR KEY' if key else ''))
        cv.drawRightString(A4[0] - 18 * mm, 10 * mm, 'Page %d' % doc.page); cv.setStrokeColor(GRID); cv.line(18 * mm, 14 * mm, A4[0] - 18 * mm, 14 * mm); cv.restoreState()
    doc = BaseDocTemplate(path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm, title='Working in a GCC Office' + (' - Instructor Key' if key else ''), author='Dot Ecosystem HR Training Suite')
    doc.addPageTemplates([PageTemplate(id='m', frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')], onPage=deco)])
    bad = [t['id'] for t in R['results'] if not t['ok']]
    if bad or R.get('scriptErrors'): raise SystemExit('refusing to build: failed tasks ' + ', '.join(bad) + ' / script errors ' + str(R.get('scriptErrors', [])[:2]))
    tasks = R['results']; st = front(key, tasks); last = None
    for t in tasks:
        if t['part'] != last:
            if last is not None and last.startswith('11 '): st += [PageBreak()] + EX['casebook'](key)
            st += ([PageBreak()] if last is not None else []) + part_band(t['part']); last = t['part']
        st += [CondPageBreak(75 * mm)] + task_flow(t, key) + [Spacer(1, 5 * mm), HRFlowable(width='100%', thickness=0.6, color=GRID), Spacer(1, 5 * mm)]
    st += part_band('14 Final assessment') + EX['exam'](key)
    st += appendices(tasks) + [PageBreak()] + EX['glossary']() + [PageBreak()] + EX['forms']() + [PageBreak()] + EX['references']()
    doc.build(st)

if __name__ == '__main__':
    out = os.path.join(ROOT, 'workbook-complete'); os.makedirs(out, exist_ok=True)
    build(os.path.join(out, 'GCC_Office_Workbook_Student.pdf'), False); build(os.path.join(out, 'GCC_Office_Workbook_Instructor_Key.pdf'), True)
    print('built', len(R['results']), 'tasks into', out)
