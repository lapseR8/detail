const test = require('node:test');
const assert = require('node:assert');
const R = require('../core/rules.js');
const PACK = require('../vertical/pack.js');
const X = require('../vertical/extras.js');
const TODAY = '2026-12-26';
const WK = R.addDays('2026-12-27', PACK.weekStart);

// The sample week, built the same way the app's "Load sample week" does it.
function sampleState() {
  const smp = JSON.parse(JSON.stringify(PACK.sample));
  const people = smp.people.map((p, i) => Object.assign({ id: 'p' + i }, p));
  people.forEach(p => Object.keys(p.certs || {}).forEach(k => { if (typeof p.certs[k] === 'number') p.certs[k] = R.addDays(TODAY, p.certs[k]); }));
  const shifts = [];
  smp.shifts.forEach(([who, dow, at, hrs, positionId, areaId, fields], i) => {
    const day = (dow - PACK.weekStart + 7) % 7, person = people.find(p => p.name === who);
    assert.ok(person, 'sample names an unknown person: ' + who);
    assert.ok(R.place(shifts, { id: 's' + i, day, slot: R.slotOf(PACK, R.toMin(at)), durMin: hrs * 60, personId: person.id, positionId, areaId: areaId || null, fields: fields || {} }, PACK.maxLanes), 'sample shift does not fit: ' + who + ' ' + dow);
  });
  return { people, areas: JSON.parse(JSON.stringify((PACK.areas && PACK.areas.defaults) || [])), weeks: { [WK]: { shifts } } };
}

test('pack is internally consistent', () => {
  const ids = l => new Set((l || []).map(x => x.id)), pos = ids(PACK.positions), certs = ids(PACK.certs), areas = ids(PACK.areas && PACK.areas.defaults);
  PACK.positions.forEach(p => (p.requires || []).forEach(c => assert.ok(certs.has(c), c)));
  (PACK.requiredCerts || []).forEach(c => assert.ok(certs.has(c), c));
  PACK.coverage.forEach(c => { (c.positions || []).forEach(p => assert.ok(pos.has(p), p)); if (c.cert) assert.ok(certs.has(c.cert)); });
  PACK.sample.people.forEach(p => { p.positions.forEach(x => assert.ok(pos.has(x), x)); Object.keys(p.certs || {}).forEach(c => assert.ok(certs.has(c), c)); });
  PACK.sample.shifts.forEach(s => { assert.ok(pos.has(s[4]), s[4]); if (s[5]) assert.ok(areas.has(s[5]), s[5]); assert.ok(R.slotOf(PACK, R.toMin(s[2])) + s[3] <= 24, 'runs past the day'); });
});

test('two-week payroll keeps overtime per week', () => {
  const s = { people: [{ id: 'a', name: 'A', rate: 10 }], weeks: { '2026-12-21': { shifts: mk(5, 10) }, '2026-12-28': { shifts: mk(3, 10) } } };
  const [r] = X.payPeriod(PACK, s, '2026-12-28');
  assert.deepEqual([r.first, r.second, r.overtime, r.cost], [50, 30, 10, 400 + 150 + 300]);
  function mk(n, h) { return Array.from({ length: n }, (_, d) => ({ id: 's' + d, personId: 'a', day: d, slot: 0, durMin: h * 60, lane: 0 })); }
});
