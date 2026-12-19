const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const cookieParser = require('cookie-parser');
const store = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';
// Public address of the site (used for sitemap, canonical host redirect).
const SITE_URL = (process.env.SITE_URL || 'https://campuscreators.ca').replace(/\/+$/, '');
const SITE_HOST = new URL(SITE_URL).host;

// ---- config ----------------------------------------------------------------
// Set these in Railway (Variables tab). Never commit real values.
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || '';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// Where uploaded files are written. On Railway point this at a mounted volume
// (e.g. /data/uploads) or uploads vanish on every redeploy.
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 25);

if (!ADMIN_PASSCODE) console.warn('[warn] ADMIN_PASSCODE is not set — the admin portal is disabled.');
else if (ADMIN_PASSCODE.length < 12) console.warn('[warn] ADMIN_PASSCODE is short. Use 12+ characters.');
if (!process.env.SESSION_SECRET) console.warn('[warn] SESSION_SECRET is not set — admin sessions reset on every restart.');

// ---- baseline hardening ----------------------------------------------------
app.disable('x-powered-by');
app.set('trust proxy', 1);             // Railway sits behind one proxy: real client IP + https

// Security headers on every response.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' mailto:",
  "frame-ancestors 'none'",
].concat(PROD ? ['upgrade-insecure-requests'] : []).join('; ');

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  if (PROD) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  // force https + one canonical host (www -> apex) in production
  if (PROD && (req.method === 'GET' || req.method === 'HEAD')) {
    const host = req.get('host') || '';
    const alt = SITE_HOST.startsWith('www.') ? SITE_HOST.slice(4) : 'www.' + SITE_HOST;
    if (host === alt) return res.redirect(301, SITE_URL + req.originalUrl);
    if (!req.secure) return res.redirect(301, 'https://' + host + req.originalUrl);
  }
  next();
});

// gzip compression when the package is installed (faster pages rank better)
try { app.use(require('compression')()); } catch (e) { /* optional: npm i compression */ }

// ---- Creator Search -> website (receiver) -----------------------------------
// The separate Creator Search app POSTs saved creators here. It is a
// server-to-server call (no browser Origin header), so it has to sit BEFORE the
// same-site guard below; it protects itself with CREATOR_SEARCH_SECRET and reads
// its own body, so it also sits before the JSON parser. Admin side: see
// "Discovered creators" further down.
const DATA_DIR = process.env.DATA_DIR || path.dirname(UPLOAD_DIR);
// If creator-inbox.js is missing or fails to load, the rest of the site must
// still start: this feature switches itself off and says why in the logs.
// Email through Resend (mailer.js): the form notifications below, and the Send
// button for creators in the admin. Made here so both share one setup.
const mailer = require('./mailer')({ siteUrl: SITE_URL });
let discovered = null;
try {
  discovered = require('./creator-inbox')({ requireAdmin, dataDir: DATA_DIR, mail: mailer });
  app.use(discovered.receiver);
} catch (e) {
  console.error('[warn] Discovered creators is switched off:', e.message);
}

// Cross-site request guard: any state-changing API call must come from this
// site. Browsers always send Origin on POST/PATCH/DELETE fetches, so a
// forged form or script on another domain is rejected here.
function sameOrigin(req) {
  const host = req.get('host');
  const src = req.get('origin') || req.get('referer');
  if (!src) return !PROD;              // allow curl/local testing outside production
  try { return new URL(src).host === host; } catch (e) { return false; }
}
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Request blocked.' });
  next();
});

app.use(express.json({ limit: '50kb' }));
app.use(cookieParser(SESSION_SECRET));

