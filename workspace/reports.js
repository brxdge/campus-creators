// ============================================================
// Reports: how campaigns and ambassadors are performing, a report for one
// ambassador, and brand reports built from a campaign.
//
// "Performance" here is what the Workspace itself knows: who is on which
// campaign, what they uploaded, what got approved and how fast. There are no
// earnings anywhere in these reports: campaigns can be paid as a total rate.
// ============================================================
module.exports = function reports(ctx) {
  const { router, h, bad, line, idOf, staff, reportsApi } = ctx;

  const dateOk = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
  const hours = (a, b) => (a && b ? (new Date(b) - new Date(a)) / 36e5 : null);
  const avg = (list) => { const l = list.filter((n) => n != null && n >= 0); return l.length ? l.reduce((s, n) => s + n, 0) / l.length : null; };
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);

  // campaigns that match the brand / campaign filters
  function scopedCampaigns(q) {
    const where = [], p = [];
    if (Number(q.brand) > 0) { where.push('ca.brand_id = ?'); p.push(Number(q.brand)); }
    if (Number(q.campaign) > 0) { where.push('ca.id = ?'); p.push(Number(q.campaign)); }
    return h.all(`SELECT ca.id, ca.name, ca.status, ca.start_date, ca.end_date, ca.total_rate, b.name AS brand FROM campaigns ca JOIN brands b ON b.id = ca.brand_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ca.created_at DESC`, ...p);
  }

  // one row per content item with the numbers a report needs
  function contentStats(campaignIds, from, to) {
    if (!campaignIds.length) return [];
    const marks = campaignIds.map(() => '?').join(',');
    const where = [`ct.campaign_id IN (${marks})`], p = campaignIds.slice();
    if (from) { where.push('substr(ct.created_at, 1, 10) >= ?'); p.push(from); }
    if (to) { where.push('substr(ct.created_at, 1, 10) <= ?'); p.push(to); }
    return h.all(`SELECT ct.id, ct.campaign_id, ct.creator_id, ct.status, ct.platform, ct.post_url, ct.created_at,
        (SELECT MAX(version) FROM content_files f WHERE f.content_id = ct.id) AS versions,
        (SELECT MIN(created_at) FROM content_feedback fb WHERE fb.content_id = ct.id AND fb.action = 'submitted') AS first_submitted,
        (SELECT MAX(created_at) FROM content_feedback fb WHERE fb.content_id = ct.id AND fb.action = 'client_approved') AS approved_at,
        (SELECT COUNT(*) FROM content_feedback fb WHERE fb.content_id = ct.id AND fb.action IN ('changes','client_changes')) AS sent_back
      FROM content ct WHERE ${where.join(' AND ')}`, ...p);
  }
  const count = (items, status) => items.filter((i) => i.status === status).length;

  // ---- performance ----------------------------------------------------------------
  router.get('/api/ws/reports/performance', staff, (req, res) => {
    const from = dateOk(req.query.from), to = dateOk(req.query.to);
    const camps = scopedCampaigns(req.query);
    const items = contentStats(camps.map((c) => c.id), from, to);
    const marks = camps.map(() => '?').join(',');
    const roster = camps.length ? h.all(`SELECT x.campaign_id, cr.id, cr.name, cr.school, cr.status FROM campaign_creators x JOIN creators cr ON cr.id = x.creator_id WHERE x.campaign_id IN (${marks})`, ...camps.map((c) => c.id)) : [];

    const tally = (list) => ({
      submitted: list.length, approved: count(list, 'approved'), withClient: count(list, 'with_client'),
      inReview: count(list, 'submitted'), changes: count(list, 'changes_requested'),
      sentBack: list.filter((i) => i.sent_back > 0).length,
    });
    const campaigns = camps.map((c) => {
      const mine = items.filter((i) => i.campaign_id === c.id);
      const t = tally(mine);
      return Object.assign({ id: c.id, name: c.name, brand: c.brand, status: c.status, start_date: c.start_date, end_date: c.end_date,
        creators: roster.filter((r) => r.campaign_id === c.id).length,
        posted: mine.filter((i) => i.post_url).length, firstPassRate: pct(t.submitted - t.sentBack, t.submitted) }, t);
    });

    const people = new Map();
    for (const r of roster) if (!people.has(r.id)) people.set(r.id, { id: r.id, name: r.name, school: r.school, campaigns: new Set(), items: [] });
    for (const r of roster) people.get(r.id).campaigns.add(r.campaign_id);
    for (const i of items) { const p = people.get(i.creator_id); if (p) p.items.push(i); }
    const creators = [...people.values()].map((p) => {
      const t = tally(p.items);
      return Object.assign({ id: p.id, name: p.name, school: p.school, campaigns: p.campaigns.size, firstPassRate: pct(t.submitted - t.sentBack, t.submitted) }, t);
    }).sort((a, b) => b.approved - a.approved || b.submitted - a.submitted || a.name.localeCompare(b.name));

    const bySchool = new Map();
    for (const c of creators) {
      const key = (c.school || 'No school').trim();
      const s = bySchool.get(key) || { school: key, creators: 0, submitted: 0, approved: 0 };
      s.creators++; s.submitted += c.submitted; s.approved += c.approved; bySchool.set(key, s);
    }

    const all = tally(items);
    res.json({
      filters: { from, to },
      totals: Object.assign({
        campaigns: camps.length, activeCampaigns: camps.filter((c) => c.status === 'active').length, completedCampaigns: camps.filter((c) => c.status === 'completed').length,
        creators: people.size, schools: bySchool.size,
        approvalRate: pct(all.approved, all.submitted),
        firstPassRate: pct(all.submitted - all.sentBack, all.submitted),
        avgHoursToApproval: avg(items.filter((i) => i.status === 'approved').map((i) => hours(i.first_submitted, i.approved_at))),
        posted: items.filter((i) => i.post_url).length,
      }, all),
      campaigns,
      creators,
      schools: [...bySchool.values()].sort((a, b) => b.approved - a.approved || b.creators - a.creators),
    });
  });

  // ---- one ambassador ---------------------------------------------------------------
  router.get('/api/ws/reports/creator/:id', staff, (req, res) => {
    const id = idOf(req);
    const cr = h.get('SELECT id, name, email, school, program, city, province, instagram, tiktok, youtube, followers, focus, status, created_at FROM creators WHERE id = ?', id);
    if (!cr) return bad(res, 'Creator not found.', 404);
    const from = dateOk(req.query.from), to = dateOk(req.query.to);
    const camps = h.all(`SELECT ca.id, ca.name, ca.status, ca.start_date, ca.end_date, b.name AS brand FROM campaign_creators x
      JOIN campaigns ca ON ca.id = x.campaign_id JOIN brands b ON b.id = ca.brand_id WHERE x.creator_id = ? ORDER BY ca.start_date DESC, ca.id DESC`, id);
    const items = contentStats(camps.map((c) => c.id), from, to).filter((i) => i.creator_id === id);
    const campaigns = camps.map((c) => {
      const mine = items.filter((i) => i.campaign_id === c.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
      return Object.assign({}, c, {
        submitted: mine.length, approved: count(mine, 'approved'), pending: mine.length - count(mine, 'approved'),
        items: mine.map((i) => ({ id: i.id, platform: i.platform, status: i.status, versions: i.versions || 1, createdAt: i.created_at, approvedAt: i.approved_at || '', postUrl: i.post_url || '' })),
      });
    });
    const approved = items.filter((i) => i.status === 'approved');
    res.json({
      creator: cr, filters: { from, to },
      totals: {
        campaigns: camps.length, submitted: items.length, approved: approved.length, withClient: count(items, 'with_client'), inReview: count(items, 'submitted'), changes: count(items, 'changes_requested'),
        firstPassRate: pct(items.length - items.filter((i) => i.sent_back > 0).length, items.length),
        avgHoursToApproval: avg(approved.map((i) => hours(i.first_submitted, i.approved_at))), posted: items.filter((i) => i.post_url).length,
      },
      campaigns,
    });
  });

  // ---- brand reports, campaign first --------------------------------------------------
  const PLATFORM_URL = { instagram: (h2) => 'https://instagram.com/' + h2, tiktok: (h2) => 'https://tiktok.com/@' + h2, youtube: (h2) => 'https://youtube.com/@' + h2 };
  const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n || ''));

  // the report body for a campaign: every ambassador with brand-approved content, and the live links they added
  function draftFor(campaignId) {
    const camp = h.get('SELECT ca.id, ca.name, b.name AS brand FROM campaigns ca JOIN brands b ON b.id = ca.brand_id WHERE ca.id = ?', campaignId);
    if (!camp) return null;
    const rows = h.all(`SELECT ct.id, ct.platform, ct.caption, ct.post_url, cr.id AS creator_id, cr.name, cr.province, cr.instagram, cr.tiktok, cr.youtube, cr.followers
      FROM content ct JOIN creators cr ON cr.id = ct.creator_id WHERE ct.campaign_id = ? AND ct.status = 'approved' ORDER BY cr.name COLLATE NOCASE, ct.created_at`, campaignId);
    const byCreator = new Map();
    let missingLinks = 0;
    for (const r of rows) {
      let c = byCreator.get(r.creator_id);
      if (!c) {
        const profiles = ['instagram', 'tiktok', 'youtube'].filter((k) => r[k]).map((k, i) => ({
          platform: k === 'instagram' ? 'Instagram' : k === 'tiktok' ? 'TikTok' : 'YouTube', url: PLATFORM_URL[k](r[k]), followers: i === 0 && r.followers ? compact(r.followers) : '' }));
        c = { type: 'creator', name: r.name, province: r.province, profiles, posts: [], rates: [], deliverables: [] };
        byCreator.set(r.creator_id, c);
      }
      if (r.post_url) c.posts.push({ platform: r.platform, url: r.post_url, label: r.caption.replace(/\s+/g, ' ').slice(0, 60) });
      else missingLinks++;
    }
    return { camp, body: { title: `${camp.name}: ${camp.brand}`, brand: camp.brand, notes: '', creators: [...byCreator.values()] }, missingLinks };
  }

  const unavailable = (res) => bad(res, 'Brand reports aren’t available right now.', 503);
  const campaignOf = (campaignId) => (campaignId ? h.get('SELECT id, name FROM campaigns WHERE id = ?', campaignId) : null);
  const summary = (r) => {
    const camp = campaignOf(r.campaign_id);
    return { id: r.id, title: r.title, brand: r.brand, slug: r.slug, passcode: r.passcode, createdAt: r.created_at, updatedAt: r.updated_at || '',
      creators: r.creators.length, posts: r.creators.reduce((n, c) => n + c.posts.length, 0), campaignId: camp ? camp.id : null, campaign: camp ? camp.name : '' };
  };

  router.get('/api/ws/brand-reports', staff, (req, res) => {
    if (!reportsApi) return unavailable(res);
    res.json({ reports: reportsApi.list().map(summary) });
  });

  router.post('/api/ws/campaigns/:id/brand-report', staff, (req, res) => {
    if (!reportsApi) return unavailable(res);
    const id = idOf(req);
    const d = draftFor(id);
    if (!d) return bad(res, 'Campaign not found.', 404);
    const existing = reportsApi.list().find((r) => r.campaign_id === id);
    if (existing) return bad(res, 'This campaign already has a brand report. Update it instead.', 409);
    const r = reportsApi.create(d.body, id);
    h.log(`${ctx.who(req)} created a brand report for ${d.camp.name}`, ctx.who(req));
    res.json({ ok: true, report: summary(r), missingLinks: d.missingLinks, empty: !d.body.creators.length });
  });

  router.post('/api/ws/brand-reports/:id/sync', staff, (req, res) => {
    if (!reportsApi) return unavailable(res);
    const r = reportsApi.get(idOf(req));
    if (!r) return bad(res, 'Report not found.', 404);
    if (!r.campaign_id) return bad(res, 'Link this report to a campaign first.', 409);
    const d = draftFor(r.campaign_id);
    if (!d) return bad(res, 'The linked campaign no longer exists.', 409);
    const out = reportsApi.merge(r.id, d.body);
    res.json({ ok: true, addedCreators: out.addedCreators, addedPosts: out.addedPosts, missingLinks: d.missingLinks });
  });

  router.patch('/api/ws/brand-reports/:id', staff, (req, res) => {
    if (!reportsApi) return unavailable(res);
    const cid = Number((req.body || {}).campaignId) || null;
    if (cid && !h.get('SELECT id FROM campaigns WHERE id = ?', cid)) return bad(res, 'Campaign not found.', 404);
    const r = reportsApi.setCampaign(idOf(req), cid);
    if (!r) return bad(res, 'Report not found.', 404);
    res.json({ ok: true });
  });

  // used by the campaign page
  return { reportFor: (campaignId) => { if (!reportsApi) return null; const r = reportsApi.list().find((x) => x.campaign_id === campaignId); return r ? summary(r) : null; } };
};
