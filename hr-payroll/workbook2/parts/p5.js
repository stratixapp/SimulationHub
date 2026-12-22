/* Part 5: Daily operations: leave. */
const U = 'AE-01'; const M = (S) => S.joinDate.slice(0, 7); const day = (S, n) => M(S) + '-' + String(n).padStart(2, '0');
const open = { do: async (A) => { const b = A.d.querySelector('[data-uae-action="run-back"]'); if (b && A.visible(b)) await A.click(b); }, say: null };
module.exports = [
{ id: '5.1', part: '5 Daily operations', title: 'Record an annual leave request', minutes: 15, role: 'you',
  explain: ['Leave is the most frequent request in any office. The employee asks, the manager or HR records it, and a different person approves. The software checks the rules for you: the balance, overlapping leave, the probation rule, the notice for long leave.', 'In the UAE a full-time employee earns 30 calendar days of annual leave a year (two days a month in the first year after the first six months). Public holidays inside the leave are counted according to the company policy; this lab counts calendar days.'],
  steps: [{ as: 'me' }, { ctx: U }, { go: 'uae-payroll' }, { click: '[data-tab="leave"]' }, { fill: { uae_lv_emp: 'UAE-E001', uae_lv_type: 'Annual leave', uae_lv_from: (S) => day(S, 16), uae_lv_to: (S) => day(S, 18) }, show: { uae_lv_emp: 'Layla Hassan (UAE-E001)', uae_lv_from: 'the 16th of the month in which Aisha joined', uae_lv_to: 'the 18th of the same month' } }, { click: '[data-uae-action="lv-request"]' }, { see: /Requested/, shows: 'the request in the list with status Requested and 3 days' }],
  verify: async (A, S) => { const l = (A.store('uae_leave') || []).find(x => x.empNo === 'UAE-E001' && x.type === 'annual'); if (!l) throw new Error('leave not saved: ' + JSON.stringify(A.last())); S.lvId = l.id; },
  result: 'A 3-day annual leave request for Layla is waiting for approval.', mistakes: ['Requesting more days than the balance (refused with the balance shown).', 'Overlapping an existing leave (refused with the clashing dates).'] },
{ id: '5.2', part: '5 Daily operations', title: 'Approve the leave (a different person)', minutes: 10, role: 'manager',
  explain: ['The person who recorded the request cannot approve it. Approval turns the days into a booking that payroll and the leave balance both see.'],
  steps: [{ as: 'manager' }, { go: 'uae-payroll' }, { click: '[data-tab="leave"]' }, { click: (S) => '[data-uae-action="lv-approve"][data-id="' + S.lvId + '"]', where: 'on the request of Layla' }, { click: '[data-uae-action="lv-confirm"]' }, { see: /Approved/, shows: 'status Approved' }],
  verify: async (A, S) => { const l = A.store('uae_leave').find(x => x.id === S.lvId); if (l.status !== 'Approved') throw new Error('status ' + l.status); },
  result: 'Layla\'s annual leave is Approved and her balance has gone down by three days.', mistakes: ['Trying to approve with the login that recorded it (refused).'] }
];
