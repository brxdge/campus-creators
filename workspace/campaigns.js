// campaigns.js — the Campaign Workspace's own campaigns (staff.html →
// Campaigns): brief, review checklist, deadline, owner, platforms, status and
// the creators on each one with how much they've submitted and had approved.
// Stored in workspace_campaigns (see db.js). Staff only: every route here
// uses requireAuth.
//
// Staff also choose which brand logins can see a campaign
// (brand_accounts.campaignIds). The brand reviews it from their account page
// (portal.js), and their answers come back here in brandReviews.
//
// Who can take part (access): 'invite', only the creators staff add; 'open',
// every approved creator sees a live campaign and joins it themselves;
// 'request', they see it and ask, and staff approve each one (portal.js).
//
// Creators are changed one at a time (add, update counts, remove) instead of
// saving the whole list, so two teammates working on the same campaign
// don't overwrite each other.

const STATUSES = ['draft', 'active', 'review', 'wrapping', 'completed'];
const PLATFORMS = ['TikTok', 'Instagram Reels', 'Instagram Stories', 'Instagram posts', 'YouTube', 'YouTube Shorts', 'Twitch', 'Facebook', 'X / Twitter', 'Snapchat', 'Other'];
const ACCESS = ['invite', 'open', 'request'];
// Signing in with the admin passcode is not a login on the Team page, but it can own a campaign too.
const PASSCODE_USER = 'Admin';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_COUNT = 1000;

const drive = require('./drive');
const files = require('./files');
const threads = require('./threads');
const SUB_STATES = ['submitted', 'approved', 'changes'];
// What the team checks on every submission before approving it (Internal
// reviews). The campaign's own checklist items are added after these.
const REVIEW_CHECKS = [
  'Meets the brief and the platform format',
  'Brand or product shown clearly',
  'Required talking points or promo code included',
  'Disclosure (#ad / #partner) present',
  'Audio clear, no copyrighted music',
  'No competitor brands or prohibited content',
  'Age and compliance requirements met',
];
const checksFor = (requirements) => [...new Set([...REVIEW_CHECKS, ...requirements.map((x) => String(x).trim()).filter(Boolean)])];

