// threads.js — the conversation on one submission (the revision thread).
//
// Staff, the brand and the creator all post in the same thread, which is
// kept on the submission itself (submission.thread). It carries over to the
// next version when the creator replaces a submission, so a revision keeps
// its whole history. Internal review comments are a separate, team-only
// list (submission.review.comments) and never appear here.
//
// message = { id, role: 'staff' | 'brand' | 'talent', by, at, kind, text }
//   kind: 'msg' (a plain message), 'changes' (a request for changes),
//         'approved' (the brand approved it), 'version' (a new version was sent)

const crypto = require('crypto');

const ROLES = ['staff', 'brand', 'talent'];
const KINDS = ['msg', 'changes', 'approved', 'version'];
const MAX_MESSAGES = 300;
const MAX_TEXT = 1000;

const listOf = (s) => (s && Array.isArray(s.thread) ? s.thread : []);

// Adds a message to a submission (the caller saves the campaign).
function add(s, { role, by, text, kind, at }) {
  if (!ROLES.includes(role)) return null;
  const m = {
    id: crypto.randomBytes(5).toString('hex'),
    role,
    by: String(by || '').trim().slice(0, 80),
    at: at || new Date().toISOString(),
    kind: KINDS.includes(kind) ? kind : 'msg',
  };
  const t = typeof text === 'string' ? text.trim().slice(0, MAX_TEXT) : '';
  if (t) m.text = t;
  s.thread = listOf(s).slice(-(MAX_MESSAGES - 1));
  s.thread.push(m);
  return m;
}

// The thread as one side of the conversation sees it. Nobody outside the
// team sees staff usernames, and a creator sees the brand by name only.
//   viewer: 'staff' | 'brand' | 'talent'
//   ctx.since: for the brand, only messages from that time on (when the
//   submission was sent to them), so they never see the earlier chat.
function view(s, viewer, ctx) {
  ctx = ctx || {};
  return listOf(s).filter((m) => viewer !== 'brand' || !ctx.since || m.at >= ctx.since).map((m) => {
    let by = m.by;
    if (viewer !== 'staff' && m.role === 'staff') by = 'Campus Creators team';
    else if (viewer === 'talent' && m.role === 'brand') by = ctx.brandName || 'The brand';
    const o = { id: m.id, role: m.role, by, at: m.at, kind: m.kind };
    if (m.text) o.text = m.text;
    return o;
  });
}

module.exports = { add, view, listOf, MAX_TEXT };
