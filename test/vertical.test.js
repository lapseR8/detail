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

test('tip shares always add up to the pool', () => {
  const s = { people: ['a', 'b', 'c'].map(id => ({ id, name: id })) }, sh = (p, h, pos) => ({ personId: p, durMin: h * 60, positionId: pos });
  const rows = X.splitTips(s, [sh('a', 5, 'bar'), sh('b', 5, 'bar'), sh('c', 5, 'bar')], 100, {});
  assert.equal(rows.reduce((n, r) => n + r.cents, 0), 10000);
  const w = X.splitTips(s, [sh('a', 5, 'lead'), sh('b', 5, 'bar')], 100, { lead: 0 });
  assert.deepEqual(w.map(r => [r.name, r.cents]), [['b', 10000]]);
  assert.deepEqual(X.splitTips(s, [], 100, {}), []);
});
test('labor percentage uses that day only', () => {
  const s = { people: [{ id: 'a', rate: 20 }], weeks: { '2026-12-28': { shifts: [{ personId: 'a', day: 1, slot: 0, durMin: 300 }] } }, forecast: { '2026-12-29': 400 } };
  const r = X.laborByDay(PACK, s, '2026-12-28'); assert.equal(r[1].pct, 25); assert.equal(r[0].pct, null);
});
