// portal.js — sign-up / sign-in for the two OUTSIDE audiences:
//   • talent: open sign-up at /signup, then sign in at /signin/talent.
//     New accounts start 'pending' until staff approve them in the Campaign Workspace.
//   • brand:  sign in only, at /signin/brand. Staff create brand logins in
//     the Campaign Workspace (/staff → Brands) and choose which campaigns
//     each can see. The brand follows them, approves each one or asks for
//     changes, and opens the brand report linked to it.
// Staff keep the existing managers table + POST /api/login (see index.js);
// /signin/staff is a front door to that same endpoint, and lands on the
// admin site (admin.html), whose Campaign Workspace button opens staff.html,
// which reads GET /api/staff/workspace.
//
// Sessions here are bearer tokens like the admin ones, but persisted in
// portal_sessions (hashed) so a redeploy doesn't sign everyone out.

const crypto = require('crypto');
const { Readable } = require('stream');
const bcrypt = require('bcryptjs');
const express = require('express');
const drive = require('./drive');
const files = require('./files');
const threads = require('./threads');

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days, sliding
const RESET_TTL_MS = 60 * 60 * 1000;               // reset links last 1 hour
const MIN_PASSWORD = 8;
const PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'Twitch', 'Facebook', 'X / Twitter', 'Snapchat', 'Other'];
const TALENT_STATUSES = ['pending', 'approved', 'declined'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Compared against when an email isn't found, so a wrong email and a wrong
// password take the same time (no "does this account exist" timing leak).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const nowIso = () => new Date().toISOString();
const clean = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const normEmail = (v) => clean(v, 254).toLowerCase();

// --- tiny in-memory rate limiter (per IP + bucket) ---
// Enough to blunt password guessing and sign-up spam on a single instance.
const hits = new Map();
function limited(req, bucket, max, windowMs) {
  const key = `${bucket}:${req.ip}`;
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of hits) if (!list.some((t) => now - t < 60 * 60 * 1000)) hits.delete(k);
}, 10 * 60 * 1000).unref();

