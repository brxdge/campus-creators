// CSV export. Only the kinds of information the role is allowed to export are included,
// and private demographics are never exported by anyone. Cells that could run as a spreadsheet
// formula get an apostrophe in front (see risky below).
const { PLATFORMS } = require('./db');

// A leading = + - @ can make a spreadsheet run the cell as a formula, so those get an apostrophe in front.
// Plain phone numbers (+1 514 555 0142) and social handles (@lea.moves) are left alone.
function risky(s) {
  if (/^[=\t\r]/.test(s)) return true;
  if (/^[+\-@]/.test(s)) return !(/^[+-]?[\d\s().,-]+$/.test(s) || /^@[\w.]+$/.test(s));
  return false;
}
function cell(v) {
  let s = v == null ? '' : String(v);
  if (risky(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
const fmtDate = (iso) => (iso ? String(iso).slice(0, 10) : '');
const money = (n) => (n == null ? '' : String(n));

// people: full person objects; groups: kinds to include (already limited to what the role may export)
// extra: optional per-person columns, e.g. { id: { 'Shortlist status': 'Confirmed' } }
function build(people, { groups, notesBy = {}, extra = {} }) {
  const has = (g) => groups.includes(g);
  const platforms = Object.keys(PLATFORMS).filter((p) => people.some((x) => x.accounts.some((a) => a.platform === p)));
  const cols = ['Name'];
  const extraCols = [...new Set(Object.values(extra).flatMap((o) => Object.keys(o)))];
  if (has('basics')) {
    cols.push('Network', 'Country', 'Province', 'City', 'Campus', 'Languages', 'Niche', 'Tags', 'Campaign types', 'Availability', 'Industries: yes', 'Industries: case by case', 'Industries: no');
    platforms.forEach((p) => cols.push(`${PLATFORMS[p]} handle`, `${PLATFORMS[p]} followers`));
  }
  if (has('performance')) {
    platforms.forEach((p) => cols.push(`${PLATFORMS[p]} avg. views`, `${PLATFORMS[p]} reach`, `${PLATFORMS[p]} engagement %`));
    cols.push('Audience', 'Past campaigns');
  }
  if (has('contact')) cols.push('Email', 'Phone', 'Preferred contact');
  if (has('rates')) cols.push('Currency', 'Starting rate', 'Rates');
  if (has('notes')) cols.push('Notes');
  if (has('affiliate')) cols.push('Affiliate programs');
  cols.push(...extraCols, 'Last updated', 'Updated by');

  const rows = people.map((p) => {
    const o = { Name: p.name };
    const acct = (pl) => p.accounts.find((a) => a.platform === pl) || {};
    if (has('basics')) {
      const ind = (lvl) => Object.entries(p.industries || {}).filter(([, v]) => v === lvl).map(([k]) => k).join('; ');
      Object.assign(o, {
        Network: p.types.map((t) => t[0].toUpperCase() + t.slice(1)).join(' + '), Country: p.country, Province: p.province, City: p.city, Campus: p.university,
        Languages: p.languages.join('; '), Niche: p.niches.join('; '), Tags: p.tags.join('; '), 'Campaign types': p.campaignTypes.join('; '), Availability: p.availability,
        'Industries: yes': ind('y'), 'Industries: case by case': ind('c'), 'Industries: no': ind('n'),
      });
      platforms.forEach((pl) => { o[`${PLATFORMS[pl]} handle`] = acct(pl).handle; o[`${PLATFORMS[pl]} followers`] = acct(pl).followers; });
    }
    if (has('performance')) {
      platforms.forEach((pl) => { const a = acct(pl); o[`${PLATFORMS[pl]} avg. views`] = a.avgViews; o[`${PLATFORMS[pl]} reach`] = a.reach; o[`${PLATFORMS[pl]} engagement %`] = a.engRate; });
      const au = p.audience || {};
      o.Audience = [['Age', au.age], ['Top locations', au.locations], ['Gender', au.gender]].filter(([, l]) => l && l.length)
        .map(([t, l]) => `${t}: ` + l.map((r) => `${r.label} ${r.pct == null ? '' : r.pct + '%'}`.trim()).join(', ')).join(' | ');
      o['Past campaigns'] = (p.partnerships || []).map((x) => `${x.brand}${x.campaign ? ' (' + x.campaign + ')' : ''}${x.period ? ' ' + x.period : ''}`).join('; ');
    }
    if (has('contact')) Object.assign(o, { Email: p.email, Phone: p.phone, 'Preferred contact': p.contactPref });
    if (has('rates')) {
      const amounts = (p.rates || []).map((r) => r.amount).filter((n) => n != null);
      Object.assign(o, { Currency: p.currency, 'Starting rate': amounts.length ? money(Math.min(...amounts)) : '', Rates: (p.rates || []).map((r) => `${r.label}: ${money(r.amount)}${r.unit ? ' ' + r.unit : ''}`).join('; ') });
    }
    if (has('notes')) o.Notes = (notesBy[p.id] || []).map((n) => `${n.author} ${fmtDate(n.at)}: ${n.text.replace(/\s+/g, ' ')}`).join(' | ');
    if (has('affiliate')) o['Affiliate programs'] = (p.affiliate || []).map((a) => `${a.program}${a.link ? ' ' + a.link : ''}${a.code ? ' ' + a.code : ''}${a.payout ? ' (' + a.payout + ')' : ''}${a.payStatus && a.payStatus !== 'none' ? ' ' + a.payStatus : ''}`).join('; ');
    Object.assign(o, extra[p.id] || {});
    o['Last updated'] = fmtDate(p.updatedAt); o['Updated by'] = p.updatedBy;
    return o;
  });

  const lines = [cols.map(cell).join(',')];
  rows.forEach((r) => lines.push(cols.map((c) => cell(r[c])).join(',')));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

module.exports = { build, cell };
