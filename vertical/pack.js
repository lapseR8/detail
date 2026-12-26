// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const wk = [1, 2, 3, 4, 5], day = (who, at, hrs, pos, room, skip) => wk.filter(d => d !== skip).map(d => [who, d, at, hrs, pos, room]);
  return {
    id: 'childcare', family: true,
    product: { name: 'CareDetail', mark: 'C', tagline: 'Childcare centers' },
    theme: { accent: '#5cc8a7', accentDark: '#12775a', accentInk: '#00251a', bg: '#10201f', panel: '#162a29', panel2: '#1d3634', line: '#2b4a47', brand: '#122423' },
    vocab: { person: 'Staff member', people: 'Staff', shift: 'Shift', position: 'Role', positions: 'Roles', certs: 'Clearances and training', title: 'CLASSROOM SCHEDULE', lead: 'Center director' },
    weekStart: 1, startHour: 6, lengths: [4, 5, 6, 8], defaultLength: 6, maxLanes: 16, pay: true,
    positions: [{ id: 'lead', name: 'Lead teacher', requires: ['leadq'] }, { id: 'assistant', name: 'Assistant' }, { id: 'float', name: 'Floater' }, { id: 'office', name: 'Office', inRatio: false }],
    certs: [{ id: 'background', name: 'Background check' }, { id: 'cpr', name: 'Pediatric CPR and first aid' }, { id: 'leadq', name: 'Lead teacher qualified' }],
    requiredCerts: ['background'],
    areas: { label: 'Room', plural: 'Rooms', daily: true, blank: { count: 0, ratio: 10 }, help: 'Set the ratio your state requires for each age group. Daily boxes override the usual number of children for that day.',
      fields: [{ key: 'count', label: 'Children' }, { key: 'ratio', label: 'Children per adult' }],
      defaults: [{ id: 'infants', name: 'Infants', count: 4, ratio: 4 }, { id: 'toddlers', name: 'Toddlers', count: 10, ratio: 6 }, { id: 'preschool', name: 'Preschool', count: 10, ratio: 10 }] },
    ratio: { minPerArea: 1, staffWord: 'adults', board: 'Ratio board' },
    rulesNote: 'Ratios, clearances and hours differ by state and age group. These are examples: set them to your license before relying on Checks.',
    settings: [
      { key: 'openFrom', label: 'Children arrive from', type: 'time', def: '07:00' }, { key: 'openTo', label: 'Children leave by', type: 'time', def: '18:00' },
      { key: 'closedDays', label: 'Closed on', type: 'days', def: [0, 6] },
      { key: 'maxWeeklyHours', label: 'Weekly hour limit', def: 40 }, { key: 'overtimeAfter', label: 'Overtime after (hours a week)', def: 40 }, { key: 'minRestHours', label: 'Rest between days (hours)', def: 10 }
    ],
    coverage: [{ label: 'CPR-trained adult', min: 1, cert: 'cpr', from: '07:00', to: '18:00' }],
    sample: {
      organization: 'Sample Early Learning Center',
      people: [
        { name: 'Marta Quill', positions: ['lead'], rate: 21, certs: { background: 400, cpr: 200, leadq: '' } }, { name: 'Owen Baptiste', positions: ['lead'], rate: 20, certs: { background: 300, cpr: 120, leadq: '' } },
        { name: 'Tess Yarrow', positions: ['assistant'], rate: 16, certs: { background: 500 } }, { name: 'Ravi Mendel', positions: ['lead'], rate: 20.5, certs: { background: 350, leadq: '' } },
        { name: 'June Halloran', positions: ['assistant'], rate: 16, certs: { background: 45, cpr: 90 } }, { name: 'Kofi Drummond', positions: ['lead'], rate: 20, certs: { background: 280, cpr: 60, leadq: '' } },
        { name: 'Elsie Navarro', positions: ['assistant', 'float'], rate: 15.5, certs: { background: 610, cpr: 330 } }, { name: 'Pavel Stone', positions: ['assistant'], rate: 15.5, certs: { background: 220 } }
      ],
      shifts: [].concat(day('Marta Quill', '07:00', 6, 'lead', 'infants'), day('June Halloran', '13:00', 5, 'assistant', 'infants'), day('Owen Baptiste', '07:00', 6, 'lead', 'toddlers'), day('Tess Yarrow', '07:00', 6, 'assistant', 'toddlers'),
        day('Kofi Drummond', '13:00', 5, 'lead', 'toddlers'), day('Elsie Navarro', '13:00', 5, 'assistant', 'toddlers', 4), day('Ravi Mendel', '07:00', 6, 'lead', 'preschool'), day('Pavel Stone', '13:00', 5, 'assistant', 'preschool'))
    }
  };
});
