// ============================================================
// Workspace database (SQLite via node:sqlite, built into Node 22.5+, so there
// is nothing native to compile). One file, workspace.db, in the same data
// folder as the JSON stores (on Railway: the /data volume).
//
// users      everyone who can sign in: staff, campus ambassadors, brands
// creators   ambassador profiles (a profile can exist without a login)
// brands     companies; a brand's logins are users with brand_id set
// campaigns  one job for one brand
// campaign_creators  which creators are on which campaign
// sessions   signed-in browsers (only a hash of the token is stored)
// activity   the "what happened" feed on the Overview
// ============================================================
const path = require('path');
const fs = require('fs');

function open(dataDir) {
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); }
  catch (e) { throw new Error('node:sqlite is missing: the Workspace needs Node 22.5 or newer (running ' + process.version + ').'); }
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'workspace.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      contact_name TEXT NOT NULL DEFAULT '',
      contact_email TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('staff','creator','brand')),
      staff_role TEXT NOT NULL DEFAULT '' CHECK (staff_role IN ('','owner','manager')),
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
      brand_id INTEGER REFERENCES brands(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      last_login TEXT
    );
    CREATE TABLE IF NOT EXISTS creators (
      id INTEGER PRIMARY KEY,
      user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      school TEXT NOT NULL DEFAULT '',
      program TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      instagram TEXT NOT NULL DEFAULT '',
      tiktok TEXT NOT NULL DEFAULT '',
      youtube TEXT NOT NULL DEFAULT '',
      followers INTEGER NOT NULL DEFAULT 0,
      focus TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','paused')),
      source TEXT NOT NULL DEFAULT 'staff',
      roster_id INTEGER UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','completed','cancelled')),
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT NOT NULL DEFAULT '',
      total_rate REAL,
      brief TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campaign_creators (
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      PRIMARY KEY (campaign_id, creator_id)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY,
      text TEXT NOT NULL,
      who TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    -- one piece of content a creator posts for a campaign; every re-upload is a new version of the same item
    CREATE TABLE IF NOT EXISTS content (
      id INTEGER PRIMARY KEY,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
      platform TEXT NOT NULL DEFAULT 'Instagram',
      caption TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','changes_requested','with_client','approved')),
      changes_from TEXT NOT NULL DEFAULT '' CHECK (changes_from IN ('','staff','client')),
      checklist TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS content_files (
      id INTEGER PRIMARY KEY,
      content_id INTEGER NOT NULL REFERENCES content(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      file TEXT NOT NULL,
      original TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL,
      bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (content_id, version)
    );
    CREATE TABLE IF NOT EXISTS content_feedback (
      id INTEGER PRIMARY KEY,
      content_id INTEGER NOT NULL REFERENCES content(id) ON DELETE CASCADE,
      from_role TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_content_campaign ON content(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_content_creator ON content(creator_id);
    CREATE INDEX IF NOT EXISTS idx_content_status ON content(status);
    CREATE INDEX IF NOT EXISTS idx_files_content ON content_files(content_id);
    CREATE INDEX IF NOT EXISTS idx_feedback_content ON content_feedback(content_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_brand ON campaigns(brand_id);
    CREATE INDEX IF NOT EXISTS idx_cc_creator ON campaign_creators(creator_id);
    CREATE INDEX IF NOT EXISTS idx_users_brand ON users(brand_id);
  `);
  // later additions to existing tables (CREATE TABLE IF NOT EXISTS won't add columns to a database that already exists)
  const has = (t, col) => db.prepare(`PRAGMA table_info(${t})`).all().some((c) => c.name === col);
  if (!has('content', 'post_url')) db.exec("ALTER TABLE content ADD COLUMN post_url TEXT NOT NULL DEFAULT ''");
  return db;
}

// tiny helpers so route code stays short
function helpers(db) {
  const now = () => new Date().toISOString();
  return {
    now,
    all: (sql, ...p) => db.prepare(sql).all(...p),
    get: (sql, ...p) => db.prepare(sql).get(...p),
    run: (sql, ...p) => db.prepare(sql).run(...p),
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; }
      catch (e) { try { db.exec('ROLLBACK'); } catch (_) {} throw e; }
    },
    log(text, who) { db.prepare('INSERT INTO activity (text, who, created_at) VALUES (?,?,?)').run(text, who || '', now()); },
  };
}

module.exports = { open, helpers };
