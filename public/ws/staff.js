/* =========================================================
   CAMPAIGN WORKSPACE (staff.html, served at /staff)
   A separate app from the admin site: the admin's "Campaign
   Workspace" button opens it in a new tab. Reads everything from
   GET /api/staff/workspace (talent-backend/portal.js) with the same
   admin bearer token (sessionStorage key below; a tab opened with
   window.open() starts with a copy of the opener's sessionStorage).
   Without a token it sends staff to /signin/staff?next=staff, which
   brings them back here after signing in.
   Pages: Overview, Creators and pages, Brands, Campaigns, Reports, Inbox,
   Team. Campaigns are the team's own (GET /api/staff/campaigns,
   talent-backend/campaigns.js); Reports are the brand reports.
   ========================================================= */
(function () {
  'use strict';
  const TOKEN_KEY = 'cc-admin-token';
  const SEEN_KEY = 'cc-staff-seen';
  let token = null;
  try { token = sessionStorage.getItem(TOKEN_KEY); } catch (e) { /* storage blocked */ }
  const SIGNIN = '/signin/staff?next=staff';
  if (!token) { location.replace(SIGNIN); return; }

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'Twitch', 'Facebook', 'X / Twitter', 'Snapchat', 'Other'];
  const ORIGIN = location.origin;

  const IC = {
    ov: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    cr: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
    br: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 8h6M9 12h6M9 16h6"/>',
    cp: '<path d="M3 11v3l12 5V6z"/><path d="M15 9a4 4 0 010 6"/><path d="M6 14l1.5 5"/>',
    in: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    tm: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
    mk: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17c.6-2 2.1-3 4-3s3.4 1 4 3"/>',
    lk: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    ar: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    ok: '<path d="M5 12l5 5 9-10"/>',
    wa: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    rc: '<path d="M2 12h3l3-8 4 16 3-8h7"/>',
    rp: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    mo: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    sr: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    ls: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    pl: '<path d="M8 5l11 7-11 7z"/>',
    ca: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    ey: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    ck: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    cm: '<path d="M4 5.5A1.5 1.5 0 015.5 4h13A1.5 1.5 0 0120 5.5v9a1.5 1.5 0 01-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 014 14.5z"/>',
    fi: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    ln: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    im: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
    dn: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/>',
    rv: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2.2 2.2L15.5 11"/>',
    un: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4"/>',
    dr: '<path d="M8.5 4h7l6 10.5-3.5 6h-12L2.5 14.5z"/><path d="M8.5 4l6 10.5H21M15.5 4l-6.5 11M6 20.5l3-6"/>',
  };
  const ico = (k, c = 'i') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
  const ini = (n) => String(n || '?').split(/\s+/).map((w) => w[0] || '').join('').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const AVC = ['#3A3A40', '#8A4B38', '#5E2A1C', '#55575D', '#6B5842', '#2F4A63']; // the site's ink and warm darks (no bright red: that means urgent)
  const avColor = (n) => AVC[[...String(n || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length];
  const av = (name, photo, cls = '') => `<i class="av ${cls}" style="background:${avColor(name)}">${esc(ini(name))}${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : ''}</i>`;
  // a broken photo just falls back to the initials underneath
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest('.av,.logo')) t.remove(); }, true);
  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  // dollars (CAD) as "$150" or "$125.50"
  const money = (n) => { const v = Number(n) || 0; const d = Number.isInteger(v) ? 0 : 2; return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: d, maximumFractionDigits: d }).format(v); };
  const fmtSize = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${Math.round(n / 1048576)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  const DAY = 86400000;
  const ts = (s) => { if (typeof s === 'number') return s; const t = Date.parse(s || ''); return Number.isNaN(t) ? 0 : t; };
  const date = (s, year = true) => { const t = ts(s); return t ? new Date(t).toLocaleDateString('en-US', year ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' }) : '—'; };
  function ago(s) {
    const t = ts(s); if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return `${m}m ago`;
    if (m < 1440) return `${Math.round(m / 60)}h ago`;
    if (m < 7 * 1440) return `${Math.round(m / 1440)}d ago`;
    return date(s, false);
  }
  const fmtNum = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function greet() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

  /* ---------- api ---------- */
  function signOutLocal() {
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
    location.replace(SIGNIN);
  }
  async function api(path, opts = {}) {
    const headers = { Authorization: `Bearer ${token}` };
    const isForm = opts.body instanceof FormData; // a file upload goes as-is
    if (opts.body && !isForm) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(API + path, { method: opts.method || 'GET', headers, body: opts.body ? (isForm ? opts.body : JSON.stringify(opts.body)) : undefined });
    } catch (e) {
      throw new Error('Could not reach Campus Creators. Check your connection and try again.');
    }
    if (res.status === 401) { signOutLocal(); throw new Error('Your session ended. Sign in again.'); }
    let data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) { const err = new Error(data.error || 'Something went wrong. Try again.'); err.field = data.field; err.needsBrand = !!data.needsBrand; throw err; }
    return data;
  }

  /* ---------- state ---------- */
  let D = null;
  const VIEW_KEY = 'cc-staff-cview';
  let savedView = 'list';
  try { savedView = localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'; } catch (e) { /* storage blocked */ }
  // cq/csort/cview: the Campaigns page's own search box, sort and list/grid view
  const ui = { page: 'overview', rc: 'all', q: '', f: { creators: 'all', brands: 'all', campaigns: 'all', ov: 'all' }, ovAll: false, showArch: false, cq: '', csort: 'deadline', cview: savedView, drawer: null,
    // the Content page's own search, filters, sort, view and ticked rows
    ct: { q: '', camp: 'all', int: 'any', cli: 'any', sort: 'at', dir: 'desc', view: 'list', sel: new Set() } };
  const PAGES = ['overview', 'creators', 'brands', 'campaigns', 'content', 'reviews', 'approvals', 'reports', 'inbox', 'team'];
  const TITLES = { overview: 'Overview', creators: 'Creators and pages', brands: 'Brands', campaigns: 'Campaigns', content: 'Content submissions', reviews: 'Internal reviews', approvals: 'Client approvals', reports: 'Reports', inbox: 'Inbox', team: 'Team', search: 'Search' };

  async function load() {
    const [w, campaigns, repCreators] = await Promise.all([api('/api/staff/workspace'), api('/api/staff/campaigns'), api('/api/staff/report-creators').catch(() => [])]);
    D = w;
    D.campaigns = campaigns;
    // people who only exist inside past brand reports (not on the roster yet)
    D.reportCreators = Array.isArray(repCreators) ? repCreators : [];
    const rosterById = new Map(D.roster.map((r) => [r.id, r]));
    D.rosterById = rosterById;
    D.linked = new Map();
    D.talents.forEach((a) => { if (a.talent_id && rosterById.has(a.talent_id)) D.linked.set(a.talent_id, a); });
    D.creators = [
      ...D.talents.map((a) => ({ key: 'a' + a.id, acc: a, ros: a.talent_id ? rosterById.get(a.talent_id) || null : null })),
      ...D.roster.filter((r) => !D.linked.has(r.id)).map((r) => ({ key: 'r' + r.id, acc: null, ros: r })),
    ];
    D.pending = D.talents.filter((a) => a.status === 'pending');
    // uploads waiting for the team, and creators who asked for a profile
    D.toReview = D.campaigns.flatMap((c) => (c.submissions || []).filter((x) => x.state === 'submitted').map((x) => ({ c, s: x })));
    // sent to a brand and not finished: waiting on them, or their changes not yet forwarded
    D.clientTodo = D.campaigns.flatMap((c) => (c.submissions || []).filter((x) => x.client && x.state !== 'replaced' && (x.client.status === 'awaiting' || (x.client.status === 'changes' && !x.client.forwardedAt))));
    // creators who asked to join a live campaign and have no answer yet
    D.joinAsks = D.campaigns.filter((c) => LIVE.includes(c.status)).flatMap((c) => joinAsks(c).map((r) => ({ c, r })));
    D.kitAsks = D.talents.filter((a) => a.mediaKitRequestedAt && !(a.talent_id && rosterById.has(a.talent_id)));
  }
  const reach = (r) => (r ? r.socials.reduce((n, s) => n + (s.count || 0), 0) : 0);
  const cName = (c) => (c.acc ? c.acc.name : c.ros.name);
  const cStatus = (c) => (c.acc ? c.acc.status : 'nologin');
  const ST = { pending: ['Waiting for review', 'a'], approved: ['Approved', 'g'], declined: ['Declined', 'r'], nologin: ['No login', 'n'] };
  const chip = (st) => `<span class="ch ${ST[st][1]}">${ST[st][0]}</span>`;
  const byKey = (k) => D.creators.find((c) => c.key === k);
  const recentMessages = () => D.messages.filter((m) => Date.now() - ts(m.receivedAt) < 7 * DAY);
  function seenAt() {
    let v = 0;
    try { v = Number(localStorage.getItem(SEEN_KEY)) || 0; } catch (e) { /* storage blocked */ }
    return v || Date.now() - 7 * DAY; // first visit: only the last week counts as new
  }
  function cSub(c) {
    const a = c.acc, r = c.ros;
    if (a) return [a.handle, a.platform].filter(Boolean).join(' · ') || a.email;
    return [r.niche, r.socials.map((s) => s.platform).filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Roster profile';
  }
  const matchQ = (...parts) => { const q = ui.q.trim().toLowerCase(); return !q || parts.join(' ').toLowerCase().includes(q); };
  const cMatch = (c) => matchQ(cName(c), c.acc ? c.acc.email : '', c.acc ? c.acc.handle : '', c.acc ? c.acc.niche : '', c.ros ? c.ros.name : '', c.ros ? c.ros.niche : '');
  const bMatch = (b) => matchQ(b.brandName, b.contactName, b.email);
  const rMatch = (r) => matchQ(r.title, r.brandName, r.creators.join(' '));

  /* ---------- builders ---------- */
  const empty = (t, s, k = 'ok') => `<div class="empty">${ico(k, '')}<b>${t}</b>${s}</div>`;
  const card = (t, s, body, right = '') => `<section class="card"><header><div><h3>${t}</h3>${s ? `<p>${s}</p>` : ''}</div>${right}</header>${body}</section>`;
  const lnk = (p, t = 'View all') => `<button class="lnk" type="button" data-page="${p}">${t} ${ico('ar')}</button>`;
  const hello = (t, s, btns = '') => `<div class="hello"><div><h1 class="disp">${t}</h1><p>${s}</p></div>${btns ? `<div class="btns">${btns}</div>` : ''}</div>`;
  function kpis(list) {
    return `<div class="kpis" style="--k:${list.length}">${list.map((k) => `<button type="button" class="kpi ${k.warn ? 'warn' : k.dwarn ? 'dwarn' : ''}" ${k.go ? `data-go="${k.go}"` : `data-page="${k.p}"`}><span class="t"><span>${k.l}</span><span class="ic">${ico(k.i)}</span></span><b>${k.v}</b><span class="d">${k.d}</span></button>`).join('')}</div>`;
  }
  function filters(key, opts) {
    return `<div class="filters" role="group" aria-label="Filter">${opts.map(([k, l, n]) => `<button type="button" class="${ui.f[key] === k ? 'on' : ''}" data-f="${key}:${k}" aria-pressed="${ui.f[key] === k}">${l}<em>${n}</em></button>`).join('')}</div>`;
  }
  const btnAdd = (what) => what === 'campaign'
    ? `<button class="btn dk" type="button" data-act="campaign-add">+ Add campaign</button>`
    : what === 'report'
      ? `<button class="btn dk" type="button" data-act="report-add">+ Add brand report</button>`
    : what === 'creator'
      ? `<button class="btn dk" type="button" data-act="creator-add">+ Add creator</button>`
      : `<button class="btn${what === 'brand-dk' ? ' dk' : ''}" type="button" data-act="brand-add">+ Add brand login</button>`;


  /* ---------- overview: everything that is waiting on the team ---------- */
  // One list, most urgent first: sign-ups, content to check, brands who haven't
  // answered, changes they asked for, replies from creators or brands, kit
  // requests, unread messages and campaigns past their deadline.
  function attention() {
    const out = [];
    const now = Date.now();
    const put = (o) => out.push(o);
    // content from creators nobody has looked at (3 or more in one campaign become one line)
    const byCamp = new Map();
    D.toReview.forEach(({ c, s: x }) => { if (!byCamp.has(c.id)) byCamp.set(c.id, { c, list: [] }); byCamp.get(c.id).list.push(x); });
    byCamp.forEach(({ c, list }) => {
      if (list.length >= 3) {
        const oldest = Math.min(...list.map((x) => ts(x.at)));
        put({ k: 'content', sev: now - oldest > 2 * DAY ? 2 : 1, t: oldest, ic: 'rv', tone: 'b', title: `${plural(list.length, 'submission')} to review`, sub: `${esc(c.name)} · ${esc(c.brandName)}`, attrs: `data-page="reviews" data-rc="${c.id}"` });
      } else {
        list.forEach((x) => {
          const who = crInfo({ ref: x.ref, name: x.by });
          put({ k: 'content', sev: now - ts(x.at) > 2 * DAY ? 2 : 1, t: ts(x.at), ic: KIND_IC[subKind(x)] || 'rv', tone: 'b', title: `<span class="hi">${esc(who.name)}</span> sent ${x.replaces ? 'a new version' : 'content'}`, sub: `${esc(x.name)} · ${esc(c.name)}`, attrs: `data-act="review-open" data-id="${c.id}" data-s="${esc(x.id)}"` });
        });
      }
    });
    // sent to a brand: no answer for 3+ days, or the changes they asked for
    D.clientTodo.forEach((x) => {
      const c = D.campaigns.find((y) => (y.submissions || []).includes(x));
      if (!c) return;
      const col = clCol(x);
      if (col === 'chg') put({ k: 'brands', sev: 2, t: ts(x.client.decidedAt || x.client.sentAt), ic: 'cm', tone: 'a', title: `<span class="hi">${esc(brandWho(c))}</span> asked for changes`, sub: `${esc(x.name)} · ${esc(c.name)}`, attrs: `data-act="client-open" data-id="${c.id}" data-s="${esc(x.id)}"` });
      else if (col === 'late') put({ k: 'brands', sev: 2, t: ts(x.client.sentAt), ic: 'ck', tone: 'r', title: `<span class="hi">${esc(brandWho(c))}</span> hasn’t answered yet`, sub: `${esc(x.name)} · sent ${esc(ago(x.client.sentAt))}`, attrs: `data-act="client-open" data-id="${c.id}" data-s="${esc(x.id)}"` });
    });
    // replies in a revision conversation that the team hasn't answered
    D.campaigns.forEach((c) => (c.submissions || []).forEach((x) => {
      if (x.state === 'replaced' || x.state === 'submitted') return;
      const th = x.thread || [];
      const m = th[th.length - 1];
      if (!m || m.kind !== 'msg' || m.role === 'staff' || now - ts(m.at) > 14 * DAY) return;
      const toBrand = m.role === 'brand' && x.client;
      put({ k: 'content', sev: 1, t: ts(m.at), ic: 'cm', tone: 'b', title: `<span class="hi">${esc(m.by)}</span> wrote on a submission`, sub: `“${esc(String(m.text || '').slice(0, 70))}${String(m.text || '').length > 70 ? '…' : ''}” · ${esc(x.name)}`, attrs: `data-act="${toBrand ? 'client-open' : 'review-open'}" data-id="${c.id}" data-s="${esc(x.id)}"` });
    }));
    // brand asked for changes to a whole campaign plan
    changesAsked().forEach(({ c, r }) => put({ k: 'brands', sev: 1, t: ts(r.at), ic: 'cm', tone: 'a', title: `<span class="hi">${esc(r.by)}</span> asked for changes`, sub: `Campaign plan · ${esc(c.name)}`, attrs: `data-camp="${c.id}"` }));
    // new talent sign-ups, approved right from here
    D.pending.forEach((a) => {
      const c = byKey('a' + a.id);
      put({ k: 'people', sev: 1, t: ts(a.createdAt), ic: 'cr', tone: 'a', title: `<span class="hi">${esc(a.name)}</span> signed up`, sub: esc(cSub(c)), attrs: `data-open="${c.key}"`, acts: `<div class="acts"><button class="btn sm" type="button" data-act="decline" data-id="${a.id}">Decline</button><button class="btn ok sm" type="button" data-act="approve" data-id="${a.id}">Approve</button></div>` });
    });
    // creators asking to join a campaign, answered right from here
    D.joinAsks.forEach(({ c, r }) => put({ k: 'people', sev: 1, t: ts(r.at), ic: 'cr', tone: 'a', title: `<span class="hi">${esc(asker(r).name)}</span> asked to join ${esc(c.name)}`, sub: esc(asker(r).sub || c.brandName), attrs: `data-camp="${c.id}"`, acts: `<div class="acts">${askBtns(c, r)}</div>` }));
    D.kitAsks.forEach((a) => put({ k: 'people', sev: 1, t: ts(a.mediaKitRequestedAt), ic: 'mk', tone: 'b', title: `<span class="hi">${esc(a.name)}</span> asked for a profile`, sub: 'Create their page on the roster', attrs: `data-open="a${a.id}"` }));
    // unread contact-form messages
    const fresh = D.messages.filter((m) => ts(m.receivedAt) > seenAt());
    if (fresh.length) put({ k: 'msg', sev: 1, t: ts(fresh[0].receivedAt), ic: 'in', tone: 'n', title: fresh.length === 1 ? `<span class="hi">${esc(fresh[0].name)}</span> sent a message` : `${fresh.length} new messages in your inbox`, sub: fresh.length === 1 ? esc(String(fresh[0].message || '').slice(0, 80)) : `Latest from ${esc(fresh[0].name)}`, attrs: 'data-page="inbox"' });
    // campaigns past their deadline, or due within two days
    D.campaigns.filter((c) => LIVE.includes(c.status)).forEach((c) => {
      const n = daysLeft(c.deadline);
      if (n === null || n > 2) return;
      put({ k: 'brands', due: true, sev: n < 0 ? 2 : 1, t: ts(c.deadline), ic: 'wa', tone: 'r', title: `<span class="hi">${esc(c.name)}</span> ${n < 0 ? `is ${plural(-n, 'day')} past its deadline` : n === 0 ? 'is due today' : `is due in ${plural(n, 'day')}`}`, sub: `${esc(c.brandName)} · ${esc(fmtDay(c.deadline, false))}`, attrs: `data-camp="${c.id}"` });
    });
    return out.sort((a, b) => b.sev - a.sev || a.t - b.t);
  }

  /* ======================= PAGES ======================= */
  const VIEW = {
    overview() {
      const t = D.talents, approved = t.filter((a) => a.status === 'approved'), declined = t.filter((a) => a.status === 'declined');
      const linkedApproved = approved.filter((a) => a.talent_id && D.rosterById.has(a.talent_id));
      const totalReach = D.roster.reduce((n, r) => n + reach(r), 0);
      const activeBrands = D.brands.filter((b) => b.active);
      const brandsMonth = activeBrands.filter((b) => Date.now() - ts(b.lastLoginAt) < 30 * DAY).length;
      const live = D.campaigns.filter((c) => LIVE.includes(c.status));
      const dueWeek = live.filter((c) => { const n = daysLeft(c.deadline); return n !== null && n >= 0 && n <= 7; }).length;
      const drafts = D.campaigns.filter((c) => c.status === 'draft').length;
      const overdue = live.filter((c) => { const n = daysLeft(c.deadline); return n !== null && n < 0; }).length;
      const queue = attention();
      const urgent = queue.filter((i) => i.sev === 2).length;
      const cl = clItems().map((x) => clCol(x.s));
      const brandWaiting = cl.filter((k) => k === 'wait' || k === 'late').length;
      const approvedMonth = clItems().filter(({ s }) => s.client.status === 'approved' && Date.now() - ts(s.client.decidedAt) < 30 * DAY).length;

      let h = `<div class="ovx">`;
      const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
      h += hello(`${greet()}, ${esc(D.me)}`,
        `${today} · ${queue.length ? `${plural(queue.length, 'thing')} waiting on you${urgent ? `, ${urgent} of them urgent` : ''}` : 'Nothing is waiting on you'}`,
        `<button class="btn" type="button" data-act="creator-add">+ Add creator</button>${btnAdd('campaign')}`);
      h += kpis([
        { l: 'Needs attention', v: queue.length, d: urgent ? `${urgent} urgent` : queue.length ? 'Nothing overdue' : 'All caught up', i: 'wa', warn: urgent > 0, go: 'ov-queue' },
        { l: 'Live campaigns', v: live.length, d: overdue ? `${overdue} past the deadline` : dueWeek ? `${dueWeek} due in the next 7 days` : plural(drafts, 'draft'), i: 'cp', dwarn: overdue > 0, p: 'campaigns' },
        { l: 'To review', v: D.toReview.length, d: brandWaiting ? `${brandWaiting} waiting on brands` : 'Content from creators', i: 'rv', p: 'reviews' },
        { l: 'Brand approved', v: approvedMonth, d: 'Pieces, last 30 days', i: 'ca', p: 'approvals' },
        { l: 'Creators and pages', v: D.roster.length, d: `${approved.length} logins · ${fmtNum(totalReach)} reach`, i: 'cr', p: 'creators' },
        { l: 'Brand logins', v: activeBrands.length, d: `${brandsMonth} signed in this month`, i: 'br', p: 'brands' },
      ]);

      // 1. what needs doing, most urgent first
      const f = ui.f.ov;
      const cnt = (k) => queue.filter((i) => k === 'all' || i.k === k).length;
      const chips = queue.length > 5 ? filters('ov', [['all', 'All', cnt('all')], ['content', 'Content', cnt('content')], ['brands', 'Brands', cnt('brands')], ['people', 'Creators', cnt('people')], ['msg', 'Messages', cnt('msg')]].filter(([k, , n]) => k === 'all' || n)) : '';
      const shown = queue.filter((i) => f === 'all' || i.k === f);
      const LIMIT = 7;
      const vis = ui.ovAll ? shown : shown.slice(0, LIMIT);
      const qRow = (i) => `<div class="row ax" ${i.attrs} role="button" tabindex="0"><span class="axi ${i.tone}">${ico(i.ic)}</span><div class="info"><b>${i.title}</b><small>${i.sub}</small></div>${i.acts || (i.due ? '' : `<span class="ago">${esc(ago(i.t))}</span>`)}</div>`;
      // the list is already sorted, so the urgent ones come first
      const qGroup = (label, cls, has) => { const list = vis.filter(has); return list.length ? `<div class="qh ${cls}">${label} <em>${shown.filter(has).length}</em></div>${list.map(qRow).join('')}` : ''; };
      const rows = qGroup('Urgent', 'r', (i) => i.sev === 2) + qGroup('Next', '', (i) => i.sev !== 2);
      const more = shown.length > LIMIT ? `<div class="ovmore"><button class="btn sm" type="button" data-act="ov-more">${ui.ovAll ? 'Show fewer' : `Show ${shown.length - LIMIT} more`}</button></div>` : '';
      const allClear = `<div class="empty ok">${ico('ok', '')}<b>You are all caught up</b>No sign-ups, submissions, brand answers or messages are waiting for you.</div>`;
      const qCard = `<section class="card" id="ov-queue" style="order:1"><header><div><h3>Needs your attention</h3>${queue.length ? '' : '<p>Nothing is waiting</p>'}</div>${queue.length ? `<span class="muted">${queue.length} open</span>` : ''}</header>${chips ? `<div class="ovtools">${chips}</div>` : ''}${rows ? rows + more : allClear}</section>`;

      // 2. where every piece of content stands
      const stage = (x) => {
        if (x.client && x.client.status === 'approved') return 'ok';
        if (x.state === 'changes' || (x.client && x.client.status === 'changes')) return 'chg';
        if (x.client) return clCol(x) === 'late' ? 'late' : 'wait';
        if (x.state === 'approved') return 'ready';
        return x.review && x.review.startedAt ? 'doing' : 'todo';
      };
      const PS = [['todo', 'Not started', '#B9B4AA', 'reviews'], ['doing', 'In internal review', '#5B8FC9', 'reviews'], ['ready', 'Approved, not sent to brand', '#8E7CC3', 'reviews'], ['wait', 'Awaiting brand', '#D9A63A', 'approvals'], ['late', 'Brand overdue', 'var(--red)', 'approvals'], ['chg', 'Changes requested', '#E08A3C', 'approvals'], ['ok', 'Brand approved', '#2E9E68', 'approvals']];
      const sc = {};
      rvItems().forEach(({ s }) => { const k = stage(s); sc[k] = (sc[k] || 0) + 1; });
      const totalSub = Object.values(sc).reduce((a, b) => a + b, 0);
      const pipeBar = `<div class="pbar" role="img" aria-label="Content by stage">${PS.filter(([k]) => sc[k]).map(([k, l, col]) => `<i style="flex:${sc[k]};background:${col}" title="${esc(l)}: ${sc[k]}"></i>`).join('')}</div>`;
      const pipeRows = PS.map(([k, l, col, pg]) => `<button type="button" class="pl${sc[k] ? '' : ' z'}" data-page="${pg}"><span class="dot" style="background:${col}"></span><span class="lb">${l}</span><b>${sc[k] || 0}</b></button>`).join('');
      const contentCard = card('Content pipeline', totalSub ? `${plural(totalSub, 'piece')} across ${plural(D.campaigns.filter((c) => (c.submissions || []).some((x) => x.state !== 'replaced')).length, 'campaign')}` : 'From upload to brand approval',
        totalSub ? `<div class="pad">${pipeBar}<div class="pls">${pipeRows}</div></div>` : empty('No content yet', 'Creators’ uploads and links appear here and move left to right as they are reviewed.', 'rv'));

      // 3. the talent funnel
      const total = t.length;
      const st = (n, l, c, col) => `<div class="stage"><div class="l"><span><i>${n}</i>${l}</span><b>${c}</b></div><div class="tr"><i style="width:${total ? Math.round(c / total * 100) : 0}%;background:${col}"></i></div></div>`;
      const talentCard = card('Ambassador pipeline', 'From sign-up to an approved ambassador',
        `<div class="pad">${st(1, 'Ambassador accounts', total, 'var(--ink)')}${st(2, 'Waiting for review', D.pending.length, '#D9A63A')}${st(3, 'Approved', approved.length, '#2E9E68')}${st(4, 'Linked to a profile', linkedApproved.length, '#5B8FC9')}${declined.length ? st(5, 'Declined', declined.length, '#C9705A') : ''}</div>`,
        D.pending.length ? lnk('creators', 'Review') : '');
      const ord = (html, n) => html.replace('<section class="card"', `<section class="card" style="order:${n}"`);

      // 4. live campaigns ranked by risk, and what just happened
      const risk = (c) => { const n = daysLeft(c.deadline); return n === null ? 9999 : n; };
      const health = live.slice().sort((a, b) => risk(a) - risk(b) || a.name.localeCompare(b.name)).slice(0, 6).map((c) => {
        const [due, late] = dueText(c), tt = cTot(c);
        const flags = `${askMark(c)}${subMark(c)}${reviewMark(c)}`;
        return `<div class="row" data-camp="${c.id}" role="button" tabindex="0">${blogo(c.brandName)}<div class="info"><b>${esc(c.name)}</b><small>${esc(c.brandName)}${c.deadline ? ` · ${esc(fmtDay(c.deadline, false))} · <span class="${late}">${due}</span>` : ''}</small>${flags ? `<div class="flags">${flags}</div>` : ''}</div><div class="hl">${pbar(tt.a, c.deliverables, 'g', 'Approved')}</div><div class="cst">${cchip(c.status)}</div></div>`;
      }).join('');
      const liveCard = card('Live campaigns', 'Soonest deadline first, with progress', health || empty(D.campaigns.length ? 'No live campaigns' : 'No campaigns yet', D.campaigns.length ? 'Campaigns set to Active, In review or Wrapping up show here.' : 'Start one with Add campaign.', 'cp'), D.campaigns.length ? lnk('campaigns') : '');
      const actCard = card('Activity', `This week: ${plural(D.talents.filter((a) => Date.now() - ts(a.createdAt) < 7 * DAY).length, 'ambassador sign-up')}, ${plural(recentMessages().length, 'message')}`, activity());
      // two columns on a wide screen; on a phone one list in the order that matters
      h += `<div class="cols ov"><div class="stk">${qCard}${ord(liveCard, 3)}${ord(talentCard, 5)}</div><div class="stk">${ord(contentCard, 2)}${ord(actCard, 4)}</div></div>`;
      return h + '</div>';
    },

    creators() {
      const list = D.creators.filter(cMatch);
      const n = (k) => list.filter((c) => k === 'all' || cStatus(c) === k).length;
      const f = ui.f.creators;
      const shown = list.filter((c) => f === 'all' || cStatus(c) === f)
        .sort((a, b) => (cStatus(a) === 'pending' ? 0 : 1) - (cStatus(b) === 'pending' ? 0 : 1) || cName(a).localeCompare(cName(b)));
      const rows = shown.map((c) => {
        const r = c.ros, s = cStatus(c);
        let acts = `<button class="btn sm" type="button" data-open="${c.key}">Open</button>`;
        if (s === 'pending') acts = `<button class="btn sm" type="button" data-act="decline" data-id="${c.acc.id}">Decline</button><button class="btn ok sm" type="button" data-act="approve" data-id="${c.acc.id}">Approve</button>`;
        if (s === 'nologin') acts = `<button class="btn sm" type="button" data-act="creator-add" data-roster="${esc(r.id)}">Give login</button>`;
        const kit = r ? `${c.acc ? 'Linked' : 'Roster'}<small class="muted"> · ${r.hidden ? 'hidden' : 'on site'}</small>` : '<span class="muted">Not linked</span>';
        return `<tr class="click" data-open="${c.key}" tabindex="0"><td class="lead"><span class="who">${av(cName(c), r && r.photo)}<span><b>${esc(cName(c))}</b><small>${esc(cSub(c))}</small></span></span></td><td data-l="Login">${chip(s)}</td><td data-l="Profile">${kit}</td><td data-l="Reach">${r && reach(r) ? fmtNum(reach(r)) : '<span class="muted">—</span>'}</td><td data-l="Joined">${c.acc ? esc(date(c.acc.createdAt)) : '<span class="muted">—</span>'}</td><td class="lead"><div class="acts">${acts}</div></td></tr>`;
      }).join('');
      return hello('Creators and pages', ui.q ? `Results for “${esc(ui.q)}”` : 'Everyone on the Campus Creators roster, and who can sign in to their account.', btnAdd('creator'))
        + filters('creators', [['all', 'All', n('all')], ['pending', 'Waiting for review', n('pending')], ['approved', 'Approved', n('approved')], ['declined', 'Declined', n('declined')], ['nologin', 'No login yet', n('nologin')]])
        + `<section class="card scroll">${shown.length ? `<table class="stack"><thead><tr><th>Name</th><th>Login</th><th>Profile</th><th>Reach</th><th>Joined</th><th><span hidden>Actions</span></th></tr></thead><tbody>${rows}</tbody></table>` : empty('Nobody here', ui.q ? 'No creators match your search.' : 'No creators in this view.', 'cr')}</section>`;
    },

    brands() {
      const list = D.brands.filter(bMatch);
      const f = ui.f.brands;
      const shown = list.filter((b) => f === 'all' || (f === 'active' ? b.active : !b.active));
      const cards = shown.map((b) => `
        <article class="cc ${b.active ? '' : 'off'}">
          <div class="tp"><div class="who">${av(b.brandName, '', 'l sq')}<div><h3>${esc(b.brandName)}</h3><small>${esc(b.contactName || 'No contact name')}</small></div></div>${b.active ? '<span class="ch g">Active</span>' : '<span class="ch n">Turned off</span>'}</div>
          <div class="meta">${esc(b.email)}${b.hasPassword ? '' : '<br>No saved password to show'}</div>
          <div class="nums"><div><b>${bCamps(b).length}</b>${bCamps(b).length === 1 ? 'Campaign' : 'Campaigns'}</div><div><b>${b.lastLoginAt ? esc(date(b.lastLoginAt, false)) : '—'}</b>Last sign-in</div><div><b>${esc(date(b.createdAt, false))}</b>Added</div></div>
          <div class="acts"><button class="btn sm" type="button" data-act="brand-edit" data-id="${b.id}">Edit</button>${b.hasPassword ? `<button class="btn sm" type="button" data-act="brand-show" data-id="${b.id}">Show password</button>` : ''}<button class="btn sm" type="button" data-act="brand-pw" data-id="${b.id}">New password</button><button class="btn sm" type="button" data-act="brand-toggle" data-id="${b.id}">${b.active ? 'Turn off' : 'Turn on'}</button></div>
        </article>`).join('');
      return hello('Brands', ui.q ? `Results for “${esc(ui.q)}”` : 'Logins brand partners use to review their campaigns and open their reports, without a passcode.', btnAdd('brand-dk'))
        + filters('brands', [['all', 'All', list.length], ['active', 'Active', list.filter((b) => b.active).length], ['off', 'Turned off', list.filter((b) => !b.active).length]])
        + (shown.length ? `<div class="cgrid">${cards}</div>` : `<section class="card">${empty('No brand logins here', D.brands.length ? 'Nothing matches this view.' : 'Add a login so a brand can review its campaigns.', 'br')}</section>`);
    },

    content() {
      const every = rvItems();
      const camps = D.campaigns.filter((c) => (c.submissions || []).some((x) => x.state !== 'replaced'));
      const o = (k, l, cur) => `<option value="${esc(k)}" ${cur === k ? 'selected' : ''}>${esc(l)}</option>`;
      const sel = (id, label, opts, cur) => `<select id="${id}" class="csort" aria-label="${label}">${opts.map(([k, l]) => o(k, l, cur)).join('')}</select>`;
      const t = ct();
      const sub = !every.length ? 'Every video, photo and link creators send shows up here.' : 'Every video, photo and link from creators, with where it is in internal review and with the brand.';
      if (!every.length) return hello('Content submissions', sub) + `<div class="card empty-state">${ico('pl')}<b>No submissions yet</b><p>When a creator sends a video, photo or link from their account, it lands here.</p></div>`;
      return hello('Content submissions', sub, `<button class="btn" type="button" data-act="ct-export">${ico('dn')} Export</button>`)
        + `<div class="ctbar"><label class="csrch">${ico('sr')}<input id="ctq" type="search" placeholder="Search title, creator, campaign" aria-label="Search submissions" autocomplete="off" value="${esc(t.q)}"></label>`
        + sel('ctc', 'Campaign', [['all', 'All campaigns'], ...camps.map((c) => [String(c.id), `${c.name} · ${c.brandName}`])], t.camp)
        + sel('cti', 'Internal review', [['any', 'Internal: any'], ...RV_COLS.map(([k, l]) => [k, `Internal: ${l}`])], t.int)
        + sel('ctl', 'Client approval', [['any', 'Client: any'], ['none', 'Client: Not sent'], ...CL_COLS.map(([k, l]) => [k, `Client: ${l}`])], t.cli)
        + `<div class="ctright"><span class="ctcount" id="ctCount" aria-live="polite"></span><div class="vtog" role="group" aria-label="View">${[['list', 'List', 'ls'], ['grid', 'Grid', 'ov']].map(([k, l, i]) => `<button type="button" data-act="ct-view" data-k="${k}" aria-pressed="${t.view === k}" aria-label="${l} view" title="${l} view">${ico(i)}</button>`).join('')}</div></div></div>`
        + `<div id="ctList">${ctList()}</div>`;
    },

    reviews() {
      const every = rvItems();
      const all = boardItems(every);
      const items = ui.rc === 'all' ? all : all.filter(({ c }) => String(c.id) === ui.rc);
      const waiting = items.filter(({ s }) => s.state === 'submitted').length;
      const camps = D.campaigns.filter((c) => (c.submissions || []).some((x) => x.state !== 'replaced'));
      const sub = !every.length ? 'Everything creators send you shows up here, to check against the brief before it counts.'
        : waiting ? `${plural(waiting, 'submission')} waiting. Check each one against the brief before it counts.` : 'Nothing waiting. You are all caught up.';
      const tools = toolbar(camps.length > 1 ? `<select id="rvc" aria-label="Show submissions for">${[['all', 'All campaigns'], ...camps.map((c) => [String(c.id), `${c.name} · ${c.brandName}`])].map(([k, l]) => `<option value="${esc(k)}" ${ui.rc === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : '', every);
      if (!every.length) return hello('Internal reviews', sub) + `<div class="rvbar">${stepper('reviews')}</div>` + `<div class="card empty-state">${ico('rv')}<b>No submissions yet</b><p>When a creator sends a video, photo or link from their account, it lands here as “Not started”.</p></div>`;
      return hello('Internal reviews', sub) + `<div class="rvbar">${stepper('reviews')}${tools}</div>` + `<div class="rvboard">${RV_COLS.map(([k, l, tone]) => {
        const col = items.filter(({ s }) => rvCol(s) === k);
        return `<section class="rvcol" aria-label="${l}"><header><span class="dotc ${tone}"></span><b>${l}</b>${archAll(k === 'ok' ? col : [], 'reviews')}<em>${col.length}</em></header>${col.length ? col.map(rvCard).join('') : '<div class="rvnone">Nothing here</div>'}</section>`;
      }).join('')}</div>`;
    },
    approvals() {
      const every = clItems();
      const all = boardItems(every);
      const items = ui.rc === 'all' ? all : all.filter(({ c }) => String(c.id) === ui.rc);
      const open = items.filter(({ s }) => ['wait', 'late'].includes(clCol(s))).length;
      const late = items.filter(({ s }) => clCol(s) === 'late').length;
      const sub = !every.length ? 'Send submissions you approved to the brand from Internal reviews. Their answers are recorded here.'
        : open ? `${plural(open, 'submission')} waiting on a brand${late ? `, ${late} overdue` : ''}. Answers are recorded when the brand replies in their login.` : 'No brand is keeping you waiting.';
      const camps = D.campaigns.filter((c) => (c.submissions || []).some((x) => x.client && x.state !== 'replaced'));
      const tools = toolbar(camps.length > 1 ? `<select id="rvc" aria-label="Show submissions for">${[['all', 'All campaigns'], ...camps.map((c) => [String(c.id), `${c.name} · ${c.brandName}`])].map(([k, l]) => `<option value="${esc(k)}" ${ui.rc === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : '', every);
      if (!every.length) return hello('Client approvals', sub) + `<div class="rvbar">${stepper('approvals')}</div>` + `<div class="card empty-state">${ico('ca')}<b>Nothing sent to a brand yet</b><p>Approve a submission in Internal reviews, then use “Send to client”. The brand gets an email and answers from their account.</p><button class="btn dk" type="button" data-page="reviews">Go to Internal reviews</button></div>`;
      return hello('Client approvals', sub) + `<div class="rvbar">${stepper('approvals')}${tools}</div>` + `<div class="rvboard">${CL_COLS.map(([k, l, tone]) => {
        const col = items.filter(({ s }) => clCol(s) === k).sort((a, b) => ts(b.s.client.sentAt) - ts(a.s.client.sentAt));
        return `<section class="rvcol" aria-label="${l}"><header><span class="dotc ${tone}"></span><b>${l}</b>${archAll(k === 'ok' ? col : [], 'approvals')}<em>${col.length}</em></header>${col.length ? col.map(clCard).join('') : '<div class="rvnone">Nothing here</div>'}</section>`;
      }).join('')}</div>`;
    },
    campaigns() {
      const all = D.campaigns;
      const n = (k) => all.filter((c) => k === 'all' || c.status === k).length;
      const live = all.filter((c) => LIVE.includes(c.status)).length;
      return hello('Campaigns', ui.q ? `Results for “${esc(ui.q)}”` : all.length ? `${plural(all.length, 'campaign')} · ${live} live` : 'Plan each campaign: the brief, the checklist, who’s on it and when it’s due.', btnAdd('campaign'))
        + filters('campaigns', [['all', 'All', n('all')], ['active', 'Active', n('active')], ['review', 'In review', n('review')], ['wrapping', 'Wrapping up', n('wrapping')], ['draft', 'Draft', n('draft')], ['completed', 'Completed', n('completed')]])
        + `<div class="ctools"><label class="csrch">${ico('sr')}<input id="cq" type="search" placeholder="Search campaigns or brands" aria-label="Search campaigns or brands" autocomplete="off" value="${esc(ui.cq)}"></label>`
        + `<select id="csort" class="csort" aria-label="Sort campaigns">${[['deadline', 'Deadline'], ['newest', 'Newest'], ['name', 'Name'], ['brand', 'Brand'], ['progress', 'Progress']].map(([k, l]) => `<option value="${k}" ${ui.csort === k ? 'selected' : ''}>Sort: ${l}</option>`).join('')}</select>`
        + `<div class="vtog" role="group" aria-label="View">${[['list', 'List', 'ls'], ['grid', 'Grid', 'ov']].map(([k, l, i]) => `<button type="button" data-view="${k}" aria-pressed="${ui.cview === k}" aria-label="${l} view" title="${l} view">${ico(i)}</button>`).join('')}</div></div>`
        + `<div id="clist">${campList()}</div>`;
    },

    reports() {
      const tab = ui.q ? 'brand' : rpt.tab;
      const tabs = `<div class="rtabs" role="tablist">${[['perf', 'Performance'], ['indiv', 'Individual'], ['brand', 'Brand reports']].map(([k, l]) => `<button type="button" role="tab" data-act="rp-tab" data-k="${k}" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${l}${k === 'brand' ? `<em>${D.reports.length}</em>` : ''}</button>`).join('')}</div>`;
      const ranges = tab === 'perf' || tab === 'indiv' ? `<div class="filters" role="group" aria-label="Period">${[['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']].map(([k, l]) => `<button type="button" data-act="rp-range" data-k="${k}" class="${rpt.range === k ? 'on' : ''}" aria-pressed="${rpt.range === k}">${l}</button>`).join('')}</div>` : '';
      if (tab === 'indiv') return hello('Individual report', 'Search a creator or page by name to see how they are doing and download their report.') + `<div class="rbar noprint">${tabs}${ranges}</div>` + indivView();
      if (tab === 'perf') return hello('Reports', 'How your campaigns, creators and brands are performing. The brand reports you share with a passcode are under Brand reports.') + `<div class="rbar">${tabs}${ranges}</div>` + perfView();
      const list = D.reports.filter(rMatch).sort((a, b) => ts(b.updatedAt) - ts(a.updatedAt));
      const unlinked = D.reports.filter((r) => !D.campaigns.some((c) => c.reportId === r.id)).length;
      const cards = list.map((r) => {
        const logins = D.brands.filter((b) => bReportIds(b).includes(r.id)).length;
        const camp = D.campaigns.find((c) => c.reportId === r.id);
        const more = r.creators.length - 6;
        return `
        <article class="cc">
          <div class="tp"><span class="ch n">${esc(r.brandName || 'Brand')}</span><span class="muted" style="font-size:13px">Updated ${esc(date(r.updatedAt, false))}</span></div>
          <div class="who">${logo(r)}<div><h3>${esc(r.title || r.brandName || 'Untitled report')}</h3><small>${esc(r.slug ? `${location.host}/report/${r.slug}` : '')}</small>${camp ? `<small>Campaign: <button type="button" class="nm" data-camp="${camp.id}">${esc(camp.name)}</button></small>` : `<small><span class="ch a">No campaign</span> <button type="button" class="nm" data-act="report-link" data-id="${esc(r.id)}">Link to a campaign</button></small>`}</div></div>
          <div class="nums"><div><b>${r.creators.length}</b>Creators</div><div><b>${r.postCount}</b>Posts</div><div><b>${logins}</b>Brand logins</div></div>
          ${r.creators.length ? `<div class="cast">${r.creators.slice(0, 6).map((n) => av(n, '', 's')).join('')}${more > 0 ? `<small>+${more} more</small>` : ''}</div>` : ''}
          <div class="acts"><button class="btn dk sm" type="button" data-act="report-open" data-id="${esc(r.id)}">Open report</button><button class="btn sm" type="button" data-act="report-copy" data-id="${esc(r.id)}">Copy link</button></div>
        </article>`;
      }).join('');
      return hello('Reports', ui.q ? `Results for “${esc(ui.q)}”` : 'Each brand report belongs to a campaign: who posted, and who can open it.', btnAdd('report')) + `<div class="rbar">${tabs}</div>`
        + (unlinked ? `<p class="note" style="margin:0 0 14px">${plural(unlinked, 'report')} ${unlinked === 1 ? 'isn’t' : 'aren’t'} linked to a campaign. Use “Link to a campaign” on the card to connect ${unlinked === 1 ? 'it' : 'them'}.</p>` : '')
        + (list.length ? `<div class="cgrid">${cards}</div>` : `<section class="card">${empty('No reports here', D.reports.length ? 'No reports match your search.' : 'Add a brand report to share a campaign’s results with the brand.', 'rp')}</section>`);
    },

    inbox() {
      const list = D.messages.filter((m) => matchQ(m.name, m.email, m.message, m.talent));
      const seen = seenAt();
      const rows = list.map((m) => `
        <div class="row msgrow" data-act="msg-toggle" role="button" tabindex="0" aria-expanded="false">
          ${av(m.name)}
          <div class="info"><b>${esc(m.name)}${ts(m.receivedAt) > seen ? ' <span class="ch b">New</span>' : ''}</b><small>${esc(m.email)}${m.talent ? ` · about ${esc(m.talent)}` : ''} · ${esc(ago(m.receivedAt))}</small><div class="msg">${esc(m.message)}</div></div>
          <div class="acts"><a class="btn sm" href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: your message to Campus Creators')}">Reply</a><button class="btn bad sm" type="button" data-act="msg-delete" data-id="${m.id}">Delete</button></div>
        </div>`).join('');
      return hello('Inbox', ui.q ? `Results for “${esc(ui.q)}”` : 'Messages from the contact form on campuscreators.ca. Click a message to read all of it.')
        + `<section class="card">${rows || empty('No messages', ui.q ? 'Nothing matches your search.' : 'Contact form messages show up here.', 'in')}</section>`;
    },

    team() {
      const list = D.team.filter((m) => matchQ(m.username));
      const rows = list.map((m) => `<tr><td class="lead"><span class="who">${av(m.username)}<span><b>${esc(m.username)}</b>${m.username === D.me ? '<small>You</small>' : ''}</span></span></td><td data-l="Added">${esc(date(m.createdAt))}</td><td class="lead"><div class="acts">${m.username === D.me ? '' : `<button class="btn bad sm" type="button" data-act="team-remove" data-id="${esc(m.username)}">Remove</button>`}</div></td></tr>`).join('');
      return hello('Team', 'Everyone with a Campus Creators staff login.', `<button class="btn dk" type="button" data-act="team-add">+ Add teammate</button>`)
        + `<section class="card scroll">${rows ? `<table class="stack"><thead><tr><th>Username</th><th>Added</th><th><span hidden>Actions</span></th></tr></thead><tbody>${rows}</tbody></table>` : empty('Nobody here', 'No teammates match your search.', 'tm')}</section>`;
    },

    search() {
      const cs = D.creators.filter(cMatch).slice(0, 8), bs = D.brands.filter(bMatch).slice(0, 8), rs = D.reports.filter(rMatch).slice(0, 8);
      const ks = D.campaigns.filter((c) => matchQ(campText(c))).slice(0, 8);
      const kp = ks.map((c) => `<div class="row" data-camp="${c.id}" role="button" tabindex="0">${blogo(c.brandName)}<div class="info"><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small></div>${cchip(c.status)}</div>`).join('');
      const cr = cs.map((c) => `<div class="row" data-open="${c.key}" role="button" tabindex="0">${av(cName(c), c.ros && c.ros.photo)}<div class="info"><b>${esc(cName(c))}</b><small>${esc(cSub(c))}</small></div><div class="chips">${chip(cStatus(c))}</div></div>`).join('');
      const br = bs.map((b) => `<div class="row" data-act="brand-edit" data-id="${b.id}" role="button" tabindex="0">${av(b.brandName, '', 'sq')}<div class="info"><b>${esc(b.brandName)}</b><small>${esc(b.contactName)} · ${esc(b.email)}</small></div></div>`).join('');
      const rp = rs.map((r) => `<div class="row" data-page="reports" role="button" tabindex="0">${logo(r)}<div class="info"><b>${esc(r.title || r.brandName)}</b><small>${esc(r.brandName)} · ${plural(r.creators.length, 'creator')}</small></div></div>`).join('');
      const none = !cr && !br && !rp && !kp;
      return hello('Search', `Results for “${esc(ui.q)}”`)
        + (none ? `<section class="card">${empty('No results', 'Try a name, an email, a brand or a campaign.', 'cr')}</section>`
          : `<div class="cols">${card('Creators and pages', '', cr || empty('No creators', '', 'cr'), cr ? lnk('creators', 'See all') : '')}<div style="display:grid;gap:20px">${card('Campaigns', '', kp || empty('No campaigns', '', 'cp'))}${card('Brands', '', br || empty('No brands', '', 'br'))}${card('Reports', '', rp || empty('No reports', '', 'rp'))}</div></div>`);
    },
  };

  function logo(r, cls = '') {
    const src = safeUrl(r.brandLogo) || (String(r.brandLogo || '').startsWith('/') ? r.brandLogo : '');
    return `<span class="logo ${cls}" aria-hidden="true">${esc(ini(r.brandName))}${src ? `<img src="${esc(src)}" alt="" loading="lazy" style="position:absolute;inset:0;background:var(--soft)">` : ''}</span>`;
  }

  function activity() {
    const ev = [];
    D.talents.forEach((a) => {
      ev.push({ t: a.createdAt, html: `<b>${esc(a.name)}</b> got an ambassador account` });
      if (a.lastLoginAt) ev.push({ t: a.lastLoginAt, html: `<b>${esc(a.name)}</b> signed in` });
    });
    D.brands.forEach((b) => { if (b.lastLoginAt) ev.push({ t: b.lastLoginAt, html: `<b>${esc(b.contactName || b.email)}</b> from ${esc(b.brandName)} signed in` }); });
    D.reports.forEach((r) => ev.push({ t: r.updatedAt, html: `<b>${esc(r.title || r.brandName)}</b> report was updated` }));
    D.campaigns.forEach((c) => {
      ev.push({ t: c.createdAt, html: `<b>${esc(c.name)}</b> campaign was added${c.createdBy ? ` by ${esc(c.createdBy)}` : ''}` });
      (c.brandReviews || []).forEach((r) => ev.push({ t: r.at, html: `<b>${esc(r.by)}</b> ${r.state === 'approved' ? 'approved' : 'asked for changes on'} <b>${esc(c.name)}</b>` }));
      c.creators.forEach((x) => { if (x.joinedAt) ev.push({ t: x.joinedAt, html: `<b>${esc(crInfo(x).name)}</b> joined <b>${esc(c.name)}</b>` }); });
      (c.submissions || []).forEach((x) => {
        ev.push({ t: x.at, html: `<b>${esc(crInfo({ ref: x.ref, name: x.by }).name)}</b> sent ${x.replaces ? 'a new version' : 'content'} for <b>${esc(c.name)}</b>` });
        if (x.client && x.client.sentAt) ev.push({ t: x.client.sentAt, html: `<b>${esc(x.name)}</b> was sent to ${esc(brandWho(c))}` });
        (x.thread || []).forEach((m) => { if (m.kind === 'approved' || m.kind === 'changes') ev.push({ t: m.at, html: `<b>${esc(m.by)}</b> ${m.kind === 'approved' ? 'approved' : 'asked for changes on'} <b>${esc(x.name)}</b>` }); });
      });
    });
    D.kitAsks.forEach((a) => ev.push({ t: a.mediaKitRequestedAt, html: `<b>${esc(a.name)}</b> asked for a profile` }));
    D.messages.slice(0, 20).forEach((m) => ev.push({ t: m.receivedAt, html: `<b>${esc(m.name)}</b> sent a message` }));
    const top = ev.filter((e) => ts(e.t)).sort((a, b) => ts(b.t) - ts(a.t)).slice(0, 8);
    if (!top.length) return empty('Nothing yet', 'Sign-ups, sign-ins, campaigns and report updates show up here.', 'ov');
    return top.map((e) => `<div class="row static"><div class="info"><span class="evt">${e.html}</span><small>${esc(ago(e.t))}</small></div></div>`).join('');
  }

  /* ======================= SHELL ======================= */
  function nav() {
    // grouped by the job: the work on campaigns in the order it flows, then people, then what is shared and said.
    // A highlighted number is something for you to do; a muted one is just a total.
    const groups = [
      ['', [['overview', 'Overview', 'ov']]],
      ['Campaigns', [
        ['campaigns', 'Campaigns', 'cp', D.joinAsks.length || D.campaigns.filter((c) => LIVE.includes(c.status)).length, D.joinAsks.length > 0],
        ['content', 'Content', 'pl', rvItems().filter(({ s }) => !s.archivedAt).length],
        ['reviews', 'Internal reviews', 'rv', D.toReview.length, true],
        ['approvals', 'Client approvals', 'ca', D.clientTodo.length, true],
      ]],
      ['People', [
        ['creators', 'Creators and pages', 'cr', D.pending.length, true],
        ['brands', 'Brands', 'br', D.brands.filter((b) => b.active).length],
      ]],
      ['Sharing', [
        ['reports', 'Reports', 'rp', D.reports.length],
        ['inbox', 'Inbox', 'in', D.messages.filter((m) => ts(m.receivedAt) > seenAt()).length, true],
      ]],
      ['Workspace', [['team', 'Team', 'tm']]],
    ];
    const cur = ui.page === 'search' ? '' : ui.page;
    const item = ([p, l, i, n, hot]) => `<button type="button" class="${cur === p ? 'on' : ''}" data-page="${p}" ${cur === p ? 'aria-current="page"' : ''} title="${l}">${ico(i)}<span class="nt">${l}</span>${n ? `<span class="n ${hot ? 'hot' : ''}">${n}</span>` : ''}</button>`;
    $('#nav').innerHTML = groups.map(([label, list]) => `<div class="ng" ${label ? `role="group" aria-label="${label}"` : ''}>${label ? `<div class="nl" aria-hidden="true">${label}</div>` : ''}${list.map(item).join('')}</div>`).join('');
    $('#me').innerHTML = `${av(D.me, '', 's')}<span>${esc(D.me)}</span>`;
    $('#crumb').innerHTML = `<span>Workspace / </span><b>${TITLES[ui.page]}</b>`;
    bell();
  }

  /* ---------- Reports: how the campaigns are performing ---------- */
  // The brand reports (shareable, with a passcode) live under their own tab.
  const rpt = { tab: 'perf', range: '30', who: '' }; // who: the creator key (D.creators) shown on the Individual tab
  const dur = (ms) => {
    if (!(ms >= 0)) return '—';
    const h = ms / 3600000;
    return h < 1 ? `${Math.max(1, Math.round(ms / 60000))}m` : h < 48 ? `${Math.round(h * 10) / 10}h` : `${Math.round(h / 24 * 10) / 10}d`;
  };
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const pct = (n, d) => (d ? `${Math.round(n / d * 100)}%` : '—');
  function perfData() {
    const since = rpt.range === 'all' ? 0 : Date.now() - Number(rpt.range) * DAY;
    const inR = (t) => ts(t) > 0 && ts(t) >= since;
    const all = D.campaigns.flatMap((c) => (c.submissions || []).map((s) => ({ c, s })));
    const pieces = all.filter(({ s }) => s.state !== 'replaced' && inR(s.at));
    const decided = all.filter(({ s }) => s.client && inR(s.client.decidedAt));
    const approved = decided.filter(({ s }) => s.client.status === 'approved');
    const revisions = all.flatMap(({ c, s }) => (s.thread || []).filter((m) => m.kind === 'changes' && inR(m.at)).map((m) => ({ c, s, m })));
    return { since, inR, all, pieces, decided, approved, revisions };
  }
  /* ---------- Reports: one creator ---------- */
  const indivRefs = (c) => new Set([c.ros && 'r:' + c.ros.id, c.acc && 'a:' + c.acc.id].filter(Boolean));
  function indivData(c) {
    const P = perfData();
    const refs = indivRefs(c);
    const mine = P.all.filter(({ s }) => refs.has(s.ref));
    const pieces = mine.filter(({ s }) => s.state !== 'replaced' && P.inR(s.at));
    const decided = mine.filter(({ s }) => s.client && P.inR(s.client.decidedAt));
    const approved = decided.filter(({ s }) => s.client.status === 'approved');
    const revisions = mine.flatMap(({ c: cp, s }) => (s.thread || []).filter((m) => m.kind === 'changes' && P.inR(m.at)).map((m) => ({ c: cp, s, m })));
    const camps = D.campaigns.filter((cp) => cp.creators.some((x) => refs.has(x.ref)) || mine.some(({ c: q }) => q.id === cp.id)).map((cp) => {
      const inC = (x) => x.c.id === cp.id;
      return { c: cp, sent: pieces.filter(inC).length, ok: approved.filter(inC).length, rev: revisions.filter(inC).length };
    }).sort((a, b) => (b.sent + b.ok) - (a.sent + a.ok) || a.c.name.localeCompare(b.c.name));
    const name = cName(c).trim().toLowerCase();
    const reps = D.reports.filter((r) => r.creators.some((n) => String(n).trim().toLowerCase() === name));
    const recent = mine.filter(({ s }) => s.state !== 'replaced').sort((a, b) => ts(b.s.at) - ts(a.s.at)).slice(0, 12);
    return { P, pieces, decided, approved, revisions, camps, reps, recent, toApprove: avg(approved.map(({ s }) => ts(s.client.decidedAt) - ts(s.at)).filter((n) => n >= 0)) };
  }
  const indivPlace = (c) => (c.ros && c.ros.location) || '';
  function indivView() {
    const c = byKey(rpt.who);
    const search = `<div class="fl assign noprint"><label for="rpq">Find a creator or page</label><input id="rpq" type="search" placeholder="Search by name" autocomplete="off"><div class="assign-res" id="rpRes" hidden></div></div>`;
    if (!c) return search + empty('Pick someone to start', 'Their numbers, campaigns and content show here, ready to download.', 'cr');
    const d = indivData(c);
    const rangeName = rpt.range === 'all' ? 'all time' : `the last ${rpt.range} days`;
    const tile = (l, v, sub, i) => `<div class="kpi"><span class="t"><span>${l}</span><span class="ic">${ico(i)}</span></span><b>${v}</b><span class="d">${sub}</span></div>`;
    const firstTime = d.approved.filter(({ s }) => !s.replaces).length;
    const socials = c.ros ? c.ros.socials.filter((x) => x.platform) : [];
    const meta = [c.ros && c.ros.niche, c.acc && c.acc.niche, indivPlace(c), c.acc ? c.acc.email : c.ros && c.ros.email].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
    const head = `<section class="card indiv-hd"><div class="pad"><div class="who">${av(cName(c), (c.ros && c.ros.photo) || '', 'xl')}<div class="info"><h2 class="disp" style="font-size:20px">${esc(cName(c))}</h2><p class="muted">${esc(meta.join(' · ') || cSub(c))}</p>${socials.length ? `<div class="chips">${socials.map((x) => `<span class="ch n">${esc(x.platform)}${x.followers ? ` ${esc(x.followers)}` : ''}</span>`).join('')}</div>` : ''}</div>
      <div class="acts noprint"><button class="btn dk sm" type="button" data-act="rp-print">Download PDF</button><button class="btn sm" type="button" data-act="rp-csv">Download CSV</button><button class="btn sm" type="button" data-act="rp-clear">Change</button></div></div>
      <p class="muted" style="font-size:13px;margin-top:10px">Covers ${esc(rangeName)} · made ${esc(date(new Date().toISOString()))}</p></div></section>`;
    const kp = `<div class="kpis" style="--k:5">${[
      tile('Submitted', d.pieces.length, 'Pieces sent', 'fi'),
      tile('Brand approved', d.approved.length, d.approved.length ? `${firstTime} approved first time` : 'None yet', 'ca'),
      tile('Approval rate', pct(d.approved.length, d.decided.length), d.decided.length ? `of ${plural(d.decided.length, 'brand answer')}` : 'No brand answers yet', 'ok'),
      tile('Time to approval', dur(d.toApprove), 'From upload to brand yes', 'ck'),
      tile('Revision requests', d.revisions.length, d.revisions.length ? 'Changes asked for' : 'None asked', 'un'),
    ].join('')}</div>`;
    const crow = d.camps.map((r) => { const [due, late] = dueText(r.c); return `<tr><td class="lead"><span class="who">${blogo(r.c.brandName)}<span><b>${esc(r.c.name)}</b><small>${esc(r.c.brandName)}</small></span></span></td><td data-l="Status">${esc(CST[r.c.status] ? CST[r.c.status][0] : r.c.status)}</td><td data-l="Sent">${r.sent}</td><td data-l="Approved">${r.ok}</td><td data-l="Revisions">${r.rev}</td><td data-l="Due"><span class="${late}">${r.c.deadline ? esc(due) : '—'}</span></td></tr>`; }).join('');
    const camps = `<section class="card scroll" style="margin-top:20px"><header><div><h3>Campaigns</h3><p>${plural(d.camps.length, 'campaign')} they are on or have sent content to</p></div></header>${crow
      ? `<table class="stack"><thead><tr><th>Campaign</th><th>Status</th><th>Sent</th><th>Approved</th><th>Revisions</th><th>Due</th></tr></thead><tbody>${crow}</tbody></table>`
      : empty('Not on a campaign yet', 'Add them from a campaign’s drawer.', 'cp')}</section>`;
    const rows = d.recent.map(({ c: cp, s: x }) => { const cl = clCol(x); return `<div class="row static"><div class="info"><b>${esc(x.name)}</b><small>${esc(cp.name)} · ${esc(date(x.at, false))} · v${version(cp, x)}</small></div><span class="ch ${CT_INT_TONE[rvCol(x)]}">Internal: ${CT_INT[rvCol(x)]}</span><span class="ch ${cl ? CT_CLI_TONE[cl] : 'n'}">Brand: ${cl ? CT_CLI[cl] : 'Not sent'}</span></div>`; }).join('');
    const content = `<section class="card" style="margin-top:20px"><header><div><h3>Latest content</h3><p>Their ${Math.min(12, d.recent.length)} most recent pieces, all time</p></div></header>${rows || '<div class="pad muted">Nothing sent yet.</div>'}</section>`;
    const reps = `<section class="card" style="margin-top:20px"><header><div><h3>In brand reports</h3><p>${plural(d.reps.length, 'report')}</p></div></header>${d.reps.length ? d.reps.map((r) => `<div class="row static"><div class="info"><b>${esc(r.title || r.brandName)}</b><small>${esc(r.brandName)} · updated ${esc(date(r.updatedAt, false))}</small></div></div>`).join('') : '<div class="pad muted">Not in a brand report yet.</div>'}</section>`;
    return search + `<div class="indiv">${head}${kp}${camps}${content}${reps}</div>`;
  }
  function indivCsv() {
    const c = byKey(rpt.who);
    if (!c) return;
    const d = indivData(c);
    const rangeName = rpt.range === 'all' ? 'All time' : `Last ${rpt.range} days`;
    const lines = [
      ['Individual report', cName(c)], ['Period', rangeName], ['Made', new Date().toISOString().slice(0, 10)], [],
      ['Submitted', d.pieces.length], ['Brand approved', d.approved.length], ['Approval rate', pct(d.approved.length, d.decided.length)],
      ['Time to approval', dur(d.toApprove)], ['Revision requests', d.revisions.length], [],
      ['Campaign', 'Brand', 'Status', 'Sent', 'Approved', 'Revisions'],
      ...d.camps.map((r) => [r.c.name, r.c.brandName, CST[r.c.status] ? CST[r.c.status][0] : r.c.status, r.sent, r.ok, r.rev]), [],
      ['Content', 'Campaign', 'Version', 'Submitted', 'Internal review', 'Brand approval'],
      ...d.recent.map(({ c: cp, s: x }) => [x.name, cp.name, version(cp, x), x.at ? new Date(ts(x.at)).toISOString().slice(0, 10) : '', CT_INT[rvCol(x)], clCol(x) ? CT_CLI[clCol(x)] : 'Not sent']),
    ];
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${cName(c).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Report downloaded');
  }
  // search box on the Individual tab
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'rpq') return;
    const q = e.target.value.trim().toLowerCase();
    const box = $('#rpRes');
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const score = (c) => { const n = cName(c).toLowerCase(); return n.startsWith(q) ? 0 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : cSub(c).toLowerCase().includes(q) ? 3 : -1; };
    const hits = D.creators.map((c) => ({ c, s: score(c) })).filter((h) => h.s >= 0).sort((a, b) => a.s - b.s || cName(a.c).localeCompare(cName(b.c))).slice(0, 8);
    box.innerHTML = hits.length
      ? hits.map(({ c }) => `<button type="button" class="ares" data-act="rp-who" data-k="${esc(c.key)}">${av(cName(c), c.ros && c.ros.photo, 's')}<span><b>${esc(cName(c))}</b><small>${esc(cSub(c))}</small></span><em>Report</em></button>`).join('')
      : '<p class="muted" style="padding:8px">No one matches that name.</p>';
    box.hidden = false;
  });
  function perfView() {
    const P = perfData();
    const { pieces, decided, approved, revisions } = P;
    const firstTime = approved.filter(({ s }) => !s.replaces).length;
    const toApprove = avg(approved.map(({ s }) => ts(s.client.decidedAt) - ts(s.at)).filter((n) => n >= 0));
    const tile = (l, v, d, i, cls = '') => `<div class="kpi ${cls}"><span class="t"><span>${l}</span><span class="ic">${ico(i)}</span></span><b>${v}</b><span class="d">${d}</span></div>`;
    const rangeName = rpt.range === 'all' ? 'all time' : `the last ${rpt.range} days`;
    let h = `<div class="kpis" style="--k:5">${[
      tile('Submitted', pieces.length, 'Pieces creators sent', 'fi'),
      tile('Brand approved', approved.length, approved.length ? `${firstTime} approved first time` : 'None yet', 'ca'),
      tile('Approval rate', pct(approved.length, decided.length), decided.length ? `of ${plural(decided.length, 'brand answer')}` : 'No brand answers yet', 'ok'),
      tile('Time to approval', dur(toApprove), 'From upload to brand yes', 'ck'),
      tile('Revision requests', revisions.length, revisions.length ? 'Changes asked for' : 'None asked', 'un', revisions.length > 6 ? 'dwarn' : ''),
    ].join('')}</div>`;

    // the last 8 weeks, week by week
    const weeks = [...Array(8)].map((_, i) => { const end = Date.now() - (7 - i) * 7 * DAY, start = end - 7 * DAY; return { start, end, sub: 0, ok: 0 }; });
    const wk = (t) => weeks.find((w) => ts(t) > w.start && ts(t) <= w.end);
    P.all.forEach(({ s }) => {
      if (s.state !== 'replaced') { const w = wk(s.at); if (w) w.sub++; }
      if (s.client && s.client.status === 'approved') { const w = wk(s.client.decidedAt); if (w) w.ok++; }
    });
    const top = Math.max(1, ...weeks.map((w) => Math.max(w.sub, w.ok)));
    const bar = (n, cls) => `<i class="${cls}${n ? '' : ' z'}" style="height:${n ? Math.max(6, Math.round(n / top * 100)) : 0}%">${n ? `<b>${n}</b>` : ''}</i>`;
    const chartLabel = `Submissions and brand approvals per week: ${weeks.map((w) => `${date(new Date(w.end).toISOString(), false)} ${w.sub} sent ${w.ok} approved`).join('; ')}`;
    const chart = weeks.some((w) => w.sub || w.ok)
      ? `<div class="pfchart" role="img" aria-label="${esc(chartLabel)}">${weeks.map((w) => `<div class="pfw"><div class="pfbars">${bar(w.sub, 's')}${bar(w.ok, 'a')}</div><small>${esc(date(new Date(w.end).toISOString(), false))}</small></div>`).join('')}</div>
         <div class="pfleg"><span><i class="s"></i>Submitted</span><span><i class="a"></i>Brand approved</span><span>Weeks ending on the date shown</span></div>`
      : empty('No activity yet', 'Weekly submissions and approvals show up here once creators start sending content.', 'rp');

    // where the content got to
    const n1 = pieces.length, n2 = pieces.filter(({ s }) => s.client || s.state === 'approved').length, n3 = pieces.filter(({ s }) => s.client).length, n4 = pieces.filter(({ s }) => s.client && s.client.status === 'approved').length;
    const step = (i, l, n, prev, col) => `<div class="stage"><div class="l"><span><i>${i}</i>${l}</span><b>${n}${prev ? ` <small class="muted">${pct(n, prev)} of the step before</small>` : ''}</b></div><div class="tr"><i style="width:${n1 ? Math.round(n / n1 * 100) : 0}%;background:${col}"></i></div></div>`;
    const funnel = n1 ? `<div class="pad">${step(1, 'Submitted', n1, 0, 'var(--ink)')}${step(2, 'Passed internal review', n2, n1, '#8E7CC3')}${step(3, 'Sent to the brand', n3, n2, '#D9A63A')}${step(4, 'Approved by the brand', n4, n3, '#2E9E68')}</div>` : empty('Nothing sent in this period', 'Pick a longer period to see more.', 'rv');
    h += `<div class="cols">${card('Activity by week', 'Last 8 weeks', chart)}${card('Content funnel', `Pieces sent in ${rangeName}`, funnel)}</div>`;

    // campaign by campaign
    const rows = D.campaigns.map((c) => {
      const mine = (x) => x.c.id === c.id;
      const ps = pieces.filter(mine), ap = approved.filter(mine), rv = revisions.filter(mine);
      const t = avg(ap.map(({ s }) => ts(s.client.decidedAt) - ts(s.at)).filter((n) => n >= 0));
      const tt = cTot(c);
      return { c, sent: ps.length, ok: ap.length, rev: rv.length, t, tot: tt, active: ps.length + ap.length + rv.length > 0 };
    }).filter((r) => r.active || LIVE.includes(r.c.status)).sort((a, b) => b.ok - a.ok || b.sent - a.sent || a.c.name.localeCompare(b.c.name));
    const crow = rows.slice(0, 12).map((r) => {
      const [due, late] = dueText(r.c);
      return `<tr class="click" data-camp="${r.c.id}" tabindex="0"><td class="lead"><span class="who">${blogo(r.c.brandName)}<span><b>${esc(r.c.name)}</b><small>${esc(r.c.brandName)}</small></span></span></td>
        <td data-l="Progress">${pbar(r.tot.a, r.c.deliverables, 'g')}</td><td data-l="Sent">${r.sent}</td><td data-l="Approved">${r.ok}</td><td data-l="Revisions">${r.rev}</td><td data-l="Time to approval">${dur(r.t)}</td><td data-l="Due"><span class="${late}">${r.c.deadline ? esc(due) : '—'}</span></td></tr>`;
    }).join('');
    h += `<section class="card scroll rpcamp" style="margin-top:20px"><header><div><h3>Campaigns</h3><p>Progress is all-time. The other numbers cover ${rangeName}.</p></div>${lnk('campaigns')}</header>${crow
      ? `<table class="stack"><thead><tr><th>Campaign</th><th>Progress</th><th>Sent</th><th>Approved</th><th>Revisions</th><th>Time to approval</th><th>Due</th></tr></thead><tbody>${crow}</tbody></table>`
      : empty('No campaigns yet', 'Start one with Add campaign.', 'cp')}</section>`;

    // creators and brands
    const by = new Map();
    const slot = (c, x) => { const who = crInfo({ ref: x.ref, name: x.by }); const k = x.ref; if (!by.has(k)) by.set(k, { who, sent: 0, ok: 0, rev: 0 }); return by.get(k); };
    pieces.forEach(({ c, s }) => { slot(c, s).sent++; });
    approved.forEach(({ c, s }) => { slot(c, s).ok++; });
    revisions.forEach(({ c, s }) => { slot(c, s).rev++; });
    const crList = [...by.values()].sort((a, b) => b.ok - a.ok || b.sent - a.sent || a.who.name.localeCompare(b.who.name)).slice(0, 8);
    const crRows = crList.map((r) => `<div class="row${r.who.key ? '' : ' static'}" ${r.who.key ? `data-open="${r.who.key}" role="button" tabindex="0"` : ''}>${av(r.who.name, r.who.photo)}<div class="info"><b>${esc(r.who.name)}</b><small>${plural(r.sent, 'piece')} sent · ${r.ok} approved${r.rev ? ` · ${plural(r.rev, 'revision')}` : ''}</small></div></div>`).join('');

    const bm = new Map();
    const bslot = (c) => { const k = c.brandName || 'Brand'; if (!bm.has(k)) bm.set(k, { name: k, sent: 0, answered: 0, times: [], waiting: 0, late: 0 }); return bm.get(k); };
    P.all.forEach(({ c, s }) => {
      if (!s.client) return;
      const r = bslot(c);
      if (P.inR(s.client.sentAt)) r.sent++;
      if (s.client.decidedAt && P.inR(s.client.decidedAt)) { r.answered++; const d = ts(s.client.decidedAt) - ts(s.client.sentAt); if (d >= 0) r.times.push(d); }
      if (s.state !== 'replaced' && s.client.status === 'awaiting') { r.waiting++; if (Date.now() - ts(s.client.sentAt) > OVERDUE_MS) r.late++; }
    });
    const bList = [...bm.values()].filter((r) => r.sent || r.answered || r.waiting).sort((a, b) => b.late - a.late || b.waiting - a.waiting || b.answered - a.answered);
    const bRows = bList.slice(0, 8).map((r) => `<div class="row static">${av(r.name, '', 'sq')}<div class="info"><b>${esc(r.name)}</b><small>${r.sent} sent · ${r.answered} answered</small><small>Replies in ${dur(avg(r.times))}</small></div><div class="pfn">${r.waiting ? `<span class="ch ${r.late ? 'r' : 'b'}">${r.late ? `${r.late} overdue` : `${r.waiting} waiting`}</span>` : '<span class="muted">Nothing waiting</span>'}</div></div>`).join('');
    h += `<div class="cols">${card('Top creators', `By brand approvals in ${rangeName}`, crRows || empty('No creators yet', 'Creators who send content show up here.', 'cr'))}${card('Brand response', 'How fast brands answer', bRows || empty('Nothing sent to brands', 'Brands show up here once you send them content.', 'br'))}</div>`;
    return h;
  }


  function bell() {
    const seen = seenAt();
    const newMsgs = D.messages.filter((m) => ts(m.receivedAt) > seen);
    const asks = changesAsked();
    $('#bdot').hidden = !(D.pending.length || newMsgs.length || asks.length || D.toReview.length || D.joinAsks.length || D.kitAsks.length);
    const items = [
      ...D.toReview.map(({ c, s: x }) => ({ t: x.at, html: `<button type="button" class="it new" data-camp="${c.id}"><b>${esc(crInfo({ ref: x.ref, name: x.by }).name)}</b> sent ${x.replaces ? 'a new version' : 'content'} for ${esc(c.name)}<small>${esc(ago(x.at))} · waiting for review</small></button>` })),
      ...D.joinAsks.map(({ c, r }) => ({ t: r.at, html: `<button type="button" class="it new" data-camp="${c.id}"><b>${esc(asker(r).name)}</b> asked to join ${esc(c.name)}<small>${esc(ago(r.at))}</small></button>` })),
      ...D.kitAsks.map((a) => ({ t: a.mediaKitRequestedAt, html: `<button type="button" class="it new" data-open="a${a.id}"><b>${esc(a.name)}</b> asked for a profile<small>${esc(ago(a.mediaKitRequestedAt))}</small></button>` })),
      ...asks.map(({ c, r }) => ({ t: r.at, html: `<button type="button" class="it new" data-camp="${c.id}"><b>${esc(r.by)}</b> asked for changes on ${esc(c.name)}<small>${esc(ago(r.at))}</small></button>` })),
      ...D.pending.map((a) => ({ t: a.createdAt, html: `<button type="button" class="it new" data-open="a${a.id}"><b>${esc(a.name)}</b> is waiting for review<small>Signed up ${esc(ago(a.createdAt))}</small></button>` })),
      ...newMsgs.slice(0, 8).map((m) => ({ t: m.receivedAt, html: `<button type="button" class="it new" data-page="inbox"><b>${esc(m.name)}</b> sent a message<small>${esc(ago(m.receivedAt))}</small></button>` })),
    ].sort((a, b) => ts(b.t) - ts(a.t));
    $('#bpanel').innerHTML = `<header>Notifications${newMsgs.length ? '<button type="button" data-act="seen">Mark messages read</button>' : ''}</header>${items.length ? items.map((i) => i.html).join('') : '<div class="none">You are all caught up.</div>'}`;
  }

  function render() {
    if (ui.q.trim() && ui.page === 'overview') ui.page = 'search';
    if (!ui.q.trim() && ui.page === 'search') ui.page = 'overview';
    nav();
    $('#main').innerHTML = VIEW[ui.page]();
    if (ui.page === 'content') ctPaint();
    document.title = `${TITLES[ui.page]} | Campaign Workspace`;
  }

  // the Overview keeps itself fresh while it is open and you are not in the middle of something
  setInterval(() => {
    if (document.hidden || ui.page !== 'overview' || ui.drawer || ui.q || !D) return;
    if (document.querySelector('#main button[disabled]') || !$('#pop').hidden) return;
    refresh().catch(() => { /* try again next time */ });
  }, 30000);

  function go(p) {
    if (!PAGES.includes(p) && p !== 'search') p = 'overview';
    if (p !== ui.page && ui.q && ui.page !== 'search') { ui.q = ''; $('#q').value = ''; }
    ui.page = p;
    try { history.replaceState(null, '', p === 'overview' || p === 'search' ? '/staff' : '/staff#' + p); } catch (e) { /* ignore */ }
    closeMenu(); closeBell();
    render();
    window.scrollTo(0, 0);
    if (p === 'inbox') markSeen();
  }
  // Inbox shows its "New" tags for this visit, then the badges clear.
  function markSeen() {
    try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch (e) { /* ignore */ }
    nav();
  }

  async function refresh() {
    await load();
    render();
    if (ui.drawer && ui.drawer.live) redraw();
  }
  // Redraw the open drawer with fresh data, keeping where you were in it
  // (its scroll, and the button or field you were on), so clicking + on a
  // creator's count doesn't throw you back to the top.
  let redrawing = false;
  // A button that gets disabled while it saves (busy) loses focus, so also
  // remember the last control you were on in the drawer.
  let lastDrFocus = null;
  function redraw() {
    const dr = $('#dr');
    const body = dr.querySelector('.dbody');
    const top = body ? body.scrollTop : 0;
    const a = dr.contains(document.activeElement) ? document.activeElement : lastDrFocus;
    let key = null;
    if (a && dr.contains(a)) {
      if (a.dataset && a.dataset.act) key = `[data-act="${a.dataset.act}"]` + ['id', 'ref', 'k', 'd', 's', 'b'].map((k) => (a.dataset[k] != null ? `[data-${k}="${CSS.escape(a.dataset[k])}"]` : '')).join('');
      else if (a.id) key = '#' + CSS.escape(a.id);
    }
    redrawing = true;
    try { openDrawer(ui.drawer); } finally { redrawing = false; }
    const nb = dr.querySelector('.dbody');
    if (nb) nb.scrollTop = top;
    const f = key && dr.querySelector(key);
    if (f && !f.disabled) f.focus({ preventScroll: true });
    else if (key) { const x = dr.querySelector('.x'); if (x) x.focus({ preventScroll: true }); }
  }

  /* ---------- toast ---------- */
  function toast(msg, bad) {
    const t = $('#toast');
    $('#tmsg').textContent = msg;
    t.classList.toggle('bad', !!bad);
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('on'), 3200);
  }

  /* ---------- menu + bell ---------- */
  // the sidebar folded to a strip of icons, remembered in this browser
  const SIDE_KEY = 'cc-staff-side';
  function sideMin(min) {
    document.documentElement.classList.toggle('side-min', min);
    const b = $('.sidet'), l = min ? 'Show sidebar labels' : 'Collapse sidebar';
    b.setAttribute('aria-expanded', String(!min)); b.setAttribute('aria-label', l); b.title = `${l}  [`;
  }
  try { sideMin(localStorage.getItem(SIDE_KEY) === '1'); } catch (e) { sideMin(false); }
  function closeMenu() { $('#side').classList.remove('open'); $('#scrim').classList.remove('on'); }
  function closeBell() { $('#bpanel').classList.remove('open'); $('.bell').setAttribute('aria-expanded', 'false'); }

  /* ======================= DRAWER ======================= */
  let lastFocus = null;
  function drawerHtml(title, sub, body, foot, lead = '') {
    return `<header>${lead}<div><h2 class="disp" id="drTitle">${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="x" type="button" data-act="close" aria-label="Close">${ico('x')}</button></header><div class="dbody">${body}</div>${foot ? `<div class="dfoot">${foot}</div>` : ''}`;
  }
  function showDrawer(html, focusField) {
    const dr = $('#dr');
    if (!dr.classList.contains('open')) lastFocus = document.activeElement;
    dr.innerHTML = html;
    dr.classList.toggle('wide', !!(ui.drawer && ui.drawer.type === 'review'));
    dr.setAttribute('aria-labelledby', 'drTitle');
    dr.setAttribute('role', 'dialog');
    dr.setAttribute('aria-modal', 'true');
    dr.classList.add('open'); dr.setAttribute('aria-hidden', 'false');
    $('#dscrim').classList.add('on');
    document.body.style.overflow = 'hidden';
    if (redrawing) return; // redraw() puts focus back where it was
    const f = (focusField && dr.querySelector('.dbody input:not([type=checkbox]):not([type=radio]), .dbody select')) || dr.querySelector('.x');
    setTimeout(() => f && f.focus({ preventScroll: true }), 60);
  }
  function closeDrawer() {
    const dr = $('#dr');
    dr.classList.remove('open'); dr.setAttribute('aria-hidden', 'true');
    $('#dscrim').classList.remove('on');
    document.body.style.overflow = '';
    const wasReview = ui.drawer && ui.drawer.type === 'review';
    ui.drawer = null;
    // the video stops with the panel, and the board shows where the card is now
    dr.querySelectorAll('video').forEach((v) => v.pause());
    if (wasReview && (ui.page === 'reviews' || ui.page === 'approvals')) render();
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  function openDrawer(d) {
    ui.drawer = d;
    if (d.type === 'creator') return creatorDrawer(d.key);
    if (d.type === 'creator-add') return creatorAddDrawer(d.roster);
    if (d.type === 'brand') return brandDrawer(d.id, d);
    if (d.type === 'camp') return campDrawer(d.id);
    if (d.type === 'review') return reviewDrawer(d.id, d.sid);
    if (d.type === 'camp-form') return campFormDrawer(d.id);
    if (d.type === 'report-add') return reportAddDrawer(d);
    if (d.type === 'report-pick') return reportPickDrawer(d);
    if (d.type === 'team-add') return teamAddDrawer();
  }

  const fl = (id, label, input, extra = '') => `<div class="fl"><label for="${id}">${label}${extra}</label>${input}<div class="err" id="${id}-err" hidden></div></div>`;
  const inp = (id, type, val = '', attrs = '') => `<input id="${id}" name="${id}" type="${type}" value="${esc(val)}" ${attrs}>`;
  const platSel = (id, val) => `<select id="${id}" name="${id}"><option value="">Choose a platform</option>${PLATFORMS.map((p) => `<option ${p === val ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>`;
  function formError(form, err) {
    const box = form.querySelector('.ferr');
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    form.querySelectorAll('.fl .err').forEach((el) => { el.hidden = true; el.textContent = ''; });
    const input = err.field && form.querySelector(`[name="${err.field}"]`);
    const slot = err.field && form.querySelector(`#${err.field}-err`);
    if (input && slot) { slot.textContent = err.message; slot.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); box.hidden = true; }
    else { box.textContent = err.message; box.hidden = false; }
  }
  async function busy(btn, fn) {
    if (btn.disabled) return;
    const label = btn.textContent;
    btn.disabled = true;
    try { return await fn(); } finally { if (document.contains(btn)) { btn.disabled = false; btn.textContent = label; } }
  }

  function passwordView(kind, name, email, password, heading, o = {}) { // o.saved: it can be opened again later; o.again: this is that
    const path = kind === 'brand' ? '/signin/brand' : kind === 'staff' ? '/signin/staff' : '/signin/talent';
    const label = kind === 'staff' ? 'Username' : 'Email';
    const msg = `Hi ${firstName(name) || 'there'}, ${o.again ? 'here is ' : ''}your Campus Creators ${kind === 'brand' ? 'brand' : kind === 'staff' ? 'staff' : 'talent'} login ${o.again ? 'again' : 'is ready'}.\n\nSign in: ${ORIGIN}${path}\n${label}: ${email}\nPassword: ${password}\n\n${kind === 'staff' ? 'Change your password in the admin site under Admin Profile.' : 'You can change your password after you sign in.'}`;
    ui.drawer = { type: 'secret' };
    const once = o.saved ? '' : ' The password is shown only this once.';
    const tip = o.saved
      ? 'Copy the message and send it however you usually reach them. You can come back to it with Show password on their card, until they choose a password of their own.'
      : 'Copy the message below and send it however you usually reach them. If it gets lost, use New password to make another one.';
    showDrawer(drawerHtml(heading, `Send these to ${esc(name)}.${once}`,
      `<div class="secret">Sign in at <b>${esc(ORIGIN + path)}</b><br>${label} <b>${esc(email)}</b><br>Password <code>${esc(password)}</code></div><p class="note">${tip}</p><textarea id="secretMsg" readonly hidden>${esc(msg)}</textarea>`,
      `<button class="btn" type="button" data-act="copy-secret">Copy message</button><button class="btn dk" type="button" data-act="close">Done</button>`));
  }

  /* ---- creator: existing account or roster profile ---- */
  function creatorDrawer(key) {
    const c = byKey(key);
    if (!c) return closeDrawer();
    const a = c.acc, r = c.ros;
    const kitLinks = `<div class="linkrow">${r && !r.hidden ? `<a href="/talents" target="_blank" rel="noopener">View on site ${ico('ext')}</a>` : ''}</div>`;
    const camps = creatorCamps(c);
    const campSec = `<div class="dsec"><h4>Campaigns <span class="cnt">${camps.length}</span></h4>${camps.length
      ? `<div class="crs">${camps.map((x) => `<div class="crow"><div class="info"><button type="button" class="nm" data-camp="${x.c.id}">${esc(x.c.name)}</button><small>${esc([x.c.brandName, `${x.me.submitted || 0} submitted`, `${x.me.approved || 0} approved`].join(' · '))}</small></div>${cchip(x.c.status)}</div>`).join('')}</div>`
      : '<p class="muted">Not on any campaign yet. Add them from a campaign’s Creators section.</p>'}</div>`;
    const socials = r && r.socials.length ? `<div class="dsec"><h4>Platforms</h4><dl class="facts">${r.socials.map((s) => `<dt>${esc(s.platform || 'Link')}</dt><dd>${safeUrl(s.url) ? `<a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.followers || 'Open profile')}</a>` : esc(s.followers || '—')}</dd>`).join('')}</dl></div>` : '';
    if (!a) {
      showDrawer(drawerHtml(esc(r.name), esc(r.niche || 'Roster profile'),
        `<div class="dsec"><div class="chips" style="margin-bottom:14px">${chip('nologin')}<span class="ch n">${r.hidden ? 'Hidden from site' : 'On the public site'}</span></div><dl class="facts"><dt>Reach</dt><dd>${fmtNum(reach(r))}</dd><dt>Email on file</dt><dd>${esc(r.email || '—')}</dd></dl>${kitLinks}</div>${campSec}${socials}
         <div class="dsec"><h4>Account</h4><p class="muted">${esc(firstName(r.name))} has a profile but no login yet. Give them one so they can see their profile and campaigns.</p></div>`,
        `<button class="btn dk" type="button" data-act="creator-add" data-roster="${esc(r.id)}">Give ${esc(firstName(r.name))} a login</button>`,
        av(r.name, r.photo, 'xl')));
      return;
    }
    const options = D.roster.filter((x) => !D.linked.has(x.id) || x.id === a.talent_id);
    const statusBtns = a.status === 'pending'
      ? `<button class="btn" type="button" data-act="decline" data-id="${a.id}">Decline</button><button class="btn ok" type="button" data-act="approve" data-id="${a.id}">Approve</button>`
      : a.status === 'approved' ? `<button class="btn" type="button" data-act="decline" data-id="${a.id}">Decline</button>`
        : `<button class="btn ok" type="button" data-act="approve" data-id="${a.id}">Approve</button>`;
    const handleUrl = safeUrl(a.handle);
    showDrawer(drawerHtml(esc(a.name), esc(a.email),
      `<div class="dsec"><div class="chips" style="margin-bottom:14px">${chip(a.status)}</div>
        <dl class="facts"><dt>Platform</dt><dd>${esc(a.platform || '—')}</dd><dt>Handle or link</dt><dd>${handleUrl ? `<a href="${esc(handleUrl)}" target="_blank" rel="noopener">${esc(a.handle)}</a>` : esc(a.handle || '—')}</dd><dt>Niche</dt><dd>${esc(a.niche || '—')}</dd><dt>Joined</dt><dd>${esc(date(a.createdAt))}</dd><dt>Last sign-in</dt><dd>${a.lastLoginAt ? esc(ago(a.lastLoginAt)) : 'Never'}</dd></dl></div>
       ${campSec}
       <div class="dsec"><h4>Profile</h4>
        ${D.kitAsks.includes(a) ? `<p class="kitask">${ico('mk')}<span><b>Asked for a profile ${esc(ago(a.mediaKitRequestedAt))}</b><small>Make their roster profile in the admin site, then link it here.</small></span></p>` : ''}
        <div class="fl"><label for="linkSel">Roster profile</label><select id="linkSel" data-act="link" data-id="${a.id}"><option value="">Not linked</option>${options.map((x) => `<option value="${esc(x.id)}" ${x.id === a.talent_id ? 'selected' : ''}>${esc(x.name)}${x.hidden ? ' (hidden)' : ''}</option>`).join('')}</select><div class="hint">Linking shows their profile in their account.</div></div>
        ${r ? kitLinks : ''}</div>
       ${socials}
       <form class="dsec form" id="detailsForm" data-id="${a.id}" novalidate><h4>Details</h4><div class="ferr" hidden></div>
        ${fl('name', 'Full name', inp('name', 'text', a.name, 'autocomplete="off"'))}
        ${fl('email', 'Email', inp('email', 'email', a.email, 'autocomplete="off" autocapitalize="none" spellcheck="false"'))}
        <div class="two">${fl('platform', 'Main platform', platSel('platform', a.platform))}${fl('handle', 'Handle or profile link', inp('handle', 'text', a.handle, 'autocapitalize="none" spellcheck="false"'))}</div>
        ${fl('niche', 'Niche', inp('niche', 'text', a.niche), ' <small>optional</small>')}
        <div><button class="btn" type="submit">Save details</button></div></form>`,
      `<span class="sp"><button class="btn" type="button" data-act="talent-pw" data-id="${a.id}">New password</button><button class="btn bad" type="button" data-act="talent-delete" data-id="${a.id}">Delete login</button></span>${statusBtns}`,
      av(a.name, r && r.photo, 'xl')));
  }

  /* ---- creator: add by hand ---- */
  function creatorAddDrawer(rosterId) {
    const free = D.roster.filter((x) => !D.linked.has(x.id));
    const r = rosterId ? D.rosterById.get(rosterId) : null;
    showDrawer(drawerHtml('Add a creator', 'Creates an ambassador login. You get a password to send them.',
      `<form class="form" id="addCreatorForm" novalidate><div class="ferr" hidden></div>
        <div class="fl assign"><label for="creatorQ">Find a saved creator</label><input id="creatorQ" type="search" placeholder="Search by name: roster and past brand reports" autocomplete="off"><div class="assign-res" id="creatorRes" hidden></div><p class="note" id="creatorFrom" hidden></p></div>
        ${fl('talent_id', 'Roster profile', `<select id="talent_id" name="talent_id"><option value="">None yet</option>${free.map((x) => `<option value="${esc(x.id)}" ${r && r.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`, ' <small>optional</small>')}
        ${fl('name', 'Full name', inp('name', 'text', r ? r.name : '', 'autocomplete="off"'))}
        ${fl('email', 'Email', inp('email', 'email', r ? r.email : '', 'autocomplete="off" autocapitalize="none" spellcheck="false"'))}
        <div class="two">${fl('platform', 'Main platform', platSel('platform', r ? guessPlatform(r) : ''))}${fl('handle', 'Handle or profile link', inp('handle', 'text', r && r.socials[0] ? r.socials[0].url : '', 'autocapitalize="none" spellcheck="false"'), ' <small>optional</small>')}</div>
        ${fl('niche', 'Niche', inp('niche', 'text', r ? r.niche : ''), ' <small>optional</small>')}
        <div class="fl"><span class="lb">Access</span><div class="opts">
          <label class="opt"><input type="radio" name="status" value="approved" checked><span><b>Approved</b><small>They can use their account as soon as they sign in.</small></span></label>
          <label class="opt"><input type="radio" name="status" value="pending"><span><b>Waiting for review</b><small>They can sign in, but stay under review until you approve them.</small></span></label>
        </div></div>
       </form>`,
      `<button class="btn" type="button" data-act="close">Cancel</button><button class="btn dk" type="submit" form="addCreatorForm">Create login</button>`), true);
    const el = $('#addCreatorForm').elements;
    // search: roster profiles without a login, then people only in past brand reports
    const names = new Set(free.map((x) => x.name.trim().toLowerCase()));
    creatorItems = free.map((x) => ({ roster: x, name: x.name, sub: ['Roster', x.niche].filter(Boolean).join(' · ') }))
      .concat((D.reportCreators || []).filter((x) => !names.has(x.name.trim().toLowerCase())).map((x) => ({
        rc: x, name: x.name, sub: ['In report: ' + x.from, x.email, x.platforms.join(', ')].filter(Boolean).join(' · '),
      })));
    el.talent_id.addEventListener('change', () => {
      if (el.talent_id.value) { $('#addCreatorForm').dataset.rc = ''; const n = $('#creatorFrom'); if (n) n.hidden = true; }
      const x = D.rosterById.get(el.talent_id.value);
      if (!x) return;
      if (!el.name.value.trim()) el.name.value = x.name;
      if (!el.email.value.trim() && x.email) el.email.value = x.email;
      if (!el.niche.value.trim()) el.niche.value = x.niche;
      if (!el.platform.value) el.platform.value = guessPlatform(x);
      if (!el.handle.value.trim() && x.socials[0]) el.handle.value = x.socials[0].url;
    });
  }
  function guessPlatform(r) {
    const p = (r.socials[0] && r.socials[0].platform || '').toLowerCase();
    if (!p) return '';
    if (p.includes('twitter') || p === 'x') return 'X / Twitter';
    return PLATFORMS.find((x) => x.toLowerCase() === p) || 'Other';
  }

  /* ---- brand login: add or edit ----
     A brand login sees the campaigns ticked here (and opens the brand report
     linked to each). Reports shared directly, from before campaigns or from
     Add brand report, are listed under them so they can be taken away. */
  function brandDrawer(id, d = {}) {
    const b = id ? D.brands.find((x) => x.id === id) : null;
    if (id && !b) return closeDrawer();
    const bn = b ? b.brandName : d.brandName || '';
    const done = (c) => (c.status === 'completed' ? 1 : 0);
    const camps = D.campaigns.slice().sort((x, y) => (sameName(y.brandName, bn) - sameName(x.brandName, bn)) || (done(x) - done(y)) || (x.deadline || '9999').localeCompare(y.deadline || '9999') || x.name.localeCompare(y.name));
    const ticked = (c) => (b ? (b.campaignIds || []).includes(c.id) : Number(d.campaign) === c.id);
    const picks = camps.length
      ? `<div class="picks">${camps.map((c) => `<label class="chk"><input type="checkbox" name="campaignIds" value="${c.id}" ${ticked(c) ? 'checked' : ''}><span>${esc(c.name)}<small>${esc([c.brandName, CST[c.status] ? CST[c.status][0] : '', c.deadline ? `due ${fmtDay(c.deadline)}` : '', c.reportId ? 'has a report' : ''].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>`
      : `<p class="muted">No campaigns yet. Add one on the Campaigns page, then tick it here.</p>`;
    const direct = b ? D.reports.filter((r) => b.reportIds.includes(r.id)) : [];
    showDrawer(drawerHtml(b ? esc(b.brandName) : 'Add a brand login', b ? esc(b.email) : 'They sign in to review the campaigns you tick and open their reports.',
      `<form class="form" id="brandForm" data-id="${b ? b.id : ''}" novalidate><div class="ferr" hidden></div>
        ${fl('brandName', 'Brand name', inp('brandName', 'text', bn, 'autocomplete="off"'))}
        ${fl('contactName', 'Contact name', inp('contactName', 'text', b ? b.contactName : '', 'autocomplete="off"'), ' <small>optional</small>')}
        ${fl('email', 'Contact email', inp('email', 'email', b ? b.email : '', 'autocomplete="off" autocapitalize="none" spellcheck="false"'))}
        <div class="fl"><span class="lb">Campaigns they can see</span>${picks}<div class="hint">They see the brief, checklist, creators and progress, approve it or ask for changes, and open its brand report if it has one.</div></div>
        ${direct.length ? `<div class="fl"><span class="lb">Reports shared directly</span><div class="picks">${direct.map((r) => `<label class="chk"><input type="checkbox" name="reportIds" value="${esc(r.id)}" checked><span>${esc(r.title || 'Untitled report')}<small>${esc(r.brandName)}</small></span></label>`).join('')}</div><div class="hint">Untick a report to stop sharing it.</div></div>` : ''}
       </form>`,
      `${b ? `<span class="sp"><button class="btn bad" type="button" data-act="brand-delete" data-id="${b.id}">Delete login</button></span>` : ''}<button class="btn" type="button" data-act="close">Cancel</button><button class="btn dk" type="submit" form="brandForm">${b ? 'Save' : 'Create login'}</button>`,
      b ? av(b.brandName, '', 'xl sq') : ''), !b);
    if (!b) {
      // while adding, tick the campaigns for the brand typed (until someone ticks by hand)
      const form = $('#brandForm');
      let touched = false;
      form.addEventListener('change', (e) => { if (e.target.name === 'campaignIds') touched = true; });
      const autoTick = () => {
        if (touched) return;
        const n = form.elements.brandName.value.trim().toLowerCase();
        form.querySelectorAll('input[name=campaignIds]').forEach((cb) => {
          const c = campById(cb.value);
          cb.checked = (!!n && !!c && c.brandName.trim().toLowerCase() === n) || Number(d.campaign) === Number(cb.value);
        });
      };
      form.elements.brandName.addEventListener('input', autoTick);
      if (d.brandName) autoTick();
    }
  }

  /* ======================= CAMPAIGNS ======================= */
  // The team's own campaigns (workspace_campaigns, talent-backend/campaigns.js):
  // brief, review checklist, deadline, owner, platforms, status, and the
  // creators on each with what they've submitted and had approved. Separate
  // from brand reports (the Reports page), though a campaign can link one.
  const CST = { draft: ['Draft', 'n'], active: ['Active', 'g'], review: ['In review', 'b'], wrapping: ['Wrapping up', 'a'], completed: ['Completed', 'k'] };
  const LIVE = ['active', 'review', 'wrapping'];
  const CPLATFORMS = ['TikTok', 'Instagram Reels', 'Instagram Stories', 'Instagram posts', 'YouTube', 'YouTube Shorts', 'Twitch', 'Facebook', 'X / Twitter', 'Snapchat', 'Other'];
  const DEFAULT_REQS = 'Tag the brand and include #ad\n9:16 vertical video\nNo competitor brands visible';
  const cchip = (s) => `<span class="ch ${(CST[s] || CST.draft)[1]}">${(CST[s] || CST.draft)[0]}</span>`;
  const campById = (id) => D.campaigns.find((c) => c.id === Number(id));
  const campText = (c) => [c.name, c.brandName, c.approver, c.owner, ...c.platforms].join(' ').toLowerCase();
  const cTot = (c) => c.creators.reduce((t, x) => ({ s: t.s + (x.submitted || 0), a: t.a + (x.approved || 0) }), { s: 0, a: 0 });
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  // brand logins see the campaigns ticked for them (campaignIds), and approve
  // each one or ask for changes from their account page (brandReviews)
  const bCamps = (b) => (b.campaignIds || []).map(campById).filter(Boolean);
  const campBrands = (c) => D.brands.filter((b) => (b.campaignIds || []).includes(c.id));
  const lastReview = (c) => { const r = c.brandReviews || []; return r.length ? r[r.length - 1] : null; };
  // every report a brand login can open: shared directly, or linked to a campaign it can see
  const bReportIds = (b) => [...new Set([...b.reportIds, ...bCamps(b).map((c) => c.reportId).filter(Boolean)])];
  // campaigns where the brand's latest answer is "change this" (last 30 days)
  const changesAsked = () => D.campaigns.map((c) => ({ c, r: lastReview(c) }))
    .filter(({ c, r }) => r && r.state === 'changes' && c.status !== 'completed' && Date.now() - ts(r.at) < 30 * DAY);
  // uploads from creators the team hasn't answered yet
  function subMark(c) {
    const n = (c.submissions || []).filter((x) => x.state === 'submitted').length;
    return n ? `<span class="rvm b">${plural(n, 'submission')} to review</span>` : '';
  }
  // who can take part: staff pick them, anyone can join, or they ask and staff approve each one
  const ACCESS = {
    invite: ['Only creators you pick', 'Nobody else sees it. You add each one.'],
    open: ['Open to all', 'Every approved ambassador sees it and can join right away.'],
    request: ['By request', 'Every approved ambassador sees it and can ask to join. Nobody is on it until you approve them.'],
  };
  const accessPick = (cur, id = '') => `<div class="axs" role="radiogroup" aria-label="Who can take part">${Object.keys(ACCESS).map((k) => `<label class="axo"><input type="radio" name="access" value="${k}" ${k === cur ? 'checked' : ''} ${id ? `data-access="${id}"` : ''}><span><b>${ACCESS[k][0]}</b><small>${ACCESS[k][1]}</small></span></label>`).join('')}</div>`;
  const joinAsks = (c, state = 'pending') => (c.joinRequests || []).filter((r) => r.state === state);
  const asker = (r) => crInfo({ ref: 'a:' + r.accountId, name: r.name });
  const askBtns = (c, r) => `${r.state === 'declined' ? '' : `<button class="btn sm" type="button" data-act="join-no" data-id="${c.id}" data-a="${r.accountId}">Decline</button>`}<button class="btn ok sm" type="button" data-act="join-ok" data-id="${c.id}" data-a="${r.accountId}">Approve</button>`;
  const askRow = (c, r) => { const i = asker(r); return `<div class="crow">${av(i.name, i.photo)}<div class="info">${i.key ? `<button type="button" class="nm" data-open="${i.key}">${esc(i.name)}</button>` : `<b>${esc(i.name)}</b>`}<small>${esc([i.sub, r.state === 'declined' ? `declined ${ago(r.decidedAt)}` : `asked ${ago(r.at)}`].filter(Boolean).join(' · '))}</small></div><div class="acts">${askBtns(c, r)}</div></div>`; };
  const askMark = (c) => { const n = LIVE.includes(c.status) ? joinAsks(c).length : 0; return n ? `<span class="rvm a">${n} asked to join</span>` : ''; };
  function reviewMark(c) {
    const r = lastReview(c);
    if (r && r.state === 'approved') return `<span class="rvm g">${ico('ok')}Brand approved</span>`;
    if (r && r.state === 'changes') return '<span class="rvm a">Brand wants changes</span>';
    if (campBrands(c).length && c.status !== 'completed') return '<span class="rvm">Waiting for brand</span>';
    return '';
  }
  // what a campaign is waiting on: people asking to join, the brand, submissions to review
  const marks = (c) => { const m = askMark(c) + subMark(c) + reviewMark(c); return m ? `<div class="marks">${m}</div>` : ''; };
  // deadlines are plain dates (2027-01-30): read them as local days, not UTC
  function ymd(d) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  const fmtDay = (d, year = true) => { const t = ymd(d); return t ? t.toLocaleDateString('en-US', year ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' }) : '—'; };
  function daysLeft(d) { const t = ymd(d); if (!t) return null; const now = new Date(); now.setHours(0, 0, 0, 0); return Math.round((t - now) / DAY); }
  function dueText(c) {
    const n = daysLeft(c.deadline);
    if (n === null) return ['No deadline', ''];
    if (c.status === 'completed') return ['Ended', ''];
    if (n < 0) return [`${plural(-n, 'day')} overdue`, 'late'];
    if (n === 0) return ['Due today', 'late'];
    return [`${plural(n, 'day')} left`, n <= 5 ? 'late' : ''];
  }
  const pbar = (n, y, cls, label = '') => `<div class="pb"><span>${label ? `${label}: ` : ''}${y ? `${n} of ${y}` : n}</span><div class="tr"><i class="${cls}" style="width:${y ? Math.min(100, Math.round(n / y * 100)) : 0}%"></i></div></div>`;
  function blogo(name, cls = 's') {
    const r = D.reports.find((x) => x.brandLogo && sameName(x.brandName, name));
    return logo(r || { brandName: name }, cls);
  }
  // a campaign creator, read from the roster profile or login it points at
  function crInfo(x) {
    const id = String(x.ref).slice(2);
    if (x.ref.startsWith('r:')) {
      const r = D.rosterById.get(id);
      const acc = D.linked.get(id);
      return { name: r ? r.name : x.name, photo: r ? r.photo : '', sub: r ? r.niche : 'No longer on the roster', key: acc ? 'a' + acc.id : r ? 'r' + id : '' };
    }
    const a = D.talents.find((t) => String(t.id) === id);
    return { name: a ? a.name : x.name, photo: '', sub: a ? [a.handle, a.platform].filter(Boolean).join(' · ') : 'Login removed', key: a ? 'a' + a.id : '' };
  }
  let creatorItems = []; // what the Add a creator search can offer
  let assignItems = []; // what the campaign drawer's creator search can offer
  const crRef = (c) => (c.ros ? 'r:' + c.ros.id : 'a:' + c.acc.id);
  // the campaigns a creator is on, by their login or their roster profile
  function creatorCamps(c) {
    const refs = new Set([c.acc ? 'a:' + c.acc.id : '', c.ros ? 'r:' + c.ros.id : ''].filter(Boolean));
    return D.campaigns.map((x) => ({ c: x, me: x.creators.find((y) => refs.has(y.ref)) })).filter((x) => x.me);
  }

  function campList() {
    const q = ui.cq.trim().toLowerCase();
    const f = ui.f.campaigns;
    const list = D.campaigns.filter((c) => (f === 'all' || c.status === f) && (!q || campText(c).includes(q)) && matchQ(campText(c)));
    const prog = (c) => (c.deliverables ? cTot(c).a / c.deliverables : 0);
    const by = {
      deadline: (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.name.localeCompare(b.name),
      newest: (a, b) => b.id - a.id,
      name: (a, b) => a.name.localeCompare(b.name),
      brand: (a, b) => a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name),
      progress: (a, b) => prog(b) - prog(a) || a.name.localeCompare(b.name),
    };
    list.sort(by[ui.csort] || by.deadline);
    if (!list.length) {
      return `<section class="card">${D.campaigns.length
        ? empty('No campaigns here', 'Nothing matches this view.', 'cp')
        : empty('No campaigns yet', 'Add one to plan the brief, the checklist, the deadline and who’s on it.', 'cp')}</section>`;
    }
    if (ui.cview === 'grid') return `<div class="cgrid">${list.map(campCard).join('')}</div>`;
    return `<section class="card scroll"><table class="stack ctable"><thead><tr><th>Campaign</th><th>Brand / client</th><th>Creators</th><th>Submissions</th><th>Approvals</th><th>Deadline</th><th>Status</th><th><span hidden>Actions</span></th></tr></thead><tbody>${list.map(campRow).join('')}</tbody></table></section>`;
  }
  function campRow(c) {
    const t = cTot(c), y = c.deliverables;
    const [due, late] = dueText(c);
    return `<tr class="click" data-camp="${c.id}" tabindex="0">
      <td class="lead"><b class="cn">${esc(c.name)}</b><small class="muted"><span class="cbr">${esc(c.brandName)} · </span>${esc(c.platforms.join(' · ') || 'No platforms yet')}</small></td>
      <td data-l="Brand"><span class="who">${blogo(c.brandName)}<span>${esc(c.brandName)}</span></span></td>
      <td data-l="Creators">${c.creators.length}${c.access === 'invite' ? '' : `<small class="muted">${ACCESS[c.access][0]}</small>`}</td>
      <td data-l="Submissions">${pbar(t.s, y, '')}</td>
      <td data-l="Approvals">${pbar(t.a, y, 'g')}</td>
      <td data-l="Deadline">${c.deadline ? `<b class="dd">${esc(fmtDay(c.deadline))}</b><small class="${late}">${due}</small>` : '<span class="muted">—</span>'}</td>
      <td data-l="Status">${cchip(c.status)}${marks(c)}</td>
      <td class="lead"><div class="acts"><button class="more" type="button" data-act="camp-menu" data-id="${c.id}" aria-label="More for ${esc(c.name)}" aria-haspopup="menu" aria-expanded="false">${ico('mo')}</button></div></td>
    </tr>`;
  }
  function campCard(c) {
    const t = cTot(c), y = c.deliverables;
    const [due, late] = dueText(c);
    const cast = c.creators.slice(0, 6).map((x) => { const i = crInfo(x); return av(i.name, i.photo, 's'); }).join('');
    return `<article class="cc click" data-camp="${c.id}" tabindex="0" role="button" aria-label="Open ${esc(c.name)}">
      <div class="tp">${cchip(c.status)}<small class="${late || 'muted'}" style="font-size:13px">${c.deadline ? `${esc(fmtDay(c.deadline, false))} · ${due}` : due}</small></div>
      <div class="who">${blogo(c.brandName, '')}<div><h3>${esc(c.name)}</h3><small>${esc([c.brandName, c.platforms.join(', ')].filter(Boolean).join(' · '))}</small></div></div>
      ${marks(c)}
      <div class="pbs">${pbar(t.s, y, '', 'Submitted')}${pbar(t.a, y, 'g', 'Approved')}</div>
      <div class="nums"><div><b>${c.creators.length}</b>${c.access === 'invite' ? 'Creators' : ACCESS[c.access][0]}</div><div><b>${y || '—'}</b>Deliverables</div><div><b>${esc(c.owner || '—')}</b>Owner</div></div>
      ${cast ? `<div class="cast">${cast}${c.creators.length > 6 ? `<small>+${c.creators.length - 6} more</small>` : ''}</div>` : ''}
    </article>`;
  }

  /* ---- campaign: the drawer ---- */
  function campDrawer(id) {
    const c = campById(id);
    if (!c) return closeDrawer();
    const t = cTot(c), y = c.deliverables;
    const [due, late] = dueText(c);
    const rep = c.reportId ? D.reports.find((r) => r.id === c.reportId) : null;
    const on = new Set(c.creators.map((x) => x.ref));
    const pool = D.creators.filter((x) => cStatus(x) !== 'declined').map((x) => ({ ref: crRef(x), name: cName(x) })).filter((p) => !on.has(p.ref)).sort((a, b) => a.name.localeCompare(b.name));
    // everyone who can be added: logins and roster profiles, then people who are
    // only in past brand reports (picking one makes a hidden roster profile)
    const poolNames = new Set(pool.map((p) => p.name.trim().toLowerCase()));
    assignItems = pool.map((p) => ({ ref: p.ref, name: p.name, sub: p.ref.startsWith('r:') ? 'Roster' : 'Login' }))
      .concat((D.reportCreators || []).filter((r) => !poolNames.has(r.name.trim().toLowerCase())).map((r) => ({
        rc: r, name: r.name, sub: ['In report: ' + r.from, [r.city, r.province].filter(Boolean).join(', '), r.platforms.join(', ')].filter(Boolean).join(' · '),
      })));
    const crs = c.creators.map((x) => {
      const i = crInfo(x);
      const stp = (k, label) => `<span class="stp"><small>${label}</small><span><button type="button" data-act="camp-count" data-id="${c.id}" data-ref="${esc(x.ref)}" data-k="${k}" data-d="-1" aria-label="${label}: one less for ${esc(i.name)}" ${x[k] ? '' : 'disabled'}>−</button><b>${x[k] || 0}</b><button type="button" data-act="camp-count" data-id="${c.id}" data-ref="${esc(x.ref)}" data-k="${k}" data-d="1" aria-label="${label}: one more for ${esc(i.name)}">+</button></span></span>`;
      return `<div class="crow">${av(i.name, i.photo)}<div class="info">${i.key ? `<button type="button" class="nm" data-open="${i.key}">${esc(i.name)}</button>` : `<b>${esc(i.name)}</b>`}<small>${esc([i.sub, x.joinedAt ? `joined ${ago(x.joinedAt)}` : ''].filter(Boolean).join(' · '))}</small></div>${stp('submitted', 'Submitted')}${stp('approved', 'Approved')}<button class="rm" type="button" data-act="camp-unassign" data-id="${c.id}" data-ref="${esc(x.ref)}" aria-label="Take ${esc(i.name)} off this campaign">${ico('x')}</button></div>`;
    }).join('');
    const reports = D.reports.slice().sort((a, b) => (sameName(b.brandName, c.brandName) - sameName(a.brandName, c.brandName)) || (a.title || '').localeCompare(b.title || ''));
    const shared = campBrands(c);
    const others = D.brands.filter((b) => !shared.includes(b)).sort((a, b) => (sameName(b.brandName, c.brandName) - sameName(a.brandName, c.brandName)) || a.brandName.localeCompare(b.brandName));
    // what creators uploaded (newest first), in the campaign's Drive folder
    const subs = (c.submissions || []).filter((x) => x.state !== 'replaced').slice().reverse();
    const waiting = subs.filter((x) => x.state === 'submitted').length;
    const SUBST = { submitted: ['To review', 'b'], approved: ['Approved internally', 'g'], changes: ['Changes asked', 'a'] };
    const subSt = (x) => (x.state === 'approved' && x.client && x.client.status === 'approved' ? ['Client approved', 'g'] : SUBST[x.state]);
    const subRow = (x) => {
      const who = crInfo({ ref: x.ref, name: x.by });
      const link = safeUrl(x.link);
      return `<div class="sub" id="sub-${esc(x.id)}">
        <div class="sub-hd">${av(who.name, who.photo, 's')}<div class="info">${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(x.name)}${ico('ext')}</a>` : x.fileKey ? `<button type="button" class="nm" data-act="sub-file" data-id="${c.id}" data-s="${esc(x.id)}">${esc(x.name)}${ico('ext')}</button>` : `<b>${esc(x.name)}</b>`}<small>${esc([who.name, x.kind === 'link' ? 'link' : fmtSize(x.size || 0), ago(x.at), x.replaces ? 'new version' : ''].filter(Boolean).join(' · '))}${x.fileKey ? ` · <button type="button" class="nm dl" data-act="sub-file" data-dl="1" data-id="${c.id}" data-s="${esc(x.id)}">Download</button>` : ''}</small>${x.kind === 'link' && x.creatorNote ? `<small class="sub-cn">“${esc(x.creatorNote)}”</small>` : ''}</div><span class="ch ${subSt(x)[1]}">${subSt(x)[0]}</span></div>
        ${x.state === 'changes' && x.note ? `<p class="sub-note"><b>You asked:</b> ${esc(x.note)}</p>` : ''}
        <div class="sub-acts">${x.state === 'approved'
          ? `<button class="btn sm" type="button" data-act="sub-state" data-id="${c.id}" data-s="${esc(x.id)}" data-k="submitted">Undo approval</button>`
          : `<button class="btn sm ok" type="button" data-act="sub-state" data-id="${c.id}" data-s="${esc(x.id)}" data-k="approved">${ico('ok')}Approve</button>`}${x.state === 'changes' ? '' : `<button class="btn sm" type="button" data-act="sub-ask" data-s="${esc(x.id)}">Ask for changes</button>`}</div>
        <form class="sub-ask form" id="ask-${esc(x.id)}" data-id="${c.id}" data-s="${esc(x.id)}" hidden novalidate><div class="ferr" hidden></div>
          <div class="fl"><label for="note-${esc(x.id)}">What should ${esc(firstName(who.name) || 'they')} change?</label><textarea id="note-${esc(x.id)}" name="note" rows="3" maxlength="1000" placeholder="For example: show the product in the first 3 seconds."></textarea></div>
          <div class="sub-acts"><button class="btn sm dk" type="submit">Send to ${esc(firstName(who.name))}</button><button class="btn sm" type="button" data-act="sub-cancel" data-s="${esc(x.id)}">Cancel</button></div></form>
      </div>`;
    };
    const driveRow = c.driveFolderUrl && safeUrl(c.driveFolderUrl)
      ? `<div class="driverow">${ico('dr')}<span><b>Google Drive folder</b><small>Uploads land here, in a folder for each creator.</small></span><a class="btn sm" href="${esc(safeUrl(c.driveFolderUrl))}" target="_blank" rel="noopener">Open in Drive ${ico('ext')}</a></div>`
      : D.driveEnabled
        ? `<div class="driverow warn">${ico('dr')}<span><b>No Drive folder yet</b><small>${c.driveError ? 'Google Drive didn’t make it when the campaign was added.' : 'It’s made when the first creator uploads, or you can make it now.'}</small></span><button class="btn sm" type="button" data-act="camp-drive" data-id="${c.id}">Make the folder</button></div>`
        : `<div class="driverow off">${ico('dr')}<span><b>Google Drive isn’t connected</b><small>Creators can upload videos and photos, or send a link. Files are kept on the Campus Creators server for now. Connect Drive to get a folder for each campaign.</small></span></div>`;
    const subsSec = `<div class="dsec" id="subsSec"><h4>Submissions <span class="cnt">${subs.length}</span>${waiting ? `<span class="ch b">${waiting} to review</span>` : ''}</h4>${driveRow}
        ${subs.length ? `<div class="subs">${subs.map(subRow).join('')}</div>` : `<p class="muted">${LIVE.includes(c.status) ? 'Nothing yet. Creators on it send their content from their account.' : 'Creators can send content once the campaign is live.'}</p>`}
       </div>`;
    const revs = (c.brandReviews || []).slice().reverse();
    const rv = (r) => `<div class="rv ${r.state === 'approved' ? 'g' : 'a'}"><span><b>${r.state === 'approved' ? 'Approved' : 'Asked for changes'}</b> · ${esc(r.by)}</span><small>${esc(date(r.at))}</small>${r.note ? `<p>${esc(r.note)}</p>` : ''}</div>`;
    const review = `<div class="dsec"><h4>Brand review</h4>
        ${revs.length ? rv(revs[0]) : `<p class="muted">${shared.length
          ? (c.status === 'completed' ? 'The brand didn’t answer before it finished.' : 'Waiting for the brand. They see the plan in their brand login, and can approve it or ask for changes.')
          : 'Share it with a brand login below. They see the brief, checklist, creators and progress, and can approve it or ask for changes.'}</p>`}
        ${revs.length > 1 ? `<details class="rvold"><summary>Earlier answers (${revs.length - 1})</summary>${revs.slice(1).map(rv).join('')}</details>` : ''}
        <p class="lb2">Brand logins that can see it</p>
        ${shared.length ? `<div class="crs">${shared.map((b) => `<div class="crow">${av(b.brandName, '', 'sq')}<div class="info"><b>${esc(b.brandName)}</b><small>${esc([b.contactName, b.email, b.active ? '' : 'turned off'].filter(Boolean).join(' · '))}</small></div><button class="rm" type="button" data-act="camp-unshare" data-id="${c.id}" data-b="${b.id}" aria-label="Stop sharing with ${esc(b.contactName || b.email)} at ${esc(b.brandName)}">${ico('x')}</button></div>`).join('')}</div>` : '<p class="muted">None yet.</p>'}
        ${others.length ? `<div class="fl assign"><label for="shareSel">Share with a brand login</label><select id="shareSel" data-id="${c.id}"><option value="">Choose a brand login</option>${others.map((b) => `<option value="${b.id}">${esc(b.brandName)} · ${esc(b.contactName || b.email)}${b.active ? '' : ' (turned off)'}</option>`).join('')}</select></div>` : ''}
        ${D.brands.some((b) => sameName(b.brandName, c.brandName)) ? '' : `<div class="linkrow"><button class="lnk" type="button" data-act="brand-add" data-brand="${esc(c.brandName)}" data-campaign="${c.id}">Add a brand login for ${esc(c.brandName)} ${ico('ar')}</button></div>`}
       </div>`;
    showDrawer(drawerHtml(esc(c.name), `${esc(c.brandName)}${c.approver ? ` · Approver: ${esc(c.approver)}` : ''}`,
      `<div class="dsec"><h4>Status</h4><div class="seg" role="group" aria-label="Status">${Object.keys(CST).map((s) => `<button type="button" class="${c.status === s ? 'on' : ''}" data-act="camp-status" data-id="${c.id}" data-s="${s}" aria-pressed="${c.status === s}">${CST[s][0]}</button>`).join('')}</div></div>
       ${joinAsks(c).length ? `<div class="dsec" id="asksSec"><h4>Asked to join <span class="cnt">${joinAsks(c).length}</span></h4><div class="crs">${joinAsks(c).map((r) => askRow(c, r)).join('')}</div></div>` : ''}
       <div class="dsec"><h4>Who can take part</h4>${accessPick(c.access, c.id)}${c.access === 'invite' || LIVE.includes(c.status) ? '' : `<p class="note">${c.status === 'draft' ? 'It’s a draft, so ambassadors don’t see it yet.' : 'It’s finished, so no one new can join.'}</p>`}</div>
       <div class="dsec"><div class="pgrid">${pbar(t.s, y, '', 'Submitted')}${pbar(t.a, y, 'g', 'Approved')}</div>${y ? '' : '<p class="note">Set the total deliverables in Edit details to see progress.</p>'}</div>
       ${review}
       <div class="dsec"><h4>Details</h4><dl class="facts">
        <dt>Brand / client</dt><dd>${esc(c.brandName)}</dd>
        <dt>Client approver</dt><dd>${esc(c.approver || '—')}</dd>
        <dt>Owner</dt><dd>${esc(c.owner || '—')}</dd>
        <dt>Final deadline</dt><dd>${c.deadline ? `${esc(fmtDay(c.deadline))} <small class="${late || 'muted'}">· ${due}</small>` : '—'}</dd>
        <dt>Deliverables</dt><dd>${y || '—'}</dd>
        <dt>Platforms</dt><dd>${esc(c.platforms.join(', ') || '—')}</dd>
        <dt>Added</dt><dd>${esc(date(c.createdAt))}${c.createdBy ? ` by ${esc(c.createdBy)}` : ''}</dd>
       </dl></div>
       <div class="dsec"><h4>Brief</h4>${c.brief ? `<p class="brief">${esc(c.brief)}</p>` : '<p class="muted">No brief yet. Add one with Edit details.</p>'}</div>
       <div class="dsec"><h4>Review checklist</h4>${c.requirements.length ? `<ul class="check">${c.requirements.map((r) => `<li>${ico('ok')}<span>${esc(r)}</span></li>`).join('')}</ul>` : '<p class="muted">No checklist yet. Add one with Edit details.</p>'}</div>
       <div class="dsec"><h4>Creators <span class="cnt">${c.creators.length}</span></h4>
        ${crs ? `<div class="crs">${crs}</div>` : `<p class="muted">${c.access === 'open' ? 'No one has joined yet.' : 'No one is on this campaign yet.'}</p>`}
        ${assignItems.length ? `<div class="fl assign"><label for="assignQ">Add a creator</label><input id="assignQ" type="search" data-id="${c.id}" placeholder="Search by name: roster, logins and past brand reports" autocomplete="off"><div class="assign-res" id="assignRes" hidden></div></div>` : ''}
        ${joinAsks(c, 'declined').length ? `<details class="rvold"><summary>Declined requests (${joinAsks(c, 'declined').length})</summary><div class="crs">${joinAsks(c, 'declined').map((r) => askRow(c, r)).join('')}</div></details>` : ''}
       </div>
       ${subsSec}
       <div class="dsec"><h4>Brand report</h4>${rep
        ? `<div class="crs"><div class="crow">${logo(rep, 's')}<div class="info"><b>${esc(rep.title || rep.brandName)}</b><small>${esc(`${location.host}/report/${rep.slug}`)}</small></div><button class="btn sm" type="button" data-act="report-open" data-id="${esc(rep.id)}">Open</button><button class="btn sm" type="button" data-act="camp-unlink" data-id="${c.id}">Unlink</button></div></div>`
        : `<div class="fl"><label for="linkReport">Link the report that shows this campaign’s results</label><select id="linkReport" data-id="${c.id}"><option value="">Not linked</option>${reports.map((r) => `<option value="${esc(r.id)}">${esc(r.title || 'Untitled report')} · ${esc(r.brandName)}</option>`).join('')}</select></div><div class="linkrow"><button class="lnk" type="button" data-act="report-add" data-campaign="${c.id}">Make a brand report from this campaign ${ico('ar')}</button></div>`}</div>`,
      `<span class="sp"><button class="btn bad" type="button" data-act="camp-delete" data-id="${c.id}">Delete</button></span><button class="btn" type="button" data-act="camp-edit" data-id="${c.id}">Edit details</button><button class="btn dk" type="button" data-act="close">Done</button>`,
      blogo(c.brandName, '')));
  }

  /* ---- campaign: add (three steps, like CampusFlow's) or edit (one page) ---- */
  function campFormDrawer(id) {
    const c = id ? campById(id) : null;
    if (id && !c) return closeDrawer();
    const names = new Map();
    [...D.brands, ...D.reports, ...D.campaigns].forEach((x) => { const n = String(x.brandName || '').trim(); if (n && !names.has(n.toLowerCase())) names.set(n.toLowerCase(), n); });
    const approvers = [...new Set([...D.brands.map((b) => b.contactName), ...D.campaigns.map((x) => x.approver)].map((n) => String(n || '').trim()).filter(Boolean))];
    const owner = c ? c.owner : D.me;
    const team = D.team.map((m) => m.username);
    if (owner && !team.includes(owner)) team.push(owner);
    const html = `<form class="form" id="campForm" data-id="${c ? c.id : ''}" ${c ? '' : 'data-steps="1"'} novalidate>
      ${c ? '' : `<ol class="csteps">${STEPS.campForm.labels.map((t) => `<li>${t}</li>`).join('')}</ol>`}
      <div class="ferr" hidden></div>
      <div class="form" data-step="1">
        ${fl('name', 'Campaign name', inp('name', 'text', c ? c.name : '', 'autocomplete="off" placeholder="e.g. Back to school"'))}
        <div class="two">${fl('brandName', 'Brand / client', inp('brandName', 'text', c ? c.brandName : '', 'autocomplete="off" list="brandNames" placeholder="e.g. Lumen Beauty"') + `<datalist id="brandNames">${[...names.values()].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`)}
        ${fl('approver', 'Client approver', inp('approver', 'text', c ? c.approver : '', 'autocomplete="off" list="approverNames" placeholder="Name of approver"') + `<datalist id="approverNames">${approvers.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`, ' <small>optional</small>')}</div>
        <div class="two">${fl('deadline', 'Final deadline', inp('deadline', 'date', c ? c.deadline : ''), ' <small>optional</small>')}
        ${fl('deliverables', 'Total deliverables', inp('deliverables', 'number', c && c.deliverables ? String(c.deliverables) : '', 'min="0" max="10000" step="1" inputmode="numeric" placeholder="e.g. 20"'))}</div>
        <div class="two">${fl('owner', 'Campaign owner', `<select id="owner" name="owner"><option value="">No owner yet</option>${team.map((u) => `<option value="${esc(u)}" ${u === owner ? 'selected' : ''}>${esc(u)}${u === D.me ? ' (you)' : ''}</option>`).join('')}</select>`)}
        </div>
        <div class="fl"><span class="lb">Platforms <small>optional</small></span><div class="pchips">${CPLATFORMS.map((p) => `<label class="pchip"><input type="checkbox" name="platforms" value="${esc(p)}" ${c && c.platforms.includes(p) ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div></div>
      </div>
      <div class="form" data-step="2" ${c ? '' : 'hidden'}>
        ${fl('brief', 'Campaign brief', `<textarea id="brief" name="brief" rows="5" placeholder="What should creators make, and what’s the feeling?">${esc(c ? c.brief : '')}</textarea>`, ' <small>optional</small>')}
        ${fl('requirements', 'Content requirements', `<textarea id="requirements" name="requirements" rows="5">${esc(c ? c.requirements.join('\n') : DEFAULT_REQS)}</textarea><div class="hint">One per line. This becomes the review checklist.</div>`)}
      </div>
      ${c ? '' : `<div class="form" data-step="3" hidden><div class="fl"><span class="lb">Who can take part?</span>${accessPick('invite')}<div class="hint">You can change this any time.</div></div><div class="sum" id="campSum"></div></div>`}
     </form>`;
    showDrawer(drawerHtml(c ? 'Edit campaign' : 'New campaign', c ? esc(c.brandName) : 'It starts as a draft, so ambassadors don’t see it yet.', html,
      c ? `<button class="btn" type="button" data-act="camp-open" data-id="${c.id}">Cancel</button><button class="btn dk" type="submit" form="campForm">Save</button>` : stepFoot('campForm', 1)), true);
    if (!c) goStep(1, false);
  }
  function campBody(form) {
    const v = (n) => form.elements[n].value.trim();
    const access = form.querySelector('input[name=access]:checked'); // asked when adding; later it's changed in the drawer
    return {
      ...(access ? { access: access.value } : {}),
      name: v('name'), brandName: v('brandName'), approver: v('approver'), deadline: v('deadline'),
      deliverables: v('deliverables') === '' ? 0 : Number(v('deliverables')), owner: v('owner'),
      platforms: [...form.querySelectorAll('input[name=platforms]:checked')].map((x) => x.value),
      brief: v('brief'), requirements: v('requirements').split('\n').map((s) => s.trim()).filter(Boolean),
    };
  }
  function campCheck(form) {
    const b = campBody(form);
    if (!b.name) throw Object.assign(new Error('Add a campaign name.'), { field: 'name' });
    if (!b.brandName) throw Object.assign(new Error('Add the brand or client.'), { field: 'brandName' });
    if (!Number.isInteger(b.deliverables) || b.deliverables < 0) throw Object.assign(new Error('Use a whole number, like 20.'), { field: 'deliverables' });
    if (form.elements.deadline.value === '' && form.elements.deadline.validity.badInput) throw Object.assign(new Error('Pick a date, or leave it empty.'), { field: 'deadline' });
    // "lumen beauty" for a brand we know as "Lumen Beauty": use the known spelling
    const known = [...D.brands, ...D.reports, ...D.campaigns].find((x) => sameName(x.brandName, b.brandName));
    if (known) form.elements.brandName.value = known.brandName.trim();
  }
  function campReview(form) {
    const b = campBody(form);
    const n = daysLeft(b.deadline);
    $('#campSum').innerHTML = `<p>Campaign: <b>${esc(b.name)}</b> for <b>${esc(b.brandName)}</b></p>
      <p>Deliverables: <b>${b.deliverables || 'not set'}</b> · ${b.deadline ? `due <b>${esc(fmtDay(b.deadline))}</b>` : 'no deadline yet'}</p>
      ${n !== null && n < 0 ? '<p class="warnline">That deadline has already passed. Go Back to change it, or keep it.</p>' : ''}
      <p>Client approver: <b>${esc(b.approver || 'not set')}</b> · Owner: <b>${esc(b.owner || 'nobody yet')}</b></p>
      <p>Platforms: <b>${esc(b.platforms.join(', ') || 'not set')}</b></p>
      <p>Review checklist: <b>${plural(b.requirements.length, 'item')}</b> · Brief: <b>${b.brief ? 'added' : 'not yet'}</b></p>
      <p class="note">It’s saved as a draft. Ambassadors see it once you make it live.</p>`;
  }

  /* ---- brand report: add one (Reports page, or from a campaign) ----
     A private report with its own link and passcode, saved by
     POST /api/campaign-reports/add. Posts and pages are added afterwards in
     the admin site. From a campaign, it starts with the campaign's name,
     brand and roster creators, and is linked to the campaign once made. */
  /* ---- brand report: pick its campaign first ----
     Reports belong to campaigns. "Add brand report" starts here; choosing a
     campaign opens the usual Add form with the campaign's name, brand,
     creators and brand logins filled in. The same list links an existing
     report that has no campaign yet (d.link = that report's id). */
  function reportPickDrawer(d = {}) {
    const rep = d.link ? D.reports.find((r) => r.id === d.link) : null;
    if (d.link && !rep) return closeDrawer();
    const open = D.campaigns.filter((c) => !c.reportId).sort((a, b) => (rep ? sameName(b.brandName, rep.brandName) - sameName(a.brandName, rep.brandName) : 0) || (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.name.localeCompare(b.name));
    const hasOne = D.campaigns.length - open.length;
    const row = (c) => `<button type="button" class="ares" data-act="${rep ? 'report-link-do' : 'report-add'}" data-id="${c.id}" data-campaign="${c.id}"${rep ? ` data-report="${esc(rep.id)}"` : ''}>${blogo(c.brandName, 's')}<span><b>${esc(c.name)}</b><small>${esc([c.brandName, CST[c.status] ? CST[c.status][0] : '', plural(c.creators.length, 'creator')].filter(Boolean).join(' · '))}</small></span><em>${rep ? 'Link' : 'Use'}</em></button>`;
    const body = open.length
      ? `<div class="assign-res" style="max-height:none">${open.map(row).join('')}</div>${hasOne ? `<p class="note" style="margin-top:10px">${plural(hasOne, 'other campaign')} already ${hasOne === 1 ? 'has' : 'have'} a report.</p>` : ''}`
      : `<div class="empty">${ico('cp', '')}<b>${D.campaigns.length ? 'Every campaign already has a report' : 'No campaigns yet'}</b>${D.campaigns.length ? 'Open a campaign to see its report, or add a new campaign.' : 'A brand report is made from a campaign. Add the campaign first.'}</div><div class="linkrow"><button class="lnk" type="button" data-act="campaign-add">Add a campaign ${ico('ar')}</button></div>`;
    showDrawer(drawerHtml(rep ? 'Link to a campaign' : 'Which campaign is it for?', rep ? `“${esc(rep.title || rep.brandName)}” isn’t linked to a campaign yet.` : 'A brand report is built from a campaign: its name, brand, creators and brand logins come across.',
      body, `<button class="btn" type="button" data-act="close">Cancel</button>`));
  }
  function reportAddDrawer(d = {}) {
    const camp = d.campaign ? campById(d.campaign) : null;
    const names = new Map();
    [...D.brands, ...D.reports, ...D.campaigns].forEach((x) => { const n = String(x.brandName || '').trim(); if (n && !names.has(n.toLowerCase())) names.set(n.toLowerCase(), n); });
    const picked = new Set(camp ? camp.creators.map((x) => x.ref.startsWith('r:') ? x.ref.slice(2) : (D.talents.find((t) => 'a:' + t.id === x.ref) || {}).talent_id).filter(Boolean) : []);
    const roster = D.roster.slice().sort((a, b) => a.name.localeCompare(b.name));
    const creators = roster.length
      ? `<div class="picks">${roster.map((r) => `<label class="chk cpick"><input type="checkbox" name="creatorIds" value="${esc(r.id)}" ${picked.has(r.id) ? 'checked' : ''}>${av(r.name, r.photo, 's')}<span>${esc(r.name)}<small>${esc([r.niche, reach(r) ? `${fmtNum(reach(r))} reach` : '', r.hidden ? 'hidden from site' : ''].filter(Boolean).join(' · ') || 'Roster profile')}</small></span></label>`).join('')}</div>`
      : '<p class="muted">No one on the roster yet. You can add creators and pages to the report in the admin site.</p>';
    // brand logins that can see the campaign open the report from it
    const viaCamp = camp ? campBrands(camp) : [];
    const pickable = D.brands.filter((b) => !viaCamp.includes(b));
    const brands = (viaCamp.length ? `<p class="note" style="margin:0 0 10px">${esc(viaCamp.map((b) => b.contactName || b.email).join(', '))} at ${esc([...new Set(viaCamp.map((b) => b.brandName))].join(', '))} can see this campaign, so they open the report from it.</p>` : '')
      + (pickable.length
        ? `<div class="picks">${pickable.map((b) => `<label class="chk"><input type="checkbox" name="brandIds" value="${b.id}"><span>${esc(b.brandName)}<small>${esc([b.contactName, b.email, b.active ? '' : 'turned off'].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>`
        : viaCamp.length ? '' : '<p class="muted">No brand logins yet. You can add one after this, or send the brand the link and passcode.</p>');
    showDrawer(drawerHtml('Add a brand report', camp ? `For the ${esc(camp.name)} campaign` : 'A private report with its own link and passcode.',
      `<form class="form" id="reportForm" data-steps="1" data-campaign="${camp ? camp.id : ''}" novalidate>
        <ol class="csteps">${STEPS.reportForm.labels.map((t) => `<li>${t}</li>`).join('')}</ol>
        <div class="ferr" hidden></div>
        <div class="form" data-step="1">
          ${fl('title', 'Report title', inp('title', 'text', camp ? camp.name : '', 'autocomplete="off" placeholder="e.g. Summer launch"'))}
          ${fl('brandName', 'Brand', inp('brandName', 'text', camp ? camp.brandName : '', 'autocomplete="off" list="brandNames"') + `<datalist id="brandNames">${[...names.values()].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`)}
          ${fl('brandLogo', 'Brand logo', '<input id="brandLogo" name="brandLogo" type="file" accept="image/*"><div class="hint">Leave it empty to reuse the logo from this brand’s last report.</div>', ' <small>optional</small>')}
          ${fl('notes', 'Notes shown to the brand', '<textarea id="notes" name="notes" rows="3"></textarea>', ' <small>optional</small>')}
        </div>
        <div class="form" data-step="2" hidden>
          <p class="muted">Tick who is in this report. You add their posts later, in the admin site.</p>
          ${creators}
        </div>
        <div data-step="3" hidden>
          <div class="dsec"><h4>Who can open it without the passcode</h4>${brands}</div>
          <div class="dsec"><h4>Summary</h4><dl class="facts" id="repSum"></dl></div>
        </div>
       </form>`, stepFoot('reportForm', 1)), true);
    const form = $('#reportForm');
    form.addEventListener('change', (e) => { if (e.target.name === 'brandIds') form.dataset.touched = '1'; });
    goStep(1, false);
  }
  function reportSummary(form) {
    const el = form.elements;
    const brand = el.brandName.value.trim();
    // the brand logins for this brand can open it, until someone ticks by hand
    if (form.dataset.touched !== '1') {
      form.querySelectorAll('input[name=brandIds]').forEach((cb) => {
        const b = D.brands.find((x) => x.id === Number(cb.value));
        cb.checked = !!b && b.active && sameName(b.brandName, brand);
      });
    }
    const picked = [...form.querySelectorAll('input[name=creatorIds]:checked')].map((c) => D.rosterById.get(c.value)).filter(Boolean);
    const file = el.brandLogo.files[0];
    const prevLogo = D.reports.some((r) => r.brandLogo && sameName(r.brandName, brand));
    // what the server will pick: the brand name as a slug, plus -2, -3... if taken
    const base = brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'brand';
    const taken = new Set(D.reports.map((r) => r.slug));
    let slug = base;
    for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
    const notes = el.notes.value.trim();
    const camp = form.dataset.campaign ? campById(form.dataset.campaign) : null;
    $('#repSum').innerHTML = `<dt>Report</dt><dd>${esc(el.title.value.trim())}</dd><dt>Brand</dt><dd>${esc(brand)}</dd>`
      + `<dt>Logo</dt><dd>${file ? esc(file.name) : prevLogo ? 'Same as their last report' : 'None'}</dd>`
      + `<dt>Creators</dt><dd>${picked.length ? esc(picked.map((r) => r.name).join(', ')) : 'None yet'}</dd>`
      + (notes ? `<dt>Notes</dt><dd>${esc(notes)}</dd>` : '')
      + (camp ? `<dt>Campaign</dt><dd>${esc(camp.name)}</dd>` : '')
      + `<dt>Link and passcode</dt><dd>Made when you add it</dd>`;
  }
  async function uploadLogo(file) {
    if (file.size > 8 * 1024 * 1024) throw Object.assign(new Error('That image is too big. Use one under 8 MB.'), { field: 'brandLogo' });
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await api('/upload', { method: 'POST', body: fd });
      return r.url || '';
    } catch (err) { throw Object.assign(err, { field: err.field || 'brandLogo' }); }
  }
  function reportDone(c, r, camp) {
    const link = `${ORIGIN}/report/${r.slug}`;
    const who = D.brands.filter((b) => c.brandIds.includes(b.id) || (camp && (b.campaignIds || []).includes(camp.id)));
    ui.drawer = { type: 'secret' };
    showDrawer(drawerHtml('Report added', `${esc(c.title)} for ${esc(c.brandName)}`,
      `<div class="secret">Report link <b>${esc(link)}</b><br>Passcode <code>${esc(r.passcode)}</code></div>
       <p class="note">${who.length
        ? `${esc(who.map((b) => b.brandName + (b.contactName ? ` (${b.contactName})` : '')).join(', '))} can open it from their brand login. Anyone else needs the link and passcode.`
        : `Send ${esc(c.brandName)} the link and passcode, or give them a brand login so they can open it without the passcode.`}${camp ? ` It’s linked to the ${esc(camp.name)} campaign.` : ''}</p>
       ${who.length ? '' : `<div class="linkrow"><button class="lnk" type="button" data-act="brand-add" data-brand="${esc(c.brandName)}">Add a brand login for ${esc(c.brandName)} ${ico('ar')}</button></div>`}
       <div class="dsec"><h4>Next</h4><p class="muted">Add each creator’s posts, and any pages, in the admin site under Brand Reports. The report fills in as you go.</p></div>
       <textarea id="secretMsg" readonly hidden>${esc(`${c.title} report\n${link}\nPasscode: ${r.passcode}`)}</textarea>`,
      `<span class="sp"><a class="btn" href="/admin#reports">Open the admin site</a></span>${camp ? `<button class="btn" type="button" data-act="camp-open" data-id="${camp.id}">Back to the campaign</button>` : ''}<button class="btn" type="button" data-act="copy-secret">Copy link and passcode</button><button class="btn dk" type="button" data-act="close">Done</button>`));
  }

  /* ---- steps for the two multi-step forms (New campaign, Add a brand report) ----
     The steps are parts of one form that show and hide, so going Back loses
     nothing (not even a picked logo). */
  const STEPS = {
    campForm: { labels: ['Basics', 'Brief & requirements', 'Who & review'], done: 'Create campaign', check: { 1: campCheck }, review: campReview },
    reportForm: { labels: ['Basics', 'Creators', 'Review'], done: 'Add report', check: { 1: reportCheck }, review: reportSummary },
  };
  function reportCheck(form) {
    const v = (n) => form.elements[n].value.trim();
    if (!v('title')) throw Object.assign(new Error('Add a report title.'), { field: 'title' });
    if (!v('brandName')) throw Object.assign(new Error('Add the brand.'), { field: 'brandName' });
    const known = [...D.brands, ...D.reports, ...D.campaigns].find((x) => sameName(x.brandName, v('brandName')));
    if (known) form.elements.brandName.value = known.brandName.trim();
  }
  const stepFoot = (id, n) => `${n > 1 ? '<button class="btn" type="button" data-act="step-back">Back</button>' : '<button class="btn" type="button" data-act="close">Cancel</button>'}<button class="btn dk" type="submit" form="${id}">${n < STEPS[id].labels.length ? 'Continue' : STEPS[id].done}</button>`;
  function goStep(n, focus = true) {
    const form = $('#dr form[data-steps]');
    if (!form) return;
    const cfg = STEPS[form.id];
    form.dataset.step = String(n);
    form.querySelectorAll('div[data-step]').forEach((sec) => { sec.hidden = sec.dataset.step !== String(n); });
    form.querySelectorAll('.csteps li').forEach((li, i) => {
      li.className = i + 1 < n ? 'done' : i + 1 === n ? 'on' : '';
      if (i + 1 === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    form.querySelector('.ferr').hidden = true;
    form.querySelectorAll('.fl .err').forEach((el) => { el.hidden = true; });
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    $('#dr .dfoot').innerHTML = stepFoot(form.id, n);
    if (n === cfg.labels.length) cfg.review(form);
    if (!focus) return;
    const sec = form.querySelector(`div[data-step="${n}"]`);
    const f = sec.querySelector('input,textarea,select') || $('#dr .dfoot [type=submit]');
    if (f) f.focus({ preventScroll: true });
    $('#dr .dbody').scrollTop = 0;
  }
  // Continue on a step: check it, then show the next one. Returns true when
  // the form is on its last step and ready to save.
  function stepOn(form) {
    const cfg = STEPS[form.id];
    const n = Number(form.dataset.step) || 1;
    if (cfg.check[n]) cfg.check[n](form);
    if (n < cfg.labels.length) { goStep(n + 1); return false; }
    return true;
  }

  /* ---- the ⋯ menu on a campaign row ---- */
  let popBtn = null;
  function openPop(btn) {
    const pop = $('#pop');
    const id = btn.dataset.id;
    if (!pop.hidden && pop.dataset.for === id) return closePop();
    closePop();
    pop.innerHTML = [['camp-open', 'Open'], ['camp-edit', 'Edit details'], ['camp-delete', 'Delete campaign', 'bad']]
      .map(([a, l, c]) => `<button type="button" role="menuitem" class="${c || ''}" data-act="${a}" data-id="${esc(id)}">${l}</button>`).join('');
    pop.dataset.for = id;
    pop.hidden = false;
    const r = btn.getBoundingClientRect();
    pop.style.top = `${Math.max(8, Math.min(r.bottom + 6, innerHeight - pop.offsetHeight - 8))}px`;
    pop.style.left = `${Math.max(8, r.right - pop.offsetWidth)}px`;
    btn.setAttribute('aria-expanded', 'true');
    popBtn = btn;
    pop.querySelector('button').focus();
  }
  function closePop(refocus) {
    const pop = $('#pop');
    if (!pop || pop.hidden) return;
    // Put focus back on ⋯ if it was in the menu, so it isn't lost
    const hadFocus = pop.contains(document.activeElement);
    pop.hidden = true;
    if (popBtn) { popBtn.setAttribute('aria-expanded', 'false'); if ((refocus || hadFocus) && document.contains(popBtn)) popBtn.focus({ preventScroll: true }); }
    popBtn = null;
  }

  /* ---- teammate ---- */
  function teamAddDrawer() {
    showDrawer(drawerHtml('Add a teammate', 'They can sign in to the admin site and this workspace.',
      `<form class="form" id="teamForm" novalidate><div class="ferr" hidden></div>
        ${fl('username', 'Username', inp('username', 'text', '', 'autocomplete="off" autocapitalize="none" spellcheck="false"'))}
        ${fl('password', 'Password', inp('password', 'text', makePassword(), 'autocomplete="off" spellcheck="false"'), ' <small>at least 8 characters</small>')}
        <p class="muted">We filled in a strong password. Keep it or type your own, then send it to them.</p>
       </form>`,
      `<button class="btn" type="button" data-act="close">Cancel</button><button class="btn dk" type="submit" form="teamForm">Add teammate</button>`), true);
  }
  function makePassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const a = new Uint32Array(14);
    crypto.getRandomValues(a);
    return Array.from(a, (n) => chars[n % chars.length]).join('');
  }

  /* ======================= ACTIONS ======================= */
  async function setStatus(id, status) {
    const a = D.talents.find((x) => x.id === Number(id));
    await api(`/api/admin/talent-accounts/${id}`, { method: 'POST', body: { status } });
    toast(status === 'approved' ? `${a ? a.name : 'Creator'} approved` : `${a ? a.name : 'Creator'} declined`);
    if (ui.drawer && ui.drawer.type === 'creator') closeDrawer();
    await refresh();
  }

  /* ======================= INTERNAL REVIEWS ======================= */
  // A submission moves left to right: Not started, In review (the checklist
  // has been touched), Revisions requested (the creator was asked to change
  // it) and Approved (counts toward their approved posts).
  const RV_COLS = [['todo', 'Not started', 'n'], ['doing', 'In review', 'b'], ['chg', 'Revisions requested', 'a'], ['ok', 'Approved', 'g']];
  const rvCol = (x) => (x.state === 'approved' ? 'ok' : x.state === 'changes' ? 'chg' : x.review && x.review.startedAt ? 'doing' : 'todo');
  // approved work the team archived is hidden from the boards unless asked for
  const boardItems = (list) => (ui.showArch ? list : list.filter(({ s }) => !s.archivedAt));
  const toolbar = (sel, every) => {
    const n = every.filter(({ s }) => s.archivedAt).length;
    const tog = n || ui.showArch ? `<button class="btn" type="button" data-act="arch-toggle" aria-pressed="${ui.showArch}">${ui.showArch ? 'Hide archived' : `Show archived (${n})`}</button>` : '';
    return sel || tog ? `<div class="rvtools">${sel}${tog}</div>` : '';
  };
  const archAll = (col, board) => (col.length && !ui.showArch ? `<button class="rvarch" type="button" data-act="arch-all" data-board="${board}" title="Move these off the board. They still count.">Archive all</button>` : '');
  const rvItems = () => D.campaigns.flatMap((c) => (c.submissions || []).filter((x) => x.state !== 'replaced').map((s) => ({ c, s }))).sort((a, b) => ts(b.s.at) - ts(a.s.at));
  const subKind = (x) => (x.kind === 'link' ? 'link' : /^image\//.test(x.mime || '') || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(x.name) ? 'image' : /pdf/.test(x.mime || '') || /\.pdf$/i.test(x.name) ? 'pdf' : 'video');
  const KIND_IC = { link: 'ln', image: 'im', pdf: 'fi', video: 'pl' };
  const version = (c, x) => { let n = 1, id = x.replaces; while (id && n < 50) { n++; const p = (c.submissions || []).find((y) => y.id === id); id = p && p.replaces; } return n; };
  function rvCard({ c, s: x }) {
    const who = crInfo({ ref: x.ref, name: x.by });
    const by = x.review && x.review.startedBy;
    return `<button type="button" class="rvc" data-act="review-open" data-id="${c.id}" data-s="${esc(x.id)}">
      <span class="rvt">${ico(KIND_IC[subKind(x)])}${version(c, x) > 1 ? `<small>v${version(c, x)}</small>` : ''}</span>
      <span class="rvx"><b>${esc(x.name)}</b><small>${esc(who.name)} · ${esc(ago(x.at))}</small><small title="${esc(c.name)}">${esc(c.name)}${x.archivedAt ? ' · Archived' : ''}</small></span>
      ${by ? av(by, '', 's') : ''}</button>`;
  }
  const rvCur = () => {
    const d = ui.drawer;
    const c = d && d.type === 'review' ? D.campaigns.find((x) => x.id === d.id) : null;
    return { c, s: c ? (c.submissions || []).find((x) => x.id === d.sid) : null };
  };
  const rvUrls = new Map(); // submission id -> { url, exp }: a signed link for a file kept on the server
  async function rvFileUrl(c, x) {
    const hit = rvUrls.get(x.id);
    if (hit && hit.exp > Date.now()) return hit.url;
    const r = await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}/file-link`, { method: 'POST' });
    const url = `${API}${r.url}`;
    rvUrls.set(x.id, { url, exp: Date.now() + 10 * 60 * 1000 });
    return url;
  }
  // Stage 2: what the brand has done with a submission we sent them
  const CL_COLS = [['wait', 'Awaiting client', 'b'], ['late', 'Overdue', 'r'], ['chg', 'Changes requested', 'a'], ['ok', 'Client approved', 'g']];
  const OVERDUE_MS = 3 * DAY;
  const clCol = (x) => {
    const cl = x.client;
    if (!cl) return null;
    if (cl.status === 'approved') return 'ok';
    if (cl.status === 'changes') return 'chg';
    return Date.now() - ts(cl.sentAt) > OVERDUE_MS ? 'late' : 'wait';
  };
  const clItems = () => rvItems().filter(({ s }) => s.client);

  /* ---------- Content submissions page ---------- */
  const ct = () => ui.ct;
  const CT_INT = { todo: 'Not started', doing: 'In review', chg: 'Changes', ok: 'Approved' };
  const CT_INT_TONE = { todo: 'n', doing: 'b', chg: 'a', ok: 'g' };
  const CT_CLI = { wait: 'Awaiting', late: 'Overdue', chg: 'Changes', ok: 'Approved' };
  const CT_CLI_TONE = { wait: 'b', late: 'r', chg: 'a', ok: 'g' };
  function ctRows() {
    const t = ct(), q = t.q.trim().toLowerCase();
    const rows = boardItems(rvItems()).filter(({ c, s }) => {
      if (t.camp !== 'all' && String(c.id) !== t.camp) return false;
      if (t.int !== 'any' && rvCol(s) !== t.int) return false;
      const cl = clCol(s);
      if (t.cli === 'none' ? cl : t.cli !== 'any' && cl !== t.cli) return false;
      if (q && ![s.name, s.by, crInfo({ ref: s.ref, name: s.by }).name, c.name, c.brandName, s.id].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    const k = {
      name: ({ s }) => (s.name || '').toLowerCase(),
      creator: ({ s }) => crInfo({ ref: s.ref, name: s.by }).name.toLowerCase(),
      camp: ({ c }) => c.name.toLowerCase(),
      at: ({ s }) => ts(s.at),
      int: ({ s }) => ['todo', 'doing', 'chg', 'ok'].indexOf(rvCol(s)),
      cli: ({ s }) => ['wait', 'late', 'chg', 'ok'].indexOf(clCol(s)),
    }[t.sort] || (({ s }) => ts(s.at));
    const d = t.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => { const x = k(a), y = k(b); return (x < y ? -1 : x > y ? 1 : 0) * d; });
    return rows;
  }
  const ctKey = (c, s) => c.id + ':' + s.id;
  function ctList() {
    const t = ct(), rows = ctRows();
    const keys = new Set(rows.map(({ c, s }) => ctKey(c, s)));
    t.sel.forEach((k) => { if (!keys.has(k)) t.sel.delete(k); }); // only count what is still on screen
    const n = t.sel.size;
    const bulk = n ? `<div class="ctbulk" role="region" aria-label="Selected submissions"><b>${n} selected</b><button type="button" class="btn" data-act="ct-arch">Archive</button><button type="button" class="btn" data-act="ct-export" data-sel="1">Export selected</button><button type="button" class="lnk" data-act="ct-clear">Clear</button></div>` : '';
    if (!rows.length) return `<section class="card">${empty('No submissions here', 'Nothing matches these filters.', 'pl')}</section>`;
    const who = (x) => { const i = crInfo({ ref: x.ref, name: x.by }); return `${av(i.name, i.photo, 's')}<span title="${esc(i.name)}">${esc(i.name)}</span>`; };
    const chip = (col, labels, tones) => (col ? `<span class="ch ${tones[col]}">${labels[col]}</span>` : '<span class="ch n">Not sent</span>');
    const thumb = (c, x) => `<span class="ctt">${ico(KIND_IC[subKind(x)])}${version(c, x) > 1 ? `<small>v${version(c, x)}</small>` : ''}</span>`;
    const meta = (x) => `${subKind(x)[0].toUpperCase() + subKind(x).slice(1)}${x.archivedAt ? ' · Archived' : ''}`;
    if (t.view === 'grid') {
      return bulk + `<div class="cgrid">${rows.map(({ c, s: x }) => `<article class="cc click ctcard ${t.sel.has(ctKey(c, x)) ? 'on' : ''}" data-act="review-open" data-id="${c.id}" data-s="${esc(x.id)}" tabindex="0" role="button">
        <div class="ctgt">${thumb(c, x)}<input type="checkbox" data-act="ct-pick" data-k="${esc(ctKey(c, x))}" aria-label="Select ${esc(x.name)}" ${t.sel.has(ctKey(c, x)) ? 'checked' : ''}></div>
        <b class="ctn" title="${esc(x.name)}">${esc(x.name)}</b>
        <div class="ctby">${who(x)}</div>
        <span class="ctm">${esc(c.name)} · ${esc(c.brandName)}</span><span class="ctm">${meta(x)} · ${esc(ago(x.at))}</span>
        <div class="chips"><span class="ch ${CT_INT_TONE[rvCol(x)]}">${CT_INT[rvCol(x)]}</span>${chip(clCol(x), CT_CLI, CT_CLI_TONE)}</div></article>`).join('')}</div>`;
    }
    const th = (k, l) => `<th scope="col" aria-sort="${t.sort === k ? (t.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="ctsort ${t.sort === k ? 'on' : ''}" data-act="ct-sort" data-k="${k}">${l}<span aria-hidden="true">${t.sort === k ? (t.dir === 'asc' ? '↑' : '↓') : '↕'}</span></button></th>`;
    const all = rows.every(({ c, s }) => t.sel.has(ctKey(c, s)));
    return bulk + `<section class="card ctwrap scroll"><table class="cttbl"><colgroup><col style="width:52px"><col style="width:30%"><col style="width:15%"><col style="width:17%"><col style="width:11%"><col style="width:13%"><col style="width:14%"></colgroup><thead><tr><th class="ctck"><input type="checkbox" data-act="ct-all" aria-label="Select all ${rows.length} shown" ${all ? 'checked' : ''}></th>${th('name', 'Video')}${th('creator', 'Creator')}${th('camp', 'Campaign')}${th('at', 'Submitted')}${th('int', 'Internal')}${th('cli', 'Client')}</tr></thead><tbody>${rows.map(({ c, s: x }) => `<tr class="click ${t.sel.has(ctKey(c, x)) ? 'on' : ''}" data-act="review-open" data-id="${c.id}" data-s="${esc(x.id)}" tabindex="0">
      <td class="ctck"><input type="checkbox" data-act="ct-pick" data-k="${esc(ctKey(c, x))}" aria-label="Select ${esc(x.name)}" ${t.sel.has(ctKey(c, x)) ? 'checked' : ''}></td>
      <td><div class="ctv">${thumb(c, x)}<div><b class="ctn" title="${esc(x.name)}">${esc(x.name)}</b><span class="ctm">${meta(x)}</span></div></div></td>
      <td data-l="Creator"><div class="ctby">${who(x)}</div></td>
      <td data-l="Campaign"><div><span class="ctm dk" title="${esc(c.name)}">${esc(c.name)}</span><span class="ctm">${esc(c.brandName)}</span></div></td>
      <td data-l="Submitted"><div><span class="ctm dk">${esc(date(x.at, false))}</span><span class="ctm">${esc(ago(x.at))}</span></div></td>
      <td data-l="Internal">${chip(rvCol(x), CT_INT, CT_INT_TONE)}</td>
      <td data-l="Client">${chip(clCol(x), CT_CLI, CT_CLI_TONE)}</td></tr>`).join('')}</tbody></table></section>`;
  }
  function ctPaint() {
    const box = $('#ctList');
    if (!box) return;
    box.innerHTML = ctList();
    const n = ctRows().length;
    const el = $('#ctCount');
    if (el) el.innerHTML = `<b>${n}</b> ${n === 1 ? 'submission' : 'submissions'}`;
  }
  const csvCell = (v) => { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  function ctExport(onlySel) {
    const t = ct();
    const rows = ctRows().filter(({ c, s }) => !onlySel || t.sel.has(ctKey(c, s)));
    const head = ['Title', 'Type', 'Version', 'Creator', 'Campaign', 'Brand', 'Submitted', 'Internal review', 'Client approval', 'Archived'];
    const lines = [head, ...rows.map(({ c, s: x }) => [x.name, subKind(x), version(c, x), crInfo({ ref: x.ref, name: x.by }).name, c.name, c.brandName, x.at ? new Date(ts(x.at)).toISOString().slice(0, 10) : '', CT_INT[rvCol(x)], clCol(x) ? CT_CLI[clCol(x)] : 'Not sent', x.archivedAt ? 'Yes' : 'No'])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `content-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${plural(rows.length, 'submission')} exported`);
  }
  const brandWho = (c) => c.approver || c.brandName || 'the brand';
  const stepper = (on) => `<div class="rvsteps">${[['reviews', '1', 'Internal review', 'Staff watch, check the brief, finish the checklist'], ['approvals', '2', 'Client approval', 'The brand approves it or asks for changes']].map(([p, n, t, d], i) => `${i ? `<span class="rvarrow">${ico('ar')}</span>` : ''}<button type="button" class="${on === p ? 'on' : ''}" ${on === p ? 'aria-current="page"' : ''} data-page="${p}" title="${d}"><i>${n}</i>${t}</button>`).join('')}</div>`;
  function clCard({ c, s: x }) {
    const who = crInfo({ ref: x.ref, name: x.by });
    const late = clCol(x) === 'late';
    return `<button type="button" class="rvc" data-act="client-open" data-id="${c.id}" data-s="${esc(x.id)}">
      <span class="rvt">${ico(KIND_IC[subKind(x)])}${version(c, x) > 1 ? `<small>v${version(c, x)}</small>` : ''}</span>
      <span class="rvx"><b>${esc(x.name)}</b><small>${esc(who.name)} · sent ${esc(ago(x.client.sentAt))}</small><small>${esc(c.brandName)}${x.archivedAt ? ' · Archived' : ''}</small></span>
      ${late ? `<span class="rvwarn" title="Waiting more than 3 days">${ico('wa')}</span>` : ''}</button>`;
  }
  // The conversation on a submission: Campus Creators, the brand (once it was sent to them) and the creator write in the same thread.
  const ROLE_NAME = { staff: 'Campus Creators', brand: 'Brand', talent: 'Creator' };
  const TM_KIND = { changes: ['asked for changes', 'a'], approved: ['approved it', 'g'], version: ['sent a new version', 'n'] };
  const tmItem = (m) => { const k = TM_KIND[m.kind]; return `<li class="tm ${esc(m.role)}${k ? ` k-${k[1]}` : ''}">${av(m.by, '', 's')}<div><b>${esc(m.by)}</b><span class="tm-r ${esc(m.role)}">${esc(ROLE_NAME[m.role] || '')}</span><small>${esc(ago(m.at))}</small>${k ? `<p class="tm-k">${k[0]}</p>` : ''}${m.text ? `<p class="tm-t">${esc(m.text)}</p>` : ''}</div></li>`; };
  const threadHtml = (list, who, cl) => `<h3 class="rvh2">Conversation <small>${cl ? `Visible to Campus Creators and ${esc(firstName(who.name) || 'the creator')}. The brand only sees what is written after you sent it to them` : `Visible to Campus Creators and ${esc(firstName(who.name) || 'the creator')}. The brand won’t see any of this when you send it to them, only what is written after`}</small></h3>
    <ol class="tms" id="thList">${list.length ? list.map(tmItem).join('') : '<li class="tm-none">No messages yet. Brand changes and replies show up here.</li>'}</ol>
    <div class="rvnew"><textarea id="thCm" rows="2" maxlength="1000" placeholder="Write to ${esc(firstName(who.name) || 'the creator')}${cl ? ' and the brand' : ''}…" aria-label="Write a message"></textarea><button class="btn sm" type="button" data-act="th-send">Send</button></div>`;
  // redraws the conversation and the count on its tab (and follows new messages if you were at the bottom)
  function thDraw(x, list, follow) {
    x.thread = list;
    const ol = $('#thList');
    if (!ol) return;
    const stick = follow || ol.scrollHeight - ol.scrollTop - ol.clientHeight < 80;
    ol.innerHTML = list.length ? list.map(tmItem).join('') : '<li class="tm-none">No messages yet. Brand changes and replies show up here.</li>';
    if (stick) ol.scrollTop = ol.scrollHeight;
    const b = document.querySelector('.rvtabs [data-k=talk]');
    if (b) { const em = b.querySelector('em'); if (em) em.textContent = list.length; else b.insertAdjacentHTML('beforeend', `<em>${list.length}</em>`); }
  }
  // while a review is open, check for replies every few seconds
  setInterval(async () => {
    if (document.hidden || !ui.drawer || ui.drawer.type !== 'review') return;
    const { c, s: x } = rvCur();
    if (!x) return;
    try {
      const r = await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}/messages`);
      const l = x.thread || [];
      if (r.thread.length !== l.length || (r.thread.length && l.length && r.thread[r.thread.length - 1].id !== l[l.length - 1].id)) thDraw(x, r.thread);
    } catch (e) { /* try again next time */ }
  }, 4000);
  function reviewDrawer(cid, sid) {
    const c = D.campaigns.find((x) => x.id === cid);
    const x = c && (c.submissions || []).find((y) => y.id === sid);
    if (!x || x.state === 'replaced') { closeDrawer(); return; }
    const mode = ui.drawer.mode === 'client' && x.client ? 'client' : 'internal';
    ui.drawer.mode = mode;
    const kind = subKind(x), who = crInfo({ ref: x.ref, name: x.by });
    const r = x.review || { checked: [], comments: [] };
    const checks = c.reviewChecks || [];
    const cl = x.client || null;
    const col = rvCol(x), colName = RV_COLS.find((k) => k[0] === col);
    const ccol = cl ? CL_COLS.find((k) => k[0] === clCol(x)) : null;
    const tab = ui.drawer.tab || 'review';
    const link = safeUrl(x.link);
    // what sits beside the checklist: the video, photo, or a link to it
    let media, actions = '';
    if (x.kind === 'link') {
      let host = ''; try { host = new URL(x.link).hostname.replace(/^www\./, ''); } catch (e) { /* not a link */ }
      media = `<div class="rvm card-like">${ico('ln')}<b>${esc(host || 'Link')}</b><p>A link to ${esc(who.name)}’s post or video. It opens in a new tab.</p></div>`;
      actions = link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">${ico('ext')}Open link</a>` : '';
    } else if (x.fileKey || x.fileId) {
      // played through the server, from its own storage or from Drive
      media = `<div class="rvm" id="rvMedia"><p class="rvwait">Loading…</p></div>`;
      actions = `<button class="btn" type="button" data-act="sub-file" data-dl="1" data-id="${c.id}" data-s="${esc(x.id)}">${ico('dn')}Download</button>${x.fileId && link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">${ico('dr')}Open in Drive</a>` : ''}`;
    } else media = `<div class="rvm card-like">${ico('fi')}<b>${esc(x.name)}</b><p>This file is no longer here.</p></div>`;

    // tidying up: archive approved work, or delete a submission and its file
    actions += `${x.state === 'approved' ? `<button class="btn" type="button" data-act="sub-archive">${ico(x.archivedAt ? 'un' : 'ok')}${x.archivedAt ? 'Unarchive' : 'Archive'}</button>` : ''}<button class="btn bad" type="button" data-act="sub-delete">${ico('x')}Delete</button>`;
    const done = checks.filter((t) => r.checked.includes(t)).length;
    const all = done === checks.length;
    const decided = x.state === 'approved';
    const passed = `<div class="rvban g"><b>Passed internal review</b><small>${done === checks.length ? `All ${checks.length} checklist items met` : `${done} of ${checks.length} checklist items ticked`}${x.reviewedBy ? ` · reviewed by ${esc(x.reviewedBy)}` : ''} · ${esc(ago(x.reviewedAt))}</small></div>`;
    const comments = (r.comments || []);
    const thread = x.thread || [];
    const cm = (m) => `<li>${av(m.by, '', 's')}<div><b>${esc(m.by)}</b> <small>${esc(ago(m.at))}</small><p>${esc(m.text)}</p></div></li>`;
    const commentsHtml = `<h3 class="rvh2">Comments <small>Only your team sees these</small></h3>
          <ul class="rvcm" id="rvCms">${comments.map(cm).join('')}</ul>
          <div class="rvnew"><textarea id="rvCm" rows="2" maxlength="1000" placeholder="Add a comment for the team…" aria-label="Add a comment"></textarea><button class="btn sm" type="button" data-act="rv-comment">Post</button></div>`;

    // ---- the Review tab
    let review;
    if (mode === 'client') {
      const approver = brandWho(c);
      let box;
      if (cl.status === 'awaiting') {
        box = `<div class="clbox"><div class="clhd"><h3>Waiting on ${esc(approver)}</h3><span class="ch ${cl.viewedAt ? 'b' : ''}">${ico('ey')}${cl.viewedAt ? `Viewed ${esc(ago(cl.viewedAt))}` : 'Not opened yet'}</span></div>
          <p class="clsub">Sent ${esc(date(cl.sentAt))}${cl.reminders ? ` · reminded ${plural(cl.reminders, 'time')}` : ''}${D.emailOn ? ' · Auto-reminder every 48h' : ''}</p>
          <div class="clact"><button class="btn" type="button" data-act="cl-remind">${ico('ck')}Send reminder now</button><button class="btn" type="button" data-act="cl-approve">${ico('ok')}Record approval</button><button class="btn" type="button" data-act="cl-changes">${ico('cm')}Record changes</button></div>
          <div class="clrec" id="clRec" hidden><label for="clNote">What did the brand ask for?</label><textarea id="clNote" rows="3" maxlength="1000" placeholder="Paste or summarise their note…"></textarea><div class="clact"><button class="btn dk" type="button" data-act="cl-changes-save">Record changes</button><button class="btn" type="button" data-act="cl-changes-cancel">Cancel</button></div></div>
          <p class="clhint">Recording is for when the brand answered you by email or message. If they answer in their account, it is recorded for you.</p></div>`;
      } else if (cl.status === 'changes') {
        box = `<div class="clbox a"><h3>${esc(cl.decidedBy || approver)} requested changes</h3>${cl.note ? `<p class="clq">“${esc(cl.note)}”</p>` : ''}
          ${cl.forwardedAt ? `<p class="clsub">${cl.forwardedBy === 'automatic' ? `Went straight to ${esc(firstName(who.name) || 'the creator')}` : `Forwarded to ${esc(firstName(who.name) || 'the creator')}${cl.forwardedBy ? ` by ${esc(cl.forwardedBy)}` : ''}`} ${esc(ago(cl.forwardedAt))}. They can reply in the Conversation tab or send a new version.</p>`
            : `<div class="clact"><button class="btn dk" type="button" data-act="cl-forward">${ico('un')}Forward to creator</button></div><p class="clhint">${esc(firstName(who.name) || 'The creator')} gets the note and can send a new version.</p>`}</div>`;
      } else {
        box = `<div class="clbox g"><h3>Approved by ${esc(cl.decidedBy || approver)}</h3><p class="clsub">${esc(date(cl.decidedAt))} · Ready to post${D.emailOn ? '. The creator has been told.' : '.'}</p>${cl.note ? `<p class="clq">“${esc(cl.note)}”</p>` : ''}</div>`;
      }
      review = `${passed}${box}${commentsHtml}`;
    } else {
      const banner = x.state === 'changes' ? `<div class="rvban a"><b>${x.changesFrom === 'brand' ? `${esc(brandWho(c))} asked for changes` : 'You asked for changes'} ${esc(ago(x.reviewedAt))}</b>${x.note ? `<p>${esc(x.note)}</p>` : ''}<small>${esc(firstName(who.name) || 'They')} has the note and can reply in the Conversation tab or send a new version.</small></div>` : decided ? passed : '';
      const stage2 = decided ? (cl
        ? `<div class="clbox ${ccol[2]}"><div class="clhd"><h3>${esc(ccol[1])}</h3><button class="btn sm" type="button" data-act="client-open" data-id="${c.id}" data-s="${esc(x.id)}">Open in Client approvals</button></div><p class="clsub">Sent to ${esc(brandWho(c))} ${esc(ago(cl.sentAt))}</p></div>`
        : `<div class="clbox"><h3>Ready for the brand</h3><p class="clsub">Send it to ${esc(brandWho(c))} to approve or ask for changes. Brand logins on this campaign get an email.</p><div class="clact"><button class="btn dk" type="button" data-act="cl-send">${ico('ar')}Send to client</button></div></div>`) : '';
      review = `${banner}${stage2}
          <div class="rvh"><h3>Internal review checklist</h3><span class="rvhr"><span id="rvProg">${done}/${checks.length} complete</span>${checks.length ? `<button class="btn sm" type="button" id="rvAll" data-act="rv-all">${all ? 'Clear all' : 'Select all'}</button>` : ''}</span></div>
          <ul class="rvck">${checks.map((t, i) => `<li><label><input type="checkbox" data-i="${i}" ${r.checked.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label></li>`).join('')}</ul>
          <div class="fl"><textarea id="rvNote" rows="3" maxlength="1000" placeholder="Notes for the creator (sent with revision requests)…" aria-label="Notes for the creator">${x.state === 'changes' ? esc(x.note || '') : ''}</textarea></div>
          <div class="rvact">
            ${decided ? `<button class="btn" type="button" data-act="rv-undo">${ico('un')}Undo approval</button>` : `<button class="btn ok" type="button" id="rvOk" data-act="rv-approve" ${all ? '' : 'disabled'}>${ico('ok')}Approve internally</button>`}
            <button class="btn" type="button" data-act="rv-changes">${ico('un')}Request revisions</button>
          </div>
          <p class="rvhint" id="rvHint">${decided ? (cl ? 'Taking the approval back also pulls it back from the brand.' : 'It counts toward their approved posts once the brand approves it.') : all ? 'Everything is checked. Ready to approve.' : 'Complete the checklist to approve.'}</p>
          ${commentsHtml}`;
    }
    const brief = (t) => (t.length > 120 ? t.slice(0, 117) + '…' : t);
    const events = [
      { t: x.at, h: `<b>${esc(who.name)}</b> sent ${x.kind === 'link' ? 'a link' : 'a file'}${version(c, x) > 1 ? ` (version ${version(c, x)})` : ''}` },
      r.startedAt ? { t: r.startedAt, h: `<b>${esc(r.startedBy || 'Someone')}</b> started the review` } : null,
      ...comments.map((m) => ({ t: m.at, h: `<b>${esc(m.by)}</b> commented: “${esc(brief(m.text))}”` })),
      ...thread.filter((m) => m.kind === 'msg' || m.kind === 'version').map((m) => ({ t: m.at, h: m.kind === 'version' ? `<b>${esc(m.by)}</b> sent a new version${m.text ? `: “${esc(brief(m.text))}”` : ''}` : `<b>${esc(m.by)}</b> (${esc(ROLE_NAME[m.role])}) wrote: “${esc(brief(m.text || ''))}”` })),
      x.reviewedAt && x.state === 'approved' ? { t: x.reviewedAt, h: `<b>${esc(x.reviewedBy || 'Someone')}</b> approved it internally` } : null,
      x.reviewedAt && x.state === 'changes' && !(cl && cl.forwardedAt) ? { t: x.reviewedAt, h: `<b>${esc(x.reviewedBy || 'Someone')}</b> asked for changes${x.note ? `: “${esc(brief(x.note))}”` : ''}` } : null,
      cl ? { t: cl.sentAt, h: `<b>${esc(cl.sentBy || 'Someone')}</b> sent it to ${esc(brandWho(c))}` } : null,
      cl && cl.viewedAt ? { t: cl.viewedAt, h: `${esc(brandWho(c))} opened it` } : null,
      cl && cl.remindedAt ? { t: cl.remindedAt, h: `Reminder sent (${plural(cl.reminders || 1, 'reminder')} so far)` } : null,
      cl && cl.decidedAt ? { t: cl.decidedAt, h: cl.status === 'approved' ? `<b>${esc(cl.decidedBy)}</b> approved it` : `<b>${esc(cl.decidedBy)}</b> asked for changes${cl.note ? `: “${esc(brief(cl.note))}”` : ''}` } : null,
      cl && cl.forwardedAt ? { t: cl.forwardedAt, h: cl.forwardedBy === 'automatic' ? `The changes went straight to ${esc(firstName(who.name) || 'the creator')}` : `<b>${esc(cl.forwardedBy || 'Someone')}</b> forwarded the changes to ${esc(firstName(who.name) || 'the creator')}` } : null,
    ].filter(Boolean).sort((a, b) => ts(b.t) - ts(a.t));
    const tabs = [['review', 'Review'], ['talk', 'Conversation', thread.length], ['details', 'Details'], ['activity', 'Activity', events.length]];
    const chip2 = cl ? `<span class="ch ${ccol[2]}" id="clChip">${esc(ccol[1])}</span>` : `<span class="ch" id="clChip">Not sent</span>`;
    const body = `<div class="rvwrap">
      <div class="rvl">${media}${actions ? `<div class="rvbtns">${actions}</div>` : ''}</div>
      <div class="rvr">
        <div class="rvst"><div><small>Stage 1 · Internal review</small><span class="ch ${colName[2] === 'n' ? '' : colName[2]}" id="rvChip">${esc(colName[1])}</span></div><div><small>Stage 2 · Client approval</small>${chip2}</div></div>
        <div class="rvtabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" role="tab" data-act="rv-tab" data-k="${k}" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${l}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</div>
        <div class="rvp" data-p="review" ${tab === 'review' ? '' : 'hidden'}>${review}</div>
        <div class="rvp" data-p="talk" ${tab === 'talk' ? '' : 'hidden'}>${threadHtml(thread, who, cl)}</div>
        <div class="rvp" data-p="details" ${tab === 'details' ? '' : 'hidden'}><dl class="facts">
          <dt>Creator</dt><dd>${esc(who.name)}</dd>
          <dt>Campaign</dt><dd><button type="button" class="nm" data-camp="${c.id}">${esc(c.name)}</button></dd>
          <dt>Brand</dt><dd>${esc(c.brandName)}${c.approver ? ` · approver ${esc(c.approver)}` : ''}</dd>
          <dt>Sent</dt><dd>${esc(date(x.at))} · ${esc(ago(x.at))}</dd>
          <dt>Type</dt><dd>${x.kind === 'link' ? 'Link' : `${kind === 'video' ? 'Video' : kind === 'image' ? 'Photo' : 'PDF'} · ${esc(fmtSize(x.size || 0))}`}</dd>
          <dt>Version</dt><dd>${version(c, x)}</dd>
          ${x.kind === 'link' && link ? `<dt>Link</dt><dd><a href="${esc(link)}" target="_blank" rel="noopener">${esc(x.link)}</a></dd>` : ''}
          ${x.creatorNote ? `<dt>Their note</dt><dd>${esc(x.creatorNote)}</dd>` : ''}
          ${cl ? `<dt>Sent to client</dt><dd>${esc(date(cl.sentAt))}${cl.viewedAt ? ` · opened ${esc(ago(cl.viewedAt))}` : ''}</dd>` : ''}
          ${c.deadline ? `<dt>Due</dt><dd>${esc(date(c.deadline))}</dd>` : ''}
        </dl></div>
        <div class="rvp" data-p="activity" ${tab === 'activity' ? '' : 'hidden'}><ol class="rvlog">${events.map((e) => `<li><span>${e.h}</span><small>${esc(ago(e.t))}</small></li>`).join('')}</ol></div>
      </div></div>`;
    showDrawer(drawerHtml(esc(x.name), `${esc(c.brandName)} · ${esc(c.name)} · Version ${version(c, x)}`, body, ''));
    // a file kept on the server plays here, with a link that works for a few minutes
    if (x.fileKey || x.fileId) {
      rvFileUrl(c, x).then((url) => {
        const box = $('#rvMedia');
        if (!box || ui.drawer.sid !== x.id) return;
        box.innerHTML = kind === 'image' ? `<img src="${esc(url)}" alt="${esc(x.name)}">`
          : kind === 'pdf' ? `<div class="card-like">${ico('fi')}<b>${esc(x.name)}</b><p>PDFs open in a new tab.</p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open PDF</a></div>`
          : `<video controls playsinline preload="metadata" src="${esc(url)}"></video>`;
      }).catch((e) => { const box = $('#rvMedia'); if (box) box.innerHTML = `<p class="rvwait">${esc(e.message || 'Could not load the file.')}</p>`; });
    }
  }
  // ticking the checklist saves as you go, without redrawing (so a playing video keeps playing)
  let rvQueue = Promise.resolve();
  function rvSync() {
    const { c, s: x } = rvCur();
    if (!x) return;
    const r = x.review || { checked: [] }, checks = c.reviewChecks || [];
    const done = checks.filter((t) => r.checked.includes(t)).length;
    $('#rvProg').textContent = `${done}/${checks.length} complete`;
    const ok = $('#rvOk');
    if (ok) ok.disabled = done !== checks.length;
    const all = $('#rvAll');
    if (all) all.textContent = done === checks.length ? 'Clear all' : 'Select all';
    const hint = $('#rvHint');
    if (hint && x.state !== 'approved') hint.textContent = done === checks.length ? 'Everything is checked. Ready to approve.' : 'Complete the checklist to approve.';
    const chip = $('#rvChip');
    if (chip) { const col = RV_COLS.find((k) => k[0] === rvCol(x)); chip.textContent = col[1]; chip.className = `ch ${col[2] === 'n' ? '' : col[2]}`; }
  }
  function rvTick() {
    const { c, s: x } = rvCur();
    if (!x) return;
    const checks = c.reviewChecks || [];
    const checked = [...document.querySelectorAll('.rvck input')].filter((i) => i.checked).map((i) => checks[Number(i.dataset.i)]);
    x.review = x.review || { checked: [], comments: [], startedAt: null, startedBy: '' };
    x.review.checked = checked;
    if (!x.review.startedAt) { x.review.startedAt = new Date().toISOString(); x.review.startedBy = D.me; }
    rvSync();
    rvQueue = rvQueue.then(() => api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}/review`, { method: 'POST', body: { checked } })).catch((e) => toast(e.message || 'Could not save the checklist.', true));
  }
  // send / remind / record / forward on the brand's side, then redraw the panel to show where it is now
  async function clientAct(t, body, done, mode) {
    const { c, s: x } = rvCur();
    if (!x) return;
    await busy(t, async () => {
      const r = await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}/client`, { method: 'POST', body });
      await refresh();
      if (mode) ui.drawer.mode = mode;
      reviewDrawer(c.id, x.id);
      toast(r.noLogin ? 'Sent, but no brand login is on this campaign yet. Add one, or record their answer yourself.' : done);
    });
  }
  async function rvDecide(t, body, done) {
    const { c, s: x } = rvCur();
    if (!x) return;
    await busy(t, async () => {
      await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}`, { method: 'POST', body });
      closeDrawer(); toast(done);
      await refresh();
    });
  }

  async function answerAsk(t, approve) {
    const c = campById(t.dataset.id), r = c && (c.joinRequests || []).find((x) => x.accountId === Number(t.dataset.a));
    if (!r) return;
    const who = asker(r).name;
    await busy(t, async () => {
      try {
        await api(`/api/staff/campaigns/${c.id}/requests/${r.accountId}`, { method: 'POST', body: { approve } });
        toast(approve ? `${who} is on ${c.name}` : `${who}’s request declined`);
      } finally { await refresh(); } // also after an error: they may have cancelled it
    });
  }
  const ACT = {
    'review-open'(t) { openDrawer({ type: 'review', id: Number(t.dataset.id), sid: t.dataset.s, tab: 'review', mode: 'internal' }); },
    'client-open'(t) { openDrawer({ type: 'review', id: Number(t.dataset.id), sid: t.dataset.s, tab: 'review', mode: 'client' }); },
    async 'sub-archive'(t) {
      const { c, s: x } = rvCur();
      if (!x) return;
      const on = !x.archivedAt;
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${c.id}/archive-submissions`, { method: 'POST', body: { sids: [x.id], archived: on } });
        closeDrawer(); toast(on ? 'Archived. It still counts. Use Show archived to find it.' : 'Moved back to the board');
        await refresh();
      });
    },
    async 'sub-delete'(t) {
      const { c, s: x } = rvCur();
      if (!x) return;
      const counted = x.client && x.client.status === 'approved';
      if (!confirm(`Delete “${x.name}”? The file and its conversation are removed for good${counted ? ', and the approval no longer counts for the creator' : ''}. The creator can still send it again.`)) return;
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}`, { method: 'DELETE' });
        closeDrawer(); toast('Submission deleted');
        await refresh();
      });
    },
    async 'arch-all'(t) {
      const items = (t.dataset.board === 'approvals' ? clItems().filter(({ s }) => clCol(s) === 'ok') : rvItems().filter(({ s }) => rvCol(s) === 'ok'))
        .filter(({ s, c }) => !s.archivedAt && (ui.rc === 'all' || String(c.id) === ui.rc));
      if (!items.length) return;
      const by = new Map();
      items.forEach(({ c, s }) => by.set(c.id, [...(by.get(c.id) || []), s.id]));
      await busy(t, async () => {
        for (const [id, sids] of by) await api(`/api/staff/campaigns/${id}/archive-submissions`, { method: 'POST', body: { sids, archived: true } });
        toast(`${plural(items.length, 'approved submission')} archived`);
        await refresh();
      });
    },
    'ct-view'(t) {
      ct().view = t.dataset.k === 'grid' ? 'grid' : 'list';
      document.querySelectorAll('[data-act="ct-view"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === ct().view)));
      ctPaint();
    },
    'ct-sort'(t) { const x = ct(); x.dir = x.sort === t.dataset.k ? (x.dir === 'asc' ? 'desc' : 'asc') : (t.dataset.k === 'at' ? 'desc' : 'asc'); x.sort = t.dataset.k; ctPaint(); },
    'ct-pick'(t) { const x = ct(); x.sel.has(t.dataset.k) ? x.sel.delete(t.dataset.k) : x.sel.add(t.dataset.k); ctPaint(); },
    'ct-all'() { const x = ct(), rows = ctRows(), all = rows.every(({ c, s }) => x.sel.has(ctKey(c, s))); rows.forEach(({ c, s }) => (all ? x.sel.delete(ctKey(c, s)) : x.sel.add(ctKey(c, s)))); ctPaint(); },
    'ct-clear'() { ct().sel.clear(); ctPaint(); },
    'ct-export'(t) { ctExport(!!t.dataset.sel); },
    async 'ct-arch'(t) {
      const x = ct(), items = ctRows().filter(({ c, s }) => x.sel.has(ctKey(c, s)) && !s.archivedAt && rvCol(s) === 'ok');
      const skipped = x.sel.size - items.length;
      if (!items.length) { toast('Only approved submissions can be archived.', true); return; }
      if (!confirm(`Archive ${plural(items.length, 'approved submission')}? They still count.${skipped ? ` ${skipped} not yet approved will be left as they are.` : ''}`)) return;
      const by = new Map();
      items.forEach(({ c, s }) => by.set(c.id, [...(by.get(c.id) || []), s.id]));
      await busy(t, async () => {
        for (const [id, sids] of by) await api(`/api/staff/campaigns/${id}/archive-submissions`, { method: 'POST', body: { sids, archived: true } });
        x.sel.clear();
        toast(`${plural(items.length, 'submission')} archived`);
        await refresh();
      });
    },
    'arch-toggle'() { ui.showArch = !ui.showArch; render(); },
    'ov-more'() { ui.ovAll = !ui.ovAll; render(); },
    'cl-send'(t) { return clientAct(t, { action: 'send' }, 'Sent to the brand.', 'client'); },
    'cl-remind'(t) { return clientAct(t, { action: 'remind' }, 'Reminder sent.'); },
    'cl-approve'(t) { if (!confirm('Record that the brand approved this? Use this when they said yes by email or message.')) return; return clientAct(t, { action: 'approve' }, 'Recorded. The brand approved it.'); },
    'cl-changes'() { $('#clRec').hidden = false; $('#clNote').focus(); },
    'cl-changes-cancel'() { $('#clRec').hidden = true; },
    'cl-changes-save'(t) {
      const note = $('#clNote').value.trim();
      if (!note) { toast('Add what the brand asked for.', true); $('#clNote').focus(); return; }
      return clientAct(t, { action: 'changes', note }, 'Recorded. The creator has the note now and can reply or send a new version.');
    },
    'cl-forward'(t) { return clientAct(t, { action: 'forward' }, 'Forwarded. They can send a new version.'); },
    // ticks every item (or clears them all when they are all ticked), saved like a single tick
    'rv-all'() {
      const boxes = [...document.querySelectorAll('.rvck input')];
      const on = boxes.some((i) => !i.checked);
      boxes.forEach((i) => { i.checked = on; });
      rvTick();
    },
    'rv-tab'(t) {
      ui.drawer.tab = t.dataset.k;
      document.querySelectorAll('.rvtabs button').forEach((b) => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      document.querySelectorAll('.rvp').forEach((p) => { p.hidden = p.dataset.p !== t.dataset.k; });
      if (t.dataset.k === 'talk') { const l = $('#thList'); if (l) l.scrollTop = l.scrollHeight; }
    },
    'rv-approve'(t) { return rvDecide(t, { state: 'approved', fromReview: true }, 'Approved internally. Send it to the brand. It counts for the creator once they approve it.'); },
    'rv-undo'(t) { return rvDecide(t, { state: 'submitted' }, 'Approval taken back'); },
    'rv-changes'(t) {
      const note = $('#rvNote').value.trim();
      if (!note) { toast('Tell them what to change in the note first.', true); $('#rvNote').focus(); return; }
      return rvDecide(t, { state: 'changes', note }, 'Sent. They can upload a new version.');
    },
    async 'th-send'(t) {
      const { c, s: x } = rvCur();
      const box = $('#thCm'), text = box.value.trim();
      if (!x || !text) { box.focus(); return; }
      await busy(t, async () => {
        const r = await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}/messages`, { method: 'POST', body: { text } });
        thDraw(x, r.thread, true);
        box.value = '';
      });
    },
    async 'rv-comment'(t) {
      const { c, s: x } = rvCur();
      const box = $('#rvCm'), text = box.value.trim();
      if (!x || !text) { box.focus(); return; }
      await busy(t, async () => {
        const r = await api(`/api/staff/campaigns/${c.id}/submissions/${encodeURIComponent(x.id)}/review`, { method: 'POST', body: { comment: text } });
        x.review = r.review;
        const m = r.review.comments[r.review.comments.length - 1];
        $('#rvCms').insertAdjacentHTML('beforeend', `<li>${av(m.by, '', 's')}<div><b>${esc(m.by)}</b> <small>${esc(ago(m.at))}</small><p>${esc(m.text)}</p></div></li>`);
        box.value = ''; rvSync();
      });
    },
    async approve(t) { await busy(t, () => setStatus(t.dataset.id, 'approved')); },
    async decline(t) {
      const a = D.talents.find((x) => x.id === Number(t.dataset.id));
      if (!confirm(`Decline ${a ? a.name : 'this creator'}? They can still sign in and will see that they were not accepted.`)) return;
      await busy(t, () => setStatus(t.dataset.id, 'declined'));
    },
    async 'talent-pw'(t) {
      const a = D.talents.find((x) => x.id === Number(t.dataset.id));
      if (!a || !confirm(`Make a new password for ${a.name}? Their old one stops working and they are signed out everywhere.`)) return;
      await busy(t, async () => {
        const r = await api(`/api/admin/talent-accounts/${a.id}`, { method: 'POST', body: { resetPassword: true } });
        passwordView('talent', a.name, a.email, r.password, 'New password');
      });
    },
    async 'talent-delete'(t) {
      const a = D.talents.find((x) => x.id === Number(t.dataset.id));
      if (!a || !confirm(`Delete ${a.name}'s login? Their profile stays on the roster.`)) return;
      await busy(t, async () => {
        await api(`/api/admin/talent-accounts/${a.id}`, { method: 'DELETE' });
        closeDrawer(); toast('Login deleted'); await refresh();
      });
    },
    'creator-add'(t) { openDrawer({ type: 'creator-add', roster: t.dataset.roster || '' }); },
    'brand-add'(t) { openDrawer({ type: 'brand', id: 0, live: false, brandName: t.dataset.brand || '', campaign: Number(t.dataset.campaign) || 0 }); },
    'campaign-add'() { openDrawer({ type: 'camp-form', id: 0 }); },
    // a brand report belongs to a campaign: pick the campaign first (the campaign drawer's own button already knows it)
    'report-add'(t) { const campaign = Number(t.dataset.campaign) || 0; openDrawer(campaign ? { type: 'report-add', campaign } : { type: 'report-pick' }); },
    'report-link'(t) { openDrawer({ type: 'report-pick', link: t.dataset.id }); },
    async 'report-link-do'(t) {
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${t.dataset.id}`, { method: 'POST', body: { reportId: t.dataset.report } });
        closeDrawer(); toast('Report linked to the campaign'); await refresh();
      });
    },
    'step-back'() { const f = $('#dr form[data-steps]'); if (f) goStep(Math.max(1, Number(f.dataset.step) - 1)); },
    'camp-menu'(t) { openPop(t); },
    'camp-open'(t) { closePop(); openDrawer({ type: 'camp', id: Number(t.dataset.id), live: true }); },
    'camp-edit'(t) { closePop(); openDrawer({ type: 'camp-form', id: Number(t.dataset.id) }); },
    async 'camp-delete'(t) {
      closePop();
      const c = campById(t.dataset.id);
      if (!c || !confirm(`Delete the ${c.name} campaign? Its brief, checklist and creator counts go with it. A linked brand report stays.`)) return;
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${c.id}`, { method: 'DELETE' });
        if (ui.drawer && ui.drawer.type === 'camp') closeDrawer();
        toast('Campaign deleted'); await refresh();
      });
    },
    async 'camp-status'(t) {
      const c = campById(t.dataset.id);
      if (!c || c.status === t.dataset.s) return;
      await busy(t, async () => {
        const path = `/api/staff/campaigns/${c.id}`;
        try { await api(path, { method: 'POST', body: { status: t.dataset.s } }); }
        catch (e) {
          if (!e.needsBrand) throw e;
          if (!confirm(`${e.message}\n\nCreators on this campaign will see it right away. Go live anyway?`)) return;
          await api(path, { method: 'POST', body: { status: t.dataset.s, override: true } });
        }
        toast(`${c.name}: ${CST[t.dataset.s][0]}`); await refresh();
      });
    },
    async 'camp-count'(t) {
      const c = campById(t.dataset.id);
      const x = c && c.creators.find((y) => y.ref === t.dataset.ref);
      if (!x) return;
      const k = t.dataset.k;
      const v = Math.max(0, (x[k] || 0) + Number(t.dataset.d));
      if (v === (x[k] || 0)) return;
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${c.id}/creators/${encodeURIComponent(x.ref)}`, { method: 'POST', body: { [k]: v } });
        await refresh();
      });
    },
    async 'camp-unassign'(t) {
      const c = campById(t.dataset.id);
      const x = c && c.creators.find((y) => y.ref === t.dataset.ref);
      if (!x) return;
      const name = crInfo(x).name;
      if ((x.submitted || x.approved) && !confirm(`Take ${name} off ${c.name}? Their counts (${x.submitted} submitted, ${x.approved} approved) are removed too.`)) return;
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${c.id}/creators/${encodeURIComponent(x.ref)}`, { method: 'DELETE' });
        toast(`${name} taken off the campaign`); await refresh();
      });
    },
    'creator-pick'(t) {
      const it = creatorItems[Number(t.dataset.i)];
      const form = $('#addCreatorForm');
      if (!it || !form) return;
      const el = form.elements;
      const set = (k, v) => { if (v != null) el[k].value = v; };
      const note = $('#creatorFrom');
      if (it.roster) {
        // a roster profile: the existing dropdown logic links it and fills the rest
        form.dataset.rc = '';
        el.talent_id.value = it.roster.id;
        ['name', 'email', 'niche', 'handle'].forEach((k) => { el[k].value = ''; });
        el.platform.value = '';
        el.talent_id.dispatchEvent(new Event('change'));
        note.hidden = true;
      } else {
        // only in a past report: fill the form now, make a hidden roster profile when the login is created
        const r = it.rc, link = (r.profiles || []).find((x) => x.url) || {};
        form.dataset.rc = r.reportId + '|' + r.creatorId;
        el.talent_id.value = '';
        set('name', r.name); set('email', r.email || ''); set('niche', '');
        el.platform.value = PLATFORMS.includes(link.platform) ? link.platform : (r.platforms[0] ? (PLATFORMS.find((p) => p.toLowerCase() === r.platforms[0].toLowerCase()) || 'Other') : '');
        set('handle', link.url || '');
        note.textContent = `Details came from the report “${r.from}”. A roster profile (hidden from the public site) is made with the login.`;
        note.hidden = false;
      }
      $('#creatorRes').hidden = true; $('#creatorQ').value = '';
    },
    async 'assign-pick'(t) {
      const it = assignItems[Number(t.dataset.i)];
      if (!it) return;
      await busy(t, async () => {
        let ref = it.ref, made = false;
        if (it.rc) {
          // only in a past report: make their (hidden) roster profile first
          const r = await api('/api/staff/roster-from-report', { method: 'POST', body: { reportId: it.rc.reportId, creatorId: it.rc.creatorId } });
          ref = r.ref; made = r.created;
        }
        await api(`/api/staff/campaigns/${t.dataset.id}/creators`, { method: 'POST', body: { refs: [ref] } });
        toast(made ? `${it.name} added. Their details came from the report, and they're hidden from the public site.` : `${it.name} added to the campaign`);
        await refresh();
      });
    },
    async 'join-ok'(t) { await answerAsk(t, true); },
    async 'join-no'(t) { await answerAsk(t, false); },
    async 'camp-drive'(t) {
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${t.dataset.id}/drive`, { method: 'POST' });
        toast('Drive folder made'); await refresh();
      });
    },
    async 'sub-file'(t) {
      // a file kept on the server: ask for a link that works for a few minutes, then open it
      const win = t.dataset.dl ? null : window.open('', '_blank');
      try {
        const r = await api(`/api/staff/campaigns/${t.dataset.id}/submissions/${encodeURIComponent(t.dataset.s)}/file-link`, { method: 'POST' });
        const url = `${API}${r.url}${t.dataset.dl ? '&dl=1' : ''}`;
        if (win) win.location.href = url; else location.href = url;
      } catch (e) { if (win) win.close(); toast(e.message || 'Could not open that file.'); }
    },
    async 'sub-state'(t) {
      const k = t.dataset.k;
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${t.dataset.id}/submissions/${encodeURIComponent(t.dataset.s)}`, { method: 'POST', body: { state: k } });
        toast(k === 'approved' ? 'Approved internally. It counts for the creator once the brand approves it.' : 'Approval taken back'); await refresh();
      });
    },
    'sub-ask'(t) {
      const f = document.getElementById(`ask-${t.dataset.s}`);
      if (!f) return;
      f.hidden = false;
      f.previousElementSibling.hidden = true;
      f.querySelector('textarea').focus();
    },
    'sub-cancel'(t) {
      const f = document.getElementById(`ask-${t.dataset.s}`);
      if (!f) return;
      f.hidden = true;
      const acts = f.previousElementSibling; acts.hidden = false;
      const b = acts.querySelector('[data-act=sub-ask]') || acts.querySelector('button'); if (b) b.focus();
    },
    async 'camp-unshare'(t) {
      const b = D.brands.find((x) => x.id === Number(t.dataset.b));
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${t.dataset.id}/brands/${t.dataset.b}`, { method: 'DELETE' });
        toast(`${b ? b.contactName || b.brandName : 'That login'} can no longer see this campaign`); await refresh();
      });
    },
    async 'camp-unlink'(t) {
      await busy(t, async () => {
        await api(`/api/staff/campaigns/${t.dataset.id}`, { method: 'POST', body: { reportId: null } });
        toast('Brand report unlinked'); await refresh();
      });
    },
    'brand-edit'(t) { openDrawer({ type: 'brand', id: Number(t.dataset.id), live: false }); },
    async 'brand-pw'(t) {
      const b = D.brands.find((x) => x.id === Number(t.dataset.id));
      if (!b || !confirm(`Make a new password for ${b.brandName}? The old one stops working and they are signed out everywhere.`)) return;
      await busy(t, async () => {
        const r = await api(`/api/admin/brand-accounts/${b.id}`, { method: 'POST', body: { resetPassword: true } });
        passwordView('brand', b.contactName || b.brandName, b.email, r.password, 'New password', { saved: r.saved });
        await refresh();
      });
    },
    async 'brand-show'(t) {
      const b = D.brands.find((x) => x.id === Number(t.dataset.id));
      if (!b) return;
      await busy(t, async () => {
        const r = await api(`/api/admin/brand-accounts/${b.id}/password`);
        passwordView('brand', b.contactName || b.brandName, b.email, r.password, 'Login details', { saved: true, again: true });
      });
    },
    async 'brand-toggle'(t) {
      const b = D.brands.find((x) => x.id === Number(t.dataset.id));
      if (!b) return;
      if (b.active && !confirm(`Turn off ${b.brandName}'s login? They are signed out and can't sign in until you turn it back on.`)) return;
      await busy(t, async () => {
        await api(`/api/admin/brand-accounts/${b.id}`, { method: 'POST', body: { active: !b.active } });
        toast(b.active ? `${b.brandName} turned off` : `${b.brandName} turned on`); await refresh();
      });
    },
    async 'brand-delete'(t) {
      const b = D.brands.find((x) => x.id === Number(t.dataset.id));
      if (!b || !confirm(`Delete ${b.brandName}'s login? Their reports are not affected.`)) return;
      await busy(t, async () => {
        await api(`/api/admin/brand-accounts/${b.id}`, { method: 'DELETE' });
        closeDrawer(); toast('Brand login deleted'); await refresh();
      });
    },
    async 'report-open'(t) {
      const r = D.reports.find((x) => x.id === t.dataset.id);
      if (!r || !r.slug) return toast('This report has no link yet. Save it in the admin site first.', true);
    try { await fetch('/api/report/' + encodeURIComponent(r.slug) + '/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode: r.passcode }) }); } catch (e) { /* they'll see the passcode screen */ }
      location.assign(`/report/${r.slug}`);
    },
    async 'report-copy'(t) {
      const r = D.reports.find((x) => x.id === t.dataset.id);
      if (!r || !r.slug) return toast('This report has no link yet.', true);
      await copy(`${r.title || r.brandName} report\n${ORIGIN}/report/${r.slug}\nPasscode: ${r.passcode}`, 'Link and passcode copied');
    },
    'msg-toggle'(t, e) {
      if (e.target.closest('a,button')) return;
      t.classList.toggle('open');
      t.setAttribute('aria-expanded', t.classList.contains('open'));
    },
    async 'msg-delete'(t) {
      if (!confirm('Delete this message? This can\'t be undone.')) return;
      await busy(t, async () => {
        await api(`/api/contact-messages/${t.dataset.id}`, { method: 'DELETE' });
        toast('Message deleted'); await refresh();
      });
    },
    'rp-tab'(t) { rpt.tab = ['brand', 'indiv'].includes(t.dataset.k) ? t.dataset.k : 'perf'; render(); },
    'rp-who'(t) { rpt.who = t.dataset.k; render(); },
    'rp-clear'() { rpt.who = ''; render(); },
    'rp-print'() {
      const c = byKey(rpt.who);
      const old = document.title;
      document.title = `${c ? cName(c) : 'Creator'} - individual report`; // the default file name when saved as a PDF
      const done = () => { document.title = old; window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
    },
    'rp-csv'() { indivCsv(); },
    'rp-range'(t) { rpt.range = ['30', '90', 'all'].includes(t.dataset.k) ? t.dataset.k : '30'; render(); },
    'team-add'() { openDrawer({ type: 'team-add' }); },
    async 'team-remove'(t) {
      const u = t.dataset.id;
      if (!confirm(`Remove ${u}? They are signed out and can't sign in again.`)) return;
      await busy(t, async () => {
        await api(`/api/admins/${encodeURIComponent(u)}`, { method: 'DELETE' });
        toast(`${u} removed`); await refresh();
      });
    },
    async 'copy-secret'() { await copy($('#secretMsg').value, 'Message copied'); },
    seen() {
      markSeen();
      $('#bpanel').classList.add('open');
    },
    bell(t) {
      const p = $('#bpanel');
      const open = !p.classList.contains('open');
      p.classList.toggle('open', open);
      t.setAttribute('aria-expanded', String(open));
    },
    menu() { const open = !$('#side').classList.contains('open'); $('#side').classList.toggle('open', open); $('#scrim').classList.toggle('on', open); },
    close() { closeDrawer(); },
    side() {
      const min = !document.documentElement.classList.contains('side-min');
      sideMin(min);
      try { localStorage.setItem(SIDE_KEY, min ? '1' : ''); } catch (e) { /* this visit only */ }
    },
    async signout() {
      try { await api('/api/logout', { method: 'POST' }); } catch (e) { /* signing out anyway */ }
      signOutLocal();
    },
  };

  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(done); } catch (err) { toast('Could not copy. Select the text and copy it yourself.', true); }
      ta.remove();
    }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('.bellw')) closeBell();
    if (!e.target.closest('#pop,[data-act="camp-menu"]')) closePop();
    const link = e.target.closest('a[href]');
    if (link && !link.dataset.act) return;
    const t = e.target.closest('[data-act],[data-page],[data-open],[data-f],[data-view],[data-camp],[data-go]');
    if (!t || t.tagName === 'SELECT') return;
    if (t.dataset.act) {
      const fn = ACT[t.dataset.act];
      if (!fn) return;
      e.preventDefault();
      try { await fn(t, e); } catch (err) { if (err.message) toast(err.message, true); }
      return;
    }
    if (t.dataset.f) { const [k, v] = t.dataset.f.split(':'); ui.f[k] = v; render(); return; }
    if (t.dataset.view) {
      ui.cview = t.dataset.view === 'grid' ? 'grid' : 'list';
      try { localStorage.setItem(VIEW_KEY, ui.cview); } catch (err) { /* ignore */ }
      document.querySelectorAll('.vtog [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === ui.cview)));
      $('#clist').innerHTML = campList();
      return;
    }
    if (t.dataset.camp) { closeBell(); openDrawer({ type: 'camp', id: Number(t.dataset.camp), live: true }); return; }
    if (t.dataset.go) { const el = document.getElementById(t.dataset.go); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
    if (t.dataset.page) { if (t.dataset.rc) ui.rc = t.dataset.rc; go(t.dataset.page); return; }
    if (t.dataset.open) { closeBell(); openDrawer({ type: 'creator', key: t.dataset.open, live: true }); }
  });

  // the Internal reviews campaign filter, and the review checklist
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'rvc') { ui.rc = t.value; render(); return; }
    if (t.matches && t.matches('.rvck input')) rvTick();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#pop').hidden) return closePop(true);
      if ($('#dr').classList.contains('open')) return closeDrawer();
      closeBell(); closeMenu();
      return;
    }
    const t = e.target;
    // / or Ctrl/Cmd+K jumps to search, [ folds the sidebar; never while typing or in a drawer
    const typing = t.matches && t.matches('input,textarea,select,[contenteditable]');
    if (!$('#dr').classList.contains('open') && !e.altKey) {
      const mod = e.metaKey || e.ctrlKey;
      if ((mod && e.key.toLowerCase() === 'k') || (!mod && !typing && e.key === '/')) { e.preventDefault(); $('#q').focus(); $('#q').select(); return; }
      if (!mod && !typing && e.key === '[') { ACT.side(); return; }
    }
    if ((e.key === 'Enter' || e.key === ' ') && t.matches && t.matches('[role=button][tabindex], tr.click')) { e.preventDefault(); t.click(); }
    // arrow keys move through the ⋯ menu
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && t.closest && t.closest('#pop')) {
      e.preventDefault();
      const items = [...$('#pop').querySelectorAll('button')];
      const i = items.indexOf(t);
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    }
    // keep keyboard focus inside the open drawer
    if (e.key === 'Tab' && $('#dr').classList.contains('open')) {
      const f = [...$('#dr').querySelectorAll('a[href],button:not([disabled]),input:not([type=hidden]):not([hidden]),select,textarea:not([hidden])')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  // a field's error goes away as soon as it's edited
  document.addEventListener('input', (e) => {
    const f = e.target.closest && e.target.closest('.fl');
    if (!f || !e.target.hasAttribute('aria-invalid')) return;
    e.target.removeAttribute('aria-invalid');
    const err = f.querySelector('.err');
    if (err) err.hidden = true;
  });

  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'ctc' || t.id === 'cti' || t.id === 'ctl') { const x = ct(); x[{ ctc: 'camp', cti: 'int', ctl: 'cli' }[t.id]] = t.value; ctPaint(); return; }
    if (t.dataset.access) {
      try {
        await api(`/api/staff/campaigns/${t.dataset.access}`, { method: 'POST', body: { access: t.value } });
        toast({ invite: 'Only creators you pick now. Everyone already on it stays.', open: 'Open to all approved ambassadors', request: 'Ambassadors can ask to join. You approve each one.' }[t.value]);
      } catch (err) { toast(err.message, true); }
      await refresh();
      const now = $('#dr input[data-access]:checked'); if (now) now.focus(); // the drawer was drawn again
      return;
    }
    if (t.id === 'csort') { ui.csort = t.value; $('#clist').innerHTML = campList(); return; }
    if (t.id === 'assignSel' || t.id === 'linkReport' || t.id === 'shareSel') {
      if (!t.value) return;
      t.disabled = true;
      try {
        if (t.id === 'assignSel') {
          await api(`/api/staff/campaigns/${t.dataset.id}/creators`, { method: 'POST', body: { refs: [t.value] } });
          toast(`${t.selectedOptions[0].textContent} added to the campaign`);
        } else if (t.id === 'shareSel') {
          const b = D.brands.find((x) => x.id === Number(t.value));
          await api(`/api/staff/campaigns/${t.dataset.id}/brands`, { method: 'POST', body: { brandId: Number(t.value) } });
          toast(`${b ? b.contactName || b.brandName : 'They'} can now see this campaign`);
        } else {
          await api(`/api/staff/campaigns/${t.dataset.id}`, { method: 'POST', body: { reportId: t.value } });
          toast('Brand report linked');
        }
        await refresh();
      } catch (err) { toast(err.message, true); await refresh(); }
      return;
    }
    if (t.id !== 'linkSel') return;
    t.disabled = true;
    try {
      await api(`/api/admin/talent-accounts/${t.dataset.id}`, { method: 'POST', body: { talent_id: t.value || null } });
      toast(t.value ? 'Profile linked' : 'Profile unlinked');
      await refresh();
    } catch (err) { toast(err.message, true); await refresh(); }
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target;
    e.preventDefault();
    const btn = document.querySelector(`[type=submit][form="${form.id}"]`) || form.querySelector('[type=submit]');
    const val = (n) => (form.elements[n] ? form.elements[n].value.trim() : '');
    try {
      await busy(btn, async () => {
        if (form.id === 'detailsForm') {
          await api(`/api/admin/talent-accounts/${form.dataset.id}`, { method: 'POST', body: { name: val('name'), email: val('email'), platform: val('platform'), handle: val('handle'), niche: val('niche') } });
          toast('Details saved');
          await refresh();
        } else if (form.id === 'addCreatorForm') {
          if (!val('name')) throw Object.assign(new Error('Add their name.'), { field: 'name' });
          if (!val('email')) throw Object.assign(new Error('Add their email.'), { field: 'email' });
          let talentId = val('talent_id') || null;
          if (!talentId && form.dataset.rc) {
            // picked from a past report: make (or find) their hidden roster profile first
            const [reportId, creatorId] = form.dataset.rc.split('|');
            const made = await api('/api/staff/roster-from-report', { method: 'POST', body: { reportId, creatorId } });
            talentId = made.id;
          }
          const body = { talent_id: talentId, name: val('name'), email: val('email'), platform: val('platform'), handle: val('handle'), niche: val('niche'), status: form.querySelector('input[name=status]:checked').value };
          const r = await api('/api/admin/talent-accounts', { method: 'POST', body });
          await refresh();
          passwordView('talent', body.name, body.email.toLowerCase(), r.password, 'Creator added');
        } else if (form.id === 'brandForm') {
          if (!val('brandName')) throw Object.assign(new Error('Add the brand name.'), { field: 'brandName' });
          if (!val('email')) throw Object.assign(new Error('Add the contact\'s email.'), { field: 'email' });
          // "fresh co" for a brand we know as "Fresh Co": use the known spelling
          const known = [...D.brands, ...D.reports, ...D.campaigns].find((x) => sameName(x.brandName, val('brandName')));
          if (known) form.elements.brandName.value = known.brandName.trim();
          const body = { brandName: val('brandName'), contactName: val('contactName'), email: val('email'), campaignIds: [...form.querySelectorAll('input[name=campaignIds]:checked')].map((c) => Number(c.value)) };
          // only send reportIds when the directly shared reports are listed, so the rest are kept
          if (form.querySelector('input[name=reportIds]')) body.reportIds = [...form.querySelectorAll('input[name=reportIds]:checked')].map((c) => c.value);
          if (form.dataset.id) {
            await api(`/api/admin/brand-accounts/${form.dataset.id}`, { method: 'POST', body });
            closeDrawer(); toast('Brand login saved'); await refresh();
          } else {
            const r = await api('/api/admin/brand-accounts', { method: 'POST', body });
            await refresh();
            passwordView('brand', body.contactName || body.brandName, body.email.toLowerCase(), r.password, 'Brand login created', { saved: r.saved });
          }
        } else if (form.classList.contains('sub-ask')) {
          const note = val('note');
          if (!note) { form.elements.note.focus(); throw new Error('Tell them what to change.'); }
          await api(`/api/staff/campaigns/${form.dataset.id}/submissions/${encodeURIComponent(form.dataset.s)}`, { method: 'POST', body: { state: 'changes', note } });
          toast('Sent. They see your note in their account.'); await refresh();
        } else if (form.id === 'campForm') {
          if (!form.dataset.id) {
            if (!stepOn(form)) return;
            const r = await api('/api/staff/campaigns', { method: 'POST', body: campBody(form) });
            await refresh();
            openDrawer({ type: 'camp', id: r.campaign.id, live: true });
            toast('Campaign created as a draft');
          } else {
            campCheck(form);
            await api(`/api/staff/campaigns/${form.dataset.id}`, { method: 'POST', body: campBody(form) });
            await refresh();
            openDrawer({ type: 'camp', id: Number(form.dataset.id), live: true });
            toast('Campaign saved');
          }
        } else if (form.id === 'reportForm') {
          if (!stepOn(form)) return;
          const body = {
            title: val('title'), brandName: val('brandName'), notes: val('notes'),
            creatorIds: [...form.querySelectorAll('input[name=creatorIds]:checked')].map((c) => c.value),
            brandIds: [...form.querySelectorAll('input[name=brandIds]:checked')].map((c) => Number(c.value)),
          };
          const camp = form.dataset.campaign ? campById(form.dataset.campaign) : null;
          let r;
          try {
            const file = form.elements.brandLogo.files[0];
            body.brandLogo = file ? await uploadLogo(file) : '';
            r = await api('/api/campaign-reports/add', { method: 'POST', body });
          } catch (err) {
            if (['title', 'brandName', 'brandLogo', 'notes'].includes(err.field)) goStep(1, false);
            throw err;
          }
          if (camp) { try { await api(`/api/staff/campaigns/${camp.id}`, { method: 'POST', body: { reportId: r.id } }); } catch (err) { /* the report is made; link it from the campaign */ } }
          try { await refresh(); } catch (err) { /* it's saved; the list catches up on the next load */ }
          reportDone(body, r, camp);
        } else if (form.id === 'teamForm') {
          const body = { username: val('username'), password: form.elements.password.value };
          if (!body.username) throw Object.assign(new Error('Add a username.'), { field: 'username' });
          if (body.password.length < 8) throw Object.assign(new Error('Use at least 8 characters.'), { field: 'password' });
          await api('/api/admins', { method: 'POST', body });
          await refresh();
          passwordView('staff', body.username, body.username, body.password, 'Teammate added');
        }
      });
    } catch (err) {
      const sec = err.field && form.querySelector(`[name="${err.field}"]`) && form.querySelector(`[name="${err.field}"]`).closest('div[data-step]');
      if (sec && sec.hidden && form.dataset.steps) goStep(Number(sec.dataset.step), false);
      formError(form, err);
    }
  });

  // typing /staff#brands into the address bar (or a bookmark) switches page
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    if (D && PAGES.includes(h) && h !== ui.page) go(h);
  });

  // Add a creator: search saved people (name matches first, up to 8)
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'creatorQ') return;
    const q = e.target.value.trim().toLowerCase();
    const box = $('#creatorRes');
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const score = (x) => { const n = x.name.toLowerCase(); return n.startsWith(q) ? 0 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : x.sub.toLowerCase().includes(q) ? 3 : -1; };
    const hits = creatorItems.map((x, i) => ({ x, i, s: score(x) })).filter((h) => h.s >= 0).sort((a, b) => a.s - b.s || a.x.name.localeCompare(b.x.name)).slice(0, 8);
    box.innerHTML = hits.length
      ? hits.map((h) => `<button type="button" class="ares" data-act="creator-pick" data-i="${h.i}">${av(h.x.name, h.x.roster ? h.x.roster.photo : h.x.rc.photo, 's')}<span><b>${esc(h.x.name)}</b><small>${esc(h.x.sub)}</small></span><em>Use</em></button>`).join('')
      : '<p class="muted" style="padding:8px">No saved creator matches. Fill in their details below.</p>';
    box.hidden = false;
  });

  // campaign drawer: search who to add (up to 8 matches, name matches first)
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'assignQ') return;
    const q = e.target.value.trim().toLowerCase();
    const box = $('#assignRes');
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const score = (x) => { const n = x.name.toLowerCase(); return n.startsWith(q) ? 0 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : x.sub.toLowerCase().includes(q) ? 3 : -1; };
    const hits = assignItems.map((x, i) => ({ x, i, s: score(x) })).filter((h) => h.s >= 0).sort((a, b) => a.s - b.s || a.x.name.localeCompare(b.x.name)).slice(0, 8);
    box.innerHTML = hits.length
      ? hits.map((h) => `<button type="button" class="ares" data-act="assign-pick" data-id="${esc(e.target.dataset.id)}" data-i="${h.i}">${av(h.x.name, h.x.rc ? h.x.rc.photo : '', 's')}<span><b>${esc(h.x.name)}</b><small>${esc(h.x.sub)}</small></span><em>Add</em></button>`).join('')
      : '<p class="muted" style="padding:8px">No one matches that. Add a new creator login or roster profile first.</p>';
    box.hidden = false;
  });

  let qTimer, cqTimer;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'ctq') { clearTimeout(cqTimer); cqTimer = setTimeout(() => { ct().q = e.target.value; ctPaint(); }, 120); return; }
    if (e.target.id !== 'cq') return;
    clearTimeout(cqTimer);
    cqTimer = setTimeout(() => { ui.cq = e.target.value; $('#clist').innerHTML = campList(); }, 120);
  });
  $('#q').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { ui.q = e.target.value; render(); }, 120);
  });

  $('#dr').addEventListener('focusin', (e) => { lastDrFocus = e.target; });

  const popEl = document.createElement('div');
  popEl.className = 'pop'; popEl.id = 'pop'; popEl.hidden = true; popEl.setAttribute('role', 'menu');
  document.body.appendChild(popEl);
  window.addEventListener('resize', () => closePop());
  document.addEventListener('scroll', (e) => { if (!popEl.contains(e.target)) closePop(); }, true);

  /* ---------- boot ---------- */
  (async function boot() {
    const intro = window.CcIntro; // the Campus Creators workspace intro (intro.js)
    try { await load(); } 
    catch (err) {
      if (intro) intro.fail(err.message);
      else document.body.insertAdjacentText('afterbegin', err.message);
      return;
    }
    const h = location.hash.slice(1);
    ui.page = PAGES.includes(h) ? h : 'overview';
    $('#app').hidden = false;
    render();
    if (ui.page === 'inbox') markSeen();
    if (intro) intro.done();
  })();
})();
