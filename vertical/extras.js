(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  function matrix(pack, state, today) {
    return state.people.map(p => ({ name: p.name, cells: pack.certs.map(c => { const has = p.certs && c.id in p.certs, d = has ? p.certs[c.id] : null; return !has ? 'none' : d && d < today ? 'expired' : 'ok'; }) }));
  }
  // Qualifications only one current person holds: one sick day stops the machine.
  function singlePoints(pack, state, today) {
    const m = matrix(pack, state, today), used = new Set([].concat(...(state.areas || []).map(a => a.requires || [])));
    return pack.certs.map((c, i) => ({ id: c.id, name: c.name, people: m.filter(r => r.cells[i] === 'ok').map(r => r.name) })).filter(x => used.has(x.id) && x.people.length < 2);
  }
  return {
    matrix, singlePoints, rules: [],
    tools: [{ label: 'Skills matrix', run(api) {
      const m = matrix(api.PACK, api.S(), api.today()), risk = singlePoints(api.PACK, api.S(), api.today()), show = { ok: { text: 'Yes', cls: 'good' }, expired: { text: 'Expired', cls: 'bad' }, none: '' };
      api.open('Skills matrix', api.el('div', null, risk.length ? api.el('div', { className: 'fam-msg' }, 'Thin cover: ' + risk.map(r => r.name + ' (' + (r.people[0] || 'nobody') + ')').join(', ')) : null, api.table(['Operator'].concat(api.PACK.certs.map(c => c.name)), m.map(r => [r.name].concat(r.cells.map(c => show[c]))))));
    } }, { label: 'Print handoff sheets', run(api) {
      const s = api.S(), list = R.weekShifts(s, api.week()).slice().sort((a, b) => R.absStart(a) - R.absStart(b)), days = Array.from(new Set(list.map(x => x.day)));
      if (!days.length) { api.open('Handoff sheets', api.el('p', null, 'No shifts this week.')); return; }
      api.print(...days.map(d => { const t = api.table(['Station', 'Time', 'Operator', 'Job', 'Handoff note', 'Parts done', 'Machine OK?'], list.filter(x => x.day === d).map(x => [api.areaName(x.areaId) || api.positionName(x.positionId), api.timeSpan(x), api.personName(x.personId), (x.fields || {}).job, (x.fields || {}).handoff, '', ''])); t.className = 'tall'; return api.el('section', null, ...api.printHead('Shift handoff', api.niceDate(R.addDays(api.week(), d))), t); }));
    } }]
  };
});
