// ============================================================
// Contact form submissions: stored on the server, viewed in the admin.
//
// Drop-in Express router. Mount it in server.js (before any catch-all or
// 404 handler):
//
//   const submissions = require('./submissions');
//   app.use(submissions({ requireAdmin }));   // requireAdmin = your existing
//                                             // admin-session middleware
//
// Storage: a JSON file (submissions.json) in DATA_DIR, written atomically.
// On Railway, DATA_DIR must point at the same persistent volume as your
// uploads, or entries are wiped on redeploy.
//
// Optional: pass onSubmit(entry) to also send it on (e.g. via Resend). It
// runs after the entry is saved, and a failure there never loses the entry.
// ============================================================
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = {
  brand: {
    required: ['firstName', 'email', 'company', 'message'],
    fields: ['firstName', 'lastName', 'email', 'phone', 'company', 'social', 'budget', 'timeline', 'message'],
  },
  talent: {
    required: ['firstName', 'lastName', 'email', 'phone', 'birthMonth', 'birthDay', 'birthYear', 'hometown', 'university', 'year', 'instagram'],
    fields: ['firstName', 'lastName', 'email', 'phone', 'birthMonth', 'birthDay', 'birthYear', 'hometown',
      'university', 'universityOther', 'year', 'organizations', 'instagram', 'tiktok', 'interests', 'referredBy'],
  },
  // the /affiliates page: people applying to join the affiliate team
  affiliate: {
    required: ['fullName', 'age', 'email', 'phone', 'city', 'province', 'instagram', 'experience'],
    fields: ['fullName', 'age', 'email', 'phone', 'city', 'province', 'instagram', 'tiktok', 'otherPlatforms', 'experience', 'notes'],
    // extra checks the generic ones below can't make; returns a message, or '' when fine
    check(data) {
      const age = Number(data.age);
      if (!/^\d{1,3}$/.test(String(data.age)) || age < 13 || age > 99) return 'Please enter your age as a number.';
      if (data.experience !== 'Yes' && data.experience !== 'No') return 'Please answer Yes or No.';
      return '';
    },
  },
};

