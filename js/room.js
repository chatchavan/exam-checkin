'use strict';
// Draws a floor plan: as clickable seats, or as a picture for a slide.
window.EC = window.EC || {};

EC.room = (() => {
  const { esc } = EC.ui;

  // at: Map seat -> { last, first, cls }. selected: seat id.
  function html(plan, at = new Map(), selected = '') {
    const cell = (c) => {
      if (c.kind === 'aisle') return '<span class="aisle"></span>';
      const p = at.get(c.id);
      return `<button type="button" class="seat ${c.kind} ${p?.cls || ''} ${c.id === selected ? 'sel' : ''}" data-seat="${esc(c.id)}" ${c.kind === 'unused' ? 'disabled' : ''} title="${p ? esc(`${p.first} ${p.last}`) : { seat: 'free', spare: 'spare', unused: 'not used' }[c.kind]}"><b>${esc(c.id)}</b>${p ? `<span>${esc(p.last)}</span><span>${esc(p.first)}</span>` : ''}</button>`;
    };
    return `<div class="room"><div class="seats"><div class="front">Front</div>${plan.rows.map((r) => (r.gap ? '<div class="srow gap"></div>' : `<div class="srow"><span class="lab">${esc(r.label)}</span>${r.cells.map(cell).join('')}</div>`)).join('')}</div></div>`;
  }

  // Empty plan as a PNG, for the slide shown in the room.
  async function picture(plan) {
    const W = 90, H = 56, G = 8, A = 40, X0 = 60, PAD = 30;
    let y = PAD + 50, right = 0;
    const out = [];
    for (const r of plan.rows) {
      if (r.gap) { y += 26; continue; }
      let x = PAD + X0;
      out.push(`<text x="${PAD + 20}" y="${y + H / 2 + 9}" font-size="26" font-weight="700" fill="#565f70" text-anchor="middle">${esc(r.label)}</text>`);
      for (const c of r.cells) {
        if (c.kind === 'aisle') { x += A; continue; }
        const off = c.kind === 'unused';
        out.push(`<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="8" fill="${off ? '#f1f2f6' : '#e6edf7'}" stroke="${off ? '#dfe2ea' : '#3a5a8c'}" stroke-width="2"/>`
          + `<text x="${x + W / 2}" y="${y + H / 2 + 9}" font-size="26" font-weight="700" fill="${off ? '#b9c1d1' : '#1b1e27'}" text-anchor="middle">${esc(c.id)}</text>`);
        x += W + G; right = Math.max(right, x - G);
      }
      y += H + G;
    }
    const w = right + PAD, h = y + PAD - G, mid = (PAD + X0 + right) / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}" font-family="Helvetica, Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>
      <text x="${mid}" y="${PAD + 14}" font-size="22" fill="#565f70" text-anchor="middle">Front</text><rect x="${mid - 150}" y="${PAD + 26}" width="300" height="5" fill="#565f70"/>${out.join('')}</svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 });
    canvas.getContext('2d').drawImage(img, 0, 0, w * 2, h * 2);
    return new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  }

  return { html, picture };
})();
