// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const crew = { A: ['Hale Brannigan', 'Mika Sorrel', 'Deon Pratt', 'Ivy Castellan'], B: ['Ruth Kessler', 'Omar Finch', 'Tate Lowry', 'Sage Whitcomb'], C: ['Nell Garrity', 'Cruz Ambrose', 'Bryn Oakes', 'Felix Yoon'] };
  const role = ['officer', 'driver', 'firefighter', 'medic'], rig = ['engine1', 'engine1', 'engine1', 'medic1'];
  const certs = i => [{ ff1: '', ff2: '', officer: '', emt: 500 }, { ff1: '', evoc: 420, emt: 380 }, { ff1: '', emt: 260 }, { ff1: '', emt: 610, medic: 365 }][i];
  return {
    id: 'fire-ems', family: true,
    product: { name: 'FireDetail', mark: 'F', tagline: 'Fire and EMS' },
    theme: { accent: '#ff5447', accentDark: '#b3201a', accentInk: '#2c0300', bg: '#141821', panel: '#1b202c', panel2: '#242b3a', line: '#343d50', brand: '#171c27' },
    vocab: { person: 'Member', people: 'Members', shift: 'Shift', position: 'Seat', positions: 'Seats', certs: 'Certifications', title: 'DUTY ROSTER', lead: 'Chief' },
    weekStart: 0, startHour: 7, lengths: [10, 12, 14, 24], defaultLength: 24, maxLanes: 16,
    groups: { label: 'Platoon', list: [{ id: 'A', name: 'A shift' }, { id: 'B', name: 'B shift' }, { id: 'C', name: 'C shift' }] },
    positions: [{ id: 'officer', name: 'Officer', requires: ['ff1', 'officer'] }, { id: 'driver', name: 'Driver/operator', requires: ['evoc'] }, { id: 'firefighter', name: 'Firefighter', requires: ['ff1'] }, { id: 'medic', name: 'Paramedic', requires: ['medic'] }, { id: 'emt', name: 'EMT', requires: ['emt'] }],
    certs: [{ id: 'ff1', name: 'Firefighter I' }, { id: 'ff2', name: 'Firefighter II' }, { id: 'officer', name: 'Fire Officer I' }, { id: 'evoc', name: 'Emergency vehicle operator' }, { id: 'emt', name: 'EMT' }, { id: 'medic', name: 'Paramedic' }],
    areas: { label: 'Apparatus', plural: 'Apparatus', defaults: [{ id: 'engine1', name: 'Engine 1' }, { id: 'medic1', name: 'Medic 1' }] },
    rulesNote: 'Minimum crew and certification rules are examples. Set them to your department policy, state rules and labor agreement.',
    settings: [{ key: 'maxWeeklyHours', label: 'Weekly hour limit', def: 72 }, { key: 'maxConsecutiveHours', label: 'Most hours in a row', def: 48 }, { key: 'minRestHours', label: 'Rest between shifts (hours)', def: 10 }],
    coverage: [
      { label: 'Minimum crew', min: 4, from: '07:00', to: '07:00' }, { label: 'Officer', min: 1, positions: ['officer'], from: '07:00', to: '07:00' },
      { label: 'Driver/operator', min: 1, positions: ['driver'], from: '07:00', to: '07:00' }, { label: 'EMT or higher', min: 2, cert: 'emt', from: '07:00', to: '07:00' }
    ],
    sample: {
      organization: 'Sample Fire District',
      people: [].concat(...Object.keys(crew).map(g => crew[g].map((name, i) => ({ name, group: g, positions: [role[i]].concat(i === 0 ? ['firefighter'] : i === 3 ? ['emt', 'firefighter'] : []), certs: name === 'Cruz Ambrose' ? { ff1: '', evoc: -20, emt: 380 } : certs(i) })))),
      shifts: [].concat(...['A', 'B', 'C', 'A', 'B', 'C', 'A'].map((g, d) => crew[g].map((n, i) => [n, d, '07:00', 24, role[i], rig[i]]))).filter(s => !(s[0] === 'Tate Lowry' && s[1] === 4))
    }
  };
});
