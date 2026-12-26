// Updates an installed old version to the current one.  node tests/update.mjs <old site folder>
import { chromium, webkit } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const now = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), old = path.resolve(process.argv[2]);
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 60000).unref();
const cache = os.homedir() + '/Library/Caches/ms-playwright/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const newest = +fs.readFileSync(now + '/js/ui.js', 'utf8').match(/const VERSION = (\d+)/)[1];
const exam = { format: 'exam-checkin/exam', version: 1, examId: 'e1', saved: '2026', name: 'Demo', mode: 'none', plan: '', students: [{ key: '1', id: '1', last: 'Frei', first: 'Anna' }] };

async function run(name, launch) {
  let site = old, bump = 0; // bump: pretend that a still newer version is online
  const srv = http.createServer((q, r) => {
    let p = path.join(site, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
    if (!fs.existsSync(p)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); // as GitHub Pages
    let body = fs.readFileSync(p); if (bump && /(sw|ui)\.js$/.test(p)) body = String(body).replace(/const VERSION = \d+/, `const VERSION = ${newest + bump}`);
    r.end(body);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const url = `http://localhost:${srv.address().port}/index.html?phone`;
  const b = await launch(), ctx = await b.newContext({ viewport: { width: 390, height: 780 } }), p = await ctx.newPage();
  p.setDefaultTimeout(15000); p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  const active = () => p.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await p.goto(url); await active();
  const showsVersion = async (sel, v) => p.waitForFunction(([s, n]) => document.querySelector(s)?.textContent.includes(`Version ${n} `), [`${sel} .version`, v]);

  // 1. old version, no exam: updates by itself when started again
  site = now; await p.goto(url); await showsVersion('#open', newest); console.log('ok', name, 'old version updates at the next start');
  await p.click('#open [data-refresh]'); await p.waitForFunction(() => /is the newest version/.test(document.querySelector('.version').textContent)); console.log('ok', name, 'says when there is nothing new');

  // 2. with an exam and a check-in: nothing changes until the user asks
  await p.setInputFiles('#file', { name: 'e.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exam)) });
  await p.click('#tabs [data-v="list"]'); await p.click('#rows input'); await p.waitForFunction(() => /^1 of 1/.test(document.querySelector('#count').textContent));
  await p.click('#tabs [data-v="exam"]'); await showsVersion('#exam', newest); await p.screenshot({ path: `${os.tmpdir()}/update-${name}.png` });
  bump = 1; await p.click('#exam [data-refresh]'); await p.waitForEvent('load');
  await p.click('#tabs [data-v="exam"]'); await showsVersion('#exam', newest + 1);
  assert.match(await p.innerText('#count'), /^1 of 1/); console.log('ok', name, 'button updates, check-in kept');
  await ctx.setOffline(true); await p.click('#exam [data-refresh]'); await p.waitForFunction(() => /No connection/.test(document.querySelector('#exam .version').textContent)); console.log('ok', name, 'offline message');
  await b.close(); srv.close();
}
const results = await Promise.allSettled([
  run('Chromium', () => chromium.launch({ executablePath: cache + 'chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell' })),
  run('WebKit', () => webkit.launch({ executablePath: cache + 'webkit-2311/pw_run.sh' })),
]);
results.forEach((r) => r.reason && console.log('FAILED', r.reason.message, r.reason.stack.match(/update\.mjs:\d+/)?.[0]));
console.log('screenshots:', os.tmpdir()); process.exit(results.some((r) => r.reason) ? 1 : 0);
