// Staff logins: named accounts with their own password (the managers table), signed in with a
// bearer token like on BRXDGE. The old admin passcode keeps working too: signing in with it
// (username "admin", or blank) gives a normal staff session, and anyone already signed in at /admin
// is treated as staff as well.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

module.exports = function staffAuth(router, { db, isAdmin, passcode, submissions }) {
  const sessions = new Map();            // token -> { username, expiresAt }
  const fails = new Map();               // ip -> timestamps
  const tooMany = (ip) => { const now = Date.now(); const l = (fails.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000); fails.set(ip, l); return l.length >= 8; };
  const eq = (a, b) => {
    const x = crypto.createHash('sha256').update(String(a)).digest();
    const y = crypto.createHash('sha256').update(String(b)).digest();
    return crypto.timingSafeEqual(x, y);
  };
  setInterval(() => { const now = Date.now(); for (const [t, s] of sessions) if (s.expiresAt < now) sessions.delete(t); fails.clear(); }, 60 * 60 * 1000).unref();

  function requireAuth(req, res, next) {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    const session = token ? sessions.get(token) : null;
    if (session && session.expiresAt >= Date.now()) {
      session.expiresAt = Date.now() + SESSION_TTL_MS;   // sliding
      req.session = session; req.token = token;
      return next();
    }
    if (token) sessions.delete(token);
    // already signed in to /admin with the passcode
    if (!token && typeof isAdmin === 'function' && isAdmin(req)) { req.session = { username: 'Admin', virtual: true }; return next(); }
    return res.status(401).json({ error: 'Not signed in' });
  }

  router.post('/api/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'Enter your username and password.' });
    if (tooMany(req.ip)) return res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
    const name = typeof username === 'string' ? username.trim() : '';
    let who = null;
    const manager = name ? db.prepare(`SELECT * FROM managers WHERE username = ?`).get(name) : null;
    if (manager && bcrypt.compareSync(password, manager.passwordHash)) who = manager.username;
    else if (!manager && passcode && (!name || name.toLowerCase() === 'admin') && eq(password, passcode)) who = 'Admin';
    if (!who) {
      fails.set(req.ip, (fails.get(req.ip) || []).concat(Date.now()));
      return setTimeout(() => res.status(401).json({ error: 'Incorrect username or password' }), 500);
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { username: who, expiresAt: Date.now() + SESSION_TTL_MS, virtual: who === 'Admin' && !manager });
    res.json({ ok: true, token, username: who });
  });

  // Already signed in at /admin with the passcode: trade that sign-in for a Workspace token, so
  // "Open Workspace" (or a new tab) doesn't ask for the passcode a second time.
  router.post('/api/login/admin-session', (req, res) => {
    if (typeof isAdmin !== 'function' || !isAdmin(req)) return res.status(401).json({ error: 'Not signed in' });
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { username: 'Admin', expiresAt: Date.now() + SESSION_TTL_MS, virtual: true });
    res.json({ ok: true, token, username: 'Admin' });
  });

  router.post('/api/logout', (req, res) => {
    const h = req.headers.authorization || '';
    if (h.startsWith('Bearer ')) sessions.delete(h.slice(7));
    res.json({ ok: true });
  });

  // ---- your own account ----
  router.get('/api/me', requireAuth, (req, res) => {
    const me = db.prepare(`SELECT username, notes, createdAt FROM managers WHERE username = ?`).get(req.session.username);
    if (!me) return res.json({ username: req.session.username, notes: '', createdAt: null, virtual: true });
    res.json(me);
  });
  router.post('/api/me/notes', requireAuth, (req, res) => {
    db.prepare(`UPDATE managers SET notes = ? WHERE username = ?`).run(String((req.body || {}).notes || '').slice(0, 5000), req.session.username);
    res.json({ ok: true });
  });
  router.post('/api/me/password', requireAuth, (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'currentPassword and newPassword are required' });
    if (String(newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
    const me = db.prepare(`SELECT * FROM managers WHERE username = ?`).get(req.session.username);
    if (!me) return res.status(400).json({ error: 'You are signed in with the admin passcode. Create your own login under Team first.' });
    if (!bcrypt.compareSync(currentPassword, me.passwordHash)) return res.status(401).json({ error: 'Current password is incorrect' });
    db.prepare(`UPDATE managers SET passwordHash = ? WHERE username = ?`).run(bcrypt.hashSync(newPassword, 12), me.username);
    res.json({ ok: true });
  });
  router.post('/api/me/username', requireAuth, (req, res) => {
    const { newUsername, currentPassword } = req.body || {};
    if (!newUsername || !currentPassword) return res.status(400).json({ error: 'newUsername and currentPassword are required' });
    const me = db.prepare(`SELECT * FROM managers WHERE username = ?`).get(req.session.username);
    if (!me) return res.status(400).json({ error: 'You are signed in with the admin passcode. Create your own login under Team first.' });
    if (!bcrypt.compareSync(currentPassword, me.passwordHash)) return res.status(401).json({ error: 'Current password is incorrect' });
    const next = String(newUsername).trim().slice(0, 40);
    if (!next) return res.status(400).json({ error: 'Pick a username.' });
    if (db.prepare(`SELECT id FROM managers WHERE username = ?`).get(next)) return res.status(409).json({ error: 'That username is already taken' });
    db.prepare(`UPDATE managers SET username = ? WHERE username = ?`).run(next, me.username);
    for (const s of sessions.values()) if (s.username === me.username) s.username = next;
    res.json({ ok: true, username: next });
  });

  // ---- the team ----
  router.get('/api/admins', requireAuth, (req, res) => {
    res.json(db.prepare(`SELECT username, createdAt FROM managers ORDER BY createdAt ASC`).all());
  });
  router.post('/api/admins', requireAuth, (req, res) => {
    const { username, password } = req.body || {};
    const name = typeof username === 'string' ? username.trim().slice(0, 40) : '';
    if (!name || !password) return res.status(400).json({ error: 'username and password are required' });
    if (String(password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (db.prepare(`SELECT id FROM managers WHERE username = ?`).get(name)) return res.status(409).json({ error: 'That username is already taken' });
    db.prepare(`INSERT INTO managers (username, passwordHash, notes, createdAt) VALUES (?, ?, '', ?)`).run(name, bcrypt.hashSync(String(password), 12), new Date().toISOString());
    res.json({ ok: true });
  });
  router.delete('/api/admins/:username', requireAuth, (req, res) => {
    const { username } = req.params;
    if (username === req.session.username) return res.status(400).json({ error: "You can't remove your own account while signed in as it" });
    db.prepare(`DELETE FROM managers WHERE username = ?`).run(username);
    for (const [tok, s] of sessions) if (s.username === username) sessions.delete(tok);
    res.json({ ok: true });
  });

  // ---- the inbox: the site's contact forms (brands, ambassador applications, affiliates) ----
  const nameOf = (d) => d.fullName || [d.firstName, d.lastName].filter(Boolean).join(' ') || d.name || d.company || d.email || 'Someone';
  const messageList = () => {
    if (!submissions) return [];
    const KIND = { brand: 'Brand enquiry', talent: 'Ambassador application', affiliate: 'Affiliate application' };
    const SHOW = { brand: ['company', 'budget', 'timeline', 'social'], talent: ['university', 'year', 'hometown', 'instagram', 'tiktok'], affiliate: ['city', 'province', 'instagram', 'tiktok', 'experience'] };
    return submissions.list().slice(0, 200).map((s) => {
      const d = s.data || {};
      const extra = (SHOW[s.type] || []).filter((k) => d[k]).map((k) => `${k}: ${Array.isArray(d[k]) ? d[k].join(', ') : d[k]}`).join('\n');
      const body = [d.message || d.notes || '', extra].filter(Boolean).join('\n\n');
      return { id: s.id, name: nameOf(d), email: d.email || '', message: String(body || '').slice(0, 2000), talent: KIND[s.type] || '', receivedAt: s.createdAt };
    });
  };
  router.get('/api/contact-messages', requireAuth, (req, res) => res.json(messageList()));
  router.delete('/api/contact-messages/:id', requireAuth, (req, res) => {
    if (!submissions || !submissions.remove(req.params.id)) return res.status(404).json({ error: 'That message is already gone.' });
    res.json({ ok: true });
  });

  return { requireAuth, messageList };
};
