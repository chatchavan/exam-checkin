import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const site = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, site), 'utf8');

test('same version in sw.js and ui.js', () => {
  const v = (f) => read(f).match(/const VERSION = (\d+)/)[1];
  assert.equal(v('sw.js'), v('js/ui.js'));
});
test('the offline copy lists every file, and only files that exist', () => {
  const listed = [...read('sw.js').match(/const FILES = \[([^]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const f of listed) assert.ok(existsSync(new URL(f, site)), f);
  for (const f of readdirSync(new URL('js/', site))) assert.ok(listed.includes('js/' + f), f);
});