module.exports = function submissions(opts = {}) {
  const router = express.Router();
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
  const file = path.join(dataDir, 'submissions.json');
  const onSubmit = typeof opts.onSubmit === 'function' ? opts.onSubmit : null;

  // Uses your admin middleware if given; otherwise falls back to the most
  // common session flags. Pass requireAdmin to be certain.
  const requireAdmin = typeof opts.requireAdmin === 'function' ? opts.requireAdmin : (req, res, next) => {
    const s = req.session || {};
    if (s.admin || s.isAdmin || s.signedIn || s.authenticated) return next();
    res.status(401).json({ error: 'Not signed in.' });
  };

  fs.mkdirSync(dataDir, { recursive: true });

  function readAll() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return []; }
  }
  function writeAll(list) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
    fs.renameSync(tmp, file);
  }

  // small in-memory rate limit: 6 submissions per IP per 10 minutes
  const hits = new Map();
  function limited(ip) {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
    list.push(now);
    hits.set(ip, list);
    return list.length > 6;
  }
  // forget old IPs so the map can't grow forever
  setInterval(() => {
    const now = Date.now();
    for (const [ip, list] of hits) if (!list.some((t) => now - t < 10 * 60 * 1000)) hits.delete(ip);
  }, 5 * 60 * 1000).unref();

  const MAX_STORED = 10000;   // disk-flood guard

  // The same person sending the same form twice within a minute (a double tap, a retry after a
  // slow connection) is saved and emailed once. The second copy gets the same "ok" reply.
  // A talent application counts as the same by email + name; a brand message by email, name,
  // company and the message itself, so a corrected message is never thrown away.
  const recentSame = new Map();
  const low = (v) => String(v || '').trim().toLowerCase();
  function sameKey(type, data) {
    const who = type === 'brand' ? [data.email, data.firstName, data.company, data.message]
      : type === 'affiliate' ? [data.email, data.fullName]
      : [data.email, data.firstName, data.lastName];
    return crypto.createHash('sha1').update(type + '\n' + who.map(low).join('\n')).digest('hex');
  }
  function seenJustNow(key) {
    const now = Date.now();
    for (const [k, t] of recentSame) if (now - t > 60 * 1000) recentSame.delete(k);
    return recentSame.has(key);
  }

  // strip control characters (keep newlines/tabs in messages) and cap length
  const strip = (x) => String(x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  function clean(v) {
    if (Array.isArray(v)) return v.filter((x) => typeof x === 'string').map((x) => strip(x).slice(0, 200)).filter(Boolean).slice(0, 30);
    if (typeof v === 'string' || typeof v === 'number') return strip(v).slice(0, 5000);
    return '';
  }

  const json = express.json({ limit: '50kb' });

  // ---------- public: receive a form ----------
  router.post('/api/submissions', json, async (req, res) => {
    const body = req.body || {};
    const def = Object.prototype.hasOwnProperty.call(TYPES, body.type) ? TYPES[body.type] : null;
    if (!def) return res.status(400).json({ error: 'Unknown form.' });

    // honeypot: real people never fill the hidden "website" field
    if (body.website) return res.json({ ok: true });
    if (limited(req.ip || 'unknown')) return res.status(429).json({ error: 'Too many submissions. Please try again later.' });

    const input = (body.fields && typeof body.fields === 'object') ? body.fields : {};
    const data = {};
    def.fields.forEach((k) => {
      const v = clean(input[k]);
      if (Array.isArray(v) ? v.length : v) data[k] = v;
    });
    const missing = def.required.filter((k) => !data[k]);
    if (missing.length) return res.status(400).json({ error: 'Please fill in all required fields.' });
    if (data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    const problem = def.check ? def.check(data) : '';
    if (problem) return res.status(400).json({ error: problem });

    const again = sameKey(body.type, data);
    if (seenJustNow(again)) return res.json({ ok: true });

    const entry = {
      id: crypto.randomUUID(),
      type: body.type,
      createdAt: new Date().toISOString(),
      read: false,
      data,
    };
    try {
      const list = readAll();
      if (list.length >= MAX_STORED) return res.status(503).json({ error: 'We can\u2019t accept new messages right now. Please email us instead.' });
      list.unshift(entry);
      writeAll(list);
      recentSame.set(again, Date.now());
    } catch (err) {
      console.error('[submissions] save failed:', err);
      return res.status(500).json({ error: 'Could not save your message. Please try again.' });
    }

    if (onSubmit) Promise.resolve().then(() => onSubmit(entry)).catch((err) => console.error('[submissions] onSubmit failed:', err));
    res.json({ ok: true });
  });

  // ---------- admin ----------
  router.get('/api/admin/submissions', requireAdmin, (req, res) => {
    const list = readAll();
    const unread = { brand: 0, talent: 0, affiliate: 0 };
    list.forEach((s) => { if (!s.read && unread[s.type] !== undefined) unread[s.type]++; });
    res.json({ submissions: list, unread });
  });

  router.patch('/api/admin/submissions/:id', requireAdmin, json, (req, res) => {
    const list = readAll();
    const s = list.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ error: 'Not found.' });
    if (typeof (req.body || {}).read === 'boolean') s.read = req.body.read;
    writeAll(list);
    res.json({ ok: true });
  });

  router.delete('/api/admin/submissions/:id', requireAdmin, (req, res) => {
    const list = readAll();
    const next = list.filter((x) => x.id !== req.params.id);
    if (next.length === list.length) return res.status(404).json({ error: 'Not found.' });
    writeAll(next);
    res.json({ ok: true });
  });

  router.get('/api/admin/submissions.csv', requireAdmin, (req, res) => {
    const type = req.query.type === 'talent' ? 'talent' : req.query.type === 'affiliate' ? 'affiliate' : 'brand';
    const cols = ['createdAt'].concat(TYPES[type].fields);
    // quote every cell, and neutralise spreadsheet formulas (=, +, -, @) so a
    // submitted value can never run as a formula when the CSV is opened in Excel/Sheets
    const esc = (v) => {
      let t = String(Array.isArray(v) ? v.join('; ') : (v == null ? '' : v));
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const rows = readAll().filter((s) => s.type === type)
      .map((s) => cols.map((c) => esc(c === 'createdAt' ? s.createdAt : s.data[c])).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-submissions.csv"`);
    res.send([cols.join(',')].concat(rows).join('\n'));
  });

  // used by the Workspace inbox
  router.api = {
    list: () => readAll(),
    remove(id) { const list = readAll(); const next = list.filter((x) => x.id !== id); if (next.length === list.length) return false; writeAll(next); return true; },
  };
  return router;
};
