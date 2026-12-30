'use strict';
// Floor plan as text. One line per row, front of the room first:
//   A ooo_ooo     label, then one character per place
//   o seat   s spare seat   x seat that is not used   _ aisle   (empty line = gap)
//   # note        ignored
// Places are numbered from the left; unused ones keep their number, aisles do not.
window.EC = window.EC || {};

EC.plan = (() => {
  const KIND = { o: 'seat', s: 'spare', x: 'unused' };

  function parse(text) {
    const rows = [], errors = [], labels = new Set();
    text.split(/\r?\n/).forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      if (!line.trim()) { if (rows.length) rows.push({ gap: true }); return; }
      const m = line.trim().match(/^([A-Za-z0-9]+)[\s:]+(.+)$/);
      if (!m) { errors.push(`Line ${i + 1}: write a row label, a space, then the seats.`); return; }
      const label = m[1].toUpperCase();
      if (labels.has(label)) errors.push(`Line ${i + 1}: row ${label} is there twice.`);
      labels.add(label);
      let n = 0;
      const cells = [];
      for (const ch of m[2].replace(/\s/g, '').toLowerCase()) {
        if (ch === '_') cells.push({ kind: 'aisle' });
        else if (KIND[ch]) cells.push({ kind: KIND[ch], id: seatId(label, ++n) });
        else { errors.push(`Line ${i + 1}: "${ch}" is not one of o s x _`); break; }
      }
      rows.push({ label, cells });
    });
    while (rows.at(-1)?.gap) rows.pop();
    const all = rows.flatMap((r) => r.cells || []);
    return {
      rows, errors,
      seats: all.filter((c) => c.kind === 'seat').map((c) => c.id),
      spares: all.filter((c) => c.kind === 'spare').map((c) => c.id),
    };
  }

  // "B5"; a label that ends in a digit needs a separator ("1-5").
  const seatId = (label, n) => (/\d$/.test(label) ? `${label}-${n}` : `${label}${n}`);

  // Uniform random integer below n, from the system's random source.
  function below(n) {
    const limit = Math.floor(2 ** 32 / n) * n, buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  function shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Gives every student a random seat. Students beyond the number of seats get none.
  function draw(students, seats) {
    const pool = shuffle(seats), order = shuffle(students.map((_, i) => i));
    const out = students.map(({ seat, ...s }) => s);
    order.forEach((i, k) => { if (pool[k]) out[i].seat = pool[k]; });
    return out;
  }

  // Seat slips carry "SEAT:B5".
  const slipText = (id) => `SEAT:${id}`;
  const seatFromSlip = (text) => text.match(/^SEAT:([A-Z0-9-]+)$/)?.[1] || null;

  return { parse, draw, slipText, seatFromSlip };
})();
