// People: reading rows into objects, cleaning what the team types in, saving, and
// hiding whatever a role is not allowed to see. Every group of information (basics,
// performance, contact, rates, notes, affiliate, demographics) has its own permission,
// and the filtering lives here so no route can forget it.
const { J, nowIso, NETWORK_TYPES, PLATFORMS, AVAILABILITY } = require('./db');

const canView = (lvl) => !!lvl && lvl !== 'none';
const canEdit = (lvl) => lvl === 'edit' || lvl === 'edit_export';
const canExport = (lvl) => lvl === 'view_export' || lvl === 'edit_export';

/* ---------- cleaning ---------- */
const str = (max) => (v) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const list = (maxItems, maxLen) => (v) => {
  const src = Array.isArray(v) ? v : String(v == null ? '' : v).split(/[;,\n|]/);
  const seen = new Set(), out = [];
  for (const x of src) {
    const t = String(x == null ? '' : x).trim().slice(0, maxLen);
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
    if (out.length >= maxItems) break;
  }
  return out;
};
const bool3 = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : v === false || v === 0 || v === '0' || v === 'false' ? 0 : null);
const num = (v) => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const pct = (v) => { const n = num(v); return n == null ? null : Math.min(100, n); };

const cleaners = {
  types: (v) => { const t = (Array.isArray(v) ? v : [v]).map((x) => String(x || '').toLowerCase()).filter((x) => NETWORK_TYPES.includes(x)); return [...new Set(t)].length ? [...new Set(t)] : ['creator']; },
  industries: (v) => {
    const out = {};
    if (v && typeof v === 'object') for (const [k, val] of Object.entries(v).slice(0, 80)) if (['y', 'c', 'n'].includes(val)) out[String(k).trim().slice(0, 60)] = val;
    return out;
  },
  availability: (v) => (AVAILABILITY.includes(v) ? v : 'available'),
  email: (v) => String(v || '').trim().toLowerCase().slice(0, 160),
  audience: (v) => {
    const o = v && typeof v === 'object' ? v : {};
    const rows = (a) => (Array.isArray(a) ? a : []).slice(0, 12).map((r) => ({ label: str(60)(r && r.label), pct: pct(r && r.pct) })).filter((r) => r.label);
    return { age: rows(o.age), locations: rows(o.locations), gender: rows(o.gender), source: str(80)(o.source), asOf: /^\d{4}-\d{2}-\d{2}/.test(o.asOf || '') ? String(o.asOf).slice(0, 10) : '' };
  },
  rates: (v) => (Array.isArray(v) ? v : []).slice(0, 30).map((r) => ({ label: str(80)(r && r.label), amount: num(r && r.amount), unit: str(20)(r && r.unit) })).filter((r) => r.label),
  currency: (v) => { const c = String(v || 'CAD').trim().toUpperCase().slice(0, 3); return /^[A-Z]{3}$/.test(c) ? c : 'CAD'; },
  affiliate: (v) => (Array.isArray(v) ? v : []).slice(0, 30).map((r) => ({
    program: str(120)(r && r.program), link: str(300)(r && r.link), code: str(60)(r && r.code),
    referrals: num(r && r.referrals), conversions: num(r && r.conversions), payout: str(160)(r && r.payout),
    payStatus: ['paid', 'pending', 'none'].includes(r && r.payStatus) ? r.payStatus : 'none', payNote: str(80)(r && r.payNote),
  })).filter((r) => r.program),
};

