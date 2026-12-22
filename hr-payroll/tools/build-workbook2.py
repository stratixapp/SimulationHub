# Builds the Office Operations Workbook (printed) from workbook2/result.json (produced by running every step against the real app).
import json, os, sys, datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, CondPageBreak, HRFlowable
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, 'workbook2', 'result.json')))
FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', FD + 'DejaVuSans.ttf')); pdfmetrics.registerFont(TTFont('DVB', FD + 'DejaVuSans-Bold.ttf')); pdfmetrics.registerFont(TTFont('DVI', FD + 'DejaVuSans-Oblique.ttf'))
registerFontFamily('DV', normal='DV', bold='DVB', italic='DVI', boldItalic='DVB')
INK = colors.HexColor('#1f2937'); ACC = colors.HexColor('#0f5c4d'); LIGHT = colors.HexColor('#e8f1ee'); GRID = colors.HexColor('#9aa5a1'); WARN = colors.HexColor('#fff4d6')
S = {'title': ParagraphStyle('t', fontName='DVB', fontSize=24, leading=30, textColor=ACC, spaceAfter=8), 'sub': ParagraphStyle('s', fontName='DV', fontSize=12, leading=17, textColor=INK, spaceAfter=6),
 'h1': ParagraphStyle('h1', fontName='DVB', fontSize=15, leading=20, textColor=ACC, spaceBefore=2, spaceAfter=4), 'h2': ParagraphStyle('h2', fontName='DVB', fontSize=10.5, leading=14, textColor=INK, spaceBefore=6, spaceAfter=2),
 'p': ParagraphStyle('p', fontName='DV', fontSize=9.2, leading=13, textColor=INK, spaceAfter=3), 'small': ParagraphStyle('sm', fontName='DV', fontSize=7.8, leading=10.5, textColor=colors.HexColor('#4b5563')),
 'step': ParagraphStyle('st', fontName='DV', fontSize=9.2, leading=13, textColor=INK, leftIndent=0), 'part': ParagraphStyle('pt', fontName='DVB', fontSize=20, leading=26, textColor=colors.white),
 'cell': ParagraphStyle('c', fontName='DV', fontSize=8.6, leading=11.2, textColor=INK)}
def P(t, st='p'): return Paragraph(t, S[st])
def box(flow, bg=LIGHT):
    t = Table([[flow]], colWidths=[174 * mm]); t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), bg), ('BOX', (0, 0), (-1, -1), 0.6, GRID), ('LEFTPADDING', (0, 0), (-1, -1), 8), ('RIGHTPADDING', (0, 0), (-1, -1), 8), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5)])); return t
def tbl(rows, widths):
    t = Table(rows, colWidths=widths, repeatRows=1); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT), ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)])); return t
def c(t, b=False): return Paragraph(t if '<' in t else t.replace('&', '&amp;'), ParagraphStyle('cc', parent=S['cell'], fontName='DVB' if b else 'DV'))
def steps_table(steps):
    rows = []; n = 0
    for st in steps:
        if st['kind'] == 'note': rows.append([c(''), c('<i>' + st['text'] + '</i>')]); continue
        n += 1; rows.append([c('%d' % n, True), c(st['text'])])
    t = Table(rows, colWidths=[9 * mm, 165 * mm]); t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.25, colors.HexColor('#d1d5db')), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)])); return t
def task_flow(t):
    f = []
    head = [P('Task %s  %s' % (t['id'], t['title']), 'h1')]
    meta = Table([[c('<b>Time</b> about %s min' % t['minutes']), c('<b>Sign in as</b> %s' % t['role']), c('<b>Done</b> [   ]  date ________  initials _____')]], colWidths=[40 * mm, 48 * mm, 86 * mm]); meta.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, -1), LIGHT), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)]))
    meta.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, -1), LIGHT), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)]))
    head += [meta, P('Why this matters', 'h2'), P(t['explain'][0])]
    f.append(KeepTogether(head)); f += [P(x) for x in t['explain'][1:]]
    f.append(P('Steps', 'h2')); f.append(steps_table(t['steps']))
    if t.get('result'): f.append(KeepTogether([P('What you should have at the end', 'h2'), box(P(t['result']), WARN)]))
    if t.get('mistakes'): f.append(KeepTogether([P('Common mistakes', 'h2')] + [Paragraph(m, S['p'], bulletText='\u2022') for m in t['mistakes']]))
    nt = Table([[''], ['']], colWidths=[174 * mm], rowHeights=[7 * mm, 7 * mm]); nt.setStyle(TableStyle([('LINEBELOW', (0, 0), (-1, -1), 0.5, GRID)]))
    f.append(KeepTogether([P('Your notes', 'h2'), nt]))
    return f
