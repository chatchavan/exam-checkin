'use strict';
// Small helpers shared by the phone and the Mac page.
window.EC = window.EC || {};

EC.ui = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtId = (id) => id.replace(/^(\d\d)(\d{3})(\d{3})$/, '$1-$2-$3');
  const time = (t) => new Date(t).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  const seg = (name, value, opts) => `<div class="seg">${opts.map(([v, t]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${v === value}">${t}</button>`).join('')}</div>`;
  const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
  const by = (...keys) => (a, b) => { for (const k of keys) { const c = collator.compare(a[k] ?? '', b[k] ?? ''); if (c) return c; } return 0; };
  const fileName = (s) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'exam';

  // Search by any part of the name or by number.
  function matches(p, query) {
    const f = EC.roster.fold, d = query.replace(/\D/g, '');
    if (!query.trim()) return true;
    if (d) return p.id.includes(d);
    const name = f(`${p.first} ${p.last}`);
    return f(query).split(/[\s,]+/).every((w) => name.includes(w));
  }

  function download(name, blob) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // ---------- App version and updates ----------
  const VERSION = 5; // same number as in sw.js
  const swState = { ready: false, update: null };

  // Registers the offline copy. `update` is set when a new version is waiting.
  async function offline(onChange) {
    const tell = (s) => onChange(Object.assign(swState, s));
    if (!('serviceWorker' in navigator)) return tell({});
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const look = () => tell({ ready: !!reg.active, update: reg.waiting && reg.active ? () => activate(reg) : null });
      const watch = (w) => w?.addEventListener('statechange', look);
      watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
      // An app on the Home Screen is often resumed, not started, so look again then.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      look();
    } catch { tell({ ready: !!navigator.serviceWorker.controller }); }
  }

  function activate(reg) {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    reg.waiting.postMessage('activate');
  }

  // Fetches the newest version and restarts the page with it. Data opened in the
  // app is stored elsewhere and stays. `say` shows the progress.
  async function refresh(say) {
    say('Checking…');
    let newest;
    try {
      const r = await fetch(`sw.js?check=${Date.now()}`, { cache: 'no-store' });
      newest = r.ok && +(await r.text()).match(/const VERSION = (\d+)/)?.[1];
    } catch { /* offline */ }
    if (!newest) return say('No connection. Try again when you are online.');
    if (newest <= VERSION) return say(`Version ${VERSION} is the newest version.`);
    say(`Installing version ${newest}…`);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
      const w = reg.installing || reg.waiting;
      if (!w) throw new Error('nothing to install');
      await new Promise((ok, fail) => {
        const check = () => (w.state === 'installed' ? ok() : w.state === 'redundant' && fail(new Error('interrupted')));
        w.addEventListener('statechange', check); check();
        setTimeout(() => fail(new Error('too slow')), 90000);
      });
      activate(reg);
    } catch (e) { say(`The update did not work (${e.message}). The app stays as it is. Try again with a better connection.`); }
  }

  // The message is kept here because the screens are redrawn during an update.
  let message = '', busy = false;
  const versionLine = () => `<div class="muted version">Version ${VERSION} · <button type="button" class="btn link" data-refresh ${busy ? 'disabled' : ''}>Check for updates</button><div role="status">${esc(message)}</div></div>`;
  const say = (text) => {
    message = text;
    document.querySelectorAll('.version').forEach((v) => { v.querySelector('[role=status]').textContent = text; v.querySelector('button').disabled = busy; });
  };
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-refresh]') || busy) return;
    busy = true;
    try { await refresh(say); } finally { busy = false; say(message); }
  });

  return { esc, fmtId, time, seg, by, collator, fileName, matches, download, offline, versionLine, VERSION };
})();