// admin API responses are private and never cached
app.use('/api/admin', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// ---- auth ------------------------------------------------------------------
const COOKIE = 'cc_admin';
const SESSION_MS = 1000 * 60 * 60 * 8;          // 8 hour session
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

// The signing key includes the passcode, so changing ADMIN_PASSCODE in
// Railway instantly signs everyone out.
const SIGN_KEY = crypto.createHmac('sha256', SESSION_SECRET).update('cc-admin:' + ADMIN_PASSCODE).digest();
const revoked = new Map();                       // nonce -> expiry (logged-out sessions)

function sign(payload) {
  return crypto.createHmac('sha256', SIGN_KEY).update(payload).digest('hex');
}

function makeToken() {
  const payload = `${Date.now()}.${crypto.randomBytes(12).toString('hex')}`;
  return `${payload}.${sign(payload)}`;
}

function parseToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [issued, nonce, sig] = parts;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(`${issued}.${nonce}`));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const age = Date.now() - Number(issued);
  if (!(age >= 0 && age < SESSION_MS)) return null;
  if (revoked.has(nonce)) return null;
  return { issued: Number(issued), nonce };
}
const validToken = (t) => !!parseToken(t);

function requireAdmin(req, res, next) {
  if (!ADMIN_PASSCODE) return res.status(503).json({ error: 'Admin portal not configured.' });
  if (!validToken(req.signedCookies[COOKIE])) return res.status(401).json({ error: 'Not signed in.' });
  next();
}

const cookieOpts = {
  httpOnly: true,
  signed: true,
  sameSite: 'strict',
  secure: PROD,
  path: '/',
};

// Brute-force protection: 5 wrong passcodes per IP in 15 min locks that IP
// for 15 min; 30 wrong across all IPs in 15 min locks login for everyone
// briefly (slows distributed guessing).
const WINDOW = 15 * 60 * 1000;
const fails = new Map();                          // ip -> [timestamps]
let globalFails = [];
function recentFails(ip) {
  const now = Date.now();
  const list = (fails.get(ip) || []).filter((t) => now - t < WINDOW);
  if (list.length) fails.set(ip, list); else fails.delete(ip);
  globalFails = globalFails.filter((t) => now - t < WINDOW);
  return list.length;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip] of fails) recentFails(ip);
  for (const [n, exp] of revoked) if (exp < now) revoked.delete(n);
}, 60 * 1000).unref();

app.post('/api/admin/login', async (req, res) => {
  if (!ADMIN_PASSCODE) return res.status(503).json({ error: 'Admin portal not configured.' });
  const ip = req.ip || 'unknown';
  if (recentFails(ip) >= 5 || globalFails.length >= 30) {
    return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  }
  const supplied = String((req.body || {}).passcode || '').slice(0, 256);
  const ok = crypto.timingSafeEqual(sha(supplied), sha(ADMIN_PASSCODE));
  if (!ok) {
    const now = Date.now();
    fails.set(ip, (fails.get(ip) || []).concat(now));
    globalFails.push(now);
    await new Promise((r) => setTimeout(r, 600));  // slow down guessing
    return res.status(401).json({ error: 'Incorrect passcode.' });
  }
  fails.delete(ip);
  res.cookie(COOKIE, makeToken(), Object.assign({ maxAge: SESSION_MS }, cookieOpts));
  res.json({ ok: true });
});

app.post('/api/admin/logout', (req, res) => {
  const t = parseToken(req.signedCookies[COOKIE]);
  if (t) revoked.set(t.nonce, t.issued + SESSION_MS);
  res.clearCookie(COOKIE, cookieOpts);
  res.json({ ok: true });
});

app.get('/api/admin/session', (req, res) => {
  res.json({ signedIn: !!ADMIN_PASSCODE && validToken(req.signedCookies[COOKIE]) });
});

// ---- uploads ---------------------------------------------------------------
const ALLOWED = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
};
const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm'];
const VIDEO_EXT = ['mp4', 'mov', 'webm'];
const MEDIA_NAME = /^[a-f0-9]{20}\.(jpg|png|webp|mp4|mov|webm)$/;

function extOf(name) {
  return String(name || '').split('.').pop().toLowerCase();
}

