// drive.js — Google Drive storage for campaign submissions.
//
// Each workspace campaign gets its own Drive folder (made when the campaign
// is created), and each creator on it gets a folder inside that. Creators
// upload from their account page; the file goes through our server to
// Drive in 8 MB pieces, so it works for big videos and creators don't need
// a Google account.
//
// Turned on by environment variables (Railway → the service → Variables):
//   GDRIVE_FOLDER_ID        the Drive folder every campaign folder goes in
// and ONE way to sign in to Google:
//   GDRIVE_SERVICE_ACCOUNT  a service account's JSON key (the whole JSON, or
//                           base64 of it). The folder must be in a shared
//                           drive the service account is a member of
//                           (service accounts have no storage of their own).
//   or GDRIVE_CLIENT_ID + GDRIVE_CLIENT_SECRET + GDRIVE_REFRESH_TOKEN
//                           OAuth for a Google account (e.g. info@…), whose
//                           storage the files then use.
// Optional: GDRIVE_MAX_UPLOAD_MB (default 2048).
// GDRIVE_API is for tests only: a stand-in for Google's servers.
//
// No packages: the service account's sign-in is a JWT signed with Node's
// crypto, and everything else is plain fetch.

const crypto = require('crypto');

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SCOPE = 'https://www.googleapis.com/auth/drive';
const CHUNK = 8 * 1024 * 1024; // must be a multiple of 256 KB
const TEST_BASE = (process.env.GDRIVE_API || '').replace(/\/+$/, '');
const API = TEST_BASE || 'https://www.googleapis.com';
const OAUTH_TOKEN_URL = TEST_BASE ? `${TEST_BASE}/token` : 'https://oauth2.googleapis.com/token';
const MAX_BYTES = Math.max(1, Number(process.env.GDRIVE_MAX_UPLOAD_MB) || 2048) * 1024 * 1024;

function serviceAccount() {
  const raw = (process.env.GDRIVE_SERVICE_ACCOUNT || '').trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(json);
    if (sa.client_email && sa.private_key) return sa;
  } catch (e) { /* reported below */ }
  console.error('GDRIVE_SERVICE_ACCOUNT is set but isn\'t a service account JSON key.');
  return null;
}
const SA = serviceAccount();
const OAUTH = process.env.GDRIVE_CLIENT_ID && process.env.GDRIVE_CLIENT_SECRET && process.env.GDRIVE_REFRESH_TOKEN
  ? { id: process.env.GDRIVE_CLIENT_ID, secret: process.env.GDRIVE_CLIENT_SECRET, refresh: process.env.GDRIVE_REFRESH_TOKEN } : null;
const ROOT = (process.env.GDRIVE_FOLDER_ID || '').trim();

const enabled = () => !!(ROOT && (SA || OAUTH));
if (ROOT && !SA && !OAUTH) console.warn('GDRIVE_FOLDER_ID is set, but no Google sign-in is (GDRIVE_SERVICE_ACCOUNT, or GDRIVE_CLIENT_ID/SECRET/REFRESH_TOKEN). Campaign Drive folders are off.');

const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let cached = { token: '', exp: 0 };
async function accessToken() {
  if (cached.token && Date.now() < cached.exp - 60e3) return cached.token;
  let body;
  let url = OAUTH_TOKEN_URL;
  if (SA) {
    const now = Math.floor(Date.now() / 1000);
    if (SA.token_uri && !TEST_BASE) url = SA.token_uri;
    const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = b64url(JSON.stringify({ iss: SA.client_email, scope: SCOPE, aud: url, iat: now, exp: now + 3600 }));
    const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(SA.private_key);
    body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64url(sig)}` });
  } else {
    body = new URLSearchParams({ grant_type: 'refresh_token', client_id: OAUTH.id, client_secret: OAUTH.secret, refresh_token: OAUTH.refresh });
  }
  const res = await fetch(url, { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Google sign-in failed (${res.status}${data.error ? `: ${data.error}` : ''})`);
  cached = { token: data.access_token, exp: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return cached.token;
}

async function call(method, path, { query = {}, json, headers = {} } = {}) {
  const qs = new URLSearchParams({ supportsAllDrives: 'true', ...query });
  const res = await fetch(`${API}${path}?${qs}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, ...(json ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}), ...headers },
    body: json ? JSON.stringify(json) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = (data.error && (data.error.message || data.error)) || res.statusText;
    throw new Error(`Google Drive said ${res.status}: ${msg}`);
  }
  return res;
}

// Drive allows almost any name; keep them tidy and short.
const folderName = (s) => String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'Untitled';

// A folder inside `parent` (the BRXDGE folder by default). Returns { id, url }.
async function createFolder(name, parent = ROOT) {
  const res = await call('POST', '/drive/v3/files', { query: { fields: 'id,webViewLink' }, json: { name: folderName(name), mimeType: FOLDER_MIME, parents: [parent] } });
  const f = await res.json();
  return { id: f.id, url: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}` };
}
async function rename(id, name) {
  await call('PATCH', `/drive/v3/files/${encodeURIComponent(id)}`, { query: { fields: 'id' }, json: { name: folderName(name) } });
}

