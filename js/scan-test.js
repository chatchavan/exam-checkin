'use strict';
const $ = (id) => document.getElementById(id);
const S = EC.scanner, video = $('video'), canvas = document.createElement('canvas');
const report = [];
let running = false, busy = false, track = null, seen = new Map(), attempts = 0, since = 0;

const say = (t, kind = '') => { $('status').textContent = t; $('status').className = 'status ' + kind; };
// Letters become a and digits 9, so a shared report holds no personal data.
const mask = (t) => t.replace(/\p{L}/gu, 'a').replace(/\d/g, '9');

function add(kind, value, note) {
  const li = document.createElement('li');
  const v = Object.assign(document.createElement('div'), { className: 'val', textContent: value });
  const n = Object.assign(document.createElement('div'), { className: 'muted', textContent: `${kind} · ${note}` });
  li.append(v, n);
  $('log').prepend(li);
  report.push(`${kind} | ${mask(value)} | ${value.length} chars | ${note}`);
}

function showCodes(codes, note) {
  for (const c of codes) {
    if (Date.now() - (seen.get(c.text) || 0) < 3000) continue;
    seen.set(c.text, Date.now());
    add(c.format, c.text, note);
    say(`Read ${c.format}`, 'ok');
  }
}

async function loop() {
  if (!running) return;
  if (!busy && video.videoWidth) {
    try {
      attempts++;
      const t = performance.now();
      const codes = await S.readCodes(S.grab(video, $('frame'), canvas));
      if (codes.length) {
        showCodes(codes, `${Math.round(performance.now() - t)} ms, after ${((Date.now() - since) / 1000).toFixed(1)} s and ${attempts} tries`);
        attempts = 0; since = Date.now();
      }
    } catch (e) { say('Reading failed: ' + e.message, 'danger'); running = false; return; }
  }
  setTimeout(loop, 80);
}

async function start(deviceId) {
  try {
    say('Starting…');
    await S.loadZxing();
    track = await S.openCamera(video, deviceId);
    const cams = await S.listCameras(), current = track.getSettings().deviceId;
    $('lens').replaceChildren(...cams.map((c, i) => new Option(c.label || `Camera ${i + 1}`, c.deviceId, false, c.deviceId === current)));
    $('lens').disabled = false; $('ocr').disabled = false;
    const s = track.getSettings();
    report.push(`camera | ${track.label} | ${s.width}x${s.height}`);
    say(`Scanning with ${track.label} (${s.width}×${s.height}). Hold a barcode or QR code in the frame.`);
    since = Date.now(); attempts = 0;
    if (!running) { running = true; loop(); }
  } catch (e) { say(`Camera not available: ${e.name} ${e.message}`, 'danger'); }
}

async function ocr(source, note) {
  busy = true; $('ocr').disabled = true;
  try {
    say('Reading text… the first time takes longer.');
    const t = performance.now();
    const lines = await S.readText(source);
    if (lines.length) add('Text', lines.join(' ⏎ '), `${note}, ${((performance.now() - t) / 1000).toFixed(1)} s`);
    say(lines.length ? `Read ${lines.length} lines of text` : 'No text found', lines.length ? 'ok' : 'warn');
  } catch (e) { say('Text reading failed: ' + (e.message || e), 'danger'); }
  busy = false; $('ocr').disabled = !track;
}

$('start').onclick = () => start();
$('lens').onchange = () => start($('lens').value);
$('ocr').onclick = () => {
  const still = document.createElement('canvas');
  S.grab(video, $('frame'), still);
  ocr(still, `camera ${still.width}×${still.height}`);
};
$('file').onchange = async () => {
  const f = $('file').files[0];
  if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const codes = await S.readCodes(ctx.getImageData(0, 0, c.width, c.height));
    seen.clear(); showCodes(codes, 'photo');
    if (!codes.length) report.push('photo | no code found');
    await ocr(c, `photo ${c.width}×${c.height}`);
    if (!codes.length) say('No barcode found in the photo. Text result, if any, is below.', 'warn');
  } catch (e) { say('Could not read this picture: ' + e.message, 'danger'); }
  $('file').value = '';
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText([navigator.userAgent, ...report].join('\n')); say('Report copied. Letters and digits are replaced.', 'ok'); }
  catch (e) { say('Copy failed: ' + e.message, 'danger'); }
};
$('clear').onclick = () => { $('log').replaceChildren(); report.length = 0; seen.clear(); say('Cleared.'); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { running = false; S.closeCamera(video); track = null; $('ocr').disabled = true; }
  else if ($('lens').disabled === false) start($('lens').value);
});
