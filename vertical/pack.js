// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const all = [0, 1, 2, 3, 4, 5, 6];
  return {
    id: 'cafe', family: true,
    product: { name: 'CafeDetail', mark: 'C', tagline: 'Coffee and quick service' },
    theme: { accent: '#e0a458', accentDark: '#96601a', accentInk: '#2a1800', bg: '#1b1513', panel: '#251c19', panel2: '#302521', line: '#44352f', brand: '#1f1714' },
    vocab: { person: 'Team member', people: 'Team', shift: 'Shift', position: 'Station', positions: 'Stations', title: 'CAFE SCHEDULE', lead: 'Cafe manager' },
    weekStart: 1, startHour: 4, lengths: [4, 5, 6, 8], defaultLength: 6, maxLanes: 12,
    pay: true, minors: true,
    positions: [{ id: 'lead', name: 'Shift lead' }, { id: 'bar', name: 'Bar' }, { id: 'register', name: 'Register' }, { id: 'kitchen', name: 'Kitchen' }],
    certs: [{ id: 'food', name: 'Food handler card' }, { id: 'manager', name: 'Food protection manager' }], requiredCerts: ['food'],
    settings: [
      { key: 'closedDays', label: 'Closed on', type: 'days', def: [] },
      { key: 'maxWeeklyHours', label: 'Weekly hour limit', def: 40 },
      { key: 'overtimeAfter', label: 'Overtime after (hours a week)', def: 40 },
      { key: 'laborTarget', label: 'Labor target (% of sales)', def: 30 },
      { key: 'minRestHours', label: 'Rest between close and open (hours)', def: 10 },
      { key: 'minorLatest', label: 'Minors finish by', type: 'time', def: '19:00' },
      { key: 'minorMaxDay', label: 'Minors: hours a day', def: 8 },
      { key: 'minorMaxWeek', label: 'Minors: hours a week', def: 18 }
    ],
    coverage: [
      { label: 'Shift lead', min: 1, positions: ['lead'], from: '05:30', to: '18:00' },
      { label: 'Morning rush', min: 3, from: '07:00', to: '10:00' },
      { label: 'Bar', min: 1, positions: ['bar'], from: '06:00', to: '17:00' }
    ],
    sample: {
      organization: 'Sample Coffee House',
      people: [
        { name: 'Rosa Lindqvist', positions: ['lead', 'bar'], rate: 19, certs: { food: 300, manager: 500 } }, { name: 'Jamal Pruitt', positions: ['lead', 'bar'], rate: 18, certs: { food: 200 } },
        { name: 'Wren Abara', positions: ['bar', 'register'], rate: 15, certs: { food: 21 } }, { name: 'Milo Hatch', positions: ['bar', 'register'], rate: 15, certs: { food: 150 } },
        { name: 'Ines Calloway', positions: ['register', 'bar'], rate: 14, certs: { food: 90 } }, { name: 'Beck Tran', positions: ['kitchen', 'register'], rate: 15.5, certs: { food: 400 } },
        { name: 'Noor Vance', positions: ['lead', 'register'], rate: 17.5, certs: { food: 250 } }
      ],
      shifts: [].concat(
        [1, 2, 3, 4, 5].map(d => ['Rosa Lindqvist', d, '05:30', 6.5, 'lead']), [0, 6].map(d => ['Noor Vance', d, '05:30', 6.5, 'lead']),
        [1, 2, 3, 0, 6].map(d => ['Jamal Pruitt', d, '12:00', 6, 'lead']), [4, 5].map(d => ['Noor Vance', d, '12:00', 6, 'lead']),
        [1, 2, 3, 4, 5].map(d => ['Wren Abara', d, '06:00', 6, 'bar']), [0, 6].map(d => ['Ines Calloway', d, '06:00', 6, 'bar']),
        all.filter(d => d !== 3 && d !== 0).map(d => ['Milo Hatch', d, '12:00', 5, 'bar']), [[ 'Ines Calloway', 3, '12:00', 5, 'bar']],
        [1, 2, 3, 4, 5, 6].map(d => ['Beck Tran', d, '07:00', 5, 'kitchen']))
    }
  };
});