// Move a file to the Drive bin (it can still be restored from there for 30 days).
async function trash(id) {
  await call('PATCH', `/drive/v3/files/${encodeURIComponent(id)}`, { query: { fields: 'id' }, json: { trashed: true } });
}

// Start a resumable upload into `parent`. Returns the session URL the
// pieces are sent to (kept on our server, never sent to the browser).
async function startUpload({ name, mime, size, parent }) {
  const qs = new URLSearchParams({ uploadType: 'resumable', supportsAllDrives: 'true', fields: 'id,name,mimeType,size,webViewLink' });
  const res = await fetch(`${API}/upload/drive/v3/files?${qs}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mime || 'application/octet-stream',
      'X-Upload-Content-Length': String(size),
    },
    body: JSON.stringify({ name: String(name).slice(0, 200), parents: [parent] }),
  });
  const loc = res.headers.get('location');
  if (!res.ok || !loc) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Google Drive said ${res.status}: ${(data.error && data.error.message) || 'no upload session'}`);
  }
  return loc;
}

// Send bytes [start, start + buf.length) of a `total`-byte file. Returns
// { done: false, next } while more is needed, { done: true, file } at the end.
async function sendPiece(session, buf, start, total) {
  const end = start + buf.length - 1;
  const res = await fetch(session, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Length': String(buf.length), 'Content-Range': `bytes ${start}-${end}/${total}` },
    body: buf,
  });
  if (res.status === 308) {
    const m = /bytes=0-(\d+)/.exec(res.headers.get('range') || '');
    return { done: false, next: m ? Number(m[1]) + 1 : 0 };
  }
  if (res.ok) return { done: true, file: await res.json() };
  const text = await res.text().catch(() => '');
  const err = new Error(`Google Drive said ${res.status} while uploading`);
  err.status = res.status;
  err.detail = text.slice(0, 300);
  throw err;
}

// ---- folders saved on a workspace campaign ----
// Made the first time they're needed and remembered, so a campaign (and each
// creator on it) has exactly one. `inflight` stops two requests at the same
// moment from making two.
const inflight = new Map();
function once(key, fn) {
  if (!inflight.has(key)) inflight.set(key, fn().finally(() => inflight.delete(key)));
  return inflight.get(key);
}
const campaignFolderName = (c) => `${c.brandName} · ${c.name}`;

// The campaign's folder id. A failure is saved on the campaign (driveError)
// so the team sees why, and thrown.
function campaignFolder(db, id) {
  return once(`c${id}`, async () => {
    const c = db.prepare(`SELECT id, name, brandName, driveFolderId FROM workspace_campaigns WHERE id = ?`).get(id);
    if (!c) throw new Error('That campaign no longer exists.');
    if (c.driveFolderId) return c.driveFolderId;
    try {
      const f = await createFolder(campaignFolderName(c));
      db.prepare(`UPDATE workspace_campaigns SET driveFolderId = ?, driveFolderUrl = ?, driveError = NULL WHERE id = ?`).run(f.id, f.url, c.id);
      return f.id;
    } catch (e) {
      db.prepare(`UPDATE workspace_campaigns SET driveError = ? WHERE id = ?`).run(String(e.message).slice(0, 300), c.id);
      throw e;
    }
  });
}

// A creator's folder inside the campaign's, saved on their entry in
// `creators` as folderId. Returns null if they're not on the campaign.
function creatorFolder(db, id, ref) {
  return once(`c${id}:${ref}`, async () => {
    const parent = await campaignFolder(db, id);
    const read = () => {
      const row = db.prepare(`SELECT creators FROM workspace_campaigns WHERE id = ?`).get(id);
      let list = [];
      try { list = JSON.parse((row && row.creators) || '[]'); } catch (e) { /* empty */ }
      return Array.isArray(list) ? list : [];
    };
    const me = read().find((x) => x.ref === ref);
    if (!me) return null;
    if (me.folderId) return me.folderId;
    const f = await createFolder(me.name || 'Creator', parent);
    // read again: the list may have changed while Drive answered
    const list = read();
    const x = list.find((y) => y.ref === ref);
    if (!x) return null;
    x.folderId = f.id;
    db.prepare(`UPDATE workspace_campaigns SET creators = ? WHERE id = ?`).run(JSON.stringify(list), id);
    return f.id;
  });
}

// A file's bytes (the whole file, or just the part a Range header asks for,
// which is how a video player seeks). Returns the fetch Response, to stream.
async function download(id, range) {
  return call('GET', `/drive/v3/files/${encodeURIComponent(id)}`, { query: { alt: 'media' }, headers: range ? { Range: range } : {} });
}

module.exports = {
  enabled, download, createFolder, rename, trash, startUpload, sendPiece, campaignFolder, creatorFolder, campaignFolderName,
  CHUNK, MAX_BYTES, root: () => ROOT,
};
