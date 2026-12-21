// Spreadsheet import: read the file, guess which column is which, show what would happen
// (new people, people already in the network, rows that need a fix), then do it.
// Nothing is saved until the team confirms, and a whole import can be undone.
const crypto = require('crypto');
const { parseSheet } = require('./sheet');
const dupes = require('./dupes');
const { PLATFORMS, nowIso } = require('./db');
const { canEdit } = require('./people');

const IMPORT_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'twitch', 'facebook', 'x', 'snapchat'];
const PLATFORM_RX = {
  instagram: /insta|^ig\b|^ig(?=[^a-z])/, tiktok: /tik\s?tok|^tt\b/, youtube: /you\s?tube|^yt\b/, twitch: /twitch/,
  facebook: /facebook|^fb\b/, x: /twitter|^x\b|^x[^a-z]/, snapchat: /snap/,
};

function fieldList(perms) {
  const f = [
    { key: 'name', label: 'Full name', group: 'basics' },
    { key: 'firstName', label: 'First name', group: 'basics' },
    { key: 'lastName', label: 'Last name', group: 'basics' },
    { key: 'types', label: 'Network type', group: 'basics' },
    { key: 'country', label: 'Country', group: 'basics' },
    { key: 'province', label: 'Province / state', group: 'basics' },
    { key: 'city', label: 'City', group: 'basics' },
    { key: 'university', label: 'Campus / school', group: 'basics' },
    { key: 'languages', label: 'Languages', group: 'basics', multi: true },
    { key: 'niches', label: 'Niche', group: 'basics', multi: true },
    { key: 'tags', label: 'Tags', group: 'basics', multi: true },
    { key: 'campaignTypes', label: 'Campaign types', group: 'basics', multi: true },
    { key: 'availability', label: 'Availability', group: 'basics' },
    { key: 'industriesYes', label: 'Industries: yes', group: 'basics', multi: true },
    { key: 'industriesCase', label: 'Industries: case by case', group: 'basics', multi: true },
    { key: 'industriesNo', label: 'Industries: no', group: 'basics', multi: true },
  ];
  IMPORT_PLATFORMS.forEach((p) => {
    f.push({ key: `acct.${p}.handle`, label: `${PLATFORMS[p]} handle`, group: 'basics' });
    f.push({ key: `acct.${p}.followers`, label: `${PLATFORMS[p]} followers`, group: 'basics' });
    f.push({ key: `acct.${p}.avgViews`, label: `${PLATFORMS[p]} avg. views`, group: 'performance' });
    f.push({ key: `acct.${p}.engRate`, label: `${PLATFORMS[p]} engagement rate`, group: 'performance' });
  });
  f.push({ key: 'email', label: 'Email', group: 'contact' }, { key: 'phone', label: 'Phone', group: 'contact' }, { key: 'contactPref', label: 'Preferred contact', group: 'contact' });
  f.push({ key: 'rate', label: 'Starting rate', group: 'rates' }, { key: 'currency', label: 'Currency', group: 'rates' });
  f.push({ key: 'note', label: 'Internal note', group: 'notes', multi: true });
  f.push({ key: 'gender', label: 'Gender (private)', group: 'demographics' }, { key: 'ethnicity', label: 'Ethnicity (private)', group: 'demographics' });
  return f.filter((x) => canEdit(perms[x.group]));
}

