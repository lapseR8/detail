(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  // Billable room time per client. Overlapping staff on one booking bill once.
  function billing(state, wk) {
    const groups = {};
    R.weekShifts(state, wk).forEach(s => {
      const client = s.fields && s.fields.client;
      if (!client || !s.areaId) return;
      const k = JSON.stringify([client, s.fields.project || '', s.areaId]);
      (groups[k] = groups[k] || []).push(s);
    });
    return Object.keys(groups).map(k => {
      const [client, project, areaId] = JSON.parse(k), room = (state.areas || []).find(a => a.id === areaId) || {};
      let min = 0, end = -Infinity;
      groups[k].sort((a, b) => R.absStart(a) - R.absStart(b)).forEach(s => { min += Math.max(0, R.absEnd(s) - Math.max(end, R.absStart(s))); end = Math.max(end, R.absEnd(s)); });
      const hours = R.round(min / 60), rate = Number(room.rate) || 0;
      return { client, project, room: room.name || '', hours, rate, total: R.round(hours * rate) };
    }).sort((a, b) => a.client.localeCompare(b.client) || a.project.localeCompare(b.project));
  }
  return {
    billing,
    rules: [ctx => ctx.shifts.filter(s => !s.areaId || !(s.fields && s.fields.client)).map(s => ({ sev: 'warn', rule: 'booking', day: s.day, shiftId: s.id, msg: 'A session at ' + R.clockAt(ctx.pack, R.absStart(s)) + ' has no ' + (!s.areaId ? 'room' : 'client') }))],
    tools: [{ label: 'Session billing', run(api) {
      const rows = billing(api.S(), api.week()), num = t => ({ text: t, cls: 'num' }), total = R.round(rows.reduce((n, r) => n + r.total, 0));
      api.open('Session billing, ' + api.range(), rows.length ? api.table(['Client', 'Project', 'Room', num('Hours'), num('Rate'), num('Total')], rows.map(r => [r.client, r.project, r.room, num(r.hours), num(api.money(r.rate)), num(api.money(r.total))]).concat([['Total', '', '', '', '', num(api.money(total))]])) : api.el('p', null, 'No sessions with a client and room this week.'),
        rows.length ? [api.btn('Save as CSV', () => api.csv('sessions-' + api.week() + '.csv', [['Client', 'Project', 'Room', 'Hours', 'Rate', 'Total']].concat(rows.map(r => [r.client, r.project, r.room, r.hours, r.rate, r.total]))), 'primary')] : []);
    } }, { label: 'Print call sheets', run(api) {
      const s = api.S(), list = R.weekShifts(s, api.week()).slice().sort((a, b) => R.absStart(a) - R.absStart(b));
      const days = Array.from(new Set(list.map(x => x.day)));
      if (!days.length) { api.open('Call sheets', api.el('p', null, 'No sessions this week.')); return; }
      api.print(...days.map(d => api.el('section', null, ...api.printHead('Call sheet', api.niceDate(R.addDays(api.week(), d))), api.table(['Time', 'Room', 'Client', 'Project', 'Staff', 'Setup notes'], list.filter(x => x.day === d).map(x => { const f = x.fields || {}; return [api.timeSpan(x), api.areaName(x.areaId), f.client, f.project, api.personName(x.personId) + (x.positionId ? ' (' + api.positionName(x.positionId) + ')' : ''), f.notes]; })))));
    } }]
  };
});
