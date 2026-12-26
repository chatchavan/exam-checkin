'use strict';
// Data on the phone (IndexedDB). chatw.ch pages share one origin, hence the name.
window.EC = window.EC || {};

EC.store = (() => {
  const NAME = 'exam-checkin';
  let opening = null;

  function db() {
    opening ||= new Promise((ok, fail) => {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('events', { keyPath: 'n' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { opening = null; fail(r.error); };
    });
    return opening;
  }

  // Resolves when the change is written, not merely requested.
  async function write(fn) {
    const d = await db();
    return new Promise((ok, fail) => {
      const tx = d.transaction(['kv', 'events'], 'readwrite', { durability: 'strict' });
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => fail(tx.error || new Error('not saved'));
      fn(tx.objectStore('kv'), tx.objectStore('events'));
    });
  }

  async function load() {
    const d = await db();
    return new Promise((ok, fail) => {
      const tx = d.transaction(['kv', 'events']);
      const exam = tx.objectStore('kv').get('exam'), meta = tx.objectStore('kv').get('meta'), events = tx.objectStore('events').getAll();
      tx.oncomplete = () => ok({ exam: exam.result || null, meta: meta.result || {}, events: events.result });
      tx.onerror = () => fail(tx.error);
    });
  }

  const openExam = (exam, meta, keepEvents) => write((kv, ev) => { kv.put(exam, 'exam'); kv.put(meta, 'meta'); if (!keepEvents) ev.clear(); });
  const saveMeta = (meta) => write((kv) => kv.put(meta, 'meta'));
  // add() fails when the number exists, e.g. when the app is open twice.
  const append = (events) => write((kv, ev) => events.forEach((e) => ev.add(e)));
  const wipe = () => write((kv, ev) => { kv.clear(); ev.clear(); });

  return { load, openExam, saveMeta, append, wipe };
})();
