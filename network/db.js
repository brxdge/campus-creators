// ============================================================
// Network database (SQLite via node:sqlite, built into Node 22.5+). One file,
// network.db, in the data folder (on Railway: the /data volume). It is kept
// apart from workspace.db on purpose: nothing here can touch campaigns,
// accounts or reports.
//
//   net_people            one row per creator / ambassador / affiliate
//   net_accounts          their social accounts (one row per platform)
//   net_partnerships      brands they have worked with, current deals, exclusivity
//   net_notes             internal notes (who wrote them, when)
//   net_options           categories and tags the team adds as they go
//   net_shortlists        campaign shortlists, and the people on each
//   net_access            which staff login has which network role
//   net_settings          the role permission grid
//   net_log               who did what (exports, imports, edits, access changes)
//   net_imports           spreadsheet imports, so one can be undone
// ============================================================
const path = require('path');
const fs = require('fs');

// The kinds of information, in the order the Team access screen shows them.
const GROUPS = {
  basics: { label: 'Profile basics', hint: 'Name, location, socials, niche, availability' },
  performance: { label: 'Performance & audience', hint: 'Views, reach, engagement, insights, past campaigns' },
  contact: { label: 'Contact details', hint: 'Email, phone, preferred contact' },
  rates: { label: 'Rates', hint: 'Deliverable and hourly rates' },
  notes: { label: 'Internal notes', hint: 'Team comments, exclusivity reminders' },
  affiliate: { label: 'Affiliate tracking & payouts', hint: 'Links, referrals, payout terms and status' },
  demographics: { label: 'Private demographics', hint: 'Gender and ethnicity, only if the person shared them' },
};
const LEVELS = ['none', 'view', 'view_export', 'edit', 'edit_export'];
const ROLES = ['admin', 'manager', 'coordinator', 'viewer'];
const ROLE_LABEL = { admin: 'Admin', manager: 'Manager', coordinator: 'Coordinator', viewer: 'Viewer' };
const DEFAULT_PERMS = {
  admin: { basics: 'edit_export', performance: 'edit_export', contact: 'edit_export', rates: 'edit_export', notes: 'edit_export', affiliate: 'edit_export', demographics: 'edit' },
  manager: { basics: 'edit_export', performance: 'edit_export', contact: 'edit_export', rates: 'view_export', notes: 'edit', affiliate: 'view', demographics: 'none' },
  coordinator: { basics: 'edit_export', performance: 'view_export', contact: 'view', rates: 'none', notes: 'view', affiliate: 'none', demographics: 'none' },
  viewer: { basics: 'view', performance: 'view', contact: 'none', rates: 'none', notes: 'none', affiliate: 'none', demographics: 'none' },
};

const NETWORK_TYPES = ['creator', 'ambassador', 'affiliate'];
const PLATFORMS = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', twitch: 'Twitch', facebook: 'Facebook', x: 'X / Twitter', snapchat: 'Snapchat', other: 'Other' };
const AVAILABILITY = ['available', 'limited', 'unavailable'];

// Starting lists. Anything the team adds is stored in net_options and merged in.
const DEFAULT_OPTIONS = {
  niche: ['Lifestyle', 'Comedy', 'Fitness', 'Fashion', 'Sports', 'Gaming', 'Beauty', 'Food', 'Nightlife', 'Student life', 'Travel', 'Wellness', 'Tech'],
  industry: ['Online casinos', 'Sports betting', 'Alcohol', 'Non-alcoholic beverages', 'Food', 'Fitness', 'Wellness', 'Beauty', 'Fashion', 'Tech', 'Entertainment', 'Lifestyle', 'Retail', 'Travel', 'Education'],
  campaign: ['Sponsored posts', 'UGC', 'Stories', 'Livestreams', 'PR packages', 'In-person events', 'Sampling', 'Affiliate campaigns'],
  language: ['English', 'French', 'Spanish', 'Punjabi', 'Arabic', 'Mandarin', 'Hindi'],
  tag: [],
};

