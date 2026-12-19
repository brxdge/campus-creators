// Passwords, sessions and sign-in throttling for the Workspace.
const crypto = require('crypto');

const COOKIE = 'cc_ws';
const SESSION_MS = { staff: 12 * 3600 * 1000, creator: 14 * 86400 * 1000, brand: 14 * 86400 * 1000 };
const WINDOW = 15 * 60 * 1000;

// scrypt, salted, stored as "scrypt$<salt>$<hash>" (hex). No extra packages.
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(pw), salt, 64);
  return 'scrypt$' + salt.toString('hex') + '$' + key.toString('hex');
}
function checkPassword(pw, stored) {
  const [kind, saltHex, keyHex] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !saltHex || !keyHex) return false;
  const want = Buffer.from(keyHex, 'hex');
  const got = crypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), want.length);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
// a fixed hash to compare against when the email is unknown, so timing doesn't reveal which emails exist
const DUMMY = hashPassword('not-a-real-password');

const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function createSession(h, user) {
  const token = crypto.randomBytes(32).toString('hex');
  const ms = SESSION_MS[user.role] || SESSION_MS.staff;
  h.run('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?)', sha(token), user.id, Date.now() + ms, Date.now());
  return { token, maxAge: ms };
}
function userForToken(h, token) {
  if (!token || typeof token !== 'string' || token.length !== 64) return null;
  const s = h.get('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?', sha(token));
  if (!s) return null;
  if (s.expires_at < Date.now()) { h.run('DELETE FROM sessions WHERE token_hash = ?', sha(token)); return null; }
  const u = h.get('SELECT id, role, staff_role, email, name, status, brand_id FROM users WHERE id = ?', s.user_id);
  return u && u.status === 'active' ? u : null;
}
function endSession(h, token) { if (token) h.run('DELETE FROM sessions WHERE token_hash = ?', sha(token)); }
function endUserSessions(h, userId) { h.run('DELETE FROM sessions WHERE user_id = ?', userId); }
function sweep(h) { h.run('DELETE FROM sessions WHERE expires_at < ?', Date.now()); }

// Failed-attempt throttle: 8 misses per key (IP or email) inside 15 minutes.
function throttle(max) {
  const hits = new Map();
  const live = (k) => {
    const list = (hits.get(k) || []).filter((t) => Date.now() - t < WINDOW);
    if (list.length) hits.set(k, list); else hits.delete(k);
    return list;
  };
  const timer = setInterval(() => { for (const k of hits.keys()) live(k); }, 60 * 1000);
  timer.unref();
  return {
    blocked: (k) => live(k).length >= max,
    miss: (k) => { hits.set(k, live(k).concat(Date.now())); },
    clear: (k) => hits.delete(k),
  };
}

module.exports = { COOKIE, hashPassword, checkPassword, DUMMY, createSession, userForToken, endSession, endUserSessions, sweep, throttle };
