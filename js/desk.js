'use strict';
// The Mac page: prepare an exam, print, and look at the results.
(() => {
  const { esc, fmtId, time, seg, by, matches, collator, download, fileName } = EC.ui;
  const R = EC.roster, P = EC.plan, C = EC.checkins;
  const $ = (id) => document.getElementById(id);
  const PLAN_KEY = 'exam-checkin:last-plan-2'; // the room only, no student data

  const remembered = () => { try { return localStorage.getItem(PLAN_KEY) || ''; } catch { return ''; } };
  const ui = { nav: 'prepare', selKey: '', selSeat: '', sort: ['last', 1] };
  const draft = { examId: '', mode: 'slips', planText: remembered(), rosterName: '', rows: null, cols: null, order: 'first-last', students: [], problems: [], dirty: false };
  let plan = P.parse(draft.planText);

  // ---------- Prepare ----------
  function rebuild() {
    const seats = new Map(R.withKeys(draft.students).filter((s) => s.seat).map((s) => [s.key, s.seat]));
    const c = draft.cols;
    ({ students: draft.students, problems: draft.problems } = c.id >= 0 && c.last >= 0 ? R.build(draft.rows, c, draft.order) : { students: [], problems: [] });
    draft.students = R.withKeys(draft.students).map(({ key, ...s }) => (seats.has(key) ? { ...s, seat: seats.get(key) } : s));
  }

  // Seats drawn earlier stay as they are; drawing again is always a decision.
  function seatProblem() {
    if (draft.mode === 'none') return '';
    if (plan.errors.length) return 'Correct the floor plan first.';
    if (!plan.seats.length) return 'The floor plan has no seats.';
    if (draft.mode !== 'assigned' || !draft.students.length) return '';
    if (plan.seats.length < draft.students.length) return 'There are not enough seats.';
    const given = draft.students.map((s) => s.seat);
    if (given.some((s) => !plan.seats.includes(s)) || new Set(given).size < given.length) return 'The roster or the floor plan has changed since the seats were drawn. Draw the seats again.';
    return '';
  }
  function drawIfNew() {
    if (draft.mode === 'assigned' && !plan.errors.length && draft.students.length && plan.seats.length >= draft.students.length && !draft.students.some((s) => s.seat)) draft.students = P.draw(draft.students, plan.seats);
  }

  function renderRoster() {
    const box = $('rosterInfo');
    if (!draft.rows) {
      box.innerHTML = draft.students.length ? `<p><b>${draft.students.length} students</b> from the exam file. Choose a CSV file to replace them.</p>` : '<p class="muted">Needs a student number and a name for each student, for example the columns registration, firstname and lastname.</p>';
      return;
    }
    const { cols, rows } = draft, width = Math.max(...rows.map((r) => r.length));
    const label = (i) => (cols.hasHeader ? rows[0][i] : '') || `Column ${i + 1}${cols.hasHeader ? '' : ` (${rows[0][i] || 'empty'})`}`;
    const pick = (key, text) => `<label class="field" style="margin:6px 0">${text}<select data-col="${key}"><option value="-1">Choose…</option>${Array.from({ length: width }, (_, i) => `<option value="${i}" ${cols[key] === i ? 'selected' : ''}>${esc(label(i))}</option>`).join('')}</select></label>`;
    const oneName = cols.last >= 0 && cols.last === cols.first;
    const noComma = oneName && rows.slice(cols.hasHeader ? 1 : 0).some((r) => r[cols.last] && !r[cols.last].includes(','));
    const ex = draft.students[0];
    box.innerHTML = `<p><b>${esc(draft.rosterName)}</b> · ${draft.students.length} students</p>
      <div class="columns">${pick('id', 'Student number')}${pick('last', 'Last name')}${pick('first', 'First name')}</div>
      <label class="opt"><input type="checkbox" id="hasHeader" ${cols.hasHeader ? 'checked' : ''}><span>The first line holds the column names</span></label>
      ${noComma ? `<label class="field">Names without a comma are written<select id="order"><option value="first-last">First name, then last name</option><option value="last-first" ${draft.order === 'last-first' ? 'selected' : ''}>Last name, then first name</option></select></label>` : ''}
      ${ex ? `<p class="muted">First student: last name “${esc(ex.last)}”, first name “${esc(ex.first)}”, number ${esc(fmtId(ex.id)) || 'missing'}</p>` : '<p class="status warn">Choose the columns above.</p>'}
      ${draft.problems.length ? `<div class="status warn"><b>Please check ${draft.problems.length} ${draft.problems.length === 1 ? 'row' : 'rows'}</b><ul class="plain scroll">${draft.problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
  }

  function renderPrepare() {
    renderRoster();
    const opt = (v, t, d) => `<label class="opt"><input type="radio" name="mode" value="${v}" ${draft.mode === v ? 'checked' : ''}><span>${t}<br><span class="muted">${d}</span></span></label>`;
    $('modes').innerHTML = opt('none', 'No seats', 'Only check who is there.')
      + opt('slips', 'Shuffled slips', 'Print slips, shuffle them, scan one per student.')
      + opt('assigned', 'Assigned beforehand', 'Seats are drawn here. The phone shows the seat at check-in.');
    $('planBox').hidden = draft.mode === 'none';
    renderPlan();
  }

  function renderPlan() {
    const n = draft.students.length, free = plan.seats.length - n, problem = seatProblem();
    const blocked = !n ? 'Choose a roster first.' : !$('name').value.trim() ? 'Give the exam a name.' : problem;
    renderPlanList();
    const planOk = draft.mode !== 'none' && !plan.errors.length && plan.seats.length;
    $('save').innerHTML = `<div class="row"><button class="btn primary" data-do="saveExam" ${blocked ? 'disabled' : ''}>Save exam file for the phones</button></div>
      ${blocked ? `<p class="muted">${blocked}</p>` : '<p class="muted">Send the same file to every phone, for example with AirDrop.</p>'}
      <div class="row">${draft.mode === 'slips' ? `<button class="btn" data-do="printSlips" ${planOk ? '' : 'disabled'}>Print seat slips</button>` : ''}
      ${draft.mode === 'assigned' ? `<button class="btn" data-do="draw" ${planOk && n && free >= 0 ? '' : 'disabled'}>Draw seats again</button><button class="btn" data-do="printList" ${problem || !n ? 'disabled' : ''}>Print seat list</button>` : ''}
      ${draft.mode !== 'none' ? `<button class="btn" data-do="picture" ${planOk ? '' : 'disabled'}>Save empty plan as picture</button><button class="btn" data-do="savePlan" ${planOk ? '' : 'disabled'}>Save plan as text file</button>` : ''}</div>`;
    if (draft.mode === 'none') { $('right').innerHTML = '<section class="muted">This exam has no floor plan.</section>'; return; }
    const at = new Map(draft.mode === 'assigned' ? draft.students.filter((s) => s.seat).map((s) => [s.seat, { ...s, cls: 'expected' }]) : []);
    const warn = draft.mode === 'assigned' && problem || (n && free < 0);
    $('right').innerHTML = `<p class="status ${plan.errors.length ? 'danger' : warn ? 'warn' : ''}">${plan.errors.length ? plan.errors.map(esc).join('<br>')
      : `${plan.seats.length} seats and ${plan.spares.length} spare${n ? ` for ${n} students. ${free < 0 ? `${-free} seats are missing.` : `${free} stay free.`}` : '.'}${warn && free >= 0 ? ' ' + problem : ''}`}</p>${EC.room.html(plan, at)}`;
  }

  // ---------- Plans from the folder plans/ ----------
  const PLANS_KEY = 'exam-checkin:plans'; // copy for use without internet
  let plans = [], planNote = '', savedPlan = '';
  const tidy = (text) => text.replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).join('\n').trim();
  const currentPlan = () => plans.find((p) => tidy(p.text) === tidy(draft.planText));

  function renderPlanList() {
    const now = currentPlan();
    $('plans').innerHTML = `${now ? '' : `<option value="">${draft.planText.trim() ? 'Your own plan' : 'Choose…'}</option>`}${plans.map((p) => `<option ${p === now ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}`;
    $('plans').disabled = !plans.length;
    $('planNote').textContent = planNote;
  }

  async function loadPlans() {
    // Not from the offline copy: plans change without a new app version.
    const get = async (file) => { const r = await fetch(`plans/${file}`, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.text(); };
    try {
      let names;
      const list = await get('index.json');
      try { names = JSON.parse(list); } catch {
        // Local preview without Jekyll: take the names from the server's folder page.
        names = [...(await get('')).matchAll(/href="([^"/]+\.txt)"/g)].map((m) => decodeURIComponent(m[1]));
      }
      plans = await Promise.all(names.map(async (f) => ({ name: f.replace(/\.txt$/i, '').normalize('NFC'), text: (await get(encodeURIComponent(f))).replace(/^\uFEFF/, '') })));
      plans.sort(by('name'));
      try { localStorage.setItem(PLANS_KEY, JSON.stringify(plans)); } catch { /* only for offline use */ }
    } catch {
      try { plans = JSON.parse(localStorage.getItem(PLANS_KEY)) || []; } catch { plans = []; }
      planNote = plans.length ? 'No connection: these are the plans from your last visit.' : 'The list of plans could not be loaded. You can type a plan below.';
    }
    // First visit: start with the first plan of the list.
    if (!draft.planText.trim() && plans.length) { draft.planText = $('plan').value = plans[0].text.trimEnd(); plan = P.parse(draft.planText); drawIfNew(); }
    renderPlan();
  }

  function choosePlan(name) {
    const next = plans.find((p) => p.name === name), text = tidy(draft.planText);
    if (next && (!text || currentPlan() || text === savedPlan || confirm('Your floor plan is not saved as a text file. Replace it?'))) { $('plan').value = next.text.trimEnd(); planEdited(); }
    else renderPlanList();
  }

  async function openRoster(file) {
    const rows = EC.csv.parse(EC.csv.decode(await file.arrayBuffer()));
    if (/\.(xlsx?|numbers)$/i.test(file.name) || !rows.length) { alert('Please choose a CSV file. In Excel or Numbers, export the table as CSV first.'); return; }
    Object.assign(draft, { rows, cols: R.guessColumns(rows), rosterName: file.name, dirty: true });
    rebuild(); drawIfNew(); renderPrepare();
  }
  async function openExam(file) {
    let e; try { e = R.readExam(await file.text()); } catch (x) { alert(x.message); return; }
    if (draft.dirty && !confirm('Replace what you have entered here?')) return;
    Object.assign(draft, { examId: e.examId, mode: e.mode, rows: null, cols: null, problems: [], students: e.students.map(({ key, ...s }) => s), dirty: false });
    if (e.plan) draft.planText = e.plan;
    plan = P.parse(draft.planText); $('plan').value = draft.planText; $('name').value = e.name;
    renderPrepare();
  }

  function print(html) { $('print').innerHTML = html; window.print(); }
  function qr(text) {
    const el = document.createElement('div');
    new QRCode(el, { text, width: 256, height: 256, useSVG: true, correctLevel: QRCode.CorrectLevel.M });
    return el.querySelector('svg').outerHTML;
  }

  // ---------- Results ----------
  let res = null, view = null, resPlan = null;

  async function openResults(files) {
    const good = res ? [res] : [], bad = [];
    for (const f of files) {
      try { const x = C.readFile(await f.text()); C.join([...good, x]); good.push(x); }
      catch (e) { bad.push(`${f.name}: ${e.message}`); }
    }
    if (good.length) { res = C.join(good); ui.unsaved ||= files.length > bad.length; }
    renderResults(bad);
  }

  function renderResults(bad = []) {
    if (!res) { $('messages').innerHTML = bad.map((b) => `<p class="status danger">${esc(b)}</p>`).join(''); return; }
    view = C.combine(res); resPlan = P.parse(res.exam.plan);
    const { people, conflicts } = view, seats = res.exam.mode !== 'none';
    const present = people.filter((p) => p.in);
    $('summary').innerHTML = `<b>${esc(res.exam.name)}: ${present.length} of ${people.length} present</b><br>
      <span class="muted">${res.logs.map((l) => `${esc(l.phone)}: ${[...C.people(res.exam, l.events).values()].filter((p) => p.in).length}`).join(' · ')}</span>
      <div class="row" style="margin-bottom:0"><button class="btn" data-do="exportCsv">Export CSV</button><button class="btn" data-do="saveMerged">Save merged file</button></div>`;
    const name = (p) => esc(`${p.first} ${p.last}`);
    $('messages').innerHTML = bad.map((b) => `<p class="status danger">${esc(b)}</p>`).join('') + (conflicts.length ? `<form id="conflicts" class="status warn"><b>Please decide</b>${conflicts.map((c, i) => `<fieldset><legend>${c.type === 'seat' ? `Seat ${esc(c.seat)} was given out ${c.options.length} times. Who sits there?` : `${name(c.person)} was checked in on several phones. Which seat is right?`}</legend>
      ${c.options.map((o, k) => `<label class="opt"><input type="radio" name="c${i}" value="${k}"><span>${c.type === 'seat' ? `${name(o)} <span class="muted">(${esc(o.phone || 'changed here')}, ${o.t ? time(o.t) : ''})</span>` : `${esc(o.seat)} <span class="muted">(${esc(o.phone)}, ${time(o.t)})</span>`}</span></label>`).join('')}</fieldset>`).join('')}
      <button class="btn primary" type="submit">Save decisions</button> <span class="muted">Others lose the seat; you can give them one below.</span></form>` : '');
    const clash = new Set(conflicts.filter((c) => c.type === 'seat').map((c) => c.seat));
    const at = new Map(present.filter((p) => p.seat).map((p) => [p.seat, { ...p, cls: clash.has(p.seat) ? 'conflict' : 'taken' }]));
    $('resRoom').innerHTML = seats ? EC.room.html(resPlan, at, ui.selSeat) : '';
    renderPerson(at, seats);
    $('tableBox').hidden = false;
    renderTable();
  }

  function renderPerson(at, seats) {
    const p = view.people.find((x) => x.key === ui.selKey);
    if (!p) { $('person').innerHTML = `<span class="muted">${ui.selSeat ? `${esc(ui.selSeat)} is free.` : seats ? 'Click a seat or a student.' : 'Click a student to correct the entry.'}</span>`; return; }
    const options = [...resPlan.seats, ...resPlan.spares].filter((s) => s === p.seat || !at.has(s));
    $('person').innerHTML = `<b>${esc(`${p.first} ${p.last}`)}</b><span class="mono">${esc(fmtId(p.id))}</span>
      <label><input type="checkbox" id="editIn" ${p.in ? 'checked' : ''}> present</label>
      ${seats ? `<label>Seat <select id="editSeat" ${p.in ? '' : 'disabled'}><option value="">none</option>${options.map((s) => `<option ${s === p.seat ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}
      ${p.note ? `<span class="chip warn">${esc(p.note)}</span>` : ''}${p.edit ? '<span class="chip">changed here</span>' : ''}`;
  }

  const columns = () => [['last', 'Last name'], ['first', 'First name'], ['id', 'Number'], ['seat', 'Seat'], ['t', 'Time'], ['phone', 'Phone'], ['note', 'Note']].filter(([k]) => k !== 'seat' || res.exam.mode !== 'none');
  function renderTable() {
    const [k, dir] = ui.sort, order = by('last', 'first');
    // Empty cells always come last.
    const value = (p) => (k === 't' && !p.in ? '' : p[k] || '');
    const rows = view.people.filter((p) => matches(p, $('find').value)).sort((a, b) => (!value(a) - !value(b)) || dir * collator.compare(value(a), value(b)) || order(a, b));
    $('thead').innerHTML = `<tr>${columns().map(([h, t]) => `<th><button type="button" data-sort="${h}">${t} ${h === k ? (dir > 0 ? '▲' : '▼') : '↕'}</button></th>`).join('')}</tr>`;
    $('tbody').innerHTML = rows.map((p) => `<tr data-key="${esc(p.key)}" class="${p.key === ui.selKey ? 'sel' : ''}">${columns().map(([h]) => `<td class="${h === 'id' ? 'mono' : ''}">${h === 'id' ? esc(fmtId(p.id)) : h === 't' ? (p.in ? (p.t ? time(p.t) : '') : '<span class="chip warn">missing</span>') : esc(p[h])}</td>`).join('')}</tr>`).join('');
  }

  function edit(changes) {
    const t = new Date().toISOString(), keys = new Set(changes.map((c) => c.key));
    res = { ...res, edits: [...res.edits.filter((e) => !keys.has(e.key)), ...changes.map((c) => ({ ...c, t }))] };
    ui.unsaved = true;
  }

  function decide(form) {
    const changes = new Map(), data = new FormData(form);
    view.conflicts.forEach((c, i) => {
      if (data.get(`c${i}`) === null) return;
      const chosen = c.options[+data.get(`c${i}`)];
      if (c.type === 'twice') changes.set(c.person.key, { key: c.person.key, in: true, seat: chosen.seat });
      else for (const p of c.options) if (p !== chosen && !changes.has(p.key)) changes.set(p.key, { key: p.key, in: true, seat: '' });
    });
    if (changes.size) edit([...changes.values()]);
    renderResults();
  }

  const stamp = () => new Date().toISOString().slice(0, 10);

  // ---------- Actions ----------
  const choose = (accept, multiple, fn) => { const f = $('file'); f.accept = accept; f.multiple = multiple; f.onchange = () => { const files = [...f.files]; f.value = ''; if (files.length) fn(files); }; f.click(); };
  const acts = {
    openRoster: () => choose('.csv,.txt,.tsv,text/csv', false, ([f]) => openRoster(f)),
    openExam: () => choose('.json', false, ([f]) => openExam(f)),
    openResults: () => choose('.json', true, openResults),
    draw() { if (draft.students.some((s) => s.seat) && !confirm('Draw all seats again? Exam files and seat lists you made before will no longer fit.')) return; draft.students = P.draw(draft.students, plan.seats); draft.dirty = true; renderPlan(); },
    saveExam() {
      draft.examId ||= crypto.randomUUID();
      const e = R.createExam({ examId: draft.examId, name: $('name').value, mode: draft.mode, plan: draft.planText, students: draft.students });
      download(`${fileName(e.name)} - exam.json`, new Blob([JSON.stringify(e)], { type: 'application/json' }));
      draft.dirty = false;
    },
    savePlan() {
      const name = prompt('Name of the plan, for example the room:', currentPlan()?.name || '')?.trim();
      if (!name) return;
      download(`${fileName(name)}.txt`, new Blob([draft.planText.trimEnd() + '\n'], { type: 'text/plain' }));
      savedPlan = tidy(draft.planText);
    },
    async picture() { download(`${fileName($('name').value || 'Exam')} - floor plan.png`, await EC.room.picture(plan)); },
    printSlips() { print(`<div class="slips">${[...plan.seats, ...plan.spares].map((s) => `<div class="slip"><b class="${s.length > 3 ? 'long' : ''}">${esc(s)}</b><div>${qr(P.slipText(s))}</div></div>`).join('')}</div>`); },
    printList() { print(`<h2>${esc($('name').value)}</h2><table><thead><tr><th>Last name</th><th>First name</th><th>Number</th><th>Seat</th></tr></thead><tbody>${[...draft.students].sort(by('last', 'first')).map((s) => `<tr><td>${esc(s.last)}</td><td>${esc(s.first)}</td><td>${esc(fmtId(s.id))}</td><td><b>${esc(s.seat)}</b></td></tr>`).join('')}</tbody></table>`); },
    exportCsv() {
      const rows = [...view.people].sort(by('last', 'first')).map((p) => [p.id, p.last, p.first, p.in ? 'present' : 'missing', p.seat, p.in && p.t ? time(p.t) : '', p.in ? p.phone : '', p.note || '']);
      download(`${fileName(res.exam.name)} - attendance ${stamp()}.csv`, new Blob([EC.csv.stringify([['registration', 'lastname', 'firstname', 'status', 'seat', 'time', 'phone', 'note'], ...rows])], { type: 'text/csv' }));
    },
    saveMerged() { download(`${fileName(res.exam.name)} - merged ${stamp()}.json`, new Blob([JSON.stringify({ ...res, exported: new Date().toISOString() })], { type: 'application/json' })); ui.unsaved = false; },
  };

  function show() {
    $('nav').innerHTML = seg('nav', ui.nav, [['prepare', 'Prepare exam'], ['results', 'Checked-in']]);
    $('prepare').hidden = ui.nav !== 'prepare'; $('results').hidden = ui.nav !== 'results';
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do],[data-set],[data-seat],[data-sort],tr[data-key]');
    if (!b) return;
    const d = b.dataset;
    if (d.do) acts[d.do]();
    else if (d.set) { ui.nav = d.v; show(); }
    else if (d.sort) { ui.sort = [d.sort, ui.sort[0] === d.sort ? -ui.sort[1] : 1]; renderTable(); }
    else if (d.seat && ui.nav === 'results') { ui.selSeat = ui.selSeat === d.seat ? '' : d.seat; ui.selKey = ui.selSeat ? view.people.find((p) => p.in && p.seat === d.seat)?.key || '' : ''; renderResults(); }
    else if (d.key) { ui.selKey = ui.selKey === d.key ? '' : d.key; ui.selSeat = view.people.find((p) => p.key === ui.selKey)?.seat || ''; renderResults(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'mode') { draft.mode = t.value; drawIfNew(); draft.dirty = true; renderPrepare(); }
    else if (t.id === 'plans') choosePlan(t.value);
    else if (t.dataset.col) { draft.cols[t.dataset.col] = +t.value; rebuild(); drawIfNew(); renderPrepare(); }
    else if (t.id === 'hasHeader') { draft.cols.hasHeader = t.checked; rebuild(); renderPrepare(); }
    else if (t.id === 'order') { draft.order = t.value; rebuild(); renderPrepare(); }
    else if (t.id === 'editIn' || t.id === 'editSeat') {
      const isIn = $('editIn').checked, seat = isIn ? $('editSeat')?.value || '' : '';
      edit([{ key: ui.selKey, in: isIn, seat }]); ui.selSeat = seat; renderResults();
    }
  });
  document.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'conflicts') decide(e.target); });
  function planEdited() {
    draft.planText = $('plan').value; plan = P.parse(draft.planText); draft.dirty = true;
    if (!plan.errors.length) try { localStorage.setItem(PLAN_KEY, draft.planText); } catch { /* only a convenience */ }
    drawIfNew(); renderPlan();
  }
  $('plan').addEventListener('input', planEdited);
  $('name').addEventListener('input', () => { draft.dirty = true; renderPlan(); });
  $('find').addEventListener('input', renderTable);

  document.addEventListener('dragover', (e) => { e.preventDefault(); document.querySelectorAll('.drop').forEach((z) => z.classList.toggle('over', z.contains(e.target))); });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.querySelectorAll('.drop').forEach((z) => z.classList.remove('over')); });
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    document.querySelectorAll('.drop').forEach((z) => z.classList.remove('over'));
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    if (ui.nav === 'results') openResults(files);
    else if (/\.json$/i.test(files[0].name)) openExam(files[0]);
    else openRoster(files[0]);
  });
  addEventListener('beforeunload', (e) => { if (draft.dirty && draft.students.length || ui.unsaved) e.preventDefault(); });

  $('plan').value = draft.planText;
  show(); renderPrepare(); loadPlans(); $('foot').innerHTML = EC.ui.versionLine();
  // A new version reloads the page, so only while it is still empty.
  EC.ui.offline((o) => { if (!draft.dirty && !draft.students.length && !res) o.update?.(); });
})();
