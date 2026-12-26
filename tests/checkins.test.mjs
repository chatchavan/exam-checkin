import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

globalThis.window = globalThis;
for (const f of ['csv', 'roster', 'plan', 'checkins']) vm.runInThisContext(readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), f);
const { roster: R, plan: P, checkins: C } = globalThis.EC;

const exam = R.createExam({ name: 'X', mode: 'slips', plan: 'A oo_o\n\nB xos', students: [{ id: '10000001', last: 'A', first: 'a' }, { id: '10000002', last: 'B', first: 'b' }, { id: '', last: 'C', first: 'c' }] });
let clock = 0;
const log = (logId, phone, ...ev) => ({ logId, phone, events: ev.map((e, i) => ({ n: i + 1, t: new Date(1e12 + ++clock * 1000).toISOString(), ...e })) });
const on = (key, seat = '') => ({ key, in: true, seat }), off = (key) => ({ key, in: false });
const file = (logs, edits, x = exam) => JSON.parse(JSON.stringify(C.toFile(x, logs, edits)));
const run = (...files) => C.combine(C.join(files.map((f) => C.readFile(JSON.stringify(f)))));
const inn = (v) => v.people.filter((p) => p.in).map((p) => `${p.last}:${p.seat}`).sort();

test('plan: numbering, kinds, slip codes', () => {
  const p = P.parse(exam.plan);
  assert.deepEqual([p.seats, p.spares, p.errors], [['A1', 'A2', 'A3', 'B2'], ['B3'], []]);
  assert.deepEqual(P.parse('1 oo').seats, ['1-1', '1-2']);
  assert.equal(P.seatFromSlip(P.slipText('1-2')), '1-2');
  assert.equal(P.seatFromSlip('UP12345678'), null);
  assert.equal(P.parse('A oo\nA oq').errors.length, 2);
});
test('draw: every student one seat, no seat twice, evenly spread', () => {
  const people = Array.from({ length: 4 }, (_, i) => ({ id: String(i) })), count = {};
  for (let k = 0; k < 6000; k++) {
    const seats = P.draw(people, ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']).map((s) => s.seat);
    assert.equal(new Set(seats).size, 4);
    count[seats[0]] = (count[seats[0]] || 0) + 1;
  }
  assert.equal(Object.keys(count).length, 6);
  for (const n of Object.values(count)) assert.ok(n > 850 && n < 1150, String(n));
  assert.equal(P.draw(people, ['A1']).filter((s) => s.seat).length, 1);
});
test('keys stay the same when the roster is saved again', () => {
  assert.deepEqual(exam.students.map((s) => s.key), ['10000001', '10000002', 'C, c']);
  assert.deepEqual(R.withKeys([{ id: '1', last: 'x', first: '' }, { id: '1', last: 'y', first: '' }]).map((s) => s.key), ['1', '1 (2)']);
});
test('one phone: last entry counts', () => {
  assert.deepEqual(inn(run(file([log('p1', 'A', on('10000001', 'A1'), off('10000001'), on('10000002', 'A1'))]))), ['B:A1']);
});
test('two phones: joined; the same phone twice counts once', () => {
  const l1 = log('p1', 'A', on('10000001', 'A1')), longer = { ...l1, events: [...l1.events, { n: 2, t: '2027', ...on('C, c', 'A3') }] };
  const v = run(file([longer]), file([log('p2', 'B', on('10000002', 'A2'))]), file([l1]));
  assert.deepEqual(inn(v), ['A:A1', 'B:A2', 'C:A3']); assert.deepEqual(v.conflicts, []);
});
test('conflicts: seat given twice, person seated twice, and decisions', () => {
  const a = file([log('p1', 'A', on('10000001', 'A1'), on('C, c', 'A3'))]), b = file([log('p2', 'B', on('10000002', 'A1'), on('C, c', 'B2'))]);
  const v = run(a, b);
  assert.deepEqual(v.conflicts.map((c) => c.type).sort(), ['seat', 'twice']);
  const edits = [{ key: '10000002', t: '2030', in: true, seat: '' }, { key: 'C, c', t: '2030', in: true, seat: 'B2' }];
  const w = run(a, b, file([], edits));
  assert.deepEqual(w.conflicts, []); assert.deepEqual(inn(w), ['A:A1', 'B:', 'C:B2']);
});
test('same person on two phones with the same or no seat is no conflict', () => {
  const v = run(file([log('p1', 'A', on('10000001'))]), file([log('p2', 'B', on('10000001', 'A1'))]));
  assert.deepEqual(v.conflicts, []); assert.deepEqual(inn(v), ['A:A1']);
  assert.equal(v.people.find((p) => p.in).phone, 'A, B');
});
test('added people: same number on two phones is one person; undone ones vanish', () => {
  const add = (key, last) => ({ key, add: { id: key, last, first: '', note: 'n' } });
  const v = run(file([log('p1', 'A', add('9', 'Z'), on('9'), add('8', 'Y'), on('8'), off('8'))]), file([log('p2', 'B', add('9', 'Z'), on('9'))]));
  assert.deepEqual(inn(v), ['Z:']); assert.equal(v.people.length, 4);
});
test('wrong files are refused', () => {
  assert.throws(() => C.readFile(JSON.stringify(exam)), /exam file/);
  assert.throws(() => C.readFile('{}')); assert.throws(() => C.readFile('nope'));
  assert.throws(() => C.join([file([]), file([], [], { ...exam, examId: 'other' })]), /another exam/);
});