module.exports = function registerPortal(app, { db, vault, requireAuth, sendEmail, roster, reports, messageList }) {
  const q = {
    talentByEmail: db.prepare(`SELECT * FROM talent_accounts WHERE email = ?`),
    talentById: db.prepare(`SELECT * FROM talent_accounts WHERE id = ?`),
    brandByEmail: db.prepare(`SELECT * FROM brand_accounts WHERE email = ?`),
    brandById: db.prepare(`SELECT * FROM brand_accounts WHERE id = ?`),
    insertSession: db.prepare(`INSERT INTO portal_sessions (tokenHash, kind, accountId, expiresAt, createdAt) VALUES (?, ?, ?, ?, ?)`),
    getSession: db.prepare(`SELECT * FROM portal_sessions WHERE tokenHash = ?`),
    touchSession: db.prepare(`UPDATE portal_sessions SET expiresAt = ? WHERE tokenHash = ?`),
    deleteSession: db.prepare(`DELETE FROM portal_sessions WHERE tokenHash = ?`),
    deleteAccountSessions: db.prepare(`DELETE FROM portal_sessions WHERE kind = ? AND accountId = ?`),
    purgeSessions: db.prepare(`DELETE FROM portal_sessions WHERE expiresAt < ?`),
  };
  setInterval(() => {
    try {
      q.purgeSessions.run(Date.now());
      db.prepare(`DELETE FROM password_resets WHERE expiresAt < ?`).run(Date.now());
      const stale = new Date(Date.now() - 7 * 864e5).toISOString();
      db.prepare(`SELECT session FROM drive_uploads WHERE createdAt < ?`).all(stale).forEach((u) => files.discard(u.session));
      db.prepare(`DELETE FROM drive_uploads WHERE createdAt < ?`).run(stale);
    } catch (e) { /* best effort */ }
  }, 60 * 60 * 1000).unref();

  const table = (kind) => (kind === 'brand' ? 'brand_accounts' : 'talent_accounts');
  const byEmail = (kind, email) => (kind === 'brand' ? q.brandByEmail : q.talentByEmail).get(email);
  const byId = (kind, id) => (kind === 'brand' ? q.brandById : q.talentById).get(id);

  function startSession(kind, accountId) {
    const token = crypto.randomBytes(32).toString('hex');
    q.insertSession.run(sha256(token), kind, accountId, Date.now() + SESSION_TTL_MS, nowIso());
    db.prepare(`UPDATE ${table(kind)} SET lastLoginAt = ? WHERE id = ?`).run(nowIso(), accountId);
    return token;
  }

  // requirePortal('talent') / requirePortal('brand') — like requireAuth,
  // but for portal tokens, and only for the matching kind of account.
  function requirePortal(kind) {
    return (req, res, next) => {
      const h = req.headers.authorization || '';
      const token = h.startsWith('Bearer ') ? h.slice(7) : '';
      const s = token ? q.getSession.get(sha256(token)) : null;
      if (!s || s.kind !== kind || s.expiresAt < Date.now()) {
        if (s && s.expiresAt < Date.now()) q.deleteSession.run(s.tokenHash);
        return res.status(401).json({ error: 'Not signed in' });
      }
      const account = byId(kind, s.accountId);
      if (!account || (kind === 'brand' && !account.active)) {
        q.deleteSession.run(s.tokenHash);
        return res.status(401).json({ error: 'Not signed in' });
      }
      q.touchSession.run(Date.now() + SESSION_TTL_MS, s.tokenHash);
      req.account = account;
      req.portalTokenHash = s.tokenHash;
      next();
    };
  }

  function checkPassword(pw) {
    if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
    if (pw.length > 200) return 'That password is too long.';
    return null;
  }

  function notifyStaff(subject, text) {
    if (!sendEmail) return;
    sendEmail({ subject, text }).catch((e) => console.error('portal staff email failed:', e.message));
  }

  // ---------- public shapes (never include passwordHash) ----------
  const jsonList = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const LIVE_CAMPAIGN = ['active', 'review', 'wrapping'];
  // a campaign's brand logo: its linked report's, or this brand's latest report's
  function campaignLogo(c) {
    const rep = c.reportId ? reports.get(c.reportId) : null;
    if (rep && rep.brandLogo) return rep.brandLogo;
    const prev = reports.list().find((r) => r.brandLogo && String(r.brandName).toLowerCase() === String(c.brandName).toLowerCase());
    return prev ? prev.brandLogo : '';
  }
  // The refs a talent login is known by on a campaign: their login
  // ('a:<id>') and, once linked, their roster profile ('r:<talents.id>').
  const talentRefs = (a) => new Set(['a:' + a.id, ...(a.talent_id ? ['r:' + a.talent_id] : [])]);

  // Workspace campaigns for a talent login: the ones staff put them on
  // (mine), and the live ones they could join, ask to join or have asked to
  // join (open, approved accounts only). Only what a creator needs: the brief,
  // checklist, deadline and their own counts, never other creators' names.
  function talentWork(a) {
    const refs = talentRefs(a);
    const mine = [], open = [];
    db.prepare(`SELECT * FROM workspace_campaigns ORDER BY id DESC`).all().forEach((c) => {
      if (c.status === 'draft') return; // creators only see a campaign once the team makes it live
      const creators = jsonList(c.creators);
      const me = creators.find((x) => refs.has(String(x.ref)));
      const asked = me ? null : jsonList(c.joinRequests).find((r) => r.accountId === a.id);
      // a request still waiting keeps the campaign in view even if staff made it invite-only since
      const visible = c.access !== 'invite' || (asked && asked.state === 'pending');
      if (!me && !(visible && LIVE_CAMPAIGN.includes(c.status) && a.status === 'approved')) return;
      const item = {
        id: c.id, name: c.name, brandName: c.brandName, brandLogo: campaignLogo(c), deadline: c.deadline, status: c.status,
        platforms: jsonList(c.platforms), brief: c.brief, requirements: jsonList(c.requirements),
        deliverables: c.deliverables, creatorCount: creators.length,
      };
      if (me) {
        const subs = jsonList(c.submissions).filter((x) => x.ref === me.ref).map((x) => {
          // the team approving it internally isn't an approval for the creator:
          // it stays "in review" for them until the brand approves it
          const brandOk = !!(x.client && x.client.status === 'approved');
          const state = x.state === 'approved' && !brandOk ? 'submitted' : x.state;
          const reviewedAt = state === 'approved' ? (x.client.decidedAt || x.reviewedAt || null) : state === 'submitted' ? null : (x.reviewedAt || null);
          return {
            id: x.id, name: x.name, size: x.size, at: x.at, state, note: x.note || '', reviewedAt, kind: x.kind || 'file', link: x.kind === 'link' ? x.link : '',
            thread: x.state === 'replaced' ? [] : threads.view(x, 'talent', { brandName: c.brandName }),
          };
        });
        mine.push({
          ...item, submitted: me.submitted || 0, approved: me.approved || 0,
          submissions: subs,
          joinedAt: me.joinedAt || null, requestedAt: me.requestedAt || null, addedAt: me.addedAt || null, progressAt: me.progressAt || null,
        });
      }
      else {
        // opened to everyone while their request waited: they can simply join now
        const moot = asked && asked.state === 'pending' && c.access === 'open';
        open.push({ ...item, access: c.access, request: asked && !moot ? { state: asked.state, at: asked.at } : null });
      }
    });
    return { mine, open };
  }

  function talentPublic(a) {
    let profile = null;
    if (a.talent_id) {
      const t = roster.get(a.talent_id);
      if (t) profile = { name: t.name, niche: t.niche, photo: t.photo, slug: slugify(t.name) };
    }
    // Brand Reports this talent appears in, matched by email (the same
    // email-matching rule the reports' Live Performance panel uses). Only
    // titles and brand names: the report data itself stays brand-only.
    const mine = new Set([a.name, profile && profile.name].filter(Boolean).map((x) => String(x).trim().toLowerCase()));
    const campaigns = reports.list()
      .filter((r) => (r.creators || []).some((c) => (c.email && c.email.trim().toLowerCase() === a.email.toLowerCase()) || mine.has(String(c.name || '').trim().toLowerCase())))
      .map((r) => ({ title: r.title, brandName: r.brandName, updatedAt: r.updatedAt }));
    return {
      kind: 'talent', id: a.id, email: a.email, name: a.name, platform: a.platform, handle: a.handle,
      niche: a.niche, status: a.status, createdAt: a.createdAt, reviewedAt: a.reviewedAt || null,
      passwordChangedAt: a.passwordChangedAt || null, mediaKitRequestedAt: a.mediaKitRequestedAt || null,
      uploads: drive.enabled() ? { maxBytes: drive.MAX_BYTES, chunk: drive.CHUNK, where: 'drive' } : { maxBytes: files.MAX_BYTES, chunk: files.CHUNK, where: 'server' },
      profile, campaigns, work: talentWork(a),
    };
  }
  const campaignIdsOf = (a) => jsonList(a.campaignIds).map(Number).filter(Number.isInteger);
  const REVIEW_STATES = ['approved', 'changes'];

  // The campaigns staff shared with this brand login: what the brand sees on
  // its account page. Never the owner, the team's notes or creator contact
  // details: just the plan, the creators' names and their progress.
  function brandCampaigns(a) {
    const ids = campaignIdsOf(a);
    if (!ids.length) return [];
    const rows = db.prepare(`SELECT * FROM workspace_campaigns WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
    const rosterName = { get: (id) => roster.get(id) };
    const accountName = db.prepare(`SELECT name FROM talent_accounts WHERE id = ?`);
    const reportById = { get: (id) => reports.get(id) };
    return rows.map((c) => {
      const creators = jsonList(c.creators).map((x) => {
        const ref = String(x.ref || '');
        const row = ref.startsWith('r:') ? rosterName.get(ref.slice(2)) : ref.startsWith('a:') ? accountName.get(Number(ref.slice(2))) : null;
        return { name: (row && row.name) || x.name || 'Creator', submitted: x.submitted || 0, approved: x.approved || 0 };
      });
      const rep = c.reportId ? reportById.get(c.reportId) : null;
      const logo = campaignLogo(c);
      const reviews = jsonList(c.brandReviews).filter((r) => REVIEW_STATES.includes(r.state))
        .map((r) => ({ state: r.state, note: r.note || '', by: r.by || '', mine: r.brandId === a.id, at: r.at }));
      return {
        id: c.id, name: c.name, brandName: c.brandName, brandLogo: logo, approver: c.approver, deadline: c.deadline,
        deliverables: c.deliverables, platforms: jsonList(c.platforms), brief: c.brief, requirements: jsonList(c.requirements),
        status: c.status, creators, reviews: reviews.slice(-10),
        content: jsonList(c.submissions).filter((x) => x.client && x.state !== 'replaced').map((x) => ({
          id: x.id, name: x.name, kind: x.kind || 'file', link: x.kind === 'link' ? x.link : '', by: x.by, size: x.size || 0,
          sentAt: x.client.sentAt, status: x.client.status, note: x.client.note || '', decidedAt: x.client.decidedAt || null,
          decidedBy: x.client.decidedBy || '', mine: x.client.brandId === a.id, viewed: !!x.client.viewedAt,
          thread: threads.view(x, 'brand', { since: x.client.sentAt }),
        })).sort((m, n) => String(n.sentAt).localeCompare(String(m.sentAt))),
        report: rep && rep.slug ? { id: rep.id, slug: rep.slug, passcode: rep.passcode, title: rep.title || rep.brandName } : null,
        createdAt: c.createdAt, updatedAt: c.updatedAt,
      };
    });
  }
  function brandReports(a) {
    const ids = jsonList(a.reportIds);
    if (!ids.length) return [];
    const rows = reports.list();
    return rows.filter((r) => ids.includes(r.id)).map((r) => {
      const creators = r.creators || [];
      return {
        id: r.id, slug: r.slug, passcode: r.passcode, title: r.title, brandName: r.brandName, brandLogo: r.brandLogo,
        creatorCount: creators.length,
        postCount: creators.reduce((n, c) => n + ((c.posts || []).filter((p) => p.url).length), 0),
        updatedAt: r.updatedAt,
      };
    });
  }
  function brandPublic(a) {
    const campaigns = brandCampaigns(a);
    // a report linked to one of their campaigns opens from the campaign
    const viaCampaign = new Set(campaigns.map((c) => c.report && c.report.id).filter(Boolean));
    return {
      kind: 'brand', id: a.id, email: a.email, contactName: a.contactName, brandName: a.brandName, createdAt: a.createdAt,
      campaigns, reports: brandReports(a).filter((r) => !viaCampaign.has(r.id)),
    };
  }
  function slugify(str) {
    return (str || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  // ======================= TALENT =======================
  app.post('/api/talent/signup', (req, res) => {
    if (limited(req, 'signup', 8, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many sign-ups from this connection. Try again in an hour.' });
    const b = req.body || {};
    const name = clean(b.name, 120);
    const email = normEmail(b.email);
    const platform = PLATFORMS.includes(b.platform) ? b.platform : '';
    const handle = clean(b.handle, 200);
    const niche = clean(b.niche, 80);
    if (!name) return res.status(400).json({ error: 'Add your name.', field: 'name' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.', field: 'email' });
    const pwErr = checkPassword(b.password);
    if (pwErr) return res.status(400).json({ error: pwErr, field: 'password' });
    if (!handle) return res.status(400).json({ error: 'Add your handle or a link to your profile.', field: 'handle' });
    if (!b.agree) return res.status(400).json({ error: 'Please accept the Terms and Privacy Policy.', field: 'agree' });
    if (q.talentByEmail.get(email)) return res.status(409).json({ error: 'There\'s already an account with this email. Sign in instead.', field: 'email' });

    const info = db.prepare(`
      INSERT INTO talent_accounts (email, passwordHash, name, platform, handle, niche, status, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(email, bcrypt.hashSync(b.password, 12), name, platform, handle, niche, nowIso());
    const id = Number(info.lastInsertRowid);
    notifyStaff(`New talent sign-up: ${name}`, `${name} just created a Campus Creators ambassador account and is waiting for review.\n\nEmail: ${email}\nPlatform: ${platform || '—'}\nHandle / link: ${handle}\nNiche: ${niche || '—'}\n\nApprove or decline it in the Campaign Workspace under Creators and pages: ${req.protocol}://${req.get('host')}/staff`);
    res.json({ ok: true, token: startSession('talent', id), account: talentPublic(q.talentById.get(id)) });
  });

  // ======================= SIGN IN (talent + brand) =======================
  app.post('/api/portal/login', (req, res) => {
    if (limited(req, 'login', 12, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
    const kind = req.body && req.body.kind === 'brand' ? 'brand' : 'talent';
    const email = normEmail(req.body && req.body.email);
    const password = (req.body && typeof req.body.password === 'string') ? req.body.password : '';
    if (!email || !password) return res.status(400).json({ error: 'Enter your email and password.' });
    const account = byEmail(kind, email);
    const ok = bcrypt.compareSync(password, account ? account.passwordHash : DUMMY_HASH);
    if (!account || !ok) return res.status(401).json({ error: 'That email and password don\'t match.' });
    if (kind === 'brand' && !account.active) return res.status(403).json({ error: 'This brand login has been turned off. Contact your Campus Creators manager.' });
    const token = startSession(kind, account.id);
    res.json({ ok: true, token, account: kind === 'brand' ? brandPublic(byId(kind, account.id)) : talentPublic(byId(kind, account.id)) });
  });

  app.post('/api/portal/logout', (req, res) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    if (token) q.deleteSession.run(sha256(token));
    res.json({ ok: true });
  });

  // ======================= FORGOT / RESET PASSWORD =======================
  // Always answers the same way whether or not the email exists.
  app.post('/api/portal/forgot', async (req, res) => {
    if (limited(req, 'forgot', 5, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many requests. Try again in a few minutes.' });
    const kind = req.body && req.body.kind === 'brand' ? 'brand' : 'talent';
    const email = normEmail(req.body && req.body.email);
    const generic = { ok: true, message: 'If that email has an account, a reset link is on its way. It works for one hour.' };
    const account = email ? byEmail(kind, email) : null;
    if (!account || (kind === 'brand' && !account.active)) return res.json(generic);
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare(`DELETE FROM password_resets WHERE kind = ? AND accountId = ?`).run(kind, account.id);
    db.prepare(`INSERT INTO password_resets (tokenHash, kind, accountId, expiresAt) VALUES (?, ?, ?, ?)`).run(sha256(token), kind, account.id, Date.now() + RESET_TTL_MS);
    const link = `${req.protocol}://${req.get('host')}/reset-password?kind=${kind}&token=${token}`;
    if (sendEmail) {
      try {
        await sendEmail({
          to: account.email,
          subject: 'Reset your Campus Creators password',
          text: `Hi ${kind === 'brand' ? (account.contactName || account.brandName) : account.name},\n\nUse this link to choose a new password for your Campus Creators ${kind} account. It works for one hour:\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
        });
      } catch (e) {
        console.error('password reset email failed:', e.message);
      }
    } else {
      console.warn(`Password reset requested for ${kind} ${account.email}, but email isn't configured. Link: ${link}`);
    }
    res.json(generic);
  });

  // a password the brand picked is theirs alone: drop the one staff sent, it no longer works
  const forgetSent = db.prepare(`UPDATE brand_accounts SET sentPassword = '' WHERE id = ?`);
  app.post('/api/portal/reset', (req, res) => {
    if (limited(req, 'reset', 10, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    const token = clean(req.body && req.body.token, 200);
    const row = token ? db.prepare(`SELECT * FROM password_resets WHERE tokenHash = ?`).get(sha256(token)) : null;
    if (!row || row.expiresAt < Date.now()) return res.status(400).json({ error: 'This reset link has expired. Ask for a new one.' });
    const pwErr = checkPassword(req.body.password);
    if (pwErr) return res.status(400).json({ error: pwErr, field: 'password' });
    db.prepare(`UPDATE ${table(row.kind)} SET passwordHash = ?, passwordChangedAt = ? WHERE id = ?`).run(bcrypt.hashSync(req.body.password, 12), nowIso(), row.accountId);
    if (row.kind === 'brand') forgetSent.run(row.accountId);
    db.prepare(`DELETE FROM password_resets WHERE tokenHash = ?`).run(row.tokenHash);
    q.deleteAccountSessions.run(row.kind, row.accountId); // sign out everywhere
    res.json({ ok: true, kind: row.kind });
  });

  // ======================= SIGNED-IN: TALENT =======================
  app.get('/api/talent/me', requirePortal('talent'), (req, res) => res.json(talentPublic(req.account)));

  app.post('/api/talent/me', requirePortal('talent'), (req, res) => {
    const b = req.body || {};
    const name = clean(b.name, 120) || req.account.name;
    const platform = PLATFORMS.includes(b.platform) ? b.platform : req.account.platform;
    const handle = clean(b.handle, 200) || req.account.handle;
    const niche = typeof b.niche === 'string' ? clean(b.niche, 80) : req.account.niche;
    db.prepare(`UPDATE talent_accounts SET name = ?, platform = ?, handle = ?, niche = ? WHERE id = ?`).run(name, platform, handle, niche, req.account.id);
    res.json(talentPublic(q.talentById.get(req.account.id)));
  });

  // A creator joins a campaign that's open to all, or asks to join one that
  // takes requests: then nothing happens until staff approve them. Only
  // approved accounts, only while it's live. The team gets an email.
  // They're added like staff would add them: by roster profile once linked,
  // else by login.
  const asCreator = (a) => {
    const ros = a.talent_id ? roster.get(a.talent_id) : null;
    return { ref: ros ? 'r:' + ros.id : 'a:' + a.id, name: ros ? ros.name : a.name, submitted: 0, approved: 0, joinedAt: nowIso() };
  };
  const campaignJoin = db.prepare(`SELECT id, name, brandName, status, access, creators, joinRequests FROM workspace_campaigns WHERE id = ?`);
  const saveJoin = (id, creators, requests) => db.prepare(`UPDATE workspace_campaigns SET creators = ?, joinRequests = ?, updatedAt = ? WHERE id = ?`)
    .run(JSON.stringify(creators), JSON.stringify(requests), nowIso(), id);

  app.post('/api/talent/campaigns/:id/join', requirePortal('talent'), (req, res) => {
    if (limited(req, 'join', 30, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many tries in a row. Try again in a few minutes.' });
    const a = req.account;
    if (a.status !== 'approved') return res.status(403).json({ error: 'You can join campaigns once your account is approved.' });
    const c = campaignJoin.get(Number(req.params.id));
    if (!c || c.access === 'invite' || !LIVE_CAMPAIGN.includes(c.status)) return res.status(404).json({ error: 'This campaign isn\'t open to join anymore.' });
    const creators = jsonList(c.creators), requests = jsonList(c.joinRequests);
    const refs = talentRefs(a);
    const asked = requests.find((r) => r.accountId === a.id);
    if (asked && asked.state === 'declined') return res.status(403).json({ error: 'The team has already answered your request for this campaign.' });
    const staffUrl = `${req.protocol}://${req.get('host')}/staff#campaigns`;
    if (!creators.some((x) => refs.has(String(x.ref)))) {
      if (c.access === 'open') {
        creators.push(asCreator(a));
        saveJoin(c.id, creators, requests.filter((r) => r !== asked));
        notifyStaff(`${a.name} joined ${c.name}`, `${a.name} (${a.email}) joined the ${c.name} campaign for ${c.brandName}. It's open to all creators.\n\nSee who's on it in the Campaign Workspace under Campaigns: ${staffUrl}`);
      } else if (!asked) {
        requests.push({ accountId: a.id, name: a.name, at: nowIso(), state: 'pending' });
        saveJoin(c.id, creators, requests);
        notifyStaff(`${a.name} asked to join ${c.name}`, `${a.name} (${a.email}) asked to join the ${c.name} campaign for ${c.brandName}. They are not on it until you approve them.\n\nAnswer in the Campaign Workspace under Campaigns: ${staffUrl}`);
      }
    }
    res.json(talentPublic(q.talentById.get(a.id)));
  });

  // They change their mind before the team has answered.
  app.delete('/api/talent/campaigns/:id/join', requirePortal('talent'), (req, res) => {
    const c = campaignJoin.get(Number(req.params.id));
    if (c) saveJoin(c.id, jsonList(c.creators), jsonList(c.joinRequests).filter((r) => !(r.accountId === req.account.id && r.state === 'pending')));
    res.json(talentPublic(req.account));
  });

  // Staff answer a request. Body: { approve: true | false }. One they turned
  // down can still be approved later.
  app.post('/api/staff/campaigns/:id/requests/:accountId', requireAuth, (req, res) => {
    const c = campaignJoin.get(Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const creators = jsonList(c.creators), requests = jsonList(c.joinRequests);
    const r = requests.find((x) => x.accountId === Number(req.params.accountId));
    if (!r) return res.status(404).json({ error: 'That request is gone. They may have cancelled it.' });
    if (!(req.body || {}).approve) {
      Object.assign(r, { state: 'declined', decidedAt: nowIso(), by: req.session.username || '' });
      saveJoin(c.id, creators, requests);
      return res.json({ ok: true });
    }
    const a = q.talentById.get(r.accountId);
    if (!a || a.status !== 'approved') return res.status(400).json({ error: 'Their ambassador account isn\'t approved anymore.' });
    const refs = talentRefs(a);
    if (!creators.some((x) => refs.has(String(x.ref)))) creators.push({ ...asCreator(a), requestedAt: r.at });
    saveJoin(c.id, creators, requests.filter((x) => x !== r));
    if (sendEmail) {
      sendEmail({
        to: a.email,
        subject: `You're on the ${c.name} campaign`,
        text: `Hi ${a.name},\n\nThe Campus Creators team approved your request to join ${c.name} for ${c.brandName}. Read the brief and send your content here: ${req.protocol}://${req.get('host')}/account#campaign/${c.id}\n\nThe Campus Creators team`,
      }).catch((e) => console.error('join approval email failed:', e.message));
    }
    res.json({ ok: true });
  });

  // A creator without a profile asks the team to make one. The team gets
  // an email (at most once a day) and sees the request in the workspace.
  app.post('/api/talent/media-kit', requirePortal('talent'), (req, res) => {
    const a = req.account;
    if (a.status !== 'approved') return res.status(403).json({ error: 'You can ask for a profile once your account is approved.' });
    if (talentPublic(a).profile) return res.status(400).json({ error: 'You already have a profile.' });
    const last = Date.parse(a.mediaKitRequestedAt || '') || 0;
    if (Date.now() - last > 864e5) {
      db.prepare(`UPDATE talent_accounts SET mediaKitRequestedAt = ? WHERE id = ?`).run(nowIso(), a.id);
      notifyStaff(`${a.name} asked for an ambassador profile`, `${a.name} (${a.email}) asked the team to make their ambassador profile.\n\nPlatform: ${a.platform || '—'}\nHandle / link: ${a.handle || '—'}\nNiche: ${a.niche || '—'}\n\nOnce their roster profile is ready, link it to their login in the Campaign Workspace under Creators and pages: ${req.protocol}://${req.get('host')}/staff`);
    }
    res.json(talentPublic(q.talentById.get(a.id)));
  });

  // ---- uploads: a creator sends content for a live campaign they're on ----
  // 1. POST /api/talent/campaigns/:id/uploads { name, size, type, replaces }
  //    starts one: Drive opens a resumable upload in the creator's folder
  //    inside the campaign's folder (drive.js).
  // 2. PUT /api/talent/uploads/:uid?start=N with the next piece of the file
  //    (application/octet-stream, up to 8 MB each), until it's all there.
  // The last piece adds it to the campaign's submissions and counts it as
  // submitted (a new version of one the team asked changes on replaces that
  // one instead), and the team gets an email.
  const UPLOAD_EXT = /\.(mp4|mov|m4v|webm|avi|mkv|3gp|jpe?g|png|heic|heif|gif|webp|pdf)$/i;
  const fmtSize = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1048576))} MB`);
  // The campaign a creator is sending to: they must be on it and it must be
  // live. Answers the request itself (and returns null) when not.
  function submitTarget(req, res) {
    const c = db.prepare(`SELECT id, name, status, creators, submissions FROM workspace_campaigns WHERE id = ?`).get(Number(req.params.id));
    const refs = talentRefs(req.account);
    const me = c ? jsonList(c.creators).find((x) => refs.has(String(x.ref))) : null;
    if (!me) { res.status(404).json({ error: 'You\'re not on this campaign anymore.' }); return null; }
    if (!LIVE_CAMPAIGN.includes(c.status)) { res.status(400).json({ error: c.status === 'completed' ? 'This campaign is finished, so it doesn\'t take new content.' : 'This campaign hasn\'t started yet. You can send content once it\'s live.' }); return null; }
    return { c, me };
  }
  // A new version of one the team asked changes on replaces that one.
  function replacedId(c, me, id) {
    if (!id) return null;
    const old = jsonList(c.submissions).find((x) => x.id === String(id) && x.ref === me.ref);
    return old && old.state === 'changes' ? old.id : null;
  }
  // Adds a submission to a campaign and counts it (unless it replaces one).
  function recordSubmission(campaignId, ref, entry, replaces, creatorName) {
    const c = db.prepare(`SELECT id, name, brandName, creators, submissions FROM workspace_campaigns WHERE id = ?`).get(campaignId);
    if (!c) return null;
    const creators = jsonList(c.creators), subs = jsonList(c.submissions);
    const me = creators.find((x) => x.ref === ref);
    const old = replaces ? subs.find((x) => x.id === replaces && x.state === 'changes') : null;
    // the file of the version being replaced is not kept: only its record stays, so the conversation does
    const oldFile = old ? { key: old.fileKey || '', id: old.fileId || '' } : null;
    if (old) {
      old.state = 'replaced';
      if (oldFile.key || oldFile.id) { delete old.fileKey; delete old.fileId; delete old.storage; old.link = ''; old.fileRemovedAt = nowIso(); }
    } else if (me) me.submitted = Math.min((me.submitted || 0) + 1, 1000);
    const sub = { id: crypto.randomBytes(8).toString('hex'), ref, by: me ? me.name : creatorName, ...entry, at: nowIso(), state: 'submitted', note: '', replaces: old ? old.id : null };
    // a new version keeps the conversation of the one it replaces
    if (old) {
      sub.thread = threads.listOf(old).slice();
      threads.add(sub, { role: 'talent', by: sub.by, kind: 'version', text: entry.creatorNote || '', at: sub.at });
    }
    subs.push(sub);
    db.prepare(`UPDATE workspace_campaigns SET creators = ?, submissions = ?, updatedAt = ? WHERE id = ?`).run(JSON.stringify(creators), JSON.stringify(subs.slice(-500)), nowIso(), c.id);
    if (oldFile && oldFile.key) files.removeFile(oldFile.key);
    if (oldFile && oldFile.id) drive.trash(oldFile.id).catch((e) => console.error('could not remove the old version from Drive:', e.message));
    return { c, newVersion: !!old };
  }

  // A link instead of a file: the post itself, or a Drive / Dropbox / WeTransfer
  // link to the video. Works without Google Drive being connected.
  // POST /api/talent/campaigns/:id/links { url, note, replaces }
  app.post('/api/talent/campaigns/:id/links', requirePortal('talent'), (req, res) => {
    if (limited(req, 'upload', 60, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many submissions in a row. Try again in a little while.' });
    const t = submitTarget(req, res);
    if (!t) return;
    const b = req.body || {};
    let url = clean(b.url, 1000);
    if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
    let u = null;
    try { u = new URL(url); } catch (e) { /* not a link */ }
    if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return res.status(400).json({ error: 'Paste the link to your post or video.', field: 'url' });
    const note = clean(b.note, 500);
    const host = u.hostname.replace(/^(www|m|vm|vt)\./, '');
    const rec = recordSubmission(t.c.id, t.me.ref, { name: `Link · ${(host + u.pathname.replace(/\/$/, '')).slice(0, 48)}`, size: 0, mime: '', kind: 'link', link: u.toString(), creatorNote: note }, replacedId(t.c, t.me, b.replaces), req.account.name);
    notifyStaff(`${req.account.name} sent ${rec.newVersion ? 'a new link' : 'a link'} for ${rec.c.name}`, `${req.account.name} sent a link for the ${rec.c.name} campaign (${rec.c.brandName}):\n${u.toString()}${note ? `\n\nTheir note: ${note}` : ''}\n\nApprove it or ask for changes in the Campaign Workspace under Campaigns: ${req.protocol}://${req.get('host')}/staff`);
    res.json({ done: true, account: talentPublic(q.talentById.get(req.account.id)) });
  });

  app.post('/api/talent/campaigns/:id/uploads', requirePortal('talent'), async (req, res) => {
    if (limited(req, 'upload', 60, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many uploads in a row. Try again in a little while.' });
    const onDrive = drive.enabled();
    const MAX = onDrive ? drive.MAX_BYTES : files.MAX_BYTES;
    const t = submitTarget(req, res);
    if (!t) return;
    const { c, me } = t;
    const b = req.body || {};
    const name = clean(b.name, 200).replace(/[\\/]+/g, '-');
    const size = Number(b.size);
    const mime = clean(b.type, 100);
    if (!name || !Number.isInteger(size) || size <= 0) return res.status(400).json({ error: 'Choose a file to upload.' });
    if (size > MAX) return res.status(400).json({ error: `That file is ${fmtSize(size)}. The most you can upload at once is ${fmtSize(MAX)}.` });
    if (!/^(video|image)\//.test(mime) && mime !== 'application/pdf' && !UPLOAD_EXT.test(name)) return res.status(400).json({ error: 'Upload a video, photo or PDF.' });
    const replaces = replacedId(c, me, b.replaces);
    try {
      let session;
      if (onDrive) {
        const folder = await drive.creatorFolder(db, c.id, me.ref);
        if (!folder) return res.status(404).json({ error: 'You\'re not on this campaign anymore.' });
        session = await drive.startUpload({ name: `${nowIso().slice(0, 10)} ${name}`, mime: mime || 'application/octet-stream', size, parent: folder });
      } else {
        session = files.start({ campaignId: c.id, name, size });
      }
      const id = crypto.randomBytes(16).toString('hex');
      db.prepare(`INSERT INTO drive_uploads (id, accountId, campaignId, ref, session, name, size, mime, replaces, received, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`)
        .run(id, req.account.id, c.id, me.ref, session, name, size, mime, replaces, nowIso());
      res.json({ id, chunk: drive.CHUNK });
    } catch (e) {
      console.error('upload start failed:', e.message);
      if (e.code === 'FULL') return res.status(507).json({ error: 'We can\'t take big files right now. Send a link instead, or tell your Campus Creators manager.' });
      res.status(502).json({ error: onDrive ? 'We couldn\'t reach Google Drive. Try again in a minute.' : 'We couldn\'t save that file. Try again in a minute.' });
    }
  });

  app.put('/api/talent/uploads/:uid', requirePortal('talent'), express.raw({ type: 'application/octet-stream', limit: drive.CHUNK + 1024 }), async (req, res) => {
    const u = db.prepare(`SELECT * FROM drive_uploads WHERE id = ?`).get(String(req.params.uid));
    if (!u || u.accountId !== req.account.id) return res.status(404).json({ error: 'This upload has expired. Start it again.' });
    const start = Number(req.query.start);
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (start !== u.received) return res.status(409).json({ error: 'Out of step.', next: u.received });
    const last = start + buf.length === u.size;
    if (!buf.length || start + buf.length > u.size || (!last && buf.length % (256 * 1024) !== 0)) return res.status(400).json({ error: 'That part of the file isn\'t the right size. Start the upload again.' });
    const local = files.isLocal(u.session);
    let r;
    try {
      r = local ? files.piece(u.session, buf, start, u.size) : await drive.sendPiece(u.session, buf, start, u.size);
    } catch (e) {
      console.error('upload piece failed:', e.message, e.detail || '');
      if (e.status === 404 || e.status === 410) {
        db.prepare(`DELETE FROM drive_uploads WHERE id = ?`).run(u.id);
        return res.status(410).json({ error: 'This upload has expired. Start it again.' });
      }
      return res.status(502).json({ error: local ? 'The server didn\'t save that part.' : 'Google Drive didn\'t take that part.', next: u.received, retry: true });
    }
    if (!r.done) {
      db.prepare(`UPDATE drive_uploads SET received = ? WHERE id = ?`).run(r.next, u.id);
      return res.json({ done: false, next: r.next });
    }
    // all there: add it to the campaign
    db.prepare(`DELETE FROM drive_uploads WHERE id = ?`).run(u.id);
    const rec = recordSubmission(u.campaignId, u.ref, local
      ? { name: u.name, size: u.size, mime: u.mime, kind: 'file', storage: 'server', fileKey: r.file.key, link: '' }
      : { name: u.name, size: u.size, mime: u.mime, kind: 'file', fileId: r.file.id, link: r.file.webViewLink || `https://drive.google.com/file/d/${r.file.id}/view` }, u.replaces, req.account.name);
    if (!rec && local) files.removeFile(r.file.key);
    if (rec) notifyStaff(`${req.account.name} sent ${rec.newVersion ? 'a new version' : 'content'} for ${rec.c.name}`, `${req.account.name} uploaded ${u.name} (${fmtSize(u.size)}) for the ${rec.c.name} campaign (${rec.c.brandName}).\n\n${local ? 'Open the file from the campaign\'s Submissions section' : 'It\'s in the campaign\'s Google Drive folder'}. Approve it or ask for changes in the Campaign Workspace under Campaigns: ${req.protocol}://${req.get('host')}/staff`);
    res.json({ done: true, account: talentPublic(q.talentById.get(req.account.id)) });
  });

  // ---- opening an uploaded file: kept on the server, or in Google Drive ----
  // The page can't send its sign-in with a plain link or a video player, so
  // staff and brands ask for a link that works for 15 minutes, then open it
  // (GET). A file in Drive is streamed through the server with its own
  // Google sign-in, so nobody needs a Google account or access to the Drive.
  const FILE_SECRET = crypto.randomBytes(32);
  const fileSig = (cid, sid, exp) => crypto.createHmac('sha256', FILE_SECRET).update(`${cid}.${sid}.${exp}`).digest('hex');
  const findSub = (cid, sid) => {
    const c = db.prepare(`SELECT id, submissions FROM workspace_campaigns WHERE id = ?`).get(Number(cid));
    const sub = c ? jsonList(c.submissions).find((x) => x.id === String(sid)) : null;
    return sub && (sub.fileKey || sub.fileId) ? sub : null;
  };
  app.post('/api/staff/campaigns/:id/submissions/:sid/file-link', requireAuth, (req, res) => {
    const sub = findSub(req.params.id, req.params.sid);
    if (!sub) return res.status(404).json({ error: 'That file is no longer here.' });
    const exp = Date.now() + 15 * 60 * 1000;
    res.json({ url: `/api/submission-file/${Number(req.params.id)}/${encodeURIComponent(sub.id)}?exp=${exp}&sig=${fileSig(Number(req.params.id), sub.id, exp)}` });
  });
  app.get('/api/submission-file/:id/:sid', (req, res) => {
    const exp = Number(req.query.exp), sig = String(req.query.sig || '');
    const want = fileSig(Number(req.params.id), req.params.sid, exp);
    const ok = Number.isFinite(exp) && exp > Date.now() && sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
    if (!ok) return res.status(403).type('text/plain').send('This link has expired. Open the file again from the campaign.');
    const sub = findSub(req.params.id, req.params.sid);
    const headers = (type) => ({
      'Content-Type': type,
      'Content-Disposition': `${req.query.dl ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(sub.name).replace(/['()]/g, escape)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
      'Cache-Control': 'private, no-store',
    });
    if (sub && sub.fileId && !sub.fileKey) {
      return drive.download(sub.fileId, req.headers.range).then((up) => {
        res.status(up.status);
        res.set(headers(files.typeOf(sub.name)));
        res.set('Accept-Ranges', 'bytes');
        ['content-length', 'content-range'].forEach((h) => { if (up.headers.get(h)) res.set(h, up.headers.get(h)); });
        const body = Readable.fromWeb(up.body);
        res.on('close', () => body.destroy());
        body.on('error', () => res.destroy());
        body.pipe(res);
      }).catch((e) => {
        console.error('drive download failed:', e.message);
        if (!res.headersSent) res.status(502).type('text/plain').send('We couldn\'t get that file from Google Drive. Try again in a minute.');
      });
    }
    const file = sub && files.abs(sub.fileKey);
    if (!file) return res.status(404).type('text/plain').send('That file is no longer here.');
    res.set(headers(files.typeOf(sub.fileKey)));
    res.sendFile(file, (e) => { if (e && !res.headersSent) res.status(404).type('text/plain').send('That file is no longer here.'); });
  });

  // ======================= SIGNED-IN: BRAND =======================
  app.get('/api/brand/me', requirePortal('brand'), (req, res) => res.json(brandPublic(req.account)));

  // The brand approves a campaign, or asks for changes with a note. Each
  // answer is added to the campaign's brandReviews (the last one counts),
  // and the team gets an email.
  app.post('/api/brand/campaigns/:id/review', requirePortal('brand'), (req, res) => {
    if (limited(req, 'review', 30, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many answers in a row. Try again in a few minutes.' });
    const a = req.account;
    const id = Number(req.params.id);
    const c = campaignIdsOf(a).includes(id) ? db.prepare(`SELECT id, name, brandName, status, brandReviews FROM workspace_campaigns WHERE id = ?`).get(id) : null;
    if (!c) return res.status(404).json({ error: 'This campaign isn\'t shared with you anymore.' });
    if (c.status === 'completed') return res.status(400).json({ error: 'This campaign is finished, so there is nothing left to review.' });
    const b = req.body || {};
    if (!REVIEW_STATES.includes(b.state)) return res.status(400).json({ error: 'Choose Approve or Ask for changes.' });
    const note = clean(b.note, 1000);
    if (b.state === 'changes' && !note) return res.status(400).json({ error: 'Tell the team what to change.', field: 'note' });
    const by = a.contactName || a.brandName;
    const reviews = jsonList(c.brandReviews);
    reviews.push({ state: b.state, note, by, email: a.email, brandId: a.id, at: nowIso() });
    db.prepare(`UPDATE workspace_campaigns SET brandReviews = ? WHERE id = ?`).run(JSON.stringify(reviews.slice(-50)), c.id);
    notifyStaff(
      b.state === 'approved' ? `${a.brandName} approved ${c.name}` : `${a.brandName} asked for changes on ${c.name}`,
      `${by} (${a.email}) from ${a.brandName} ${b.state === 'approved' ? 'approved' : 'asked for changes on'} the ${c.name} campaign.${note ? `\n\nTheir note:\n${note}` : ''}\n\nOpen it in the Campaign Workspace under Campaigns: ${req.protocol}://${req.get('host')}/staff`,
    );
    res.json(brandPublic(q.brandById.get(a.id)));
  });

  // ---- client approval: stage 2, after the team's own review ----
  // Staff send a submission they approved to the brand logins on the campaign.
  // The brand approves it or asks for changes from their account; staff can
  // also record an answer the brand gave some other way, remind them, and
  // forward changes the brand asked for to the creator.
  // submission.client = { status: 'awaiting' | 'approved' | 'changes', sentAt, sentBy,
  //   viewedAt, remindedAt, reminders, decidedAt, decidedBy, brandId, note, forwardedAt }
  const SITE = (process.env.SITE_URL || 'https://campuscreators.ca').replace(/\/+$/, '');
  const REMIND_EVERY = 48 * 3600 * 1000, MAX_AUTO_REMINDERS = 5;
  const mail = (to, subject, text) => { if (sendEmail && to) sendEmail({ to, subject, text }).catch((e) => console.error('portal email failed:', e.message)); };
  const brandLogins = (campaignId) => db.prepare(`SELECT * FROM brand_accounts`).all().filter((b) => campaignIdsOf(b).includes(Number(campaignId)));
  const accountForRef = (ref) => {
    ref = String(ref || '');
    if (ref.startsWith('a:')) return q.talentById.get(Number(ref.slice(2)));
    if (ref.startsWith('r:')) return db.prepare(`SELECT * FROM talent_accounts WHERE talent_id = ?`).get(ref.slice(2));
    return null;
  };
  const firstOf = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';
  function mailBrands(c, subject, lines) {
    brandLogins(c.id).forEach((b) => mail(b.email, subject, `Hi ${firstOf(b.contactName || b.brandName)},\n\n${lines}\n\nSign in to review: ${SITE}/signin/brand\n\nCampus Creators`));
  }
  function mailCreator(ref, subject, lines) {
    const a = accountForRef(ref);
    if (a) mail(a.email, subject, `Hi ${firstOf(a.name)},\n\n${lines}\n\nSign in to your account: ${SITE}/signin/talent\n\nCampus Creators`);
  }
  const saveSubs = (c, subs, creators) => db.prepare(`UPDATE workspace_campaigns SET ${creators ? 'creators = ?, ' : ''}submissions = ?, updatedAt = ? WHERE id = ?`).run(...(creators ? [JSON.stringify(creators)] : []), JSON.stringify(subs), nowIso(), c.id);

  // The creator's approved count (and so their earnings) follows the brand's
  // approval, not the team's own internal one.
  function countApproval(creators, x, at) {
    const me = creators.find((y) => y.ref === x.ref);
    if (!me) return;
    me.approved = Math.min((me.approved || 0) + 1, 1000);
    me.submitted = Math.max(me.submitted || 0, me.approved);
    me.progressAt = at;
  }
  // The brand asked for changes: the creator gets them straight away, in the
  // submission's conversation, and can answer or send a new version.
  function sendChanges(c, x, { by, role, note, at }) {
    Object.assign(x, { state: 'changes', note, reviewedBy: by, reviewedAt: at, changesFrom: 'brand' });
    Object.assign(x.client, { forwardedAt: at, forwardedBy: 'automatic' });
    threads.add(x, { role, by, text: note, kind: 'changes', at });
    mailCreator(x.ref, `Changes asked on your content: ${c.name}`, `${c.brandName || 'The brand'} asked for changes on ${x.name} for the ${c.name} campaign:\n\n${note}\n\nReply, or send a new version, from your account.`);
  }

  app.post('/api/staff/campaigns/:id/submissions/:sid/client', requireAuth, (req, res) => {
    const c = db.prepare(`SELECT id, name, brandName, approver, creators, submissions FROM workspace_campaigns WHERE id = ?`).get(Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const subs = jsonList(c.submissions);
    const x = subs.find((y) => y.id === req.params.sid);
    if (!x || x.state === 'replaced') return res.status(404).json({ error: 'That submission is no longer on this campaign.' });
    const b = req.body || {};
    const by = req.session.username || '';
    const at = nowIso();
    const note = clean(b.note, 1000);
    const cl = x.client;
    const out = {};
    if (b.action === 'send') {
      if (x.state !== 'approved') return res.status(400).json({ error: 'Approve it in Internal reviews before sending it to the brand.' });
      if (cl) return res.status(400).json({ error: 'It was already sent to the brand.' });
      x.client = { status: 'awaiting', sentAt: at, sentBy: by, viewedAt: null, remindedAt: null, reminders: 0 };
      out.noLogin = !brandLogins(c.id).length;
      mailBrands(c, `Content ready for your review: ${c.name}`, `Campus Creators has new content ready for your review on the ${c.name} campaign: ${x.name}.\n\nApprove it, or ask for changes, from your account.`);
    } else if (!cl) {
      return res.status(400).json({ error: 'Send it to the brand first.' });
    } else if (b.action === 'remind') {
      if (cl.status !== 'awaiting') return res.status(400).json({ error: 'The brand already answered.' });
      cl.remindedAt = at; cl.reminders = (cl.reminders || 0) + 1;
      mailBrands(c, `Reminder: content waiting for your review: ${c.name}`, `${x.name} is still waiting for your review on the ${c.name} campaign. It takes a minute to approve it or ask for changes.`);
      out.noLogin = !brandLogins(c.id).length;
    } else if (b.action === 'approve' || b.action === 'changes') {
      if (cl.status !== 'awaiting') return res.status(400).json({ error: 'The brand already answered.' });
      if (b.action === 'changes' && !note) return res.status(400).json({ error: 'Add what the brand wants changed.', field: 'note' });
      const who = c.approver || c.brandName || 'The brand';
      Object.assign(cl, { status: b.action === 'approve' ? 'approved' : 'changes', decidedAt: at, decidedBy: `${who} (recorded by ${by})`, brandId: null, note: b.action === 'changes' ? note : '' });
      if (b.action === 'approve') {
        const creators = jsonList(c.creators);
        countApproval(creators, x, at);
        threads.add(x, { role: 'brand', by: who, kind: 'approved', at });
        mailCreator(x.ref, `Approved by the brand: ${c.name}`, `${c.brandName || 'The brand'} approved ${x.name} for the ${c.name} campaign. It is ready to post.`);
        saveSubs(c, subs, creators);
        return res.json({ ok: true });
      }
      sendChanges(c, x, { by: who, role: 'brand', note, at });
    } else if (b.action === 'forward') {
      if (cl.status !== 'changes' || cl.forwardedAt) return res.status(400).json({ error: 'There is nothing to forward.' });
      // changes the brand asked for before they went to the creator automatically
      sendChanges(c, x, { by: c.approver || c.brandName || 'The brand', role: 'brand', note: cl.note, at });
      cl.forwardedBy = by;
      saveSubs(c, subs);
      return res.json({ ok: true });
    } else return res.status(400).json({ error: 'Choose what to do.' });
    saveSubs(c, subs);
    res.json({ ok: true, ...out });
  });

  // reminders every 48 hours while a brand has not answered (up to 5)
  setInterval(() => {
    try {
      db.prepare(`SELECT id, name, brandName, submissions FROM workspace_campaigns WHERE submissions LIKE '%"awaiting"%'`).all().forEach((c) => {
        const subs = jsonList(c.submissions);
        let changed = false;
        subs.forEach((x) => {
          const cl = x.client;
          if (!cl || cl.status !== 'awaiting' || x.state === 'replaced' || (cl.reminders || 0) >= MAX_AUTO_REMINDERS) return;
          if (Date.now() - new Date(cl.remindedAt || cl.sentAt).getTime() < REMIND_EVERY) return;
          cl.remindedAt = nowIso(); cl.reminders = (cl.reminders || 0) + 1; changed = true;
          mailBrands(c, `Reminder: content waiting for your review: ${c.name}`, `${x.name} is still waiting for your review on the ${c.name} campaign. It takes a minute to approve it or ask for changes.`);
        });
        if (changed) db.prepare(`UPDATE workspace_campaigns SET submissions = ? WHERE id = ?`).run(JSON.stringify(subs), c.id);
      });
    } catch (e) { console.error('client reminders failed:', e.message); }
  }, 60 * 60 * 1000).unref();

  // The brand opens what was sent (this marks it as viewed) and answers it.
  function brandContent(req, res) {
    const id = Number(req.params.id);
    const c = campaignIdsOf(req.account).includes(id) ? db.prepare(`SELECT id, name, brandName, creators, submissions FROM workspace_campaigns WHERE id = ?`).get(id) : null;
    if (!c) { res.status(404).json({ error: 'This campaign isn\'t shared with you anymore.' }); return null; }
    const subs = jsonList(c.submissions);
    const x = subs.find((y) => y.id === req.params.sid && y.client && y.state !== 'replaced');
    if (!x) { res.status(404).json({ error: 'That content isn\'t here anymore.' }); return null; }
    return { c, subs, x };
  }
  app.post('/api/brand/campaigns/:id/content/:sid/view', requirePortal('brand'), (req, res) => {
    const t = brandContent(req, res);
    if (!t) return;
    if (!t.x.client.viewedAt) { t.x.client.viewedAt = nowIso(); t.x.client.viewedBy = req.account.contactName || req.account.brandName; saveSubs(t.c, t.subs); }
    const out = { name: t.x.name, kind: t.x.kind || 'file', link: t.x.kind === 'link' ? t.x.link : '', mime: t.x.mime || '', note: t.x.creatorNote || '' };
    if (t.x.fileKey || t.x.fileId) {
      const exp = Date.now() + 15 * 60 * 1000;
      out.url = `/api/submission-file/${t.c.id}/${encodeURIComponent(t.x.id)}?exp=${exp}&sig=${fileSig(t.c.id, t.x.id, exp)}`;
      out.type = files.typeOf(t.x.fileKey || t.x.name);
    }
    res.json(out);
  });
  app.post('/api/brand/campaigns/:id/content/:sid/review', requirePortal('brand'), (req, res) => {
    if (limited(req, 'review', 60, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many answers in a row. Try again in a few minutes.' });
    const t = brandContent(req, res);
    if (!t) return;
    const cl = t.x.client;
    if (cl.status !== 'awaiting') return res.status(400).json({ error: 'You already answered this one.' });
    const b = req.body || {};
    if (!REVIEW_STATES.includes(b.state)) return res.status(400).json({ error: 'Choose Approve or Ask for changes.' });
    const note = clean(b.note, 1000);
    if (b.state === 'changes' && !note) return res.status(400).json({ error: 'Tell the team what to change.', field: 'note' });
    const a = req.account, by = a.contactName || a.brandName;
    const at = nowIso();
    Object.assign(cl, { status: b.state, decidedAt: at, decidedBy: by, brandId: a.id, note: b.state === 'changes' ? note : '', viewedAt: cl.viewedAt || at });
    if (b.state === 'approved') {
      const creators = jsonList(t.c.creators);
      countApproval(creators, t.x, at);
      threads.add(t.x, { role: 'brand', by, kind: 'approved', at });
      saveSubs(t.c, t.subs, creators);
    } else {
      sendChanges(t.c, t.x, { by, role: 'brand', note, at });
      saveSubs(t.c, t.subs);
    }
    if (b.state === 'approved') mailCreator(t.x.ref, `Approved by the brand: ${t.c.name}`, `${a.brandName} approved ${t.x.name} for the ${t.c.name} campaign. It is ready to post.`);
    notifyStaff(
      b.state === 'approved' ? `${a.brandName} approved content for ${t.c.name}` : `${a.brandName} asked for changes on content for ${t.c.name}`,
      `${by} (${a.email}) from ${a.brandName} ${b.state === 'approved' ? 'approved' : 'asked for changes on'} ${t.x.name} for the ${t.c.name} campaign.${note ? `\n\nTheir note:\n${note}` : ''}\n\nOpen it in the Campaign Workspace under Client approvals: ${SITE}/staff`
    );
    res.json(brandPublic(q.brandById.get(a.id)));
  });

  // ---- the conversation on a submission (revisions) ----
  // Staff, the brand and the creator all write in the same thread, which is
  // kept with the submission (threads.js). Each message emails the others.
  //   POST /api/staff/campaigns/:id/submissions/:sid/messages
  //   POST /api/brand/campaigns/:id/content/:sid/messages
  //   POST /api/talent/campaigns/:id/submissions/:sid/messages     { text }
  function postMessage(req, res, c, subs, x, who) {
    const text = clean((req.body || {}).text, threads.MAX_TEXT);
    if (!text) return res.status(400).json({ error: 'Write a message first.', field: 'text' });
    if (x.state === 'replaced') return res.status(400).json({ error: 'They sent a newer version. Continue the conversation on that one.' });
    threads.add(x, { role: who.role, by: who.by, text });
    saveSubs(c, subs);
    const snippet = text.length > 300 ? `${text.slice(0, 297)}…` : text;
    if (who.role !== 'talent') mailCreator(x.ref, `New message on your content: ${c.name}`, `${who.role === 'brand' ? (c.brandName || 'The brand') : 'The Campus Creators team'} wrote on ${x.name} for the ${c.name} campaign:\n\n${snippet}\n\nReply from your account.`);
    if (who.role !== 'brand' && x.client) mailBrands(c, `New message on content: ${c.name}`, `${who.role === 'talent' ? x.by || 'The creator' : 'Campus Creators'} wrote on ${x.name} for the ${c.name} campaign:\n\n${snippet}`);
    if (who.role !== 'staff') notifyStaff(`New message on ${x.name} (${c.name})`, `${who.by} wrote on ${x.name} for the ${c.name} campaign:\n\n${snippet}\n\nReply in the Campaign Workspace: ${SITE}/staff`);
    res.json({ ok: true, thread: threads.view(x, who.role, { brandName: c.brandName, since: x.client && x.client.sentAt }) });
  }
  // The open conversation checks for replies every few seconds (GET, same paths).
  app.get('/api/staff/campaigns/:id/submissions/:sid/messages', requireAuth, (req, res) => {
    const c = db.prepare(`SELECT submissions FROM workspace_campaigns WHERE id = ?`).get(Number(req.params.id));
    const x = c ? jsonList(c.submissions).find((y) => y.id === req.params.sid) : null;
    if (!x) return res.status(404).json({ error: 'That submission is no longer on this campaign.' });
    res.json({ thread: threads.view(x, 'staff') });
  });
  app.get('/api/brand/campaigns/:id/content/:sid/messages', requirePortal('brand'), (req, res) => {
    const t = brandContent(req, res);
    if (t) res.json({ thread: threads.view(t.x, 'brand', { since: t.x.client.sentAt }) });
  });
  app.get('/api/talent/campaigns/:id/submissions/:sid/messages', requirePortal('talent'), (req, res) => {
    const c = db.prepare(`SELECT brandName, submissions FROM workspace_campaigns WHERE id = ?`).get(Number(req.params.id));
    const refs = talentRefs(req.account);
    const x = c ? jsonList(c.submissions).find((y) => y.id === req.params.sid && refs.has(String(y.ref))) : null;
    if (!x) return res.status(404).json({ error: 'That content isn\'t here anymore.' });
    res.json({ thread: threads.view(x, 'talent', { brandName: c.brandName }) });
  });
  app.post('/api/staff/campaigns/:id/submissions/:sid/messages', requireAuth, (req, res) => {
    const c = db.prepare(`SELECT id, name, brandName, submissions FROM workspace_campaigns WHERE id = ?`).get(Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const subs = jsonList(c.submissions);
    const x = subs.find((y) => y.id === req.params.sid);
    if (!x) return res.status(404).json({ error: 'That submission is no longer on this campaign.' });
    postMessage(req, res, c, subs, x, { role: 'staff', by: req.session.username || 'Staff' });
  });
  app.post('/api/brand/campaigns/:id/content/:sid/messages', requirePortal('brand'), (req, res) => {
    if (limited(req, 'message', 60, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many messages in a row. Try again in a few minutes.' });
    const t = brandContent(req, res);
    if (!t) return;
    const a = req.account;
    postMessage(req, res, t.c, t.subs, t.x, { role: 'brand', by: a.contactName || a.brandName });
  });
  app.post('/api/talent/campaigns/:id/submissions/:sid/messages', requirePortal('talent'), (req, res) => {
    if (limited(req, 'message', 60, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many messages in a row. Try again in a few minutes.' });
    const c = db.prepare(`SELECT id, name, brandName, submissions FROM workspace_campaigns WHERE id = ?`).get(Number(req.params.id));
    const refs = talentRefs(req.account);
    const subs = c ? jsonList(c.submissions) : [];
    const x = subs.find((y) => y.id === req.params.sid && refs.has(String(y.ref)));
    if (!x) return res.status(404).json({ error: 'That content isn\'t here anymore.' });
    postMessage(req, res, c, subs, x, { role: 'talent', by: x.by || req.account.name });
  });

  // One time, when this shipped: the creators' approved counts used to go up
  // when the team approved a submission internally. They now follow the
  // brand's approval, so take back what was counted for work the brand has
  // not approved yet.
  db.exec(`CREATE TABLE IF NOT EXISTS app_flags (name TEXT PRIMARY KEY, doneAt TEXT)`);
  if (!db.prepare(`SELECT 1 FROM app_flags WHERE name = 'approved-follows-brand'`).get()) {
    try {
      db.prepare(`SELECT id, creators, submissions FROM workspace_campaigns`).all().forEach((c) => {
        const creators = jsonList(c.creators), subs = jsonList(c.submissions);
        let changed = false;
        creators.forEach((me) => {
          const open = subs.filter((x) => x.ref === me.ref && x.state === 'approved' && !(x.client && x.client.status === 'approved')).length;
          if (open && me.approved) { me.approved = Math.max(0, me.approved - open); changed = true; }
        });
        if (changed) db.prepare(`UPDATE workspace_campaigns SET creators = ? WHERE id = ?`).run(JSON.stringify(creators), c.id);
      });
      db.prepare(`INSERT INTO app_flags (name, doneAt) VALUES ('approved-follows-brand', ?)`).run(nowIso());
    } catch (e) { console.error('approved-count migration failed:', e.message); }
  }

  // ======================= SIGNED-IN: BOTH =======================
  function changePassword(kind) {
    return (req, res) => {
      const { currentPassword, newPassword } = req.body || {};
      if (!bcrypt.compareSync(String(currentPassword || ''), req.account.passwordHash)) return res.status(401).json({ error: 'Your current password isn\'t right.', field: 'currentPassword' });
      const pwErr = checkPassword(newPassword);
      if (pwErr) return res.status(400).json({ error: pwErr, field: 'newPassword' });
      db.prepare(`UPDATE ${table(kind)} SET passwordHash = ?, passwordChangedAt = ? WHERE id = ?`).run(bcrypt.hashSync(newPassword, 12), nowIso(), req.account.id);
      if (kind === 'brand') forgetSent.run(req.account.id);
      // keep this device signed in, sign out every other one
      db.prepare(`DELETE FROM portal_sessions WHERE kind = ? AND accountId = ? AND tokenHash != ?`).run(kind, req.account.id, req.portalTokenHash);
      res.json({ ok: true });
    };
  }
  app.post('/api/talent/password', requirePortal('talent'), changePassword('talent'));
  app.post('/api/brand/password', requirePortal('brand'), changePassword('brand'));

  // ======================= ADMIN (staff only) =======================
  const tempPassword = () => crypto.randomBytes(9).toString('base64').replace(/[+/=]/g, '').slice(0, 12);

  // Everything the Campaign Workspace (staff.html) shows, in one request.
  app.get('/api/staff/workspace', requireAuth, (req, res) => {
    const talents = db.prepare(`SELECT id, email, name, platform, handle, niche, status, talent_id, createdAt, lastLoginAt, mediaKitRequestedAt FROM talent_accounts ORDER BY id DESC`).all();
    const brands = db.prepare(`SELECT id, email, contactName, brandName, reportIds, campaignIds, active, createdAt, lastLoginAt, sentPassword FROM brand_accounts ORDER BY brandName COLLATE NOCASE`).all()
      .map(({ sentPassword, ...b }) => ({ ...b, hasPassword: vault.open(sentPassword, b.id) !== null, reportIds: jsonList(b.reportIds), campaignIds: campaignIdsOf(b), active: !!b.active }));
    const reportRows = reports.list().map((r) => {
      const creators = r.creators || [];
      return {
        id: r.id, slug: r.slug, passcode: r.passcode, title: r.title, brandName: r.brandName, brandLogo: r.brandLogo,
        creators: creators.map((c) => c.name || '').filter(Boolean),
        postCount: creators.reduce((n, c) => n + ((c.posts || []).filter((p) => p.url).length), 0),
        createdAt: r.createdAt, updatedAt: r.updatedAt,
      };
    });
    const rosterRows = roster.all().map((t) => ({
      id: t.id, name: t.name, niche: t.niche || '', photo: t.photo || '', hidden: false, email: t.email || '', location: t.location || '', slug: slugify(t.name),
      socials: t.socials || [],
    }));
    const team = db.prepare(`SELECT username, createdAt FROM managers ORDER BY createdAt ASC`).all();
    res.json({ me: req.session.username, talents, brands, reports: reportRows, roster: rosterRows, team, messages: messageList(), driveEnabled: drive.enabled(), emailOn: !!sendEmail });
  });

  // A roster profile can be linked to one talent login at most.
  function checkRosterLink(talentId, exceptAccountId) {
    if (!talentId) return null;
    if (!roster.get(talentId)) return 'That roster profile no longer exists.';
    const other = db.prepare(`SELECT name FROM talent_accounts WHERE talent_id = ? AND id != ?`).get(talentId, exceptAccountId || 0);
    if (other) return `That profile is already linked to ${other.name}'s login.`;
    return null;
  }

  // Staff add a creator by hand: the login works right away (or waits for
  // review if they choose), with a one-time password staff pass on.
  app.post('/api/admin/talent-accounts', requireAuth, (req, res) => {
    const b = req.body || {};
    const name = clean(b.name, 120);
    const email = normEmail(b.email);
    const platform = PLATFORMS.includes(b.platform) ? b.platform : '';
    const handle = clean(b.handle, 200);
    const niche = clean(b.niche, 80);
    const status = b.status === 'pending' ? 'pending' : 'approved';
    const talentId = b.talent_id ? String(b.talent_id) : null;
    if (!name) return res.status(400).json({ error: 'Add their name.', field: 'name' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.', field: 'email' });
    if (q.talentByEmail.get(email)) return res.status(409).json({ error: 'There\'s already a talent login with this email.', field: 'email' });
    const linkErr = checkRosterLink(talentId);
    if (linkErr) return res.status(400).json({ error: linkErr, field: 'talent_id' });
    const password = tempPassword();
    const info = db.prepare(`
      INSERT INTO talent_accounts (email, passwordHash, name, platform, handle, niche, status, talent_id, createdAt, reviewedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(email, bcrypt.hashSync(password, 12), name, platform, handle, niche, status, talentId, nowIso(), status === 'approved' ? nowIso() : null);
    res.json({ ok: true, id: Number(info.lastInsertRowid), password });
  });

  app.post('/api/admin/talent-accounts/:id', requireAuth, (req, res) => {
    const a = q.talentById.get(req.params.id);
    if (!a) return res.status(404).json({ error: 'Account not found' });
    const b = req.body || {};
    const status = TALENT_STATUSES.includes(b.status) ? b.status : a.status;
    let talentId = a.talent_id;
    if ('talent_id' in b) {
      talentId = b.talent_id ? String(b.talent_id) : null;
      const linkErr = checkRosterLink(talentId, a.id);
      if (linkErr) return res.status(400).json({ error: linkErr, field: 'talent_id' });
    }
    const name = typeof b.name === 'string' ? (clean(b.name, 120) || a.name) : a.name;
    const platform = 'platform' in b ? (PLATFORMS.includes(b.platform) ? b.platform : '') : a.platform;
    const handle = typeof b.handle === 'string' ? clean(b.handle, 200) : a.handle;
    const niche = typeof b.niche === 'string' ? clean(b.niche, 80) : a.niche;
    let email = a.email;
    if (typeof b.email === 'string' && normEmail(b.email) !== a.email) {
      email = normEmail(b.email);
      if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.', field: 'email' });
      if (q.talentByEmail.get(email)) return res.status(409).json({ error: 'There\'s already a talent login with this email.', field: 'email' });
    }
    // reviewedAt: when the team approved or declined it (cleared if it's
    // put back to pending), for the creator's Activity page
    const reviewedAt = status === a.status ? (a.reviewedAt || null) : status === 'pending' ? null : nowIso();
    db.prepare(`UPDATE talent_accounts SET status = ?, reviewedAt = ?, talent_id = ?, name = ?, email = ?, platform = ?, handle = ?, niche = ? WHERE id = ?`)
      .run(status, reviewedAt, talentId, name, email, platform, handle, niche, a.id);
    let password;
    if (b.resetPassword) {
      password = tempPassword();
      db.prepare(`UPDATE talent_accounts SET passwordHash = ?, passwordChangedAt = ? WHERE id = ?`).run(bcrypt.hashSync(password, 12), nowIso(), a.id);
      q.deleteAccountSessions.run('talent', a.id);
    }
    if (status !== a.status && status === 'approved' && sendEmail) {
      sendEmail({
        to: email,
        subject: 'You\'re in: your Campus Creators ambassador account is approved',
        text: `Hi ${name},\n\nGood news: the Campus Creators team has approved your talent account. Sign in any time at ${req.protocol}://${req.get('host')}/signin/talent to see your account.\n\nThe Campus Creators team`,
      }).catch((e) => console.error('approval email failed:', e.message));
    }
    res.json({ ok: true, password });
  });

  app.delete('/api/admin/talent-accounts/:id', requireAuth, (req, res) => {
    q.deleteAccountSessions.run('talent', Number(req.params.id));
    db.prepare(`DELETE FROM talent_accounts WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });

  // campaignIds sent by staff, kept only if those campaigns exist (null when
  // none were sent, so an update keeps what the login already had)
  function pickCampaigns(raw) {
    if (!Array.isArray(raw)) return null;
    const ids = [...new Set(raw.map(Number).filter(Number.isInteger))];
    const known = db.prepare(`SELECT 1 FROM workspace_campaigns WHERE id = ?`);
    return ids.filter((id) => known.get(id));
  }

  const keepSent = (id, password) => {
    db.prepare(`UPDATE brand_accounts SET sentPassword = ? WHERE id = ?`).run(vault.seal(password, id), id);
    return vault.enabled;
  };
  // The password staff sent, to send it again. Asked for one login at a time, never part of a list.
  app.get('/api/admin/brand-accounts/:id/password', requireAuth, (req, res) => {
    const a = q.brandById.get(req.params.id);
    if (!a) return res.status(404).json({ error: 'Brand login not found' });
    const password = vault.open(a.sentPassword, a.id);
    if (password === null) return res.status(404).json({ error: 'There is no saved password for this brand. Use New password to make one.' });
    res.json({ password });
  });

  app.post('/api/admin/brand-accounts', requireAuth, (req, res) => {
    const b = req.body || {};
    const email = normEmail(b.email);
    const brandName = clean(b.brandName, 120);
    const contactName = clean(b.contactName, 120);
    if (!brandName) return res.status(400).json({ error: 'Add the brand name.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.' });
    if (q.brandByEmail.get(email)) return res.status(409).json({ error: 'A brand login with this email already exists.' });
    const password = b.password ? String(b.password) : tempPassword();
    const pwErr = checkPassword(password);
    if (pwErr) return res.status(400).json({ error: pwErr });
    const ids = Array.isArray(b.reportIds) ? b.reportIds.map(String) : [];
    const campaignIds = pickCampaigns(b.campaignIds) || [];
    const made = db.prepare(`INSERT INTO brand_accounts (email, passwordHash, contactName, brandName, reportIds, campaignIds, active, createdAt) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`)
      .run(email, bcrypt.hashSync(password, 12), contactName, brandName, JSON.stringify(ids), JSON.stringify(campaignIds), nowIso());
    res.json({ ok: true, password, saved: keepSent(Number(made.lastInsertRowid), password) });
  });

  app.post('/api/admin/brand-accounts/:id', requireAuth, (req, res) => {
    const a = q.brandById.get(req.params.id);
    if (!a) return res.status(404).json({ error: 'Brand login not found' });
    const b = req.body || {};
    const brandName = clean(b.brandName, 120) || a.brandName;
    const contactName = typeof b.contactName === 'string' ? clean(b.contactName, 120) : a.contactName;
    let email = a.email;
    if (b.email && normEmail(b.email) !== a.email) {
      email = normEmail(b.email);
      if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.' });
      if (q.brandByEmail.get(email)) return res.status(409).json({ error: 'A brand login with this email already exists.' });
    }
    const ids = Array.isArray(b.reportIds) ? b.reportIds.map(String) : jsonList(a.reportIds);
    const campaignIds = pickCampaigns(b.campaignIds) || campaignIdsOf(a);
    const active = 'active' in b ? (b.active ? 1 : 0) : a.active;
    db.prepare(`UPDATE brand_accounts SET email = ?, contactName = ?, brandName = ?, reportIds = ?, campaignIds = ?, active = ? WHERE id = ?`)
      .run(email, contactName, brandName, JSON.stringify(ids), JSON.stringify(campaignIds), active, a.id);
    if (!active) q.deleteAccountSessions.run('brand', a.id);
    let password, saved;
    if (b.resetPassword) {
      password = tempPassword();
      db.prepare(`UPDATE brand_accounts SET passwordHash = ?, passwordChangedAt = ? WHERE id = ?`).run(bcrypt.hashSync(password, 12), nowIso(), a.id);
      saved = keepSent(a.id, password);
      q.deleteAccountSessions.run('brand', a.id);
    }
    res.json({ ok: true, password, saved });
  });

  app.delete('/api/admin/brand-accounts/:id', requireAuth, (req, res) => {
    q.deleteAccountSessions.run('brand', Number(req.params.id));
    db.prepare(`DELETE FROM brand_accounts WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });
};
