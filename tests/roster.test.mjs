import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

globalThis.window = globalThis;
for (const f of ['csv', 'roster']) vm.runInThisContext(readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), f);
const { csv, roster: R } = globalThis.EC;
const load = (text, order) => { const rows = csv.parse(text); const cols = R.guessColumns(rows); return { cols, ...R.build(rows, cols, order) }; };

test('CSV: quotes, delimiters, blank lines, sep= hint', () => {
  assert.deepEqual(csv.parse('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n;\r\n'), [['a', 'b'], ['x;1', 'say "hi"']]);
  assert.deepEqual(csv.parse('sep=|\na|b\n1|2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(csv.parse(''), []);
});
test('CSV: encodings', () => {
  assert.equal(csv.decode(new TextEncoder().encode('Müller')), 'Müller');
  assert.equal(csv.decode(Uint8Array.from([0x4d, 0xfc, 0x6c])), 'Mül');
  assert.equal(csv.decode(Uint8Array.from([0xff, 0xfe, 0xfc, 0])), 'ü');
});
test('CSV: export round trip and formula guard', () => {
  assert.deepEqual(csv.parse(csv.stringify([['a', 'x,"y"'], ['=1+1', 'ü\nz']])), [['a', 'x,"y"'], ["'=1+1", 'ü\nz']]);
});
test('exam-processing register: registration;name;id', () => {
  const r = load('registration;name;id\n21-734-105;Müller, Jörg;jmuell\n19222333;Zoé Lefèvre;zlefev\n');
  assert.deepEqual(r.students, [{ id: '21734105', last: 'Müller', first: 'Jörg' }, { id: '19222333', last: 'Lefèvre', first: 'Zoé' }]);
  assert.deepEqual(r.problems, []);
});
test('other headers, and no header at all', () => {
  assert.deepEqual(load('Vorname,Nachname,Matrikelnummer\nAnna,Frei,21734105').students, [{ id: '21734105', last: 'Frei', first: 'Anna' }]);
  const c = R.guessColumns(csv.parse('Frei,21734105\nGraf,21734106'));
  assert.deepEqual(c, { hasHeader: false, id: 1, last: -1, first: -1 });
});
test('one name column without comma follows the chosen order', () => {
  assert.deepEqual(R.splitName('Anna Maria Frei'), { last: 'Frei', first: 'Anna Maria' });
  assert.deepEqual(R.splitName('Frei Anna Maria', 'last-first'), { last: 'Frei', first: 'Anna Maria' });
});
test('sample roster', () => {
  const r = load(readFileSync(new URL('../sample/1-roster.csv', import.meta.url), 'utf8'));
  assert.equal(r.students.length, 12); assert.deepEqual(r.problems, []);
  assert.deepEqual(r.students[0], { id: '21734105', last: 'Müller-Zürcher', first: 'Jörg' });
});
test('problems are reported, people are kept', () => {
  const r = load('id_x,student_id,lastname,firstname\n1,2173410,Short,Sam\n2,,None,Nora\n3,21734105,Frei,Anna\n4,21734105,Frei,Anna\n5,21734105,Graf,Sara');
  assert.deepEqual(r.students.map((s) => s.last), ['Short', 'None', 'Frei', 'Graf']);
  assert.equal(r.problems.length, 4);
});
test('codes: card prefix, separators, URL; not longer numbers', () => {
  assert.deepEqual(R.idsIn('UP12345678'), ['12345678']);
  assert.deepEqual(R.idsIn('21-734-105'), ['21734105']);
  assert.deepEqual(R.idsIn('https://x.example/c?id=21734105&t=1700000000000'), ['21734105']);
  assert.deepEqual(R.idsIn('123456789'), []);
  assert.deepEqual(R.idsIn('01.02.2003'), []);
});
const people = [['Müller-Zürcher', 'Jörg', '21734105'], ['Lefèvre', 'Zoé', '19222333'], ['Meier', 'Anna', '21000001'], ['Meier', 'Anja', '21000002']].map(([last, first, id]) => ({ last, first, id }));
test('card text: number wins, names are ranked, strangers get nothing', () => {
  assert.deepEqual(R.byCardText(people, ['Anna Meier', '19-222-333']).candidates.map((c) => [c.student.first, c.by]), [['Zoé', 'number']]);
  assert.equal(R.byCardText(people, ['Example University', 'Jorg Muller-Zurcher', '01.02.2003']).candidates[0].student.first, 'Jörg');
  assert.equal(R.byCardText(people, ['Joerg Mueller-Zuercher']).candidates[0].score, 1);
  assert.deepEqual(R.byCardText(people, ['Anja Meler']).candidates.map((c) => c.student.first), ['Anja', 'Anna']);
  assert.deepEqual(R.byCardText(people, ['Example University', 'Xaver Quint']).candidates, []);
});
test('exam file: round trip and rejection', () => {
  const e = R.createExam({ name: ' Demo ', mode: 'none', plan: 'A oo', students: people });
  assert.equal(e.name, 'Demo'); assert.equal(e.plan, '');
  assert.deepEqual(R.readExam(JSON.stringify(e)), e);
  for (const bad of ['x', 'null', '{}', JSON.stringify({ ...e, students: [{}] }), JSON.stringify({ ...e, version: 2 })]) assert.throws(() => R.readExam(bad));
});
