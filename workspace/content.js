// ============================================================
// Content: creators upload posts for a campaign, staff review them against a
// checklist, then the brand approves them. Every re-upload is a new version
// of the same item, and every step is recorded in a feedback history.
//
//   submitted ──staff approves──▶ with_client ──brand approves──▶ approved
//       ▲  └──staff asks for changes──┐   └──brand asks for changes──┐
//       └──────────creator resubmits──┴─────── changes_requested ◀────┘
// ============================================================
const express = require('express');
const fileStore = require('./files');

const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Snapchat', 'Facebook', 'X', 'Other'];
const CHECKLIST = [
  ['on_brief', 'Matches the brief and deliverables'],
  ['disclosure', 'Brand tags, hashtags and the #ad disclosure are right'],
  ['quality', 'Image and video quality is good'],
  ['caption', 'Caption has no errors or off-limits claims'],
];

module.exports = function content(ctx) {
  const { router, h, bad, line, str, idOf, who, staff, signedIn, dataDir } = ctx;
  const notify = ctx.notify || (() => {});
  const store = fileStore(dataDir, Number(process.env.CONTENT_MAX_MB || 150));
  const json = express.json({ limit: '20kb' });

  const BASE = `SELECT ct.*, cr.name AS creator_name, cr.school AS creator_school, cr.user_id AS creator_user,
      ca.name AS campaign_name, ca.brand_id, ca.status AS campaign_status, b.name AS brand,
      (SELECT MAX(version) FROM content_files f WHERE f.content_id = ct.id) AS version
    FROM content ct JOIN creators cr ON cr.id = ct.creator_id JOIN campaigns ca ON ca.id = ct.campaign_id JOIN brands b ON b.id = ca.brand_id`;
  const row = (id) => h.get(BASE + ' WHERE ct.id = ?', id);
  const latestFile = (id, v) => (v
    ? h.get('SELECT * FROM content_files WHERE content_id = ? AND version = ?', id, v)
    : h.get('SELECT * FROM content_files WHERE content_id = ? ORDER BY version DESC LIMIT 1', id));

  const brandCanSee = (c) => c.status === 'with_client' || c.status === 'approved' || (c.status === 'changes_requested' && c.changes_from === 'client');
  function canSee(u, c) {
    if (!u) return false;
    if (u.role === 'staff') return true;
    if (u.role === 'creator') return c.creator_user === u.id;
    if (u.role === 'brand') return c.brand_id === u.brand_id && brandCanSee(c);
    return false;
  }

  function shape(c, viewer) {
    const f = latestFile(c.id);
    const out = {
      id: c.id, campaignId: c.campaign_id, campaign: c.campaign_name, brand: c.brand,
      creator: { id: c.creator_id, name: c.creator_name, school: c.creator_school },
      platform: c.platform, caption: c.caption, status: c.status, changesFrom: c.changes_from,
      version: c.version || 1, kind: f ? f.kind : 'photo', original: f ? f.original : '',
      url: `/api/ws/content/${c.id}/file?v=${c.version || 1}`,
      createdAt: c.created_at, updatedAt: c.updated_at, postUrl: c.post_url || '',
    };
    // the note that explains why it was sent back, so the creator sees it right on the card
    if (c.status === 'changes_requested') {
      const n = h.get("SELECT note, author, from_role FROM content_feedback WHERE content_id = ? AND action IN ('changes','client_changes') ORDER BY id DESC LIMIT 1", c.id);
      if (n) out.changeNote = { note: n.note, by: n.from_role === 'brand' ? 'The brand' : 'Campus Creators' };
    }
    if (viewer) out.feedback = feedbackFor(c.id, viewer);
    return out;
  }
  function feedbackFor(id, viewer) {
    let rows = h.all('SELECT from_role, author, action, note, version, created_at FROM content_feedback WHERE content_id = ? ORDER BY id', id);
    if (viewer.role === 'brand') rows = rows.filter((r) => r.from_role === 'brand' || r.action === 'client_approved' || r.action === 'client_changes');
    return rows;
  }
  function note(id, role, author, action, text, version) {
    h.run('INSERT INTO content_feedback (content_id, from_role, author, action, note, version, created_at) VALUES (?,?,?,?,?,?,?)', id, role, author, action, text, version, h.now());
  }

  // ---- staff: the review queue ----------------------------------------------
  router.get('/api/ws/content', staff, (req, res) => {
    const where = [], p = [];
    if (['submitted', 'changes_requested', 'with_client', 'approved'].includes(req.query.status)) { where.push('ct.status = ?'); p.push(req.query.status); }
    if (Number(req.query.campaign) > 0) { where.push('ct.campaign_id = ?'); p.push(Number(req.query.campaign)); }
    const q = line(req.query.q, 60).toLowerCase().replace(/[%_]/g, '');
    if (q) { where.push('(lower(cr.name) LIKE ? OR lower(ca.name) LIKE ? OR lower(b.name) LIKE ?)'); p.push('%' + q + '%', '%' + q + '%', '%' + q + '%'); }
    const rows = h.all(BASE + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY ct.updated_at DESC LIMIT 300', ...p);
    const counts = {};
    h.all('SELECT status, COUNT(*) n FROM content GROUP BY status').forEach((r) => { counts[r.status] = r.n; });
    res.json({ content: rows.map((c) => shape(c)), counts });
  });

  router.get('/api/ws/content/:id', staff, (req, res) => {
    const c = row(idOf(req));
    if (!c) return bad(res, 'Content not found.', 404);
    const out = shape(c, req.user);
    out.versions = h.all('SELECT version, original, kind, bytes, created_at FROM content_files WHERE content_id = ? ORDER BY version DESC', c.id)
      .map((v) => Object.assign(v, { url: `/api/ws/content/${c.id}/file?v=${v.version}` }));
    out.checklist = CHECKLIST.map(([k, label]) => ({ key: k, label }));
    out.lastChecklist = c.checklist ? JSON.parse(c.checklist) : null;
    res.json({ content: out });
  });

  // ---- the file itself (authorised, never public) -----------------------------
  router.get('/api/ws/content/:id/file', signedIn, (req, res) => {
    const c = row(idOf(req));
    if (!c || !canSee(req.user, c)) return bad(res, 'Not found.', 404);
    const f = latestFile(c.id, Number(req.query.v) || 0);
    if (!f || !store.stored(f.file)) return bad(res, 'File not found.', 404);
    res.set({ 'Cache-Control': 'private, max-age=600', 'Content-Type': store.typeOf(f.file), 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff' });
    res.sendFile(f.file, { root: store.dir, cacheControl: false, dotfiles: 'deny' }, (err) => { if (err && !res.headersSent) bad(res, 'File not found.', 404); });
  });

  // ---- creator: upload, resubmit, delete -----------------------------------------
  router.post('/api/ws/campaigns/:id/content', signedIn, (req, res) => {
    if (req.user.role !== 'creator') return bad(res, 'Only ambassadors upload content.', 403);
    const cr = h.get('SELECT id, name, status FROM creators WHERE user_id = ?', req.user.id);
    const camp = h.get('SELECT id, name, status FROM campaigns WHERE id = ?', idOf(req));
    if (!cr || !camp || !h.get('SELECT 1 x FROM campaign_creators WHERE campaign_id = ? AND creator_id = ?', camp.id, cr.id)) return bad(res, 'You aren’t on that campaign.', 403);
    if (cr.status !== 'approved') return bad(res, 'Your profile has to be approved before you can upload.', 403);
    if (camp.status !== 'active') return bad(res, 'This campaign isn’t open for uploads.', 409);
    if (h.get('SELECT COUNT(*) n FROM content WHERE campaign_id = ? AND creator_id = ?', camp.id, cr.id).n >= 40) return bad(res, 'You’ve reached the upload limit for this campaign. Contact Campus Creators.', 409);
    store.receive(req, res, (err, up) => {
      if (err) return bad(res, err);
      const platform = PLATFORMS.includes(up.fields.platform) ? up.fields.platform : 'Instagram';
      try {
        const id = h.tx(() => {
          const now = h.now();
          const cid = h.run('INSERT INTO content (campaign_id, creator_id, platform, caption, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
            camp.id, cr.id, platform, str(up.fields.caption, 2200), 'submitted', now, now).lastInsertRowid;
          h.run('INSERT INTO content_files (content_id, version, file, original, kind, bytes, created_at) VALUES (?,?,?,?,?,?,?)', cid, 1, up.file, up.original, up.kind, up.bytes, now);
          note(cid, 'creator', cr.name, 'submitted', str(up.fields.note, 500), 1);
          h.log(`${cr.name} uploaded ${up.kind === 'video' ? 'a video' : 'a photo'} for ${camp.name}`, cr.name);
          return cid;
        });
        notify(`${cr.name} uploaded ${up.kind === 'video' ? 'a video' : 'a photo'} for ${camp.name}. It needs review.`);
        res.json({ ok: true, id });
      } catch (e) { store.remove(up.file); console.error('[workspace] upload failed:', e.message); bad(res, 'Could not save that upload. Try again.', 500); }
    });
  });

  router.post('/api/ws/content/:id/resubmit', signedIn, (req, res) => {
    const c = row(idOf(req));
    if (!c || req.user.role !== 'creator' || c.creator_user !== req.user.id) return bad(res, 'Not found.', 404);
    if (c.status !== 'changes_requested') return bad(res, 'This one isn’t waiting on changes.', 409);
    store.receive(req, res, (err, up) => {
      if (err) return bad(res, err);
      try {
        h.tx(() => {
          const v = (c.version || 1) + 1;
          const now = h.now();
          h.run('INSERT INTO content_files (content_id, version, file, original, kind, bytes, created_at) VALUES (?,?,?,?,?,?,?)', c.id, v, up.file, up.original, up.kind, up.bytes, now);
          const caption = up.fields.caption !== undefined && String(up.fields.caption).trim() ? str(up.fields.caption, 2200) : c.caption;
          h.run("UPDATE content SET status = 'submitted', changes_from = '', caption = ?, updated_at = ? WHERE id = ?", caption, now, c.id);
          note(c.id, 'creator', c.creator_name, 'resubmitted', str(up.fields.note, 500), v);
          h.log(`${c.creator_name} sent a new version for ${c.campaign_name}`, c.creator_name);
        });
        // the old version stays in the history, so nothing is deleted here
        notify(`${c.creator_name} sent a new version for ${c.campaign_name}. It needs review.`);
        res.json({ ok: true });
      } catch (e) { store.remove(up.file); console.error('[workspace] resubmit failed:', e.message); bad(res, 'Could not save that upload. Your earlier version is untouched. Try again.', 500); }
    });
  });

  router.delete('/api/ws/content/:id', signedIn, (req, res) => {
    const c = row(idOf(req));
    if (!c) return bad(res, 'Not found.', 404);
    const isStaff = req.user.role === 'staff';
    if (!isStaff && !(req.user.role === 'creator' && c.creator_user === req.user.id && (c.status === 'submitted' || c.status === 'changes_requested'))) return bad(res, 'You can’t delete this.', 403);
    const names = h.all('SELECT file FROM content_files WHERE content_id = ?', c.id).map((f) => f.file);
    h.tx(() => { h.run('DELETE FROM content WHERE id = ?', c.id); h.log(`${who(req)} deleted content from ${c.creator_name} on ${c.campaign_name}`, who(req)); });
    names.forEach(store.remove);
    res.json({ ok: true });
  });

  // ---- staff review (checklist required to approve) -------------------------------
  router.post('/api/ws/content/:id/review', staff, json, (req, res) => {
    const c = row(idOf(req));
    if (!c) return bad(res, 'Content not found.', 404);
    if (c.status !== 'submitted') return bad(res, 'This item isn’t waiting for review.', 409);
    const b = req.body || {};
    const text = str(b.note, 1000);
    if (b.action === 'approve') {
      const ticks = b.checklist || {};
      const missing = CHECKLIST.filter(([k]) => ticks[k] !== true);
      if (missing.length) return bad(res, 'Tick every checklist item before approving: ' + missing.map((m) => m[1].toLowerCase()).join('; ') + '.');
      h.tx(() => {
        h.run("UPDATE content SET status = 'with_client', changes_from = '', checklist = ?, updated_at = ? WHERE id = ?", JSON.stringify(ticks), h.now(), c.id);
        note(c.id, 'staff', who(req), 'approved', text, c.version || 1);
        h.log(`${who(req)} approved ${c.creator_name}’s content for ${c.campaign_name}; it’s with ${c.brand}`, who(req));
      });
      return res.json({ ok: true });
    }
    if (b.action === 'changes') {
      if (text.length < 3) return bad(res, 'Tell the creator what to change.');
      h.tx(() => {
        h.run("UPDATE content SET status = 'changes_requested', changes_from = 'staff', updated_at = ? WHERE id = ?", h.now(), c.id);
        note(c.id, 'staff', who(req), 'changes', text, c.version || 1);
        h.log(`${who(req)} asked ${c.creator_name} for changes on ${c.campaign_name}`, who(req));
      });
      return res.json({ ok: true });
    }
    bad(res, 'Choose approve or changes.');
  });

  // ---- brand approval (staff can record the client's answer on their behalf) ----
  router.post('/api/ws/content/:id/client-review', signedIn, json, (req, res) => {
    const c = row(idOf(req));
    const u = req.user;
    const isBrand = u.role === 'brand' && c && c.brand_id === u.brand_id;
    if (!c || !(isBrand || u.role === 'staff')) return bad(res, 'Not found.', 404);
    if (c.status !== 'with_client') return bad(res, 'This item isn’t waiting on the brand.', 409);
    const b = req.body || {};
    const text = str(b.note, 1000);
    const onBehalf = u.role === 'staff';
    if (onBehalf && text.length < 3) return bad(res, 'Say how the client responded (for example “approved by email on Dec 3”).');
    const author = onBehalf ? `${who(req)} (for the brand)` : u.name;
    const role = onBehalf ? 'staff' : 'brand';
    if (b.action === 'approve') {
      h.tx(() => {
        h.run("UPDATE content SET status = 'approved', changes_from = '', updated_at = ? WHERE id = ?", h.now(), c.id);
        note(c.id, role, author, 'client_approved', text, c.version || 1);
        h.log(`${onBehalf ? who(req) + ' recorded that ' + c.brand + ' approved' : c.brand + ' approved'} ${c.creator_name}’s content on ${c.campaign_name}`, author);
      });
      if (!onBehalf) notify(`${c.brand} approved ${c.creator_name}’s content for ${c.campaign_name}.`);
      return res.json({ ok: true });
    }
    if (b.action === 'changes') {
      if (text.length < 3) return bad(res, 'Tell us what you’d like changed.');
      h.tx(() => {
        h.run("UPDATE content SET status = 'changes_requested', changes_from = 'client', updated_at = ? WHERE id = ?", h.now(), c.id);
        note(c.id, role, author, 'client_changes', text, c.version || 1);
        h.log(`${c.brand} asked for changes on ${c.creator_name}’s content for ${c.campaign_name}`, author);
      });
      if (!onBehalf) notify(`${c.brand} asked for changes on ${c.creator_name}’s content for ${c.campaign_name}.`);
      return res.json({ ok: true });
    }
    bad(res, 'Choose approve or changes.');
  });

  // the live post link, added once the brand has approved it (by the creator, or by staff)
  router.post('/api/ws/content/:id/post-url', signedIn, json, (req, res) => {
    const c = row(idOf(req));
    const u = req.user;
    if (!c || !(u.role === 'staff' || (u.role === 'creator' && c.creator_user === u.id))) return bad(res, 'Not found.', 404);
    if (c.status !== 'approved') return bad(res, 'Add the live link once the brand has approved this post.', 409);
    let v = line((req.body || {}).url, 500);
    if (v) {
      if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
      try { const p = new URL(v); if (!/^https?:$/.test(p.protocol) || !p.hostname.includes('.')) throw new Error('x'); v = p.href; } catch (e) { return bad(res, 'That doesn’t look like a link.'); }
    }
    h.run('UPDATE content SET post_url = ?, updated_at = ? WHERE id = ?', v, h.now(), c.id);
    if (v) h.log(`${u.role === 'staff' ? who(req) : c.creator_name} added the live link for a ${c.platform} post on ${c.campaign_name}`, who(req));
    res.json({ ok: true });
  });

  // ---- helpers the portal and cleanup use ------------------------------------------------
  return {
    PLATFORMS, CHECKLIST,
    forCreator: (creatorId, campaignId) => h.all(BASE + ' WHERE ct.creator_id = ? AND ct.campaign_id = ? ORDER BY ct.updated_at DESC', creatorId, campaignId)
      .map((c) => shape(c, { role: 'creator' })),
    forBrand: (campaignId) => h.all(BASE + ' WHERE ct.campaign_id = ? ORDER BY ct.updated_at DESC', campaignId)
      .filter(brandCanSee).map((c) => shape(c, { role: 'brand' })),
    forStaffCampaign: (campaignId) => h.all(BASE + ' WHERE ct.campaign_id = ? ORDER BY ct.updated_at DESC', campaignId).map((c) => shape(c)),
    // file names that belong to a creator or campaign, collected before a delete so they can be removed afterwards
    filesOf: (by, id) => h.all(`SELECT f.file FROM content_files f JOIN content ct ON ct.id = f.content_id WHERE ct.${by === 'creator' ? 'creator_id' : 'campaign_id'} = ?`, id).map((r) => r.file),
    remove: (names) => names.forEach(store.remove),
  };
};
