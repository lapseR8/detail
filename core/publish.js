// What leaves the scheduler's computer, and what comes back.
// The full contract (also used by the iOS app) is in docs/BACKEND.md.
(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? require('./rules.js') : root.DetailRules;
  const api = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DetailPublish = api;
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
  const VERSION = 1;
  const TYPES = ['timeOff', 'swap', 'availability', 'clock'];

  // Built field by field from an allow-list. Pay, phone, email, certs,
  // availability and time off are never copied. opts.forPerson marks who the
  // file is for; opts.ownOnly also drops everybody else.
  function buildSnapshot(pack, state, wk, opts) {
    const v = pack.vocab || {}, own = opts.ownOnly && opts.forPerson;
    const shifts = R.weekShifts(state, wk).filter(s => !own || s.personId === opts.forPerson);
    const at = abs => {
      const clock = abs + R.startMin(pack);
      return R.addDays(wk, Math.floor(clock / R.DAY)) + 'T' + R.hhmm(clock);
    };
    const fields = (pack.shiftFields || []).filter(f => f.publish);
    return {
      format: 'detail.publish', formatVersion: VERSION,
      org: { id: state.orgId || '', name: state.organization || '' },
      product: { id: pack.id, name: pack.product.name, accent: (pack.theme && pack.theme.accent) || '#ff5e1a' },
      vocab: { person: v.person || 'Employee', people: v.people || 'Team', shift: v.shift || 'Shift', area: (pack.areas && pack.areas.label) || 'Area', position: v.position || 'Position' },
      title: state.title || '', week: wk, timeZone: opts.timeZone, version: opts.version, publishedAt: opts.now, me: opts.forPerson || null,
      people: state.people.filter(p => !own || p.id === opts.forPerson).map(p => ({ id: p.id, name: p.name, color: p.color })),
      areas: (state.areas || []).map(a => ({ id: a.id, name: a.name })),
      positions: (pack.positions || []).map(p => ({ id: p.id, name: p.name })),
      shifts: shifts.slice().sort((a, b) => R.absStart(a) - R.absStart(b)).map(s => ({
        id: s.id, personId: s.personId, start: at(R.absStart(s)), end: at(R.absEnd(s)),
        positionId: s.positionId || null, areaId: s.areaId || null,
        details: fields.filter(f => s.fields && s.fields[f.key]).map(f => ({ label: f.label, value: String(s.fields[f.key]) }))
      }))
    };
  }

  const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const instant = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) && !isNaN(Date.parse(v));
  function cleanRequest(r, personId) {
    if (!r || typeof r !== 'object' || !TYPES.includes(r.type)) return null;
    if (typeof r.id !== 'string' || !/^[\w-]{6,64}$/.test(r.id) || !instant(r.createdAt)) return null;
    const out = { id: r.id, type: r.type, personId, createdAt: r.createdAt, note: text(r.note, 500), status: 'pending' };
    if (r.type === 'timeOff') {
      if (!R.isDate(r.from) || !R.isDate(r.to) || r.to < r.from) return null;
      out.from = r.from; out.to = r.to;
    } else if (r.type === 'swap') {
      if (typeof r.shiftId !== 'string' || !R.isDate(r.week)) return null;
      out.shiftId = r.shiftId; out.week = r.week; out.toPersonId = typeof r.toPersonId === 'string' ? r.toPersonId : null;
    } else if (r.type === 'availability') {
      if (!Array.isArray(r.unavailable) || !r.unavailable.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) return null;
      out.unavailable = Array.from(new Set(r.unavailable)).sort();
    } else {
      if ((r.event !== 'in' && r.event !== 'out') || !instant(r.at)) return null;
      out.event = r.event; out.at = r.at; out.shiftId = text(r.shiftId, 64) || null;
    }
    return out;
  }
  // Adds a requests envelope to the inbox. Safe to run twice on one file.
  function ingest(state, env) {
    if (!env || env.format !== 'detail.requests' || env.formatVersion !== VERSION || !Array.isArray(env.requests)) return { ok: false, reason: 'This is not a Detail requests file.' };
    if (!state.orgId || env.orgId !== state.orgId) return { ok: false, reason: 'This file belongs to a different organization.' };
    if (!state.people.some(p => p.id === env.personId)) return { ok: false, reason: 'That person is no longer on the roster.' };
    state.requests = state.requests || [];
    const known = new Set(state.requests.map(r => r.id));
    let added = 0, skipped = 0;
    env.requests.slice(0, 1000).forEach(raw => {
      const r = cleanRequest(raw, env.personId);
      if (!r || known.has(r.id)) { skipped++; return; }
      if (r.type === 'clock') r.status = 'recorded';
      known.add(r.id); state.requests.push(r); added++;
    });
    return { ok: true, added, skipped };
  }

  // Applies an approval to the schedule. opts: {isLocked(week), toPersonId}.
  function approve(pack, state, id, opts) {
    const r = (state.requests || []).find(x => x.id === id);
    if (!r || r.status !== 'pending') return { ok: false, reason: 'That request was already handled.' };
    const person = state.people.find(p => p.id === r.personId);
    if (!person) return { ok: false, reason: 'That person is no longer on the roster.' };
    if (r.type === 'timeOff') (person.timeOff = person.timeOff || []).push({ from: r.from, to: r.to, note: r.note });
    if (r.type === 'availability') person.unavailable = r.unavailable.slice();
    if (r.type === 'swap') {
      const to = r.toPersonId || opts.toPersonId, list = R.weekShifts(state, r.week), s = list.find(x => x.id === r.shiftId);
      if (opts.isLocked && opts.isLocked(r.week)) return { ok: false, reason: 'That week is archived and locked.' };
      if (!s || s.personId !== r.personId) return { ok: false, reason: 'That shift has changed since the request.' };
      if (!to || !state.people.some(p => p.id === to)) return { ok: false, reason: 'Choose who takes the shift first.', needsPerson: true };
      if (R.around(state, r.week).some(x => x.id !== s.id && x.personId === to && R.overlaps(x, s))) return { ok: false, reason: 'They are already scheduled at that time.' };
      s.personId = to; r.toPersonId = to;
    }
    r.status = 'approved';
    return { ok: true };
  }
  function decline(state, id) {
    const r = (state.requests || []).find(x => x.id === id);
    if (!r || r.status !== 'pending') return { ok: false, reason: 'That request was already handled.' };
    r.status = 'declined';
    return { ok: true };
  }
  // Pairs check-ins with check-outs, oldest first.
  function checkIns(state) {
    const out = [], open = {};
    (state.requests || []).filter(r => r.type === 'clock').sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).forEach(r => {
      if (r.event === 'in') { const row = { personId: r.personId, in: r.at, out: null }; out.push(row); open[r.personId] = row; }
      else if (open[r.personId]) { open[r.personId].out = r.at; delete open[r.personId]; }
      else out.push({ personId: r.personId, in: null, out: r.at });
    });
    return out.map(r => Object.assign(r, { hours: r.in && r.out ? R.round((Date.parse(r.out) - Date.parse(r.in)) / 3600000) : null }));
  }

  return { VERSION, buildSnapshot, ingest, approve, decline, checkIns };
});
