'use strict';
// Check-in on the phone.
(() => {
  const { esc, fmtId, time, seg, by, matches } = EC.ui;
  const $ = (id) => document.getElementById(id);
  const S = EC.scanner, video = $('video');

  let exam = null, meta = {}, events = [], people = new Map(), plan = null;
  const ui = { tab: 'scan', sort: 'last', filter: 'all', sheet: null, back: null, offline: {} };

  // ---------- Data ----------
  const fullName = (p) => `${p.first} ${p.last}`.trim();
  const listed = () => [...people.values()].filter((p) => !p.added || p.in);
  const seatUser = (seat, except) => [...people.values()].find((p) => p.in && p.seat === seat && p.key !== except);
  // Seats for people without one: spare seats first, then seats drawn for nobody.
  const freeSpares = () => {
    const drawn = new Set([...people.values()].map((p) => p.assigned));
    return [...plan.spares, ...plan.seats.filter((s) => !drawn.has(s))].filter((s) => !seatUser(s));
  };
  const unexported = () => events.length - (meta.exported || 0);
  const refresh = () => { people = EC.checkins.people(exam, events); };

  // Saves first, then changes the screen. One at a time, so numbers stay unique.
  let queue = Promise.resolve();
  function record(...items) {
    queue = queue.catch(() => {}).then(async () => {
      const t = new Date().toISOString();
      const fresh = items.map((e, i) => ({ n: events.length + i + 1, t, ...e }));
      await EC.store.append(fresh);
      events.push(...fresh);
      refresh();
    });
    return queue.catch((e) => {
      alert(`This check-in could NOT be saved (${e?.message || e}). Close other copies of this app and open it again.`);
      throw e;
    });
  }

  async function setIn(p, isIn, seat = '', how = '') {
    const before = { in: p.in, seat: p.seat };
    await record({ key: p.key, in: isIn, seat, how });
    // Ticked with slips: the chime comes with the slip that is scanned next.
    if (isIn && meta.sound !== false && !(how === 'list' && exam.mode === 'slips')) EC.chime.play();
    showToast(`${fullName(p)} ${isIn ? 'checked in' : 'is no longer checked in'}${seat ? ' · ' + seat : ''}`, async () => {
      await record({ key: p.key, in: before.in, seat: before.seat, how: 'undo' });
    });
  }

  let toastTimer = 0;
  function showToast(text, undo) {
    $('toast').innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`;
    $('toast').hidden = false;
    $('toast').querySelector('button').onclick = async () => { hideToast(); closeSheet(); await undo().catch(() => {}); render(); };
    clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 10000);
  }
  function hideToast() { $('toast').hidden = true; }

  // ---------- Screens ----------
  function render() {
    const has = !!exam;
    $('head').hidden = $('tabs').hidden = !has;
    $('open').hidden = has;
    for (const t of ['scan', 'list', 'exam']) $(t).hidden = !has || ui.tab !== t;
    if (!has) { $('sheet').hidden = true; renderOpen(); S.closeCamera(video); running = false; return; }
    const all = listed();
    $('title').textContent = exam.name;
    $('count').textContent = `${all.filter((p) => p.in).length} of ${all.length} in`;
    $('tabs').innerHTML = [['scan', 'Scan'], ['list', 'Students'], ['exam', 'Exam']].map(([v, t]) => `<button type="button" data-set="tab" data-v="${v}" aria-pressed="${v === ui.tab}">${t}</button>`).join('');
    if (ui.tab === 'scan') renderScan();
    if (ui.tab === 'list') renderList();
    if (ui.tab === 'exam') renderExam();
    renderSheet();
    camera();
  }

  function renderOpen() {
    const ios = /iPhone|iPad/.test(navigator.userAgent), inTab = ios && !navigator.standalone;
    $('open').innerHTML = `<h1 style="margin-top:24px">Exam check-in</h1>
      ${inTab ? `<div class="status warn"><b>First add this app to the Home Screen</b><br>Tap Share, then “Add to Home Screen”, and open it from there. Data opened here in Safari does not move to the Home Screen app.</div>` : ''}
      <p>Open the exam file you prepared on the Mac. It stays on this phone.</p>
      <div class="row"><button class="btn ${inTab ? '' : 'primary'}" data-do="chooseFile">Open exam file</button></div>
      <p class="muted">${offlineText()}</p>
      <p class="muted"><a href="desk.html">Prepare an exam or view who is checked in (Mac)</a> · <a href="scan-test.html">Scanner test</a></p>
      ${EC.ui.versionLine()}`;
  }
  const offlineText = () => (ui.offline.ready ? 'Ready to work without internet.' : 'Preparing for use without internet. Stay online for a moment…');

  function renderScan() {
    const slip = ui.sheet?.type === 'slip';
    $('hint').textContent = slip ? 'Seat slip' : 'Barcode on the back of the card, or the app’s code';
    $('scanTools').innerHTML = slip ? '' : `<div class="row"><button class="btn" data-do="photo" ${reading ? 'disabled' : ''}>${reading ? 'Reading…' : 'Read card text'}</button></div>
      <p class="muted">If the barcode fails, hold the front of the card in the frame and tap this.</p>`;
  }

  function status(text, kind = '') {
    $('status').hidden = !text; $('status').textContent = text; $('status').className = 'status ' + kind;
  }

  function renderList() {
    const all = listed();
    $('listTools').innerHTML = `<div class="row">${seg('sort', ui.sort, [['last', 'Last name'], ['first', 'First name']])}</div>
      <div class="row">${seg('filter', ui.filter, [['all', `All ${all.length}`], ['out', `Missing ${all.filter((p) => !p.in).length}`], ['in', `In ${all.filter((p) => p.in).length}`]])}</div>`;
    const rows = all.filter((p) => (ui.filter === 'all' || (ui.filter === 'in') === p.in) && matches(p, $('q').value))
      .sort(ui.sort === 'last' ? by('last', 'first') : by('first', 'last'));
    const seat = (p) => {
      if (exam.mode === 'none') return '';
      if (p.in && p.seat) return `<b>${esc(p.seat)}</b>`;
      if (p.in) return `<button class="btn" data-do="giveSeat" data-key="${esc(p.key)}">Seat…</button>`;
      return `<span class="muted">${esc(p.assigned)}</span>`;
    };
    $('rows').innerHTML = rows.map((p) => `<li><label><input type="checkbox" data-check="${esc(p.key)}" ${p.in ? 'checked' : ''}>
      <span class="who">${esc(ui.sort === 'first' || !p.first ? fullName(p) : `${p.last}, ${p.first}`)}<br><span class="muted mono">${esc(fmtId(p.id))}</span>${p.added ? ` <span class="chip warn">${esc(p.note || 'not on roster')}</span>` : ''}</span></label>${seat(p)}</li>`).join('')
      || '<li class="muted" style="padding:14px 0">No student matches.</li>';
  }

  function renderExam() {
    const n = unexported();
    const mode = { none: 'No seats', slips: 'Shuffled slips', assigned: 'Seats assigned beforehand' }[exam.mode];
    $('exam').innerHTML = `<h2>${esc(exam.name)}</h2><p class="muted">${exam.students.length} students · ${mode}</p>
      <label class="field">Name of this phone<input type="text" id="phoneName" value="${esc(meta.phone)}" maxlength="30"></label>
      <div class="row"><button class="btn primary" data-do="export">Export check-ins</button></div>
      <p class="${n ? 'status warn' : 'muted'}">${n ? 'There are check-ins that are not exported yet.' : events.length ? `Everything is exported (${time(meta.exportedAt)}).` : 'No check-ins yet.'} Each one is saved on this phone at once.</p>
      ${cameras.length > 1 ? `<label class="field">Camera lens<select id="lens">${cameras.map((c) => `<option ${c.label === lensNow ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>` : ''}
      <label class="check"><input type="checkbox" id="sound" ${meta.sound === false ? '' : 'checked'}> Chime at each check-in, also when the iPhone is set to silent</label>
      <div class="row"><button class="btn" data-do="chooseFile">Open another exam file</button></div>
      <div class="row"><button class="btn danger" data-do="wipe">Delete exam data from this phone</button></div>
      <p class="muted">${offlineText()}</p>
      ${ui.offline.update ? '<div class="row"><button class="btn" data-do="update">Install the new app version</button></div>' : ''}
      ${EC.ui.versionLine()}`;
  }

  // ---------- Result sheet ----------
  function openSheet(sheet) { ui.sheet = sheet; status(''); if (sheet.type !== 'slip') hideToast(); render(); $('sheet').scrollTop = 0; }
  function closeSheet() {
    ui.sheet = null;
    if (ui.back) { ui.tab = ui.back; ui.back = null; }
  }
  // Seat needed on the spot: a spare one, for people without an assigned seat.
  const spareField = (p) => (exam.mode === 'assigned' && !p?.assigned
    ? `<label class="field">Free seat<select id="spare">${freeSpares().map((x) => `<option>${esc(x)}</option>`).join('')}<option value="">No seat</option></select></label>` : '');

  function renderSheet() {
    const sh = ui.sheet;
    $('sheet').hidden = !sh;
    if (!sh) return;
    const p = sh.key && people.get(sh.key);
    const who = p ? `<div class="name">${esc(fullName(p))}</div><div class="id mono">${esc(fmtId(p.id))}${p.added ? ` <span class="chip warn">${esc(p.note || 'not on roster')}</span>` : ''}</div>` : '';
    const btn = (act, text, cls = '') => `<button class="btn ${cls}" data-do="${act}">${text}</button>`;
    const html = {
      found: () => `<div class="state ${p.added ? 'warn' : 'ok'}">${p.added ? 'Added earlier, not on the roster' : 'On the roster'}</div>${who}
        ${exam.mode === 'assigned' && p.assigned ? `<div class="seat">${esc(p.assigned)}</div>` : ''}${spareField(p)}
        <p class="muted">Compare the face with the card.</p><div class="row">${btn('confirm', 'Check in', 'primary')}${btn('close', 'Cancel')}</div>`,
      slip: () => `<div class="state ${sh.taken ? 'danger' : 'ok'}">${sh.taken ? `Slip ${esc(sh.taken)} is already used by ${esc(fullName(seatUser(sh.taken) || {}))}. Scan another slip.` : sh.bad ? `${esc(sh.bad)} is not a seat in this exam. Scan another slip.` : p.in ? 'Checked in. Now scan the seat slip.' : 'On the roster. Compare the face, then scan the seat slip.'}</div>${who}
        <div class="row">${p.in ? btn('close', 'Done, no seat') : btn('noSeat', 'Check in without seat') + btn('close', 'Cancel')}</div>`,
      again: () => `<div class="state warn">Already checked in at ${time(p.t)}</div>${who}${p.seat ? `<div class="seat">${esc(p.seat)}</div>` : ''}
        <div class="row">${btn('uncheck', 'Undo check-in', 'danger')}${exam.mode === 'slips' ? btn('reslip', p.seat ? 'Change seat' : 'Scan seat slip') : ''}${btn('close', 'OK', 'primary')}</div>`,
      choose: () => `<div class="state warn">Which student is it?</div>${sh.read ? `<p class="muted">Read from the card: ${esc(sh.read)}</p>` : ''}
        ${sh.keys.map((k) => people.get(k)).map((c) => `<button class="btn pick" data-pick="${esc(c.key)}"><b>${esc(fullName(c))}</b>${c.in ? ' <span class="chip warn">already in</span>' : ''}<br><span class="muted mono">${esc(fmtId(c.id))}</span></button>`).join('')}
        <div class="row">${btn('addNew', 'None of these')}${btn('close', 'Cancel')}</div>`,
      unknown: () => `<div class="state danger">${sh.scanned ? 'Not on the roster' : 'Add someone not on the roster'}</div>
        ${sh.scanned ? `<div class="name mono">${esc(fmtId(sh.id))}</div><p class="muted">Check the name in Students first. You can also add this person.</p>` : ''}
        <label class="field">First name<input type="text" id="nf" autocomplete="off"></label><label class="field">Last name<input type="text" id="nl" autocomplete="off"></label>
        ${sh.scanned ? '' : `<label class="field">Student number<input type="text" id="nid" inputmode="numeric" autocomplete="off" value="${esc(sh.id || '')}"></label>`}
        <label class="field">Note<input type="text" id="nn" autocomplete="off" placeholder="e.g. registration unclear"></label>${spareField(null)}
        <p class="status danger" id="addError" hidden></p>
        <div class="row">${btn('add', exam.mode === 'slips' ? 'Add, then scan slip' : 'Add and check in', 'primary')}${btn('close', 'Cancel')}</div>`,
    };
    $('sheet').className = ['unknown', 'choose'].includes(sh.type) ? 'tall' : '';
    $('sheet').innerHTML = html[sh.type]();
  }

  function showPerson(p) {
    openSheet({ type: p.in ? 'again' : exam.mode === 'slips' ? 'slip' : 'found', key: p.key });
  }

  // ---------- Camera ----------
  let running = false, starting = false, reading = false, cameras = [], lensNow = '', track = null;
  let last = { text: '', t: 0 };
  const handled = new Map(); // code -> when it was last in view
  let lastHandled = '';
  const canvas = document.createElement('canvas');

  const wantsCamera = () => exam && ui.tab === 'scan' && !document.hidden && (!ui.sheet || ui.sheet.type === 'slip');

  // Keeps the camera on while a result is shown; only leaving the tab turns it off.
  async function camera() {
    if (!exam || ui.tab !== 'scan' || document.hidden) { running = false; track = null; $('light').hidden = true; S.closeCamera(video); return; }
    if (running || starting) return;
    starting = true;
    try {
      await S.loadZxing();
      track = await S.openCamera(video);
      cameras = await S.listCameras();
      const wish = meta.lens && meta.lens !== track.label && cameras.find((c) => c.label === meta.lens);
      if (wish) track = await S.openCamera(video, wish.deviceId);
      lensNow = track.label;
      $('light').hidden = !track.getCapabilities?.().torch; $('light').setAttribute('aria-pressed', 'false');
      navigator.wakeLock?.request('screen').catch(() => {});
      running = true;
      if (/^Camera/.test($('status').textContent)) status('');
      loop();
    } catch (e) {
      status(e.name === 'NotAllowedError' ? 'Camera access is off. Allow it when asked, or in Settings, then open this tab again.' : `Camera not available (${e.name}). Use the Students list.`, 'danger');
    }
    starting = false;
    if (running && (ui.tab !== 'scan' || document.hidden)) camera(); // left the tab meanwhile
  }

  async function loop() {
    if (!running) return;
    if (wantsCamera() && !reading && video.videoWidth) {
      try { for (const c of await S.readCodes(S.grab(video, $('frame'), canvas))) onRead(c.text); }
      catch (e) { status('Reading failed: ' + e.message, 'danger'); }
    }
    // Nothing is read behind a result: a card held there meanwhile is not new afterwards.
    if (ui.sheet && lastHandled && !wantsCamera()) handled.set(lastHandled, Date.now());
    setTimeout(loop, 60);
  }

  // Code 39 has no check digit, so a code counts when it is read twice in a row.
  // A code that stays in view is handled once.
  function onRead(text) {
    const now = Date.now();
    const twice = last.text === text && now - last.t < 1500;
    last = { text, t: now };
    if (now - (handled.get(text) || 0) < 2500) { handled.set(text, now); return; }
    if (!twice || !wantsCamera()) return;
    handled.set(text, now); lastHandled = text;
    onCode(text);
  }

  function onCode(text) {
    const seat = EC.plan.seatFromSlip(text);
    if (ui.sheet?.type === 'slip') { if (seat) useSlip(seat); return; }
    if (seat) { status(`Seat slip ${seat}: scan the student’s card first.`, 'warn'); return; }
    const { ids, matches: found } = EC.roster.byCode([...people.values()], text);
    if (found.length === 1) showPerson(found[0]);
    else if (found.length) openSheet({ type: 'choose', keys: found.map((p) => p.key) });
    else if (ids.length) openSheet({ type: 'unknown', id: ids[0], scanned: true });
    else status(`This code has no student number in it: ${text.slice(0, 60)}`, 'warn');
  }

  async function useSlip(seat) {
    const sh = ui.sheet, p = people.get(sh.key);
    const bad = !plan.seats.includes(seat) && !plan.spares.includes(seat);
    if (bad || seatUser(seat, p.key)) { ui.sheet = { type: 'slip', key: p.key, [bad ? 'bad' : 'taken']: seat }; render(); return; }
    closeSheet();
    await setIn(p, true, seat, 'slip').catch(() => {});
    render();
  }

  async function photo() {
    if (reading || !video.videoWidth) return;
    const still = document.createElement('canvas');
    const pixels = S.grab(video, $('frame'), still);
    reading = true; status('Reading the card…'); renderScan();
    try {
      const code = (await S.readCodes(pixels)).map((c) => c.text).find((t) => EC.roster.idsIn(t).length);
      if (code) { reading = false; onCode(code); return; }
      const lines = await S.readText(still);
      const { ids, candidates } = EC.roster.byCardText([...people.values()], lines);
      reading = false;
      if (candidates.length === 1 && candidates[0].by === 'number') showPerson(candidates[0].student);
      else if (candidates.length) openSheet({ type: 'choose', keys: candidates.map((c) => c.student.key), id: ids[0], read: lines.filter((l) => /\p{L}{3}/u.test(l)).slice(0, 4).join(' · ') });
      else if (ids.length) openSheet({ type: 'unknown', id: ids[0], scanned: true });
      else status('No student from the roster found on this photo. Try again, or use the Students list.', 'warn');
    } catch (e) { status(`Reading failed: ${e.message || e}`, 'danger'); }
    reading = false; if (exam && ui.tab === 'scan') renderScan();
  }

  // ---------- Exam file ----------
  async function openFile(file) {
    let next;
    try { next = EC.roster.readExam(await file.text()); } catch (e) { alert(e.message); return; }
    const same = exam?.examId === next.examId;
    if (exam && !same && !confirm(`This deletes “${exam.name}” and its check-ins from this phone.${unexported() ? ' Some check-ins are NOT exported.' : ''} Continue?`)) return;
    if (same && events.length && !confirm(`Update “${next.name}”? The check-ins on this phone stay.`)) return;
    const keep = same && !!exam;
    const m = keep ? meta : { logId: crypto.randomUUID(), phone: meta.phone || 'iPhone', lens: meta.lens, sound: meta.sound };
    try { await EC.store.openExam(next, m, keep); } catch (e) { alert(`The exam could not be saved on this phone: ${e.message}`); return; }
    exam = next; meta = m; if (!keep) events = [];
    navigator.storage?.persist?.().catch(() => {});
    setup(); ui.sheet = null; ui.tab = keep ? ui.tab : 'exam'; hideToast(); render();
  }
  function setup() { plan = EC.plan.parse(exam.plan); refresh(); }

  async function exportLog() {
    const count = events.length;
    const data = EC.checkins.toFile(exam, [{ logId: meta.logId, phone: meta.phone, events }]);
    const name = `${EC.ui.fileName(`${exam.name} - ${meta.phone} - ${time(new Date()).replace(':', '.')}`)}.json`;
    const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); }
      catch (e) { if (e.name !== 'AbortError') alert(`Sharing failed: ${e.message}`); return; }
    } else EC.ui.download(name, file);
    meta = { ...meta, exported: count, exportedAt: new Date().toISOString() };
    await EC.store.saveMeta(meta); render();
  }

  // ---------- Actions ----------
  const acts = {
    chooseFile() { $('file').click(); },
    photo, export: exportLog,
    update() { ui.offline.update?.(); },
    close() { closeSheet(); },
    async confirm() { const p = people.get(ui.sheet.key), seat = p.assigned || $('spare')?.value || ''; closeSheet(); await setIn(p, true, seat, 'scan'); },
    async noSeat() { const p = people.get(ui.sheet.key); closeSheet(); await setIn(p, true, '', 'scan'); },
    async uncheck() { const p = people.get(ui.sheet.key); closeSheet(); await setIn(p, false, '', 'manual'); },
    reslip() { ui.sheet = { type: 'slip', key: ui.sheet.key }; },
    giveSeat(b) { giveSeat(people.get(b.dataset.key)); },
    addNew() { openSheet({ type: 'unknown', id: ui.sheet?.id || '', scanned: false }); },
    async add() {
      const v = (id) => $(id)?.value.trim() || '';
      const id = ui.sheet.scanned ? ui.sheet.id : EC.roster.digits(v('nid')), spare = v('spare');
      const fail = (t) => { $('addError').textContent = t; $('addError').hidden = false; $('addError').scrollIntoView({ block: 'nearest' }); };
      if (!v('nl') && !v('nf')) return fail('Enter a name.');
      const known = id && [...people.values()].find((p) => p.id === id);
      if (known) return fail(`This number belongs to ${fullName(known)}.`);
      const key = id || `${meta.logId.slice(0, 8)}-${events.length + 1}`;
      await record({ key, add: { id, last: v('nl'), first: v('nf'), note: v('nn') || 'not on roster' } });
      const p = people.get(key);
      if (exam.mode === 'slips') ui.sheet = { type: 'slip', key }, ui.tab === 'list' && (ui.back = 'list', ui.tab = 'scan');
      else { closeSheet(); await setIn(p, true, spare, 'added'); }
    },
    async wipe() {
      const n = unexported();
      if (!confirm(`Delete “${exam.name}” and all check-ins from this phone?${n ? ' Some check-ins are NOT exported and would be lost.' : ''}`)) return;
      await EC.store.wipe();
      exam = null; events = []; meta = {}; ui.sheet = null; ui.tab = 'scan'; $('q').value = ''; hideToast();
    },
  };

  // After ticking in the list there may still be a seat to give.
  function giveSeat(p) {
    if (exam.mode === 'slips') { ui.back = 'list'; ui.tab = 'scan'; ui.sheet = { type: 'slip', key: p.key }; }
    else { ui.sheet = { type: 'found', key: p.key }; }
  }

  async function tick(p, on) {
    if (!on) await setIn(p, false, '', 'manual');
    else {
      await setIn(p, true, exam.mode === 'assigned' ? p.assigned : '', 'list');
      if (exam.mode === 'slips') giveSeat(people.get(p.key));
    }
  }

  let acting = false;
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-set],[data-do],[data-pick]');
    if (!b || acting) return;
    const d = b.dataset;
    acting = true;
    try {
      if (d.set) { ui[d.set] = d.v; if (d.set === 'tab') { ui.back = null; ui.sheet = null; } status(''); }
      else if (d.pick) showPerson(people.get(d.pick));
      else if (d.do === 'add') { const before = ui.sheet; await acts.add(); if (ui.sheet === before) return; }
      else if (d.do === 'photo') { photo(); return; }
      else await acts[d.do](b);
      render();
    } catch { render(); } finally { acting = false; }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.check !== undefined) { await tick(people.get(t.dataset.check), t.checked).catch(() => {}); render(); }
    else if (t.id === 'file') { const f = t.files[0]; t.value = ''; if (f) await openFile(f); }
    else if (t.id === 'phoneName') { meta = { ...meta, phone: t.value.trim() || 'iPhone' }; await EC.store.saveMeta(meta); render(); }
    else if (t.id === 'sound') { meta = { ...meta, sound: t.checked }; await EC.store.saveMeta(meta); if (t.checked) EC.chime.play(); }
    else if (t.id === 'lens') { meta = { ...meta, lens: t.value }; lensNow = t.value; await EC.store.saveMeta(meta); }
  });
  $('q').addEventListener('input', renderList);
  $('light').onclick = async () => {
    const on = $('light').getAttribute('aria-pressed') !== 'true';
    try { await track.applyConstraints({ advanced: [{ torch: on }] }); $('light').setAttribute('aria-pressed', on); } catch { $('light').hidden = true; }
  };
  document.addEventListener('visibilitychange', camera);

  // ---------- Start ----------
  (async () => {
    // On a Mac this address leads to the preparation page.
    if (matchMedia('(min-width: 900px) and (pointer: fine)').matches && !location.search.includes('phone')) { location.replace('desk.html'); return; }
    try { ({ exam, meta, events } = await EC.store.load()); if (exam) setup(); }
    catch (e) { document.querySelector('main').innerHTML = `<p class="status danger">The data on this phone cannot be opened: ${esc(e?.message || e)}</p>`; return; }
    render();
    EC.ui.offline((o) => {
      ui.offline = o;
      if (o.update && !exam) o.update(); // nothing to lose: update at once
      else if (!exam) renderOpen(); else if (ui.tab === 'exam') renderExam();
    });
  })();
})();
