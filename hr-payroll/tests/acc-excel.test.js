/* Run: node tests/acc-excel.test.js — Excel Check engine: data pack, questions worked by hand, answer checking, and a real .xlsx opened by openpyxl. */
const X = require('../acc/excel-lab.js'); const fs = require('fs'); const { spawnSync } = require('child_process');
let pass = 0, fail = 0; const t = (n, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };
const emps = [
  { empNo: 'A', name: 'Asha', department: 'Operations', category: 'foreign-full-time', regime: 'mainland-private', joinDate: '2020-01-01', basic: 5000, housing: 2000, transport: 500, permitExpiry: '2027-01-15', iban: 'TRAINING-IBAN-A' },
  { empNo: 'B', name: 'Badr', department: 'Finance', category: 'national', regime: 'mainland-private', joinDate: '2021-01-01', basic: 10000, housing: 3000 },
  { empNo: 'C', name: 'Chen', department: 'Operations', category: 'foreign-full-time', regime: 'mainland-private', joinDate: '2024-01-01', basic: 3000, permitExpiry: '2027-06-01' }];
const L = (code, type, category, fils) => ({ code, type, category, fils });
const run = { id: 'R1', period: '2026-12', status: 'Closed', included: { A: true, B: true, C: false }, approvals: { payroll: { by: 'x' } },
  overtime: [{ empNo: 'A', date: '2026-12-10', start: '18:00', end: '20:00', approved: true }, { empNo: 'A', date: '2026-12-11', start: '22:00', end: '01:30', approved: true }, { empNo: 'C', date: '2026-12-10', start: '18:00', end: '19:00', approved: true }],
  results: { A: { netFils: 743871, lines: [L('BASIC', 'earning', 'basic', 500000), L('HOUSING', 'earning', 'allowance', 200000), L('TRANSPORT', 'earning', 'allowance', 50000), L('OT_1', 'earning', 'overtime', 10000), L('UNPAID_LEAVE', 'deduction', 'unpaid-leave', 16129)] },
    B: { netFils: 1170000, employer: { employerFils: 162500 }, lines: [L('BASIC', 'earning', 'basic', 1000000), L('HOUSING', 'earning', 'allowance', 300000), L('GPSSA_EMP', 'deduction', 'gpssa', 130000)] },
    C: { netFils: 300000, lines: [L('BASIC', 'earning', 'basic', 300000)] } } };
const reg = X.registerRows(run, emps);
t('register: only included employees, gross and deductions split by kind', reg.length === 2 && reg[0].gross === 760000 && reg[0].unpaid === 16129 && reg[0].overtime === 10000 && reg[1].gpssa === 130000 && reg[1].employerPension === 162500, reg);
const q = Object.fromEntries(X.questions(run, emps).map(x => [x.id, x]));
t('Q1 total net 19,138.71', q.Q1.value === 19138.71, q.Q1.value);
t('Q2 gross 20,600.00', q.Q2.value === 20600, q.Q2.value);
t('Q3 Operations net 7,438.71 (the excluded Operations employee does not count)', q.Q3.value === 7438.71, q.Q3.value);
t('Q4 one employee above 10,000', q.Q4.value === 1);
t('Q5 highest net is B', q.Q5.value === 'B');
t('Q6 average gross 10,300.00', q.Q6.value === 10300);
t('Q7 employee pension 1,300.00', q.Q7.value === 1300);
t('Q8 overtime hours 2 + 3.5 across midnight = 5.5 (excluded employee left out)', q.Q8.value === 5.5, q.Q8.value);
t('Q9 cost = gross 20,600 + employer pension 1,625 = 22,225', q.Q9.value === 22225, q.Q9.value);
const g = X.gratuityRows(run, emps);
t('Q10 gratuity: the national has none, the movement is the foreign employee\u2019s close minus open and is positive', g.find(x => x.empNo === 'B').close === 0 && q.Q10.value === (g[0].close - g[0].open) / 100 && q.Q10.value > 0, [g, q.Q10.value]);
t('Q11 permits by 2027-03-01: only A (C expires later, B has none)', q.Q11.value === 1 && /2027-03-01/.test(q.Q11.text));
t('Q12 largest gross department: Finance', q.Q12.value === 'Finance');
t('Q13 housing 5,000 / 20,600 = 24.27%', q.Q13.value === 24.27, q.Q13.value);
t('checkAnswer: commas, AED prefix and % accepted; counts exact; text case-insensitive; blank is empty', X.checkAnswer(q.Q1, '19,138.71') === 'right' && X.checkAnswer(q.Q1, 'AED 19138.71') === 'right' && X.checkAnswer(q.Q1, '19138.7') === 'wrong' && X.checkAnswer(q.Q13, '24.27%') === 'right' && X.checkAnswer(q.Q4, '1.4') === 'wrong' && X.checkAnswer(q.Q5, ' b ') === 'right' && X.checkAnswer(q.Q5, '') === 'empty');
t('crc32 of "123456789" is CBF43926', X.crc32(Uint8Array.from(Buffer.from('123456789'))) === 0xCBF43926);
const p = X.pack(run, emps, { company: 'Test & Co <LLC>' }); fs.writeFileSync('/tmp/acc-excel-test.xlsx', Buffer.from(X.xlsx(p.sheets)));
const py = spawnSync('python3', ['-c', `
import openpyxl, json, datetime
wb = openpyxl.load_workbook('/tmp/acc-excel-test.xlsx')
r = wb['Payroll register']; e = wb['Employees']; rm = wb['Read me']
print(json.dumps({'sheets': wb.sheetnames, 'head': [c.value for c in r[1]][:3], 'netA': r['P2'].value, 'netB': r['P3'].value, 'dateIsDate': isinstance(e['F2'].value, datetime.datetime), 'date': str(e['F2'].value)[:10], 'company': rm['B2'].value, 'blankDate': e['H3'].value, 'fmt': r['P2'].number_format}))`], { encoding: 'utf8' });
let o = {}; try { o = JSON.parse(py.stdout); } catch (e) { console.log(py.stderr); }
t('the .xlsx opens in openpyxl with the six sheets in order', JSON.stringify(o.sheets) === JSON.stringify(['Read me', 'Employees', 'Payroll register', 'Overtime', 'Bank WPS', 'Gratuity']), o.sheets);
t('numbers are real numbers with 2 decimals (net 7,438.71 and 11,700)', o.netA === 7438.71 && o.netB === 11700 && o.fmt === '#,##0.00', o);
t('dates are real Excel dates (join date 2020-01-01), a missing date is a blank cell', o.dateIsDate === true && o.date === '2020-01-01' && o.blankDate === null, o);
t('text is escaped (& and < survive)', o.company === 'Test & Co <LLC>', o.company);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
