(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  // Splits a tip pool by hours x station weight. Works in cents and hands the
  // leftover cents to the largest remainders, so the shares always add up.
  function splitTips(state, shifts, pool, weights) {
    const pts = {};
    shifts.forEach(s => { const w = weights[s.positionId] == null ? 1 : Number(weights[s.positionId]); pts[s.personId] = (pts[s.personId] || 0) + s.durMin / 60 * Math.max(0, w || 0); });
    const total = Object.values(pts).reduce((a, b) => a + b, 0), cents = Math.round(pool * 100);
    if (!total || cents <= 0) return [];
    const rows = state.people.filter(p => pts[p.id]).map(p => { const raw = cents * pts[p.id] / total; return { name: p.name, points: R.round(pts[p.id]), cents: Math.floor(raw), rest: raw - Math.floor(raw) }; });
    let left = cents - rows.reduce((n, r) => n + r.cents, 0);
    rows.slice().sort((a, b) => b.rest - a.rest).forEach(r => { if (left > 0) { r.cents++; left--; } });
    return rows;
  }
  function laborByDay(pack, state, wk) {
    return Array.from({ length: 7 }, (_, d) => {
      const date = R.addDays(wk, d), cost = R.weekShifts(state, wk).filter(s => s.day === d).reduce((n, s) => n + s.durMin / 60 * (Number((state.people.find(p => p.id === s.personId) || {}).rate) || 0), 0);
      const sales = Number((state.forecast || {})[date]) || 0;
      return { date, cost: R.round(cost), sales, pct: sales ? R.round(cost / sales * 100) : null };
    });
  }
  return {
    splitTips, laborByDay, rules: [],
    tools: [{ label: 'Tip pool', run(api) {
      const s = api.S(), weights = Object.assign({}, s.tipWeights), shifts = R.weekShifts(s, api.week()), out = api.el('div'), num = t => ({ text: t, cls: 'num' });
      const pool = api.el('input', { type: 'number', min: 0, step: 0.01, oninput: draw });
      let rows = [];
      function draw() { rows = splitTips(s, shifts, Number(pool.value) || 0, weights); out.replaceChildren(rows.length ? api.table(['Team member', num('Points'), num('Share')], rows.map(r => [r.name, num(r.points), num(api.money(r.cents / 100))])) : api.el('p', { className: 'note' }, 'Enter the week’s tips to see each share.')); }
      draw();
      api.open('Tip pool, ' + api.range(), api.el('div', null,
        api.el('div', { className: 'fam-form' }, api.el('label', null, 'Tips this week ($)'), pool, ...api.PACK.positions.flatMap(p => [api.el('label', null, p.name + ' weight'), api.el('input', { type: 'number', min: 0, step: 0.1, value: weights[p.id] == null ? 1 : weights[p.id], oninput: e => { weights[p.id] = Number(e.target.value); draw(); } })])),
        api.el('h4', null, 'Shares'), out, api.el('p', { className: 'note', style: 'margin-top:12px' }, 'Based on scheduled hours. Managers and supervisors often cannot share in a tip pool; set that station to 0 if so.')),
      [api.btn('Save weights', () => { api.update(x => { x.tipWeights = weights; }); api.close(); }), api.btn('Save as CSV', () => api.csv('tips-' + api.week() + '.csv', [['Team member', 'Points', 'Share']].concat(rows.map(r => [r.name, r.points, r.cents / 100]))), 'primary')]);
    } }, { label: 'Labor vs. sales', run(api) {
      const f = Object.assign({}, api.S().forecast), target = Number(api.cfg().laborTarget) || 0, num = t => ({ text: t, cls: 'num' });
      const rows = laborByDay(api.PACK, api.S(), api.week()).map(r => {
        const pct = api.el('b', null, r.pct == null ? '' : r.pct + '%'), paint = () => { const v = Number(f[r.date]) || 0; pct.textContent = v ? R.round(r.cost / v * 100) + '%' : ''; pct.style.color = v && r.cost / v * 100 > target ? '#ff8a7d' : ''; };
        paint();
        return [api.niceDate(r.date), num(api.money(r.cost)), api.el('input', { type: 'number', min: 0, value: f[r.date] || '', 'aria-label': 'Expected sales ' + r.date, oninput: e => { f[r.date] = Number(e.target.value) || 0; paint(); } }), pct];
      });
      api.open('Labor vs. sales', api.el('div', null, api.el('p', { className: 'note' }, 'Red is over your ' + target + '% target. Before overtime.'), api.table(['Day', num('Labor'), 'Expected sales ($)', 'Labor %'], rows)),
        [api.btn('Save', () => { api.update(s => { s.forecast = f; }); api.close(); }, 'primary')]);
    } }]
  };
});
