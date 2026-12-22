/* Part 8 (continued): more Excel drills on the same data pack. Answers are worked out from the student's own approved run inside the app. */
const PART = '8 Excel desk';
const run = (A) => A.store('uae_runs').filter((r) => r.approvals && r.approvals.payroll && r.results).sort((a, b) => a.period.localeCompare(b.period)).pop();
const reg = (A) => A.w.AccExcel.registerRows(run(A), A.store('uae_employees'));
const aed = (fils) => 'AED ' + (fils / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const X = (id, text, fn) => ({ ask: id, text: '<b>' + id + '.</b> ' + text, blank: 'line', answer: async (A) => { const v = fn(reg(A), A); return { value: v[0], formula: v[1] }; } });
module.exports = [
{ id: '8.9', part: PART, title: 'More Excel drills on the same data pack', minutes: 40, role: 'you (Excel)',
  explain: ['The thirteen questions of Excel Check test the main skills. A new office administrator is asked many more small questions on the same file, and the answer is always one formula away. These eight drills use the same workbook (the sheet <b>Payroll register</b>); the software does not mark them, so the <b>Instructor Key</b> gives the answer and the formula. Check every answer in two ways (for example with a pivot table and with a formula): if the two differ, find out why before you answer.'],
  steps: [{ manual: 'Open your copy of the data pack. Work on the sheet <b>Analysis</b> you made in task 8.3, one drill in each row, with the question in column A and the formula in column B.', app: 'excel' },
    { manual: 'Use <b>whole-column</b> references such as <b>\'Payroll register\'!E:E</b> only for SUM, SUMIF and COUNTIF; use a fixed range such as <b>E2:E6</b> for AVERAGE, MIN and for INDEX/MATCH so that the heading row is never read as data.', app: 'excel' },
    X('X1', 'Total basic salary of the run:  AED ____________________', (r) => [aed(sum(r, (x) => x.basic)), "=SUM('Payroll register'!E:E)"]),
    X('X2', 'Total housing allowance:  AED ____________________', (r) => [aed(sum(r, (x) => x.housing)), "=SUM('Payroll register'!F:F)"]),
    X('X3', 'Number of employees who were paid overtime (Overtime above 0):  ________', (r) => [String(r.filter((x) => x.overtime > 0).length), "=COUNTIF('Payroll register'!J:J,\">0\")"]),
    X('X4', 'Average net pay per employee (2 decimals):  AED ____________________', (r) => [aed(Math.round(sum(r, (x) => x.net) / r.length)), "=ROUND(AVERAGE('Payroll register'!P2:P" + (r.length + 1) + "),2)"]),
    X('X5', 'Emp No of the employee with the lowest net pay:  ____________', (r) => [r.slice().sort((a, b) => a.net - b.net || a.empNo.localeCompare(b.empNo))[0].empNo, "=INDEX('Payroll register'!A2:A" + (r.length + 1) + ",MATCH(MIN('Payroll register'!P2:P" + (r.length + 1) + "),'Payroll register'!P2:P" + (r.length + 1) + ",0))"]),
    X('X6', 'Total net pay of UAE nationals (Category = national):  AED ____________________', (r) => [aed(sum(r.filter((x) => x.category === 'national'), (x) => x.net)), "=SUMIF('Payroll register'!D:D,\"national\",'Payroll register'!P:P)"]),
    X('X7', 'Total deductions of the whole run:  AED ____________________', (r) => [aed(sum(r, (x) => x.totalDed)), "=SUM('Payroll register'!O:O)"]),
    X('X8', 'Number of different departments on the register:  ________', (r) => [String(new Set(r.map((x) => x.department)).size), "=SUMPRODUCT(1/COUNTIF('Payroll register'!C2:C" + (r.length + 1) + ",'Payroll register'!C2:C" + (r.length + 1) + "))"])],
  result: 'Eight more answers in your Analysis sheet, each with its formula visible.', mistakes: ['Using a whole column in AVERAGE or MIN: the heading text is skipped, but blanks below the data change the result of COUNT-type formulas.', 'Typing the answer instead of using the formula: the instructor will press Ctrl+` to show the formulas.'] }
];
