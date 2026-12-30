import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
globalThis.window = globalThis;
vm.runInThisContext(readFileSync(new URL('../js/plan.js', import.meta.url), 'utf8'));
const P = globalThis.EC.plan, dir = new URL('../plans/', import.meta.url);

test('every plan in plans/ is valid', () => {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt'))) {
    const p = P.parse(readFileSync(new URL(encodeURIComponent(f), dir), 'utf8'));
    assert.deepEqual(p.errors, [], f); assert.ok(p.seats.length, f);
  }
});
test('notes are ignored, also for gaps and line numbers', () => {
  const p = P.parse('# Room\n\n  # second note\nA oo\n# between\nB oo\n\nC oo\n# end\n');
  assert.deepEqual(p.rows.map((r) => r.label || '-'), ['A', 'B', '-', 'C']); assert.deepEqual(p.errors, []);
  assert.match(P.parse('# note\nA oq').errors[0], /^Line 2:/);
  assert.deepEqual(P.parse('# only a note').seats, []);
});
