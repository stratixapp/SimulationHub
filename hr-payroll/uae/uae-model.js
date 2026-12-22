/* Dot Ecosystem UAE workspace — pure data model: defaults, fictional seed data, validation. No DOM, no storage. */
(function (root) {
  'use strict';
  const Engine = (typeof require === 'function' && typeof module === 'object') ? require('./uae-engine.js') : root.UaeEngine;
  const Hours = (typeof require === 'function' && typeof module === 'object') ? require('./uae-hours.js') : root.UaeHours;
  const Pension = (typeof require === 'function' && typeof module === 'object') ? require('./uae-pension.js') : root.UaePension;
  const REGIMES = {
    'mainland-private': { label: 'Mainland / private sector (Decree-Law 33/2021)', supported: true },
    'free-zone': { label: 'Free zone — applicable employment regime must be identified', supported: false },
    'other': { label: 'Government / domestic / other (outside Decree-Law 33/2021 scope)', supported: false }
  };
  const CATEGORIES = { 'foreign-full-time': 'Foreign national, full-time', 'national': 'UAE national (pension law)', 'part-time': 'Part-time / other pattern' };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function defaultConfig() {
    return { legalEntity: 'Dot Gulf Trading LLC (fictional)', payrollEntity: 'Dot Gulf Trading LLC — Payroll', regime: 'mainland-private',
      freeZoneName: '', currency: 'AED', cutOffDay: 25, paymentDay: 1, weeklyRestDay: 'Sunday', normalHoursPerDay: 8,
      policyVersion: 'POLICY-2026.1 (training)', verificationStatus: 'Needs Review', publicHolidayCalendar: 'UAE-2026 (training placeholder — verify against Cabinet resolution)',
      holidays: [], leaveBaselineDate: '2026-01-01', leaveDayBasis: 'calendar', sickYearBasis: 'service-year', encashmentAllowed: false, scheduledDaysPerWeek: 5, ramadanPeriods: [], emiratisationHeadcountOverride: '', emiratisationSkilledOverride: '' };
  }
  function validateConfig(c) {
    const e = {};
    if (!c.legalEntity || !c.legalEntity.trim()) e.legalEntity = 'Legal entity is required';
    if (!c.payrollEntity || !c.payrollEntity.trim()) e.payrollEntity = 'Payroll entity is required';
    if (!REGIMES[c.regime]) e.regime = 'Choose a regime';
    if (c.regime === 'free-zone' && !(c.freeZoneName || '').trim()) e.freeZoneName = 'Name the free zone and its applicable employment regime';
    if (!Number.isInteger(c.cutOffDay) || c.cutOffDay < 1 || c.cutOffDay > 31) e.cutOffDay = 'Cut-off day must be 1–31';
    if (!Number.isInteger(c.paymentDay) || c.paymentDay < 1 || c.paymentDay > 31) e.paymentDay = 'Payment day must be 1–31';
    if (!DAYS.includes(c.weeklyRestDay)) e.weeklyRestDay = 'Choose a weekly rest day';
    if (!(c.normalHoursPerDay > 0 && c.normalHoursPerDay <= 8)) e.normalHoursPerDay = 'Normal hours must be >0 and ≤8 (Art. 17(1)); sector exceptions need a verified rule';
    if (!c.policyVersion || !c.policyVersion.trim()) e.policyVersion = 'Policy version is required';
    if (Engine.D.parse(c.leaveBaselineDate) === null) e.leaveBaselineDate = 'Valid date required (balances before this date are summarised in the baseline)';
    if (!['calendar', 'working'].includes(c.leaveDayBasis)) e.leaveDayBasis = 'Choose calendar or working days';
    if (!['service-year', 'calendar'].includes(c.sickYearBasis)) e.sickYearBasis = 'Choose service year or calendar year';
    if (c.scheduledDaysPerWeek !== undefined && (!Number.isInteger(c.scheduledDaysPerWeek) || c.scheduledDaysPerWeek < 1 || c.scheduledDaysPerWeek > 6)) e.scheduledDaysPerWeek = 'Scheduled working days per week must be a whole number from 1 to 6';
    ['emiratisationHeadcountOverride', 'emiratisationSkilledOverride'].forEach(function (k) { const v = c[k]; if (v !== undefined && v !== '' && v !== null && !(Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100000)) e[k] = 'Whole number from 0 to 100000, or leave empty to use the real headcount'; });
    if (c.ramadanPeriods !== undefined) { const pe = Hours.validatePeriods(c.ramadanPeriods); if (pe.length) e.ramadanPeriods = pe.join('; '); }
    if (!Array.isArray(c.holidays) || c.holidays.some(h => Engine.D.parse(h) === null) || new Set(c.holidays).size !== c.holidays.length) e.holidays = 'Holidays must be unique valid dates (YYYY-MM-DD), separated by spaces, commas or new lines. Enter only dates you have verified.';
    if (typeof c.encashmentAllowed !== 'boolean') e.encashmentAllowed = 'Choose yes or no';
    return e;
  }
  const emp = (o) => Object.assign({ practice: true, regime: 'mainland-private', category: 'foreign-full-time', workPattern: 'full-time', contractType: 'fixed-term',
    status: 'Active', probationMonths: 6, noticeDays: 30, housing: 0, transport: 0, otherFixed: 0, overtimeEligible: true, hoursCategory: 'standard', outdoorWorker: false, skilledJob: true, gpssaFirstInsuredDate: '', gpssaRegisteredSalary: '', restDay: 'Sunday',
    annualLeaveBalance: 0, sickDaysTakenThisYear: 0, payMethod: 'Bank transfer', bankName: 'Dot Training Bank (fictional)', manager: '', permitExpiry: '' }, o);
  /* Fictional document data. Deliberate teaching cases: E004 visa expired (matches the expired work permit), E003 passport expiring
   * within 60 days of the app's training date, E005 (national) needs only an Emirates ID. All numbers are fictional (valid Luhn). */
  const SEED_DOCS = {
    'UAE-E001': { block: 1985, seq: 1000101, passportNo: 'TRN100101', visaNo: 'REG-V-1001', labourCardNo: 'REG-WP-1001', emiratesIdExpiry: '2028-03-31', passportExpiry: '2030-06-30', visaExpiry: '2027-02-28' },
    'UAE-E002': { block: 1992, seq: 1000102, passportNo: 'TRN100102', visaNo: 'REG-V-1002', labourCardNo: 'REG-WP-1002', emiratesIdExpiry: '2028-10-15', passportExpiry: '2031-01-20', visaExpiry: '2027-10-15' },
    'UAE-E003': { block: 1990, seq: 1000103, passportNo: 'TRN100103', visaNo: 'REG-V-1003', labourCardNo: 'REG-WP-1003', emiratesIdExpiry: '2027-11-11', passportExpiry: '2026-12-15', visaExpiry: '2026-11-11' },
    'UAE-E004': { block: 1994, seq: 1000104, passportNo: 'TRN100104', visaNo: 'REG-V-1004', labourCardNo: 'REG-WP-1004', emiratesIdExpiry: '2027-08-01', passportExpiry: '2029-09-09', visaExpiry: '2025-12-20' },
    'UAE-E005': { block: 1988, seq: 1000105, emiratesIdExpiry: '2035-05-05' },
    'UAE-E006': { block: 1991, seq: 1000106, passportNo: 'TRN100106', visaNo: 'REG-V-1006', labourCardNo: 'REG-WP-1006', emiratesIdExpiry: '2027-05-04', passportExpiry: '2030-12-01', visaExpiry: '2027-05-04' }
  };
  const SEED_PENSION = { 'UAE-E005': { gpssaFirstInsuredDate: '2021-09-01' } };
  const SEED_UNSKILLED = { 'UAE-E002': true };
  function addSeedDocs(e0) {
    const e = Object.assign({}, e0, SEED_PENSION[e0.empNo] || {}, { skilledJob: !SEED_UNSKILLED[e0.empNo] });
    const d = SEED_DOCS[e.empNo]; if (!d) return e;
    return Object.assign({}, e, { emiratesId: makeTrainingEid(d.block, d.seq), emiratesIdExpiry: d.emiratesIdExpiry, passportNo: d.passportNo || '', passportExpiry: d.passportExpiry || '',
      visaNo: d.visaNo || '', visaExpiry: d.visaExpiry || '', labourCardNo: d.labourCardNo || '' });
  }
  function seedEmployees() {
    return [
      emp({ empNo: 'UAE-E001', loginUser: 'layla', name: 'Layla Hassan', department: 'Finance', title: 'Accounts Manager', joinDate: '2022-03-01', contractStart: '2024-03-01', contractEnd: '2027-02-28', basic: 12000, housing: 4000, transport: 1000, otherFixed: 500, overtimeEligible: false, annualLeaveBalance: 18, iban: 'TRAINING-IBAN-0001', permitExpiry: '2027-02-28' }),
      emp({ empNo: 'UAE-E002', loginUser: 'omar', name: 'Omar Siddiq', department: 'Operations', title: 'Warehouse Supervisor', manager: 'UAE-E001', joinDate: '2025-10-16', contractStart: '2025-10-16', contractEnd: '2027-10-15', probationMonths: 6, basic: 4500, housing: 1500, transport: 500, annualLeaveBalance: 0, iban: 'TRAINING-IBAN-0002', permitExpiry: '2027-10-15' }),
      emp({ empNo: 'UAE-E003', outdoorWorker: true, loginUser: 'priya', name: 'Priya Nair', department: 'Operations', title: 'Logistics Coordinator', manager: 'UAE-E001', joinDate: '2023-06-12', contractStart: '2025-06-12', contractEnd: '2027-11-11', basic: 5000, housing: 1500, transport: 500, annualLeaveBalance: 24, iban: 'TRAINING-IBAN-0003', permitExpiry: '2026-11-11' }),
      emp({ empNo: 'UAE-E004', loginUser: 'tariq', name: 'Tariq Aziz', department: 'Sales', title: 'Sales Executive', manager: 'UAE-E001', joinDate: '2024-01-08', contractStart: '2024-01-08', contractEnd: '2026-01-07', status: 'Contract Expired', basic: 6000, housing: 2000, transport: 800, iban: 'TRAINING-IBAN-0004', permitExpiry: '2026-01-07' }),
      emp({ empNo: 'UAE-E005', loginUser: 'noor', name: 'Noor Khalid', department: 'HR', title: 'HR Officer (national)', category: 'national', joinDate: '2021-09-01', contractStart: '2024-09-01', contractEnd: '2027-08-31', basic: 15000, housing: 5000, transport: 1500, overtimeEligible: false, iban: 'TRAINING-IBAN-0005' }),
      emp({ empNo: 'UAE-E006', loginUser: 'daniel', name: 'Daniel Reyes', department: 'IT', title: 'Support Engineer (free-zone entity)', regime: 'free-zone', joinDate: '2024-05-05', contractStart: '2024-05-05', contractEnd: '2027-05-04', basic: 9000, housing: 3000, transport: 700, iban: 'TRAINING-IBAN-0006', permitExpiry: '2027-05-04' })
    ].map(addSeedDocs);
  }
  const num = (v) => typeof v === 'number' && isFinite(v);
  function validateEmployee(e, others, cfg) {
    const err = {}; const P = Engine.D.parse;
    if (!/^UAE-E\d{3,4}$/.test(e.empNo || '')) err.empNo = 'Format UAE-E### (e.g. UAE-E007)';
    else if ((others || []).some(o => o.empNo === e.empNo)) err.empNo = 'Employee number already exists';
    ['name', 'department', 'title'].forEach(k => { if (!e[k] || !String(e[k]).trim()) err[k] = 'Required'; });
    if (e.manager && !(others || []).some(o => o.empNo === e.manager)) err.manager = 'Manager must be an existing employee number';
    if (P(e.joinDate) === null) err.joinDate = 'Valid date required (YYYY-MM-DD)';
    if (P(e.contractStart) === null) err.contractStart = 'Valid date required';
    if (P(e.contractEnd) === null) err.contractEnd = 'Valid date required';
    else if (P(e.contractStart) !== null && P(e.contractEnd) <= P(e.contractStart)) err.contractEnd = 'Contract end must be after contract start';
    if (!err.joinDate && !err.contractEnd && P(e.joinDate) > P(e.contractEnd)) err.joinDate = 'Joining date is after contract end';
    if (!Number.isInteger(e.probationMonths) || e.probationMonths < 0 || e.probationMonths > 6) err.probationMonths = 'Probation 0–6 months (Art. 9(1))';
    if (!Number.isInteger(e.noticeDays) || e.noticeDays < 30 || e.noticeDays > 90) err.noticeDays = 'Notice 30–90 days (Art. 43(1))';
    if (!num(e.basic) || e.basic <= 0 || e.basic > 10000000) err.basic = 'Basic salary must be > 0 AED';
    ['housing', 'transport', 'otherFixed'].forEach(k => { if (!num(e[k]) || e[k] < 0 || e[k] > 10000000) err[k] = 'Amount must be ≥ 0'; });
    if (!REGIMES[e.regime]) err.regime = 'Invalid regime';
    if (!CATEGORIES[e.category]) err.category = 'Invalid category';
    if (!DAYS.includes(e.restDay)) err.restDay = 'Invalid rest day';
    if (!num(e.annualLeaveBalance) || e.annualLeaveBalance < 0) err.annualLeaveBalance = 'Balance must be ≥ 0';
    if (!/^TRAINING-IBAN-\d{4}$/.test(e.iban || '')) err.iban = 'Synthetic only: TRAINING-IBAN-#### (never enter real bank data)';
    else if ((others || []).some(o => o.iban === e.iban)) err.iban = 'Duplicate payment identifier';
    if (e.permitExpiry && P(e.permitExpiry) === null) err.permitExpiry = 'Valid date or empty';
    if (e.category === 'part-time') { const a = Number(e.annualContractHours), f = Number(e.fullTimeAnnualHours); if (!(a > 0)) err.annualContractHours = 'Annual contract hours are required for a part-time employee'; if (!(f > 0)) err.fullTimeAnnualHours = 'Full-time annual hours are required for a part-time employee'; if (a > 0 && f > 0 && a > f) err.annualContractHours = 'Cannot exceed the full-time annual hours'; }
    if (e.gpssaFirstInsuredDate && Engine.D.parse(e.gpssaFirstInsuredDate) === null) err.gpssaFirstInsuredDate = 'Valid date or empty';
    if ((e.gpssaFirstInsuredDate || (e.gpssaRegisteredSalary !== '' && e.gpssaRegisteredSalary !== undefined && e.gpssaRegisteredSalary !== null)) && e.category !== 'national') err.gpssaFirstInsuredDate = err.gpssaFirstInsuredDate || 'GPSSA applies to UAE nationals only';
    if (e.gpssaRegisteredSalary !== '' && e.gpssaRegisteredSalary !== undefined && e.gpssaRegisteredSalary !== null && !(Number(e.gpssaRegisteredSalary) > 0)) err.gpssaRegisteredSalary = 'Registered contribution salary must be greater than 0, or empty';
    if (e.skilledJob !== undefined && typeof e.skilledJob !== 'boolean') err.skilledJob = 'Skilled job must be yes or no';
    if (e.hoursCategory !== undefined && e.hoursCategory !== '' && Hours.HOURS_CATEGORIES[e.hoursCategory] === undefined) err.hoursCategory = 'Choose a working-hours category';
    if (e.outdoorWorker !== undefined && typeof e.outdoorWorker !== 'boolean') err.outdoorWorker = 'Outdoor worker must be yes or no';
    const n = normalizeEmployeeDocs(e);
    if (n.emiratesId) { const m = eidError(n.emiratesId); if (m) err.emiratesId = m; else if (eidDigits(n.emiratesId).slice(3, 7) !== '0000') err.emiratesId = 'Training only: the second block must be 0000 (never enter a real Emirates ID) — use "Generate training ID"'; else if ((others || []).some(o => o.emiratesId && eidDigits(o.emiratesId) === eidDigits(n.emiratesId))) err.emiratesId = 'This Emirates ID is already used by another employee'; }
    if (n.passportNo) { if (!/^TRN[A-Z0-9]{3,6}$/.test(n.passportNo)) err.passportNo = 'Training only: TRN + 3–6 letters/digits, e.g. TRN100101 (never enter a real passport number)'; else if ((others || []).some(o => (o.passportNo || '').toUpperCase() === n.passportNo)) err.passportNo = 'This passport number is already used by another employee'; }
    if (n.visaNo) { if (!/^REG-[A-Z0-9\/-]{1,15}$/.test(n.visaNo)) err.visaNo = 'Training only: REG- + up to 15 letters/digits, e.g. REG-V-1001 (never enter a real visa/UID number)'; else if ((others || []).some(o => (o.visaNo || '').toUpperCase() === n.visaNo)) err.visaNo = 'This visa number is already used by another employee'; }
    if (n.labourCardNo && !/^REG-[A-Z0-9\/-]{1,15}$/.test(n.labourCardNo)) err.labourCardNo = 'Training only: REG- + up to 15 letters/digits, e.g. REG-WP-1001 (never enter a real permit number)';
    [['emiratesId', 'emiratesIdExpiry'], ['passportNo', 'passportExpiry'], ['visaNo', 'visaExpiry']].forEach(function (pr) {
      if (n[pr[1]] && P(n[pr[1]]) === null) err[pr[1]] = 'Valid date or empty';
      else if (n[pr[0]] && !n[pr[1]] && !err[pr[0]]) err[pr[1]] = 'Expiry date required when a number is entered';
      else if (!n[pr[0]] && n[pr[1]]) err[pr[0]] = 'Number required when an expiry date is entered'; });
    if (e.loginUser) { if (!/^[A-Za-z0-9._-]{3,32}$/.test(e.loginUser)) err.loginUser = 'Login username: 3–32 letters, digits, . _ -'; else if ((others || []).some(o => (o.loginUser || '').toLowerCase() === e.loginUser.toLowerCase())) err.loginUser = 'Another employee is already linked to this login'; }
    return err;
  }

  /* ---- Identity & permit documents (Step 1). TRAINING: use fictional numbers only; masked on screen. ----
   * Emirates ID format 784-NNNN-NNNNNNN-C: STRUCTURE confirmed by an Emirates Identity Authority official quoted in Gulf News (15 digits;
   * 784 = UAE code; the 4-digit block may or may not match the birth year, so it is not checked; random 7 digits; a verification digit).
   * The LUHN algorithm for that last digit is from SECONDARY sources only (Microsoft Purview / Trellix pattern definitions, open-source
   * validators); the ICP technical specification was NOT retrieved. Passport / visa / work-permit number formats are deliberately lenient
   * (no official specification retrieved). */
  const DOC_TYPES = {
    emiratesId: { label: 'Emirates ID', numField: 'emiratesId', expField: 'emiratesIdExpiry', code: 'EID' },
    passport: { label: 'Passport', numField: 'passportNo', expField: 'passportExpiry', code: 'PASSPORT' },
    visa: { label: 'Residence visa', numField: 'visaNo', expField: 'visaExpiry', code: 'VISA' },
    workPermit: { label: 'Work permit (labour card)', numField: 'labourCardNo', expField: 'permitExpiry', code: 'PERMIT' }
  };
  const luhnValid = (digits) => { if (!/^\d+$/.test(digits)) return false; let sum = 0, dbl = false;
    for (let i = digits.length - 1; i >= 0; i--) { let d = digits.charCodeAt(i) - 48; if (dbl) { d *= 2; if (d > 9) d -= 9; } sum += d; dbl = !dbl; } return sum % 10 === 0; };
  const luhnCheckDigit = (body) => { for (let c = 0; c <= 9; c++) if (luhnValid(body + c)) return c; return null; };
  const eidDigits = (v) => String(v || '').replace(/-/g, '');
  const formatEid = (v) => { const d = eidDigits(v); return /^\d{15}$/.test(d) ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7, 14) + '-' + d.slice(14) : String(v || ''); };
  /* Returns an error message or null. Dashes, if present, must be in the 784-NNNN-NNNNNNN-C positions. */
  function eidError(v) {
    const s = String(v || '').trim(); if (!s) return null;
    if (s.indexOf('-') >= 0 && !/^\d{3}-\d{4}-\d{7}-\d$/.test(s)) return 'Dashes must follow 784-NNNN-NNNNNNN-C';
    const d = eidDigits(s);
    if (!/^\d{15}$/.test(d)) return 'Emirates ID must have exactly 15 digits';
    if (d.slice(0, 3) !== '784') return 'Emirates ID must start with 784';
    if (!luhnValid(d)) return 'Check digit is wrong (Luhn) — use "Generate training ID" for a valid fictional number';
    return null;
  }
  const maskEid = (v) => { const d = eidDigits(v); return /^\d{15}$/.test(d) ? '784-****-****' + d.slice(11, 14) + '-' + d.slice(14) : (v ? '(invalid)' : '—'); };
  /* Fictional number: 784 + block 0000 (training marker)  + 7-digit sequence + Luhn check digit. */
  function makeTrainingEid(block, seq) { /* block argument kept for compatibility; the training block is always 0000 */
    const b = '0000', q = String(seq).padStart(7, '0').slice(-7); const body = '784' + b + q;
    return formatEid(body + luhnCheckDigit(body));
  }
  const maskText = (v) => { const s = String(v || ''); return s.length <= 3 ? (s ? '***' : '—') : s.slice(0, 1) + '***' + s.slice(-2); };
  function normalizeEmployeeDocs(e) {
    const o = Object.assign({}, e); const t = (v) => (v === undefined || v === null) ? '' : String(v).trim();
    o.emiratesId = formatEid(t(o.emiratesId)); o.passportNo = t(o.passportNo).toUpperCase(); o.visaNo = t(o.visaNo).toUpperCase(); o.labourCardNo = t(o.labourCardNo).toUpperCase();
    ['emiratesIdExpiry', 'passportExpiry', 'visaExpiry', 'permitExpiry'].forEach(k => { o[k] = t(o[k]); }); return o;
  }
  /* Which documents are expected for an employee. Nationals: Emirates ID only. Others: all four (training policy, not a statutory list). */
  function requiredDocs(e) { return e.category === 'national' ? ['emiratesId'] : ['emiratesId', 'passport', 'visa', 'workPermit']; }
  function documentChecks(e, asOfIso) {
    const req = requiredDocs(e);
    return Object.keys(DOC_TYPES).map(k => { const T = DOC_TYPES[k], exp = e[T.expField] || '', num = e[T.numField] || '';
      const required = req.includes(k); let st;
      if (!exp) st = required ? { code: 'MISSING', label: 'missing' } : { code: 'NA', label: 'not required' }; else st = documentStatus(exp, asOfIso);
      return { type: k, label: T.label, required, number: k === 'emiratesId' ? maskEid(num) : maskText(num), expiry: exp, status: st, code: T.code }; });
  }
  const SEVERITY = { EXPIRED: 4, MISSING: 3, EXPIRING: 2, INVALID: 2, VALID: 0, NA: 0 };
  function documentSummary(e, asOfIso) {
    const checks = documentChecks(e, asOfIso).filter(c => c.required || c.expiry);
    let worst = { code: 'VALID', label: 'all valid' }, n = 0;
    checks.forEach(c => { if (SEVERITY[c.status.code] > 0) n++; if (SEVERITY[c.status.code] > SEVERITY[worst.code]) worst = c.status; });
    return { worst, issues: n, checks };
  }
  function documentCompliance(emps, asOfIso) {
    const rows = []; const tot = { employees: emps.length, expired: 0, expiring: 0, missing: 0, valid: 0 };
    emps.forEach(e => documentChecks(e, asOfIso).forEach(c => { if (!c.required && !c.expiry) return;
      if (c.status.code === 'EXPIRED') tot.expired++; else if (c.status.code === 'EXPIRING') tot.expiring++; else if (c.status.code === 'MISSING') tot.missing++; else tot.valid++;
      if (['EXPIRED', 'EXPIRING', 'MISSING', 'INVALID'].includes(c.status.code)) rows.push({ empNo: e.empNo, name: e.name, doc: c.label, status: c.status, expiry: c.expiry }); }));
    rows.sort((a, b) => SEVERITY[b.status.code] - SEVERITY[a.status.code] || a.empNo.localeCompare(b.empNo)); return { totals: tot, rows };
  }
  /* Components are kept SEPARATE on purpose: gross, basic (gratuity/OT base) and WPS salary are not interchangeable. */
  function salaryView(e) {
    const gross = e.basic + e.housing + e.transport + e.otherFixed;
    return { grossAed: gross, basicAed: e.basic, gratuityBase: 'basic', overtimeBase: 'basic', wpsSalary: 'Not defined — WPS salary definition unverified (see rule UAE-WPS-SIF)' };
  }
  /* supported = payroll, overtime, leave and notice logic apply; gratuity = the Art. 51(2) gratuity engine applies.
   * Decree-Law 33/2021 Art. 3 covers every worker in the private sector (nationals are not excluded); Art. 51(1) sends a
   * national's end-of-service benefit to the pension and social security legislation, so nationals get no Art. 51(2) gratuity. */
  function engineSupport(e) {
    if (e.regime !== 'mainland-private') return { supported: false, gratuity: false, reason: 'Regime "' + e.regime + '" has no verified rule set' };
    if (e.category === 'national') return { supported: true, gratuity: false, reason: 'UAE national: payroll, leave and notice apply (Art. 3); end-of-service benefit is under pension law (Art. 51(1)), so no gratuity is computed' };
    if (e.category !== 'foreign-full-time') return { supported: false, gratuity: false, reason: 'Work pattern follows Implementing Regulation (Art. 52)' };
    return { supported: true, gratuity: true, reason: 'Gratuity/overtime engine applies (rules still Needs Review)' };
  }
  function documentStatus(dateIso, asOfIso) {
    if (!dateIso) return { code: 'NA', label: 'n/a' };
    const d = Engine.D.parse(dateIso), a = Engine.D.parse(asOfIso); if (d === null || a === null) return { code: 'INVALID', label: 'invalid date' };
    const days = Math.round((d - a) / 86400000);
    if (days < 0) return { code: 'EXPIRED', label: 'expired ' + (-days) + ' d ago', days };
    if (days <= 60) return { code: 'EXPIRING', label: 'expires in ' + days + ' d', days };
    return { code: 'VALID', label: 'valid (' + days + ' d)', days };
  }
  const api = { REGIMES, CATEGORIES, DAYS, defaultConfig, validateConfig, seedEmployees, validateEmployee, salaryView, engineSupport, documentStatus,
    Pension, DOC_TYPES, luhnValid, luhnCheckDigit, eidError, formatEid, maskEid, maskText, makeTrainingEid, normalizeEmployeeDocs, requiredDocs, documentChecks, documentSummary, documentCompliance };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.UaeModel = api;
})(typeof self !== 'undefined' ? self : this);