module.exports = function registerCampaigns(app, { db, requireAuth, roster, reports }) {
  const nowIso = () => new Date().toISOString();
  const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const list = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const shape = (r) => r && ({
    ...r, platforms: list(r.platforms), requirements: list(r.requirements), creators: list(r.creators), brandReviews: list(r.brandReviews),
    joinRequests: list(r.joinRequests), submissions: list(r.submissions),
    reviewChecks: checksFor(list(r.requirements)),
  });
  const q = {
    all: db.prepare(`SELECT * FROM workspace_campaigns ORDER BY id DESC`),
    byId: db.prepare(`SELECT * FROM workspace_campaigns WHERE id = ?`),
    setCreators: db.prepare(`UPDATE workspace_campaigns SET creators = ?, updatedAt = ? WHERE id = ?`),
    manager: db.prepare(`SELECT 1 FROM managers WHERE username = ?`),
    accountName: db.prepare(`SELECT name FROM talent_accounts WHERE id = ?`),
    accountProfile: db.prepare(`SELECT talent_id FROM talent_accounts WHERE id = ?`),
    brand: db.prepare(`SELECT id, campaignIds FROM brand_accounts WHERE id = ?`),
    brandsAll: db.prepare(`SELECT id, campaignIds FROM brand_accounts`),
    setBrandCampaigns: db.prepare(`UPDATE brand_accounts SET campaignIds = ? WHERE id = ?`),
  };
  const idsOf = (raw) => list(raw).map(Number).filter(Number.isInteger);
  const find = (id) => q.byId.get(Number(id));

  // The editable fields in a request body. With `partial` (an update), only
  // what was sent; otherwise (a new campaign) every field, with defaults.
  function readFields(b, partial) {
    const f = {};
    const has = (k) => !partial || Object.prototype.hasOwnProperty.call(b, k);
    if (has('name')) {
      f.name = text(b.name, 120);
      if (!f.name) return { error: 'Add a campaign name.', field: 'name' };
    }
    if (has('brandName')) {
      f.brandName = text(b.brandName, 120);
      if (!f.brandName) return { error: 'Add the brand or client.', field: 'brandName' };
    }
    if (has('approver')) f.approver = text(b.approver, 120);
    if (has('deadline')) {
      f.deadline = text(b.deadline, 10);
      if (f.deadline && (!DATE_RE.test(f.deadline) || Number.isNaN(Date.parse(f.deadline)))) return { error: 'Pick a date for the deadline.', field: 'deadline' };
    }
    if (has('deliverables')) {
      const n = b.deliverables === '' || b.deliverables == null ? 0 : Number(b.deliverables);
      if (!Number.isInteger(n) || n < 0 || n > 10000) return { error: 'Use a whole number, like 20.', field: 'deliverables' };
      f.deliverables = n;
    }
    if (has('owner')) {
      f.owner = text(b.owner, 60);
      if (f.owner && f.owner !== PASSCODE_USER && !q.manager.get(f.owner)) return { error: 'Pick someone on the team.', field: 'owner' };
    }
    if (has('platforms')) f.platforms = JSON.stringify([...new Set((Array.isArray(b.platforms) ? b.platforms : []).filter((p) => PLATFORMS.includes(p)))]);
    if (has('brief')) f.brief = text(b.brief, 4000);
    if (has('requirements')) {
      const reqs = (Array.isArray(b.requirements) ? b.requirements : []).map((x) => text(x, 200)).filter(Boolean);
      if (reqs.length > 30) return { error: 'Keep the checklist to 30 lines or fewer.', field: 'requirements' };
      f.requirements = JSON.stringify(reqs);
    }
    if (partial && has('status')) {
      if (!STATUSES.includes(b.status)) return { error: 'That status isn\'t one we know.' };
      f.status = b.status;
    }
    if (has('access')) {
      f.access = b.access === undefined ? 'invite' : b.access;
      if (!ACCESS.includes(f.access)) return { error: 'Choose who can take part.', field: 'access' };
    }
    if (partial && has('reportId')) {
      f.reportId = b.reportId ? String(b.reportId) : null;
      if (f.reportId && !reports.get(f.reportId)) return { error: 'That brand report no longer exists.' };
    }
    return { f };
  }

  app.get('/api/staff/campaigns', requireAuth, (req, res) => {
    res.json(q.all.all().map(shape));
  });

  app.post('/api/staff/campaigns', requireAuth, async (req, res) => {
    const { f, error, field } = readFields(req.body || {}, false);
    if (error) return res.status(400).json({ error, field });
    const now = nowIso();
    const info = db.prepare(`
      INSERT INTO workspace_campaigns (name, brandName, approver, deadline, deliverables, owner, platforms, brief, requirements, access, status, creators, createdBy, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', '[]', ?, ?, ?)
    `).run(f.name, f.brandName, f.approver, f.deadline, f.deliverables, f.owner, f.platforms, f.brief, f.requirements, f.access, req.session.username || '', now, now);
    const id = Number(info.lastInsertRowid);
    // its Google Drive folder for submissions; if Drive is down, the
    // campaign is still made and the folder can be made from its drawer
    if (drive.enabled()) await drive.campaignFolder(db, id).catch((e) => console.error('campaign Drive folder failed:', e.message));
    res.json({ ok: true, campaign: shape(find(id)) });
  });

  // Make the campaign's Drive folder (again), e.g. after Drive was down.
  app.post('/api/staff/campaigns/:id/drive', requireAuth, async (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    if (!drive.enabled()) return res.status(400).json({ error: 'Google Drive isn\'t connected yet.' });
    try { await drive.campaignFolder(db, c.id); } catch (e) { return res.status(502).json({ error: 'Google Drive didn\'t make the folder. Try again in a minute.' }); }
    res.json({ ok: true, campaign: shape(find(c.id)) });
  });

  app.post('/api/staff/campaigns/:id', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const { f, error, field } = readFields(req.body || {}, true);
    if (error) return res.status(400).json({ error, field });
    // Going live from draft: when a brand login can see the plan, it should
    // have said yes first. Staff can still go live on purpose (the brand said
    // yes by email, say) by sending override.
    if (f.status && f.status !== 'draft' && f.status !== 'completed' && c.status === 'draft' && !(req.body || {}).override) {
      const brands = q.brandsAll.all().filter((b) => idsOf(b.campaignIds).includes(c.id)).length;
      const last = list(c.brandReviews).filter((r) => r && (r.state === 'approved' || r.state === 'changes')).pop();
      if (brands && !(last && last.state === 'approved')) {
        return res.status(409).json({
          needsBrand: true,
          error: last && last.state === 'changes'
            ? 'The brand asked for changes to this plan and has not approved it yet.'
            : 'The brand has not approved this plan yet.',
        });
      }
    }
    const keys = Object.keys(f); // only names readFields() sets, never user input
    if (keys.length) {
      db.prepare(`UPDATE workspace_campaigns SET ${keys.map((k) => `${k} = ?`).join(', ')}, updatedAt = ? WHERE id = ?`)
        .run(...keys.map((k) => f[k]), nowIso(), c.id);
    }
    const fresh = find(c.id);
    // keep the Drive folder's name in step with the campaign's
    if (fresh.driveFolderId && drive.campaignFolderName(fresh) !== drive.campaignFolderName(c)) {
      drive.rename(fresh.driveFolderId, drive.campaignFolderName(fresh)).catch((e) => console.error('Drive folder rename failed:', e.message));
    }
    res.json({ ok: true, campaign: shape(fresh) });
  });

  // Deleting a campaign also takes it off every brand login that could see it.
  const removeCampaign = db.transaction((id) => {
    db.prepare(`DELETE FROM workspace_campaigns WHERE id = ?`).run(id);
    q.brandsAll.all().forEach((b) => {
      const ids = idsOf(b.campaignIds);
      if (ids.includes(id)) q.setBrandCampaigns.run(JSON.stringify(ids.filter((x) => x !== id)), b.id);
    });
  });
  app.delete('/api/staff/campaigns/:id', requireAuth, (req, res) => {
    removeCampaign(Number(req.params.id));
    files.removeCampaign(req.params.id);
    res.json({ ok: true });
  });

  // ---- brand logins that can see a campaign ----
  app.post('/api/staff/campaigns/:id/brands', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const b = q.brand.get(Number((req.body || {}).brandId));
    if (!b) return res.status(404).json({ error: 'That brand login no longer exists.' });
    const ids = idsOf(b.campaignIds);
    if (!ids.includes(c.id)) q.setBrandCampaigns.run(JSON.stringify([...ids, c.id]), b.id);
    res.json({ ok: true });
  });
  app.delete('/api/staff/campaigns/:id/brands/:brandId', requireAuth, (req, res) => {
    const b = q.brand.get(Number(req.params.brandId));
    if (!b) return res.status(404).json({ error: 'That brand login no longer exists.' });
    const id = Number(req.params.id);
    q.setBrandCampaigns.run(JSON.stringify(idsOf(b.campaignIds).filter((x) => x !== id)), b.id);
    res.json({ ok: true });
  });

  // ---- creators on a campaign ----
  // ref: 'r:<talents.id>' (a roster profile) or 'a:<talent_accounts.id>' (a
  // talent login with no roster profile). The name is kept too, so the
  // campaign still reads right if the profile or login is later removed.
  function nameFor(ref) {
    const m = /^([ra]):(.{1,80})$/.exec(String(ref || ''));
    if (!m) return null;
    const row = m[1] === 'r' ? roster.get(m[2]) : q.accountName.get(Number(m[2]));
    return row ? row.name : null;
  }

  app.post('/api/staff/campaigns/:id/creators', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const creators = list(c.creators);
    const refs = Array.isArray((req.body || {}).refs) ? req.body.refs.map(String) : [];
    let added = 0;
    refs.forEach((ref) => {
      if (creators.some((x) => x.ref === ref)) return;
      const name = nameFor(ref);
      if (!name) return;
      creators.push({ ref, name, submitted: 0, approved: 0, addedAt: nowIso() });
      added++;
    });
    if (!added) return res.status(400).json({ error: 'Pick someone who isn\'t on this campaign yet.' });
    q.setCreators.run(JSON.stringify(creators), nowIso(), c.id);
    // anyone added this way who had asked to join has their answer
    const on = new Set(creators.map((x) => x.ref));
    const left = list(c.joinRequests).filter((r) => !on.has('a:' + r.accountId) && !on.has('r:' + (q.accountProfile.get(r.accountId) || {}).talent_id));
    db.prepare(`UPDATE workspace_campaigns SET joinRequests = ? WHERE id = ?`).run(JSON.stringify(left), c.id);
    res.json({ ok: true, added });
  });

  // Body: { submitted } or { approved }. Approved can't be more than
  // submitted: raising approved raises submitted with it, and lowering
  // submitted lowers approved with it.
  app.post('/api/staff/campaigns/:id/creators/:ref', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const creators = list(c.creators);
    const x = creators.find((y) => y.ref === req.params.ref);
    if (!x) return res.status(404).json({ error: 'They\'re no longer on this campaign.' });
    const b = req.body || {};
    const count = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= MAX_COUNT ? n : null; };
    if ('approved' in b) {
      const n = count(b.approved);
      if (n === null) return res.status(400).json({ error: 'Use a whole number.' });
      x.approved = n;
      x.submitted = Math.max(x.submitted || 0, n);
    } else if ('submitted' in b) {
      const n = count(b.submitted);
      if (n === null) return res.status(400).json({ error: 'Use a whole number.' });
      x.submitted = n;
      x.approved = Math.min(x.approved || 0, n);
    }
    if ('approved' in b || 'submitted' in b) x.progressAt = nowIso(); // shown on the creator's Activity page
    q.setCreators.run(JSON.stringify(creators), nowIso(), c.id);
    res.json({ ok: true, creator: x });
  });

  app.delete('/api/staff/campaigns/:id/creators/:ref', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const creators = list(c.creators).filter((x) => x.ref !== req.params.ref);
    q.setCreators.run(JSON.stringify(creators), nowIso(), c.id);
    res.json({ ok: true });
  });

  // ---- submissions: what creators upload from their account (portal.js) ----
  // Body: { state: 'approved' | 'changes' | 'submitted', note }. Approving
  // is the team's own (internal) approval: it counts in the creator's approved
  // posts (and so their earnings) only once the brand approves it too.
  // Asking for changes needs a note, which the creator sees on their account
  // page and in the submission's conversation.
  app.post('/api/staff/campaigns/:id/submissions/:sid', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const subs = list(c.submissions);
    const s = subs.find((x) => x.id === req.params.sid);
    if (!s) return res.status(404).json({ error: 'That upload is no longer on this campaign.' });
    if (s.state === 'replaced') return res.status(400).json({ error: 'They sent a newer version of this one. Review that one instead.' });
    const b = req.body || {};
    if (!SUB_STATES.includes(b.state)) return res.status(400).json({ error: 'Choose Approve or Ask for changes.' });
    const note = text(b.note, 1000);
    if (b.state === 'changes' && !note) return res.status(400).json({ error: 'Tell them what to change.', field: 'note' });
    if (b.state === 'approved' && b.fromReview && s.state !== 'approved') {
      const done = new Set(((s.review && s.review.checked) || []));
      if (checksFor(list(c.requirements)).some((x) => !done.has(x))) return res.status(400).json({ error: 'Finish the checklist before approving.' });
    }
    const creators = list(c.creators);
    const x = creators.find((y) => y.ref === s.ref);
    // one time for both, so the creator's Activity shows the review once
    // rather than also as "your progress was updated"
    const at = nowIso();
    // The creator's approved count follows the brand's approval (portal.js),
    // not the team's own: approving internally changes nothing for them.
    // Taking back an approval the brand already gave does un-count it.
    if (x && s.state !== b.state && s.state === 'approved' && s.client && s.client.status === 'approved') {
      x.approved = Math.max(0, (x.approved || 0) - 1);
      x.progressAt = at;
    }
    if (s.client && b.state !== 'approved') delete s.client; // taking an approval back pulls it back from the brand too
    if (b.state !== 'approved') { delete s.archivedAt; delete s.archivedBy; } // only approved work is archived
    s.state = b.state;
    s.note = b.state === 'changes' ? note : '';
    s.changesFrom = b.state === 'changes' ? 'staff' : undefined;
    s.reviewedBy = req.session.username || '';
    s.reviewedAt = at;
    // a request for changes starts (or joins) the conversation on this submission
    if (b.state === 'changes') threads.add(s, { role: 'staff', by: s.reviewedBy, text: note, kind: 'changes', at });
    db.prepare(`UPDATE workspace_campaigns SET creators = ?, submissions = ?, updatedAt = ? WHERE id = ?`).run(JSON.stringify(creators), JSON.stringify(subs), nowIso(), c.id);
    res.json({ ok: true, campaign: shape(find(c.id)) });
  });

  // ---- archive: approved work the team is done with leaves the review boards ----
  // Body: { sids: [submission ids], archived: true | false }. Staff only. It
  // still counts for the creator and the brand: this only tidies the boards.
  app.post('/api/staff/campaigns/:id/archive-submissions', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const b = req.body || {};
    const ids = new Set(Array.isArray(b.sids) ? b.sids.map(String) : []);
    const subs = list(c.submissions);
    const at = nowIso();
    let n = 0;
    subs.forEach((s) => {
      if (!ids.has(s.id) || s.state === 'replaced') return;
      if (b.archived === false) { if (s.archivedAt) { delete s.archivedAt; delete s.archivedBy; n++; } }
      else if (s.state === 'approved' && !s.archivedAt) { s.archivedAt = at; s.archivedBy = req.session.username || ''; n++; }
    });
    if (!n) return res.status(400).json({ error: b.archived === false ? 'Those are not archived.' : 'Only approved submissions can be archived.' });
    db.prepare(`UPDATE workspace_campaigns SET submissions = ?, updatedAt = ? WHERE id = ?`).run(JSON.stringify(subs), at, c.id);
    res.json({ ok: true, count: n, campaign: shape(find(c.id)) });
  });

  // ---- delete a submission: its record, its conversation and its file ----
  // What was counted for the creator is taken back (submitted, and approved if
  // the brand had approved it). Older versions it replaced go with it.
  app.delete('/api/staff/campaigns/:id/submissions/:sid', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const subs = list(c.submissions);
    const s = subs.find((x) => x.id === req.params.sid && x.state !== 'replaced');
    if (!s) return res.status(404).json({ error: 'That upload is no longer on this campaign.' });
    const gone = new Set([s.id]);
    for (let id = s.replaces; id && gone.size < 60;) { const p = subs.find((y) => y.id === id); if (!p || gone.has(p.id)) break; gone.add(p.id); id = p.replaces; }
    const creators = list(c.creators);
    const me = creators.find((y) => y.ref === s.ref);
    if (me) {
      if (s.client && s.client.status === 'approved') me.approved = Math.max(0, (me.approved || 0) - 1);
      me.submitted = Math.max(0, (me.submitted || 0) - 1);
      me.progressAt = nowIso();
    }
    db.prepare(`UPDATE workspace_campaigns SET creators = ?, submissions = ?, updatedAt = ? WHERE id = ?`)
      .run(JSON.stringify(creators), JSON.stringify(subs.filter((x) => !gone.has(x.id))), nowIso(), c.id);
    subs.filter((x) => gone.has(x.id)).forEach((x) => {
      if (x.fileKey) files.removeFile(x.fileKey);
      if (x.fileId) drive.trash(x.fileId).catch((e) => console.error('could not remove the file from Drive:', e.message));
    });
    res.json({ ok: true, campaign: shape(find(c.id)) });
  });

  // ---- internal review: the checklist and comments on one submission ----
  // Body: { checked: [the checklist items ticked so far], comment }. Either
  // one, or both. Comments are for the team only; creators never see them.
  // The first tick or comment moves it from "Not started" to "In review".
  app.post('/api/staff/campaigns/:id/submissions/:sid/review', requireAuth, (req, res) => {
    const c = find(req.params.id);
    if (!c) return res.status(404).json({ error: 'That campaign no longer exists.' });
    const subs = list(c.submissions);
    const s = subs.find((x) => x.id === req.params.sid);
    if (!s) return res.status(404).json({ error: 'That submission is no longer on this campaign.' });
    if (s.state === 'replaced') return res.status(400).json({ error: 'They sent a newer version of this one. Review that one instead.' });
    const b = req.body || {};
    const by = req.session.username || '';
    const at = nowIso();
    const r = s.review = s.review || { checked: [], comments: [], startedAt: null, startedBy: '' };
    if (Array.isArray(b.checked)) {
      const valid = new Set(checksFor(list(c.requirements)));
      r.checked = [...new Set(b.checked.map(String).filter((x) => valid.has(x)))];
      if (!r.startedAt) { r.startedAt = at; r.startedBy = by; }
    }
    const comment = text(b.comment, 1000);
    if (comment) {
      r.comments = (r.comments || []).slice(-199);
      r.comments.push({ id: Math.random().toString(36).slice(2, 10), by, at, text: comment });
      if (!r.startedAt) { r.startedAt = at; r.startedBy = by; }
    }
    db.prepare(`UPDATE workspace_campaigns SET submissions = ?, updatedAt = ? WHERE id = ?`).run(JSON.stringify(subs), nowIso(), c.id);
    res.json({ ok: true, review: r });
  });
};