/* ---------- guessing the mapping from the header row ---------- */
function guessMapping(headers, perms) {
  const allowed = new Set(fieldList(perms).map((f) => f.key));
  const used = new Set();
  const norm = (h) => String(h).toLowerCase().replace(/[_\-./]+/g, ' ').replace(/\s+/g, ' ').trim();
  const pick = (key) => (allowed.has(key) && !used.has(key) ? (used.add(key), key) : '');
  return headers.map((raw) => {
    const h = norm(raw);
    let m = '';
    for (const p of IMPORT_PLATFORMS) {
      if (!PLATFORM_RX[p].test(h)) continue;
      if (/follow|subs|fans|audience|size/.test(h)) m = pick(`acct.${p}.followers`);
      else if (/view/.test(h)) m = pick(`acct.${p}.avgViews`);
      else if (/eng/.test(h)) m = pick(`acct.${p}.engRate`);
      else m = pick(`acct.${p}.handle`);
      return m;
    }
    if (/^(first ?name|given ?name|prenom|prénom)$/.test(h)) m = pick('firstName');
    else if (/^(last ?name|surname|family ?name|nom de famille)$/.test(h)) m = pick('lastName');
    else if (/^(full ?name|name|creator|creator name|talent|ambassador|person|nom)$/.test(h)) m = pick('name');
    else if (/e ?mail|courriel/.test(h)) m = pick('email');
    else if (/phone|mobile|cell|tel\b|telephone/.test(h)) m = pick('phone');
    else if (/prefer.*contact|contact.*(method|pref)/.test(h)) m = pick('contactPref');
    else if (/^(handle|username|user name|social|social handle|account)$/.test(h)) m = pick('acct.instagram.handle');
    else if (/^(followers|follower count|audience size|total followers)$/.test(h)) m = pick('acct.instagram.followers');
    else if (/country|pays/.test(h)) m = pick('country');
    else if (/province|state|region/.test(h)) m = pick('province');
    else if (/city|ville|town|location/.test(h)) m = pick('city');
    else if (/campus|universit|school|college|ecole|école/.test(h)) m = pick('university');
    else if (/language|langue/.test(h)) m = pick('languages');
    else if (/industr/.test(h)) m = pick(/\b(no|avoid|decline|never)\b/.test(h) ? 'industriesNo' : /case|maybe|depends/.test(h) ? 'industriesCase' : 'industriesYes');
    else if (/campaign|deliverable|services/.test(h)) m = pick('campaignTypes');
    else if (/niche|category|content|genre|vertical/.test(h)) m = pick('niches');
    else if (/tag|label/.test(h)) m = pick('tags');
    else if (/avail/.test(h)) m = pick('availability');
    else if (/^(type|role|network|program|network type)$/.test(h)) m = pick('types');
    else if (/rate|price|fee|cost|starting/.test(h)) m = pick('rate');
    else if (/currency/.test(h)) m = pick('currency');
    else if (/note|comment|remark/.test(h)) m = pick('note');
    // gender / ethnicity are private: never matched automatically, only if the importer picks them by hand
    return m;
  });
}

