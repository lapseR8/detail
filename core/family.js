// Shared UI for branded builds. Reads vertical/pack.js for words, positions,
// areas and rules, and vertical/extras.js for trade-only tools. Talks to Team
// mode only through window.__detailTeam. Does nothing in plain Detail.
(function () {
  const PACK = window.DETAIL_PACK, T = window.__detailTeam;
  if (!PACK || !PACK.family || !T) return;
  const R = window.DetailRules, P = window.DetailPublish, X = window.DETAIL_EXTRAS || {};
  const V = Object.assign({ person: 'Employee', people: 'Team', shift: 'Shift', position: 'Position' }, PACK.vocab);
  const $ = id => document.getElementById(id);
  const DOWS = R.DOW;
  const money = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const S = () => T.state;
  const week = () => S().currentWeekStart;
  const cfg = () => R.settingsOf(PACK, S());
  const personName = id => (S().people.find(p => p.id === id) || { name: 'Unassigned' }).name;
  const areaName = id => ((S().areas || []).find(a => a.id === id) || { name: '' }).name;
  const positionName = id => ((PACK.positions || []).find(p => p.id === id) || { name: '' }).name;
  const niceDate = d => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };

  // All text goes in as text nodes, so names and notes can never become markup.
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v == null) return;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v);
    });
    kids.flat().forEach(k => { if (k != null && k !== false) n.append(k); });
    return n;
  }
  const options = (list, value, blank) => (blank != null ? [el('option', { value: '' }, blank)] : [])
    .concat(list.map(o => el('option', { value: o.id, selected: o.id === value }, o.name)));
  const btn = (label, fn, cls) => el('button', { className: 'btn ' + (cls || 'ghost'), onclick: fn }, label);
  function table(head, rows) {
    const cell = (tag, c) => c && c.nodeType ? el(tag, null, c) : (c && typeof c === 'object') ? el(tag, { className: c.cls || '' }, c.node || String(c.text)) : el(tag, null, c == null ? '' : String(c));
    return el('table', null, el('thead', null, el('tr', null, head.map(h => cell('th', h)))), el('tbody', null, rows.map(r => el('tr', null, r.map(c => cell('td', c))))));
  }

  // ---------------- modal ----------------
  const modal = el('div', { id: 'fam-modal' });
  document.body.append(modal, el('div', { id: 'fam-print' }));
  let lastFocus = null;
  function open(title, body, buttons) {
    T.hidePopover();
    if (!modal.classList.contains('open')) lastFocus = document.activeElement;
    modal.replaceChildren(el('div', { className: 'fam-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('header', null, el('h2', null, title), btn('Close', close)),
      el('div', { className: 'body' }, body),
      buttons && buttons.length ? el('footer', null, buttons) : null));
    modal.classList.add('open');
    const first = modal.querySelector('.body input, .body select, .body button') || modal.querySelector('button');
    if (first) first.focus();
  }
  function close() { modal.classList.remove('open'); modal.replaceChildren(); if (lastFocus && lastFocus.isConnected) lastFocus.focus(); }
  modal.addEventListener('pointerdown', e => { if (e.target === modal) close(); });
  document.addEventListener('keydown', e => {
    if (!modal.classList.contains('open')) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
    // Keep the schedule's Cmd/Ctrl+Z from firing behind a dialog.
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') e.stopImmediatePropagation();
  }, true);

  // ---------------- changing data ----------------
  // edit: schedule changes to the open week (undoable, blocked when locked).
  function edit(fn) {
    if (T.blockIfLocked()) return false;
    T.pushUndo(); fn(S()); T.save(); T.renderAll(); return true;
  }
  // update: everything else (profiles, settings, requests).
  function update(fn) { fn(S()); T.save(); T.renderAll(); }

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  // Cells starting with = + - @ would run as formulas in a spreadsheet.
  const csvCell = v => { let s = String(v == null ? '' : v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = (name, rows) => download(name, rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv');
  function print(...nodes) {
    $('fam-print').replaceChildren(...nodes);
    document.body.classList.add('fam-printing');
    const done = () => { document.body.classList.remove('fam-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }
  const printHead = (title, sub) => [el('h1', null, title), el('p', null, [S().organization, sub].filter(Boolean).join(' · '))];
  const range = () => niceDate(week()) + ' to ' + niceDate(R.addDays(week(), 6));
  const timeSpan = s => R.clockAt(PACK, R.absStart(s)) + '–' + R.clockAt(PACK, R.absEnd(s));
  const describe = s => [positionName(s.positionId), areaName(s.areaId)].filter(Boolean).join(' · ');

  function pickFile(fn) {
    el('input', { type: 'file', accept: 'application/json,.json', onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 20e6) { alert('That file is too large.'); return; }
      let data;
      try { data = JSON.parse(await f.text()); } catch (err) { alert('That file could not be read.'); return; }
      fn(data);
    } }).click();
  }

  // ---------------- profile ----------------
  function profile(p) {
    const d = JSON.parse(JSON.stringify(p));
    d.positions = d.positions || []; d.certs = d.certs || {}; d.unavailable = d.unavailable || []; d.timeOff = d.timeOff || [];
    const toggle = (list, v, on) => { const i = list.indexOf(v); if (on && i < 0) list.push(v); if (!on && i >= 0) list.splice(i, 1); };
    const check = (label, on, fn) => el('label', null, el('input', { type: 'checkbox', checked: on, onchange: e => fn(e.target.checked) }), label);
    const form = el('div', { className: 'fam-form' });
    const row = (label, node) => form.append(el('label', null, label), node);
    row('Name', el('input', { type: 'text', value: d.name, oninput: e => { d.name = e.target.value; } }));
    if (PACK.positions) row(V.positions || 'Positions', el('div', { className: 'fam-checks' }, PACK.positions.map(x => check(x.name, d.positions.includes(x.id), on => toggle(d.positions, x.id, on)))));
    if (PACK.groups) row(PACK.groups.label, el('select', { onchange: e => { d.group = e.target.value; } }, options(PACK.groups.list, d.group, 'None')));
    if (PACK.pay) row('Hourly rate', el('input', { type: 'number', min: 0, step: 0.25, value: d.rate || '', oninput: e => { d.rate = Number(e.target.value) || 0; } }));
    row('Weekly hour limit', el('input', { type: 'number', min: 0, max: 168, value: d.maxHours || '', placeholder: 'Default', oninput: e => { d.maxHours = Number(e.target.value) || 0; } }));
    if (PACK.minors) row('Age', el('div', { className: 'fam-checks' }, check('Minor (limits from Rules apply)', !!d.minor, on => { d.minor = on; })));
    row('Not available', el('div', { className: 'fam-checks' }, DOWS.map((n, i) => check(n, d.unavailable.includes(i), on => toggle(d.unavailable, i, on)))));
    const certs = el('div');
    if (PACK.certs) {
      certs.append(el('h4', null, V.certs || 'Qualifications'));
      PACK.certs.forEach(c => {
        const date = el('input', { type: 'date', value: d.certs[c.id] || '', disabled: !(c.id in d.certs), title: 'Expiry date, blank if it does not expire', oninput: e => { d.certs[c.id] = e.target.value; } });
        certs.append(el('div', { className: 'fam-line' }, el('span', { className: 'fam-checks', style: 'width:230px' }, check(c.name, c.id in d.certs, on => {
          if (on) d.certs[c.id] = date.value; else delete d.certs[c.id];
          date.disabled = !on;
        })), el('span', { className: 'note' }, 'expires'), date));
      });
    }
    const off = el('div');
    const drawOff = () => {
      off.replaceChildren(el('h4', null, 'Time off'), ...d.timeOff.map((t, i) => el('div', { className: 'fam-line' },
        t.from === t.to ? niceDate(t.from) : niceDate(t.from) + ' to ' + niceDate(t.to), t.note ? el('span', { className: 'note' }, t.note) : null,
        btn('Remove', () => { d.timeOff.splice(i, 1); drawOff(); }))));
      const a = el('input', { type: 'date', 'aria-label': 'First day off' }), b = el('input', { type: 'date', 'aria-label': 'Last day off' });
      off.append(el('div', { className: 'fam-line' }, a, 'to', b, btn('Add time off', () => {
        if (!a.value) return;
        const last = b.value || a.value;
        if (last < a.value) { alert('The last day is before the first day.'); return; }
        d.timeOff.push({ from: a.value, to: last, note: '' }); drawOff();
      })));
    };
    drawOff();
    open(p.name, el('div', null, form, certs, off), [btn('Cancel', close), btn('Save', () => {
      d.name = d.name.trim() || p.name;
      const live = S().people.find(x => x.id === p.id);
      T.pushUndo();
      update(() => { Object.assign(live, d); });
      close();
    }, 'primary')]);
  }

  // ---------------- areas, headcounts ----------------
  function editAreas() {
    const A = PACK.areas, list = JSON.parse(JSON.stringify(S().areas || [])), counts = JSON.parse(JSON.stringify(S().headcounts || {}));
    const days = A.daily ? Array.from({ length: 7 }, (_, i) => R.addDays(week(), i)) : [];
    const wrap = el('div');
    const draw = () => wrap.replaceChildren(
      A.help ? el('p', { className: 'note' }, A.help) : '',
      table([A.label].concat((A.fields || []).map(f => f.label), days.map(niceDate), ''), list.map((a, i) => [
        el('input', { type: 'text', value: a.name, 'aria-label': A.label + ' name', oninput: e => { a.name = e.target.value; } })
      ].concat((A.fields || []).map(f => f.type === 'cert' ? el('select', { 'aria-label': f.label, onchange: e => { a[f.key] = e.target.value ? [e.target.value] : []; } }, options(PACK.certs || [], (a[f.key] || [])[0], 'None')) : el('input', { type: f.type || 'number', min: 0, step: f.step || 1, value: a[f.key] == null ? '' : a[f.key], 'aria-label': f.label, oninput: e => { a[f.key] = f.type === 'text' ? e.target.value : Number(e.target.value); if (f.key === 'count') wrap.querySelectorAll('[data-a="' + a.id + '"]').forEach(n => { n.placeholder = e.target.value; }); } })),
        days.map(d => el('input', { type: 'number', min: 0, style: 'width:62px', 'data-a': a.id, 'aria-label': a.name + ' ' + d, placeholder: a.count || 0, value: counts[d] && counts[d][a.id] != null ? counts[d][a.id] : '', oninput: e => {
          counts[d] = counts[d] || {};
          if (e.target.value === '') delete counts[d][a.id]; else counts[d][a.id] = Number(e.target.value);
        } })),
        btn('Remove', () => { list.splice(i, 1); draw(); })))),
      btn('Add ' + A.label.toLowerCase(), () => { list.push(Object.assign({ id: T.uid(), name: 'New ' + A.label.toLowerCase() }, A.blank)); draw(); }));
    draw();
    open(A.plural || A.label + 's', wrap, [btn('Cancel', close), btn('Save', () => {
      const gone = (S().areas || []).filter(a => !list.some(b => b.id === a.id));
      const used = Object.values(S().weeks).some(w => w.shifts.some(s => gone.some(a => a.id === s.areaId)));
      if (used && !confirm('Some shifts use a ' + A.label.toLowerCase() + ' you removed. They will stay, without one. Continue?')) return;
      T.pushUndo();
      update(s => {
        s.areas = list; s.headcounts = counts;
        Object.keys(s.weeks).forEach(k => { if (!T.isWeekLocked(k)) s.weeks[k].shifts.forEach(x => { if (gone.some(a => a.id === x.areaId)) x.areaId = null; }); });
      });
      close();
    }, 'primary')]);
  }

  // ---------------- rules ----------------
  function editRules() {
    const values = JSON.parse(JSON.stringify(cfg())), cover = JSON.parse(JSON.stringify(R.coverageOf(PACK, S())));
    const form = el('div', { className: 'fam-form' });
    (PACK.settings || []).forEach(s => {
      let input;
      if (s.type === 'days') {
        values[s.key] = values[s.key] || [];
        input = el('div', { className: 'fam-checks' }, DOWS.map((n, i) => el('label', null, el('input', { type: 'checkbox', checked: values[s.key].includes(i), onchange: e => { values[s.key] = e.target.checked ? values[s.key].concat(i) : values[s.key].filter(x => x !== i); } }), n)));
      } else input = el('input', { type: s.type || 'number', min: 0, step: s.step || 'any', value: values[s.key], oninput: e => { values[s.key] = s.type === 'time' ? e.target.value || s.def : Number(e.target.value); } });
      form.append(el('label', null, s.label), input);
    });
    const wrap = el('div');
    const draw = () => wrap.replaceChildren(el('h4', null, 'Minimum coverage'),
      table(['Name', 'At least', 'Who', 'From', 'To', 'Days', ''], cover.map((c, i) => [
        el('input', { type: 'text', value: c.label, oninput: e => { c.label = e.target.value; } }),
        el('input', { type: 'number', min: 0, value: c.min, style: 'width:56px', oninput: e => { c.min = Number(e.target.value); } }),
        el('select', { onchange: e => { const [k, v] = e.target.value.split(':'); c.positions = k === 'p' ? [v] : null; c.cert = k === 'c' ? v : null; } },
          el('option', { value: '' }, 'Anyone'),
          c.positions && c.positions.length > 1 ? el('option', { value: 'keep', selected: true, disabled: true }, c.positions.map(positionName).join(' or ')) : null,
          (PACK.positions || []).map(p => el('option', { value: 'p:' + p.id, selected: !!(c.positions && c.positions.length === 1 && c.positions[0] === p.id) }, p.name)),
          (PACK.certs || []).map(x => el('option', { value: 'c:' + x.id, selected: c.cert === x.id }, 'Has ' + x.name))),
        el('input', { type: 'time', value: c.from, oninput: e => { c.from = e.target.value || c.from; } }),
        el('input', { type: 'time', value: c.to, oninput: e => { c.to = e.target.value || c.to; } }),
        el('select', { onchange: e => { c.days = e.target.value === 'all' ? null : e.target.value === 'wd' ? [1, 2, 3, 4, 5] : e.target.value === 'we' ? [0, 6] : [Number(e.target.value)]; } },
          [['all', 'Every day'], ['wd', 'Mon–Fri'], ['we', 'Sat–Sun']].concat(DOWS.map((n, d) => [String(d), n])).map(([v, n]) => el('option', { value: v, selected: v === (!c.days || !c.days.length ? 'all' : c.days.length === 5 ? 'wd' : c.days.length === 2 ? 'we' : String(c.days[0])) }, n))),
        btn('Remove', () => { cover.splice(i, 1); draw(); })])),
      btn('Add coverage rule', () => { cover.push({ label: 'New rule', min: 1, from: '09:00', to: '17:00', days: null }); draw(); }));
    draw();
    open('Rules', el('div', null, el('p', { className: 'note' }, PACK.rulesNote || 'Starting values are examples. Set them to your own policy and local law.'), form, wrap),
      [btn('Cancel', close), btn('Save', () => { update(s => { s.settings = values; s.coverage = cover; }); close(); }, 'primary')]);
  }

  // ---------------- hours, print, expiring ----------------
  function hours() {
    const sum = R.summary(PACK, S(), week()), pay = PACK.pay;
    const rows = sum.rows.map(r => [r.person.name, { text: r.hours, cls: 'num' }, { text: r.overtime, cls: r.overtime ? 'num bad' : 'num' }].concat(pay ? [{ text: money(r.cost), cls: 'num' }] : []));
    rows.push(['Total', { text: sum.hours, cls: 'num' }, { text: sum.overtime, cls: 'num' }].concat(pay ? [{ text: money(sum.cost), cls: 'num' }] : []));
    const num = t => ({ text: t, cls: 'num' });
    const seen = P.checkIns(S()).filter(c => { const d = localDate(c.in || c.out); return d >= week() && d <= R.addDays(week(), 6); });
    open('Hours, ' + range(), el('div', null, table([V.person, num('Hours'), num('Overtime')].concat(pay ? [num('Est. cost')] : []), rows),
      pay ? el('p', { className: 'note', style: 'margin-top:12px' }, 'Estimate only: overtime is counted weekly at 1.5×. Not a payroll record.') : null,
      seen.length ? el('div', null, el('h4', null, 'Phone check-ins'), table([V.person, 'In', 'Out', num('Hours')], seen.map(c => [personName(c.personId), stamp(c.in), stamp(c.out), { text: c.hours == null ? 'Open' : c.hours, cls: 'num' }]))) : null),
      [btn('Save as CSV', () => csv('hours-' + week() + '.csv', [[V.person, 'Hours', 'Overtime'].concat(pay ? ['Rate', 'Estimated cost'] : [])].concat(sum.rows.map(r => [r.person.name, r.hours, r.overtime].concat(pay ? [Number(r.person.rate) || 0, r.cost] : [])))), 'primary')]);
  }
  const localDate = iso => { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const stamp = iso => iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'Missing';
  function printWeek() {
    const days = Array.from({ length: 7 }, (_, i) => i), shifts = R.weekShifts(S(), week());
    print(...printHead(S().title, range()), table([V.person].concat(days.map(d => niceDate(R.addDays(week(), d)))),
      S().people.map(p => [p.name].concat(days.map(d => el('div', null, shifts.filter(s => s.personId === p.id && s.day === d).sort((a, b) => a.slot - b.slot)
        .map(s => el('div', null, timeSpan(s), describe(s) ? el('div', null, describe(s)) : null))))))));
  }
  function expiring() {
    const list = R.expiring(PACK, S(), T.today(), 60);
    open('Expiring in the next 60 days', list.length ? table([V.person, 'Qualification', 'Expires'], list.map(x => [x.person.name, x.cert.name, { text: x.date + (x.expired ? ' (expired)' : ''), cls: x.expired ? 'bad' : '' }]))
      : el('p', null, 'Nothing is expired or about to expire.'));
  }

  // Who is where, hour by hour, against what each area needs.
  function board(dayIndex) {
    const c = cfg(), day = dayIndex == null ? Math.max(0, Array.from({ length: 7 }, (_, i) => R.addDays(week(), i)).indexOf(T.today())) : dayIndex;
    const date = R.addDays(week(), day), [from, to] = R.windowOn(PACK, day, c.openFrom || '00:00', c.openTo || '00:00');
    const all = R.around(S(), week()), slots = [];
    for (let t = from; t < to; t += 60) slots.push(t);
    const rows = (S().areas || []).map(a => {
      const need = R.ratioNeed(PACK, R.headcount(S(), date, a), a);
      return [a.name, { text: need, cls: 'num' }].concat(slots.map(t => {
        const list = all.filter(x => x.areaId === a.id && R.countsInRatio(PACK, x)), short = R.gaps(t, Math.min(t + 60, to), list, need);
        const have = short.length ? Math.min(...short.map(g => g.min)) : new Set(list.filter(x => R.absStart(x) < t + 60 && R.absEnd(x) > t).map(x => x.personId)).size;
        return { text: have, cls: 'num ' + (!need ? '' : short.length ? 'bad' : 'good') };
      }));
    });
    open(PACK.ratio.board || 'Staffing board', el('div', null,
      el('div', { className: 'fam-line' }, el('select', { 'aria-label': 'Day', onchange: e => board(Number(e.target.value)) }, Array.from({ length: 7 }, (_, i) => el('option', { value: i, selected: i === day }, niceDate(R.addDays(week(), i))))), el('span', { className: 'note' }, 'Lowest number of ' + (PACK.ratio.staffWord || 'staff') + ' on during each hour. Red is short.')),
      table([PACK.areas.label, { text: 'Need', cls: 'num' }].concat(slots.map(t => ({ text: R.clockAt(PACK, t), cls: 'num' }))), rows)));
  }

  // ---------------- copy last week, sample, backup ----------------
  function copyLast() {
    const from = R.weekShifts(S(), R.addDays(week(), -7));
    if (!from.length) { alert('Last week has no shifts to copy.'); return; }
    let skipped = 0, added = 0;
    edit(s => {
      const list = T.ensureWeek(week()).shifts;
      from.slice().sort((a, b) => R.absStart(a) - R.absStart(b)).forEach(x => {
        if (!s.people.some(p => p.id === x.personId)) { skipped++; return; }
        R.place(list, Object.assign(JSON.parse(JSON.stringify(x)), { id: T.uid() }), T.maxLanes) ? added++ : skipped++;
      });
    });
    if (skipped) alert(added + ' copied. ' + skipped + ' skipped because they would double-book someone.');
  }
  // Pack samples are written as [person, weekday, "HH:MM", hours, position, area, fields].
  function loadSample() {
    const smp = PACK.sample;
    if (!smp || S().people.length || T.blockIfLocked()) return;
    const colors = ['#c79ac2', '#a8d5a0', '#a9c0ea', '#e79a8f', '#f5dd8e', '#9fd8d8', '#e3b7e0', '#d7c4a0', '#b9d3f2', '#c9dd9a'];
    update(s => {
      s.organization = smp.organization;
      s.people = smp.people.map((p, i) => Object.assign({ id: T.uid(), color: colors[i % colors.length] }, JSON.parse(JSON.stringify(p))));
      s.people.forEach(p => Object.keys(p.certs || {}).forEach(k => { if (typeof p.certs[k] === 'number') p.certs[k] = R.addDays(T.today(), p.certs[k]); }));
      if (!(s.areas || []).length) s.areas = JSON.parse(JSON.stringify(smp.areas || (PACK.areas && PACK.areas.defaults) || []));
      const list = T.ensureWeek(week()).shifts;
      smp.shifts.forEach(([who, dow, at, hrs, positionId, areaId, fields]) => {
        const slot = R.slotOf(PACK, R.toMin(at)), day = (dow - (PACK.weekStart == null ? 5 : PACK.weekStart) + 7) % 7 - (R.toMin(at) < R.startMin(PACK) ? 1 : 0);
        if (day < 0) return;
        R.place(list, { id: T.uid(), day, slot, durMin: hrs * 60, personId: (s.people.find(p => p.name === who) || {}).id, positionId: positionId || null, areaId: areaId || null, fields: fields || {} }, T.maxLanes);
      });
    });
  }
  function backup() { download(PACK.id + '-backup-' + T.today() + '.json', JSON.stringify({ format: 'detail.backup', pack: PACK.id, state: S() }, null, 2), 'application/json'); }
  function restore() {
    pickFile(d => {
      const st = d && d.format === 'detail.backup' ? d.state : null;
      const ok = st && Array.isArray(st.people) && st.weeks && typeof st.weeks === 'object' && Object.entries(st.weeks).every(([k, w]) => R.isDate(k) && w && Array.isArray(w.shifts) &&
        w.shifts.every(s => s && Number.isFinite(s.day) && Number.isFinite(s.slot) && Number.isFinite(s.durMin))) && st.people.every(p => p && typeof p.id === 'string' && typeof p.name === 'string');
      if (!ok) { alert('This is not a ' + PACK.product.name + ' backup.'); return; }
      if (d.pack !== PACK.id) { alert('This backup was made by a different Detail app, so its rules and positions would not match.'); return; }
      if (!confirm('Replace everything here with this backup? The current schedule will be overwritten.')) return;
      close(); T.replaceState(st);
    });
  }

  // ---------------- publish ----------------
  const orgId = () => { if (!S().orgId) S().orgId = crypto.randomUUID(); return S().orgId; };
  const log = () => (S().published = S().published || {});
  function snapshot(version, person, ownOnly) {
    orgId();
    return P.buildSnapshot(PACK, S(), week(), { version, now: new Date().toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, forPerson: person || null, ownOnly });
  }
  const syncError = code => ({ 'not-configured': 'No server is connected yet.', unreachable: 'The server could not be reached.', 'http-401': 'The server rejected the access token.' })[code] || 'The server refused the request (' + code + ').';
  async function publish(msg) {
    const last = log()[week()], errors = issues.filter(i => i.sev === 'error').length;
    const st = await window.syncAPI.status();
    const who = el('select', { 'aria-label': 'Who the file is for' }, options(S().people, null, 'Everyone (they pick their name)'));
    const own = el('input', { type: 'checkbox' });
    open('Publish ' + range(), el('div', null,
      msg ? el('div', { className: 'fam-msg' }, msg) : null,
      el('p', null, last ? 'Version ' + last.version + ' was published ' + new Date(last.at).toLocaleString() + '.' : 'This week has not been published.'),
      errors ? el('p', { style: 'color:#ff8a7d' }, errors + ' problem' + (errors === 1 ? '' : 's') + ' still open in Checks.') : null,
      el('p', { className: 'note' }, 'Published schedules contain names, times, positions and ' + (PACK.areas ? (PACK.areas.plural || 'areas').toLowerCase() : 'areas') + ' only. Pay, contact details, qualifications and time off stay on this computer.'),
      el('h4', null, 'Phone file'),
      el('p', { className: 'note' }, 'Until a server is connected, send this file to people and they open it in the Detail Team app.'),
      el('div', { className: 'fam-line' }, who, el('label', { className: 'fam-line' }, own, 'Only their own shifts'),
        btn('Save phone file', () => {
          if (own.checked && !who.value) { alert('Choose a person first.'); return; }
          const v = bump();
          download('schedule-' + week() + (who.value ? '-' + personName(who.value).replace(/[^\w]+/g, '-') : '') + '.json', JSON.stringify(snapshot(v, who.value, own.checked), null, 2), 'application/json');
          publish('Version ' + v + ' saved to your downloads.');
        })),
      el('h4', null, 'Server'), el('p', { className: 'note' }, st.configured ? 'Connected to ' + st.baseUrl : 'Not connected. Publishing works through phone files for now.')),
      [btn('Server settings', connection), st.configured ? btn('Publish to phones', async () => {
        const v = ((log()[week()] || {}).version || 0) + 1, res = await window.syncAPI.publish(snapshot(v));
        if (res.ok) bump();
        publish(res.ok ? 'Version ' + v + ' is live.' : syncError(res.code) + ' Nothing was published.');
      }, 'primary') : null].filter(Boolean));
  }
  function bump() { const v = ((log()[week()] || {}).version || 0) + 1; update(() => { orgId(); log()[week()] = { version: v, at: new Date().toISOString() }; }); return v; }
  async function connection() {
    const st = await window.syncAPI.status();
    const url = el('input', { type: 'url', value: st.baseUrl, placeholder: 'https://', style: 'width:300px' }), token = el('input', { type: 'password', style: 'width:300px', autocomplete: 'off' });
    const save = async (u, t) => { const r = await window.syncAPI.configure({ baseUrl: u, token: t }); if (r.ok) publish(u ? 'Server saved.' : 'Server disconnected.'); else alert({ 'bad-url': 'Use an https:// address.', 'bad-token': 'The access token looks too short.', 'no-secure-storage': 'This computer has no secure storage for the token, so it was not saved.' }[r.code]); };
    open('Server settings', el('div', null, el('p', { className: 'note' }, 'The access token is encrypted on this computer.'), el('div', { className: 'fam-form' }, el('label', null, 'Address'), url, el('label', null, 'Access token'), token)),
      [st.configured ? btn('Disconnect', () => save('', '')) : null, btn('Save', () => save(url.value.trim(), token.value.trim()), 'primary')].filter(Boolean));
  }

  // ---------------- requests ----------------
  async function requests(msg) {
    const st = await window.syncAPI.status();
    const list = (S().requests || []).filter(r => r.type !== 'clock').slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.createdAt.localeCompare(a.createdAt));
    const what = r => {
      if (r.type === 'timeOff') return 'Time off ' + niceDate(r.from) + (r.to !== r.from ? ' to ' + niceDate(r.to) : '');
      if (r.type === 'availability') return r.unavailable.length ? 'Not available on ' + r.unavailable.map(d => DOWS[d]).join(', ') : 'Available every day';
      const s = R.weekShifts(S(), r.week).find(x => x.id === r.shiftId);
      return 'Give up ' + (s ? niceDate(R.dateAt(PACK, r.week, R.absStart(s))) + ' ' + timeSpan(s) : 'a shift that no longer exists') + (r.toPersonId ? ' to ' + personName(r.toPersonId) : '');
    };
    const act = async (r, status, to) => {
      let res;
      if (status === 'approved' && r.type === 'swap') T.pushUndo();
      update(s => { res = status === 'approved' ? P.approve(PACK, s, r.id, { isLocked: T.isWeekLocked, toPersonId: to }) : P.decline(s, r.id); });
      if (!res.ok) { requests(res.reason); return; }
      const sent = st.configured ? await window.syncAPI.decide(orgId(), r.id, status) : { ok: true };
      requests(sent.ok ? '' : 'Saved here, but not sent to their phone. ' + syncError(sent.code));
    };
    const actions = r => {
      if (r.status !== 'pending') return { text: r.status === 'approved' ? 'Approved' : 'Declined', cls: r.status === 'approved' ? 'good' : '' };
      const pick = r.type === 'swap' && !r.toPersonId ? el('select', { 'aria-label': 'Who takes it' }, options(S().people.filter(p => p.id !== r.personId), null, 'Who takes it?')) : null;
      return el('div', { className: 'fam-line' }, pick, btn('Approve', () => act(r, 'approved', pick && pick.value), 'primary'), btn('Decline', () => act(r, 'declined')));
    };
    open('Requests', el('div', null, msg ? el('div', { className: 'fam-msg' }, msg) : null,
      list.length ? table([V.person, 'Request', 'Note', ''], list.map(r => [personName(r.personId), what(r), r.note, actions(r)]))
        : el('p', null, 'No requests yet. They arrive here from the phone app.')),
      [btn('Open requests file', () => pickFile(d => { let res; update(s => { res = P.ingest(s, d); }); requests(res.ok ? res.added + ' added' + (res.skipped ? ', ' + res.skipped + ' already here or not valid' : '') + '.' : res.reason); })),
        st.configured ? btn('Check for new', async () => {
          const res = await window.syncAPI.pull(orgId(), S().requestCursor);
          if (!res.ok) { requests(syncError(res.code)); return; }
          let added = 0;
          update(s => { (Array.isArray(res.data && res.data.envelopes) ? res.data.envelopes : []).forEach(e => { const g = P.ingest(s, e); if (g.ok) added += g.added; }); if (typeof res.data.cursor === 'string') s.requestCursor = res.data.cursor; });
          requests(added + ' new.');
        }, 'primary') : null].filter(Boolean));
  }

  // ---------------- toolbar & sidebar ----------------
  const api = { PACK, R, V, S, week, cfg, el, btn, table, open, close, edit, update, csv, print, printHead, range, niceDate, timeSpan, describe, personName, areaName, positionName, money, uid: T.uid, maxLanes: T.maxLanes, ensureWeek: T.ensureWeek, isWeekLocked: T.isWeekLocked, today: T.today, options };
  const menu = el('div', { className: 'week-menu-panel' });
  [].concat((X.tools || []).map(t => [t.label, () => t.run(api)]), (X.tools || []).length ? [null] : [],
    PACK.ratio ? [[PACK.ratio.board || 'Staffing board', () => board()]] : [], [['Hours', hours], ['Print week', printWeek]], PACK.certs ? [['Expiring qualifications', expiring]] : [], [null],
    PACK.areas ? [[PACK.areas.plural || PACK.areas.label + 's', editAreas]] : [], [['Rules', editRules], null, ['Save backup', backup], ['Restore backup', restore]])
    .forEach(i => menu.append(i ? el('div', { className: 'week-menu-item', tabIndex: 0, role: 'button', onclick: () => { menu.classList.remove('open'); i[1](); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } } }, i[0]) : el('div', { className: 'week-menu-sep' })));
  const toolsBtn = btn('Tools ▾', e => { e.stopPropagation(); menu.classList.toggle('open'); });
  const toolsWrap = el('div', { className: 'week-menu' }, toolsBtn, menu);
  document.addEventListener('click', e => { if (!toolsWrap.contains(e.target)) menu.classList.remove('open'); });
  const reqBtn = btn('Requests', () => requests());
  $('team-clear-week').before(btn('Copy last week', copyLast));
  document.querySelector('#toolbar .spacer.team-only').after(el('div', { className: 'grp team-only' }, toolsWrap, reqBtn, btn('Publish', () => publish(), 'primary')));
  const checks = el('div', { className: 'fam-box' }), stats = el('div', { className: 'fam-box' }), sample = el('div', { className: 'fam-box' });
  $('team-sidebar').append(sample, stats, checks);

  let issues = [], timer = null;
  function refresh() {
    const s = S(), sum = R.summary(PACK, s, week()), c = cfg();
    issues = R.evaluate(PACK, s, week(), X.rules);
    checks.replaceChildren(el('h3', null, 'Checks', el('span', null, issues.length ? String(issues.length) : '')),
      ...(issues.length ? issues.slice(0, 40).map(i => el('button', { className: 'fam-issue ' + i.sev, onclick: () => { if (i.day != null) T.openDay(i.day); } }, el('b', null, i.day == null ? 'Week' : DOWS[R.dowOf(R.addDays(week(), i.day))]), el('span', null, i.msg)))
        : [el('div', { className: 'fam-quiet' }, R.weekShifts(s, week()).length ? 'No problems found.' : 'Add shifts and problems will show here.')]),
      issues.length > 40 ? el('div', { className: 'fam-quiet' }, issues.length - 40 + ' more') : '');
    const stat = (label, value, over) => el('div', { className: 'fam-stat' + (over ? ' over' : '') }, el('span', null, label), el('b', null, value));
    stats.replaceChildren(el('h3', null, 'This week'), stat('Hours', String(sum.hours)),
      PACK.pay ? stat('Est. labor', money(sum.cost)) : '',
      PACK.pay && c.laborBudget ? stat('Budget left', money(c.laborBudget - sum.cost), sum.cost > c.laborBudget) : '',
      ...((X.stats && X.stats(api, sum)) || []).map(x => stat(x[0], x[1], x[2])));
    sample.style.display = s.people.length || !PACK.sample ? 'none' : '';
    sample.replaceChildren(el('div', { className: 'fam-quiet', style: 'margin-bottom:8px' }, 'Add your own people, or look around with made-up data first.'), btn('Load sample week', loadSample));
    const n = (s.requests || []).filter(r => r.status === 'pending').length;
    reqBtn.textContent = n ? 'Requests (' + n + ')' : 'Requests';
    reqBtn.classList.toggle('active-toggle', n > 0);
    document.querySelectorAll('#team-day-headers-row .team-day-header').forEach((h, d) => {
      const mine = issues.filter(i => i.day === d), bad = mine.some(i => i.sev === 'error'), old = h.querySelector('.fam-badge');
      if (old) old.remove();
      if (mine.length) h.append(el('div', { className: 'fam-badge' + (bad ? '' : ' warn') }, mine.length + (mine.length === 1 ? ' check' : ' checks')));
    });
  }

  // ---------------- hooks called by Team mode ----------------
  window.DetailFamily = {
    changed() { clearTimeout(timer); timer = setTimeout(refresh, 0); },
    prepareShift(s) {
      const p = S().people.find(x => x.id === s.personId);
      s.positionId = (p && p.positions && p.positions[0]) || null; s.areaId = null; s.fields = {};
    },
    personRow(row, p) { row.append(el('button', { className: 'fam-info', title: 'Edit ' + p.name, 'aria-label': 'Edit ' + p.name, onclick: e => { e.stopPropagation(); profile(p); } }, 'Edit')); },
    shiftCard(card, s) {
      const line = [describe(s)].concat((PACK.shiftFields || []).filter(f => f.card && s.fields && s.fields[f.key]).map(f => s.fields[f.key])).filter(Boolean).join(' · ');
      if (line && s.durMin >= 60) card.append(el('span', { className: 'fam-sub', title: line }, line));
    },
    popover(box, s) {
      const field = (label, node) => el('label', null, label, node);
      const set = fn => { if (!edit(() => fn())) window.DetailFamily.popover(box, s); };
      const time = el('input', { type: 'time', step: 300, value: R.hhmm(R.startMin(PACK) + s.slot * 60), onchange: e => {
        const slot = R.slotOf(PACK, R.toMin(e.target.value || R.hhmm(R.startMin(PACK) + s.slot * 60))), no = m => { alert(m); e.target.value = R.hhmm(R.startMin(PACK) + s.slot * 60); };
        if (slot + s.durMin / 60 > 24) return no('That would run past the end of the day. Shorten the ' + V.shift.toLowerCase() + ' first.');
        if (T.personOverlap(s.day, s.personId, slot, s.durMin, s.id)) return no('That person is already scheduled at that time.');
        if (T.laneConflict(s.day, s.lane, slot, s.durMin, s.id)) {
          const lane = R.freeLane(R.weekShifts(S(), week()), Object.assign({}, s, { slot }), T.maxLanes);
          if (lane < 0) return no('That time is full.');
          return set(() => { s.slot = slot; s.lane = lane; });
        }
        set(() => { s.slot = slot; });
      } });
      const cover = el('div', { className: 'fam-cover' });
      box.replaceChildren(field('Starts', time),
        PACK.positions ? field(V.position, el('select', { onchange: e => set(() => { s.positionId = e.target.value || null; }) }, options(PACK.positions, s.positionId, 'None'))) : '',
        PACK.areas ? field(PACK.areas.label, el('select', { onchange: e => set(() => { s.areaId = e.target.value || null; }) }, options(S().areas || [], s.areaId, 'None'))) : '',
        ...(PACK.shiftFields || []).map(f => field(f.label, el('input', { type: f.type || 'text', maxLength: 200, value: (s.fields && s.fields[f.key]) || '', onchange: e => set(() => { s.fields = s.fields || {}; s.fields[f.key] = e.target.value; }) }))),
        btn('Who can cover?', () => {
          if (cover.childNodes.length) { cover.replaceChildren(); return; }
          const list = R.whoCanCover(PACK, S(), week(), s);
          cover.replaceChildren(...(list.length ? list.map(c => el('button', { disabled: c.blocked, onclick: () => { if (edit(() => { s.personId = c.person.id; })) T.hidePopover(); } },
            c.person.name + ' (' + c.hours + 'h)', el('small', null, c.issues.length ? c.issues[0].msg : 'Free and qualified'))) : [el('span', { className: 'fam-quiet' }, 'Nobody else is on the roster.')]));
        }), cover);
    }
  };

  // ---------------- brand and words ----------------
  const root = document.documentElement.style, theme = PACK.theme || {};
  [['--accent', theme.accent], ['--accent-dark', theme.accentDark], ['--accent-ink', theme.accentInk], ['--bg', theme.bg], ['--panel', theme.panel], ['--panel-2', theme.panel2], ['--line', theme.line], ['--brand-black', theme.brand]].forEach(([k, v]) => { if (v) root.setProperty(k, v); });
  document.title = PACK.product.name;
  document.querySelector('.brand-name').textContent = PACK.product.name;
  document.querySelector('.brand-sub').textContent = PACK.product.tagline;
  document.querySelector('.brand-mark span').textContent = PACK.product.mark;
  document.querySelector('.brand-lockup').title = PACK.product.name + ' by Campaigner Studios';
  const ws = PACK.weekStart == null ? 5 : PACK.weekStart;
  $('team-week-label').textContent = 'Week (' + DOWS[ws] + '–' + DOWS[(ws + 6) % 7] + ')';
  $('team-roster-label').textContent = V.people + ' (drag into a day)';
  $('team-add-person').textContent = '+ Add ' + V.person.toLowerCase();
  document.body.classList.add('family');
  T.setMode(true);
  refresh();
  window.__detailFamilyTest = { loadSample, refresh, issues: () => issues, profile, editAreas, editRules, hours, printWeek, publish, requests, api, snapshot, close, board };
})();
