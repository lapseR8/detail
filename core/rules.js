// Pure scheduling rules shared by every branded build. No DOM, no storage:
// the page and the node tests both load this same file.
//
// Time model: a shift's position in a week is `day * 1440 + slot * 60`
// minutes after the week's first day at pack.startHour ("abs" below).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DetailRules = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const DAY = 1440, WEEK = 7 * DAY;
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // ---- dates (UTC arithmetic on plain dates, so DST can't shift a day) ----
  function parts(s) { return String(s).split('-').map(Number); }
  function addDays(s, n) {
    const [y, m, d] = parts(s);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  }
  function dowOf(s) { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
  function isDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      !isNaN(Date.parse(s + 'T00:00:00Z')) && addDays(s, 0) === s;
  }
  function toMin(hhmm) { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); }
  function fmtClock(min) {
    min = ((Math.round(min) % DAY) + DAY) % DAY;
    const h = Math.floor(min / 60), m = min % 60;
    return ((h + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm');
  }
  function hhmm(min) {
    min = ((Math.round(min) % DAY) + DAY) % DAY;
    return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  }

  const startMin = pack => (pack.startHour == null ? 7 : pack.startHour) * 60;
  const absStart = s => s.day * DAY + s.slot * 60;
  const absEnd = s => absStart(s) + s.durMin;
  function slotOf(pack, clockMin) { return (((clockMin - startMin(pack)) % DAY) + DAY) % DAY / 60; }
  // Calendar date a given abs minute falls on.
  function dateAt(pack, weekStart, abs) { return addDays(weekStart, Math.floor((abs + startMin(pack)) / DAY)); }
  function overlaps(a, b) { return absStart(a) < absEnd(b) && absStart(b) < absEnd(a); }

  function settingsOf(pack, state) {
    const out = {};
    (pack.settings || []).forEach(s => { out[s.key] = s.def; });
    return Object.assign(out, state.settings || {});
  }
  function coverageOf(pack, state) { return state.coverage || pack.coverage || []; }
  function weekShifts(state, wk) {
    const w = (state.weeks && state.weeks[wk]) || (state.archivedWeeks && state.archivedWeeks[wk]);
    return w ? w.shifts : [];
  }
  // This week plus its neighbours, neighbours offset so abs time lines up.
  function around(state, wk) {
    const shift = (list, d) => list.map(s => Object.assign({}, s, { day: s.day + d, outside: true }));
    return shift(weekShifts(state, addDays(wk, -7)), -7)
      .concat(weekShifts(state, wk), shift(weekShifts(state, addDays(wk, 7)), 7));
  }

  // Stretches of [from, to) where fewer than `need` distinct people are on.
  function gaps(from, to, shifts, need) {
    const marks = new Set([from, to]);
    shifts.forEach(s => [absStart(s), absEnd(s)].forEach(t => { if (t > from && t < to) marks.add(t); }));
    const ts = Array.from(marks).sort((a, b) => a - b), out = [];
    for (let i = 0; i < ts.length - 1; i++) {
      const on = new Set(shifts.filter(s => absStart(s) <= ts[i] && absEnd(s) >= ts[i + 1]).map(s => s.personId)).size;
      if (on >= need) continue;
      const last = out[out.length - 1];
      if (last && last.to === ts[i]) { last.to = ts[i + 1]; last.min = Math.min(last.min, on); }
      else out.push({ from: ts[i], to: ts[i + 1], min: on });
    }
    return out;
  }
  // A clock window on one grid day. Equal ends mean the full 24 hours.
  function windowOn(pack, day, from, to) {
    const base = day * DAY + slotOf(pack, toMin(from)) * 60;
    let len = (toMin(to) - toMin(from) + DAY) % DAY;
    if (len === 0) len = DAY;
    return [base, base + len];
  }

  function neededCerts(pack, state, shift) {
    const pos = (pack.positions || []).find(p => p.id === shift.positionId);
    const area = (state.areas || []).find(a => a.id === shift.areaId);
    return Array.from(new Set([].concat(pack.requiredCerts || [], (pos && pos.requires) || [], (area && area.requires) || [])));
  }

  // Everything that can be wrong with one person's own shifts.
  function personIssues(pack, state, wk, person, all) {
    const cfg = settingsOf(pack, state), out = [];
    const mine = all.filter(s => s.personId === person.id).sort((a, b) => absStart(a) - absStart(b));
    const inWeek = mine.filter(s => !s.outside);
    const add = (sev, rule, s, msg) => out.push({ sev, rule, day: s ? s.day : null, personId: person.id, shiftId: s ? s.id : null, msg });
    const off = person.unavailable || [];

    inWeek.forEach(s => {
      const first = dateAt(pack, wk, absStart(s)), last = dateAt(pack, wk, absEnd(s) - 1);
      neededCerts(pack, state, s).forEach(id => {
        const cert = (pack.certs || []).find(c => c.id === id), label = cert ? cert.name : id;
        const has = person.certs && Object.prototype.hasOwnProperty.call(person.certs, id);
        if (!has) add('error', 'cert', s, person.name + ' has no ' + label + ' on file');
        else if (person.certs[id] && person.certs[id] < last) add('error', 'cert', s, person.name + ': ' + label + ' expired ' + person.certs[id]);
      });
      if (s.positionId && person.positions && person.positions.length && !person.positions.includes(s.positionId)) {
        const pos = (pack.positions || []).find(p => p.id === s.positionId);
        add('warn', 'position', s, person.name + ' is not set up as ' + (pos ? pos.name : s.positionId));
      }
      if (off.includes(dowOf(first))) add('warn', 'availability', s, person.name + ' is not available on ' + DOW[dowOf(first)]);
      const t = (person.timeOff || []).find(t => t.from <= last && t.to >= first);
      if (t) add('error', 'timeoff', s, person.name + ' has time off ' + t.from + (t.to !== t.from ? ' to ' + t.to : ''));
      if (person.minor) {
        const end = (startMin(pack) + s.slot * 60 + s.durMin), latest = toMin(cfg.minorLatest || '19:00');
        const begin = startMin(pack) + s.slot * 60;
        if (cfg.minorMaxDay && s.durMin > cfg.minorMaxDay * 60) add('error', 'minor', s, person.name + ' (minor) is over ' + cfg.minorMaxDay + 'h in a day');
        if ((begin % DAY) + s.durMin > latest || end > DAY + latest) add('error', 'minor', s, person.name + ' (minor) works past ' + fmtClock(latest));
      }
    });

    for (let i = 1; i < mine.length; i++) {
      const a = mine[i - 1], b = mine[i], gap = absStart(b) - absEnd(a);
      const where = !b.outside ? b : (!a.outside ? a : null);
      if (!where) continue;
      if (gap < 0) add('error', 'overlap', where, person.name + ' is booked twice at once');
      else if (cfg.minRestHours && gap > 0 && a.day !== b.day && gap < cfg.minRestHours * 60) {
        add('warn', 'rest', where, person.name + ' gets only ' + (gap / 60).toFixed(gap % 60 ? 1 : 0) + 'h rest before ' + DOW[dowOf(dateAt(pack, wk, absStart(b)))]);
      }
    }
    if (cfg.maxConsecutiveHours) {
      let run = null;
      const flush = () => { if (run && !run.s.outside && run.end - run.start > cfg.maxConsecutiveHours * 60) add('error', 'consecutive', run.s, person.name + ' works ' + (run.end - run.start) / 60 + 'h without a break'); };
      mine.forEach(s => {
        if (run && absStart(s) <= run.end) { run.end = Math.max(run.end, absEnd(s)); if (run.s.outside) run.s = s; }
        else { flush(); run = { start: absStart(s), end: absEnd(s), s }; }
      });
      flush();
    }
    const hours = inWeek.reduce((n, s) => n + s.durMin, 0) / 60;
    const limit = Number(person.maxHours) || Number(cfg.maxWeeklyHours) || 0;
    if (limit && hours > limit) add('warn', 'hours', null, person.name + ' is at ' + round(hours) + 'h (limit ' + limit + 'h)');
    if (person.minor && cfg.minorMaxWeek && hours > cfg.minorMaxWeek) add('error', 'minor', null, person.name + ' (minor) is over ' + cfg.minorMaxWeek + 'h this week');
    if (cfg.minDaysOff && inWeek.length) {
      const worked = new Set(inWeek.map(s => s.day)).size;
      if (7 - worked < cfg.minDaysOff) add('warn', 'daysoff', null, person.name + ' has ' + (7 - worked) + ' day' + (7 - worked === 1 ? '' : 's') + ' off (needs ' + cfg.minDaysOff + ')');
    }
    return out;
  }

  function headcount(state, date, area) {
    const day = state.headcounts && state.headcounts[date];
    const v = day && day[area.id] != null ? day[area.id] : area.count;
    return Math.max(0, Number(v) || 0);
  }
  function ratioNeed(pack, count, area) {
    if (!count) return 0;
    return Math.max((pack.ratio && pack.ratio.minPerArea) || 1, Math.ceil(count / Math.max(1, Number(area.ratio) || 1)));
  }
  function countsInRatio(pack, s) {
    const pos = (pack.positions || []).find(p => p.id === s.positionId);
    return !pos || pos.inRatio !== false;
  }

  function evaluate(pack, state, wk, extraRules) {
    const all = around(state, wk), week = all.filter(s => !s.outside), cfg = settingsOf(pack, state);
    let out = [];
    state.people.forEach(p => { out = out.concat(personIssues(pack, state, wk, p, all)); });
    week.forEach(s => {
      if (!state.people.some(p => p.id === s.personId)) out.push({ sev: 'error', rule: 'unassigned', day: s.day, shiftId: s.id, msg: 'A shift has nobody assigned' });
    });

    // Coverage is only judged once the week has been started, otherwise an
    // empty week would open with a wall of warnings.
    if (week.length) {
      const closed = cfg.closedDays || [];
      for (let day = 0; day < 7; day++) {
        const date = addDays(wk, day), dow = dowOf(date);
        if (closed.includes(dow)) continue;
        coverageOf(pack, state).forEach(c => {
          if (c.days && c.days.length && !c.days.includes(dow)) return;
          const [from, to] = windowOn(pack, day, c.from, c.to);
          const pool = all.filter(s => {
            if (c.positions && c.positions.length && !c.positions.includes(s.positionId)) return false;
            if (c.areaId && s.areaId !== c.areaId) return false;
            if (c.cert) {
              const p = state.people.find(x => x.id === s.personId);
              if (!p || !p.certs || !(c.cert in p.certs)) return false;
              if (p.certs[c.cert] && p.certs[c.cert] < date) return false;
            }
            return true;
          });
          gaps(from, to, pool, Number(c.min) || 0).forEach(g => out.push({
            sev: 'error', rule: 'coverage', day, msg: c.label + ': ' + g.min + ' of ' + c.min + ', ' + span(pack, g)
          }));
        });
        if (pack.ratio) (state.areas || []).forEach(area => {
          const need = ratioNeed(pack, headcount(state, date, area), area);
          if (!need) return;
          const [from, to] = windowOn(pack, day, cfg.openFrom || '00:00', cfg.openTo || '00:00');
          gaps(from, to, all.filter(s => s.areaId === area.id && countsInRatio(pack, s)), need).forEach(g => out.push({
            sev: 'error', rule: 'ratio', day, msg: area.name + ': ' + g.min + ' of ' + need + ' ' + (pack.ratio.staffWord || 'staff') + ', ' + span(pack, g)
          }));
        });
      }
    }
    if (pack.areas && pack.areas.exclusive) {
      const buf = (Number(cfg.turnoverMin) || 0), byArea = {};
      week.filter(s => s.areaId).forEach(s => (byArea[s.areaId] = byArea[s.areaId] || []).push(s));
      Object.keys(byArea).forEach(id => {
        const area = (state.areas || []).find(a => a.id === id), list = byArea[id].sort((a, b) => absStart(a) - absStart(b));
        const same = pack.areas.sameBooking || (() => false);
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          if (same(list[i], list[j])) continue;
          const gap = absStart(list[j]) - absEnd(list[i]);
          if (gap < 0) out.push({ sev: 'error', rule: 'area', day: list[j].day, shiftId: list[j].id, msg: (area ? area.name : 'Room') + ' is double-booked at ' + clockAt(pack, absStart(list[j])) });
          else if (gap < buf) out.push({ sev: 'warn', rule: 'area', day: list[j].day, shiftId: list[j].id, msg: (area ? area.name : 'Room') + ' has ' + gap + ' min turnover (needs ' + buf + ')' });
        }
      });
    }
    (extraRules || []).forEach(fn => { out = out.concat(fn({ pack, state, weekStart: wk, shifts: week, all, settings: cfg, api }) || []); });
    const seen = new Set();
    return out.filter(i => { const k = i.rule + '|' + i.day + '|' + i.msg; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'error' ? -1 : 1) || (a.day == null ? 9 : a.day) - (b.day == null ? 9 : b.day));
  }
  function clockAt(pack, abs) { return fmtClock(abs + startMin(pack)); }
  function span(pack, g) { return g.to - g.from >= DAY ? 'all day' : clockAt(pack, g.from) + '–' + clockAt(pack, g.to); }
  function round(n) { return Math.round(n * 100) / 100; }

  // People who could take a shift, best first, each with the reasons not to.
  function whoCanCover(pack, state, wk, shift) {
    const all = around(state, wk);
    return state.people.filter(p => p.id !== shift.personId).map(p => {
      const before = new Set(personIssues(pack, state, wk, p, all).map(i => i.msg));
      const swapped = all.map(s => (s.id === shift.id && !s.outside) ? Object.assign({}, s, { personId: p.id }) : s);
      const added = personIssues(pack, state, wk, p, swapped).filter(i => !before.has(i.msg));
      return {
        person: p, issues: added, blocked: added.some(i => i.rule === 'overlap'),
        hours: round(all.filter(s => !s.outside && s.personId === p.id).reduce((n, s) => n + s.durMin, 0) / 60)
      };
    }).sort((a, b) => score(a) - score(b) || a.hours - b.hours || a.person.name.localeCompare(b.person.name));
    function score(c) { return c.blocked ? 1000 : c.issues.reduce((n, i) => n + (i.sev === 'error' ? 10 : 1), 0); }
  }

  // Hours and pay per person for one week.
  function summary(pack, state, wk) {
    const cfg = settingsOf(pack, state), ot = Number(cfg.overtimeAfter) || 0;
    const rows = state.people.map(p => {
      const hours = weekShifts(state, wk).filter(s => s.personId === p.id).reduce((n, s) => n + s.durMin, 0) / 60;
      const over = ot ? Math.max(0, hours - ot) : 0, rate = Number(p.rate) || 0;
      return { person: p, hours: round(hours), overtime: round(over), cost: round((hours - over) * rate + over * rate * 1.5) };
    });
    return { rows, hours: round(rows.reduce((n, r) => n + r.hours, 0)), overtime: round(rows.reduce((n, r) => n + r.overtime, 0)), cost: round(rows.reduce((n, r) => n + r.cost, 0)) };
  }

  // Lowest lane where the shift fits, or -1.
  function freeLane(shifts, s, max) {
    for (let l = 0; l < max; l++) if (!shifts.some(x => x.id !== s.id && x.lane === l && overlaps(x, s))) return l;
    return -1;
  }
  // Adds a shift to a week's list, refusing double-bookings. Returns it or null.
  function place(shifts, s, max) {
    if (s.personId && shifts.some(x => x.personId === s.personId && overlaps(x, s))) return null;
    const lane = freeLane(shifts, s, max);
    if (lane < 0) return null;
    const placed = Object.assign({}, s, { lane });
    shifts.push(placed);
    return placed;
  }
  function expiring(pack, state, today, within) {
    const limit = addDays(today, within), out = [];
    state.people.forEach(p => (pack.certs || []).forEach(c => {
      const d = p.certs && p.certs[c.id];
      if (d && d <= limit) out.push({ person: p, cert: c, date: d, expired: d < today });
    }));
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  const api = {
    DAY, WEEK, DOW, addDays, dowOf, isDate, toMin, hhmm, fmtClock, clockAt, startMin, absStart, absEnd, slotOf, dateAt, overlaps,
    settingsOf, coverageOf, weekShifts, around, gaps, windowOn, headcount, ratioNeed, countsInRatio, personIssues, evaluate,
    whoCanCover, summary, freeLane, place, expiring, round
  };
  return api;
});