// field -> { g: permission group, col: column, k: cleaner }
const FIELDS = {
  name: { g: 'basics', col: 'name', k: str(140) },
  types: { g: 'basics', col: 'types', k: cleaners.types, json: true },
  country: { g: 'basics', col: 'country', k: str(80) },
  province: { g: 'basics', col: 'province', k: str(80) },
  city: { g: 'basics', col: 'city', k: str(80) },
  university: { g: 'basics', col: 'university', k: str(120) },
  languages: { g: 'basics', col: 'languages', k: list(20, 40), json: true },
  ageRange: { g: 'basics', col: 'age_range', k: str(40) },
  adult: { g: 'basics', col: 'adult', k: bool3 },
  niches: { g: 'basics', col: 'niches', k: list(30, 40), json: true },
  tags: { g: 'basics', col: 'tags', k: list(40, 40), json: true },
  industries: { g: 'basics', col: 'industries', k: cleaners.industries, json: true },
  campaignTypes: { g: 'basics', col: 'campaign_types', k: list(30, 50), json: true },
  workArea: { g: 'basics', col: 'work_area', k: str(300) },
  restrictedAge: { g: 'basics', col: 'restricted_age', k: bool3 },
  restrictedLocation: { g: 'basics', col: 'restricted_location', k: bool3 },
  availability: { g: 'basics', col: 'availability', k: cleaners.availability },
  availabilityNote: { g: 'basics', col: 'availability_note', k: str(200) },
  email: { g: 'contact', col: 'email', k: cleaners.email },
  phone: { g: 'contact', col: 'phone', k: str(40) },
  contactPref: { g: 'contact', col: 'contact_pref', k: str(160) },
  audience: { g: 'performance', col: 'audience', k: cleaners.audience, json: true },
  currency: { g: 'rates', col: 'currency', k: cleaners.currency },
  rates: { g: 'rates', col: 'rates', k: cleaners.rates, json: true },
  affiliate: { g: 'affiliate', col: 'affiliate', k: cleaners.affiliate, json: true },
  gender: { g: 'demographics', col: 'gender', k: str(80) },
  ethnicity: { g: 'demographics', col: 'ethnicity', k: str(80) },
};
const LABEL = {
  name: 'name', types: 'network type', country: 'country', province: 'province', city: 'city', university: 'campus', languages: 'languages', ageRange: 'age range', adult: 'adult eligibility',
  niches: 'niche', tags: 'tags', industries: 'industry preferences', campaignTypes: 'campaign types', workArea: 'where they can work', restrictedAge: 'restricted-industry age', restrictedLocation: 'restricted-industry location',
  availability: 'availability', availabilityNote: 'availability note', email: 'email', phone: 'phone', contactPref: 'preferred contact', audience: 'audience insights', currency: 'currency', rates: 'rates', affiliate: 'affiliate tracking',
  gender: 'private demographics', ethnicity: 'private demographics', accounts: 'social accounts', partnerships: 'partnerships',
};
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanAccounts(v) {
  const seen = new Set();
  return (Array.isArray(v) ? v : []).slice(0, 20).map((a) => {
    const platform = PLATFORMS[a && a.platform] ? a.platform : 'other';
    return {
      id: Number.isInteger(a && a.id) ? a.id : null, platform, label: str(40)(a && a.label), handle: str(160)(a && a.handle),
      followers: num(a && a.followers) == null ? null : Math.round(num(a.followers)), avgViews: num(a && a.avgViews) == null ? null : Math.round(num(a.avgViews)),
      reach: num(a && a.reach) == null ? null : Math.round(num(a.reach)), engRate: pct(a && a.engRate), checkedAt: /^\d{4}-\d{2}-\d{2}/.test((a && a.checkedAt) || '') ? String(a.checkedAt).slice(0, 10) : null,
    };
  }).filter((a) => {
    if (!a.handle && a.followers == null) return false;
    const k = a.platform + '|' + a.label + '|' + a.handle.toLowerCase();
    if (seen.has(k)) return false; seen.add(k); return true;
  });
}
function cleanPartnerships(v) {
  return (Array.isArray(v) ? v : []).slice(0, 60).map((p) => ({
    brand: str(120)(p && p.brand), campaign: str(160)(p && p.campaign), type: str(80)(p && p.type),
    status: ['past', 'current', 'upcoming'].includes(p && p.status) ? p.status : 'past', period: str(60)(p && p.period), exclusivity: str(200)(p && p.exclusivity), result: str(300)(p && p.result),
  })).filter((p) => p.brand);
}