// Some browsers (notably on Windows) send application/octet-stream instead of a
// real mimetype, so fall back to the file extension before rejecting.
function typeFor(file) {
  if (ALLOWED[file.mimetype]) return ALLOWED[file.mimetype];
  const ext = extOf(file.originalname);
  return ALLOWED_EXT.includes(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : null;
}

// Check the file's real contents (magic bytes), not just its name/mimetype,
// so a renamed script or HTML file can never be stored as "media".
function sniff(fullPath) {
  let buf = Buffer.alloc(16);
  let fd;
  try {
    fd = fs.openSync(fullPath, 'r');
    fs.readSync(fd, buf, 0, 16, 0);
  } catch (e) { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', kind: 'photo' };
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', kind: 'photo' };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', kind: 'photo' };
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { ext: 'webm', kind: 'video' };
  const box = buf.toString('latin1', 4, 8);
  if (box === 'ftyp') {
    const brand = buf.toString('latin1', 8, 12);
    return { ext: brand === 'qt  ' ? 'mov' : 'mp4', kind: 'video' };
  }
  if (['moov', 'mdat', 'wide', 'free', 'skip'].includes(box)) return { ext: 'mov', kind: 'video' };
  return null;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = typeFor(file) || 'bin';
      // random name — never trust the uploaded filename on disk
      cb(null, `${crypto.randomBytes(10).toString('hex')}.${ext}`);
    },
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 20, fields: 10, fieldSize: 1024 },
  fileFilter: (req, file, cb) => {
    if (!typeFor(file)) {
      return cb(new Error('Only JPG, PNG, WEBP, MP4, MOV and WEBM are allowed.'));
    }
    cb(null, true);
  },
});

function uploadError(err) {
  if (err && err.code === 'LIMIT_FILE_SIZE') return `Each file must be under ${MAX_UPLOAD_MB} MB.`;
  if (err && err.code === 'LIMIT_FILE_COUNT') return 'Up to 20 files at a time.';
  if (err && /Only JPG/.test(err.message)) return err.message;
  return 'Upload failed.';
}

app.post('/api/admin/upload', requireAdmin, (req, res) => {
  upload.array('files', 20)(req, res, (err) => {
    const files = req.files || [];
    const discard = () => files.forEach((f) => fs.unlink(f.path, () => {}));
    if (err) { discard(); return res.status(400).json({ error: uploadError(err) }); }

    const brandId = Number(req.body.brandId);
    const brand = store.listBrands().find((b) => b.id === brandId);
    if (!brand) { discard(); return res.status(400).json({ error: 'Unknown brand.' }); }

    // verify every file's real contents before saving any of them
    const checked = files.map((f) => ({ f, real: sniff(f.path) }));
    if (checked.some((c) => !c.real)) {
      discard();
      return res.status(400).json({ error: 'One of those files isn’t a real image or video.' });
    }

    const added = checked.map(({ f, real }) => {
      let filename = f.filename;
      const want = filename.replace(/\.[a-z0-9]+$/, '.' + real.ext);
      if (want !== filename) {                // extension didn't match contents: fix it
        fs.renameSync(f.path, path.join(UPLOAD_DIR, want));
        filename = want;
      }
      return store.addMedia({
        brandId,
        kind: real.kind,
        filename,
        original: String(f.originalname || '').slice(0, 120),
        bytes: f.size,
      });
    });

    res.json({ ok: true, added });
  });
});

// single image for Brand Reports (logo, creator photo, post thumbnail): photos only, no video
app.post('/api/admin/upload-image', requireAdmin, (req, res) => {
  upload.single('file')(req, res, (err) => {
    const f = req.file;
    const discard = () => { if (f) fs.unlink(f.path, () => {}); };
    if (err) { discard(); return res.status(400).json({ error: uploadError(err) }); }
    if (!f) return res.status(400).json({ error: 'No file received.' });
    const real = sniff(f.path);
    if (!real || real.kind !== 'photo') { discard(); return res.status(400).json({ error: 'That isn\u2019t a JPG, PNG or WEBP image.' }); }
    let filename = f.filename;
    const want = filename.replace(/\.[a-z0-9]+$/, '.' + real.ext);
    if (want !== filename) { fs.renameSync(f.path, path.join(UPLOAD_DIR, want)); filename = want; }
    res.json({ ok: true, filename, url: '/media/' + filename });
  });
});

