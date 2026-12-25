'use strict';
// Floor plan as text. One line per row, front of the room first:
//   A ooo_ooo     label, then one character per place
//   o seat   s spare seat   x seat that is not used   _ aisle   (empty line = gap)
// Places are numbered from the left; unused ones keep their number, aisles do not.
window.EC = window.EC || {};

EC.plan = (() => {
  const KIND = { o: 'seat', s: 'spare', x: 'unused' };

  function parse(text) {
    const rows = [], errors = [], labels = new Set();
    text.replace(/\s+$/, '').split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) { rows.push({ gap: true }); return; }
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
    const all = rows.flatMap((r) => r.cells || []);
    return {
      rows, errors,
      seats: all.filter((c) => c.kind === 'seat').map((c) => c.id),
      spares: all.filter((c) => c.kind === 'spare').map((c) => c.id),
    };
  }

  // "B5"; a label that ends in a digit needs a separator ("1-5").
  const seatId = (label, n) => (/\d$/.test(label) ? `${label}-${n}` : `${label}${n}`);

  return { parse };
})();
