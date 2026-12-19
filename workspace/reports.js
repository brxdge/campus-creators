// Brand reports in the Workspace. The reports themselves live in reports.json (the Brand Reports
// tab of /admin and the brand-facing /report/<link> page); this module shows them to the Workspace
// in the shape it expects, and handles "Add campaign report", "Passcode" and "Creators from reports".
const crypto = require('crypto');

module.exports = function reportsAdapter({ api }) {
  const media = (f) => (f ? '/media/' + f : '');
  const toBx = (r) => ({
    id: String(r.id), slug: r.slug, passcode: r.passcode, title: r.title || '', brandName: r.brand || '', brandLogo: media(r.logo),
    notes: r.notes || '', campaignId: r.campaign_id || null,
    creators: (r.creators || []).map((c, i) => ({ ...c, id: String(i), email: '', photo: media(c.photo), city: '' })),
    createdAt: r.created_at || '', updatedAt: r.updated_at || r.created_at || '',
  });
  const store = {
    list: () => (api ? api.list().map(toBx) : []),
    get: (id) => { const r = api && id != null ? api.get(id) : null; return r ? toBx(r) : null; },
  };

  function routes(router, { db, requireAuth, roster }) {
    const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const unavailable = (res) => res.status(503).json({ error: 'Brand reports are not available right now.' });

    // "Add a report": picks creators from the roster, makes the report, and gives the brand logins a way in
    router.post('/api/campaign-reports/add', requireAuth, (req, res) => {
      if (!api) return unavailable(res);
      const b = req.body || {};
      const title = text(b.title, 160), brandName = text(b.brandName, 120);
      if (!title) return res.status(400).json({ error: 'Add a campaign name.', field: 'title' });
      if (!brandName) return res.status(400).json({ error: 'Add the brand.', field: 'brandName' });
      let logo = text(b.brandLogo, 200).replace(/^\/media\//, '');
      if (!logo) { // no logo picked: reuse the one from this brand's latest report
        const prev = store.list().find((r) => r.brandLogo && norm(r.brandName) === norm(brandName));
        if (prev) logo = prev.brandLogo.replace(/^\/media\//, '');
      }
      const ids = [...new Set((Array.isArray(b.creatorIds) ? b.creatorIds : []).map(String))];
      const creators = ids.map((id) => roster.get(id)).filter(Boolean).map((t) => ({ type: 'creator', name: t.name, photo: '', profiles: [], posts: [] }));
      const entry = api.create({ title, brand: brandName, logo, notes: text(b.notes, 1000), creators }, null);
      const brandIds = [...new Set((Array.isArray(b.brandIds) ? b.brandIds : []).map(Number).filter(Number.isInteger))];
      brandIds.forEach((bid) => {
        const row = db.prepare(`SELECT id, reportIds FROM brand_accounts WHERE id = ?`).get(bid);
        if (!row) return;
        let list = []; try { list = JSON.parse(row.reportIds || '[]'); } catch (e) { /* start over */ }
        if (!list.includes(String(entry.id))) list.push(String(entry.id));
        db.prepare(`UPDATE brand_accounts SET reportIds = ? WHERE id = ?`).run(JSON.stringify(list), row.id);
      });
      res.json({ ok: true, id: String(entry.id), slug: entry.slug, passcode: entry.passcode });
    });

    router.post('/api/campaign-reports/:id/regenerate-passcode', requireAuth, (req, res) => {
      if (!api) return unavailable(res);
      const r = api.regenerate(req.params.id);
      if (!r) return res.status(404).json({ error: 'Report not found' });
      res.json({ passcode: r.passcode });
    });

    // People who are only in brand reports (never added to the roster): searchable, one click to make a profile
    router.get('/api/staff/report-creators', requireAuth, (req, res) => {
      const known = new Set(roster.all().map((t) => norm(t.name)));
      const seen = new Set(), out = [];
      store.list().forEach((r) => (r.creators || []).forEach((c) => {
        const name = norm(c.name);
        if (!name || known.has(name) || seen.has(name)) return;
        seen.add(name);
        const profiles = (c.profiles || []).filter((x) => x && (x.url || x.followers));
        out.push({
          reportId: r.id, creatorId: c.id, name: String(c.name).trim(), email: '', photo: c.photo || '', city: '', province: String(c.province || ''),
          platforms: profiles.map((x) => String(x.platform || '')).filter(Boolean), from: r.title || r.brandName || 'Untitled report',
          profiles: profiles.slice(0, 12).map((x) => ({ platform: String(x.platform || '').slice(0, 40), url: String(x.url || '').slice(0, 500), followers: String(x.followers || '').slice(0, 40) })),
        });
      }));
      res.json(out);
    });

    router.post('/api/staff/roster-from-report', requireAuth, (req, res) => {
      const b = req.body || {};
      const r = store.get(b.reportId);
      const c = r && (r.creators || []).find((x) => String(x.id) === String(b.creatorId));
      if (!c) return res.status(404).json({ error: 'That creator is no longer in the report.' });
      const existing = roster.all().find((t) => norm(t.name) === norm(c.name));
      if (existing) return res.json({ ok: true, id: existing.id, ref: 'r:' + existing.id, created: false });
      const made = roster.add({ name: c.name, focus: '', school: '' });
      if (!made) return res.status(500).json({ error: 'Could not add them to the roster. Try again.' });
      res.json({ ok: true, id: String(made.id), ref: 'r:' + made.id, created: true });
    });
  }

  return { store, routes };
};
