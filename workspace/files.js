// Content files kept on the server's own storage (the Railway volume),
// used when Google Drive isn't connected. Same shape as the Drive upload in
// drive.js: start one, then send it in pieces (8 MB each) until it's all there.
//
//   GDRIVE not set  -> files land here, in <volume>/submissions/<campaign>/
//   LOCAL_MAX_UPLOAD_MB   the biggest file taken (default 1024)
//   LOCAL_MIN_FREE_MB     disk space always kept free (default 512)

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'submissions');
const CHUNK = 8 * 1024 * 1024; // the same as Drive, so the page sends the same way
const MAX_BYTES = Math.max(1, Number(process.env.LOCAL_MAX_UPLOAD_MB) || 1024) * 1024 * 1024;
const KEEP_FREE = Math.max(0, Number(process.env.LOCAL_MIN_FREE_MB) || 512) * 1024 * 1024;
const PREFIX = 'local:';

// what a file is served as, by its ending (never by what the browser said it was)
const TYPES = {
  mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', webm: 'video/webm', avi: 'video/x-msvideo', mkv: 'video/x-matroska', '3gp': 'video/3gpp',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
};
const extOf = (name) => { const m = /\.([a-z0-9]{1,5})$/i.exec(String(name || '')); return m && TYPES[m[1].toLowerCase()] ? m[1].toLowerCase() : 'bin'; };
const typeOf = (key) => TYPES[extOf(key)] || 'application/octet-stream';

const isLocal = (session) => String(session || '').startsWith(PREFIX);
const KEY = /^\d+\/[a-f0-9]{32}\.[a-z0-9]{1,5}$/;
const abs = (key) => (KEY.test(key) ? path.join(ROOT, key) : null);
const part = (session) => { const k = String(session).slice(PREFIX.length); return abs(k) && `${abs(k)}.part`; };

function freeBytes() {
  try { const s = fs.statfsSync(fs.existsSync(ROOT) ? ROOT : path.dirname(ROOT)); return Number(s.bavail) * Number(s.bsize); } catch (e) { return Infinity; }
}

// Starts a file for a campaign. Returns the session text to keep with the upload.
function start({ campaignId, name, size }) {
  if (freeBytes() < size + KEEP_FREE) { const e = new Error('The server is out of space.'); e.code = 'FULL'; throw e; }
  const key = `${Number(campaignId)}/${crypto.randomBytes(16).toString('hex')}.${extOf(name)}`;
  fs.mkdirSync(path.dirname(path.join(ROOT, key)), { recursive: true });
  fs.writeFileSync(`${path.join(ROOT, key)}.part`, '');
  return PREFIX + key;
}

// Adds the piece that starts at byte `start`. { done:false, next } until the
// last one, then { done:true, file:{ key } }.
function piece(session, buf, start, total) {
  const p = part(session);
  if (!p) throw Object.assign(new Error('bad upload'), { status: 404 });
  let have;
  try { have = fs.statSync(p).size; } catch (e) { throw Object.assign(new Error('upload gone'), { status: 410 }); }
  if (have !== start) return { done: false, next: have };
  fs.appendFileSync(p, buf);
  const next = start + buf.length;
  if (next < total) return { done: false, next };
  fs.renameSync(p, p.slice(0, -'.part'.length));
  return { done: true, file: { key: String(session).slice(PREFIX.length) } };
}

function discard(session) { const p = isLocal(session) && part(session); if (p) fs.rmSync(p, { force: true }); }
function removeFile(key) { const p = abs(key); if (p) fs.rmSync(p, { force: true }); }
function removeCampaign(id) { fs.rmSync(path.join(ROOT, String(Number(id))), { recursive: true, force: true }); }

module.exports = { CHUNK, MAX_BYTES, isLocal, start, piece, discard, removeFile, removeCampaign, abs, typeOf };
