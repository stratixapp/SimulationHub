/* Dot Ecosystem executive overview — pure metric computation (no DOM, no storage).
 * Every figure is derived from the data of THIS simulator workspace (seeded practice data plus whatever the user created).
 * Nothing here is a live company metric, and the UI says so on every card. */
(function (root) {
  'use strict';
  const DISCLAIMER = 'Practice data: figures are computed from the seeded and user-entered records of this training workspace. They are not live company metrics.';
  const COUNTRY = { IN: 'India', AE: 'United Arab Emirates' };
  const fmtAed = (fils) => (fils / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const count = (arr, f) => (arr || []).filter(f).length;
  const group = (list, key) => { const m = {}; (list || []).forEach((x) => { const k = (x[key] || 'Unassigned'); m[k] = (m[k] || 0) + 1; }); return Object.keys(m).sort().map((k) => ({ label: k, value: m[k] })); };

  function india(d) {
    const emps = (d.india && d.india.employees) || []; const active = count(emps, (e) => e.status === 'Active'); const sh = d.shared || {}; const att = d.india && d.india.attendance; const pay = d.india && d.india.payrollThisMonth;
    const items = [
      { id: 'workforce', label: 'Workforce size', value: String(emps.length), sub: emps.length ? active + ' active · ' + (emps.length - active) + ' inactive' : 'No employees in the India Employee Master yet', source: 'India Employee Master', href: 'employee' },
      { id: 'vacancies', label: 'Active vacancies', value: String(sh.vacanciesOpen || 0), sub: 'open openings in the recruitment pipeline', source: 'Job Vacancy module', href: 'vacancy' },
      { id: 'attendance', label: 'Attendance today', value: !att ? '—' : att.kind === 'ratio' ? att.present + ' / ' + att.total : att.kind === 'weekend' ? 'Weekend' : 'Holiday', sub: !att ? 'No active employees to mark yet' : att.kind === 'ratio' ? 'active employees present today' : 'company non-working day', source: 'Attendance module', href: 'attendance' },
      { id: 'payroll', label: 'Payroll status', value: pay ? pay.paid + ' paid / ' + pay.pending + ' pending' : 'Not started', sub: pay ? 'payroll records for this month' : 'No payroll records for this month', source: 'Payroll Processing', href: 'payroll' },
      { id: 'approvals', label: 'Pending approvals', value: String(d.india ? d.india.leavePending || 0 : 0), sub: 'leave requests awaiting a decision', source: 'Leave Management', href: 'leave' },
      { id: 'exceptions', label: 'Payroll exceptions', value: '—', sub: 'India exception handling arrives with the India payroll hardening phase', source: 'Not tracked yet', href: 'payroll' },
      { id: 'training', label: 'Training progress', value: (sh.phasesUnlocked || 0) + ' / ' + (sh.phasesTotal || 0), sub: 'workflow phases unlocked in the simulator', source: 'Simulator workflow', href: 'dashboard' }
    ];
    const attention = [{ label: 'Leave requests awaiting approval', count: d.india ? d.india.leavePending || 0 : 0, href: 'leave' }];
    const secondary = pay ? { kind: 'donut', title: 'Payroll records this month', data: [{ label: 'Paid', value: pay.paid }, { label: 'Pending', value: pay.pending }] } : { kind: 'empty', title: 'Payroll records this month', text: 'Process payroll to see the split between paid and pending records.' };
    return { items, attention, charts: { workforce: group(emps, 'department'), secondary } };
  }

  function uae(d) {
    const u = d.uae || {}; const emps = u.employees || []; const runs = (u.runs || []).slice().sort((a, b) => a.period.localeCompare(b.period) || a.id.localeCompare(b.id)); const latest = runs[runs.length - 1]; const sh = d.shared || {};
    const comps = []; Object.keys(u.components || {}).forEach((k) => (u.components[k] || []).forEach((c) => comps.push(c))); const leave = u.leave || [], exits = u.exits || [], wps = u.wps || [];
    const pendingComp = count(comps, (c) => c.status === 'Pending Approval'), pendingLeave = count(leave, (l) => l.status === 'Requested');
    const pendingRuns = count(runs, (r) => !r.closed && (r.status === 'Manager Approval' || r.status === 'Payroll Approval')), pendingExits = count(exits, (x) => x.status === 'Pending Approval');
    const pending = pendingComp + pendingLeave + pendingRuns + pendingExits;
    const open = (list) => count(list, (x) => x.severity === 'blocking' && x.status === 'Open');
    const active = runs.filter((r) => !r.closed); const exRun = active.length ? active[active.length - 1] : null; const runEx = exRun ? open(exRun.exceptions) : 0; const exitEx = exits.reduce((a, x) => a + (x.worksheet && ['Draft', 'Calculated'].includes(x.status) ? open(x.worksheet.exceptions) : 0), 0);
    const ms = [['Salary component approved', count(comps, (c) => c.status === 'Approved') > 0], ['Leave request approved', count(leave, (l) => l.status === 'Approved') > 0], ['Payroll run created', runs.length > 0], ['Payroll run payroll-approved', count(runs, (r) => r.approvals && r.approvals.payroll) > 0], ['WPS batch simulated-accepted', count(wps, (w) => w.status === 'Simulated accepted') > 0], ['Payslips generated', count(runs, (r) => r.payslips && r.payslips.length) > 0], ['Exit case closed', count(exits, (x) => x.status === 'Closed') > 0]];
    const done = ms.filter((m) => m[1]).length; const activeEmps = count(emps, (e) => e.status === 'Active' || e.status === 'Exiting');
    const items = [
      { id: 'workforce', label: 'Workforce size', value: String(emps.length), sub: activeEmps + ' active / exiting · ' + (emps.length - activeEmps) + ' other' + (u.seeded ? ' · seeded practice records' : ''), source: 'UAE Employee Master', href: 'uae-payroll' },
      { id: 'vacancies', label: 'Active vacancies', value: String(sh.vacanciesOpen || 0), sub: 'shared recruitment pipeline (not UAE-specific yet)', source: 'Job Vacancy module', href: 'vacancy' },
      { id: 'attendance', label: 'Attendance today', value: '—', sub: 'UAE attendance is not part of the lab yet', source: 'Not tracked yet', href: 'attendance' },
      { id: 'payroll', label: 'Payroll status', value: u.runsElsewhere ? 'Not this company' : latest ? latest.status + (latest.closed ? ' (closed)' : '') : 'No run yet', sub: u.runsElsewhere ? 'UAE Payroll Lab runs belong to ' + u.runsElsewhere : latest ? latest.period + ' · latest UAE run ' + latest.id : 'Create a run in UAE Payroll Lab → Payroll Runs', source: 'UAE Payroll Runs', href: 'uae-payroll' },
      { id: 'approvals', label: 'Pending approvals', value: String(pending), sub: pendingComp + ' components · ' + pendingLeave + ' leave · ' + pendingRuns + ' runs · ' + pendingExits + ' exits', source: 'UAE Salary Structure, Leave, Runs, Exit', href: 'uae-payroll' },
      { id: 'exceptions', label: 'Payroll exceptions', value: String(runEx + exitEx), sub: 'open blocking exceptions (' + runEx + ' in the active run, ' + exitEx + ' in exit cases)', source: 'UAE Exception Centre', href: 'uae-payroll' },
      { id: 'training', label: 'Training progress', value: done + ' / ' + ms.length, sub: 'UAE lab milestones completed by your actions', source: 'UAE Payroll Lab activity', href: 'uae-payroll' }
    ];
    const attention = [{ label: 'Salary components awaiting approval', count: pendingComp, href: 'uae-payroll' }, { label: 'Leave requests awaiting a decision', count: pendingLeave, href: 'uae-payroll' }, { label: 'Payroll runs awaiting approval', count: pendingRuns, href: 'uae-payroll' }, { label: 'Exit settlements awaiting approval', count: pendingExits, href: 'uae-payroll' }, { label: 'Open blocking payroll exceptions', count: runEx + exitEx, href: 'uae-payroll' }];
    const dept = latest && latest.reconciliation && latest.reconciliation.byDepartment; const secondary = dept ? { kind: 'bars', title: 'Net pay by department — ' + latest.id + ' (AED)', data: Object.keys(dept).sort().map((k) => ({ label: k, value: dept[k].netFils, text: fmtAed(dept[k].netFils) })) } : { kind: 'empty', title: 'Net pay by department', text: 'Reconcile a UAE payroll run to see net pay by department.' };
    return { items, attention, milestones: ms.map((m) => ({ label: m[0], done: m[1] })), charts: { workforce: group(emps, 'department'), secondary } };
  }

  function compute(d) { const country = d.country === 'AE' ? 'AE' : 'IN'; const r = country === 'AE' ? uae(d) : india(d); return Object.assign({ country, countryName: COUNTRY[country], disclaimer: DISCLAIMER, practice: true }, r); }
  const api = { compute, DISCLAIMER, COUNTRY };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OverviewMetrics = api;
})(typeof self !== 'undefined' ? self : this);
