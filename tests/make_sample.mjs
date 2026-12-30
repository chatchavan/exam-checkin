// Makes the tutorial files in sample/ with the real app, and two screenshots.
// Run after make_cards.py:  node tests/make_sample.mjs
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { planList } from './plan-list.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 60000).unref();

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'sample');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { if (q.url.startsWith('/plans/index.json')) return r.end(planList(root)); const p = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ executablePath: os.homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const p = await b.newPage({ viewport: { width: 1200, height: 820 }, deviceScaleFactor: 2, timezoneId: 'Europe/Zurich' });
p.setDefaultTimeout(8000); p.on('dialog', (d) => d.accept());
await p.addInitScript(() => { window.print = () => {}; });
await p.goto(`http://localhost:${srv.address().port}/desk.html`);
const pick = async (act, files) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click(`[data-do="${act}"]`)]); await c.setFiles(files); };
const save = async (act, file) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-do="${act}"]`)]); await d.saveAs(path.join(out, file)); };

// Prepare
await pick('openRoster', `${out}/1-roster.csv`); await p.waitForFunction(() => /12 students/.test(document.querySelector('#rosterInfo').textContent));
await p.fill('#name', 'Introduction to Baking');
await p.fill('#plan', 'A oo_oo\nB oo_oo\nC oo_oo\nD oo_oo\n\nE ss');
await save('saveExam', '2-exam-file.json');
await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${root}/images/prepare.png` });
await p.click('[data-do="printSlips"]'); await p.pdf({ path: `${out}/4-seat-slips.pdf`, preferCSSPageSize: true });

// The same exam number every time, so that old and new sample files fit together.
const exam = { ...JSON.parse(fs.readFileSync(`${out}/2-exam-file.json`, 'utf8')), examId: '00000000-0000-4000-8000-000000000001', saved: '2027-01-15T07:00:00.000Z' };
fs.writeFileSync(`${out}/2-exam-file.json`, JSON.stringify(exam));

// Two doors. Seat B2 is given out twice, one student does not come, one is not on the roster.
globalThis.window = globalThis;
for (const f of ['roster', 'checkins']) vm.runInThisContext(fs.readFileSync(`${root}/js/${f}.js`, 'utf8'), f);
const key = (last) => exam.students.find((s) => s.last === last).key;
function door(n, phone, minute, list) {
  const events = []; let t = Date.parse(`2027-01-15T07:${minute}:00.000Z`);
  const push = (e) => events.push({ n: events.length + 1, t: new Date(t += 14000).toISOString(), ...e });
  for (const [who, seat] of list) {
    if (who === 'Stranger') push({ key: '22999999', add: { id: '22999999', last: 'Stranger', first: 'Sam', note: 'registration unclear' } });
    push({ key: who === 'Stranger' ? '22999999' : key(who), in: true, seat, how: 'slip' });
  }
  const file = EC.checkins.toFile(exam, [{ logId: `sample-door-${n}`, phone, events }]);
  fs.writeFileSync(`${out}/${n}-check-ins-${phone.replace(' ', '-')}.json`, JSON.stringify({ ...file, exported: '2027-01-15T07:20:00.000Z' }));
  return `${out}/${n}-check-ins-${phone.replace(' ', '-')}.json`;
}
const files = [
  door(5, 'Door A', '50', [['Müller-Zürcher', 'C3'], ['Lefèvre', 'A1'], ['Example', 'B2'], ['Meier', 'D4'], ['Keller', 'A4'], ['Stranger', 'E1']]),
  door(6, 'Door B', '51', [['Rossi', 'B2'], ['Khan', 'C1'], ['Weber', 'D1'], ['Frei', 'B3'], ['Conti', 'A2'], ['Haddad', 'C4']]),
];
await p.click('[data-v="results"]'); await pick('openResults', files); await p.waitForSelector('#conflicts');
assert.match(await p.innerText('#summary'), /12 of 13 present/); assert.match(await p.innerText('#conflicts'), /Seat B2 was given out 2 times/);
await p.check('#conflicts label:has-text("Mia Rossi") input'); await p.click('#conflicts button');
await p.click('tbody tr:has-text("Example")'); await p.selectOption('#editSeat', 'B1');
await save('exportCsv', '7-attendance.csv');
await p.click('#resRoom [data-seat="C3"]'); await p.screenshot({ path: `${root}/images/checked-in.png` });
await b.close(); srv.close();

const names = fs.readdirSync(out).filter((f) => /^\d/.test(f)).sort(), zip = `${out}/exam-check-in-sample.zip`;
fs.rmSync(zip, { force: true }); execFileSync('zip', ['-Xq', zip, ...names], { cwd: out });
console.log(names.join('\n')); process.exit(0);
