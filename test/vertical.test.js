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

test('the sample shows exactly one short room, and enrollment changes the need', () => {
  const s = sampleState(); const short = () => R.evaluate(PACK, s, WK).filter(i => i.rule === 'ratio');
  assert.deepEqual(short().map(i => i.msg), ['Toddlers: 1 of 2 adults, 1pm–6pm']);
  s.headcounts = { [R.addDays(WK, 0)]: { infants: 5 } };
  assert.ok(short().some(i => i.day === 0 && /Infants/.test(i.msg)));
});
test('sign-in sheets follow daily headcounts', () => {
  const s = sampleState(); s.headcounts = { [WK]: { infants: 0, toddlers: 7 } };
  assert.deepEqual(X.signInRooms(s, WK), [{ name: 'Toddlers', lines: 7 }, { name: 'Preschool', lines: 10 }]);
});
