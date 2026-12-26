// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const all = [0, 1, 2, 3, 4, 5, 6], stay = (who, cabin, off) => all.filter(d => d !== off).map(d => [who, d, '07:00', 24, 'counselor', cabin]);
  return {
    id: 'camp', family: true,
    product: { name: 'CampDetail', mark: 'C', tagline: 'Day and overnight camps' },
    theme: { accent: '#f2b03d', accentDark: '#8f5c00', accentInk: '#2a1a00', bg: '#13201a', panel: '#192a22', panel2: '#21372c', line: '#30503f', brand: '#15251d' },
    vocab: { person: 'Staff member', people: 'Camp staff', shift: 'Duty', position: 'Role', positions: 'Roles', certs: 'Certifications', title: 'CAMP STAFF SCHEDULE', lead: 'Camp director' },
    weekStart: 0, startHour: 7, lengths: [2, 4, 8, 24], defaultLength: 24, maxLanes: 20,
    positions: [{ id: 'counselor', name: 'Counselor' }, { id: 'lifeguard', name: 'Lifeguard', requires: ['lifeguard'], inRatio: false }, { id: 'activity', name: 'Activity lead', inRatio: false }, { id: 'health', name: 'Health lead', requires: ['firstaid'], inRatio: false }],
    certs: [{ id: 'background', name: 'Background check' }, { id: 'firstaid', name: 'First aid and CPR' }, { id: 'lifeguard', name: 'Lifeguard' }], requiredCerts: ['background'],
    areas: { label: 'Cabin', plural: 'Cabins', daily: true, blank: { count: 0, ratio: 8 }, help: 'For a day camp, name these groups instead of cabins and change the supervised hours in Rules.',
      fields: [{ key: 'count', label: 'Campers' }, { key: 'ratio', label: 'Campers per counselor' }],
      defaults: [{ id: 'birch', name: 'Birch', count: 8, ratio: 8 }, { id: 'cedar', name: 'Cedar', count: 10, ratio: 10 }, { id: 'maple', name: 'Maple', count: 10, ratio: 10 }] },
    ratio: { minPerArea: 1, staffWord: 'counselors', board: 'Cabin board' },
    rulesNote: 'Ratios are examples and vary by camper age, state and accreditation. Equal start and end times mean supervised around the clock.',
    settings: [{ key: 'openFrom', label: 'Campers supervised from', type: 'time', def: '07:00' }, { key: 'openTo', label: 'Campers supervised until', type: 'time', def: '07:00' }, { key: 'minDaysOff', label: 'Days off each week', def: 1 }, { key: 'maxWeeklyHours', label: 'Weekly hour limit (0 for none)', def: 0 }],
    coverage: [{ label: 'Waterfront lifeguards', min: 2, positions: ['lifeguard'], from: '13:00', to: '17:00' }, { label: 'Health lead', min: 1, positions: ['health'], from: '08:00', to: '20:00' }],
    sample: {
      organization: 'Sample Lake Camp',
      people: [
        { name: 'Skye Holloway', positions: ['counselor'], certs: { background: 300, firstaid: 200 } }, { name: 'Rafi Benoit', positions: ['counselor'], certs: { background: 300 } },
        { name: 'Cleo Marchetti', positions: ['counselor'], certs: { background: 300, firstaid: 45 } }, { name: 'Dov Ellery', positions: ['counselor'], certs: { background: 300 } },
        { name: 'Anya Fairbanks', positions: ['counselor'], certs: { background: 300 } }, { name: 'Gus Tillman', positions: ['counselor'], certs: { background: 300, firstaid: 100 } },
        { name: 'Lani Brooks', positions: ['lifeguard'], certs: { background: 300, lifeguard: 150, firstaid: 150 } }, { name: 'Perry Voss', positions: ['lifeguard'], certs: { background: 300, lifeguard: 90, firstaid: 90 } },
        { name: 'Zara Nolan', positions: ['lifeguard', 'activity'], certs: { background: 300, lifeguard: 210, firstaid: 210 } }, { name: 'Harriet Cole', positions: ['health'], certs: { background: 300, firstaid: 365 } }, { name: 'Ben Achterberg', positions: ['health', 'activity'], certs: { background: 300, firstaid: 365 } }
      ],
      shifts: [].concat(stay('Skye Holloway', 'birch', 1), stay('Rafi Benoit', 'birch', 2), stay('Cleo Marchetti', 'cedar', 3), stay('Dov Ellery', 'cedar', 4), stay('Anya Fairbanks', 'maple', null), stay('Gus Tillman', 'maple', null),
        all.filter(d => d !== 2).map(d => ['Lani Brooks', d, '13:00', 4, 'lifeguard']), all.filter(d => d !== 5).map(d => ['Perry Voss', d, '13:00', 4, 'lifeguard']), [2, 5].map(d => ['Zara Nolan', d, '13:00', 4, 'lifeguard']),
        all.filter(d => d !== 6).map(d => ['Harriet Cole', d, '08:00', 12, 'health']), [['Ben Achterberg', 6, '08:00', 12, 'health']])
    }
  };
});
