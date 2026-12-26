'use strict';
// Check-in logs: what one phone recorded, the file it exports, and merging.
// A log is append-only: { n, t, key, add: {id,last,first,note} } or { n, t, key, in, seat, how }.
window.EC = window.EC || {};

EC.checkins = (() => {
  const FORMAT = 'exam-checkin/result', VERSION = 1;

  // Everyone on the roster plus added people, with the current state of one log.
  function people(exam, events) {
    const all = new Map(exam.students.map((s) => [s.key, { ...s, assigned: s.seat || '', in: false, seat: '' }]));
    const get = (key) => {
      if (!all.has(key)) all.set(key, { key, id: '', last: key, first: '', note: 'not in this exam file', added: true, assigned: '', in: false, seat: '' });
      return all.get(key);
    };
    for (const e of events) {
      if (e.add) { if (!all.has(e.key)) all.set(e.key, { assigned: '', in: false, seat: '', ...e.add, key: e.key, added: true }); }
      else Object.assign(get(e.key), { in: e.in, seat: e.in ? e.seat || '' : '', t: e.t, how: e.how });
    }
    return all;
  }

  const toFile = (exam, logs, edits = []) => ({ format: FORMAT, version: VERSION, exported: new Date().toISOString(), exam, logs, edits });

  function readFile(text) {
    let f;
    try { f = JSON.parse(text); } catch { throw new Error('this is not a check-in file.'); }
    if (f?.format === 'exam-checkin/exam') throw new Error('this is the exam file. Use the files exported from the phones.');
    if (f?.format !== FORMAT) throw new Error('this is not a check-in file.');
    if (f.version > VERSION) throw new Error('this file comes from a newer version of the app. Reload this page.');
    EC.roster.readExam(f.exam);
    const okEvent = (e) => e && typeof e.key === 'string' && typeof e.t === 'string' && (e.add
      ? ['id', 'last', 'first', 'note'].every((k) => typeof e.add[k] === 'string')
      : typeof e.in === 'boolean' && typeof (e.seat ?? '') === 'string');
    const okLog = (l) => l && typeof l.logId === 'string' && typeof l.phone === 'string' && Array.isArray(l.events) && l.events.every(okEvent);
    if (!Array.isArray(f.logs) || !f.logs.every(okLog) || !Array.isArray(f.edits) || !f.edits.every(okEvent)) throw new Error('this file is damaged.');
    return f;
  }

  // Joins files of the same exam. The same phone exported twice counts once, with its longer log.
  function join(files) {
    const [head] = files;
    if (files.some((f) => f.exam.examId !== head.exam.examId)) throw new Error('This file belongs to another exam.');
    const exam = files.map((f) => f.exam).reduce((a, b) => (b.saved > a.saved ? b : a));
    const logs = new Map(), edits = new Map();
    for (const f of files) {
      for (const l of f.logs) if (!logs.has(l.logId) || logs.get(l.logId).events.length <= l.events.length) logs.set(l.logId, l);
      for (const e of f.edits) if (!edits.has(e.key) || edits.get(e.key).t < e.t) edits.set(e.key, e);
    }
    return toFile(exam, [...logs.values()], [...edits.values()]);
  }

  // One list for the whole exam, and what a person has to decide:
  //   twice: checked in on several phones with different seats
  //   seat:  one seat given to several people
  function combine({ exam, logs, edits }) {
    const all = people(exam, []), conflicts = [];
    for (const log of logs) {
      for (const p of people(exam, log.events).values()) {
        if (!p.in) continue;
        if (!all.has(p.key)) all.set(p.key, { ...p, in: false, seat: '' });
        (all.get(p.key).records ||= []).push({ seat: p.seat, t: p.t, how: p.how, phone: log.phone });
      }
    }
    for (const e of edits) if (all.has(e.key)) all.get(e.key).edit = e;
    for (const p of all.values()) {
      const rec = (p.records || []).sort((a, b) => (a.t < b.t ? -1 : 1));
      if (rec.length) Object.assign(p, { in: true, ...(rec.find((r) => r.seat) || rec[0]), phone: [...new Set(rec.map((r) => r.phone))].join(', ') });
      if (p.edit) Object.assign(p, { in: p.edit.in, seat: p.edit.in ? p.edit.seat || '' : '' });
      else if (new Set(rec.map((r) => r.seat).filter(Boolean)).size > 1) conflicts.push({ type: 'twice', person: p, options: rec.filter((r) => r.seat) });
    }
    const bySeat = new Map();
    for (const p of all.values()) if (p.in && p.seat) bySeat.set(p.seat, [...(bySeat.get(p.seat) || []), p]);
    for (const [seat, options] of bySeat) if (options.length > 1) conflicts.push({ type: 'seat', seat, options });
    // Added people who are not in were added by mistake.
    return { people: [...all.values()].filter((p) => !p.added || p.in), conflicts };
  }

  return { people, toFile, readFile, join, combine };
})();