/* ---------- reading values ---------- */
function parseFollowers(v) {
  let s = String(v || '').toLowerCase().replace(/approx\.?|about|~|around|over|\+|followers?|subs?/g, '').trim();
  if (!s) return { value: null };
  s = s.replace(/^(\d+),(\d{1,2})\s*([km])$/, '$1.$2$3').replace(/[,\s']/g, '');
  const m = /^(\d+(?:\.\d+)?)([km]?)$/.exec(s);
  if (!m) return { value: null, bad: true };
  const n = parseFloat(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1);
  return { value: Math.round(n) };
}
function parseMoney(v) {
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(String(v || '').replace(/\s/g, ''));
  if (!m) return { value: null, bad: !!String(v || '').trim() };
  return { value: Number(m[1].replace(/,/g, '')) };
}
function parsePercent(v) {
  const m = /(\d+(?:[.,]\d+)?)/.exec(String(v || ''));
  if (!m) return { value: null, bad: !!String(v || '').trim() };
  return { value: Number(m[1].replace(',', '.')) };
}
function parseTypes(v) {
  const s = String(v || '').toLowerCase(), t = [];
  if (/creator|influencer|ugc|talent/.test(s)) t.push('creator');
  if (/ambassador/.test(s)) t.push('ambassador');
  if (/affiliate/.test(s)) t.push('affiliate');
  return t;
}
function parseAvailability(v) {
  const s = String(v || '').toLowerCase().trim();
  if (!s) return null;
  if (/unavail|booked|not avail|^no\b|full|closed/.test(s)) return 'unavailable';
  if (/limit|some|part|partial|few|busy/.test(s)) return 'limited';
  return 'available';
}
// "@lea.moves", "instagram.com/lea.moves/" and "lea.moves" all become "@lea.moves"
function parseHandle(platform, v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s) || /^(www\.)?[a-z0-9.-]+\.[a-z]{2,}\//i.test(s)) {
    const m = /^(?:https?:\/\/)?(?:www\.)?[^/]+\/(?:(?:channel|c|user|in)\/)?@?([^/?#\s]+)/i.exec(s);
    if (m) return /^UC[\w-]{20,}$/.test(m[1]) ? s : '@' + m[1];
    return s;
  }
  return '@' + s.replace(/^@+/, '').replace(/\s+/g, '');
}

// Turns one spreadsheet row into the same input shape the Add form sends.
function rowToInput(row, mapping, headers, perms) {
  const input = {}, problems = [], warnings = [];
  const accounts = {};
  const multi = {};
  let first = '', last = '', note = '';
  const industries = { y: [], c: [], n: [] };
  const acct = (p) => (accounts[p] = accounts[p] || { platform: p, handle: '', followers: null, avgViews: null, engRate: null });
  mapping.forEach((key, i) => {
    if (!key) return;
    const raw = String(row[i] == null ? '' : row[i]).trim();
    if (!raw) return;
    const col = headers[i];
    if (key === 'firstName') first = first || raw;
    else if (key === 'lastName') last = last || raw;
    else if (key === 'name') input.name = input.name || raw;
    else if (key === 'types') { const t = parseTypes(raw); if (t.length) input.types = t; else warnings.push(`"${raw}" in ${col} isn't a network type (creator, ambassador, affiliate)`); }
    else if (key === 'availability') { const a = parseAvailability(raw); if (a) input.availability = a; }
    else if (key === 'email') input.email = input.email || raw.toLowerCase();
    else if (key === 'rate') { const r = parseMoney(raw); if (r.value != null) input.rates = [{ label: 'Starting rate', amount: r.value }]; else warnings.push(`Couldn't read the rate "${raw}"`); }
    else if (key === 'note') note = note ? note + '\n' + raw : raw;
    else if (key.startsWith('acct.')) {
      const [, p, f] = key.split('.');
      const a = acct(p);
      if (f === 'handle') a.handle = a.handle || parseHandle(p, raw);
      else if (f === 'followers') { const r = parseFollowers(raw); if (r.value != null) a.followers = r.value; else warnings.push(`Couldn't read ${PLATFORMS[p]} followers "${raw}"`); }
      else if (f === 'avgViews') { const r = parseFollowers(raw); if (r.value != null) a.avgViews = r.value; }
      else if (f === 'engRate') { const r = parsePercent(raw); if (r.value != null) a.engRate = r.value; }
    } else if (key === 'industriesYes') industries.y.push(raw);
    else if (key === 'industriesCase') industries.c.push(raw);
    else if (key === 'industriesNo') industries.n.push(raw);
    else if (['languages', 'niches', 'tags', 'campaignTypes'].includes(key)) multi[key] = (multi[key] ? multi[key] + ';' : '') + raw;
    else input[key] = input[key] || raw;
  });
  if (!input.name && (first || last)) input.name = [first, last].filter(Boolean).join(' ');
  Object.assign(input, multi);
  const ind = {};
  [['y', industries.y], ['c', industries.c], ['n', industries.n]].forEach(([lvl, items]) => items.join(';').split(/[;,|\n]/).map((s) => s.trim()).filter(Boolean).forEach((n) => { ind[n] = lvl; }));
  if (Object.keys(ind).length) input.industries = ind;
  const accts = Object.values(accounts).filter((a) => a.handle || a.followers != null);
  if (accts.length) input.accounts = accts.map((a) => (canEdit(perms.performance) ? a : { platform: a.platform, handle: a.handle, followers: a.followers }));
  return { input, note, problems, warnings };
}

module.exports = function makeImporter({ db, store, log }) {
  const uploads = new Map();
  const TTL = 60 * 60 * 1000;
  const sweep = () => { const t = Date.now(); for (const [k, v] of uploads) if (v.expires < t) uploads.delete(k); };

  function parse(buf, filename, who, perms) {
    sweep();
    const sheet = parseSheet(buf, filename);
    if (uploads.size >= 20) uploads.delete(uploads.keys().next().value);
    const id = crypto.randomBytes(12).toString('hex');
    uploads.set(id, { who, filename: String(filename || 'spreadsheet').slice(0, 120), headers: sheet.headers, rows: sheet.rows, rowNums: sheet.rowNums, expires: Date.now() + TTL });
    return {
      uploadId: id, filename: String(filename || ''), headers: sheet.headers, rowCount: sheet.rows.length,
      sample: sheet.rows.slice(0, 3), mapping: guessMapping(sheet.headers, perms), fields: fieldList(perms),
    };
  }
  function getUpload(id, who) {
    sweep();
    const u = uploads.get(String(id || ''));
    if (!u || u.who !== who) { const e = new Error('That upload has expired. Choose the file again.'); e.status = 410; throw e; }
    return u;
  }

  // Works out, for every row, what would happen. Shared by the preview and the real import.
  function plan(upload, mappingIn, perms, fixes = {}) {
    const allowed = new Set(fieldList(perms).map((f) => f.key));
    const mapping = upload.headers.map((_, i) => (allowed.has(mappingIn && mappingIn[i]) ? mappingIn[i] : ''));
    if (!mapping.some((k) => k === 'name' || k === 'firstName' || k === 'lastName')) {
      const e = new Error('Pick which column holds the person\'s name.'); e.status = 400; throw e;
    }
    const everyone = store.all();
    const existing = dupes.build(everyone.map((p) => ({ id: p.id, name: p.name, email: p.email, accounts: p.accounts })));
    const people = new Map(everyone.map((p) => [p.id, p]));
    const fileIdx = dupes.build([]);
    const rows = [];
    upload.rows.forEach((raw, n) => {
      const rowNo = upload.rowNums[n] || n + 2;   // the row number as it shows in the spreadsheet
      const { input, note, warnings } = rowToInput(raw, mapping, upload.headers, perms);
      const fix = fixes[rowNo] || {};
      if (fix.name != null) input.name = String(fix.name);
      if ('email' in fix) input.email = String(fix.email || '');
      const c = store.clean(input, perms);
      const problems = [...c.errors];
      if (!input.name) problems.unshift('Missing name');
      const r = { row: rowNo, name: c.values.name || '', email: c.values.email || '', problems: [...new Set(problems)], warnings, c, note, matches: [], status: 'ready' };
      if (r.problems.length) { r.status = 'error'; rows.push(r); return; }
      const cand = { name: r.name, email: r.email, accounts: (c.accounts || []).map((a) => ({ platform: a.platform, handle: a.handle })) };
      const found = dupes.find(existing, cand, { limit: 4 });
      found.forEach((m) => {
        const p = people.get(m.id);
        r.matches.push({ id: m.id, name: p ? p.name : '', location: p ? [p.city, p.province].filter(Boolean).join(', ') : '', updatedAt: p ? p.updatedAt : '', strength: m.strength, reasons: m.reasons });
      });
      const inFile = dupes.find(fileIdx, cand, { limit: 2 }).filter((m) => m.strength !== 'weak');
      inFile.forEach((m) => { r.matches.push({ id: null, row: -m.id, name: (fileIdx.all.get(m.id) || {}).name || '', strength: m.strength, reasons: m.reasons.map((x) => x + ' (earlier in this file)'), inFile: true }); });
      if (r.matches.length) {
        const top = r.matches.slice().sort((a, b) => ({ strong: 3, medium: 2, weak: 1 }[b.strength] - { strong: 3, medium: 2, weak: 1 }[a.strength]))[0];
        r.status = top.strength === 'weak' ? 'possible' : 'duplicate';
        r.top = top;
      }
      dupes.add(fileIdx, { id: -rowNo, name: r.name, email: r.email, accounts: cand.accounts });
      rows.push(r);
    });
    return { mapping, rows };
  }

  const defaultDecision = (r, bulk = {}) => {
    if (r.status === 'ready') return 'add';
    if (r.status === 'error') return 'skip';
    if (r.top.inFile) return bulk.inFile || 'skip';
    return bulk[r.top.strength] || ({ strong: 'merge', medium: 'keep', weak: 'keep' })[r.top.strength];
  };

  function preview(uploadId, who, mapping, perms, fixes) {
    const upload = getUpload(uploadId, who);
    const { rows } = plan(upload, mapping, perms, fixes);
    const out = { total: rows.length, ready: 0, duplicates: 0, possible: 0, errors: 0 };
    const attention = [], possible = [], ready = [];
    rows.forEach((r) => {
      const brief = { row: r.row, name: r.name, email: r.email, problems: r.problems, warnings: r.warnings, matches: r.matches, decision: defaultDecision(r), status: r.status };
      if (r.status === 'ready') { out.ready++; if (ready.length < 6) ready.push(brief); }
      else if (r.status === 'error') { out.errors++; if (attention.length < 1500) attention.push(brief); }
      else if (r.status === 'duplicate') { out.duplicates++; if (attention.length < 1500) attention.push(brief); }
      else { out.possible++; if (possible.length < 300) possible.push(brief); }
    });
    attention.sort((a, b) => (a.status === 'error' ? 0 : 1) - (b.status === 'error' ? 0 : 1) || a.row - b.row);
    return { counts: out, attention, possible, ready };
  }

  function commit(uploadId, who, body, perms) {
    const upload = getUpload(uploadId, who);
    const { rows } = plan(upload, body.mapping, perms, body.fixes || {});
    const decisions = body.decisions || {}, bulk = body.bulk || {};
    const ctx = { who, perms, source: 'Import: ' + upload.filename };
    const tally = { created: 0, merged: 0, skipped: 0, possibleAdded: 0, errors: 0 };
    let importId = null;
    const run = db.transaction(() => {
      importId = Number(db.prepare('INSERT INTO net_imports (filename, at, who) VALUES (?,?,?)').run(upload.filename, nowIso(), who).lastInsertRowid);
      ctx.importId = importId;
      const addNote = (pid, text) => { if (text && canEdit(perms.notes)) db.prepare('INSERT INTO net_notes (person_id, author, text, at) VALUES (?,?,?,?)').run(pid, who, text.slice(0, 2000), nowIso()); };
      for (const r of rows) {
        if (r.status === 'error') { tally.errors++; tally.skipped++; continue; }
        let d = decisions[r.row] || defaultDecision(r, bulk);
        if (!['add', 'merge', 'keep', 'skip'].includes(d)) d = defaultDecision(r, bulk);
        if (r.status === 'ready') d = 'add';
        if (d === 'merge' && (!r.top || r.top.inFile)) d = r.top && r.top.inFile ? 'skip' : 'add';
        if (d === 'skip') { tally.skipped++; continue; }
        if (d === 'merge') {
          const m = r.matches.find((x) => !x.inFile && x.id) || null;
          if (m) { store.mergeInto(m.id, r.c, ctx); addNote(m.id, r.note); tally.merged++; continue; }
        }
        const id = store.insert(r.c, ctx);
        addNote(id, r.note);
        tally.created++;
        if (r.status !== 'ready') tally.possibleAdded++;
      }
      db.prepare('UPDATE net_imports SET created=?, merged=?, skipped=? WHERE id=?').run(tally.created, tally.merged, tally.skipped, importId);
    });
    run();
    log(who, 'import', `${upload.filename}: ${tally.created} added, ${tally.merged} merged, ${tally.skipped} skipped`);
    uploads.delete(String(uploadId));
    return { importId, filename: upload.filename, ...tally };
  }

  function undo(importId, who) {
    const imp = db.prepare('SELECT * FROM net_imports WHERE id = ?').get(importId);
    if (!imp) { const e = new Error('Import not found.'); e.status = 404; throw e; }
    if (imp.undoneAt) { const e = new Error('That import was already undone.'); e.status = 409; throw e; }
    let removed = 0, kept = 0;
    db.transaction(() => {
      for (const p of db.prepare('SELECT id, createdAt, updatedAt FROM net_people WHERE import_id = ?').all(importId)) {
        if (p.updatedAt === p.createdAt) { store.remove(p.id); removed++; } else kept++;
      }
      db.prepare('UPDATE net_imports SET undoneAt = ? WHERE id = ?').run(nowIso(), importId);
    })();
    log(who, 'import-undo', `${imp.filename}: removed ${removed}, kept ${kept} that were edited since`);
    return { removed, kept, merged: imp.merged };
  }

  return { parse, preview, commit, undo, fieldList };
};
module.exports.parseFollowers = parseFollowers;
module.exports.guessMapping = guessMapping;
