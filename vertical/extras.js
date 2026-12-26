(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  // Finds a day off for everyone short of one without opening a new gap in
  // supervision. Spreads days off so they do not all land together.
  function planDaysOff(pack, state, wk) {
    const need = Number(R.settingsOf(pack, state).minDaysOff) || 0, work = JSON.parse(JSON.stringify({ settings: state.settings, coverage: state.coverage, people: state.people, areas: state.areas, headcounts: state.headcounts, weeks: { [wk]: { shifts: R.weekShifts(state, wk) }, [R.addDays(wk, -7)]: { shifts: R.weekShifts(state, R.addDays(wk, -7)) }, [R.addDays(wk, 7)]: { shifts: R.weekShifts(state, R.addDays(wk, 7)) } } }));
    const gapsNow = () => new Set(R.evaluate(pack, work, wk).filter(i => i.rule === 'ratio' || i.rule === 'coverage').map(i => i.day + i.msg));
    const plan = [], stuck = [], load = Array(7).fill(0);
    work.people.forEach(p => {
      for (;;) {
        const mine = new Set(work.weeks[wk].shifts.filter(s => s.personId === p.id).map(s => s.day));
        if (!mine.size || 7 - mine.size >= need) break;
        const before = gapsNow(), shifts = work.weeks[wk].shifts;
        const day = Array.from(mine).sort((a, b) => load[a] - load[b] || a - b).find(d => {
          work.weeks[wk].shifts = shifts.filter(s => !(s.personId === p.id && s.day === d));
          const fine = Array.from(gapsNow()).every(g => before.has(g));
          if (!fine) work.weeks[wk].shifts = shifts;
          return fine;
        });
        if (day === undefined) { work.weeks[wk].shifts = shifts; stuck.push(p.name); break; }
        load[day]++; plan.push({ personId: p.id, name: p.name, day });
      }
    });
    return { plan, stuck };
  }
  return {
    planDaysOff, rules: [],
    tools: [{ label: 'Plan days off', run(api) {
      const el = api.el, r = planDaysOff(api.PACK, api.S(), api.week()), date = d => api.niceDate(R.addDays(api.week(), d));
      api.open('Plan days off', el('div', null,
        r.plan.length ? el('div', null, el('p', null, 'Giving these days off keeps every cabin and post covered.'), api.table(['Staff member', 'Day off'], r.plan.map(x => [x.name, date(x.day)]))) : el('p', null, r.stuck.length ? 'No day off fits without leaving a gap.' : 'Everyone already has enough days off.'),
        r.stuck.length ? el('p', { className: 'note', style: 'margin-top:12px' }, 'Needs someone to cover first: ' + r.stuck.join(', ')) : null),
      r.plan.length ? [api.btn('Cancel', api.close), api.btn('Remove those duties', () => { if (api.edit(() => { const w = api.ensureWeek(api.week()); w.shifts = w.shifts.filter(s => !r.plan.some(x => x.personId === s.personId && x.day === s.day)); })) api.close(); }, 'primary')] : []);
    } }]
  };
});
