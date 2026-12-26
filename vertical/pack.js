// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const wk = [1, 2, 3, 4, 5];
  return {
    id: 'small-business', family: true,
    product: { name: 'ShiftDetail', mark: 'S', tagline: 'Small business' },
    theme: { accent: '#ff7a3c', accentDark: '#c2430c', accentInk: '#2b0e00' },
    vocab: { person: 'Employee', people: 'Employees', shift: 'Shift', position: 'Position', title: 'STAFF SCHEDULE', lead: 'Manager' },
    weekStart: 1, startHour: 6, lengths: [4, 6, 8, 10], defaultLength: 8, maxLanes: 12,
    pay: true, minors: true,
    positions: [{ id: 'manager', name: 'Manager' }, { id: 'lead', name: 'Shift lead' }, { id: 'associate', name: 'Associate' }, { id: 'driver', name: 'Driver', requires: ['license'] }],
    certs: [{ id: 'license', name: "Driver's license" }],
    settings: [
      { key: 'closedDays', label: 'Closed on', type: 'days', def: [0] },
      { key: 'maxWeeklyHours', label: 'Weekly hour limit', def: 40 },
      { key: 'overtimeAfter', label: 'Overtime after (hours a week)', def: 40 },
      { key: 'laborBudget', label: 'Weekly labor budget ($)', def: 3500 },
      { key: 'minRestHours', label: 'Rest between days (hours)', def: 10 },
      { key: 'minorLatest', label: 'Minors finish by', type: 'time', def: '19:00' },
      { key: 'minorMaxDay', label: 'Minors: hours a day', def: 8 },
      { key: 'minorMaxWeek', label: 'Minors: hours a week', def: 18 }
    ],
    coverage: [
      { label: 'Someone in charge', min: 1, positions: ['manager', 'lead'], from: '09:00', to: '18:00' },
      { label: 'On the floor', min: 2, from: '10:00', to: '18:00' }
    ],
    sample: {
      organization: 'Sample Hardware Co.',
      people: [
        { name: 'Dana Whitlock', positions: ['manager'], rate: 27 }, { name: 'Theo Marsh', positions: ['lead'], rate: 21 },
        { name: 'Priya Nair', positions: ['associate', 'lead'], rate: 18 }, { name: 'Lou Ortega', positions: ['driver', 'associate'], rate: 19, certs: { license: 40 } },
        { name: 'Sam Okafor', positions: ['associate'], rate: 14, minor: true }
      ],
      shifts: [].concat(...wk.map(d => [['Dana Whitlock', d, '09:00', 8, 'manager'], ['Lou Ortega', d, '08:00', 6, d === 3 ? 'driver' : 'associate']]),
        [1, 2, 4, 6].map(d => ['Theo Marsh', d, '10:00', 8, 'lead']), [3, 5, 6].map(d => ['Priya Nair', d, '10:00', 8, d === 6 ? 'associate' : 'lead']), [['Priya Nair', 1, '14:00', 4, 'associate'], ['Sam Okafor', 6, '09:00', 6, 'associate'], ['Theo Marsh', 5, '17:00', 1, 'lead']])
    }
  };
});
