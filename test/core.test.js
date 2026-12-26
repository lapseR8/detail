const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const R = require('../core/rules.js');
const P = require('../core/publish.js');
const { createSync } = require('../core/sync.js');

const WK = '2026-12-28'; // a Monday
const pack = {
  id: 'fixture', product: { name: 'Fixture' }, startHour: 7, weekStart: 1,
  positions: [{ id: 'lead', name: 'Lead', requires: ['cpr'] }, { id: 'aide', name: 'Aide' }, { id: 'float', name: 'Float', inRatio: false }],
  certs: [{ id: 'cpr', name: 'CPR' }], areas: { label: 'Room', exclusive: false }, ratio: { minPerArea: 1 },
  shiftFields: [{ key: 'client', label: 'Client', publish: true }, { key: 'secret', label: 'Private note' }],
  settings: [{ key: 'maxWeeklyHours', def: 40 }, { key: 'overtimeAfter', def: 40 }, { key: 'minRestHours', def: 10 }, { key: 'openFrom', def: '08:00' }, { key: 'openTo', def: '12:00' }, { key: 'minorLatest', def: '19:00' }, { key: 'minorMaxDay', def: 8 }]
};
const sh = (id, personId, day, slot, h, x) => Object.assign({ id, personId, day, slot, durMin: h * 60, lane: 0 }, x);
const st = (shifts, over) => Object.assign({ orgId: 'org-1', organization: 'Org', people: [{ id: 'a', name: 'Ann', color: '#111111', rate: 20, email: 'x@example.com' }, { id: 'b', name: 'Bo', color: '#222222' }], weeks: { [WK]: { shifts } } }, over);
const rules = (s, p) => R.evaluate(p || pack, s, WK).map(i => i.rule);