function open(dataDir) {
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); }
  catch (e) { throw new Error('node:sqlite is missing: the Network needs Node 22.5 or newer (running ' + process.version + ').'); }
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'network.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS net_people (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      types         TEXT NOT NULL DEFAULT '["creator"]',
      photo         TEXT,
      country       TEXT NOT NULL DEFAULT '',
      province      TEXT NOT NULL DEFAULT '',
      city          TEXT NOT NULL DEFAULT '',
      university    TEXT NOT NULL DEFAULT '',
      languages     TEXT NOT NULL DEFAULT '[]',
      age_range     TEXT NOT NULL DEFAULT '',
      adult         INTEGER,
      niches        TEXT NOT NULL DEFAULT '[]',
      tags          TEXT NOT NULL DEFAULT '[]',
      industries    TEXT NOT NULL DEFAULT '{}',
      campaign_types TEXT NOT NULL DEFAULT '[]',
      work_area     TEXT NOT NULL DEFAULT '',
      restricted_age INTEGER,
      restricted_location INTEGER,
      restricted_confirmed_at TEXT,
      availability  TEXT NOT NULL DEFAULT 'available',
      availability_note TEXT NOT NULL DEFAULT '',
      email         TEXT NOT NULL DEFAULT '',
      phone         TEXT NOT NULL DEFAULT '',
      contact_pref  TEXT NOT NULL DEFAULT '',
      audience      TEXT NOT NULL DEFAULT '{}',
      currency      TEXT NOT NULL DEFAULT 'CAD',
      rates         TEXT NOT NULL DEFAULT '[]',
      affiliate     TEXT NOT NULL DEFAULT '[]',
      gender        TEXT NOT NULL DEFAULT '',
      ethnicity     TEXT NOT NULL DEFAULT '',
      source        TEXT NOT NULL DEFAULT '',
      import_id     INTEGER,
      createdAt     TEXT NOT NULL,
      createdBy     TEXT NOT NULL DEFAULT '',
      updatedAt     TEXT NOT NULL,
      updatedBy     TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_net_people_import ON net_people(import_id);

    CREATE TABLE IF NOT EXISTS net_accounts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id  INTEGER NOT NULL REFERENCES net_people(id) ON DELETE CASCADE,
      platform   TEXT NOT NULL,
      label      TEXT NOT NULL DEFAULT '',
      handle     TEXT NOT NULL DEFAULT '',
      followers  INTEGER,
      avg_views  INTEGER,
      reach      INTEGER,
      eng_rate   REAL,
      checked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_net_accounts_person ON net_accounts(person_id);

    CREATE TABLE IF NOT EXISTS net_partnerships (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id  INTEGER NOT NULL REFERENCES net_people(id) ON DELETE CASCADE,
      brand      TEXT NOT NULL,
      campaign   TEXT NOT NULL DEFAULT '',
      type       TEXT NOT NULL DEFAULT '',
      status     TEXT NOT NULL DEFAULT 'past',
      period     TEXT NOT NULL DEFAULT '',
      exclusivity TEXT NOT NULL DEFAULT '',
      result     TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_net_partnerships_person ON net_partnerships(person_id);

    CREATE TABLE IF NOT EXISTS net_notes (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id  INTEGER NOT NULL REFERENCES net_people(id) ON DELETE CASCADE,
      author     TEXT NOT NULL,
      text       TEXT NOT NULL,
      at         TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_net_notes_person ON net_notes(person_id);

    CREATE TABLE IF NOT EXISTS net_options (
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      PRIMARY KEY (kind, name)
    );

    CREATE TABLE IF NOT EXISTS net_shortlists (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      brand         TEXT NOT NULL DEFAULT '',
      campaign_type TEXT NOT NULL DEFAULT '',
      status        TEXT NOT NULL DEFAULT 'draft',
      built_from    TEXT NOT NULL DEFAULT '[]',
      createdBy     TEXT NOT NULL DEFAULT '',
      createdAt     TEXT NOT NULL,
      updatedAt     TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS net_shortlist_people (
      shortlist_id INTEGER NOT NULL REFERENCES net_shortlists(id) ON DELETE CASCADE,
      person_id    INTEGER NOT NULL REFERENCES net_people(id) ON DELETE CASCADE,
      status       TEXT NOT NULL DEFAULT 'shortlisted',
      note         TEXT NOT NULL DEFAULT '',
      addedAt      TEXT NOT NULL,
      PRIMARY KEY (shortlist_id, person_id)
    );

    CREATE TABLE IF NOT EXISTS net_access (
      username  TEXT PRIMARY KEY,
      role      TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      updatedBy TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS net_settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS net_log (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      at        TEXT NOT NULL,
      who       TEXT NOT NULL,
      action    TEXT NOT NULL,
      detail    TEXT NOT NULL DEFAULT '',
      person_id INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_net_log_at ON net_log(at);
    CREATE TABLE IF NOT EXISTS net_imports (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      filename  TEXT NOT NULL,
      at        TEXT NOT NULL,
      who       TEXT NOT NULL,
      created   INTEGER NOT NULL DEFAULT 0,
      merged    INTEGER NOT NULL DEFAULT 0,
      skipped   INTEGER NOT NULL DEFAULT 0,
      undoneAt  TEXT
    );
  `);
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN');
    try { const r = fn(...args); db.exec('COMMIT'); return r; }
    catch (e) { try { db.exec('ROLLBACK'); } catch (_) { /* already rolled back */ } throw e; }
  };
  return db;
}

const J = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } };
const nowIso = () => new Date().toISOString();

module.exports = { open, J, nowIso, GROUPS, LEVELS, ROLES, ROLE_LABEL, DEFAULT_PERMS, NETWORK_TYPES, PLATFORMS, AVAILABILITY, DEFAULT_OPTIONS };
