// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const wk = [1, 2, 3, 4, 5], run = (who, at, pos, st, job, skip) => wk.filter(d => d !== skip).map(d => [who, d, at, 8, pos, st, { job }]);
  return {
    id: 'shop-floor', family: true,
    product: { name: 'ShopDetail', mark: 'S', tagline: 'Machine and fab shops' },
    theme: { accent: '#4fb3e8', accentDark: '#0f6796', accentInk: '#00202f', bg: '#12191f', panel: '#19232b', panel2: '#212e38', line: '#31434f', brand: '#141d24' },
    vocab: { person: 'Operator', people: 'Shop crew', shift: 'Shift', position: 'Role', positions: 'Roles', certs: 'Machine qualifications', title: 'SHOP FLOOR SCHEDULE', lead: 'Shop supervisor' },
    weekStart: 1, startHour: 6, lengths: [4, 8, 10, 12], defaultLength: 8, maxLanes: 16, pay: true,
    positions: [{ id: 'operator', name: 'Operator' }, { id: 'setup', name: 'Setup' }, { id: 'lead', name: 'Shift lead' }, { id: 'maintenance', name: 'Maintenance', inRatio: false }],
    certs: [{ id: 'mill', name: 'CNC mill' }, { id: 'lathe', name: 'CNC lathe' }, { id: 'brake', name: 'Press brake' }, { id: 'weld', name: 'Welding' }, { id: 'forklift', name: 'Forklift' }],
    areas: { label: 'Station', plural: 'Stations', daily: true, blank: { count: 1, requires: [] }, help: 'Operators needed applies to the running hours in Rules. Set a day to 0 when a station is down.',
      fields: [{ key: 'count', label: 'Operators needed' }, { key: 'requires', label: 'Qualification', type: 'cert' }],
      defaults: [{ id: 'mill1', name: 'Mill 1', count: 1, requires: ['mill'] }, { id: 'lathe1', name: 'Lathe 1', count: 1, requires: ['lathe'] }, { id: 'brake1', name: 'Press brake', count: 0, requires: ['brake'] }, { id: 'weld1', name: 'Weld bay', count: 0, requires: ['weld'] }] },
    ratio: { minPerArea: 1, staffWord: 'operators', board: 'Station board' },
    shiftFields: [{ key: 'job', label: 'Job number', publish: true, card: true }, { key: 'handoff', label: 'Handoff note', publish: true }],
    settings: [
      { key: 'openFrom', label: 'Stations run from', type: 'time', def: '06:00' }, { key: 'openTo', label: 'Stations run until', type: 'time', def: '22:00' }, { key: 'closedDays', label: 'Closed on', type: 'days', def: [0, 6] },
      { key: 'maxWeeklyHours', label: 'Weekly hour limit', def: 48 }, { key: 'overtimeAfter', label: 'Overtime after (hours a week)', def: 40 }, { key: 'minRestHours', label: 'Rest between shifts (hours)', def: 10 }
    ],
    coverage: [{ label: 'Shift lead', min: 1, positions: ['lead'], from: '06:00', to: '22:00' }],
    sample: {
      organization: 'Sample Machine Works',
      people: [
        { name: 'Gwen Stavros', positions: ['lead', 'operator'], rate: 34, certs: { mill: '', lathe: '', brake: 300 } }, { name: 'Tomas Reyes', positions: ['lead', 'setup'], rate: 33, certs: { mill: '', lathe: '', weld: 200 } },
        { name: 'Ike Barlow', positions: ['operator'], rate: 26, certs: { mill: 400, forklift: 120 } }, { name: 'Nadia Petrov', positions: ['operator'], rate: 27, certs: { lathe: 400, mill: 90 } },
        { name: 'Cal Winslow', positions: ['operator'], rate: 25, certs: { mill: 30 } }, { name: 'Shay Dubois', positions: ['operator'], rate: 25.5, certs: { lathe: 365, brake: 365 } }, { name: 'Moe Fischer', positions: ['operator'], rate: 28, certs: { weld: -5 } }
      ],
      shifts: [].concat(run('Gwen Stavros', '06:00', 'lead', 'brake1', 'J-1042'), run('Tomas Reyes', '14:00', 'lead', null, ''), run('Ike Barlow', '06:00', 'operator', 'mill1', 'J-1038'), run('Nadia Petrov', '06:00', 'operator', 'lathe1', 'J-1040'),
        run('Cal Winslow', '14:00', 'operator', 'mill1', 'J-1038'), run('Shay Dubois', '14:00', 'operator', 'lathe1', 'J-1040', 3), [['Moe Fischer', 2, '06:00', 8, 'operator', 'weld1', { job: 'J-1044' }]])
    }
  };
});