def build(path):
    def deco(cv, doc):
        cv.saveState(); cv.setFont('DV', 7.5); cv.setFillColor(colors.HexColor('#6b7280')); cv.drawString(18 * mm, 10 * mm, 'Office Operations Workbook - Dot Gulf Trading LLC'); cv.drawRightString(A4[0] - 18 * mm, 10 * mm, 'Page %d' % doc.page); cv.setStrokeColor(GRID); cv.line(18 * mm, 14 * mm, A4[0] - 18 * mm, 14 * mm); cv.restoreState()
    doc = BaseDocTemplate(path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm, title='Office Operations Workbook', author='Dot Ecosystem HR Training Suite')
    doc.addPageTemplates([PageTemplate(id='m', frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')], onPage=deco)])
    bad = [t['id'] for t in R['results'] if not t['ok']]
    if bad: raise SystemExit('refusing to build: these tasks failed verification: ' + ', '.join(bad))
    tasks = list(R['results']); parts = []
    for t in tasks:
        if t['part'] not in parts: parts.append(t['part'])
    st = [Spacer(1, 26 * mm), P('Running a UAE Office<br/>with the HR &amp; Payroll Software', 'title'), P('A step-by-step workbook: one month in the life of Dot Gulf Trading LLC', 'sub'), Spacer(1, 8 * mm),
          box([P('<b>Name:</b> ____________________________________', 'p'), P('<b>Batch / roll no.:</b> ______________________', 'p'), P('<b>Start date:</b> __________   <b>Instructor:</b> ____________________', 'p')]), Spacer(1, 10 * mm),
          P('Every task in this workbook was carried out step by step on the real software before it was printed: the button names and field names you read here are the ones on your screen. All people, companies and numbers are fictional practice data.', 'p'), PageBreak()]
    st += [P('How to use this workbook', 'h1'), P('The software is a practice HR and payroll office. Each task is one piece of real office work. Do the tasks <b>in the order printed</b>: later tasks use what you created in earlier ones (the position you create in Part 2 is the one you hire for in Part 3).', 'p'),
           tbl([[c('Each task has', True), c('Meaning', True)], [c('Why this matters'), c('What the work is and why a UAE office does it.')], [c('Steps'), c('Numbered actions. <b>Bold</b> words are the exact names on screen. Words in italics are advice, not clicks.')], [c('What you should have'), c('Check this before you move on. If it does not match, repeat the last step.')], [c('Common mistakes'), c('What other students got wrong.')], [c('Done box'), c('Tick it, add the date and your initials. Your instructor will check them.')]], [40 * mm, 134 * mm]),
           P('Your own account and your practice team', 'h2'), P('Task 1.1 makes you create your own account on the sign-in page: your name, a username and a password you like. The software then creates two practice colleagues for you: <b>your username.manager</b> and <b>your username.finance</b>. They use <b>the same password as you</b>. Where an approval is needed, the person who prepared the item cannot approve it, so a task will tell you to sign out and sign in as your manager or your finance controller. Everything stays inside your own practice office: other students never see your data.', 'p'),
           P('Before you start', 'h2'), P('Open the software in a modern browser. If the sign-in page appears, you are ready. If the screen looks different from the steps, tell your instructor: the software may have been changed after this workbook was printed.', 'p'), PageBreak()]
    story = [P('The story', 'h1'), P('You work in the back office of <b>Dot Gulf Trading LLC</b>, a small UAE trading company. This workbook follows one month of that office in the order the work really happens: you find your way around, set up the organisation, hire a new colleague, complete her records, record leave, run the payroll for the month, and hand the figures to accounts.', 'p'),
        P('You are the HR and payroll officer. Because the important actions need three different people (maker and checker), your practice office has three of them:', 'p'),
        tbl([[c('Who', True), c('Username', True), c('Plays the part of', True)], [c('You'), c('the username you choose'), c('The HR and payroll officer: you prepare vacancies, offers, payroll, leave and exit cases')], [c('Your manager'), c('your username.manager'), c('First approver: vacancies, offers, leave, exit settlements; manager approval of payroll')], [c('Your finance controller'), c('your username.finance'), c('Second approver of vacancies and offers; final payroll approver')]], [40 * mm, 46 * mm, 88 * mm]),
        P('What is in this volume', 'h2'), P('Part 1 First day, Part 2 Organisation, Part 3 Hiring, Part 4 People records, Part 5 Daily operations (leave), Part 6 Monthly payroll, Part 7 Leaving the company (end of service), Part 8 Accounts hand-off. 41 tasks, about 12 hours of practice.', 'p'),
        P('Volume 2: the India head office', 'h2'), P('Employee self-service, the HR Desk, performance reviews, attendance, the India payroll and payslip workflow, reports, the compliance calendar, letters and the audit log all depend on employees who have their own logins. In this software those employees live in the India Employee Master, so they are covered in the second volume, which follows the India company from the first job vacancy to full and final settlement.', 'p'), PageBreak()]
    st += story
    toc = [[c('Task', True), c('Title', True), c('Minutes', True)]]; last = None
    for t in tasks:
        if t['part'] != last: toc.append([c('<b>' + t['part'] + '</b>'), c(''), c('')]); last = t['part']
        toc.append([c(t['id']), c(t['title']), c(str(t['minutes']))])
    st += [P('Contents', 'h1'), tbl(toc, [34 * mm, 120 * mm, 20 * mm]), PageBreak()]
    last = None
    for t in tasks:
        if t['part'] != last:
            band = Table([[Paragraph('Part ' + t['part'], S['part'])]], colWidths=[174 * mm], rowHeights=[16 * mm]); band.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), ACC), ('LEFTPADDING', (0, 0), (-1, -1), 10), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE')]))
            st += ([PageBreak()] if last is not None else []) + [band, Spacer(1, 6)]; last = t['part']
        st += [CondPageBreak(75 * mm)] + task_flow(t) + [Spacer(1, 5 * mm), HRFlowable(width='100%', thickness=0.6, color=GRID), Spacer(1, 5 * mm)]
    st += [P('Progress tracker', 'h1'), tbl([[c('Task', True), c('Title', True), c('Done', True), c('Initials', True)]] + [[c(t['id']), c(t['title'][:70]), c('[   ]'), c('')] for t in tasks], [16 * mm, 118 * mm, 20 * mm, 20 * mm])]
    doc.build(st)
if __name__ == '__main__':
    out = os.path.join(ROOT, 'workbook2'); build(os.path.join(out, 'Office_Operations_Workbook.pdf')); print('built', len([t for t in R['results'] if t['ok']]), 'tasks')
