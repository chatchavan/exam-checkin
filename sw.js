'use strict';
// Keeps a complete offline copy. Raise VERSION here and in js/ui.js with every published change.
const VERSION = 5;
const PREFIX = 'exam-checkin-', CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'desk.html', 'scan-test.html', 'app.css', 'phone.css', 'desk.css', 'manifest.json', 'icon-180.png', 'icon-512.png',
  'js/https.js', 'js/ui.js', 'js/csv.js', 'js/roster.js', 'js/plan.js', 'js/room.js', 'js/checkins.js', 'js/store.js', 'js/scanner.js', 'js/chime.js', 'js/phone.js', 'js/desk.js', 'js/scan-test.js',
  'vendor/zxing/zxing-reader.js', 'vendor/zxing/zxing_reader.wasm', 'vendor/qrcode/qrcode.js',
  'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js', 'vendor/tesseract/tesseract-core-simd-lstm.wasm.js', 'vendor/tesseract/deu.traineddata.gz'];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
// Other chatw.ch pages share this cache storage: remove only our own old copies.
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
