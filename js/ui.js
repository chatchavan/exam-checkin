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

  // Offline copy of the app. A new version waits until `update` is called.
  async function offline(onChange) {
    if (!('serviceWorker' in navigator)) return onChange({ ready: false });
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const tell = () => onChange({ ready: !!reg.active, update: reg.waiting && reg.active ? () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        reg.waiting.postMessage('activate');
      } : null });
      const watch = (w) => w?.addEventListener('statechange', tell);
      watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
      tell();
    } catch { onChange({ ready: !!navigator.serviceWorker.controller }); }
  }

  return { esc, fmtId, time, seg, by, collator, fileName, matches, download, offline };
})();