test('dates cross months, years and DST', () => {
  assert.equal(R.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(R.addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(R.dowOf(WK), 1);
  assert.ok(!R.isDate('2026-02-30'));
});
test('certifications: missing, expired, and expiring mid-shift', () => {
  const s = st([sh('1', 'a', 0, 0, 24, { positionId: 'lead' })]);
  assert.ok(rules(s).includes('cert'));
  s.people[0].certs = { cpr: '2026-12-28' };
  assert.ok(!rules(s).includes('cert') === false, 'a 7am-7am shift ends the day after expiry');
  s.people[0].certs = { cpr: '2026-12-29' };
  assert.ok(!rules(s).includes('cert'));
  s.people[0].certs = { cpr: '' };
  assert.ok(!rules(s).includes('cert'));
});
test('rest and overlap look across the week boundary', () => {
  const s = st([sh('1', 'a', 0, 0, 8)]);
  s.weeks['2026-12-21'] = { shifts: [sh('0', 'a', 6, 12, 8)] }; // ends 3am Monday
  assert.ok(rules(s).includes('rest'));
});
test('time off, availability, weekly limit', () => {
  const s = st([0, 1, 2, 3, 4, 5].map(d => sh('s' + d, 'a', d, 0, 8)));
  s.people[0].timeOff = [{ from: '2026-12-29', to: '2026-12-29' }]; s.people[0].unavailable = [6];
  const got = rules(s);
  ['timeoff', 'availability', 'hours'].forEach(r => assert.ok(got.includes(r), r));
});
test('minor cutoffs, including shifts after midnight', () => {
  const s = st([sh('1', 'a', 0, 11, 2)]); s.people[0].minor = true; // 6pm-8pm
  assert.ok(rules(s).includes('minor'));
  s.weeks[WK].shifts = [sh('1', 'a', 0, 9, 3)]; // 4pm-7pm
  assert.ok(!rules(s).includes('minor'));
});
test('ratio counts only qualifying people in that room at that minute', () => {
  const area = { id: 'r1', name: 'Toddlers', count: 9, ratio: 6 };
  const s = st([sh('1', 'a', 0, 1, 4, { areaId: 'r1' }), sh('2', 'b', 0, 3, 2, { areaId: 'r1' })], { areas: [area] });
  const monday = R.evaluate(pack, s, WK).filter(i => i.rule === 'ratio' && i.day === 0);
  assert.equal(monday.length, 1); assert.match(monday[0].msg, /1 of 2.*8am–10am/);
  s.weeks[WK].shifts[1].slot = 1; s.weeks[WK].shifts[1].durMin = 240;
  assert.equal(R.evaluate(pack, s, WK).filter(i => i.rule === 'ratio' && i.day === 0).length, 0);
  s.weeks[WK].shifts[1].positionId = 'float';
  assert.equal(R.evaluate(pack, s, WK).filter(i => i.rule === 'ratio' && i.day === 0).length, 1);
  s.headcounts = { [WK]: { r1: 0 } };
  assert.equal(R.evaluate(pack, s, WK).filter(i => i.rule === 'ratio' && i.day === 0).length, 0);
});
test('coverage window that crosses midnight', () => {
  const p = Object.assign({}, pack, { ratio: null, coverage: [{ label: 'Night', min: 1, from: '22:00', to: '06:00' }] });
  const s = st([sh('1', 'a', 0, 15, 8)]);
  const got = R.evaluate(p, s, WK).filter(i => i.rule === 'coverage');
  assert.ok(!got.some(i => i.day === 0)); assert.ok(got.some(i => i.day === 1));
});
test('exclusive rooms and turnover', () => {
  const p = Object.assign({}, pack, { ratio: null, areas: { label: 'Room', exclusive: true }, settings: [{ key: 'turnoverMin', def: 30 }] });
  const s = st([sh('1', 'a', 0, 1, 2, { areaId: 'r' }), sh('2', 'b', 0, 3, 2, { areaId: 'r' })], { areas: [{ id: 'r', name: 'A' }] });
  assert.ok(rules(s, p).includes('area'));
  s.weeks[WK].shifts[1].slot = 3.5; assert.ok(!rules(s, p).includes('area'));
});
test('who can cover ranks free people first and blocks double-booking', () => {
  const s = st([sh('1', 'a', 0, 0, 4), sh('2', 'b', 0, 2, 4, { lane: 1 })]); s.people.push({ id: 'c', name: 'Cy' });
  const got = R.whoCanCover(pack, s, WK, s.weeks[WK].shifts[0]);
  assert.equal(got[0].person.id, 'c'); assert.ok(got.find(x => x.person.id === 'b').blocked);
});
test('summary and lanes', () => {
  const s = st([0, 1, 2, 3, 4].map(d => sh('s' + d, 'a', d, 0, 9)));
  const r = R.summary(pack, s, WK); assert.equal(r.overtime, 5); assert.equal(r.cost, 40 * 20 + 5 * 30);
  const list = [sh('1', 'a', 0, 0, 4)];
  assert.equal(R.place(list, sh('2', 'a', 0, 2, 4), 10), null);
  assert.equal(R.place(list, sh('3', 'b', 0, 2, 4), 10).lane, 1);
  assert.equal(R.place(list, sh('4', 'c', 0, 2, 4), 2), null);
});
test('a published schedule never carries private fields', () => {
  const s = st([sh('1', 'a', 0, 18, 8, { fields: { client: 'Acme', secret: 'hush' } })]);
  Object.assign(s.people[0], { certs: { cpr: '2020-01-01' }, timeOff: [{ from: WK, to: WK, note: 'surgery' }], unavailable: [2], minor: true });
  const snap = P.buildSnapshot(pack, s, WK, { version: 1, now: '2026-12-26T00:00:00Z', timeZone: 'America/Chicago' });
  const json = JSON.stringify(snap);
  ['hush', 'surgery', 'example.com', 'rate', 'certs', 'timeOff', 'unavailable', 'minor'].forEach(x => assert.ok(!json.includes(x), x));
  assert.equal(snap.shifts[0].start, '2026-12-29T01:00'); assert.equal(snap.shifts[0].end, '2026-12-29T09:00');
  assert.deepEqual(snap.shifts[0].details, [{ label: 'Client', value: 'Acme' }]);
  const own = P.buildSnapshot(pack, s, WK, { version: 1, now: '', timeZone: 'UTC', forPerson: 'b', ownOnly: true });
  assert.equal(own.people.length, 1); assert.equal(own.shifts.length, 0);
});
const env = (requests, over) => Object.assign({ format: 'detail.requests', formatVersion: 1, orgId: 'org-1', personId: 'a', requests }, over);
const base = { createdAt: '2026-12-26T00:00:00Z' };
test('requests: validated, de-duplicated, scoped to the org', () => {
  const s = st([sh('1', 'a', 0, 0, 8)]);
  const good = Object.assign({ id: 'req-0001', type: 'timeOff', from: '2026-12-30', to: '2026-12-31', status: 'approved' }, base);
  const res = P.ingest(s, env([good, good, { id: 'req-0002', type: 'nope' }, Object.assign({ id: 'req-0003', type: 'timeOff', from: '2026-12-31', to: '2026-12-30' }, base)]));
  assert.deepEqual([res.added, res.skipped], [1, 3]);
  assert.equal(s.requests[0].status, 'pending', 'a file cannot approve itself');
  assert.ok(!P.ingest(s, env([], { orgId: 'other' })).ok); assert.ok(!P.ingest(s, env([], { personId: 'zz' })).ok); assert.ok(!P.ingest(s, null).ok);
  assert.ok(P.approve(pack, s, 'req-0001', {}).ok); assert.ok(rules(s) && s.people[0].timeOff.length === 1);
  assert.ok(!P.approve(pack, s, 'req-0001', {}).ok, 'not twice');
});
test('swaps: need a person, refuse double-booking and locked weeks', () => {
  const s = st([sh('1', 'a', 0, 0, 8), sh('2', 'b', 0, 4, 4, { lane: 1 })]);
  P.ingest(s, env([Object.assign({ id: 'swap-001', type: 'swap', shiftId: '1', week: WK }, base)]));
  assert.ok(P.approve(pack, s, 'swap-001', {}).needsPerson);
  assert.ok(!P.approve(pack, s, 'swap-001', { toPersonId: 'b' }).ok);
  s.people.push({ id: 'c', name: 'Cy' });
  assert.ok(!P.approve(pack, s, 'swap-001', { toPersonId: 'c', isLocked: () => true }).ok);
  assert.ok(P.approve(pack, s, 'swap-001', { toPersonId: 'c' }).ok); assert.equal(s.weeks[WK].shifts[0].personId, 'c');
});
test('check-ins pair up and flag missing punches', () => {
  const s = st([]); const c = (id, event, at) => Object.assign({ id, type: 'clock', event, at }, base);
  P.ingest(s, env([c('clock-01', 'in', '2026-12-28T13:00:00Z'), c('clock-02', 'out', '2026-12-28T17:30:00Z'), c('clock-03', 'out', '2026-12-29T17:30:00Z')]));
  assert.deepEqual(P.checkIns(s).map(x => x.hours), [4.5, null]);
});
test('sync: off by default, refuses unsafe addresses, talks to a server when set', async () => {
  let cfg = null, seen = [];
  const sync = createSync({ readConfig: () => cfg, writeConfig: c => { cfg = c; }, fetchImpl: fetch });
  assert.equal((await sync.pull('org-1')).code, 'not-configured');
  assert.equal(sync.configure({ baseUrl: 'http://example.com', token: 'x'.repeat(20) }).code, 'bad-url');
  assert.equal(sync.configure({ baseUrl: 'https://example.com', token: 'short' }).code, 'bad-token');
  const srv = http.createServer((q, r) => { seen.push([q.method, q.url, q.headers.authorization]); q.resume(); q.on('end', () => { if (q.method === 'GET') { r.setHeader('content-type', 'application/json'); r.end('{"envelopes":[],"cursor":"9"}'); } else { r.statusCode = 204; r.end(); } }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  assert.ok(sync.configure({ baseUrl: 'http://127.0.0.1:' + srv.address().port + '/', token: 't'.repeat(20) }).ok);
  assert.ok((await sync.publish(P.buildSnapshot(pack, st([]), WK, { version: 1, now: '', timeZone: 'UTC' }))).ok);
  assert.equal((await sync.pull('org-1', '8')).data.cursor, '9');
  assert.ok((await sync.decide('org-1', 'req/1', 'approved')).ok);
  srv.closeAllConnections(); await new Promise(r => srv.close(r));
  assert.deepEqual(seen.map(x => x[0] + ' ' + x[1]), ['PUT /v1/orgs/org-1/weeks/' + WK, 'GET /v1/orgs/org-1/requests?after=8', 'POST /v1/orgs/org-1/requests/req%2F1/decision']);
  assert.equal((await sync.pull('org-1')).code, 'unreachable');
});
