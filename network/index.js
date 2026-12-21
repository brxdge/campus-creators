// ============================================================
// Network: the team's private database of creators, ambassadors and affiliates.
//
// Staff only. Every route under /api/network needs a Workspace staff login (or the admin
// passcode), and then a role in the Network (Admin / Manager / Coordinator / Viewer). A staff
// login with no Network role gets nothing, so the feature stays hidden until an admin turns
// it on for someone on the Team access screen.
//
//   network/db.js        tables, permission defaults, starting option lists
//   network/people.js    reading, cleaning and saving people; hides what a role may not see
//   network/dupes.js     finding people who are already in the network
//   network/sheet.js     reading .csv / .xlsx files
//   network/importer.js  spreadsheet import (preview, confirm, undo)
//   network/export.js    CSV export limited to what the role may export
//
// Turn the whole thing off with NETWORK_CRM=off.
// ============================================================
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const dbmod = require('./db');
const makeStore = require('./people');
const makeImporter = require('./importer');
const exporter = require('./export');
const dupes = require('./dupes');

const { J, nowIso, GROUPS, LEVELS, ROLES, ROLE_LABEL, DEFAULT_PERMS, NETWORK_TYPES, PLATFORMS, AVAILABILITY, DEFAULT_OPTIONS } = dbmod;
const { canView, canEdit, canExport } = makeStore;
const STALE_DAYS = 45;
const SHORTLIST_STATUS = ['shortlisted', 'contacted', 'confirmed', 'declined'];
const OPTION_FIELD = { niche: 'niches', industry: 'industries', campaign: 'campaignTypes', language: 'languages', tag: 'tags' };

const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra });
const list = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : []);
const lc = (s) => String(s || '').toLowerCase();

