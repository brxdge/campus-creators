// ============================================================
// Brand Reports: private, passcode-protected, shareable pages for ONE brand.
// Each report lists the creators (and pages) that posted for that brand's
// campaign, their profile links and the specific posts. The admin builds a
// report, then sends the brand the link (/report/<slug>) and the passcode.
// No login is needed on the brand's end.
//
// Stored as reports.json in the same data folder as roster.json / cases.json
// (on Railway: the /data volume). Images (brand logo, creator photos, post
// thumbnails) are uploaded through /api/admin/upload-image and live in the
// normal uploads folder; reports only keep the file name.
// ============================================================
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MEDIA_NAME = /^[a-f0-9]{20}\.(jpg|png|webp)$/;
const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Twitch', 'Facebook', 'X', 'Snapchat', 'LinkedIn', 'Website', 'Other'];
const WINDOW = 15 * 60 * 1000;
const MAX_TRIES = 8;

module.exports = function reports(opts = {}) {
  const router = express.Router();
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
  const file = path.join(dataDir, 'reports.json');
  const requireAdmin = opts.requireAdmin;
  const secret = String(opts.secret || crypto.randomBytes(32).toString('hex'));
  if (typeof requireAdmin !== 'function') throw new Error('reports: requireAdmin middleware is required');

  fs.mkdirSync(dataDir, { recursive: true });

  // Stored as { nextId, items }. nextId only goes up so ids are never reused.
  function readStore() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const items = Array.isArray(raw.items) ? raw.items : [];
      const maxId = items.reduce((m, r) => Math.max(m, r.id), 0);
      return { nextId: Math.max(raw.nextId || 0, maxId + 1), items };
    } catch (e) {
      return { nextId: 1, items: [] };
    }
  }
  function writeStore(store) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
    fs.renameSync(tmp, file);
  }

  // ---- cleaning: everything that comes from the admin form is trimmed,
  // length-capped and shape-checked before it is stored ----
  const s = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const img = (v) => { v = s(v, 60); return MEDIA_NAME.test(v) ? v : ''; };
  const url = (v) => {
    v = s(v, 500);
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; }
  };
  const platform = (v) => { v = s(v, 20); return PLATFORMS.includes(v) ? v : 'Other'; };
  const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

  function cleanCreator(c) {
    c = c || {};
    return {
      type: c.type === 'page' ? 'page' : 'creator',
      name: s(c.name, 80),
      photo: img(c.photo),
      province: s(c.province, 40),
      rates: list(c.rates, 12).map((r) => ({ label: s(r && r.label, 60), amount: s(r && r.amount, 30) })).filter((r) => r.label || r.amount),
      deliverables: list(c.deliverables, 12).map((d) => ({ label: s(d && d.label, 60), count: s(d && d.count, 10) })).filter((d) => d.label),
      profiles: list(c.profiles, 10).map((p) => ({
        platform: platform(p && p.platform), url: url(p && p.url), followers: s(p && p.followers, 20),
      })).filter((p) => p.url),
      posts: list(c.posts, 40).map((p) => ({
        platform: platform(p && p.platform), url: url(p && p.url), label: s(p && p.label, 80), thumb: img(p && p.thumb),
      })).filter((p) => p.url),
    };
  }
  function clean(body) {
    body = body || {};
    return {
      title: s(body.title, 100),
      brand: s(body.brand, 80),
      logo: img(body.logo),
      notes: s(body.notes, 1000),
      creators: list(body.creators, 300).map(cleanCreator).filter((c) => c.name),
    };
  }
  const newPasscode = () => crypto.randomBytes(4).toString('hex');   // 8 chars, easy to read out

  const json = express.json({ limit: '2mb' });

  // ---- admin ----
  router.get('/api/admin/reports', requireAdmin, (req, res) => {
    res.json({ reports: readStore().items });
  });

  router.post('/api/admin/reports', requireAdmin, json, (req, res) => {
    const data = clean(req.body);
    if (!data.title) return res.status(400).json({ error: 'Report title is required.' });
    if (!data.brand) return res.status(400).json({ error: 'Brand name is required.' });
    const store = readStore();
    const entry = Object.assign({
      id: store.nextId,
      slug: crypto.randomBytes(12).toString('hex'),       // unguessable link
      passcode: s(req.body && req.body.passcode, 60) || newPasscode(),
      created_at: new Date().toISOString(),
    }, data);
    store.nextId += 1;
    store.items.unshift(entry);
    writeStore(store);
    res.json({ ok: true, report: entry });
  });

  router.put('/api/admin/reports/:id', requireAdmin, json, (req, res) => {
    const store = readStore();
    const r = store.items.find((x) => x.id === Number(req.params.id));
    if (!r) return res.status(404).json({ error: 'Not found.' });
    const data = clean(req.body);
    if (!data.title) return res.status(400).json({ error: 'Report title is required.' });
    if (!data.brand) return res.status(400).json({ error: 'Brand name is required.' });
    Object.assign(r, data);
    const pass = s(req.body && req.body.passcode, 60);
    if (pass) r.passcode = pass;
    r.updated_at = new Date().toISOString();
    writeStore(store);
    res.json({ ok: true, report: r });
  });

  router.delete('/api/admin/reports/:id', requireAdmin, (req, res) => {
    const store = readStore();
    const next = store.items.filter((x) => x.id !== Number(req.params.id));
    if (next.length === store.items.length) return res.status(404).json({ error: 'Not found.' });
    store.items = next;
    writeStore(store);
    res.json({ ok: true });
  });

  // ---- public: the brand's view ----
  // The unlock cookie is an HMAC of slug + passcode, so changing a report's
  // passcode (or deleting it) instantly locks everyone who had it open.
  const cookieName = (slug) => 'ccr_' + slug.slice(0, 12);
  const token = (r) => crypto.createHmac('sha256', secret).update('report:' + r.slug + ':' + r.passcode).digest('hex');
  const eq = (a, b) => {
    const x = crypto.createHash('sha256').update(String(a)).digest();
    const y = crypto.createHash('sha256').update(String(b)).digest();
    return crypto.timingSafeEqual(x, y);
  };
  const find = (slug) => (/^[a-f0-9]{24}$/.test(slug) ? readStore().items.find((r) => r.slug === slug) : null);
  const unlocked = (req, r) => { const c = req.cookies && req.cookies[cookieName(r.slug)]; return !!c && eq(c, token(r)); };

  const tries = new Map();                       // ip|slug -> [timestamps]
  setInterval(() => { const now = Date.now(); for (const [k, v] of tries) if (!v.some((t) => now - t < WINDOW)) tries.delete(k); }, 60 * 1000).unref();

  // The page itself is the same for everyone; the data only comes after unlocking.
  router.get('/report/:slug', (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
    res.sendFile(path.join(__dirname, 'public', 'report.html'));
  });

  router.get('/api/report/:slug', (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    const r = find(req.params.slug);
    if (!r) return res.status(404).json({ error: 'This report link isn’t valid.' });
    if (!unlocked(req, r)) return res.status(401).json({ locked: true, brand: r.brand, logo: r.logo });
    const { passcode, id, campaign_id, ...pub } = r;   // never send the passcode (or internal ids) back
    res.json({ report: pub });
  });

  router.post('/api/report/:slug/unlock', json, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = find(req.params.slug);
    if (!r) return res.status(404).json({ error: 'This report link isn’t valid.' });
    const key = req.ip + '|' + r.slug;
    const now = Date.now();
    const recent = (tries.get(key) || []).filter((t) => now - t < WINDOW);
    if (recent.length >= MAX_TRIES) return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
    if (!eq(s(req.body && req.body.passcode, 60), r.passcode)) {
      recent.push(now);
      tries.set(key, recent);
      return res.status(401).json({ error: 'That passcode isn’t right.' });
    }
    tries.delete(key);
    res.cookie(cookieName(r.slug), token(r), {
      httpOnly: true, sameSite: 'strict', secure: !!opts.secure, path: '/', maxAge: 1000 * 60 * 60 * 24 * 7,
    });
    res.json({ ok: true });
  });

  // Used by the Workspace to build a report from a campaign. Goes through the same
  // cleaning as the admin form, so nothing unchecked can be stored.
  router.api = {
    list: () => readStore().items,
    get: (id) => readStore().items.find((x) => x.id === Number(id)) || null,
    create(body, campaignId) {
      const data = clean(body);
      const store = readStore();
      const entry = Object.assign({
        id: store.nextId, slug: crypto.randomBytes(12).toString('hex'), passcode: newPasscode(),
        created_at: new Date().toISOString(), campaign_id: Number(campaignId) || null,
      }, data);
      store.nextId += 1;
      store.items.unshift(entry);
      writeStore(store);
      return entry;
    },
    // add creators and posts that aren't in the report yet; never removes or overwrites anything typed by hand
    merge(id, body) {
      const store = readStore();
      const r = store.items.find((x) => x.id === Number(id));
      if (!r) return null;
      const incoming = clean(body).creators;
      let addedCreators = 0, addedPosts = 0;
      for (const c of incoming) {
        const have = r.creators.find((x) => x.name.toLowerCase() === c.name.toLowerCase());
        if (!have) { r.creators.push(c); addedCreators++; addedPosts += c.posts.length; continue; }
        for (const p of c.posts) if (!have.posts.some((x) => x.url === p.url)) { have.posts.push(p); addedPosts++; }
        if (!have.profiles.length && c.profiles.length) have.profiles = c.profiles;
      }
      r.updated_at = new Date().toISOString();
      writeStore(store);
      return { report: r, addedCreators, addedPosts };
    },
    regenerate(id) {
      const store = readStore();
      const r = store.items.find((x) => x.id === Number(id));
      if (!r) return null;
      r.passcode = newPasscode();
      r.updated_at = new Date().toISOString();
      writeStore(store);
      return r;
    },
    setCampaign(id, campaignId) {
      const store = readStore();
      const r = store.items.find((x) => x.id === Number(id));
      if (!r) return null;
      r.campaign_id = Number(campaignId) || null;
      writeStore(store);
      return r;
    },
  };
  return router;
};
