(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  // One sheet per room, with a blank line for every enrolled child.
  function signInRooms(state, date) { return (state.areas || []).map(a => ({ name: a.name, lines: R.headcount(state, date, a) })).filter(r => r.lines > 0); }
  return {
    signInRooms, rules: [],
    tools: [{ label: 'Print sign-in sheets', run(api) {
      const today = api.today(), days = Array.from({ length: 7 }, (_, i) => R.addDays(api.week(), i));
      const pick = api.el('select', { 'aria-label': 'Day' }, api.options(days.map(d => ({ id: d, name: api.niceDate(d) })), days.includes(today) ? today : days[0]));
      api.open('Sign-in sheets', api.el('div', null, api.el('p', null, 'One page per room with a line for each child expected that day.'), pick), [api.btn('Print', () => {
        const rooms = signInRooms(api.S(), pick.value);
        if (!rooms.length) { alert('No children are expected that day.'); return; }
        const d = pick.value; api.close();
        api.print(...rooms.map(r => { const t = api.table(['Child', 'In', 'Dropped off by', 'Out', 'Picked up by'], Array.from({ length: r.lines + 2 }, () => ['', '', '', '', ''])); t.className = 'tall'; return api.el('section', null, ...api.printHead(r.name + ' sign-in', api.niceDate(d)), t); }));
      }, 'primary')]);
    } }]
  };
});