module.exports = function network(opts) {
  const router = express.Router();
  const db = dbmod.open(opts.dataDir);
  const store = makeStore(db);
  const photoDir = path.join(opts.dataDir, 'network-photos');
  const requireAuth = opts.requireAuth;
  const listStaff = opts.listStaff || (() => []);

  const log = (who, action, detail = '', personId = null) => {
    try { db.prepare('INSERT INTO net_log (at, who, action, detail, person_id) VALUES (?,?,?,?,?)').run(nowIso(), who, action, String(detail).slice(0, 500), personId); } catch (e) { /* the log never blocks the work */ }
  };
  const importer = makeImporter({ db, store, log });

  /* ---------- roles and the permission grid ---------- */
  let gridCache = null;
  function grid() {
    if (gridCache) return gridCache;
    const row = db.prepare("SELECT value FROM net_settings WHERE key = 'perms'").get();
    const saved = row ? J(row.value, {}) : {};
    const g = {};
    for (const role of ROLES) {
      g[role] = {};
      for (const grp of Object.keys(GROUPS)) {
        let lvl = saved[role] && saved[role][grp];
        if (!LEVELS.includes(lvl)) lvl = DEFAULT_PERMS[role][grp];
        g[role][grp] = lvl;
      }
    }
    g.admin = { ...DEFAULT_PERMS.admin };   // the admin row can't be changed, so nobody gets locked out
    gridCache = g;
    return g;
  }
  function roleOf(session) {
    if (!session) return null;
    if (session.virtual) return 'admin';
    const r = db.prepare('SELECT role FROM net_access WHERE username = ? COLLATE NOCASE').get(session.username);
    return r ? r.role : null;
  }

  router.use('/api/network', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  router.use('/api/network', requireAuth, (req, res, next) => {
    const role = roleOf(req.session);
    if (!role) return res.status(403).json({ error: 'no_access', message: 'The Network isn\'t turned on for your login. Ask an admin to give you access.' });
    req.net = { role, perms: grid()[role], who: req.session.username || 'Staff' };
    next();
  });
  const adminOnly = (req, res, next) => (req.net.role === 'admin' ? next() : res.status(403).json({ error: 'Only admins can do that.' }));
  const need = (req, group, level = 'edit') => {
    const l = req.net.perms[group];
    if (level === 'edit' ? !canEdit(l) : !canView(l)) throw fail(403, `Your role can't ${level === 'edit' ? 'change' : 'see'} ${GROUPS[group].label.toLowerCase()}.`);
  };
  const h = (fn) => (req, res) => {
    try { Promise.resolve(fn(req, res)).catch((e) => sendErr(res, e)); } catch (e) { sendErr(res, e); }
  };
  function sendErr(res, e) {
    if (e && e.status) return res.status(e.status).json({ error: e.message, ...(e.extra || {}) });
    console.error('[network]', e);
    res.status(500).json({ error: 'Something went wrong. Try again in a moment.' });
  }

  /* ---------- options (categories, tags, locations) ---------- */
  function options() {
    const out = {};
    const everyone = store.all();
    for (const kind of Object.keys(DEFAULT_OPTIONS)) {
      const base = DEFAULT_OPTIONS[kind].slice();
      const seen = new Set(base.map(lc));
      const add = (n) => { const t = String(n || '').trim(); if (t && !seen.has(lc(t))) { seen.add(lc(t)); base.push(t); } };
      db.prepare('SELECT name FROM net_options WHERE kind = ? ORDER BY name').all(kind).forEach((r) => add(r.name));
      const f = OPTION_FIELD[kind];
      everyone.forEach((p) => (kind === 'industry' ? Object.keys(p.industries || {}) : p[f] || []).forEach(add));
      out[kind] = base;
    }
    const uniq = (f) => [...new Set(everyone.map((p) => p[f]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    out.locations = { countries: uniq('country'), provinces: uniq('province'), cities: uniq('city'), campuses: uniq('university') };
    return out;
  }

  /* ---------- listing, searching, filtering ---------- */
  const cutoff = () => new Date(Date.now() - STALE_DAYS * 86400000).toISOString();
  function summary(p, perms, stale) {
    const accounts = p.accounts.map((a) => ({ platform: a.platform, handle: a.handle, followers: a.followers }));
    const amounts = canView(perms.rates) ? (p.rates || []).map((r) => r.amount).filter((n) => n != null) : [];
    return {
      id: p.id, name: p.name, types: p.types, hasPhoto: p.hasPhoto, country: p.country, province: p.province, city: p.city, university: p.university,
      niches: p.niches, tags: p.tags, languages: p.languages, availability: p.availability, accounts,
      totalFollowers: accounts.reduce((s, a) => s + (a.followers || 0), 0),
      startingRate: amounts.length ? Math.min(...amounts) : null, currency: canView(perms.rates) ? p.currency : undefined,
      updatedAt: p.updatedAt, updatedBy: p.updatedBy, stale: p.updatedAt < stale,
    };
  }
  function filterPeople(q, perms) {
    const stale = cutoff();
    const term = lc(q.q).trim().replace(/^@/, '');
    const tokens = term ? term.split(/\s+/) : [];
    const f = {
      type: list(q.type), country: list(q.country).map(lc), province: list(q.province).map(lc), city: list(q.city).map(lc), campus: list(q.campus).map(lc),
      platform: list(q.platform), availability: list(q.availability), language: list(q.language).map(lc), niche: list(q.niche).map(lc),
      industry: list(q.industry).map(lc), campaign: list(q.campaign).map(lc), tag: list(q.tag).map(lc),
    };
    const minF = q.minFollowers ? Number(q.minFollowers) : null, maxF = q.maxFollowers ? Number(q.maxFollowers) : null;
    const rateMax = q.rateMax && canView(perms.rates) ? Number(q.rateMax) : null;
    const includeCase = q.industryCase === '1';
    const base = [];
    for (const p of store.all()) {
      if (tokens.length) {
        const hay = lc([p.name, p.accounts.map((a) => a.handle.replace(/^@/, '')).join(' '), canView(perms.contact) ? p.email : ''].join(' '));
        if (!tokens.every((t) => hay.includes(t))) continue;
      }
      if (f.country.length && !f.country.includes(lc(p.country))) continue;
      if (f.province.length && !f.province.includes(lc(p.province))) continue;
      if (f.city.length && !f.city.includes(lc(p.city))) continue;
      if (f.campus.length && !f.campus.includes(lc(p.university))) continue;
      if (f.availability.length && !f.availability.includes(p.availability)) continue;
      if (f.language.length && !p.languages.some((l) => f.language.includes(lc(l)))) continue;
      if (f.niche.length && !p.niches.some((n) => f.niche.includes(lc(n)))) continue;
      if (f.platform.length && !p.accounts.some((a) => f.platform.includes(a.platform))) continue;
      if (f.campaign.length && !f.campaign.every((c) => p.campaignTypes.some((x) => lc(x) === c))) continue;
      if (f.tag.length && !f.tag.every((t) => p.tags.some((x) => lc(x) === t))) continue;
      if (f.industry.length) {
        const ind = {}; Object.entries(p.industries || {}).forEach(([k, v]) => { ind[lc(k)] = v; });
        if (!f.industry.every((i) => ind[i] === 'y' || (includeCase && ind[i] === 'c'))) continue;
      }
      if (q.restricted === '1' && !(p.restrictedAge === 1 && p.restrictedLocation === 1)) continue;
      if (q.stale === '1' && !(p.updatedAt < stale)) continue;
      const s = summary(p, perms, stale);
      const fol = f.platform.length ? p.accounts.filter((a) => f.platform.includes(a.platform)).reduce((t, a) => t + (a.followers || 0), 0) : s.totalFollowers;
      if (minF != null && Number.isFinite(minF) && fol < minF) continue;
      if (maxF != null && Number.isFinite(maxF) && fol > maxF) continue;
      if (rateMax != null && Number.isFinite(rateMax) && !(s.startingRate != null && s.startingRate <= rateMax)) continue;
      base.push({ p, s });
    }
    const counts = { all: base.length };
    NETWORK_TYPES.forEach((t) => { counts[t] = base.filter((x) => x.p.types.includes(t)).length; });
    let rows = f.type.length ? base.filter((x) => x.p.types.some((t) => f.type.includes(t))) : base;
    const dir = q.dir === 'desc' ? -1 : q.dir === 'asc' ? 1 : null;
    const sort = q.sort || 'name';
    const cmp = {
      name: (a, b) => a.s.name.localeCompare(b.s.name) * (dir || 1),
      followers: (a, b) => (b.s.totalFollowers - a.s.totalFollowers) * (dir ? -dir : 1),
      updated: (a, b) => (a.s.updatedAt < b.s.updatedAt ? 1 : a.s.updatedAt > b.s.updatedAt ? -1 : 0) * (dir ? -dir : 1),
      rate: (a, b) => ((a.s.startingRate == null ? 1e12 : a.s.startingRate) - (b.s.startingRate == null ? 1e12 : b.s.startingRate)) * (dir || 1),
    }[sort] || ((a, b) => a.s.name.localeCompare(b.s.name));
    rows = rows.slice().sort(cmp);
    return { rows, counts };
  }

  router.get('/api/network/me', h((req, res) => {
    const { role, perms } = req.net;
    res.json({
      username: req.net.who, role, roleLabel: ROLE_LABEL[role], perms, groups: GROUPS, platforms: PLATFORMS, availability: AVAILABILITY, staleDays: STALE_DAYS,
      can: {
        add: canEdit(perms.basics), import: canEdit(perms.basics), shortlists: canEdit(perms.basics),
        exportGroups: Object.keys(GROUPS).filter((g) => g !== 'demographics' && canExport(perms[g])), delete: role === 'admin', access: role === 'admin',
      },
    });
  }));

  router.get('/api/network/options', h((req, res) => res.json(options())));
  router.post('/api/network/options', h((req, res) => {
    need(req, 'basics');
    const kind = req.body && req.body.kind, name = String((req.body && req.body.name) || '').trim().slice(0, 40);
    if (!OPTION_FIELD[kind]) throw fail(400, 'Unknown list.');
    if (!name) throw fail(400, 'Type a name first.');
    db.prepare('INSERT OR IGNORE INTO net_options (kind, name) VALUES (?, ?)').run(kind, name);
    log(req.net.who, 'option', `Added ${kind}: ${name}`);
    res.json({ ...options(), added: name });
  }));

  router.get('/api/network/people', h((req, res) => {
    const { rows, counts } = filterPeople(req.query, req.net.perms);
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 50));
    const page = Math.max(1, Number(req.query.page) || 1);
    res.json({ people: rows.slice((page - 1) * pageSize, page * pageSize).map((x) => x.s), total: rows.length, counts, page, pageSize });
  }));

  /* ---------- one person ---------- */
  const locationOf = (p) => [p.city, p.province].filter(Boolean).join(', ');
  const brief = (p, m) => ({ id: p.id, name: p.name, types: p.types, location: locationOf(p), updatedAt: p.updatedAt, strength: m && m.strength, reasons: m && m.reasons });
  function findDupes(cand, excludeId) {
    const everyone = store.all();
    const idx = dupes.build(everyone.map((p) => ({ id: p.id, name: p.name, email: p.email, accounts: p.accounts })));
    const byId = new Map(everyone.map((p) => [p.id, p]));
    return dupes.find(idx, cand, { excludeId, limit: 5 }).map((m) => brief(byId.get(m.id), m));
  }
  const personNotes = (id) => db.prepare('SELECT id, author, text, at FROM net_notes WHERE person_id = ? ORDER BY at DESC, id DESC').all(id);
  const history = (id, n = 15) => db.prepare("SELECT at, who, action, detail FROM net_log WHERE person_id = ? ORDER BY id DESC LIMIT ?").all(id, n);
  const memberships = (id) => db.prepare('SELECT s.id, s.name, sp.status FROM net_shortlist_people sp JOIN net_shortlists s ON s.id = sp.shortlist_id WHERE sp.person_id = ? ORDER BY s.updatedAt DESC').all(id);

  router.post('/api/network/duplicates/check', h((req, res) => {
    const b = req.body || {};
    const matches = findDupes({ name: b.name, email: b.email, accounts: Array.isArray(b.accounts) ? b.accounts : [] }, Number.isInteger(b.excludeId) ? b.excludeId : null);
    res.json({ matches });
  }));

  router.post('/api/network/people', h((req, res) => {
    need(req, 'basics');
    const c = store.clean((req.body && req.body.person) || {}, req.net.perms);
    if (c.forbidden.length) throw fail(403, `Your role can't set ${c.forbidden.map((g) => GROUPS[g].label.toLowerCase()).join(' or ')}.`);
    if (!c.values.name) throw fail(400, 'Add a name.');
    if (c.errors.length) throw fail(400, c.errors[0]);
    if (!(req.body && req.body.force)) {
      const hits = findDupes({ name: c.values.name, email: c.values.email, accounts: c.accounts || [] }).filter((m) => m.strength !== 'weak');
      if (hits.length) throw fail(409, 'This person may already be in the network.', { duplicates: hits });
    }
    const id = db.transaction(() => store.insert(c, { who: req.net.who, perms: req.net.perms, source: 'Added manually' }))();
    log(req.net.who, 'add', c.values.name, id);
    res.json({ id });
  }));

  router.get('/api/network/people/:id', h((req, res) => {
    const p = store.get(Number(req.params.id));
    if (!p) throw fail(404, 'That person isn\'t in the network.');
    const { perms } = req.net;
    res.json({
      person: store.view(p, perms), notes: canView(perms.notes) ? personNotes(p.id) : [], shortlists: memberships(p.id), history: history(p.id),
      stale: p.updatedAt < cutoff(), can: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, { view: canView(perms[g]), edit: canEdit(perms[g]) }])),
    });
  }));

  router.patch('/api/network/people/:id', h((req, res) => {
    const id = Number(req.params.id);
    const cur = store.get(id);
    if (!cur) throw fail(404, 'That person isn\'t in the network.');
    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== cur.updatedAt) throw fail(409, `${cur.updatedBy || 'Someone'} changed this profile while you were editing. Reload to see their changes.`, { conflict: true });
    const c = store.clean(body, req.net.perms);
    if (c.forbidden.length) throw fail(403, `Your role can't change ${c.forbidden.map((g) => GROUPS[g].label.toLowerCase()).join(' or ')}.`);
    if (c.errors.length) throw fail(400, c.errors[0]);
    const r = db.transaction(() => store.update(id, c, { who: req.net.who, perms: req.net.perms }))();
    if (r.changed.length) log(req.net.who, 'edit', 'Changed ' + r.changed.join(', '), id);
    res.json({ id, changed: r.changed, updatedAt: store.get(id).updatedAt });
  }));

  // fills the blanks of an existing profile with what was typed into the Add form
  router.post('/api/network/people/:id/fill', h((req, res) => {
    need(req, 'basics');
    const id = Number(req.params.id);
    if (!store.get(id)) throw fail(404, 'That person isn\'t in the network.');
    const c = store.clean((req.body && req.body.person) || {}, req.net.perms);
    if (c.forbidden.length) throw fail(403, 'Your role can\'t set some of those details.');
    if (c.errors.length) throw fail(400, c.errors[0]);
    const r = db.transaction(() => store.mergeInto(id, c, { who: req.net.who, perms: req.net.perms }))();
    if (r.changed.length) log(req.net.who, 'merge', 'Filled in ' + r.changed.join(', '), id);
    res.json({ id, filled: r.filled });
  }));

  router.delete('/api/network/people/:id', adminOnly, h((req, res) => {
    const id = Number(req.params.id);
    const row = store.getRow(id);
    if (!row) throw fail(404, 'That person isn\'t in the network.');
    if (row.photo) { try { fs.unlinkSync(path.join(photoDir, row.photo)); } catch (e) { /* already gone */ } }
    store.remove(id);
    log(req.net.who, 'delete', row.name);
    res.json({ ok: true });
  }));

  router.get('/api/network/people/:id/history', h((req, res) => res.json({ history: history(Number(req.params.id), 100) })));

  /* ---------- notes ---------- */
  router.post('/api/network/people/:id/notes', h((req, res) => {
    need(req, 'notes');
    const id = Number(req.params.id);
    if (!store.getRow(id)) throw fail(404, 'That person isn\'t in the network.');
    const text = String((req.body && req.body.text) || '').trim().slice(0, 2000);
    if (!text) throw fail(400, 'Write the note first.');
    db.prepare('INSERT INTO net_notes (person_id, author, text, at) VALUES (?,?,?,?)').run(id, req.net.who, text, nowIso());
    log(req.net.who, 'note', 'Added a note', id);
    res.json({ notes: personNotes(id) });
  }));
  router.delete('/api/network/people/:id/notes/:nid', h((req, res) => {
    need(req, 'notes');
    const n = db.prepare('SELECT * FROM net_notes WHERE id = ? AND person_id = ?').get(Number(req.params.nid), Number(req.params.id));
    if (!n) throw fail(404, 'Note not found.');
    if (n.author !== req.net.who && req.net.role !== 'admin') throw fail(403, 'Only the author or an admin can delete a note.');
    db.prepare('DELETE FROM net_notes WHERE id = ?').run(n.id);
    res.json({ notes: personNotes(Number(req.params.id)) });
  }));

  /* ---------- photo ---------- */
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
  const photoUpload = (req, res, next) => upload.single('photo')(req, res, (e) => (e ? sendErr(res, e.code === 'LIMIT_FILE_SIZE' ? fail(413, 'That file is too large.') : fail(400, 'Could not read that upload.')) : next()));
  const sheetUpload = (req, res, next) => upload.single('file')(req, res, (e) => (e ? sendErr(res, e.code === 'LIMIT_FILE_SIZE' ? fail(413, 'That file is too large (12 MB at most).') : fail(400, 'Could not read that upload.')) : next()));
  function imageKind(b) {
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) return 'jpg';
    if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return null;
  }
  router.post('/api/network/people/:id/photo', photoUpload, h((req, res) => {
    need(req, 'basics');
    const id = Number(req.params.id);
    const row = store.getRow(id);
    if (!row) throw fail(404, 'That person isn\'t in the network.');
    if (!req.file) throw fail(400, 'Choose a photo first.');
    if (req.file.size > 3 * 1024 * 1024) throw fail(413, 'Photos can be up to 3 MB.');
    const kind = imageKind(req.file.buffer);
    if (!kind) throw fail(400, 'Use a JPG, PNG or WebP photo.');
    fs.mkdirSync(photoDir, { recursive: true });
    const file = `${id}-${Date.now()}.${kind}`;
    fs.writeFileSync(path.join(photoDir, file), req.file.buffer);
    if (row.photo) { try { fs.unlinkSync(path.join(photoDir, row.photo)); } catch (e) { /* already gone */ } }
    db.prepare('UPDATE net_people SET photo = ?, updatedAt = ?, updatedBy = ? WHERE id = ?').run(file, nowIso(), req.net.who, id);
    log(req.net.who, 'edit', 'Changed photo', id);
    res.json({ ok: true });
  }));
  router.delete('/api/network/people/:id/photo', h((req, res) => {
    need(req, 'basics');
    const id = Number(req.params.id);
    const row = store.getRow(id);
    if (!row) throw fail(404, 'That person isn\'t in the network.');
    if (row.photo) { try { fs.unlinkSync(path.join(photoDir, row.photo)); } catch (e) { /* already gone */ } }
    db.prepare('UPDATE net_people SET photo = NULL, updatedAt = ?, updatedBy = ? WHERE id = ?').run(nowIso(), req.net.who, id);
    res.json({ ok: true });
  }));
  router.get('/api/network/people/:id/photo', h((req, res) => {
    const row = store.getRow(Number(req.params.id));
    if (!row || !row.photo || !/^[\w.-]+$/.test(row.photo)) throw fail(404, 'No photo.');
    const file = path.join(photoDir, row.photo);
    if (!fs.existsSync(file)) throw fail(404, 'No photo.');
    res.set('Cache-Control', 'private, max-age=300');
    res.type(path.extname(file)).send(fs.readFileSync(file));
  }));

  /* ---------- shortlists ---------- */
  const slPeople = (id, perms) => {
    const rows = db.prepare('SELECT person_id, status, note, addedAt FROM net_shortlist_people WHERE shortlist_id = ? ORDER BY addedAt, person_id').all(id);
    const stale = cutoff();
    return rows.map((r) => { const p = store.get(r.person_id); return p ? { ...summary(p, perms, stale), shortlistStatus: r.status, shortlistNote: r.note, addedAt: r.addedAt } : null; }).filter(Boolean);
  };
  const slRow = (id) => { const s = db.prepare('SELECT * FROM net_shortlists WHERE id = ?').get(id); if (!s) throw fail(404, 'That shortlist doesn\'t exist.'); return s; };
  const slOut = (s) => ({ id: s.id, name: s.name, brand: s.brand, campaignType: s.campaign_type, status: s.status, builtFrom: J(s.built_from, []), createdBy: s.createdBy, createdAt: s.createdAt, updatedAt: s.updatedAt });
  const touch = (id) => db.prepare('UPDATE net_shortlists SET updatedAt = ? WHERE id = ?').run(nowIso(), id);
  const cleanSl = (b, cur = {}) => ({
    name: 'name' in b ? String(b.name || '').trim().slice(0, 120) : cur.name || '',
    brand: 'brand' in b ? String(b.brand || '').trim().slice(0, 120) : cur.brand || '',
    campaign_type: 'campaignType' in b ? String(b.campaignType || '').trim().slice(0, 60) : cur.campaign_type || '',
    status: ['draft', 'sent', 'closed'].includes(b.status) ? b.status : cur.status || 'draft',
  });

  router.get('/api/network/shortlists', h((req, res) => {
    const rows = db.prepare('SELECT s.*, (SELECT COUNT(*) FROM net_shortlist_people WHERE shortlist_id = s.id) AS n, (SELECT COUNT(*) FROM net_shortlist_people WHERE shortlist_id = s.id AND status = \'confirmed\') AS confirmed FROM net_shortlists s ORDER BY s.updatedAt DESC').all();
    res.json({ shortlists: rows.map((s) => ({ ...slOut(s), count: s.n, confirmed: s.confirmed })) });
  }));
  router.post('/api/network/shortlists', h((req, res) => {
    need(req, 'basics');
    const b = req.body || {};
    const c = cleanSl(b);
    if (!c.name) throw fail(400, 'Give the shortlist a name.');
    const now = nowIso();
    let ids = (Array.isArray(b.personIds) ? b.personIds : []).map(Number).filter(Number.isInteger);
    let built = [];
    if (b.fromFilters && typeof b.fromFilters === 'object') { ids = ids.concat(filterPeople(b.fromFilters, req.net.perms).rows.map((x) => x.p.id)); built = [JSON.stringify(b.fromFilters).slice(0, 600)]; }
    const id = db.transaction(() => {
      const sid = Number(db.prepare('INSERT INTO net_shortlists (name, brand, campaign_type, status, built_from, createdBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)').run(c.name, c.brand, c.campaign_type, c.status, JSON.stringify(built), req.net.who, now, now).lastInsertRowid);
      const ins = db.prepare('INSERT OR IGNORE INTO net_shortlist_people (shortlist_id, person_id, addedAt) SELECT ?, id, ? FROM net_people WHERE id = ?');
      [...new Set(ids)].slice(0, 2000).forEach((pid) => ins.run(sid, now, pid));
      return sid;
    })();
    log(req.net.who, 'shortlist', 'Created ' + c.name);
    res.json({ id });
  }));
  router.get('/api/network/shortlists/:id', h((req, res) => {
    const s = slRow(Number(req.params.id));
    res.json({ shortlist: slOut(s), people: slPeople(s.id, req.net.perms), statuses: SHORTLIST_STATUS });
  }));
  router.patch('/api/network/shortlists/:id', h((req, res) => {
    need(req, 'basics');
    const s = slRow(Number(req.params.id));
    const c = cleanSl(req.body || {}, s);
    if (!c.name) throw fail(400, 'Give the shortlist a name.');
    db.prepare('UPDATE net_shortlists SET name=?, brand=?, campaign_type=?, status=?, updatedAt=? WHERE id=?').run(c.name, c.brand, c.campaign_type, c.status, nowIso(), s.id);
    res.json({ ok: true });
  }));
  router.delete('/api/network/shortlists/:id', h((req, res) => {
    need(req, 'basics');
    const s = slRow(Number(req.params.id));
    db.prepare('DELETE FROM net_shortlists WHERE id = ?').run(s.id);
    log(req.net.who, 'shortlist', 'Deleted ' + s.name);
    res.json({ ok: true });
  }));
  router.post('/api/network/shortlists/:id/people', h((req, res) => {
    need(req, 'basics');
    const s = slRow(Number(req.params.id));
    const ids = (Array.isArray(req.body && req.body.personIds) ? req.body.personIds : []).map(Number).filter(Number.isInteger);
    const now = nowIso();
    let added = 0;
    db.transaction(() => {
      const ins = db.prepare('INSERT OR IGNORE INTO net_shortlist_people (shortlist_id, person_id, addedAt) SELECT ?, id, ? FROM net_people WHERE id = ?');
      [...new Set(ids)].slice(0, 2000).forEach((pid) => { added += Number(ins.run(s.id, now, pid).changes); });
    })();
    touch(s.id);
    res.json({ added });
  }));
  router.patch('/api/network/shortlists/:id/people/:pid', h((req, res) => {
    need(req, 'basics');
    const s = slRow(Number(req.params.id));
    const b = req.body || {};
    const cur = db.prepare('SELECT * FROM net_shortlist_people WHERE shortlist_id = ? AND person_id = ?').get(s.id, Number(req.params.pid));
    if (!cur) throw fail(404, 'That person isn\'t on this shortlist.');
    const status = SHORTLIST_STATUS.includes(b.status) ? b.status : cur.status;
    const note = 'note' in b ? String(b.note || '').slice(0, 300) : cur.note;
    db.prepare('UPDATE net_shortlist_people SET status = ?, note = ? WHERE shortlist_id = ? AND person_id = ?').run(status, note, s.id, cur.person_id);
    touch(s.id);
    res.json({ ok: true });
  }));
  router.delete('/api/network/shortlists/:id/people/:pid', h((req, res) => {
    need(req, 'basics');
    const s = slRow(Number(req.params.id));
    db.prepare('DELETE FROM net_shortlist_people WHERE shortlist_id = ? AND person_id = ?').run(s.id, Number(req.params.pid));
    touch(s.id);
    res.json({ ok: true });
  }));

  /* ---------- export ---------- */
  router.get('/api/network/export', h((req, res) => {
    const { perms, who } = req.net;
    const exportable = Object.keys(GROUPS).filter((g) => g !== 'demographics' && canExport(perms[g]));
    if (!exportable.includes('basics')) throw fail(403, 'Your role can\'t export.');
    const asked = list(req.query.groups);
    const groups = asked.length ? exportable.filter((g) => asked.includes(g)) : exportable;
    if (!groups.includes('basics')) groups.unshift('basics');
    let people, extra = {}, label = 'network';
    if (req.query.shortlist) {
      const s = slRow(Number(req.query.shortlist));
      const rows = db.prepare('SELECT person_id, status, note FROM net_shortlist_people WHERE shortlist_id = ? ORDER BY addedAt, person_id').all(s.id);
      people = rows.map((r) => store.get(r.person_id)).filter(Boolean);
      rows.forEach((r) => { extra[r.person_id] = { 'Shortlist status': r.status, 'Shortlist note': r.note }; });
      label = 'shortlist-' + s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    } else if (req.query.ids) {
      const ids = new Set(list(req.query.ids).map(Number));
      people = store.all().filter((p) => ids.has(p.id)).map((p) => store.get(p.id));
    } else {
      const ids = new Set(filterPeople(req.query, perms).rows.map((x) => x.p.id));
      people = store.all().filter((p) => ids.has(p.id)).map((p) => store.get(p.id));
      people.sort((a, b) => a.name.localeCompare(b.name));
    }
    const notesBy = {};
    if (groups.includes('notes')) people.forEach((p) => { notesBy[p.id] = personNotes(p.id).reverse(); });
    const csv = exporter.build(people, { groups, notesBy, extra });
    log(who, 'export', `${people.length} people · ${groups.join(', ')}${req.query.shortlist ? ' · shortlist' : ''}`);
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="campus-creators-${label}-${nowIso().slice(0, 10)}.csv"`);
    res.send(csv);
  }));

  /* ---------- import ---------- */
  router.get('/api/network/import/template', h((req, res) => {
    need(req, 'basics');
    const csv = '\uFEFFName,Network type,Email,Instagram handle,Instagram followers,TikTok handle,TikTok followers,City,Province,Country,Campus,Languages,Niche,Availability,Starting rate\r\n'
      + 'Alex Example,Creator,alex@example.com,@alex.example,24.1K,@alex.example,12000,Toronto,Ontario,Canada,University of Toronto,English; French,Fitness; Lifestyle,Available,450\r\n';
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="network-import-template.csv"');
    res.send(csv);
  }));
  router.get('/api/network/imports', h((req, res) => {
    need(req, 'basics');
    res.json({ imports: db.prepare('SELECT * FROM net_imports ORDER BY id DESC LIMIT 10').all() });
  }));
  router.post('/api/network/import/parse', sheetUpload, h((req, res) => {
    need(req, 'basics');
    if (!req.file) throw fail(400, 'Choose a spreadsheet first.');
    let out;
    try { out = importer.parse(req.file.buffer, req.file.originalname, req.net.who, req.net.perms); }
    catch (e) { throw e.status ? e : fail(400, e.message || 'Could not read that file.'); }
    res.json(out);
  }));
  router.post('/api/network/import/preview', h((req, res) => {
    need(req, 'basics');
    const b = req.body || {};
    res.json(importer.preview(b.uploadId, req.net.who, b.mapping, req.net.perms, b.fixes || {}));
  }));
  router.post('/api/network/import/commit', h((req, res) => {
    need(req, 'basics');
    const b = req.body || {};
    res.json(importer.commit(b.uploadId, req.net.who, b, req.net.perms));
  }));
  router.post('/api/network/import/:id/undo', h((req, res) => {
    need(req, 'basics');
    const imp = db.prepare('SELECT who FROM net_imports WHERE id = ?').get(Number(req.params.id));
    if (!imp) throw fail(404, 'Import not found.');
    if (imp.who !== req.net.who && req.net.role !== 'admin') throw fail(403, 'Only whoever ran the import, or an admin, can undo it.');
    res.json(importer.undo(Number(req.params.id), req.net.who));
  }));

  /* ---------- team access (admins only) ---------- */
  router.get('/api/network/access', adminOnly, h((req, res) => {
    const staff = listStaff().map((s) => {
      const r = db.prepare('SELECT role, updatedAt, updatedBy FROM net_access WHERE username = ? COLLATE NOCASE').get(s.username);
      return { username: s.username, role: r ? r.role : null, updatedAt: r ? r.updatedAt : null, updatedBy: r ? r.updatedBy : null };
    });
    res.json({ staff, roles: ROLES, roleLabels: ROLE_LABEL, perms: grid(), defaults: DEFAULT_PERMS, groups: GROUPS, levels: LEVELS });
  }));
  router.put('/api/network/access/:username', adminOnly, h((req, res) => {
    const name = String(req.params.username || '');
    const staff = listStaff().find((s) => lc(s.username) === lc(name));
    if (!staff) throw fail(404, 'That login doesn\'t exist.');
    const role = req.body && req.body.role;
    if (role === null || role === '' || role === undefined) {
      db.prepare('DELETE FROM net_access WHERE username = ? COLLATE NOCASE').run(staff.username);
      log(req.net.who, 'access', `${staff.username}: removed Network access`);
    } else {
      if (!ROLES.includes(role)) throw fail(400, 'Unknown role.');
      db.prepare('INSERT INTO net_access (username, role, updatedAt, updatedBy) VALUES (?,?,?,?) ON CONFLICT(username) DO UPDATE SET role = excluded.role, updatedAt = excluded.updatedAt, updatedBy = excluded.updatedBy')
        .run(staff.username, role, nowIso(), req.net.who);
      log(req.net.who, 'access', `${staff.username}: ${ROLE_LABEL[role]}`);
    }
    res.json({ ok: true });
  }));
  router.put('/api/network/permissions', adminOnly, h((req, res) => {
    const incoming = (req.body && req.body.perms) || {};
    const next = {};
    for (const role of ROLES.filter((r) => r !== 'admin')) {
      next[role] = {};
      for (const g of Object.keys(GROUPS)) {
        let lvl = incoming[role] && incoming[role][g];
        if (!LEVELS.includes(lvl)) lvl = grid()[role][g];
        if (g === 'demographics' && (lvl === 'view_export' || lvl === 'edit_export')) lvl = lvl === 'view_export' ? 'view' : 'edit';   // demographics are never exported
        if (g === 'basics' && lvl === 'none') lvl = 'view';   // everyone with access can at least see who is in the network
        next[role][g] = lvl;
      }
    }
    db.prepare("INSERT INTO net_settings (key, value) VALUES ('perms', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(next));
    gridCache = null;
    log(req.net.who, 'access', 'Changed the permissions grid');
    res.json({ perms: grid() });
  }));
  router.get('/api/network/log', adminOnly, h((req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 40));
    res.json({ log: db.prepare('SELECT at, who, action, detail, person_id AS personId FROM net_log ORDER BY id DESC LIMIT ?').all(limit) });
  }));

  return router;
};
