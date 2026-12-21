// Reads a spreadsheet the team uploads: .csv / .tsv, or .xlsx (a zip of XML files, read with
// Node's own zlib so there is nothing extra to install). Returns { headers, rows } with every
// cell as plain text.
const zlib = require('zlib');

const MAX_ROWS = 20000;
const MAX_COLS = 200;

function decodeXml(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&'; if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'quot') return '"'; if (k === 'apos') return "'";
    const code = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    try { return String.fromCodePoint(code); } catch (e2) { return ''; }
  });
}

/* ---------- CSV / TSV ---------- */
function parseCsv(text) {
  text = String(text).replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const count = (ch) => { let n = 0, q = false; for (const c of first) { if (c === '"') q = !q; else if (!q && c === ch) n++; } return n; };
  const delim = [',', ';', '\t'].map((d) => [d, count(d)]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = ''; rows.push(row); row = [];
      if (rows.length > MAX_ROWS + 5) throw new Error('That file has more than ' + MAX_ROWS + ' rows. Split it and import it in parts.');
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/* ---------- XLSX ---------- */
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('That is not a valid .xlsx file.');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const files = {};
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10), csize = buf.readUInt32LE(off + 20);
    const nlen = buf.readUInt16LE(off + 28), elen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nlen);
    off += 46 + nlen + elen + clen;
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) continue;
    if (lho + 30 > buf.length || buf.readUInt32LE(lho) !== 0x04034b50) continue;
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const data = buf.subarray(start, start + csize);
    const out = method === 0 ? data : zlib.inflateRawSync(data, { maxOutputLength: 60 * 1024 * 1024 });
    total += out.length;
    if (total > 120 * 1024 * 1024) throw new Error('That spreadsheet is too large to read.');
    files[name] = out;
  }
  return files;
}

const colIndex = (letters) => letters.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function parseXlsx(buf, nums) {
  const files = unzip(buf);
  const text = (n) => (files[n] ? files[n].toString('utf8') : '');
  // the first sheet in the workbook
  let sheetFile = null;
  const wb = text('xl/workbook.xml'), rels = text('xl/_rels/workbook.xml.rels');
  const sm = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb);
  if (sm) {
    const rm = new RegExp('<Relationship\\b[^>]*\\bId="' + sm[1].replace(/[^\w]/g, '') + '"[^>]*>').exec(rels);
    const tm = rm && /\bTarget="([^"]+)"/.exec(rm[0]);
    if (tm) sheetFile = 'xl/' + tm[1].replace(/^\/?(xl\/)?/, '');
  }
  if (!sheetFile || !files[sheetFile]) sheetFile = Object.keys(files).filter((k) => k.startsWith('xl/worksheets/')).sort()[0];
  if (!sheetFile) throw new Error('That spreadsheet has no sheets.');

  const shared = [];
  const sst = text('xl/sharedStrings.xml').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(sst))) {
    let s = '';
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g; let t;
    while ((t = tRe.exec(m[1]))) s += t[1];
    shared.push(decodeXml(s));
  }

  const xml = files[sheetFile].toString('utf8');
  const rows = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let r;
  while ((r = rowRe.exec(xml))) {
    const cells = [];
    const rowAttr = /\br="(\d+)"/.exec((/<row\b[^>]*>/.exec(r[0]) || [''])[0]);
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let c;
    while ((c = cRe.exec(r[1]))) {
      const attrs = c[1], inner = c[2] || '';
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs);
      if (!ref) continue;
      const idx = colIndex(ref[1]);
      if (idx >= MAX_COLS) continue;
      const type = (/\bt="([^"]+)"/.exec(attrs) || [])[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner);
      let val = '';
      if (type === 's') val = v ? (shared[Number(v[1])] || '') : '';
      else if (type === 'inlineStr') { const ts = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''); val = decodeXml(ts); }
      else if (type === 'b') val = v && v[1] === '1' ? 'TRUE' : 'FALSE';
      else val = v ? decodeXml(v[1]) : '';
      cells[idx] = val;
    }
    for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
    rows.push(cells);
    if (nums) nums.push(rowAttr ? Number(rowAttr[1]) : rows.length);
    if (rows.length > MAX_ROWS + 5) throw new Error('That file has more than ' + MAX_ROWS + ' rows. Split it and import it in parts.');
  }
  return rows;
}

function parseSheet(buf, filename) {
  const name = String(filename || '').toLowerCase();
  let rows, nums = [];
  if (name.endsWith('.xlsx') || (buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50)) rows = parseXlsx(buf, nums);
  else if (name.endsWith('.xls')) throw new Error('Old .xls files can\'t be read. In Excel choose Save As, then .xlsx or .csv.');
  else { rows = parseCsv(buf.toString('utf8')); nums = rows.map((_, i) => i + 1); }   // nums: each row's number in the spreadsheet
  rows = rows.map((r) => r.map((c) => String(c == null ? '' : c).trim()));
  // the header is the first row with at least two filled cells (skips titles and blank lines)
  let h = rows.findIndex((r) => r.filter(Boolean).length >= 2);
  if (h < 0) throw new Error('That file looks empty.');
  const width = Math.min(MAX_COLS, Math.max(...rows.slice(h).map((r) => r.length)));
  const seen = new Map();
  const headers = Array.from({ length: width }, (_, i) => {
    let t = rows[h][i] || 'Column ' + (i + 1);
    const k = t.toLowerCase();
    seen.set(k, (seen.get(k) || 0) + 1);
    if (seen.get(k) > 1) t = `${t} (${seen.get(k)})`;
    return t;
  });
  const body = [], rowNums = [];
  rows.slice(h + 1).forEach((r, k) => {
    const cells = Array.from({ length: width }, (_, i) => r[i] || '');
    if (cells.some(Boolean)) { body.push(cells); rowNums.push(nums[h + 1 + k]); }
  });
  if (!body.length) throw new Error('That file has a header row but no people under it.');
  if (body.length > MAX_ROWS) throw new Error('That file has more than ' + MAX_ROWS + ' rows. Split it and import it in parts.');
  return { headers, rows: body, rowNums, headerRow: nums[h] };
}

module.exports = { parseSheet, parseCsv, parseXlsx };
