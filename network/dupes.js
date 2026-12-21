// Spotting people who are already in the network: same email, same social handle,
// same or similar name. Used by the Add form (live warning) and by spreadsheet imports.
const { PLATFORMS } = require('./db');

const strip = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normName = (s) => strip(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const normEmail = (e) => String(e || '').trim().toLowerCase();
// "@Lea.Moves", "https://www.instagram.com/lea.moves/?hl=en" and "lea.moves" are the same handle
const normHandle = (h) => String(h || '').trim().toLowerCase()
  .replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/^@+/, '').replace(/[/?#].*$/, '').replace(/\s+/g, '');

function lev(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 3) return 4;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0]; prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

const lastOf = (n) => { const t = n.split(' '); return t[t.length - 1] || ''; };
const firstOf = (n) => n.split(' ')[0] || '';

function newIndex() { return { email: new Map(), handle: new Map(), name: new Map(), last: new Map(), all: new Map() }; }
const push = (m, k, v) => { if (!k) return; const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

// entry: { id, name, email, accounts: [{ platform, handle }] }
function add(idx, entry) {
  const e = { id: entry.id, name: entry.name || '', n: normName(entry.name), email: normEmail(entry.email), handles: (entry.accounts || []).map((a) => ({ platform: a.platform, h: normHandle(a.handle) })).filter((a) => a.h) };
  idx.all.set(e.id, e);
  push(idx.email, e.email, e);
  e.handles.forEach((a) => push(idx.handle, a.h, e));
  push(idx.name, e.n, e);
  push(idx.last, lastOf(e.n), e);
  return e;
}

function build(entries) { const idx = newIndex(); entries.forEach((e) => add(idx, e)); return idx; }

// Returns [{ id, strength: 'strong' | 'medium' | 'weak', reasons: [...] }], strongest first.
function find(idx, cand, opts = {}) {
  const out = new Map();
  const hit = (e, strength, reason) => {
    if (opts.excludeId != null && e.id === opts.excludeId) return;
    const rank = { strong: 3, medium: 2, weak: 1 };
    const cur = out.get(e.id) || { id: e.id, strength, reasons: [] };
    if (rank[strength] > rank[cur.strength]) cur.strength = strength;
    if (!cur.reasons.includes(reason)) cur.reasons.push(reason);
    out.set(e.id, cur);
  };
  const email = normEmail(cand.email);
  if (email) (idx.email.get(email) || []).forEach((e) => hit(e, 'strong', 'Same email address'));
  (cand.accounts || []).forEach((a) => {
    const h = normHandle(a.handle);
    if (!h) return;
    (idx.handle.get(h) || []).forEach((e) => {
      const same = e.handles.find((x) => x.h === h && x.platform === a.platform);
      hit(e, 'strong', same ? `Same ${PLATFORMS[a.platform] || 'social'} handle` : 'Same handle on another platform');
    });
  });
  const n = normName(cand.name);
  if (n) {
    (idx.name.get(n) || []).forEach((e) => hit(e, 'medium', 'Same name'));
    const last = lastOf(n), first = firstOf(n);
    (idx.last.get(last) || []).forEach((e) => {
      if (e.n === n) return;
      const f = firstOf(e.n);
      const initial = (first.length === 1 || f.length === 1) && first[0] === f[0];
      // short first names (Brand / Blank) differ by 2 letters without being the same person, so they need to be closer
      if (initial || lev(first, f) <= (Math.min(first.length, f.length) <= 5 ? 1 : 2)) hit(e, 'weak', 'Similar name');
    });
    if (n.length >= 6) {
      for (const e of idx.all.values()) {
        if (e.n === n || e.n.length < 6) continue;
        if (lev(n, e.n) <= (n.length < 10 ? 1 : 2)) hit(e, 'weak', 'Similar name');
      }
    }
  }
  const rank = { strong: 3, medium: 2, weak: 1 };
  return [...out.values()].sort((a, b) => rank[b.strength] - rank[a.strength]).slice(0, opts.limit || 5);
}

module.exports = { normName, normEmail, normHandle, build, add, find };
