// ============================================================
// Workspace database (SQLite via node:sqlite, built into Node 22.5+, so there
// is nothing native to compile). One file, workspace.db, in the data folder
// (on Railway: the /data volume).
//
//   managers          staff logins (named, with their own password)
//   talent_accounts   campus ambassador logins (sign up at /signup, staff approve)
//   brand_accounts    brand logins (staff create them)
//   portal_sessions   signed-in ambassador and brand browsers (hashed tokens)
//   password_resets   one-hour reset links
//   workspace_campaigns  campaigns, with their creators and submissions as JSON
//   drive_uploads     uploads in progress
// ============================================================
const path = require('path');
const fs = require('fs');

function open(dataDir) {
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); }
  catch (e) { throw new Error('node:sqlite is missing: the Workspace needs Node 22.5 or newer (running ' + process.version + ').'); }
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'workspace.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS managers (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT UNIQUE NOT NULL,
      passwordHash  TEXT NOT NULL,
      notes         TEXT NOT NULL DEFAULT '',
      createdAt     TEXT NOT NULL
    );

    -- talent_id is plain TEXT on purpose (the roster is a JSON file): a stale id just reads as "not linked".
    CREATE TABLE IF NOT EXISTS talent_accounts (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
      passwordHash  TEXT NOT NULL,
      name          TEXT NOT NULL,
      platform      TEXT NOT NULL DEFAULT '',
      handle        TEXT NOT NULL DEFAULT '',
      niche         TEXT NOT NULL DEFAULT '',
      status        TEXT NOT NULL DEFAULT 'pending',
      talent_id     TEXT,
      createdAt     TEXT NOT NULL,
      lastLoginAt   TEXT,
      reviewedAt    TEXT,
      passwordChangedAt TEXT,
      mediaKitRequestedAt TEXT
    );

    CREATE TABLE IF NOT EXISTS brand_accounts (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
      passwordHash  TEXT NOT NULL,
      contactName   TEXT NOT NULL DEFAULT '',
      brandName     TEXT NOT NULL,
      reportIds     TEXT NOT NULL DEFAULT '[]',
      campaignIds   TEXT NOT NULL DEFAULT '[]',
      active        INTEGER NOT NULL DEFAULT 1,
      createdAt     TEXT NOT NULL,
      lastLoginAt   TEXT,
      passwordChangedAt TEXT
    );

    CREATE TABLE IF NOT EXISTS portal_sessions (
      tokenHash   TEXT PRIMARY KEY,
      kind        TEXT NOT NULL,
      accountId   INTEGER NOT NULL,
      expiresAt   INTEGER NOT NULL,
      createdAt   TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_portal_sessions_account ON portal_sessions(kind, accountId);

    CREATE TABLE IF NOT EXISTS password_resets (
      tokenHash   TEXT PRIMARY KEY,
      kind        TEXT NOT NULL,
      accountId   INTEGER NOT NULL,
      expiresAt   INTEGER NOT NULL
    );

    -- creators: [{ ref: 'r:<roster id>' | 'a:<account id>', name, submitted, approved, addedAt, joinedAt, requestedAt, progressAt, folderId }]
    -- submissions: [{ id, ref, by, name, size, mime, fileId, fileKey, link, kind, at, state, note, review, client, thread, ... }]
    CREATE TABLE IF NOT EXISTS workspace_campaigns (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      brandName     TEXT NOT NULL,
      approver      TEXT NOT NULL DEFAULT '',
      deadline      TEXT NOT NULL DEFAULT '',
      deliverables  INTEGER NOT NULL DEFAULT 0,
      owner         TEXT NOT NULL DEFAULT '',
      platforms     TEXT NOT NULL DEFAULT '[]',
      brief         TEXT NOT NULL DEFAULT '',
      requirements  TEXT NOT NULL DEFAULT '[]',
      status        TEXT NOT NULL DEFAULT 'draft',
      creators      TEXT NOT NULL DEFAULT '[]',
      reportId      TEXT,
      createdBy     TEXT NOT NULL DEFAULT '',
      createdAt     TEXT NOT NULL,
      updatedAt     TEXT NOT NULL,
      brandReviews  TEXT NOT NULL DEFAULT '[]',
      openToAll     INTEGER NOT NULL DEFAULT 0,
      driveFolderId TEXT,
      driveFolderUrl TEXT,
      driveError    TEXT,
      submissions   TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS drive_uploads (
      id          TEXT PRIMARY KEY,
      accountId   INTEGER NOT NULL,
      campaignId  INTEGER NOT NULL,
      ref         TEXT NOT NULL,
      session     TEXT NOT NULL,
      name        TEXT NOT NULL,
      size        INTEGER NOT NULL,
      mime        TEXT NOT NULL DEFAULT '',
      replaces    TEXT,
      received    INTEGER NOT NULL DEFAULT 0,
      createdAt   TEXT NOT NULL
    );
  `);
  // added later: the password staff last sent this brand, encrypted (vault.js); '' when there is none to show
  if (!db.prepare('PRAGMA table_info(brand_accounts)').all().some((c) => c.name === 'sentPassword')) {
    db.exec(`ALTER TABLE brand_accounts ADD COLUMN sentPassword TEXT NOT NULL DEFAULT ''`);
  }
  // added later: who can take part in a campaign ('invite' | 'open' | 'request'), which replaced openToAll,
  // and who asked: [{ accountId, name, at, state: 'pending' | 'declined', decidedAt, by }] (approved ones move to creators)
  if (!db.prepare('PRAGMA table_info(workspace_campaigns)').all().some((c) => c.name === 'access')) {
    db.exec(`
      ALTER TABLE workspace_campaigns ADD COLUMN joinRequests TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE workspace_campaigns ADD COLUMN access TEXT NOT NULL DEFAULT 'invite';
      UPDATE workspace_campaigns SET access = 'open' WHERE openToAll = 1;
    `);
  }
  // brxdge-style helper: db.transaction(fn) returns a function that runs fn inside BEGIN/COMMIT
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN');
    try { const r = fn(...args); db.exec('COMMIT'); return r; }
    catch (e) { try { db.exec('ROLLBACK'); } catch (_) { /* already rolled back */ } throw e; }
  };
  return db;
}

module.exports = { open };
