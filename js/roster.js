'use strict';
// Roster from CSV rows, matching of scans to students, and the exam file.
window.EC = window.EC || {};

EC.roster = (() => {
  const ID_LENGTH = 8;
  const digits = (s) => String(s ?? '').replace(/\D/g, '');

  // ---- Import ----
  const HEADERS = {
    id: ['registration', 'studentid', 'matriculationnumber', 'matriculationno', 'matrikelnummer', 'matrikelnr', 'matrikel', 'studentnumber', 'registrationnumber'],
    last: ['lastname', 'last', 'surname', 'familyname', 'nachname', 'name'],
    first: ['firstname', 'first', 'givenname', 'vorname'],
  };
  const norm = (h) => h.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const looksLikeId = (v) => /^[\d.\s-]+$/.test(v) && digits(v).length === ID_LENGTH;

  // Guesses the columns. Indexes, or -1 when unsure. With one name column, last === first.
  function guessColumns(rows) {
    const width = Math.max(0, ...rows.map((r) => r.length));
    const hasHeader = rows.length > 0 && !rows[0].some(looksLikeId);
    const head = hasHeader ? rows[0].map(norm) : [];
    const body = hasHeader ? rows.slice(1) : rows;
    const find = (key) => { for (const h of HEADERS[key]) { const i = head.indexOf(h); if (i >= 0) return i; } return -1; };
    let id = find('id'), last = find('last'), first = find('first');
    if (id < 0) {
      const share = Array.from({ length: width }, (_, i) => body.filter((r) => looksLikeId(r[i] || '')).length / (body.length || 1));
      const best = share.indexOf(Math.max(...share));
      if (share[best] > 0.5) id = best;
    }
    if (first < 0 && last >= 0) first = last;
    return { hasHeader, id, last, first };
  }

  // "Last, First" splits at the comma. Without a comma `order` decides.
  function splitName(full, order = 'first-last') {
    const s = full.replace(/\s+/g, ' ').trim();
    const comma = s.indexOf(',');
    if (comma >= 0) return { last: s.slice(0, comma).trim(), first: s.slice(comma + 1).trim() };
    const at = order === 'last-first' ? s.indexOf(' ') : s.lastIndexOf(' ');
    if (at < 0) return { last: s, first: '' };
    const a = s.slice(0, at), b = s.slice(at + 1);
    return order === 'last-first' ? { last: a, first: b } : { last: b, first: a };
  }

  // Returns { students, problems }. Rows with a problem are kept, so the
  // proctor can still tick them; only exact repeats are dropped.
  function build(rows, cols, order) {
    const students = [], problems = [], seen = new Map();
    rows.slice(cols.hasHeader ? 1 : 0).forEach((r, i) => {
      const row = i + (cols.hasHeader ? 2 : 1);
      const id = digits(r[cols.id]);
      const name = cols.last === cols.first
        ? splitName(r[cols.last] || '', order)
        : { last: r[cols.last] || '', first: r[cols.first] || '' };
      const s = { id, ...name };
      const who = `${s.first} ${s.last}`.trim() || 'no name';
      if (!id && who === 'no name') return;
      if (id.length !== ID_LENGTH) problems.push(`Row ${row} (${who}): ${id ? `the number has ${id.length} digits instead of ${ID_LENGTH}` : 'no student number'}.`);
      if (who === 'no name') problems.push(`Row ${row}: no name.`);
      if (id && seen.has(id)) {
        const other = seen.get(id);
        if (other.last === s.last && other.first === s.first) { problems.push(`Row ${row} (${who}): listed twice, the second one was left out.`); return; }
        problems.push(`Row ${row} (${who}): same number as ${other.first} ${other.last}.`);
      } else if (id) seen.set(id, s);
      students.push(s);
    });
    return { students, problems };
  }

  // ---- Matching ----
  // All 8-digit numbers in a text: "UP12345678", "12-345-678", or inside a URL.
  function idsIn(text) {
    const found = String(text).match(/(?<!\d)(?:\d{8}|\d{2}[-.\s]\d{3}[-.\s]\d{3})(?!\d)/g) || [];
    return [...new Set(found.map(digits))];
  }

  // Students for a scanned code. Two or more results: let the proctor choose.
  function byCode(students, text) {
    const ids = idsIn(text);
    return { ids, matches: students.filter((s) => ids.includes(s.id)) };
  }

  // Same key for Müller, Mueller and Muller.
  const SPECIAL = { ß: 'ss', ø: 'o', ł: 'l', ı: 'i', đ: 'd', æ: 'a', œ: 'o' };
  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[ßøłıđæœ]/g, (c) => SPECIAL[c]).replace(/([aou])e/g, '$1');
  const words = (s) => fold(s).split(/[^\p{L}]+/u).filter((w) => w.length > 1);

  function distance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
      prev = cur;
    }
    return prev[b.length];
  }
  const similar = (a, b) => 1 - distance(a, b) / Math.max(a.length, b.length);

  // Best candidates for text read from a card, best first. A number on the card
  // counts as certain; names are only suggestions.
  function byCardText(students, lines, max = 3) {
    const { ids, matches } = byCode(students, lines.join('\n'));
    if (matches.length) return { ids, candidates: matches.map((student) => ({ student, score: 1, by: 'number' })) };
    const seen = [...new Set(lines.flatMap(words))];
    const part = (name) => {
      const ws = words(name);
      return ws.length ? ws.reduce((sum, w) => sum + Math.max(0, ...seen.map((x) => similar(w, x))), 0) / ws.length : null;
    };
    const candidates = students.map((student) => {
      const parts = [part(student.last), part(student.first)].filter((x) => x !== null);
      return { student, score: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0, by: 'name' };
    }).filter((c) => c.score >= 0.65).sort((a, b) => b.score - a.score).slice(0, max);
    return { ids, candidates };
  }

  // ---- Exam file ----
  const FORMAT = 'exam-checkin/exam', VERSION = 1, MODES = ['none', 'slips', 'assigned'];

  // `key` identifies a person in the check-ins and stays the same when the
  // roster is saved again: the number, or the name when there is no usable one.
  function withKeys(students) {
    const used = new Set();
    return students.map((s) => {
      const base = s.id || `${s.last}, ${s.first}`;
      let key = base;
      for (let n = 2; used.has(key); n++) key = `${base} (${n})`;
      used.add(key);
      return { ...s, key };
    });
  }

  function createExam({ examId, name, mode, plan = '', students }) {
    return {
      format: FORMAT, version: VERSION, examId: examId || crypto.randomUUID(), saved: new Date().toISOString(),
      name: name.trim(), mode, plan: mode === 'none' ? '' : plan,
      students: withKeys(students.map(({ id, last, first, seat }) => ({ id, last, first, ...(mode === 'assigned' && seat ? { seat } : {}) }))),
    };
  }

  // Throws an Error with a message for the user.
  function readExam(input) {
    let e = input;
    if (typeof input === 'string') { try { e = JSON.parse(input); } catch { throw new Error('This is not an exam file.'); } }
    if (e?.format !== FORMAT) throw new Error('This is not an exam file.');
    if (e.version > VERSION) throw new Error('This exam file comes from a newer version of the app. Reload the app while online.');
    const ok = typeof e.examId === 'string' && typeof e.saved === 'string' && typeof e.name === 'string' && typeof e.plan === 'string' && MODES.includes(e.mode)
      && Array.isArray(e.students) && e.students.every((s) => s && ['key', 'id', 'last', 'first'].every((k) => typeof s[k] === 'string') && (s.seat === undefined || typeof s.seat === 'string'))
      && new Set(e.students.map((s) => s.key)).size === e.students.length;
    if (!ok) throw new Error('This exam file is damaged.');
    return e;
  }

  return { digits, guessColumns, splitName, build, idsIn, byCode, fold, byCardText, withKeys, createExam, readExam };
})();