// ---- admin data ------------------------------------------------------------
app.get('/api/admin/brands', requireAdmin, (req, res) => {
  const brands = store.listBrands().map((b) => ({
    ...b,
    media: store.listMedia(b.id),
  }));
  res.json({ brands });
});

app.post('/api/admin/brands', requireAdmin, (req, res) => {
  const name = String((req.body || {}).name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!name) return res.status(400).json({ error: 'Name is required.' });
  if (name.length > 60) return res.status(400).json({ error: 'That name is too long.' });
  try {
    store.addBrand(name);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.code === 'DUPLICATE' ? e.message : 'Could not add that brand.' });
  }
});

function unlinkMedia(filename) {
  if (MEDIA_NAME.test(filename)) fs.unlink(path.join(UPLOAD_DIR, filename), () => {});
}

app.delete('/api/admin/brands/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  store.listMedia(id).forEach((m) => unlinkMedia(m.filename));
  store.deleteBrand(id);
  res.json({ ok: true });
});

app.delete('/api/admin/media/:id', requireAdmin, (req, res) => {
  const item = store.getMedia(Number(req.params.id));
  if (!item) return res.status(404).json({ error: 'Not found.' });
  unlinkMedia(item.filename);
  store.deleteMedia(item.id);
  res.json({ ok: true });
});

// ---- public ----------------------------------------------------------------
// What the live site reads to render brand photos and videos
app.get('/api/media', (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ media: store.publicMediaMap(), path: '/media/' });
});

// serve uploaded files (read-only, strict names only, no directory listing)
app.get('/media/:file', (req, res) => {
  const file = String(req.params.file || '');
  if (!MEDIA_NAME.test(file)) return res.status(404).end();
  const full = path.join(UPLOAD_DIR, file);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  res.sendFile(full);
});

// ---- contact ---------------------------------------------------------------
// Unused: the site's forms post to /api/submissions below.
app.post('/api/contact', (req, res) => {
  res.status(501).json({ error: 'Contact endpoint not wired up yet.' });
});

// ---- form submissions (Brands contact, Talents apply, Affiliates sign-up) ---
// Each form is saved to the admin inbox first, then emailed to NOTIFY_TO
// (default hello@campuscreators.ca) when RESEND_API_KEY is set. See mailer.js.
const submissions = require('./submissions');       // DATA_DIR is defined near the top
app.use(submissions({ requireAdmin, dataDir: DATA_DIR, onSubmit: mailer.notifySubmission }));

// ---- Campus Ambassadors (Talents page) -------------------------------------
const roster = require('./roster');
const rosterRouter = roster({ requireAdmin, dataDir: DATA_DIR });
app.use(rosterRouter);

// ---- The Work case studies (Brands page) -----------------------------------
const cases = require('./cases');
app.use(cases({ requireAdmin, dataDir: DATA_DIR }));

// ---- Brand Reports: private passcode-protected pages for one brand ---------
const reports = require('./reports');
const reportsRouter = reports({ requireAdmin, dataDir: DATA_DIR, secret: SESSION_SECRET, secure: PROD });
app.use(reportsRouter);

// ---- Discovered creators: what Creator Search sent (admin only) -------------
if (discovered) app.use(discovered.admin);

// ---- Workspace: named logins, campaigns, creators and brands ----------------
// Staff use /workspace, ambassadors apply at /join, ambassadors and brands sign in at /portal.
// Anyone signed in to /admin with the passcode is treated as an owner there.
// If it fails to start (e.g. Node older than 22.5), the rest of the site still runs.
try {
  const workspace = require('./workspace');
  app.use(workspace({
    dataDir: DATA_DIR,
    secure: PROD,
    getRoster: () => rosterRouter.readAll(),
    reportsApi: reportsRouter.api,
    notifyStaff: mailer.notifyStaff,
    siteUrl: SITE_URL,
    notifyWindowMs: Math.max(0.01, Number(process.env.WORKSPACE_EMAIL_MINUTES || 3)) * 60 * 1000,   // how long to group Workspace emails
    isAdmin: (req) => !!ADMIN_PASSCODE && validToken(req.signedCookies[COOKIE]),
  }));
} catch (e) {
  console.error('[warn] Workspace is switched off:', e.message);
}

