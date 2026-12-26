(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  const PATTERNS = [{ id: '24/48', name: '24 on, 48 off', cycle: ['A', 'B', 'C'] }, { id: '48/96', name: '48 on, 96 off', cycle: ['A', 'A', 'B', 'B', 'C', 'C'] }];
  // Which platoon is on duty `n` days after a start date.
  function platoonOn(pattern, first, n) {
    const c = PATTERNS.find(p => p.id === pattern).cycle, at = c.indexOf(first);
    return c[(((at + n) % c.length) + c.length) % c.length];
  }
  // Adds 24-hour shifts for each platoon. Members already booked, off, or in a
  // locked week are left alone and reported.
  function rotate(pack, state, opts) {
    const res = { added: 0, off: 0, clash: 0, locked: 0 };
    for (let n = 0; n < opts.weeks * 7; n++) {
      const week = R.addDays(opts.weekStart, Math.floor(n / 7) * 7), date = R.addDays(opts.weekStart, n), g = platoonOn(opts.pattern, opts.first, n);
      if (opts.isLocked(week)) { if (n % 7 === 0) res.locked++; continue; }
      const list = opts.ensureWeek(week).shifts;
      state.people.filter(p => p.group === g).forEach(p => {
        if ((p.timeOff || []).some(t => t.from <= date && t.to >= date)) { res.off++; return; }
        const last = opts.rig[p.id] || null;
        R.place(list, { id: opts.uid(), day: n % 7, slot: 0, durMin: 1440, personId: p.id, positionId: (p.positions || [])[0] || null, areaId: last, fields: {} }, opts.maxLanes) ? res.added++ : res.clash++;
      });
    }
    return res;
  }
  return {
    PATTERNS, platoonOn, rotate, rules: [],
    tools: [{ label: 'Build platoon rotation', run(api) {
      const el = api.el, s = api.S();
      const pattern = el('select', null, api.options(PATTERNS)), first = el('select', null, api.options(api.PACK.groups.list)), weeks = el('input', { type: 'number', min: 1, max: 26, value: 4 });
      const none = s.people.filter(p => !p.group).length;
      api.open('Build platoon rotation', el('div', null, el('p', null, 'Adds 24-hour shifts starting ' + api.niceDate(api.week()) + '. Existing shifts stay. People with time off are skipped so you can see the open seats.'),
        none ? el('p', { className: 'note' }, none + ' member' + (none === 1 ? ' has' : 's have') + ' no platoon and will not be scheduled.') : null,
        el('div', { className: 'fam-form' }, el('label', null, 'Pattern'), pattern, el('label', null, 'On duty first day'), first, el('label', null, 'Weeks'), weeks)),
      [api.btn('Cancel', api.close), api.btn('Add shifts', () => {
        const rig = {}; Object.keys(s.weeks).sort().forEach(k => s.weeks[k].shifts.forEach(x => { if (x.areaId) rig[x.personId] = x.areaId; }));
        let r; if (!api.edit(st => { r = rotate(api.PACK, st, { pattern: pattern.value, first: first.value, weeks: Math.max(1, Math.min(26, Number(weeks.value) || 1)), weekStart: api.week(), isLocked: api.isWeekLocked, ensureWeek: api.ensureWeek, uid: api.uid, maxLanes: api.maxLanes, rig }); })) return;
        api.open('Rotation added', el('div', null, api.table(['Result', { text: 'Shifts', cls: 'num' }], [['Added', r.added], ['Skipped for time off', r.off], ['Skipped, already booked or day full', r.clash]].map(x => [x[0], { text: x[1], cls: 'num' }])), r.locked ? el('p', { className: 'note' }, r.locked + ' locked week(s) were not changed.') : null));
      }, 'primary')]);
    } }]
  };
});
