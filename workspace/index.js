// ============================================================
// Campus Creators Workspace: named logins for staff, campus ambassadors and
// brands, plus campaigns, creators and brands. Everything lives under
// /api/ws. Pages: /workspace (staff), /join (ambassador sign-up) and
// /portal (ambassadors and brands sign in here).
//
// The existing admin passcode still works: anyone signed in to /admin is
// treated as an owner here, which is also how the first real staff logins
// get created.
// ============================================================
const express = require('express');
const fs = require('fs');
const path = require('path');
const { open, helpers } = require('./db');
const auth = require('./auth');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CAMPAIGN_STATUS = ['draft', 'active', 'completed', 'cancelled'];
const CREATOR_STATUS = ['pending', 'approved', 'rejected', 'paused'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

module.exports = function workspace(opts = {}) {
  const router = express.Router();
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const isAdmin = typeof opts.isAdmin === 'function' ? opts.isAdmin : () => false;
  const secure = !!opts.secure;
  const reportsApi = opts.reportsApi || null;
  const notify = require('./notify')(opts.notifyStaff, opts.siteUrl, opts.notifyWindowMs);
  const getRoster = typeof opts.getRoster === 'function' ? opts.getRoster : () => [];

  const db = open(dataDir);
  const h = helpers(db);
  auth.sweep(h);
  setInterval(() => auth.sweep(h), 3600 * 1000).unref();

  const cookieOpts = { httpOnly: true, sameSite: 'strict', secure, path: '/' };
  const ipFails = auth.throttle(8);
  const mailFails = auth.throttle(8);
  const signups = auth.throttle(5);               // sign-ups per IP per 15 minutes

  // ---- small helpers ---------------------------------------------------------
  const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
  const line = (v, max) => str(v, max).replace(/\s+/g, ' ');
  const email = (v) => line(v, 120).toLowerCase();
  // "12500", "12,500", "12.5k", "1.2m" -> a whole number
  const num = (v) => {
    const s = String(v == null ? '' : v).toLowerCase().replace(/,/g, '').trim();
    const m = s.match(/^([0-9]*\.?[0-9]+)\s*([km])?/);
    const n = m ? Math.round(Number(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1)) : 0;
    return Number.isFinite(n) && n > 0 ? Math.min(n, 2e9) : 0;
  };
  const money = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/[^0-9.]/g, '')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
  const date = (v) => (DATE.test(String(v || '')) ? String(v) : '');
  const handle = (v) => {
    let s = line(v, 120);
    s = s.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/^(instagram\.com|tiktok\.com\/@?|youtube\.com\/@?)\/?/i, '');
    return s.replace(/^@+/, '').split(/[/?#\s]/)[0].slice(0, 40);
  };
  const bad = (res, msg, code) => res.status(code || 400).json({ error: msg });
  const pwError = (pw) => {
    const s = String(pw || '');
    if (s.length < 8) return 'Use a password of at least 8 characters.';
    if (s.length > 200) return 'That password is too long.';
    return '';
  };
  const idOf = (req, key) => { const n = Number(req.params[key || 'id']); return Number.isInteger(n) && n > 0 ? n : 0; };

  const publicUser = (u) => ({ id: u.id, role: u.role, staffRole: u.staff_role || '', name: u.name, email: u.email, brandId: u.brand_id || null });

  function who(req) { return (req.user && req.user.name) || 'Staff'; }

  // ---- who is asking ---------------------------------------------------------
  router.use('/api/ws', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    req.token = (req.signedCookies && req.signedCookies[auth.COOKIE]) || '';
    req.user = auth.userForToken(h, req.token);
    // the old passcode admin counts as an owner (no row in users)
    if (!req.user && isAdmin(req)) req.user = { id: 0, role: 'staff', staff_role: 'owner', email: '', name: 'Admin', virtual: true };
    next();
  });
  const signedIn = (req, res, next) => (req.user ? next() : bad(res, 'Not signed in.', 401));
  const staff = (req, res, next) => (!req.user ? bad(res, 'Not signed in.', 401) : req.user.role !== 'staff' ? bad(res, 'Staff only.', 403) : next());
  const owner = (req, res, next) => (req.user && req.user.role === 'staff' && req.user.staff_role === 'owner' ? next() : bad(res, 'Owners only.', req.user ? 403 : 401));

  // ---- sign in / out ---------------------------------------------------------
  router.post('/api/ws/login', async (req, res) => {
    const b = req.body || {};
    const em = email(b.email);
    const ip = req.ip || 'unknown';
    if (ipFails.blocked(ip) || mailFails.blocked(em)) return bad(res, 'Too many attempts. Try again in 15 minutes.', 429);
    const u = em ? h.get('SELECT * FROM users WHERE email = ?', em) : null;
    const ok = auth.checkPassword(String(b.password || '').slice(0, 256), u ? u.password_hash : auth.DUMMY) && !!u;
    if (!ok || u.status !== 'active') {
      ipFails.miss(ip); mailFails.miss(em);
      await new Promise((r) => setTimeout(r, 500));
      return bad(res, u && ok ? 'This account is turned off. Contact Campus Creators.' : 'Wrong email or password.', 401);
    }
    ipFails.clear(ip); mailFails.clear(em);
    h.run('UPDATE users SET last_login = ? WHERE id = ?', h.now(), u.id);
    const s = auth.createSession(h, u);
    res.cookie(auth.COOKIE, s.token, Object.assign({ maxAge: s.maxAge, signed: true }, cookieOpts));
    res.json({ ok: true, user: publicUser(u) });
  });

  router.post('/api/ws/logout', (req, res) => {
    auth.endSession(h, req.token);
    res.clearCookie(auth.COOKIE, Object.assign({ signed: true }, cookieOpts));
    res.json({ ok: true });
  });

  router.get('/api/ws/me', (req, res) => {
    res.json({ user: req.user ? publicUser(req.user) : null });
  });

  router.post('/api/ws/password', signedIn, (req, res) => {
    if (req.user.virtual) return bad(res, 'The admin passcode is changed in Railway, not here.');
    const b = req.body || {};
    const u = h.get('SELECT * FROM users WHERE id = ?', req.user.id);
    if (!auth.checkPassword(String(b.current || ''), u.password_hash)) return bad(res, 'Your current password is wrong.', 403);
    const e = pwError(b.next);
    if (e) return bad(res, e);
    h.run('UPDATE users SET password_hash = ? WHERE id = ?', auth.hashPassword(b.next), u.id);
    h.run('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', u.id, require('crypto').createHash('sha256').update(req.token).digest('hex'));
    res.json({ ok: true });
  });

  // ---- campus ambassador sign-up (public) -----------------------------------
  router.post('/api/ws/signup', (req, res) => {
    const b = req.body || {};
    if (b.website) return res.json({ ok: true });                     // honeypot: bots fill this in
    const ip = req.ip || 'unknown';
    if (signups.blocked(ip)) return bad(res, 'Too many sign-ups from this connection. Try again later.', 429);
    const name = line(b.name, 80), em = email(b.email), school = line(b.school, 80);
    if (!name) return bad(res, 'Your name is required.');
    if (!EMAIL.test(em)) return bad(res, 'Enter a valid email address.');
    if (!school) return bad(res, 'Tell us which school you go to.');
    const e = pwError(b.password);
    if (e) return bad(res, e);
    const ig = handle(b.instagram), tt = handle(b.tiktok);
    if (!ig && !tt) return bad(res, 'Add your Instagram or TikTok so we can review your page.');
    if (h.get('SELECT id FROM users WHERE email = ?', em)) return bad(res, 'That email already has an account. Try signing in.', 409);
    signups.miss(ip);
    const out = h.tx(() => {
      const u = h.run('INSERT INTO users (role, email, name, password_hash, created_at) VALUES (?,?,?,?,?)', 'creator', em, name, auth.hashPassword(b.password), h.now());
      // an existing profile with the same email (e.g. imported from the Talents page) gets claimed instead of duplicated
      const existing = h.get("SELECT id FROM creators WHERE lower(email) = ? AND user_id IS NULL", em);
      const fields = [name, em, school, line(b.program, 80), line(b.city, 60), line(b.province, 40), ig, tt, handle(b.youtube), num(b.followers), line(b.focus, 40), str(b.bio, 600)];
      let cid;
      if (existing) {
        h.run('UPDATE creators SET user_id=?, name=?, email=?, school=?, program=?, city=?, province=?, instagram=?, tiktok=?, youtube=?, followers=?, focus=?, bio=? WHERE id=?', u.lastInsertRowid, ...fields, existing.id);
        cid = existing.id;
      } else {
        cid = h.run('INSERT INTO creators (user_id, name, email, school, program, city, province, instagram, tiktok, youtube, followers, focus, bio, status, source, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          u.lastInsertRowid, ...fields, 'pending', 'signup', h.now()).lastInsertRowid;
      }
      h.log(`${name} (${school}) applied to be a campus ambassador`, name);
      notify(`New ambassador application: ${name} (${school})`);
      return { userId: u.lastInsertRowid, creatorId: cid };
    });
    const user = h.get('SELECT * FROM users WHERE id = ?', out.userId);
    const s = auth.createSession(h, user);
    res.cookie(auth.COOKIE, s.token, Object.assign({ maxAge: s.maxAge, signed: true }, cookieOpts));
    res.json({ ok: true });
  });

  // ============================================================
  // STAFF API
  // ============================================================

  // ---- overview ---------------------------------------------------------------
  router.get('/api/ws/overview', staff, (req, res) => {
    const n = (sql, ...p) => h.get(sql, ...p).n;
    const today = new Date().toISOString().slice(0, 10);
    res.json({
      counts: {
        activeCampaigns: n("SELECT COUNT(*) n FROM campaigns WHERE status = 'active'"),
        draftCampaigns: n("SELECT COUNT(*) n FROM campaigns WHERE status = 'draft'"),
        creators: n("SELECT COUNT(*) n FROM creators WHERE status = 'approved'"),
        pendingCreators: n("SELECT COUNT(*) n FROM creators WHERE status = 'pending'"),
        brands: n('SELECT COUNT(*) n FROM brands'),
        schools: n("SELECT COUNT(DISTINCT lower(school)) n FROM creators WHERE status = 'approved' AND school != ''"),
        contentToReview: n("SELECT COUNT(*) n FROM content WHERE status = 'submitted'"),
        contentWithClient: n("SELECT COUNT(*) n FROM content WHERE status = 'with_client'"),
      },
      pending: h.all("SELECT id, name, school, instagram, tiktok, followers, created_at FROM creators WHERE status = 'pending' ORDER BY created_at DESC LIMIT 8"),
      ending: h.all("SELECT c.id, c.name, c.end_date, b.name AS brand FROM campaigns c JOIN brands b ON b.id = c.brand_id WHERE c.status = 'active' AND c.end_date != '' ORDER BY c.end_date LIMIT 6")
        .map((r) => Object.assign(r, { overdue: r.end_date < today })),
      activity: h.all('SELECT text, who, created_at FROM activity ORDER BY id DESC LIMIT 12'),
    });
  });

  // ---- creators ---------------------------------------------------------------
  const CREATOR_COLS = 'cr.id, cr.user_id, cr.name, cr.email, cr.school, cr.program, cr.city, cr.province, cr.instagram, cr.tiktok, cr.youtube, cr.followers, cr.focus, cr.bio, cr.notes, cr.status, cr.source, cr.created_at';
  function creatorRows(where, params) {
    const rows = h.all(`SELECT ${CREATOR_COLS}, (SELECT COUNT(*) FROM campaign_creators x WHERE x.creator_id = cr.id) AS campaigns,
      (u.id IS NOT NULL) AS has_login, u.status AS login_status, u.last_login AS last_login
      FROM creators cr LEFT JOIN users u ON u.id = cr.user_id ${where} ORDER BY cr.name COLLATE NOCASE`, ...params);
    return rows.map((r) => Object.assign(r, { has_login: !!r.has_login }));
  }

  router.get('/api/ws/creators', staff, (req, res) => {
    const where = [], p = [];
    const q = line(req.query.q, 60).toLowerCase();
    if (q) {
      where.push("(lower(cr.name) LIKE ? OR lower(cr.school) LIKE ? OR lower(cr.city) LIKE ? OR lower(cr.instagram) LIKE ? OR lower(cr.tiktok) LIKE ? OR lower(cr.email) LIKE ?)");
      for (let i = 0; i < 6; i++) p.push('%' + q.replace(/[%_]/g, '') + '%');
    }
    if (CREATOR_STATUS.includes(req.query.status)) { where.push('cr.status = ?'); p.push(req.query.status); }
    res.json({ creators: creatorRows(where.length ? 'WHERE ' + where.join(' AND ') : '', p) });
  });

  router.get('/api/ws/creators/:id', staff, (req, res) => {
    const id = idOf(req);
    const c = creatorRows('WHERE cr.id = ?', [id])[0];
    if (!c) return bad(res, 'Creator not found.', 404);
    c.campaignList = h.all(`SELECT c.id, c.name, c.status, c.start_date, c.end_date, b.name AS brand FROM campaign_creators x
      JOIN campaigns c ON c.id = x.campaign_id JOIN brands b ON b.id = c.brand_id WHERE x.creator_id = ? ORDER BY c.created_at DESC`, id);
    res.json({ creator: c });
  });

  function creatorFields(b, base) {
    const o = base || {};
    const pick = (k, f) => (b[k] !== undefined ? f(b[k]) : o[k]);
    return {
      name: pick('name', (v) => line(v, 80)),
      email: pick('email', email),
      school: pick('school', (v) => line(v, 80)),
      program: pick('program', (v) => line(v, 80)),
      city: pick('city', (v) => line(v, 60)),
      province: pick('province', (v) => line(v, 40)),
      instagram: pick('instagram', handle),
      tiktok: pick('tiktok', handle),
      youtube: pick('youtube', handle),
      followers: pick('followers', num),
      focus: pick('focus', (v) => line(v, 40)),
      bio: pick('bio', (v) => str(v, 600)),
    };
  }
  const CF = ['name', 'email', 'school', 'program', 'city', 'province', 'instagram', 'tiktok', 'youtube', 'followers', 'focus', 'bio'];

  router.post('/api/ws/creators', staff, (req, res) => {
    const b = req.body || {};
    const f = creatorFields(b, { name: '', email: '', school: '', program: '', city: '', province: '', instagram: '', tiktok: '', youtube: '', followers: 0, focus: '', bio: '' });
    if (!f.name) return bad(res, 'Name is required.');
    if (f.email && !EMAIL.test(f.email)) return bad(res, 'That email doesn’t look right.');
    let loginPw = '';
    if (b.password) { loginPw = String(b.password); const e = pwError(loginPw); if (e) return bad(res, e); if (!f.email) return bad(res, 'A login needs an email address.'); }
    if (f.email && (h.get('SELECT id FROM users WHERE email = ?', f.email) || h.get('SELECT id FROM creators WHERE lower(email) = ?', f.email))) return bad(res, 'Someone with that email already exists.', 409);
    const status = CREATOR_STATUS.includes(b.status) ? b.status : 'approved';
    const id = h.tx(() => {
      let uid = null;
      if (loginPw) uid = h.run('INSERT INTO users (role, email, name, password_hash, created_at) VALUES (?,?,?,?,?)', 'creator', f.email, f.name, auth.hashPassword(loginPw), h.now()).lastInsertRowid;
      const cid = h.run(`INSERT INTO creators (user_id, ${CF.join(', ')}, notes, status, source, created_at) VALUES (?, ${CF.map(() => '?').join(', ')}, ?, ?, ?, ?)`,
        uid, ...CF.map((k) => f[k]), str(b.notes, 1000), status, 'staff', h.now()).lastInsertRowid;
      h.log(`${who(req)} added ${f.name}${loginPw ? ' with a login' : ''}`, who(req));
      return cid;
    });
    res.json({ ok: true, id });
  });

  router.patch('/api/ws/creators/:id', staff, (req, res) => {
    const id = idOf(req);
    const c = h.get('SELECT * FROM creators WHERE id = ?', id);
    if (!c) return bad(res, 'Creator not found.', 404);
    const b = req.body || {};
    const f = creatorFields(b, c);
    if (!f.name) return bad(res, 'Name is required.');
    if (f.email && !EMAIL.test(f.email)) return bad(res, 'That email doesn’t look right.');
    let status = c.status;
    if (b.status !== undefined) { if (!CREATOR_STATUS.includes(b.status)) return bad(res, 'Unknown status.'); status = b.status; }
    const notes = b.notes !== undefined ? str(b.notes, 1000) : c.notes;
    if (f.email !== c.email && f.email) {
      const clash = h.get('SELECT id FROM users WHERE email = ? AND id != ?', f.email, c.user_id || 0) || h.get('SELECT id FROM creators WHERE lower(email) = ? AND id != ?', f.email, id);
      if (clash) return bad(res, 'Someone with that email already exists.', 409);
    }
    h.tx(() => {
      h.run(`UPDATE creators SET ${CF.map((k) => k + ' = ?').join(', ')}, notes = ?, status = ? WHERE id = ?`, ...CF.map((k) => f[k]), notes, status, id);
      if (c.user_id) {
        h.run('UPDATE users SET name = ?, email = ? WHERE id = ?', f.name, f.email || c.email, c.user_id);
      }
      if (status !== c.status) h.log(`${who(req)} marked ${f.name} ${status === 'approved' ? 'approved' : status}`, who(req));
    });
    res.json({ ok: true });
  });

  router.delete('/api/ws/creators/:id', owner, (req, res) => {
    const id = idOf(req);
    const c = h.get('SELECT * FROM creators WHERE id = ?', id);
    if (!c) return bad(res, 'Creator not found.', 404);
    const files = content.filesOf('creator', id);
    h.tx(() => {
      h.run('DELETE FROM creators WHERE id = ?', id);
      if (c.user_id) h.run('DELETE FROM users WHERE id = ?', c.user_id);
      h.log(`${who(req)} deleted ${c.name}`, who(req));
    });
    content.remove(files);
    res.json({ ok: true });
  });

  // give a profile a login, or reset its password
  router.post('/api/ws/creators/:id/login', staff, (req, res) => {
    const c = h.get('SELECT * FROM creators WHERE id = ?', idOf(req));
    if (!c) return bad(res, 'Creator not found.', 404);
    const b = req.body || {};
    const e = pwError(b.password);
    if (e) return bad(res, e);
    const em = email(b.email || c.email);
    if (!EMAIL.test(em)) return bad(res, 'Add an email address first: it is the login.');
    if (c.user_id) {
      h.run('UPDATE users SET password_hash = ?, email = ?, status = ? WHERE id = ?', auth.hashPassword(b.password), em, 'active', c.user_id);
      auth.endUserSessions(h, c.user_id);
    } else {
      if (h.get('SELECT id FROM users WHERE email = ?', em)) return bad(res, 'That email already has a login.', 409);
      h.tx(() => {
        const uid = h.run('INSERT INTO users (role, email, name, password_hash, created_at) VALUES (?,?,?,?,?)', 'creator', em, c.name, auth.hashPassword(b.password), h.now()).lastInsertRowid;
        h.run('UPDATE creators SET user_id = ?, email = ? WHERE id = ?', uid, em, c.id);
        h.log(`${who(req)} created a login for ${c.name}`, who(req));
      });
    }
    res.json({ ok: true });
  });

  // pull in the ambassadors already on the public Talents page (roster.json) as profiles with no login yet
  router.post('/api/ws/creators/import-roster', staff, (req, res) => {
    let list = [];
    try { list = getRoster() || []; } catch (e) { return bad(res, 'Could not read the Talents page list.', 500); }
    let added = 0, skipped = 0;
    h.tx(() => {
      for (const a of list) {
        if (!a || !a.name) { skipped++; continue; }
        if (h.get('SELECT id FROM creators WHERE roster_id = ?', a.id)) { skipped++; continue; }
        h.run("INSERT INTO creators (name, school, focus, status, source, roster_id, created_at) VALUES (?,?,?,?,?,?,?)",
          line(a.name, 80), line(a.school, 80), line(a.focus, 40), 'approved', 'roster', a.id, h.now());
        added++;
      }
      if (added) h.log(`${who(req)} imported ${added} ambassador${added === 1 ? '' : 's'} from the Talents page`, who(req));
    });
    res.json({ ok: true, added, skipped });
  });

  // ---- brands -----------------------------------------------------------------
  router.get('/api/ws/brands', staff, (req, res) => {
    const brands = h.all(`SELECT b.*, (SELECT COUNT(*) FROM campaigns c WHERE c.brand_id = b.id) AS campaigns,
      (SELECT COUNT(*) FROM campaigns c WHERE c.brand_id = b.id AND c.status = 'active') AS active FROM brands b ORDER BY b.name COLLATE NOCASE`);
    const logins = h.all("SELECT id, brand_id, name, email, status, last_login FROM users WHERE role = 'brand' ORDER BY name COLLATE NOCASE");
    res.json({ brands: brands.map((b) => Object.assign(b, { logins: logins.filter((l) => l.brand_id === b.id) })) });
  });

  function brandFields(b, o) {
    o = o || {};
    return {
      name: b.name !== undefined ? line(b.name, 80) : o.name,
      contact_name: b.contact_name !== undefined ? line(b.contact_name, 80) : o.contact_name,
      contact_email: b.contact_email !== undefined ? email(b.contact_email) : o.contact_email,
      website: b.website !== undefined ? line(b.website, 160) : o.website,
      notes: b.notes !== undefined ? str(b.notes, 1000) : o.notes,
    };
  }
  router.post('/api/ws/brands', staff, (req, res) => {
    const f = brandFields(req.body || {}, { name: '', contact_name: '', contact_email: '', website: '', notes: '' });
    if (!f.name) return bad(res, 'Brand name is required.');
    if (f.contact_email && !EMAIL.test(f.contact_email)) return bad(res, 'That contact email doesn’t look right.');
    if (h.get('SELECT id FROM brands WHERE name = ?', f.name)) return bad(res, 'That brand already exists.', 409);
    const id = h.run('INSERT INTO brands (name, contact_name, contact_email, website, notes, created_at) VALUES (?,?,?,?,?,?)', f.name, f.contact_name, f.contact_email, f.website, f.notes, h.now()).lastInsertRowid;
    h.log(`${who(req)} added the brand ${f.name}`, who(req));
    res.json({ ok: true, id });
  });
  router.patch('/api/ws/brands/:id', staff, (req, res) => {
    const id = idOf(req);
    const o = h.get('SELECT * FROM brands WHERE id = ?', id);
    if (!o) return bad(res, 'Brand not found.', 404);
    const f = brandFields(req.body || {}, o);
    if (!f.name) return bad(res, 'Brand name is required.');
    if (f.contact_email && !EMAIL.test(f.contact_email)) return bad(res, 'That contact email doesn’t look right.');
    if (h.get('SELECT id FROM brands WHERE name = ? AND id != ?', f.name, id)) return bad(res, 'That brand already exists.', 409);
    h.run('UPDATE brands SET name=?, contact_name=?, contact_email=?, website=?, notes=? WHERE id=?', f.name, f.contact_name, f.contact_email, f.website, f.notes, id);
    res.json({ ok: true });
  });
  router.delete('/api/ws/brands/:id', owner, (req, res) => {
    const id = idOf(req);
    const o = h.get('SELECT * FROM brands WHERE id = ?', id);
    if (!o) return bad(res, 'Brand not found.', 404);
    if (h.get('SELECT COUNT(*) n FROM campaigns WHERE brand_id = ?', id).n) return bad(res, 'This brand still has campaigns. Delete or move those first.', 409);
    h.run('DELETE FROM brands WHERE id = ?', id);
    h.log(`${who(req)} deleted the brand ${o.name}`, who(req));
    res.json({ ok: true });
  });

  // brand logins
  router.post('/api/ws/brands/:id/logins', staff, (req, res) => {
    const id = idOf(req);
    const br = h.get('SELECT * FROM brands WHERE id = ?', id);
    if (!br) return bad(res, 'Brand not found.', 404);
    const b = req.body || {};
    const em = email(b.email), name = line(b.name, 80) || br.contact_name || br.name;
    if (!EMAIL.test(em)) return bad(res, 'Enter a valid email address.');
    const e = pwError(b.password);
    if (e) return bad(res, e);
    if (h.get('SELECT id FROM users WHERE email = ?', em)) return bad(res, 'That email already has a login.', 409);
    h.run('INSERT INTO users (role, email, name, password_hash, brand_id, created_at) VALUES (?,?,?,?,?,?)', 'brand', em, name, auth.hashPassword(b.password), id, h.now());
    h.log(`${who(req)} created a login for ${name} at ${br.name}`, who(req));
    res.json({ ok: true });
  });

  // turn a login off/on or reset its password (brand and creator logins; staff are under /team)
  router.patch('/api/ws/logins/:id', staff, (req, res) => {
    const u = h.get("SELECT * FROM users WHERE id = ? AND role != 'staff'", idOf(req));
    if (!u) return bad(res, 'Login not found.', 404);
    const b = req.body || {};
    if (b.password !== undefined && b.password !== '') {
      const e = pwError(b.password); if (e) return bad(res, e);
      h.run('UPDATE users SET password_hash = ? WHERE id = ?', auth.hashPassword(b.password), u.id);
      auth.endUserSessions(h, u.id);
    }
    if (b.status === 'active' || b.status === 'disabled') {
      h.run('UPDATE users SET status = ? WHERE id = ?', b.status, u.id);
      if (b.status === 'disabled') auth.endUserSessions(h, u.id);
    }
    res.json({ ok: true });
  });
  router.delete('/api/ws/logins/:id', staff, (req, res) => {
    const u = h.get("SELECT * FROM users WHERE id = ? AND role = 'brand'", idOf(req));
    if (!u) return bad(res, 'Login not found.', 404);
    h.run('DELETE FROM users WHERE id = ?', u.id);
    res.json({ ok: true });
  });

  // ---- campaigns --------------------------------------------------------------
  const CAMPAIGN_SQL = `SELECT c.id, c.name, c.brand_id, c.status, c.start_date, c.end_date, c.total_rate, c.brief, c.created_at, b.name AS brand,
    (SELECT COUNT(*) FROM campaign_creators x WHERE x.campaign_id = c.id) AS creators
    FROM campaigns c JOIN brands b ON b.id = c.brand_id`;

  router.get('/api/ws/campaigns', staff, (req, res) => {
    const where = [], p = [];
    if (CAMPAIGN_STATUS.includes(req.query.status)) { where.push('c.status = ?'); p.push(req.query.status); }
    if (Number(req.query.brand) > 0) { where.push('c.brand_id = ?'); p.push(Number(req.query.brand)); }
    const q = line(req.query.q, 60).toLowerCase();
    if (q) { where.push('(lower(c.name) LIKE ? OR lower(b.name) LIKE ?)'); p.push('%' + q.replace(/[%_]/g, '') + '%', '%' + q.replace(/[%_]/g, '') + '%'); }
    res.json({ campaigns: h.all(CAMPAIGN_SQL + (where.length ? ' WHERE ' + where.join(' AND ') : '') + " ORDER BY CASE c.status WHEN 'active' THEN 0 WHEN 'draft' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END, c.created_at DESC", ...p) });
  });

  router.get('/api/ws/campaigns/:id', staff, (req, res) => {
    const id = idOf(req);
    const c = h.get(CAMPAIGN_SQL + ' WHERE c.id = ?', id);
    if (!c) return bad(res, 'Campaign not found.', 404);
    c.creatorList = h.all(`SELECT cr.id, cr.name, cr.school, cr.city, cr.province, cr.instagram, cr.tiktok, cr.followers, cr.status, x.created_at AS added_at
      FROM campaign_creators x JOIN creators cr ON cr.id = x.creator_id WHERE x.campaign_id = ? ORDER BY cr.name COLLATE NOCASE`, id);
    c.content = content.forStaffCampaign(id);
    c.brandReport = reportTools.reportFor(id);
    res.json({ campaign: c });
  });

  function campaignFields(b, o) {
    return {
      name: b.name !== undefined ? line(b.name, 100) : o.name,
      brand_id: b.brandId !== undefined ? Number(b.brandId) : o.brand_id,
      status: b.status !== undefined ? b.status : o.status,
      start_date: b.start_date !== undefined ? date(b.start_date) : o.start_date,
      end_date: b.end_date !== undefined ? date(b.end_date) : o.end_date,
      total_rate: b.total_rate !== undefined ? money(b.total_rate) : o.total_rate,
      brief: b.brief !== undefined ? str(b.brief, 4000) : o.brief,
    };
  }
  function campaignError(f) {
    if (!f.name) return 'Campaign name is required.';
    if (!h.get('SELECT id FROM brands WHERE id = ?', f.brand_id)) return 'Pick a brand for this campaign.';
    if (!CAMPAIGN_STATUS.includes(f.status)) return 'Unknown status.';
    if (f.start_date && f.end_date && f.end_date < f.start_date) return 'The end date is before the start date.';
    return '';
  }
  router.post('/api/ws/campaigns', staff, (req, res) => {
    const f = campaignFields(req.body || {}, { name: '', brand_id: 0, status: 'draft', start_date: '', end_date: '', total_rate: null, brief: '' });
    const e = campaignError(f);
    if (e) return bad(res, e);
    const id = h.tx(() => {
      const cid = h.run('INSERT INTO campaigns (name, brand_id, status, start_date, end_date, total_rate, brief, created_at) VALUES (?,?,?,?,?,?,?,?)', f.name, f.brand_id, f.status, f.start_date, f.end_date, f.total_rate, f.brief, h.now()).lastInsertRowid;
      h.log(`${who(req)} created the campaign ${f.name}`, who(req));
      return cid;
    });
    res.json({ ok: true, id });
  });
  router.patch('/api/ws/campaigns/:id', staff, (req, res) => {
    const id = idOf(req);
    const o = h.get('SELECT * FROM campaigns WHERE id = ?', id);
    if (!o) return bad(res, 'Campaign not found.', 404);
    const f = campaignFields(req.body || {}, o);
    const e = campaignError(f);
    if (e) return bad(res, e);
    h.tx(() => {
      h.run('UPDATE campaigns SET name=?, brand_id=?, status=?, start_date=?, end_date=?, total_rate=?, brief=? WHERE id=?', f.name, f.brand_id, f.status, f.start_date, f.end_date, f.total_rate, f.brief, id);
      if (f.status !== o.status) h.log(`${who(req)} set ${f.name} to ${f.status}`, who(req));
    });
    res.json({ ok: true });
  });
  router.delete('/api/ws/campaigns/:id', owner, (req, res) => {
    const id = idOf(req);
    const o = h.get('SELECT * FROM campaigns WHERE id = ?', id);
    if (!o) return bad(res, 'Campaign not found.', 404);
    const files = content.filesOf('campaign', id);
    h.run('DELETE FROM campaigns WHERE id = ?', id);
    content.remove(files);
    h.log(`${who(req)} deleted the campaign ${o.name}`, who(req));
    res.json({ ok: true });
  });

  router.post('/api/ws/campaigns/:id/creators', staff, (req, res) => {
    const id = idOf(req);
    const c = h.get('SELECT * FROM campaigns WHERE id = ?', id);
    if (!c) return bad(res, 'Campaign not found.', 404);
    const ids = [...new Set((Array.isArray((req.body || {}).creatorIds) ? req.body.creatorIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 200);
    if (!ids.length) return bad(res, 'Pick at least one creator.');
    let added = 0;
    h.tx(() => {
      for (const cid of ids) {
        const cr = h.get('SELECT id, name, status FROM creators WHERE id = ?', cid);
        if (!cr || cr.status === 'rejected') continue;
        if (h.run('INSERT OR IGNORE INTO campaign_creators (campaign_id, creator_id, created_at) VALUES (?,?,?)', id, cid, h.now()).changes) added++;
      }
      if (added) h.log(`${who(req)} added ${added} creator${added === 1 ? '' : 's'} to ${c.name}`, who(req));
    });
    res.json({ ok: true, added });
  });
  router.delete('/api/ws/campaigns/:id/creators/:creatorId', staff, (req, res) => {
    h.run('DELETE FROM campaign_creators WHERE campaign_id = ? AND creator_id = ?', idOf(req), idOf(req, 'creatorId'));
    res.json({ ok: true });
  });

  // ---- team (staff logins) ----------------------------------------------------
  router.get('/api/ws/team', staff, (req, res) => {
    res.json({ team: h.all("SELECT id, name, email, staff_role, status, last_login, created_at FROM users WHERE role = 'staff' ORDER BY name COLLATE NOCASE"), canManage: req.user.staff_role === 'owner' });
  });
  router.post('/api/ws/team', owner, (req, res) => {
    const b = req.body || {};
    const name = line(b.name, 80), em = email(b.email);
    if (!name) return bad(res, 'Name is required.');
    if (!EMAIL.test(em)) return bad(res, 'Enter a valid email address.');
    const e = pwError(b.password);
    if (e) return bad(res, e);
    if (h.get('SELECT id FROM users WHERE email = ?', em)) return bad(res, 'That email already has a login.', 409);
    const role = b.staff_role === 'owner' ? 'owner' : 'manager';
    h.run('INSERT INTO users (role, staff_role, email, name, password_hash, created_at) VALUES (?,?,?,?,?,?)', 'staff', role, em, name, auth.hashPassword(b.password), h.now());
    h.log(`${who(req)} added ${name} to the team`, who(req));
    res.json({ ok: true });
  });
  router.patch('/api/ws/team/:id', owner, (req, res) => {
    const u = h.get("SELECT * FROM users WHERE id = ? AND role = 'staff'", idOf(req));
    if (!u) return bad(res, 'Team member not found.', 404);
    const b = req.body || {};
    const owners = h.get("SELECT COUNT(*) n FROM users WHERE role='staff' AND staff_role='owner' AND status='active'").n;
    const demoting = (b.staff_role === 'manager' && u.staff_role === 'owner') || (b.status === 'disabled' && u.staff_role === 'owner');
    if (demoting && owners <= 1 && !isAdmin(req)) return bad(res, 'There has to be at least one active owner.', 409);
    if (b.password) { const e = pwError(b.password); if (e) return bad(res, e); h.run('UPDATE users SET password_hash = ? WHERE id = ?', auth.hashPassword(b.password), u.id); auth.endUserSessions(h, u.id); }
    if (b.staff_role === 'owner' || b.staff_role === 'manager') h.run('UPDATE users SET staff_role = ? WHERE id = ?', b.staff_role, u.id);
    if (b.name !== undefined && line(b.name, 80)) h.run('UPDATE users SET name = ? WHERE id = ?', line(b.name, 80), u.id);
    if (b.status === 'active' || b.status === 'disabled') { h.run('UPDATE users SET status = ? WHERE id = ?', b.status, u.id); if (b.status === 'disabled') auth.endUserSessions(h, u.id); }
    res.json({ ok: true });
  });
  router.delete('/api/ws/team/:id', owner, (req, res) => {
    const u = h.get("SELECT * FROM users WHERE id = ? AND role = 'staff'", idOf(req));
    if (!u) return bad(res, 'Team member not found.', 404);
    if (req.user.id === u.id) return bad(res, 'You can’t delete your own login.', 409);
    if (u.staff_role === 'owner' && h.get("SELECT COUNT(*) n FROM users WHERE role='staff' AND staff_role='owner' AND status='active'").n <= 1 && !isAdmin(req)) return bad(res, 'There has to be at least one active owner.', 409);
    h.run('DELETE FROM users WHERE id = ?', u.id);
    h.log(`${who(req)} removed ${u.name} from the team`, who(req));
    res.json({ ok: true });
  });

  // ---- content: uploads, internal review, brand approval ----------------------
  const content = require('./content')({ router, h, bad, line, str, idOf, who, staff, signedIn, dataDir, notify });

  // ---- reports: performance, one ambassador, brand reports ----------------------
  const reportTools = require('./reports')({ router, h, bad, line, idOf, staff, who, reportsApi });

  // ============================================================
  // PORTAL API (ambassadors and brands, their own data only)
  // ============================================================
  router.get('/api/ws/portal', signedIn, (req, res) => {
    const u = req.user;
    if (u.role === 'creator') {
      const cr = h.get('SELECT id, name, email, school, program, city, province, instagram, tiktok, youtube, followers, focus, bio, status FROM creators WHERE user_id = ?', u.id);
      if (!cr) return bad(res, 'Profile not found.', 404);
      const campaigns = cr.status === 'approved'
        ? h.all(`SELECT c.id, c.name, c.status, c.start_date, c.end_date, c.brief, b.name AS brand FROM campaign_creators x
            JOIN campaigns c ON c.id = x.campaign_id JOIN brands b ON b.id = c.brand_id WHERE x.creator_id = ? AND c.status != 'draft' ORDER BY c.start_date DESC, c.id DESC`, cr.id)
        : [];
      for (const c of campaigns) c.content = content.forCreator(cr.id, c.id);
      return res.json({ role: 'creator', user: publicUser(u), profile: cr, campaigns, platforms: content.PLATFORMS });
    }
    if (u.role === 'brand') {
      const br = h.get('SELECT id, name, contact_name, contact_email, website FROM brands WHERE id = ?', u.brand_id);
      const campaigns = h.all("SELECT id, name, status, start_date, end_date, brief FROM campaigns WHERE brand_id = ? AND status != 'draft' ORDER BY start_date DESC, id DESC", u.brand_id);
      for (const c of campaigns) {
        c.creators = h.all(`SELECT cr.id, cr.name, cr.school, cr.city, cr.province, cr.instagram, cr.tiktok, cr.followers FROM campaign_creators x
          JOIN creators cr ON cr.id = x.creator_id WHERE x.campaign_id = ? AND cr.status = 'approved' ORDER BY cr.name COLLATE NOCASE`, c.id);
        c.content = content.forBrand(c.id);
      }
      return res.json({ role: 'brand', user: publicUser(u), brand: br, campaigns });
    }
    res.json({ role: 'staff', user: publicUser(u) });
  });

  // an ambassador keeps their own profile up to date (never their status)
  router.patch('/api/ws/portal/profile', signedIn, (req, res) => {
    if (req.user.role !== 'creator') return bad(res, 'Not allowed.', 403);
    const c = h.get('SELECT * FROM creators WHERE user_id = ?', req.user.id);
    if (!c) return bad(res, 'Profile not found.', 404);
    const b = Object.assign({}, req.body || {});
    delete b.email; delete b.status; delete b.notes;               // email is the login; status and notes are staff-only
    const f = creatorFields(b, c);
    if (!f.name) return bad(res, 'Your name is required.');
    h.tx(() => {
      h.run(`UPDATE creators SET ${CF.map((k) => k + ' = ?').join(', ')} WHERE id = ?`, ...CF.map((k) => f[k]), c.id);
      h.run('UPDATE users SET name = ? WHERE id = ?', f.name, req.user.id);
    });
    res.json({ ok: true });
  });

  return router;
};
