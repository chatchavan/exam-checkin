// End-to-end test in headless browsers with made-up students and a simulated camera.
//   node tests/browser.mjs [output folder] [base url]
// Uses the browsers already in ~/Library/Caches/ms-playwright (see CLAUDE.md).
import { chromium, webkit } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planList } from './plan-list.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const out = process.argv[2] || fs.mkdtempSync(os.tmpdir() + '/checkin-');
fs.mkdirSync(out, { recursive: true });
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 100000).unref();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = path.join(site, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  if (q.url.startsWith('/plans/index.json')) return r.writeHead(200, { 'content-type': 'application/json' }).end(planList(site));
  if (!p.startsWith(site) || !fs.existsSync(p)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = process.argv[3] || `http://localhost:${srv.address().port}/`;

const cache = os.homedir() + '/Library/Caches/ms-playwright/';
const cr = await chromium.launch({ executablePath: cache + 'chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell', timeout: 20000 });
const wk = await webkit.launch({ executablePath: cache + 'webkit-2311/pw_run.sh', timeout: 20000 });

const problems = [];
function watch(page, tag) {
  page.on('pageerror', (e) => problems.push(`${tag}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !problems.quiet && !/Estimating resolution|Not enough|Invalid resolution/.test(m.text()) && problems.push(`${tag}: ${m.text()}`));
  page.on('request', (q) => !q.url().startsWith(url) && !/^(data|blob):/.test(q.url()) && problems.push(`${tag} external: ${q.url()}`));
}
const step = (t) => console.log('ok', t);
const card = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(here, 'cards', f + '.png')).toString('base64');

// Camera that shows whatever picture the test holds in front of it.
function fakeCamera() {
  const c = document.createElement('canvas'); c.width = 1500; c.height = 1100;
  const g = c.getContext('2d'); let img = null;
  setInterval(() => { g.fillStyle = '#665'; g.fillRect(0, 0, 1500, 1100); if (img?.slip) { g.fillStyle = '#fff'; g.fillRect(400, 200, 700, 700); } if (img) g.drawImage(img, (1500 - img.width) / 2, (1100 - img.height) / 2); }, 40);
  window.hold = async (src) => { if (!src) { img = null; return; } const i = new Image(); i.src = src; await i.decode(); if (src.startsWith('data:image/svg')) { i.width = i.height = 500; i.slip = true; } img = i; };
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(25);
  navigator.mediaDevices.enumerateDevices = async () => [];
  navigator.canShare = () => false;
  window.chimes = 0; const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...x) { if (this.frequency.value > 1000) window.chimes++; return start.apply(this, x); };
}
async function phone(browser, tag, examFile, name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(fakeCamera);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); watch(p, tag);
  p.on('dialog', (d) => { p.lastDialog = d.message(); d.accept(); });
  await p.goto(url + 'index.html?phone'); await p.waitForSelector('#open:not([hidden])');
  await p.setInputFiles('#file', examFile); await p.waitForSelector('#phoneName');
  await p.fill('#phoneName', name); await p.locator('#phoneName').blur(); await p.waitForTimeout(100);
  p.ctx = ctx;
  p.tab = (t) => p.click(`#tabs [data-v="${t}"]`);
  p.do = (a) => p.click(`#sheet [data-do="${a}"]`);
  p.count = () => p.innerText('#count');
  p.shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
  p.state = async (re) => { await p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#sheet:not([hidden]) .state')?.textContent || ''), re.source, { timeout: 8000 }).catch(async () => { await p.shot('failed'); throw new Error(`${tag}: expected ${re}, sheet is "${await p.locator('#sheet').innerText().catch(() => '')}", status "${await p.locator('#status').innerText().catch(() => '')}"`); }); };
  p.away = async () => { await p.evaluate(() => hold(null)); await p.waitForTimeout(2700); };
  p.exp = async () => { await p.tab('exam'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-do="export"]')]); const f = `${out}/${d.suggestedFilename()}`; await d.saveAs(f); return f; };
  return p;
}

const roster = `${out}/register.csv`;
const PEOPLE = [['21-734-105', 'Müller-Zürcher, Jörg'], ['19-222-333', 'Lefèvre, Zoé'], ['20-111-222', 'Example, Anna'], ...['Meier, Lena', 'Keller, Noah', 'Rossi, Mia', 'Khan, Aisha', 'Weber, Jonas', 'Frei, David', 'Conti, Chiara'].map((n, i) => [`21-700-10${i}`, n])];
fs.writeFileSync(roster, 'registration;name;id\n' + PEOPLE.map(([r, n]) => `${r};${n};x`).join('\n'));

// ---------- Prepare ----------
async function prepare(browser, tag, mode) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); watch(p, tag); p.on('dialog', (d) => { p.asked = d.message(); p.refuse ? d.dismiss() : d.accept(d.type() === 'prompt' ? 'Test room' : undefined); });
  await p.addInitScript(() => { window.print = () => { window.printed = true; }; });
  await p.goto(url + 'desk.html');
  p.pick = async (act, files) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click(`[data-do="${act}"]`)]); await c.setFiles(files); };
  p.save = async (act) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-do="${act}"]`)]); const f = `${out}/${tag} ${d.suggestedFilename()}`; await d.saveAs(f); return f; };
  assert.ok(await p.isDisabled('[data-do="saveExam"]'));
  await p.pick('openRoster', roster);
  await p.waitForFunction(() => /10 students/.test(document.querySelector('#rosterInfo').textContent));
  assert.match(await p.innerText('#rosterInfo'), /last name “Müller-Zürcher”, first name “Jörg”, number 21-734-105/);
  const room = fs.readFileSync(path.join(site, 'plans/BIN-0-K.02.txt'), 'utf8').trimEnd(), chosen = () => p.locator('#plans option:checked').innerText();
  assert.equal(await p.inputValue('#plan'), room); assert.equal(await chosen(), 'BIN-0-K.02');
  await p.fill('#plan', '# my room\nA oo'); assert.equal(await chosen(), 'Your own plan');
  p.refuse = true; await p.selectOption('#plans', 'BIN-0-K.02'); assert.match(p.asked, /Replace it/); assert.equal(await p.inputValue('#plan'), '# my room\nA oo'); assert.equal(await chosen(), 'Your own plan');
  p.refuse = false; const txt = await p.save('savePlan'); assert.match(txt, /Test room\.txt$/); assert.equal(fs.readFileSync(txt, 'utf8'), '# my room\nA oo\n');
  p.asked = ''; await p.selectOption('#plans', 'BIN-0-K.02'); assert.equal(p.asked, ''); assert.equal(await p.inputValue('#plan'), room);
  await p.fill('#plan', room + '\nI oo'); await p.selectOption('#plans', 'BIN-0-K.02'); assert.match(p.asked, /Replace it/); assert.equal(await p.inputValue('#plan'), room);
  await p.fill('#plan', 'A ooo_ooo\nB ooo_ooo\nC ooo_ooo\n\nD ooo_ooo\nE oxo_oxo\nF ss');
  await p.fill('#name', 'Demo exam'); await p.check(`input[name=mode][value=${mode}]`);
  p.exam = await p.save('saveExam');
  await p.screenshot({ path: `${out}/desk-${mode}.png`, fullPage: true });
  step(`${tag}: roster read, exam file saved`);
  return p;
}
const [deskS, deskA] = await Promise.all([prepare(cr, 'desk-slips', 'slips'), prepare(wk, 'desk-assigned', 'assigned')]);

await deskS.click('[data-do="printSlips"]');
const slips = await deskS.locator('.slip').evaluateAll((els) => Object.fromEntries(els.map((e) => { const s = e.querySelector('svg'); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', 500); s.setAttribute('height', 500); return [e.querySelector('b').textContent, 'data:image/svg+xml,' + encodeURIComponent(s.outerHTML)]; })));
assert.equal(Object.keys(slips).length, 30);
await deskS.pdf({ path: `${out}/slips.pdf`, preferCSSPageSize: true });
await deskS.save('picture');
step('slips printed, plan saved as picture');

const examA = JSON.parse(fs.readFileSync(deskA.exam, 'utf8'));
assert.equal(new Set(examA.students.map((s) => s.seat)).size, 10);
await deskA.click('[data-do="printList"]'); assert.equal(await deskA.locator('#print tbody tr').count(), 10);
await deskA.fill('#plan', 'A oo'); assert.ok(await deskA.isDisabled('[data-do="saveExam"]'));
await deskA.fill('#plan', 'A oooooooooooo'); assert.match(await deskA.innerText('.status'), /Draw the seats again/);
await deskA.click('[data-do="draw"]'); assert.ok(await deskA.isEnabled('[data-do="saveExam"]'));
step('assigned seats: drawn, stale seats noticed, drawn again');

{ // Offline: the plans from the last visit, and the plan used last.
  const p = await deskS.context().newPage(); watch(p, 'desk offline');
  await p.goto(url + 'desk.html'); await p.waitForFunction(() => navigator.serviceWorker.controller && document.querySelectorAll('#plans option').length === 2);
  assert.match(await p.inputValue('#plan'), /^A ooo_ooo/);
  await p.context().setOffline(true); problems.quiet = true; await p.reload(); await p.waitForFunction(() => /No connection/.test(document.querySelector('#planNote').textContent));
  assert.equal(await p.locator('#plans option').count(), 2); await p.context().setOffline(false); problems.quiet = false; await p.close(); step('plans: list, question before replacing, text file, offline');
}

// ---------- Phone with slips ----------
const a = await phone(cr, 'phone A', deskS.exam, 'Door A');
await a.tab('scan');
await a.evaluate((s) => hold(s), card('back-code39')); await a.state(/scan the seat slip/); await a.shot('phone-slip');
assert.match(await a.innerText('#sheet .name'), /Jörg Müller-Zürcher/);
await a.evaluate((s) => hold(s), slips.B5); await a.waitForSelector('#sheet', { state: 'hidden' });
assert.equal(await a.count(), '1 of 10 in'); assert.match(await a.innerText('#toast'), /B5/); assert.equal(await a.evaluate(() => chimes), 1); await a.shot('phone-done');
await a.away(); step('scan card, scan slip, checked in');
await a.evaluate((s) => hold(s), card('back-code39')); await a.state(/Already checked in/); await a.shot('phone-again'); await a.waitForTimeout(3000); await a.do('close');
await a.waitForTimeout(1500); assert.ok(await a.isHidden('#sheet')); step('a code still in view is not handled again');
await a.away();
await a.evaluate((s) => hold(s), slips.A1); await a.waitForFunction(() => /card first/.test(document.querySelector('#status').textContent)); await a.away();
await a.evaluate((s) => hold(s), card('back-zoe')); await a.state(/scan the seat slip/);
await a.evaluate((s) => hold(s), slips.B5); await a.state(/already used by Jörg/); await a.shot('phone-taken');
await a.evaluate((s) => hold(s), slips.A1); await a.waitForSelector('#sheet', { state: 'hidden' }); assert.equal(await a.count(), '2 of 10 in');
await a.click('#toast button'); await a.waitForFunction(() => /^1 of/.test(document.querySelector('#count').textContent)); step('used slip refused, undo works');
await a.away();
await a.evaluate((s) => hold(s), card('front-accent')); await a.waitForTimeout(300); await a.click('[data-do="photo"]'); await a.state(/On the roster/); assert.match(await a.innerText('#sheet .name'), /Zoé/); await a.do('close');
await a.evaluate((s) => hold(s), card('front-no-id')); await a.waitForTimeout(300); await a.click('[data-do="photo"]'); await a.state(/Which student/); await a.shot('phone-choose');
await a.click('#sheet .pick >> nth=0'); await a.state(/On the roster/); assert.match(await a.innerText('#sheet .name'), /Anna Example/); await a.do('noSeat'); step('photo of card: by number and by name');
await a.evaluate((s) => hold(s), card('back-stranger')); await a.state(/Not on the roster/); await a.shot('phone-unknown');
await a.do('add'); assert.ok(await a.isVisible('#addError'));
await a.fill('#nl', 'Stranger'); await a.fill('#nf', 'Sam'); await a.do('add'); await a.state(/scan the seat slip/);
await a.evaluate((s) => hold(s), slips.F1); await a.waitForSelector('#sheet', { state: 'hidden' }); assert.equal(await a.count(), '3 of 11 in'); step('stranger added with a note and a spare seat');
await a.tab('list'); await a.fill('#q', 'mueller'); assert.equal(await a.locator('#rows li').count(), 1); await a.fill('#q', '700-103'); assert.equal(await a.locator('#rows li').count(), 1); await a.fill('#q', '');
await a.click('#rows li:has-text("Rossi") input'); await a.state(/Checked in. Now scan/); const before = await a.evaluate(() => chimes); assert.equal(await a.count(), '4 of 11 in');
await a.evaluate((s) => hold(s), slips.C1); await a.waitForSelector('#list:not([hidden])'); assert.match(await a.innerText('#rows li:has-text("Rossi")'), /C1/); assert.equal(await a.evaluate(() => chimes), before + 1); await a.shot('phone-list');
await a.click('#rows li:has-text("Rossi") input'); await a.waitForFunction(() => /^3 of/.test(document.querySelector('#count').textContent)); await a.click('#toast button');
await a.waitForFunction(() => /Rossi[^]*C1/.test(document.querySelector('#rows').textContent)); step('list: tick, slip, untick, undo brings the seat back');
if (!process.argv[3]) await a.evaluate(() => navigator.serviceWorker.ready);
await a.waitForFunction(() => navigator.serviceWorker.controller); await a.ctx.setOffline(true); await a.reload(); await a.waitForSelector('#count'); assert.equal(await a.count(), '4 of 11 in');
await a.evaluate((s) => hold(s), card('front-accent')); await a.tab('scan'); await a.waitForTimeout(500); await a.click('[data-do="photo"]'); await a.state(/On the roster/); await a.do('close');
step('offline: reload keeps the check-ins, card reading works'); await a.ctx.setOffline(false);
const fileA = await a.exp(); await a.waitForFunction(() => /Everything is exported/.test(document.querySelector('#exam').textContent)); await a.shot('phone-exam');

const b = await phone(cr, 'phone B', deskS.exam, 'Door B');
for (const [who, slip] of [['Keller', 'B5'], ['Rossi', 'D1']]) { await b.tab('list'); await b.click(`#rows li:has-text("${who}") input`); await b.state(/Now scan/); await b.evaluate((s) => hold(s), slips[slip]); await b.waitForSelector('#list:not([hidden])'); await b.away(); }
const fileB = await b.exp(); step('second phone exported');

// ---------- Results ----------
await deskS.click('[data-v="results"]'); await deskS.pick('openResults', [fileA, fileB, deskS.exam]);
await deskS.waitForSelector('#conflicts'); assert.match(await deskS.innerText('#messages'), /this is the exam file/); assert.match(await deskS.innerText('#summary'), /5 of 11 present/);
await deskS.screenshot({ path: `${out}/desk-results.png`, fullPage: true });
await deskS.check('#conflicts label:has-text("Noah Keller") input'); await deskS.check('#conflicts label:has-text("C1") input'); await deskS.click('#conflicts button');
assert.equal(await deskS.locator('#conflicts').count(), 0); assert.match(await deskS.innerText('#resRoom [data-seat="B5"]'), /Keller/);
await deskS.click('#resRoom [data-seat="B5"]'); assert.match(await deskS.innerText('tr.sel'), /Keller/);
await deskS.click('tbody tr:has-text("Müller")'); await deskS.selectOption('#editSeat', 'E1'); assert.match(await deskS.innerText('#resRoom [data-seat="E1"]'), /Müller/);
const csv = fs.readFileSync(await deskS.save('exportCsv'), 'utf8'); assert.match(csv, /21734105,Müller-Zürcher,Jörg,present,E1,/); assert.match(csv, /99999999,Stranger,Sam,present,F1,.*not on roster/); assert.match(csv, /Meier,Lena,missing/);
const merged = await deskS.save('saveMerged');
await deskA.click('[data-v="results"]'); await deskA.pick('openResults', [merged]); assert.match(await deskA.innerText('#resRoom [data-seat="E1"]'), /Müller/); assert.equal(await deskA.locator('#conflicts').count(), 0);
step('results: conflicts decided, seat changed, CSV and merged file');

// ---------- Assigned seats, WebKit ----------
const w = await phone(wk, 'phone W', deskA.exam, 'Door W');
const seatOf = (id) => examA.students.find((s) => s.id === id).seat;
await w.tab('list'); await w.click('#rows li:has-text("Lefèvre") input'); await w.waitForFunction(() => /^1 of/.test(document.querySelector('#count').textContent)); assert.match(await w.innerText('#toast'), new RegExp(seatOf('19222333')));
await w.tab('scan'); await w.waitForTimeout(500);
const live = await w.evaluate(() => document.querySelector('#video').videoWidth);
if (live) { await w.evaluate((s) => hold(s), card('back-code39')); await w.state(/On the roster/); assert.equal(await w.innerText('#sheet .seat'), seatOf('21734105')); await w.shot('phone-assigned'); await w.do('confirm'); assert.equal(await w.count(), '2 of 10 in'); step('WebKit: scan shows the assigned seat'); } else console.log('skip: no simulated camera in WebKit');
await w.tab('list'); await w.click('[data-do="addNew"]'); await w.fill('#nl', 'Extra'); await w.fill('#nid', '21734105'); await w.do('add'); assert.match(await w.innerText('#addError'), /belongs to/);
await w.fill('#nid', ''); assert.equal(await w.inputValue('#spare'), 'F1'); await w.do('add'); await w.waitForFunction(() => /Extra[^]*F1/.test(document.querySelector('#rows').textContent)); step('WebKit: added person gets a spare seat');
await w.tab('exam'); await w.click('[data-do="wipe"]'); await w.waitForSelector('#open:not([hidden])'); assert.match(w.lastDialog, /NOT exported/); await w.reload(); await w.waitForSelector('#open:not([hidden])'); step('delete exam data, with a warning');

console.log(problems.length ? 'PROBLEMS\n' + [...new Set(problems)].join('\n') : 'no errors, no external requests'); console.log('output:', out);
process.exit(problems.length ? 1 : 0);
