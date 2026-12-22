// ============================================================
// Campus Creators Workspace: the same Campaign Workspace as the BRXDGE
// site, ported over. Staff sign in at /signin (or with the admin passcode),
// ambassadors sign up at /signup and use /account, brands sign in at
// /signin/brand. Everything is under /api.
//
//   workspace/db.js        the SQLite tables
//   workspace/portal.js    ambassador + brand accounts, uploads, brand review, threads
//   workspace/campaigns.js campaigns, creators on them, submissions, internal review
//   workspace/vault.js     the passwords staff sent brands, encrypted, so they can be sent again
//   workspace/files.js     content kept on the server's own disk (the Drive fallback)
//   workspace/drive.js     optional Google Drive storage
//   workspace/staff.js     staff logins (bearer tokens), team, inbox
//   workspace/reports.js   brand reports for the Workspace, built on reports.json
// ============================================================
const express = require('express');
const path = require('path');
const { open } = require('./db');

module.exports = function workspace(opts = {}) {
  const router = express.Router();
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  process.env.DATA_DIR = process.env.DATA_DIR || dataDir;
  const db = open(dataDir);
  const roster = require('./roster-adapter')(opts.getRoster, opts.rosterApi);
  const reports = require('./reports')({ api: opts.reportsApi });

  // the Workspace is private: never cached, never indexed
  router.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  router.use('/api', express.json({ limit: '1mb' }));

  const staff = require('./staff')(router, { db, isAdmin: opts.isAdmin, passcode: opts.passcode, submissions: opts.submissionsApi });
  const sendEmail = opts.mailer && opts.mailer.enabled
    ? ({ to, subject, text }) => (to ? opts.mailer.sendOutreach({ to, subject, text }) : opts.mailer.notifyStaff(subject, text))
    : null;

  const vault = require('./vault')(opts.secret);
  require('./portal')(router, { db, vault, requireAuth: staff.requireAuth, sendEmail, roster, reports: reports.store, messageList: staff.messageList });
  require('./campaigns')(router, { db, requireAuth: staff.requireAuth, roster, reports: reports.store });
  reports.routes(router, { db, requireAuth: staff.requireAuth, roster });
  router.requireAuth = staff.requireAuth;
  router.listManagers = () => db.prepare('SELECT username, createdAt FROM managers ORDER BY createdAt ASC').all();   // used by the Network's team access screen
  return router;
};
