# Extra printed sections of the complete workbook: Labour Law Case Book, final assessment, glossary, forms, references.
# Case figures come from workbook2/casebook.json (exported from the Labour Law Lab); everything else is plain reference text kept deliberately general.
import json, os
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, CondPageBreak

def make(H):
    P, c, box, tbl, S, esc, KEY, KEYINK, LIGHT, GRID, WARN, ParagraphStyle = (H[k] for k in ('P', 'c', 'box', 'tbl', 'S', 'esc', 'KEY', 'KEYINK', 'LIGHT', 'GRID', 'WARN', 'ParagraphStyle'))
    ROOT = H['ROOT']
    def line(label, n=1):
        return [c(label)] + [c('______________________________________________________') for _ in range(n)]

    # ------------------------------------------------------------------ Labour Law Case Book
    def casebook(key):
        cases = json.load(open(os.path.join(ROOT, 'workbook2', 'casebook.json'), encoding='utf8'))
        st = [P('Labour Law Case Book', 'h1'), P('Thirty-nine cases for the UAE and India, in the same order as in the Labour Law Lab. Work each one on paper before you type it in the lab. They are practice summaries of public rules, <b>not legal advice</b>: a real office checks the current law, the state or free-zone rules and the contract. Tick the box when the lab has marked the case <b>Right</b>.', 'p')]
        cur = None
        for cs in cases:
            if cs['country'] != cur:
                cur = cs['country']; st += [CondPageBreak(60 * mm), P(('United Arab Emirates' if cur == 'AE' else 'India') + ': ' + str(sum(1 for x in cases if x['country'] == cur)) + ' cases', 'h2')]
            f = [P('<b>%s</b>  %s' % (cs['id'], esc(cs['title'])) + '<font size="8" color="#6b7280">   %s &middot; %s &middot; %s &nbsp;&nbsp; Done [  ]</font>' % ('UAE' if cs['country'] == 'AE' else 'India', esc(cs['topic']), cs['level']), 'p'), P(esc(cs['facts']), 'p'), P('<b>' + esc(cs['q']) + '</b>', 'p')]
            if cs['kind'] == 'choice':
                f += [Paragraph('( ) &nbsp; ' + esc(o), S['p']) for o in cs['options']]
            else:
                f.append(P('Your answer (%s): ______________________' % esc(cs['unit']), 'p'))
            f.append(P('Working:', 'small'))
            wk = Table([[''], ['']], colWidths=[170 * mm], rowHeights=[6 * mm, 6 * mm]); wk.setStyle(TableStyle([('LINEBELOW', (0, 0), (-1, -1), 0.4, GRID)])); f.append(wk)
            if key:
                f.append(box([Paragraph('<b>Answer: %s</b>' % esc(cs['answer']), ParagraphStyle('ka', parent=S['cell'], textColor=KEYINK)), P('<b>Why:</b> ' + esc(cs['why']), 'small'), P('Reference: ' + esc(cs['ref']) + ' &nbsp;&middot;&nbsp; Hint given in the lab: ' + esc(cs['hint']), 'small')], KEY))
            st += [KeepTogether(f), Spacer(1, 3 * mm)]
        return st

    # ------------------------------------------------------------------ Final assessment
    def A(q, opts, ans, why): return (q, opts, ans, why)
    EXAM = [
      ('A. Payroll and HR processes', [
        A('Who may approve a payroll run that you prepared?', ['You, if you are the HR manager', 'A different person with approval rights', 'Nobody: it is approved automatically', 'Any employee in the payroll department'], 1, 'Maker-checker: the person who prepares never approves.'),
        A('Why is the bank file total compared with the payroll net total before it is sent?', ['To find the tax due', 'To prove the bank pays exactly what the payroll says', 'To calculate the gratuity', 'Because the bank asks for a printed copy'], 1, 'A difference means someone is overpaid, underpaid or missing.'),
        A('An employee joins on the 11th of a 30-day month. His first salary is', ['The full monthly salary', 'Nothing, because he did not work the whole month', 'Paid only for the days from the 11th (pro-rata)', 'Paid as a bonus in the next month'], 2, 'Pro-rata: days worked divided by days in the month.'),
        A('Which figure is NOT on the payroll register of an employee?', ['Gross earnings', 'Total deductions', 'Net pay', 'The employee\u2019s date of birth'], 3, 'The register shows the month\u2019s pay figures.'),
        A('What is a supplementary payroll used for?', ['To pay an arrears or correction after the main run', 'To replace the main payroll', 'To delete a payslip', 'To calculate gratuity'], 0, 'Corrections and arrears are paid in a separate, traceable run.'),
        A('Why is a Paid payroll record never deleted?', ['The software cannot delete', 'The salary has already left the bank: correct it with a supplementary run', 'Only the finance manager may delete', 'Paid records are hidden after 30 days'], 1, 'History of money paid must stay.'),
        A('A show-cause notice must', ['Be sent only after the dismissal', 'Name the allegation and give the employee time to reply', 'Be verbal only', 'Be signed by the employee\u2019s manager and the employee together'], 1, 'The employee must know the allegation and be heard.'),
        A('A loan EMI plus other deductions may not take more than what share of the monthly pay (practice rule of this lab)?', ['10%', '25%', '50%', '90%'], 2, 'The lab uses the 50% deduction cap.'),
        A('Compa-ratio 0.85 means the employee is paid', ['85% of the grade midpoint', '85% more than the maximum', 'At the market maximum', 'Below the legal minimum wage'], 0, 'Pay divided by midpoint.'),
        A('Attrition for a year is best calculated as', ['Leavers divided by today\u2019s headcount', 'Leavers divided by the average headcount, times 100', 'Joiners minus leavers', 'Leavers divided by joiners'], 1, 'Average of the start and the end of the period.'),
        A('Which is the right order of a disciplinary case?', ['Decision, hearing, show-cause, investigation', 'Investigation, show-cause, hearing, decision, approval', 'Hearing, investigation, decision, show-cause', 'Show-cause, decision, hearing'], 1, 'Facts first, then the notice, then the hearing.'),
        A('A document that expires in 45 days should be', ['Ignored until it expires', 'Sent to the PRO for renewal now', 'Deleted from the file', 'Paid for by the employee'], 1, 'Renewals are started well before the expiry date.'),
        A('Accruing salary at the month-end means', ['Paying it early', 'Booking the cost and the amount owed on the last day of the month', 'Deducting it from the profit', 'Closing the bank account'], 1, 'Expense and liability are recorded when earned.'),
        A('A new company in the system must use registration numbers that', ['Are copied from the real licence', 'Start with REG- (training references)', 'Have no letters', 'Are the same as the employee ID'], 1, 'Real numbers are never entered into the practice software.'),
        A('Which role normally checks leave balances before approving long leave?', ['The payroll bank', 'HR or the manager with the leave record in front of them', 'The tax authority', 'The pension authority'], 1, 'Approval needs the balance and the policy.')]),
      ('B. Labour law and statutory rules (practice summaries)', [
        A('UAE: the longest probation period is', ['3 months', '6 months', '9 months', '12 months'], 1, 'Six months, once with the same employer.'),
        A('UAE: sick leave pays', ['All 90 days in full', '15 days full, 30 days half, 45 days unpaid', '45 days full only', 'Nothing'], 1, 'After probation, with certificates.'),
        A('UAE: basic AED 4,800 a month. Two hours of ordinary overtime are paid', ['AED 40.00', 'AED 50.00', 'AED 60.00', 'AED 75.00'], 1, '4,800 / 30 / 8 = 20 an hour; x 1.25 x 2 = 50.00.'),
        A('UAE: gratuity is calculated on', ['Total wage including all allowances', 'Basic wage only', 'Net pay', 'The last bonus'], 1, 'Basic wage.'),
        A('UAE: final dues are to be paid within', ['2 days', '14 days', '60 days', '1 year'], 1, 'Fourteen days of the end of the contract.'),
        A('UAE: employees on Ramadan working hours work', ['The same hours', '2 hours less each day', '4 hours less each day', 'Only mornings'], 1, 'Two hours less a day.'),
        A('India: the Labour Codes came into force on', ['1 April 2020', '21 November 2025', '1 January 2027', 'They are still draft laws'], 1, 'Notified with effect from 21 November 2025; rules followed in 2026.'),
        A('India: allowances left out of wages may not exceed', ['10% of total pay', '25% of total pay', '50% of total pay', '75% of total pay'], 2, 'The 50% rule of the Code on Wages.'),
        A('India: the PF wage ceiling from 17 September 2026 (rules register) is', ['Rs 15,000', 'Rs 21,000', 'Rs 25,000', 'Rs 50,000'], 2, 'Rs 25,000 a month.'),
        A('India: ESI covers employees whose gross wage is up to', ['Rs 15,000', 'Rs 21,000', 'Rs 25,000', 'Rs 100,000'], 1, 'Rs 21,000 a month.'),
        A('India: a sexual-harassment complaint in an office of 10 or more employees goes to', ['The accounts department', 'The Internal Committee', 'The union only', 'The police only'], 1, 'POSH Act.'),
        A('India: wages must be paid within how many working days of an employee leaving (Code on Wages)?', ['2', '10', '30', '90'], 0, 'Two working days.')]),
      ('C. Excel, Tally and the lab', [
        A('Which formula adds the net pay of the Operations department?', ['=SUM(Operations)', '=SUMIF(C:C,"Operations",P:P)', '=COUNTIF(C:C,"Operations")', '=MAX(P:P)'], 1, 'SUMIF adds one range where another matches.'),
        A('Which formula counts the employees with net pay above 10,000?', ['=COUNTIF(P:P,">10000")', '=SUM(P:P>10000)', '=SUMIF(P:P,10000)', '=COUNT(10000)'], 0, 'COUNTIF with the condition in quotes.'),
        A('Why does VLOOKUP fail to return the Emp No in column A for a value found in column P?', ['It cannot search numbers', 'It can only return columns to the right of the lookup column', 'It needs a pivot table', 'Excel blocks it'], 1, 'Use XLOOKUP or INDEX/MATCH.'),
        A('A pivot table shows "Count of Gross earnings" instead of the total. What is wrong?', ['The data is text', 'The value field summarises by Count, not Sum', 'The table has no headings', 'Nothing: it is the total'], 1, 'Change the value field to Sum.'),
        A('In TallyPrime, a salary paid from the bank is recorded as a', ['Journal voucher', 'Payment voucher', 'Contra voucher', 'Receipt voucher'], 1, 'Bank movements go through Payment, Receipt or Contra.'),
        A('Which key opens a Journal voucher in TallyPrime?', ['F4', 'F5', 'F6', 'F7'], 3, 'F7 = Journal.'),
        A('In which Tally group does Salary Payable belong?', ['Indirect Expenses', 'Current Liabilities', 'Bank Accounts', 'Provisions'], 1, 'It is money the company owes.'),
        A('After the WPS payment is passed, Salary Payable should show', ['The full net pay', 'A nil balance', 'A debit of the gratuity', 'The bank balance'], 1, 'The debt to staff is settled.'),
        A('The monthly gratuity provision entry is', ['Dr Provision for Gratuity, Cr Gratuity Expense', 'Dr Gratuity Expense, Cr Provision for Gratuity', 'Dr Bank, Cr Gratuity Expense', 'Dr Salary Payable, Cr Bank'], 1, 'Expense up, liability up.'),
        A('In the lab, Excel Check marks your answers against', ['A fixed list', 'The figures of your own approved payroll run', 'The instructor\u2019s screen', 'The previous month'], 1, 'Each student has their own figures.'),
        A('A SIF file ends with', ['One EDR line', 'One SCR line', 'A blank page', 'The company logo'], 1, 'Employee lines (EDR) first, then one control line (SCR).'),
        A('The SCR line contains', ['The number of EDR lines and the total salary', 'The employee\u2019s photo', 'Only the file name', 'The leave balance'], 0, 'Count and total let the bank check the file.'),
        A('The Trial Balance of a correct set of vouchers', ['Has a debit total equal to the credit total', 'Always shows a profit', 'Has no bank ledger', 'Is only for the auditor'], 0, 'Double entry.')])]
    def exam(key):
        st = [P('Final assessment', 'h1'), P('Forty questions; one correct answer each; time allowed 60 minutes. Mark your answer by circling the letter. Calculators and Excel are allowed for the calculation questions. Pass mark 28 of 40.', 'p'), P('Name: ______________________  Date: __________  Score: ______ / 40', 'p')]
        n = 0; ans = []
        for title, qs in EXAM:
            st += [CondPageBreak(50 * mm), P(title, 'h2')]
            for q, o, a, why in qs:
                n += 1; ans.append((n, 'ABCD'[a], why))
                f = [P('<b>%d.</b> %s' % (n, esc(q)), 'p')] + [Paragraph('&nbsp;&nbsp;&nbsp;<b>%s</b> &nbsp; %s' % ('ABCD'[i], esc(x)), S['small']) for i, x in enumerate(o)]
                st += [KeepTogether(f), Spacer(1, 2 * mm)]
        if key:
            st += [PageBreak(), P('Answer key to the final assessment', 'h2'), tbl([[c('No.', True), c('Answer', True), c('Reason', True)]] + [[c(str(i)), c(l), c(esc(w))] for i, l, w in ans], [14 * mm, 18 * mm, 142 * mm])]
        else:
            st += [Spacer(1, 4 * mm), P('Scoring: 36 to 40 excellent, 28 to 35 pass, below 28 repeat the parts where you lost marks (A: parts 1 to 7, B: parts 10 to 13, C: parts 8 and 9).', 'small')]
        return st

    # ------------------------------------------------------------------ Glossary
    G = [('Accrual', 'Booking a cost in the month it is earned, even if it is paid later.'), ('Allowance', 'Pay on top of basic wage (housing, transport and similar).'), ('Arrears', 'Pay for earlier months that was not paid at the time, for example after a salary revision.'), ('Attrition', 'Share of employees who leave in a period, measured against average headcount.'), ('Basic wage', 'The fixed base of pay. Gratuity and overtime are worked out on it in the UAE.'), ('Compa-ratio', 'Pay divided by the midpoint of the pay band of the grade.'), ('CTC (cost to company)', 'Total yearly cost of an employee to the company, including employer contributions.'), ('Deduction', 'An amount taken from pay: pension, tax, loan instalment, unpaid leave.'), ('Final settlement', 'The last payment to a leaver: last salary, leave, notice pay, gratuity, minus recoveries.'), ('Gross pay', 'Pay before any deduction.'), ('Maker-checker', 'One person prepares, another approves. The same person never does both.'), ('Net pay', 'What reaches the bank after deductions.'), ('Notice period', 'The time between resignation or dismissal and the last day of work, as written in the contract.'), ('Onboarding', 'The steps that turn an accepted offer into a working employee: documents, accounts, induction.'), ('Payroll register', 'The month\u2019s list of every employee paid, with each pay figure.'), ('Payslip', 'The statement given to an employee for a pay period.'), ('Pro-rata', 'In proportion to the days worked or to the time served.'), ('Probation', 'A trial period at the start of a job; in the UAE at most six months.'), ('Provision', 'An amount set aside for a cost that is certain or likely but not yet paid, such as gratuity.'), ('Reconciliation', 'Proving that two sets of figures agree, for example payroll and bank file.'), ('Show-cause notice', 'A written request to explain an alleged fault before any penalty.'), ('Supplementary payroll', 'A separate run that pays arrears or corrections.'), ('Unpaid leave', 'Leave for which no salary is paid; the deduction is a day\u2019s wage for each day.'),
         ('AED, fils', 'UAE dirham; 100 fils make 1 dirham.'), ('Emirates ID', 'The identity card of residents of the UAE.'), ('Emiratisation', 'Government targets for employing UAE nationals in private companies.'), ('Establishment card', 'The company\u2019s registration with the labour ministry; needed to hire.'), ('Free zone', 'A special economic area with its own licensing authority and rules; labour rules can differ from the mainland.'), ('Gratuity (end of service)', 'Payment to a foreign employee on leaving, based on basic wage and years of service.'), ('GPSSA', 'The UAE federal pension authority for UAE nationals.'), ('IBAN', 'International bank account number used in the salary file.'), ('Labour card / work permit', 'Permission to work for an employer, issued by the labour ministry.'), ('MOHRE', 'Ministry of Human Resources and Emiratisation of the UAE.'), ('Midday break', 'The summer ban on outdoor work in the hottest hours (15 June to 15 September).'), ('PRO', 'Public relations officer: handles government transactions for the company.'), ('Residence visa', 'Permission to live in the UAE, linked to the employer or sponsor.'), ('Routing code', 'The code of the bank or exchange house used in the salary file.'), ('SIF (EDR and SCR)', 'The WPS salary file: one EDR line for each employee and one SCR control line.'), ('WPS', 'Wage Protection System: private-sector salaries are paid by electronic file through approved institutions so that they can be monitored.'), ('GOSI / Mudad (Saudi Arabia)', 'The Saudi social insurance organisation and the wage-protection platform.'),
         ('Code on Wages', 'One of the four Indian Labour Codes: wages, minimum wage, payment and bonus.'), ('Code on Social Security', 'Labour Code covering provident fund, ESI, gratuity and maternity benefit.'), ('ECR', 'Electronic challan cum return filed with the provident fund organisation each month.'), ('EDLI', 'Employer-paid insurance linked to the provident fund.'), ('EPF / EPS', 'Provident fund and the pension scheme into which part of the employer share goes.'), ('ESI', 'Employees\u2019 State Insurance: medical and cash benefits for lower-paid employees.'), ('Form 12BB', 'The employee\u2019s declaration of claims used to work out tax deducted from salary.'), ('Form 16', 'The certificate of tax deducted from salary during the year.'), ('ICC (Internal Committee)', 'The committee that handles sexual-harassment complaints under the POSH Act.'), ('LWF', 'Labour welfare fund: small state-wise contributions.'), ('PAN / TAN', 'Permanent account number of a taxpayer / tax deduction account number of a deductor.'), ('Professional tax', 'A state tax on salary income, collected monthly by the employer.'), ('Retrenchment', 'Ending the job of a worker for reasons of surplus staff, with notice and compensation.'), ('TDS on salary', 'Tax deducted at source every month by the employer.'), ('UAN', 'Universal account number of a provident-fund member.'),
         ('Conditional formatting', 'Excel feature that colours cells by a rule, for example documents expiring soon.'), ('COUNTIFS / SUMIFS', 'Count or add the rows that meet several conditions.'), ('Freeze panes', 'Keeps the heading row visible while scrolling.'), ('INDEX/MATCH, XLOOKUP', 'Ways to find a value in a list and return another value from the same row.'), ('Pivot table', 'A summary table built from a list by dragging fields.'), ('Structured reference', 'A table column used by name, for example tblReg[Net pay].'), ('Table (Excel)', 'A list turned into an Excel table with Ctrl+T; formulas grow with it.'),
         ('Contra voucher (Tally)', 'Money moving between cash and bank accounts.'), ('Day Book (Tally)', 'The list of vouchers of a day or period.'), ('Group (Tally)', 'The family a ledger belongs to; it decides where it appears in the reports.'), ('Journal voucher (Tally)', 'An entry that does not move cash or bank, such as an accrual.'), ('Ledger (Tally)', 'An account in which transactions of one kind are recorded.'), ('Narration (Tally)', 'The short explanation written on a voucher.'), ('Payment voucher (Tally)', 'Money going out of cash or bank.'), ('Trial Balance', 'List of all ledger balances; debit total equals credit total.'), ('Voucher (Tally)', 'The document that records one transaction.')]
    def glossary():
        rows = [[c('Term', True), c('Meaning', True)]] + [[c('<b>' + esc(t) + '</b>'), c(esc(d))] for t, d in sorted(G, key=lambda x: x[0].lower())]
        return [P('Appendix D  Glossary', 'h1'), P('%d terms used in this book.' % len(G), 'small'), tbl(rows, [52 * mm, 122 * mm])]

    # ------------------------------------------------------------------ Forms and templates (blank)
    def form(title, fields, rows=0, cols=None):
        f = [P(title, 'h2'), P('Company: ______________________________  Date: ______________  Ref: ____________', 'p')]
        t = Table([[c('<b>' + esc(a) + '</b>'), c('')] for a in fields], colWidths=[62 * mm, 108 * mm], rowHeights=[8 * mm] * len(fields)); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (0, -1), LIGHT), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE')])); f.append(t)
        if cols:
            f += [Spacer(1, 3 * mm), Table([[c('<b>' + esc(x) + '</b>') for x in cols]] + [[c('') for _ in cols]] * (rows or 5), colWidths=[170 * mm / len(cols)] * len(cols), rowHeights=[None] + [8 * mm] * (rows or 5), style=TableStyle([('GRID', (0, 0), (-1, -1), 0.5, GRID), ('BACKGROUND', (0, 0), (-1, 0), LIGHT)]))]
        f += [Spacer(1, 4 * mm), P('Prepared by: ______________________  Signature: ______________', 'small'), P('Approved by (a different person): ______________________  Signature: ______________', 'small')]
        return f
    def forms():
        st = [P('Appendix E  Forms and templates', 'h1'), P('Blank forms for the practice office. Copy them, fill them in and keep them in the employee file. They are practice templates: a real company uses its own approved forms and the wording its lawyer gives.', 'p')]
        L = [('Leave application', ['Employee name and number', 'Type of leave (annual, sick, unpaid, maternity, other)', 'First day / last day of leave', 'Number of working days', 'Contact during leave', 'Handover to', 'Balance before this leave', 'Manager\u2019s decision and reason']),
             ('Overtime approval sheet', ['Employee name and number', 'Date and hours (from / to)', 'Reason for overtime', 'Normal day, night (10 pm to 4 am) or rest day', 'Approved hours', 'Manager\u2019s approval before the work']),
             ('Salary advance or loan request', ['Employee name and number', 'Amount requested', 'Reason', 'Number of months to repay', 'First deduction month', 'Monthly instalment', 'Other deductions already running', 'Instalment within 50% of the monthly pay? (yes / no)']),
             ('Show-cause notice', ['Employee name and number', 'Date and place of the incident', 'Allegation (what is said to have happened)', 'Rule or contract term concerned', 'Reply due by (at least 2 days)', 'Date of hearing', 'Delivered by / date']),
             ('Warning letter', ['Employee name and number', 'Reference of the case', 'Level of warning (verbal / written / final)', 'Facts found after the hearing', 'Reasons for the decision', 'Improvement expected by', 'Right to appeal within 7 days noted (yes / no)']),
             ('Resignation and exit checklist', ['Employee name and number', 'Date of resignation / last working day', 'Notice period served or paid in lieu', 'Handover completed (date)', 'Company assets returned (list)', 'Loan or advance balance', 'Leave balance at the last day', 'Labour card or visa cancellation started (date)']),
             ('New joiner document checklist', ['Employee name and number', 'Passport copy and expiry', 'Residence visa or work permit and expiry', 'Identity card and expiry', 'Signed contract and offer letter', 'Bank account details for the salary', 'Medical or insurance card issued', 'Induction completed (date)']),
             ('Training and certificate record', ['Employee name and number', 'Course (fire safety, health and safety, data protection, other)', 'Date completed', 'Valid for (months) / expires on', 'Trainer or provider', 'Certificate filed (yes / no)'])]
        for i, (t, fs) in enumerate(L):
            st += [CondPageBreak(95 * mm)] + form(t, fs) + [Spacer(1, 8 * mm)]
        st += [CondPageBreak(120 * mm)] + form('Monthly payroll check sheet', ['Payroll month', 'Joiners and leavers entered', 'Unpaid leave and overtime entered', 'Two employees recalculated by hand'], 8, ['Check', 'Done (initials)', 'Date', 'Remark'])
        return st

    # ------------------------------------------------------------------ References
    def references():
        st = [P('Appendix F  Reference pages', 'h1'), P('Reading a payslip', 'h2'), P('Example: basic 8,000, housing 3,000, transport 1,000, overtime 250, unpaid leave 2 days (a day is total wage / 30).', 'p'),
          tbl([[c('Line', True), c('Amount (AED)', True), c('How it is worked out', True)], [c('Basic'), c('8,000.00'), c('From the salary structure')], [c('Housing allowance'), c('3,000.00'), c('Fixed allowance')], [c('Transport allowance'), c('1,000.00'), c('Fixed allowance')], [c('Overtime'), c('250.00'), c('Hours x hourly rate x 1.25')], [c('<b>Gross earnings</b>'), c('<b>12,250.00</b>'), c('Sum of the lines above')], [c('Unpaid leave (2 days)'), c('-800.00'), c('12,000 total fixed wage / 30 x 2')], [c('<b>Net pay</b>'), c('<b>11,450.00</b>'), c('Gross earnings minus deductions')]], [60 * mm, 36 * mm, 78 * mm]),
          P('The SIF file: fields of the lines', 'h2'),
          tbl([[c('Line', True), c('Field', True), c('Meaning', True)], [c('EDR'), c('1 to 10'), c('Record type; person id (14 digits); bank routing code (9 digits); account number; pay period start; pay period end; days in the period; fixed income; variable income; days on leave')], [c('SCR'), c('1 to 10'), c('Record type; employer id (13 digits); employer bank routing code; file date; file time; salary month (MMYYYY); number of EDR lines; total salary; currency; reference')]], [18 * mm, 22 * mm, 134 * mm]),
          P('The training file has this shape with fictional numbers. Your bank gives you the real, current specification.', 'small'),
          P('Excel formula cookbook', 'h2'),
          tbl([[c('Task', True), c('Formula', True)], [c('Total of a column'), c('=SUM(tblReg[Net pay])')], [c('Total where a column equals a value'), c('=SUMIF(tblReg[Department],"Finance",tblReg[Net pay])')], [c('Total with two conditions'), c('=SUMIFS(tblReg[Net pay],tblReg[Department],"Finance",tblReg[Category],"national")')], [c('Count with a condition'), c('=COUNTIF(tblReg[Net pay],">10000")')], [c('Count different values'), c('=SUMPRODUCT(1/COUNTIF(C2:C20,C2:C20))')], [c('Largest / smallest'), c('=MAX(tblReg[Net pay])  =MIN(tblReg[Net pay])')], [c('Find the person of the largest'), c('=XLOOKUP(MAX(tblReg[Net pay]),tblReg[Net pay],tblReg[Name])')], [c('Same, in every Excel version'), c('=INDEX(tblReg[Name],MATCH(MAX(tblReg[Net pay]),tblReg[Net pay],0))')], [c('Round to 2 decimals'), c('=ROUND(A2/B2,2)')], [c('Days until a date'), c('=H2-TODAY()')], [c('Add months to a date'), c('=EDATE(F2,6)')], [c('Years of service'), c('=DATEDIF(F2,TODAY(),"y")')], [c('Show nothing instead of an error'), c('=IFERROR(A2/B2,"")')], [c('Text from two cells'), c('=A2&" "&B2')], [c('Lock a reference'), c('$A$1 (press F4)')]], [62 * mm, 112 * mm]),
          P('TallyPrime: ledgers and groups used in this book', 'h2'),
          tbl([[c('Ledger', True), c('Group (Under)', True), c('Normal side', True)], [c('Salaries & Wages'), c('Indirect Expenses'), c('Debit')], [c('Overtime'), c('Indirect Expenses'), c('Debit')], [c('Employer GPSSA Contribution'), c('Indirect Expenses'), c('Debit')], [c('Gratuity Expense'), c('Indirect Expenses'), c('Debit')], [c('Salary Payable'), c('Current Liabilities'), c('Credit')], [c('GPSSA Payable'), c('Current Liabilities'), c('Credit')], [c('Other Deductions Payable'), c('Current Liabilities'), c('Credit')], [c('Provision for Gratuity'), c('Provisions'), c('Credit')], [c('Bank Account'), c('Bank Accounts'), c('Debit (credit when overdrawn)')]], [60 * mm, 52 * mm, 62 * mm]),
          P('Keys: Alt+K company; Alt+G go to; F7 journal; F5 payment; F4 contra; F6 receipt; F2 date; Alt+F2 period; Ctrl+A accept; Esc back.', 'small')]
        return st
    return dict(casebook=casebook, exam=exam, glossary=glossary, forms=forms, references=references)
