'use strict';
// CSV reading and writing. Delimiter is detected: comma, semicolon, tab or |.
window.EC = window.EC || {};

EC.csv = (() => {
  const DELIMS = [',', ';', '\t', '|'];

  // Bytes to text: UTF-8 or UTF-16 with BOM, otherwise Windows-1252 (Excel's plain "CSV").
  function decode(buffer) {
    const b = new Uint8Array(buffer);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
    catch { return new TextDecoder('windows-1252').decode(b); }
  }

  function detectDelimiter(text) {
    const counts = Object.fromEntries(DELIMS.map((d) => [d, 0]));
    let quoted = false;
    for (const ch of text) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted) {
        if (ch === '\n' || ch === '\r') break;
        if (ch in counts) counts[ch]++;
      }
    }
    return DELIMS.reduce((best, d) => (counts[d] > counts[best] ? d : best), ',');
  }

  // Returns the rows as arrays of trimmed cells, without empty rows.
  function parse(input) {
    let text = input.replace(/^\uFEFF/, '').replace(/^(?:[ \t]*\r?\n)+/, ''), delim;
    const sep = text.match(/^sep=(.)\r?\n/i); // Excel's own hint line
    if (sep) { delim = sep[1]; text = text.slice(sep[0].length); } else delim = detectDelimiter(text);
    const rows = [];
    let row = [], cell = '', quoted = false;
    const endRow = () => { row.push(cell.trim()); cell = ''; if (row.some(Boolean)) rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ''; }
      else if (ch === delim) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRow(); }
      else cell += ch;
    }
    if (cell || row.length) endRow();
    return rows;
  }

  // Text that a spreadsheet would run as a formula gets a leading apostrophe.
  function stringify(rows) {
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  return { decode, parse, stringify };
})();
