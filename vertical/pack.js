// See docs/FAMILY.md. Rule values are starting examples, not legal advice.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const x = (client, project, notes) => ({ client, project, notes: notes || '' });
  return {
    id: 'studio', family: true,
    product: { name: 'RecDetail', mark: 'R', tagline: 'Recording and rehearsal' },
    theme: { accent: '#b58cff', accentDark: '#6233b5', accentInk: '#170433', bg: '#15131f', panel: '#1d1a2b', panel2: '#272338', line: '#39334f', brand: '#181524' },
    vocab: { person: 'Engineer', people: 'Engineers', shift: 'Session', position: 'Role', positions: 'Roles', title: 'STUDIO SCHEDULE', lead: 'Studio manager' },
    weekStart: 1, startHour: 9, lengths: [2, 4, 8, 12], defaultLength: 4, maxLanes: 12,
    positions: [{ id: 'engineer', name: 'Engineer' }, { id: 'assistant', name: 'Assistant' }, { id: 'producer', name: 'Producer' }],
    areas: { label: 'Room', plural: 'Rooms', exclusive: true, blank: { rate: 0 }, fields: [{ key: 'rate', label: 'Rate per hour ($)', step: 0.5 }],
      // An engineer and assistant on the same client and project are one booking.
      sameBooking: (a, b) => !!(a.fields && b.fields && a.fields.client && a.fields.client === b.fields.client && a.fields.project === b.fields.project),
      defaults: [{ id: 'a', name: 'Studio A', rate: 85 }, { id: 'b', name: 'Studio B', rate: 55 }, { id: 'reh', name: 'Rehearsal', rate: 25 }] },
    shiftFields: [{ key: 'client', label: 'Client', publish: true, card: true }, { key: 'project', label: 'Project', publish: true }, { key: 'notes', label: 'Setup notes', publish: true }],
    settings: [{ key: 'turnoverMin', label: 'Room turnover (minutes)', def: 30 }, { key: 'minRestHours', label: 'Rest between days (hours)', def: 8 }, { key: 'maxWeeklyHours', label: 'Weekly hour limit', def: 50 }],
    coverage: [],
    sample: {
      organization: 'Sample Sound Studio',
      people: [{ name: 'Ash Delacroix', positions: ['engineer', 'producer'] }, { name: 'Remy Okonkwo', positions: ['engineer'] }, { name: 'Lark Jensen', positions: ['assistant', 'engineer'] }, { name: 'Vic Santoro', positions: ['engineer'], unavailable: [0] }],
      shifts: [
        ['Ash Delacroix', 1, '12:00', 8, 'engineer', 'a', x('The Gray Herons', 'EP tracking', 'Drums in the live room')], ['Lark Jensen', 1, '11:00', 9, 'assistant', 'a', x('The Gray Herons', 'EP tracking', 'Set mics by noon')],
        ['Remy Okonkwo', 2, '10:00', 4, 'engineer', 'b', x('Marlowe Audio', 'Podcast ep. 12')], ['Vic Santoro', 2, '14:15', 4, 'engineer', 'b', x('Juno Park', 'Vocals')],
        ['Ash Delacroix', 3, '12:00', 8, 'engineer', 'a', x('The Gray Herons', 'EP tracking')], ['Remy Okonkwo', 4, '18:00', 3, 'engineer', 'reh', x('Paper Lanterns', 'Tour rehearsal')],
        ['Ash Delacroix', 5, '14:00', 6, 'producer', 'a', x('Juno Park', 'Mix')], ['Vic Santoro', 5, '22:00', 5, 'engineer', 'b', x('Night Ferry', 'Overnight tracking')], ['Lark Jensen', 6, '12:00', 4, 'engineer', 'b', x('Marlowe Audio', 'Podcast ep. 13')]
      ]
    }
  };
});
