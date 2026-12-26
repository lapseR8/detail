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

test('rotations repeat correctly across weeks', () => {
  assert.equal(Array.from({ length: 7 }, (_, n) => X.platoonOn('24/48', 'B', n)).join(''), 'BCABCAB');
  assert.equal(Array.from({ length: 8 }, (_, n) => X.platoonOn('48/96', 'A', n)).join(''), 'AABBCCAA');
});
test('rotation fills an empty roster legally and respects time off and locks', () => {
  const s = sampleState(); s.weeks = {}; s.people.find(p => p.name === 'Cruz Ambrose').certs.evoc = '';
  let n = 0; const run = o => X.rotate(PACK, s, Object.assign({ pattern: '24/48', first: 'A', weeks: 2, weekStart: WK, isLocked: () => false, ensureWeek: w => (s.weeks[w] = s.weeks[w] || { shifts: [] }), uid: () => 'r' + n++, maxLanes: 16, rig: {} }, o));
  s.people[0].timeOff = [{ from: WK, to: WK }];
  const r = run(); assert.deepEqual([r.added, r.off, r.clash], [55, 1, 0]);
  assert.equal(run().added, 0, 'running twice adds nothing');
  const errs = R.evaluate(PACK, s, R.addDays(WK, 7)).filter(i => i.sev === 'error'); assert.deepEqual(errs.map(e => e.msg), []);
  s.weeks = {}; assert.equal(run({ isLocked: w => w === WK }).locked, 1);
});
test('the sample flags the expired driver and the short crew', () => {
  const m = R.evaluate(PACK, sampleState(), WK).map(i => i.msg).join('|');
  assert.match(m, /Cruz Ambrose: Emergency vehicle operator expired/); assert.match(m, /Minimum crew: 3 of 4, all day/);
});