module.exports = function makeStore(db) {
  /* ---------- reading ---------- */
  const accountsOf = db.prepare('SELECT * FROM net_accounts WHERE person_id = ? ORDER BY id');
  const partnersOf = db.prepare('SELECT * FROM net_partnerships WHERE person_id = ? ORDER BY id');

  const mapAccount = (a) => ({ id: a.id, platform: a.platform, label: a.label, handle: a.handle, followers: a.followers, avgViews: a.avg_views, reach: a.reach, engRate: a.eng_rate, checkedAt: a.checked_at });
  const mapPartner = (p) => ({ id: p.id, brand: p.brand, campaign: p.campaign, type: p.type, status: p.status, period: p.period, exclusivity: p.exclusivity, result: p.result });

  function toObj(r, accounts, partnerships) {
    return {
      id: r.id, name: r.name, types: J(r.types, ['creator']), hasPhoto: !!r.photo, country: r.country, province: r.province, city: r.city, university: r.university,
      languages: J(r.languages, []), ageRange: r.age_range, adult: r.adult, niches: J(r.niches, []), tags: J(r.tags, []), industries: J(r.industries, {}), campaignTypes: J(r.campaign_types, []),
      workArea: r.work_area, restrictedAge: r.restricted_age, restrictedLocation: r.restricted_location, restrictedConfirmedAt: r.restricted_confirmed_at,
      availability: r.availability, availabilityNote: r.availability_note, email: r.email, phone: r.phone, contactPref: r.contact_pref,
      audience: J(r.audience, {}), currency: r.currency, rates: J(r.rates, []), affiliate: J(r.affiliate, []), gender: r.gender, ethnicity: r.ethnicity,
      source: r.source, importId: r.import_id, createdAt: r.createdAt, createdBy: r.createdBy, updatedAt: r.updatedAt, updatedBy: r.updatedBy,
      accounts, partnerships,
    };
  }
  const getRow = (id) => db.prepare('SELECT * FROM net_people WHERE id = ?').get(id);
  function get(id) {
    const r = getRow(id);
    return r ? toObj(r, accountsOf.all(id).map(mapAccount), partnersOf.all(id).map(mapPartner)) : null;
  }
  // every person with their accounts (partnerships are left out of lists)
  function all() {
    const byPerson = new Map();
    for (const a of db.prepare('SELECT * FROM net_accounts ORDER BY id').all()) {
      if (!byPerson.has(a.person_id)) byPerson.set(a.person_id, []);
      byPerson.get(a.person_id).push(mapAccount(a));
    }
    return db.prepare('SELECT * FROM net_people').all().map((r) => toObj(r, byPerson.get(r.id) || [], []));
  }

  /* ---------- hiding what a role may not see ---------- */
  function view(p, perms) {
    const out = {};
    for (const [k, v] of Object.entries(p)) {
      if (k === 'accounts' || k === 'partnerships') continue;
      const f = FIELDS[k];
      if (f && !canView(perms[f.g])) continue;
      out[k] = v;
    }
    out.accounts = canView(perms.basics) ? p.accounts.map((a) => (canView(perms.performance) ? a : { id: a.id, platform: a.platform, label: a.label, handle: a.handle, followers: a.followers })) : [];
    out.partnerships = canView(perms.performance) ? (p.partnerships || []) : [];
    return out;
  }

  /* ---------- cleaning input ---------- */
  // Returns { values, accounts, partnerships, errors, forbidden }. Only fields the role may edit are kept;
  // a field it may not edit is reported in `forbidden` so the route can refuse the whole request.
  function clean(input, perms) {
    const values = {}, errors = [], forbidden = new Set();
    for (const [k, f] of Object.entries(FIELDS)) {
      if (!(k in input)) continue;
      if (!canEdit(perms[f.g])) { forbidden.add(f.g); continue; }
      values[k] = f.k(input[k]);
    }
    if ('name' in values && !values.name) errors.push('Add a name.');
    if (values.email && !EMAIL_OK.test(values.email)) errors.push('Check the email address.');
    let accounts, partnerships;
    if ('accounts' in input) {
      if (!canEdit(perms.basics) && !canEdit(perms.performance)) forbidden.add('basics');
      else accounts = cleanAccounts(input.accounts);
    }
    if ('partnerships' in input) {
      if (!canEdit(perms.performance)) forbidden.add('performance'); else partnerships = cleanPartnerships(input.partnerships);
    }
    return { values, accounts, partnerships, errors, forbidden: [...forbidden] };
  }

  /* ---------- writing ---------- */
  const colValue = (f, v) => (f.json ? JSON.stringify(v) : v);

  function writeAccounts(personId, incoming, perms, now) {
    const existing = new Map(accountsOf.all(personId).map((a) => [a.id, mapAccount(a)]));
    const fullEdit = canEdit(perms.basics), perfEdit = canEdit(perms.performance);
    const keep = new Set();
    for (const a of incoming) {
      const old = a.id && existing.get(a.id);
      if (old) {
        keep.add(old.id);
        const next = {
          platform: fullEdit ? a.platform : old.platform, label: fullEdit ? a.label : old.label, handle: fullEdit ? a.handle : old.handle, followers: fullEdit ? a.followers : old.followers,
          avgViews: perfEdit ? a.avgViews : old.avgViews, reach: perfEdit ? a.reach : old.reach, engRate: perfEdit ? a.engRate : old.engRate, checkedAt: perfEdit ? (a.checkedAt || old.checkedAt) : old.checkedAt,
        };
        if (perfEdit && (a.avgViews !== old.avgViews || a.reach !== old.reach || a.engRate !== old.engRate || a.followers !== old.followers) && !a.checkedAt) next.checkedAt = now.slice(0, 10);
        db.prepare('UPDATE net_accounts SET platform=?, label=?, handle=?, followers=?, avg_views=?, reach=?, eng_rate=?, checked_at=? WHERE id=?')
          .run(next.platform, next.label, next.handle, next.followers, next.avgViews, next.reach, next.engRate, next.checkedAt, old.id);
      } else if (fullEdit) {
        const r = db.prepare('INSERT INTO net_accounts (person_id, platform, label, handle, followers, avg_views, reach, eng_rate, checked_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(personId, a.platform, a.label, a.handle, a.followers, perfEdit ? a.avgViews : null, perfEdit ? a.reach : null, perfEdit ? a.engRate : null, a.checkedAt || (a.followers != null ? now.slice(0, 10) : null));
        keep.add(Number(r.lastInsertRowid));
      }
    }
    if (fullEdit) for (const id of existing.keys()) if (!keep.has(id)) db.prepare('DELETE FROM net_accounts WHERE id = ?').run(id);
  }
  function writePartnerships(personId, items) {
    db.prepare('DELETE FROM net_partnerships WHERE person_id = ?').run(personId);
    const ins = db.prepare('INSERT INTO net_partnerships (person_id, brand, campaign, type, status, period, exclusivity, result) VALUES (?,?,?,?,?,?,?,?)');
    items.forEach((p) => ins.run(personId, p.brand, p.campaign, p.type, p.status, p.period, p.exclusivity, p.result));
  }

  function changedFields(before, c) {
    const changed = [];
    for (const [k, v] of Object.entries(c.values)) {
      if (JSON.stringify(before[k] == null ? null : before[k]) !== JSON.stringify(v == null ? null : v)) changed.push(LABEL[k] || k);
    }
    if (c.accounts) {
      const norm = (a) => [a.platform, a.label, a.handle, a.followers, a.avgViews, a.reach, a.engRate].join('|');
      if (before.accounts.map(norm).join('\n') !== c.accounts.map(norm).join('\n')) changed.push(LABEL.accounts);
    }
    if (c.partnerships) {
      const norm = (p) => [p.brand, p.campaign, p.type, p.status, p.period, p.exclusivity, p.result].join('|');
      if (before.partnerships.map(norm).join('\n') !== c.partnerships.map(norm).join('\n')) changed.push(LABEL.partnerships);
    }
    return [...new Set(changed)];
  }

  function insert(c, ctx) {
    const now = nowIso();
    const v = c.values;
    const cols = ['name', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'source', 'import_id'];
    const vals = [v.name, now, ctx.who, now, ctx.who, ctx.source || '', ctx.importId || null];
    for (const [k, f] of Object.entries(FIELDS)) {
      if (k === 'name' || !(k in v)) continue;
      cols.push(f.col); vals.push(colValue(f, v[k]));
    }
    if (v.restrictedAge || v.restrictedLocation) { cols.push('restricted_confirmed_at'); vals.push(now); }
    const r = db.prepare(`INSERT INTO net_people (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals);
    const id = Number(r.lastInsertRowid);
    if (c.accounts) writeAccounts(id, c.accounts, { basics: 'edit', performance: ctx.perms && canEdit(ctx.perms.performance) ? 'edit' : 'none' }, now);
    if (c.partnerships) writePartnerships(id, c.partnerships);
    return id;
  }

  function update(id, c, ctx) {
    const before = get(id);
    if (!before) return null;
    const changed = changedFields(before, c);
    if (!changed.length) return { id, changed };
    const now = nowIso();
    const sets = ['updatedAt = ?', 'updatedBy = ?'], vals = [now, ctx.who];
    for (const [k, val] of Object.entries(c.values)) {
      const f = FIELDS[k];
      sets.push(f.col + ' = ?'); vals.push(colValue(f, val));
    }
    if ((c.values.restrictedAge || c.values.restrictedLocation) && !(before.restrictedAge && before.restrictedLocation)) { sets.push('restricted_confirmed_at = ?'); vals.push(now); }
    db.prepare(`UPDATE net_people SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
    if (c.accounts) writeAccounts(id, c.accounts, ctx.perms, now);
    if (c.partnerships) writePartnerships(id, c.partnerships);
    return { id, changed };
  }

  // Fill in what is blank on `target` with what `cand` has. Nothing already there is overwritten.
  function mergeInto(targetId, c, ctx) {
    const t = get(targetId);
    if (!t) return null;
    const v = {}, filled = [];
    for (const [k, val] of Object.entries(c.values)) {
      if (k === 'name') continue;
      const cur = t[k];
      if (Array.isArray(val)) {
        if (k === 'rates' || k === 'affiliate') {
          const key = (x) => (x.label || x.program || '').toLowerCase();
          const have = new Set((cur || []).map(key));
          const add = val.filter((x) => !have.has(key(x)));
          if (add.length) { v[k] = (cur || []).concat(add); filled.push(LABEL[k]); }
        } else {
          const have = new Set((cur || []).map((x) => String(x).toLowerCase()));
          const add = val.filter((x) => !have.has(String(x).toLowerCase()));
          if (add.length) { v[k] = (cur || []).concat(add); filled.push(LABEL[k]); }
        }
      } else if (val && typeof val === 'object') {
        if (k === 'industries') {
          const add = Object.entries(val).filter(([n]) => !(n in cur));
          if (add.length) { v[k] = Object.assign({}, cur, Object.fromEntries(add)); filled.push(LABEL[k]); }
        } else if (k === 'audience') {
          if (!(cur && (cur.age || []).length + (cur.locations || []).length + (cur.gender || []).length) && ((val.age || []).length + (val.locations || []).length + (val.gender || []).length)) { v[k] = val; filled.push(LABEL[k]); }
        }
      } else if ((cur == null || cur === '') && val != null && val !== '') {
        v[k] = val; filled.push(LABEL[k] || k);
      }
    }
    delete v.availability; delete v.currency;   // these always hold a value, so they never count as blank
    let accounts;
    if (c.accounts && c.accounts.length) {
      const next = t.accounts.map((a) => ({ ...a }));
      for (const a of c.accounts) {
        const m = next.find((x) => x.platform === a.platform && (x.handle || '').toLowerCase().replace(/^@/, '') === (a.handle || '').toLowerCase().replace(/^@/, ''))
          || next.find((x) => x.platform === a.platform && !x.handle);
        if (!m) { next.push(a); filled.push(LABEL.accounts); continue; }
        for (const k of ['handle', 'followers', 'avgViews', 'reach', 'engRate']) if ((m[k] == null || m[k] === '') && a[k] != null && a[k] !== '') { m[k] = a[k]; filled.push(LABEL.accounts); }
      }
      accounts = next;
    }
    const cc = { values: v, accounts, partnerships: undefined };
    const res = update(targetId, cc, { who: ctx.who, perms: { basics: 'edit', performance: ctx.perms ? ctx.perms.performance : 'none' } });
    return { id: targetId, filled: [...new Set(filled)], changed: res ? res.changed : [] };
  }

  function remove(id) { db.prepare('DELETE FROM net_people WHERE id = ?').run(id); }

  return { get, all, view, clean, insert, update, mergeInto, remove, getRow, FIELDS, LABEL, canView, canEdit, canExport, EMAIL_OK };
};
module.exports.canView = canView;
module.exports.canEdit = canEdit;
module.exports.canExport = canExport;
