(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? (function () { try { return require('../core/rules.js'); } catch (e) { return null; } })() : root.DetailRules;
  const made = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.DETAIL_EXTRAS = made;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  // Two-week payroll: overtime is judged week by week, never averaged.
  function payPeriod(pack, state, wk) {
    const a = R.summary(pack, state, R.addDays(wk, -7)), b = R.summary(pack, state, wk);
    return state.people.map((p, i) => ({
      name: p.name, first: a.rows[i].hours, second: b.rows[i].hours,
      overtime: R.round(a.rows[i].overtime + b.rows[i].overtime), cost: R.round(a.rows[i].cost + b.rows[i].cost)
    }));
  }
  return {
    payPeriod,
    tools: [{ label: 'Two-week payroll summary', run(api) {
      const rows = payPeriod(api.PACK, api.S(), api.week()), num = t => ({ text: t, cls: 'num' });
      const total = R.round(rows.reduce((n, r) => n + r.cost, 0));
      api.open('Two weeks ending ' + api.niceDate(R.addDays(api.week(), 6)), api.el('div', null,
        api.table(['Employee', num('Last week'), num('This week'), num('Overtime'), num('Est. cost')], rows.map(r => [r.name, num(r.first), num(r.second), num(r.overtime), num(api.money(r.cost))]).concat([['Total', '', '', '', num(api.money(total))]])),
        api.el('p', { className: 'note', style: 'margin-top:12px' }, 'Scheduled hours, not hours worked. Check against your time records before paying anyone.')),
      [api.btn('Save as CSV', () => api.csv('payroll-' + api.week() + '.csv', [['Employee', 'Last week', 'This week', 'Overtime', 'Estimated cost']].concat(rows.map(r => [r.name, r.first, r.second, r.overtime, r.cost]))), 'primary')]);
    } }], rules: []
  };
});