// ---- static ----------------------------------------------------------------
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /workspace\nDisallow: /portal\nDisallow: /report/\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
});

// sitemap: the two public pages, dated by when their HTML last changed
const PAGES = [['/', 'index.html', '1.0'], ['/talents', 'talents.html', '0.8'], ['/join', 'join.html', '0.6'], ['/affiliates', 'affiliates.html', '0.6']];
app.get('/sitemap.xml', (req, res) => {
  const urls = PAGES.map(([loc, file, pri]) => {
    let mod = '';
    try { mod = fs.statSync(path.join(__dirname, 'public', file)).mtime.toISOString().slice(0, 10); } catch (e) {}
    return `  <url><loc>${SITE_URL}${loc}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}<priority>${pri}</priority></url>`;
  }).join('\n');
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
});

// clean URLs: /talents is the real address; old .html addresses redirect to it
app.get('/talents.html', (req, res) => res.redirect(301, '/talents' + (req._parsedUrl.search || '')));
app.get(['/creators', '/creators/'], (req, res) => res.redirect(301, '/talents'));   // old Wix page
app.get('/index.html', (req, res) => res.redirect(301, '/' + (req._parsedUrl.search || '')));
app.get(['/talents', '/talents/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', 'talents.html'));
});
// legal pages: the site footer links to /privacy and /terms, so those clean addresses must work
// (the .html addresses stay as they are in case anything external already links to them)
app.get(['/privacy', '/privacy/'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(__dirname, 'public', 'privacy.html')); });
app.get(['/terms', '/terms/'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(__dirname, 'public', 'terms.html')); });
// the affiliate sign-up page (its form saves to the Affiliate applications inbox in the admin)
app.get('/affiliates.html', (req, res) => res.redirect(301, '/affiliates' + (req._parsedUrl.search || '')));
app.get(['/affiliates', '/affiliates/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', 'affiliates.html'));
});

// Server code must never be downloadable, even if it's copied into public/ by mistake.
const SERVER_FILES = /\/(server|db|submissions|roster|cases|reports|transfer-media|backup-live-media)\.js$|\/package(-lock)?\.json$|\.(env|map|log|bak)$/i;
app.use((req, res, next) => {
  if (SERVER_FILES.test(req.path)) return res.status(404).end();
  next();
});

// Workspace pages: staff app, ambassador sign-up, and the sign-in / portal for ambassadors and brands
function sendPrivate(file, indexable) {
  return (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!indexable) res.set('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(__dirname, 'public', file));
  };
}
app.get(['/workspace', '/workspace/', '/workspace.html'], sendPrivate('workspace.html'));
app.get(['/portal', '/portal/', '/portal.html'], sendPrivate('portal.html'));
app.get(['/join', '/join/', '/join.html'], sendPrivate('join.html', true));

function sendAdmin(req, res) {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
}
app.get(['/admin', '/admin.html'], sendAdmin);

app.use(express.static(path.join(__dirname, 'public'), {
  dotfiles: 'deny',
  index: 'index.html',
  extensions: false,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.set('Cache-Control', 'no-cache');
  },
}));

// any unmatched /api/* request should answer in JSON, not the HTML page
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

// Unknown pages: show the home page but with a real 404 status, so search
// engines don't index junk URLs as duplicates of the home page.
app.get('*', (req, res) => {
  res.status(404).set('X-Robots-Tag', 'noindex');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// never leak internals: log the real error, send a generic message
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'That was too large.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request.' });
  console.error('[error]', err);
  res.status(500).json({ error: 'Server error.' });
});

app.listen(PORT, () => {
  console.log(`Campus Creators running on port ${PORT}`);
  console.log(`Uploads: ${UPLOAD_DIR}`);
});
