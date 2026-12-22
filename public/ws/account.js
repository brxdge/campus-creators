/* =========================================================
   SIGN-IN PORTALS — what a signed-in ambassador or brand sees
   (account.html at /account). The session comes from signin.js
   under PORTAL_KEY; anything else sends the visitor to /signin.
   ========================================================= */
(function () {
  const PORTAL_KEY = 'cc-portal';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const main = $('#main');
  const PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'Twitch', 'Facebook', 'X / Twitter', 'Snapchat', 'Other'];

  let session = null;
  try { session = JSON.parse(localStorage.getItem(PORTAL_KEY) || sessionStorage.getItem(PORTAL_KEY) || 'null'); } catch (e) { session = null; }
  if (!session || !session.token || !['talent', 'brand'].includes(session.kind)) { location.replace('/signin'); return; }

  function clearSession() {
    try { localStorage.removeItem(PORTAL_KEY); sessionStorage.removeItem(PORTAL_KEY); } catch (e) { /* ignore */ }
  }
  async function api(path, opts = {}) {
    const res = await fetch(API + path, Object.assign({}, opts, {
      headers: Object.assign({ Authorization: `Bearer ${session.token}` }, opts.body ? { 'Content-Type': 'application/json' } : {}),
    }));
    if (res.status === 401 && !path.endsWith('/password')) {
      clearSession();
      location.replace(`/signin/${session.kind}`);
      throw new Error('Signed out');
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* non-JSON */ }
    if (!res.ok) { const err = new Error(data.error || 'Something went wrong. Try again.'); err.field = data.field; throw err; }
    return data;
  }
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
  }
  const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).join('').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };

  // ---------- shared: dates ----------
  const DAY = 864e5;
  // deadlines are plain dates (2027-01-30): read them as local days
  const ymd = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function due(c) {
    const t = ymd(c.deadline);
    if (!t) return ['', ''];
    const day = t.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    if (c.status === 'completed') return [`Final deadline ${day}`, ''];
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const n = Math.round((t - now) / DAY);
    if (n < 0) return [`Due ${day} · ${plural(-n, 'day')} overdue`, 'late'];
    if (n === 0) return [`Due today, ${day}`, 'late'];
    return [`Due ${day} · ${plural(n, 'day')} left`, n <= 5 ? 'late' : ''];
  }
  // a moment on the Activity page: "Today, 3:19 PM", "Dec 15, 9:02 AM"
  function when(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const day = new Date(d); day.setHours(0, 0, 0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const n = Math.round((today - day) / DAY);
    if (n === 0) return `Today, ${time}`;
    if (n === 1) return `Yesterday, ${time}`;
    if (d.getFullYear() === today.getFullYear()) return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
    return fmtDate(iso);
  }

  // ---------- header: the avatar opens the account menu ----------
  const IC = {
    home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.6 3.9-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/>',
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    chat: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
    chart: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    out: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h10"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    star: '<path d="M12 4v16M4 12h16"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    x: '<path d="M7 7l10 10M17 7 7 17"/>',
    up: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    kit: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17c.8-1.6 2.2-2.4 4-2.4s3.2.8 4 2.4"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
    go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    ok2: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-4.9"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  };
  const icon = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;

  let menuActs = [];
  // items: [{ label, icon, href, view }] for pages, or [{ label, icon, act }]
  // for an action. Sign out is always last.
  function header(name, email, items) {
    menuActs = items;
    $('#who').innerHTML = `<div class="me">
      <button type="button" class="me-btn" id="meBtn" aria-haspopup="menu" aria-expanded="false" aria-controls="meMenu"><span class="me-nm">${esc(name)}</span><span class="av" aria-hidden="true">${esc(initials(name))}</span><span class="sr">, account menu</span>${icon('chev')}</button>
      <div class="me-pop" id="mePop" hidden>
        <p class="me-hd">Signed in as <b>${esc(name)}</b><small>${esc(email)}</small></p>
        <div role="menu" id="meMenu" aria-label="Account">
          ${items.map((it, i) => (it.href
            ? `<a role="menuitem" tabindex="-1" href="${it.href}" data-view="${it.view}">${icon(it.icon)}${esc(it.label)}</a>`
            : `<button role="menuitem" tabindex="-1" type="button" data-item="${i}">${icon(it.icon)}${esc(it.label)}</button>`)).join('')}
          <div class="me-sep" role="separator"></div>
          <button role="menuitem" tabindex="-1" type="button" data-signout>${icon('out')}Sign out</button>
        </div>
      </div>
    </div>`;
    const btn = $('#meBtn'), pop = $('#mePop');
    const items_ = () => [...pop.querySelectorAll('[role=menuitem]')];
    const isOpen = () => !pop.hidden;
    const open = (i) => {
      pop.hidden = false; btn.setAttribute('aria-expanded', 'true');
      const it = items_(); it[(i + it.length) % it.length].focus();
    };
    const close = (back) => {
      if (!isOpen()) return;
      pop.hidden = true; btn.setAttribute('aria-expanded', 'false');
      if (back) btn.focus();
    };
    header.close = close;
    btn.addEventListener('click', () => (isOpen() ? close(false) : open(0)));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(e.key === 'ArrowDown' ? 0 : -1); }
    });
    pop.addEventListener('keydown', (e) => {
      const it = items_(), i = it.indexOf(document.activeElement);
      const go = (n) => { e.preventDefault(); it[(n + it.length) % it.length].focus(); };
      if (e.key === 'ArrowDown') go(i + 1);
      else if (e.key === 'ArrowUp') go(i - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(-1);
      else if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'Tab') close(false);
    });
    pop.addEventListener('click', (e) => {
      const el = e.target.closest('[role=menuitem]');
      if (!el) return;
      if (el.hasAttribute('data-signout')) { signOut(); return; }
      close(false);
      if (el.dataset.item) { menuActs[el.dataset.item].act(); return; }
      // the page they're already on: no hash change, so take them to its top
      if (el.hash === location.hash || (!location.hash && el.dataset.view === '' && el.hash === '#overview')) { e.preventDefault(); pageTop(); }
    });
  }
  // the logo goes to Overview; already there means no hash change, so take them to its top
  $('.bar .mark').addEventListener('click', (e) => {
    if (!location.hash || location.hash === '#overview') { e.preventDefault(); pageTop(); }
  });
  // close the menu on a click anywhere else
  document.addEventListener('click', (e) => { if (header.close && !e.target.closest('.me')) header.close(false); });
  function setHeaderName(name) {
    const b = $('#meBtn'); if (!b) return;
    b.querySelector('.me-nm').textContent = name;
    b.querySelector('.av').textContent = initials(name);
    $('#mePop .me-hd b').textContent = name;
  }
  function markView(v) {
    document.querySelectorAll('#mePop a[data-view]').forEach((a) => {
      if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  function pageTop() {
    window.scrollTo(0, 0);
    const h = main.querySelector('h1'); if (h) h.focus({ preventScroll: true });
  }
  async function signOut() {
    try { await fetch(API + '/api/portal/logout', { method: 'POST', headers: { Authorization: `Bearer ${session.token}` } }); } catch (e) { /* ignore */ }
    clearSession();
    location.assign(`/signin/${session.kind}`);
  }

  const pwCard = (changedAt) => `
    <section class="card">
      <h2>Password</h2>
      <p class="sub">You will stay signed in here and be signed out everywhere else.</p>
      <p class="sub pw-when" id="pwWhen">${changedAt ? `Last changed ${esc(when(changedAt))}.` : ''}</p>
      <form id="pwForm" novalidate>
        <div class="alert bad" id="pwErr" role="alert"></div>
        <div class="f"><label for="currentPassword">Current password</label><input id="currentPassword" type="password" autocomplete="current-password"></div>
        <div class="f"><label for="newPassword">New password</label><input id="newPassword" type="password" autocomplete="new-password" minlength="8"><div class="hint">At least 8 characters.</div></div>
        <button class="btn" type="submit">Update password</button>
      </form>
    </section>`;
  function wirePw(onDone) {
    const form = $('#pwForm');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#pwErr'); err.classList.remove('on');
      const currentPassword = $('#currentPassword').value, newPassword = $('#newPassword').value;
      if (!currentPassword || newPassword.length < 8) { err.textContent = !currentPassword ? 'Enter your current password.' : 'Use at least 8 characters for the new password.'; err.classList.add('on'); return; }
      const b = form.querySelector('[type=submit]'); b.disabled = true;
      try {
        await api(`/api/${session.kind}/password`, { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
        form.reset(); toast('Password updated');
        const at = new Date().toISOString();
        $('#pwWhen').textContent = `Last changed ${when(at)}.`;
        if (onDone) onDone(at);
      } catch (ex) { err.textContent = ex.message; err.classList.add('on'); }
      b.disabled = false;
    });
  }

  /* ---------------- TALENT ----------------
     A creator's account, in four pages. The URL hash picks one; the avatar
     menu opens them, and so does the tab bar at the bottom on phones:
       Overview (#overview, or none): hello with their profile beside
         it, their numbers (campaigns, approved posts), uploads
         the team asked them to change, a "Next up" banner, the campaigns
         they're on with what they uploaded, and campaigns open to join.
         While the account is being reviewed: their application instead.
       Profile (#profile): their details, password and account.
       Activity (#activity): what happened on the account, newest first.
       Summary (#summary): their numbers across campaigns and brands.
     Uploads go through our server to the campaign's Google Drive folder,
     a piece at a time (/api/talent/uploads in talent-backend/portal.js). */
  const TST = { draft: 'Planning', active: 'Active', review: 'In review', wrapping: 'Wrapping up', completed: 'Completed' };
  const LIVE = ['active', 'review', 'wrapping'];
  const PAGES = { profile: 'Profile', activity: 'Activity', summary: 'Summary' };
  const TALENT_MENU = [
    { label: 'Overview', icon: 'home', href: '#overview', view: '' },
    { label: 'Campaigns', icon: 'flag', href: '#campaigns', view: 'campaigns' },
    { label: 'Submissions', icon: 'up', href: '#submissions', view: 'submissions' },
    { label: 'Summary', icon: 'chart', href: '#summary', view: 'summary' },
    { label: 'Activity', icon: 'pulse', href: '#activity', view: 'activity' },
    { label: 'Profile', icon: 'user', href: '#profile', view: 'profile' },
  ];
  const TPAGES = ['campaigns', 'submissions', 'summary', 'activity', 'profile'];
  const TLABEL = { campaigns: 'Campaigns', submissions: 'Submissions', summary: 'Summary', activity: 'Activity', profile: 'Profile' };
  const BADGE = { pending: 'Under review', approved: 'Approved', declined: 'Not approved' };
  const UST = { submitted: 'In review', approved: 'Approved', changes: 'Changes asked' };
  let T = null; // the signed-in creator, as /api/talent/me returned it
  let welcome = !!new URLSearchParams(location.search).get('welcome');
  const viewOf = () => { const h = location.hash.slice(1); return PAGES[h] ? h : ''; };

  const money = (n) => {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return v.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  };
  const fmtSize = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${Math.round(n / 1048576)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const logoTag = (c) => `<span class="logo" aria-hidden="true">${c.brandLogo ? `<img src="${esc(c.brandLogo)}" alt="">` : esc(initials(c.brandName))}</span>`;
  const byDue = (x, y) => (x.deadline || '9999').localeCompare(y.deadline || '9999') || x.name.localeCompare(y.name);
  const rank = (c) => (LIVE.includes(c.status) ? 0 : c.status === 'draft' ? 1 : 2);
  function work(a) {
    const w = a.work || { mine: [], open: [] };
    return { mine: w.mine.slice().sort((x, y) => rank(x) - rank(y) || byDue(x, y)), open: w.open.slice().sort(byDue) };
  }
  // their uploads on a campaign, newest first (a version they replaced is left out)
  const subsOf = (c) => (c.submissions || []).filter((s) => s.state !== 'replaced').reverse();
  const canUpload = (c) => !!T && LIVE.includes(c.status);
  function totals(mine) {
    return mine.reduce((t, c) => ({ sub: t.sub + c.submitted, appr: t.appr + c.approved }), { sub: 0, appr: 0 });
  }
  const tile = (label, value, note) => `<div class="stat"><span>${label}</span><b class="disp">${value}</b><small>${note}</small></div>`;

  function campPlan(c, extra = '') {
    return `${c.brief ? `<h4>Brief</h4><p class="cp-brief">${esc(c.brief)}</p>` : '<p class="empty" style="margin-top:8px">The brief is on its way.</p>'}
      ${c.requirements.length ? `<h4>Checklist</h4><ul class="cp-check">${c.requirements.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${extra}`;
  }
  // ----- the conversation on a submission: the team, the brand and the creator all write here -----
  const MSG_KIND = { changes: ['asked for changes', 'a'], approved: ['approved it', 'g'], version: ['sent a new version', 'n'] };
  const ROLE_LABEL = { staff: 'Campus Creators', brand: 'Brand', talent: 'Creator' };
  const msgItem = (m, me) => {
    const k = MSG_KIND[m.kind];
    return `<li class="msg${m.role === me ? ' me' : ''}${k ? ` k-${k[1]}` : ''}"><div class="msg-h"><b>${esc(m.by)}</b><span class="msg-r ${esc(m.role)}">${esc(ROLE_LABEL[m.role] || '')}</span><small>${esc(when(m.at))}</small></div>${k ? `<p class="msg-k">${k[0]}</p>` : ''}${m.text ? `<p class="msg-t">${esc(m.text)}</p>` : ''}</li>`;
  };
  const NO_MSGS = '<li class="thr-none">No messages yet. Write one to start the conversation.</li>';
  const threadBox = (list, me) => `<section class="thr" aria-label="Conversation"><h3 class="thr-h">Conversation <span>${list.length}</span></h3>
    <ol class="thr-l" aria-live="polite">${list.length ? list.map((m) => msgItem(m, me)).join('') : NO_MSGS}</ol>
    <form class="thr-f" novalidate><label class="sr" for="thrText">Write a message</label><textarea id="thrText" rows="2" maxlength="1000" placeholder="Write a message…"></textarea><button class="btn sm" type="submit">Send</button></form></section>`;
  // posts what they type, then redraws the list with the answer from the server
  function wireThread(root, { url, me, list, onSent }) {
    const box = root.querySelector('.thr'), form = box.querySelector('.thr-f'), text = form.querySelector('textarea'), btn = form.querySelector('button'), ol = box.querySelector('.thr-l'), n = box.querySelector('.thr-h span');
    const sig = (l) => `${l.length}:${l.length ? l[l.length - 1].id : ''}`;
    let last = sig(list || []);
    const draw = (l) => {
      const stick = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 80; // follow new messages only if they were already at the bottom
      ol.innerHTML = l.length ? l.map((m) => msgItem(m, me)).join('') : NO_MSGS;
      n.textContent = l.length;
      last = sig(l);
      if (stick) ol.scrollTop = ol.scrollHeight;
    };
    ol.scrollTop = ol.scrollHeight;
    // while the conversation is open, check for replies every few seconds
    const timer = setInterval(async () => {
      if (!box.isConnected) { clearInterval(timer); return; }
      if (document.hidden) return;
      try {
        const r = await api(url);
        if (sig(r.thread) !== last) { draw(r.thread); if (onSent) onSent(r.thread); }
      } catch (ex) { /* try again next time */ }
    }, 4000);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = text.value.trim();
      if (!v) { text.focus(); return; }
      btn.disabled = true;
      try {
        const r = await api(url, { method: 'POST', body: JSON.stringify({ text: v }) });
        text.value = '';
        draw(r.thread);
        ol.scrollTop = ol.scrollHeight;
        if (onSent) onSent(r.thread);
      } catch (ex) { toast(ex.message); }
      btn.disabled = false;
    });
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) form.requestSubmit(); });
  }
  const msgBtn = (c, s) => `<button class="btn ghost sm" type="button" data-thread="${esc(s.id)}" data-c="${c.id}">${icon('chat')}<span>Messages${(s.thread || []).length ? ` (${s.thread.length})` : ''}</span></button>`;
  const upBtn = (c, s, label) => `<button class="btn sm" type="button" data-up="${c.id}"${s ? ` data-replaces="${esc(s.id)}"` : ''}>${icon('up')}${label}</button>`;
  // a long file name (phone exports often have 80+ characters) keeps its start and its ending
  function shortName(n) {
    const v = String(n || '');
    if (v.length <= 38) return v;
    const m = /\.[a-z0-9]{1,5}$/i.exec(v);
    const ext = m ? m[0] : '';
    return `${v.slice(0, 26).trimEnd()}…${v.slice(-(8 + ext.length), v.length - ext.length).trimStart()}${ext}`;
  }
  function upItem(c, s) {
    return `<li class="up" id="up-${esc(s.id)}" tabindex="-1">
      <span class="up-ic">${icon(s.kind === 'link' ? 'link' : 'file')}</span>
      <span class="up-tx"><b>${s.kind === 'link' && /^https?:\/\//i.test(s.link || '') ? `<a href="${esc(s.link)}" target="_blank" rel="noopener" title="${esc(s.name)}">${esc(shortName(s.name))}</a>` : `<span title="${esc(s.name)}">${esc(shortName(s.name))}</span>`}</b><small>${esc([s.kind === 'link' ? '' : fmtSize(s.size || 0), when(s.at)].filter(Boolean).join(' · '))}</small></span>
      <span class="up-st ${esc(s.state)}">${esc(UST[s.state] || s.state)}</span>
      ${s.state === 'changes' ? `<div class="up-fix">${s.note ? `<p><b>What to change:</b> ${esc(s.note)}</p>` : ''}<div class="cp-acts">${canUpload(c) ? upBtn(c, s, 'Send a new version') : ''}${msgBtn(c, s)}</div></div>` : `<div class="up-m">${msgBtn(c, s)}</div>`}
    </li>`;
  }
  function talentCamp(c) {
    const [dueText, late] = due(c);
    const meta = [c.brandName, c.platforms.join(' · ')].filter(Boolean).join(' · ');
    const subs = subsOf(c);
    return `<article class="tc" id="tc-${c.id}" tabindex="-1">
      <div class="cp-top">${logoTag(c)}
        <div class="cp-hd"><h3>${esc(c.name)}</h3><p class="meta">${esc(meta)}</p>${dueText ? `<p class="cp-due ${late}">${esc(dueText)}</p>` : ''}</div>
        <span class="cp-st ${esc(c.status)}">${esc(TST[c.status] || c.status)}</span>
      </div>
      <p class="tc-nums"><span><b>${c.submitted}</b> submitted</span><span><b>${c.approved}</b> approved</span></p>
      ${subs.length ? `<div class="ups"><h4>Your submissions</h4><ul>${subs.map((s) => upItem(c, s)).join('')}</ul></div>` : ''}
      ${canUpload(c) ? `<div class="cp-acts">${upBtn(c, null, 'Submit content')}</div>` : ''}
      <details class="cp-more" data-brief="${c.id}" open><summary>Brief and checklist</summary><div class="cp-plan">${campPlan(c, c.deliverables ? `<p class="cp-small">${plural(c.deliverables, 'deliverable')} in total${c.creatorCount > 1 ? `, across ${c.creatorCount} creators` : ''}.</p>` : '')}</div></details>
    </article>`;
  }
  function openCamp(c) {
    const [dueText, late] = due(c);
    return `<article class="tc" id="oc-${c.id}" tabindex="-1">
      <div class="cp-top">${logoTag(c)}
        <div class="cp-hd"><h3>${esc(c.name)}</h3><p class="meta">${esc([c.brandName, c.platforms.join(' · ')].filter(Boolean).join(' · '))}</p>${dueText ? `<p class="cp-due ${late}">${esc(dueText)}</p>` : ''}</div>
      </div>
      <details class="cp-more"><summary>Brief and checklist</summary><div class="cp-plan">${campPlan(c)}</div></details>
      ${asking(c) ? `<p class="cp-small">You asked to join on ${esc(fmtDate(c.request.at))}. The Campus Creators team picks who takes part, and their answer shows up here.</p><div class="cp-acts"><button class="btn ghost sm" type="button" data-unjoin="${c.id}">Cancel request</button></div>`
        : c.request ? '<p class="cp-small">The team went with other ambassadors for this one. Keep an eye out for the next campaign.</p>'
          : `${c.access === 'request' ? '<p class="cp-small">The Campus Creators team picks who takes part. Send a request and they will answer here.</p>' : ''}<div class="cp-acts"><button class="btn sm" type="button" data-join="${c.id}">${c.access === 'request' ? 'Request to join' : 'Join this campaign'}</button></div>`}
    </article>`;
  }

  // What happened on the account, newest first. Things from before these
  // dates were kept have no time and sit just after "account created".
  function talentEvents(a) {
    const ev = [];
    ev.push({ at: a.createdAt, k: 'start', t: 'You created your Campus Creators account', s: 'Your application went to the Campus Creators team.' });
    if (a.status === 'approved') ev.push({ at: a.reviewedAt, k: 'ok', t: 'The Campus Creators team approved your account', s: 'Welcome to the roster.' });
    if (a.status === 'declined') ev.push({ at: a.reviewedAt, k: 'no', t: 'The Campus Creators team reviewed your application', s: 'Not a fit right now. You are welcome to apply again as your channels grow.' });
    work(a).mine.forEach((c) => {
      const nm = `<b>${esc(c.name)}</b>`;
      const subs = c.submissions || [];
      if (c.requestedAt) ev.push({ at: c.requestedAt, k: 'camp', t: `You asked to join ${nm}`, s: c.brandName }, { at: c.joinedAt, k: 'ok', t: `The team approved your request to join ${nm}`, s: 'You can send your content now.' });
      else if (c.joinedAt) ev.push({ at: c.joinedAt, k: 'camp', t: `You joined ${nm}`, s: c.brandName });
      else ev.push({ at: c.addedAt, k: 'camp', t: `The team put you on ${nm}`, s: c.brandName });
      // an upload review moves the counts too: show that once, as the review
      if (c.progressAt && !subs.some((s) => s.reviewedAt === c.progressAt)) ev.push({ at: c.progressAt, k: 'prog', t: `Your progress on ${nm} was updated`, s: `${c.submitted} submitted · ${c.approved} approved` });
      subs.forEach((s) => {
        const f = `<b>${esc(s.name)}</b>`;
        ev.push({ at: s.at, k: 'up', t: s.kind === 'link' ? `You sent a link: ${f}` : `You uploaded ${f}`, s: s.kind === 'link' ? c.name : `${c.name} · ${fmtSize(s.size || 0)}` });
        if (!s.reviewedAt) return;
        if (s.state === 'approved') ev.push({ at: s.reviewedAt, k: 'ok', t: `${esc(c.brandName || 'The brand')} approved ${f}`, s: c.name });
        else if (s.state === 'changes' || s.state === 'replaced') ev.push({ at: s.reviewedAt, k: 'chg', t: `The team asked for changes on ${f}`, s: s.note || c.name });
      });
    });
    work(a).open.filter(asking).forEach((c) => ev.push({ at: c.request.at, k: 'camp', t: `You asked to join <b>${esc(c.name)}</b>`, s: 'Waiting for the team to answer.' }));
    if (a.mediaKitRequestedAt) ev.push({ at: a.mediaKitRequestedAt, k: 'kit', t: 'You asked the team for a profile', s: a.profile ? 'It is live now.' : 'They will let you know when it is live.' });
    if (a.passwordChangedAt) ev.push({ at: a.passwordChangedAt, k: 'lock', t: 'Your password was changed', s: 'Other devices were signed out.' });
    const start = Date.parse(a.createdAt) || 0;
    const time = (e) => (e.at ? Date.parse(e.at) || 0 : start + 1);
    return ev.sort((x, y) => time(y) - time(x));
  }
  const EV_IC = { start: 'star', ok: 'check', no: 'x', camp: 'flag', prog: 'chart', lock: 'lock', up: 'up', chg: 'edit', kit: 'kit' };
  // e.t is built from escaped parts above
  const evItem = (e) => `<li class="ev ${e.k === 'up' || e.k === 'chg' ? `e-${e.k}` : e.k}"><span class="ev-ic">${icon(EV_IC[e.k])}</span><span class="ev-tx"><span class="ev-t">${e.t}</span>${e.s ? `<small>${esc(e.s)}</small>` : ''}</span>${e.at ? `<time datetime="${esc(e.at)}">${esc(when(e.at))}</time>` : ''}</li>`;

  function pageHead(title, sub) {
    return `<div class="hello pg"><a class="back" href="#overview">${icon('back')}Overview</a><h1 class="disp" tabindex="-1">${esc(title)}</h1><p>${esc(sub)}</p></div>`;
  }

  // ----- Overview -----
  // The profile, next to "Hi, Name": theirs, or a button to ask for one.
  function kitCard(a) {
    if (a.profile) {
      const p = a.profile;
      return `<aside class="mk" id="mk" tabindex="-1" aria-label="Your profile">
        <span class="mk-ph">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(initials(p.name))}</span>
        <span class="mk-tx"><small class="mk-k">Your profile</small><b>${esc(p.name)}</b><small>${esc(p.niche || 'Campus ambassador')}</small></span>
        <a class="btn sm" href="/talents">View<span class="sr"> your profile</span></a>
      </aside>`;
    }
    const asked = Date.parse(a.mediaKitRequestedAt || '') || 0;
    const btn = (label) => `<button class="btn sm" type="button" data-kit>${label}</button>`;
    let body, act = '';
    if (a.status !== 'approved') body = '<b>Your profile</b><small>Once you are approved, you can ask the team to make one.</small>';
    else if (asked) {
      body = `<b>Profile requested</b><small>You asked on ${esc(fmtDate(a.mediaKitRequestedAt))}. The team will let you know when it is live.</small>`;
      if (Date.now() - asked > 7 * DAY) act = btn('Remind the team');
    } else {
      body = '<b>No profile yet</b><small>Brands look at your profile before they book you. The Campus Creators team can make yours.</small>';
      act = btn('Request a profile');
    }
    return `<aside class="mk none" id="mk" tabindex="-1" aria-label="Your profile"><span class="mk-ph">${icon('kit')}</span><div class="mk-tx">${body}${act}</div></aside>`;
  }
  // ----- the creator's pages -----
  let tFilter = 'all', cSearch = '', sFilter = '', sSearch = '';
  const talentRoute = () => {
    const h = location.hash.slice(1), m = /^campaign\/(\d+)$/.exec(h);
    return m ? { v: 'campaign', id: Number(m[1]) } : { v: TPAGES.includes(h) ? h : '', id: 0 };
  };
  const allSubs = (a) => work(a).mine.flatMap((c) => subsOf(c).map((s) => ({ c, s }))).sort((m, n) => String(n.s.at).localeCompare(String(m.s.at)));
  const fixesOf = (a) => allSubs(a).filter(({ s }) => s.state === 'changes');
  const shortDue = (c) => (due(c)[0] || '').split(' · ').pop();
  const SUB_PILL = { submitted: ['waiting', 'In review'], approved: ['approved', 'Approved'], changes: ['changes', 'Changes asked'] };

  // a campaign they're not on: join it, ask to join it, or see where their request stands
  const joinable = (c) => !c.request;
  const asking = (c) => !!c.request && c.request.state === 'pending';
  const openPill = (c) => (asking(c) ? ['waiting', 'Request sent'] : c.request ? ['soft', 'Not selected'] : ['waiting', c.access === 'request' ? 'Request to join' : 'Open to join']);
  // a campaign as a card; mine, or one they're not on yet
  function tCard(c, isOpen) {
    const [dueText, late] = due(c);
    const subs = isOpen ? [] : subsOf(c);
    const fix = subs.filter((s) => s.state === 'changes').length, rev = subs.filter((s) => s.state === 'submitted').length;
    const st = isOpen ? openPill(c)[0] : fix ? 'changes' : rev ? 'waiting' : c.approved ? 'approved' : 'soft';
    const pill = isOpen ? openPill(c)[1] : fix ? `${fix} to fix` : rev ? `${rev} in review` : c.status === 'completed' ? 'Finished' : c.approved ? `${c.approved} approved` : 'Nothing sent yet';
    const meta = [c.platforms.join(' · '), c.deliverables ? plural(c.deliverables, 'deliverable') : ''].filter(Boolean).join(' · ');
    return `<a class="bc ${st}" href="#campaign/${c.id}" data-bc="${c.id}">
      <span class="bc-top">${logoTag(c)}<span class="bc-hd"><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small></span>${isOpen ? '' : `<span class="cp-st ${esc(c.status)}">${esc(TST[c.status] || c.status)}</span>`}</span>
      ${meta ? `<span class="bc-meta">${esc(meta)}</span>` : ''}
      ${dueText ? `<span class="bc-due ${late}">${esc(dueText)}</span>` : ''}
      ${isOpen ? '' : `<span class="tc-nums"><span><b>${c.submitted}</b> submitted</span><span><b>${c.approved}</b> approved</span></span>`}
      <span class="bc-foot"><span class="bc-pill ${st}">${esc(pill)}</span><span class="bc-go">Open${icon('go')}</span></span>
    </a>`;
  }
  const tSeg = (label, n, d, cls) => `<span class="bs ${cls}"><i class="bs-t"><i data-w="${d ? Math.min(100, Math.round(n / d * 100)) + '%' : '0%'}" style="width:0"></i></i><small>${label}</small><b>${n}</b></span>`;

  function overviewView(a) {
    const status = a.status, approved = status === 'approved';
    const { mine } = work(a), open = work(a).open.filter(joinable);
    const live = mine.filter((c) => LIVE.includes(c.status));
    const fixes = fixesOf(a);
    const tot = totals(mine);
    const nextC = live.slice().sort(byDue)[0];
    const submitable = live.some(canUpload);
    let k = welcome ? 'Welcome to Campus Creators' : `Welcome back, ${first(a.name)}`, head, sub, cta = '', strip = '';
    if (!approved) {
      head = status === 'declined' ? 'Not a fit right now' : 'Your application is in review';
      sub = status === 'declined' ? 'Thanks for applying. You are welcome to apply again as your channels grow.' : 'The Campus Creators team looks at your channels and content. We email you as soon as there is news.';
      cta = '<a class="bh-cta" href="#profile">Check your details' + icon('go') + '</a>';
    } else if (fixes.length) {
      head = `${fixes.length} ${fixes.length === 1 ? 'upload needs' : 'uploads need'} changes`;
      sub = 'The team left notes on what to fix. Send a new version and they will look again.';
      const f = fixes[0];
      cta = canUpload(f.c) ? `<button class="bh-cta" type="button" data-up="${f.c.id}" data-replaces="${esc(f.s.id)}">Send a new version${icon('go')}</button>` : '';
      strip = `<div class="bh-strip" role="list" aria-label="Needs changes">${fixes.slice(0, 8).map(({ c, s }) => `<div role="listitem"><button type="button" class="vt" ${canUpload(c) ? `data-up="${c.id}" data-replaces="${esc(s.id)}"` : 'disabled'}>${frame(s)}<b>${esc(s.name)}</b><small>${esc(s.note || c.name)}</small></button></div>`).join('')}</div>`;
    } else if (live.length) {
      head = live.length === 1 ? 'One live campaign' : `${live.length} live campaigns`;
      sub = nextC ? `<b>${esc(nextC.name)}</b> for ${esc(nextC.brandName)}${shortDue(nextC) ? ` · ${esc(shortDue(nextC))}` : ''}. Send your content when it is ready.` : 'Send your content when it is ready.';
      cta = submitable ? `<button class="bh-cta" type="button" data-up="">Submit content${icon('up')}</button>` : '';
      strip = `<div class="bh-strip" role="list" aria-label="Your live campaigns">${live.slice(0, 8).map((c) => `<div role="listitem"><a class="vt" href="#campaign/${c.id}"><span class="vt-frame" style="--h:${hueOf(c.id)}"><span class="vt-play t">${esc(initials(c.brandName))}</span><span class="vt-tag">${esc(shortDue(c) || 'Live')}</span></span><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small></a></div>`).join('')}</div>`;
    } else {
      head = 'No live campaigns right now';
      sub = open.length ? `${plural(open.length, 'campaign')} ${open.length === 1 ? 'is' : 'are'} open to join.` : 'New campaigns show up here as soon as the team puts you on one.';
      cta = open.length ? `<a class="bh-cta" href="#campaigns">See open campaigns${icon('go')}</a>` : '';
    }
    const hero = `<section class="bh bx-in" aria-labelledby="bhH"><span class="bh-glow" aria-hidden="true"></span>
      <div class="bh-row"><div class="bh-tx"><p class="bh-k">${esc(k)}</p><h1 class="disp bh-h" id="bhH" tabindex="-1">${esc(head)}</h1><p class="bh-p">${sub}</p>${approved ? '' : `<span class="badge ${esc(status)}">${esc(BADGE[status] || status)}</span>`}</div>${cta}</div>${strip}</section>`;
    if (!approved) {
      const steps = [
        ['Account created', fmtDate(a.createdAt), 'done'],
        ['Under review', status === 'pending' ? 'The Campus Creators team looks at your channels and content.' : 'Reviewed', status === 'pending' ? 'now' : 'done'],
        [status === 'declined' ? 'Not a fit right now' : 'Approved', status === 'declined' ? 'You are welcome to apply again as your channels grow.' : 'We email you as soon as it happens.', status === 'pending' ? '' : 'done'],
      ];
      return `${hero}<div class="grid2 bgrid"><section class="card bx-in" style="--d:2"><h2>Application</h2><p class="sub">Where things stand.</p>
        <ol class="steps">${steps.map(([t, s2, c], i) => `<li class="${c}"><span class="dot">${c === 'done' ? '✓' : i + 1}</span><span><b>${t}</b><small>${esc(s2)}</small></span></li>`).join('')}</ol></section>
        <section class="card bx-in" style="--d:3"><h2>Your details</h2><p class="sub">The team reviews the channels in your details. Make sure they are right.</p><p class="more"><a class="btn ghost sm" href="#profile">Check your details</a></p></section></div>`;
    }
    const stat = (href, label, n, note, cash) => `<a class="stat bst" href="${href}"><span>${label}</span><b class="disp" data-count="${n}"${cash ? ' data-money' : ''}>${cash ? esc(money(n)) : n}</b><small>${note}</small></a>`;
    const prog = live.slice().sort(byDue).slice(0, 4);
    const progress = `<section class="card bp bx-in" style="--d:3"><div class="bp-hd"><h2>Campaign progress</h2><a href="#campaigns">All campaigns${icon('go')}</a></div>
      ${prog.length ? prog.map((c) => {
        const subs = subsOf(c), rev = subs.filter((s) => s.state === 'submitted').length, fix = subs.filter((s) => s.state === 'changes').length;
        return `<a class="bpi" href="#campaign/${c.id}"><span class="bpi-hd"><b>${esc(c.name)}</b>${due(c)[0] ? `<small class="${due(c)[1]}">${esc(due(c)[0])}</small>` : ''}</span>
          <span class="bsegs">${tSeg('Submitted', c.submitted, c.submitted, 'k1')}${tSeg('In review', rev, c.submitted, 'k3')}${tSeg('Changes asked', fix, c.submitted, 'k5')}${tSeg('Approved', c.approved, c.submitted, 'k4')}</span>
          </a>`;
      }).join('') : '<p class="empty">Your live campaigns show up here with how each one is going.</p>'}</section>`;
    const ev = talentEvents(a).slice(0, 5);
    const recent = `<section class="card ra bx-in" style="--d:4"><div class="bp-hd"><h2>Recent activity</h2><a href="#activity">View all${icon('go')}</a></div>
      <ol class="evs sm">${ev.map(evItem).join('')}</ol></section>`;
    const openSec = open.length ? `<h2 class="cp-sec">Open to join <span>${open.length}</span></h2><div class="bcs">${open.slice(0, 3).map((c) => tCard(c, true)).join('')}</div>${open.length > 3 ? '<p class="more" style="margin-top:14px"><a class="btn ghost sm" href="#campaigns">See all open campaigns</a></p>' : ''}` : '';
    return `${hero}
      <section class="stats s3 bx-in" style="--d:2" aria-label="Your numbers">
        ${stat('#campaigns', 'Live campaigns', live.length, `${plural(mine.length, 'campaign')} in total`)}
        ${stat('#submissions', 'Submitted', tot.sub, tot.sub === 1 ? 'piece of content' : 'pieces of content')}
        ${stat('#submissions', 'Approved', tot.appr, tot.sub ? `${Math.round(tot.appr / tot.sub * 100)}% of what you sent` : 'Nothing sent yet')}
      </section>
      <div class="grid2 bgrid">${progress}${recent}</div>
      ${openSec}
      <div style="margin-top:28px">${kitCard(a)}</div>`;
  }

  // ----- Campaigns: cards with filters; a card opens the campaign -----
  function campFilters(a) {
    const { mine, open } = work(a);
    const n = { all: mine.length + open.length, live: mine.filter((c) => LIVE.includes(c.status)).length, open: open.filter(joinable).length, asked: open.filter(asking).length, done: mine.filter((c) => c.status === 'completed').length };
    const tabs = [['all', 'All', n.all], ['live', 'Live', n.live]];
    if (n.open) tabs.push(['open', 'Open to join', n.open]);
    if (n.asked) tabs.push(['asked', 'Requested', n.asked]);
    tabs.push(['done', 'Completed', n.done]);
    return chips('tf', tabs, tFilter);
  }
  function campGrid(a) {
    const { mine, open } = work(a), q = cSearch.trim().toLowerCase();
    const items = [...mine.map((c) => ({ c, o: false })), ...open.map((c) => ({ c, o: true }))]
      .filter(({ c, o }) => (tFilter === 'all' || (tFilter === 'open' ? o && joinable(c) : tFilter === 'asked' ? o && asking(c) : tFilter === 'live' ? !o && LIVE.includes(c.status) : !o && c.status === 'completed')) && (!q || `${c.name} ${c.brandName} ${c.platforms.join(' ')}`.toLowerCase().includes(q)));
    return items.length ? items.map(({ c, o }) => tCard(c, o)).join('')
      : `<p class="empty bc-none">${q ? 'No campaign matches that search.' : tFilter === 'open' ? 'No campaigns are open to join right now.' : tFilter === 'asked' ? 'You have no requests waiting.' : 'Nothing here yet. When the team puts you on a campaign, it shows up here.'}</p>`;
  }
  function campaignsView(a) {
    const n = work(a).mine.length + work(a).open.length;
    return `${pageHead('Campaigns', 'Open a campaign to read its brief and send your content.')}
      ${n ? `<div class="bc-tools" id="tcTools">${campFilters(a)}${n > 5 ? searchBox('tcFind', cSearch, 'Search campaigns') : ''}</div><div class="bcs" id="tcs">${campGrid(a)}</div>`
        : `<section class="card"><h2>No campaigns yet</h2><p class="sub">${a.status === 'approved' ? 'When the team puts you on a campaign, or one opens for everyone, it shows up here.' : 'Campaigns show up here once your account is approved.'}</p></section>`}`;
  }
  function campaignView(a, id) {
    const { mine, open } = work(a);
    const c = mine.find((x) => x.id === id), o = !c && open.find((x) => x.id === id);
    if (!c && !o) return null;
    return `<a class="cback" href="#campaigns">${icon('back')}All campaigns</a><section class="card one-camp">${c ? talentCamp(c) : openCamp(o)}</section>`;
  }

  // ----- Submissions: everything they sent, with what the team said -----
  function subCard(c, s) {
    const [cls, label] = SUB_PILL[s.state] || ['soft', s.state];
    const href = s.kind === 'link' && /^https?:\/\//i.test(s.link || '') ? s.link : '';
    return `<div class="vc ${cls}" id="up-${esc(s.id)}">${frame(s)}
      <span class="vc-b"><b>${esc(s.name)}</b><small>${esc(c.name)}</small><small>Sent ${esc(when(s.at))}</small>${s.state === 'changes' && s.note ? `<span class="vc-n">${esc(s.note)}</span>` : ''}</span>
      <span class="bc-pill ${cls}">${esc(label)}</span>
      <span class="vc-a">${href ? `<a class="btn ghost sm" href="${esc(href)}" target="_blank" rel="noopener">Open post</a>` : ''}${s.state === 'changes' && canUpload(c) ? upBtn(c, s, 'Send a new version') : ''}${msgBtn(c, s)}</span></div>`;
  }
  function subFilterNow(a) { return sFilter || (fixesOf(a).length ? 'changes' : 'all'); }
  function subItems(a) {
    const q = sSearch.trim().toLowerCase(), f = subFilterNow(a);
    return allSubs(a).filter(({ c, s }) => (f === 'all' || s.state === (f === 'review' ? 'submitted' : f)) && (!q || `${s.name} ${c.name}`.toLowerCase().includes(q)));
  }
  function subGrid(a) {
    const items = subItems(a);
    return items.length ? items.map(({ c, s }) => subCard(c, s)).join('')
      : `<p class="empty bc-none">${sSearch ? 'Nothing matches that search.' : 'Nothing here yet. Content you send shows up here with what the team said.'}</p>`;
  }
  function submissionsView(a) {
    const all = allSubs(a), n = (st) => all.filter(({ s }) => s.state === st).length, f = subFilterNow(a);
    const tabs = [['changes', 'Changes asked', n('changes')], ['review', 'In review', n('submitted')], ['approved', 'Approved', n('approved')], ['all', 'All', all.length]];
    return `${pageHead('Submissions', 'Everything you sent, and what the Campus Creators team said.')}
      <div class="bc-tools" id="tsTools">${chips('tsf', tabs, f)}${searchBox('tsFind', sSearch, 'Search submissions')}${work(a).mine.some(canUpload) ? `<button class="btn sm" type="button" data-up="">${icon('up')}Submit content</button>` : ''}</div>
      <div class="vgrid" id="tsGrid">${subGrid(a)}</div>`;
  }

  function wireOverview() {
    // "Read the brief": open that campaign's brief and take them to it
    main.querySelectorAll('[data-read]').forEach((btn) => btn.addEventListener('click', () => {
      const d = main.querySelector(`details[data-brief="${btn.dataset.read}"]`);
      if (!d) return;
      d.open = true;
      d.closest('.tc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      d.querySelector('summary').focus({ preventScroll: true });
    }));
    main.querySelectorAll('[data-all]').forEach((btn) => btn.addEventListener('click', () => {
      const s = $('#yours'); if (!s) return;
      s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      s.focus({ preventScroll: true });
    }));
    main.querySelectorAll('[data-join]').forEach((btn) => btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const fresh = await api(`/api/talent/campaigns/${btn.dataset.join}/join`, { method: 'POST', body: '{}' });
        const c = fresh.work.mine.find((x) => String(x.id) === btn.dataset.join);
        T = fresh;
        showTalent({ focusId: btn.dataset.join });
        toast(c ? `You joined ${c.name}. The Campus Creators team will be in touch.` : 'Request sent. The team will answer here.');
      } catch (ex) { btn.disabled = false; toast(ex.message); }
    }));
    main.querySelectorAll('[data-unjoin]').forEach((btn) => btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        T = await api(`/api/talent/campaigns/${btn.dataset.unjoin}/join`, { method: 'DELETE' });
        showTalent({ focusId: btn.dataset.unjoin });
        toast('Request cancelled.');
      } catch (ex) { btn.disabled = false; toast(ex.message); }
    }));
  }
  async function requestKit(btn) {
    btn.disabled = true;
    try {
      T = await api('/api/talent/media-kit', { method: 'POST', body: '{}' });
      showTalent({ focusSel: viewOf() ? '#kitFact' : '#mk' });
      toast('Sent. The Campus Creators team will let you know when your profile is live.');
    } catch (ex) { btn.disabled = false; toast(ex.message); }
  }

  // ----- Uploads -----
  // A dialog to send a file for a campaign: from a campaign's "Submit
  // content", a change the team asked for ("Upload a new version"), or the
  // phone tab bar (which asks which campaign when there's more than one).
  let dlg = null, upload = null; // the dialog, and the upload under way
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function sendFile(c, file, replaces, onProgress) {
    const ctl = { stopped: false, xhr: null, stop() { this.stopped = true; if (this.xhr) this.xhr.abort(); } };
    upload = ctl;
    const halt = () => Object.assign(new Error('Stopped'), { stopped: true });
    // one piece, with progress as it goes; resolves { status, data } (status 0: no connection)
    const put = (id, start, blob) => new Promise((resolve) => {
      const x = new XMLHttpRequest();
      ctl.xhr = x;
      x.open('PUT', `${API}/api/talent/uploads/${encodeURIComponent(id)}?start=${start}`);
      x.setRequestHeader('Authorization', `Bearer ${session.token}`);
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(0.99, (start + e.loaded) / file.size)); };
      x.onload = () => { let data = {}; try { data = JSON.parse(x.responseText); } catch (e) { /* not JSON */ } resolve({ status: x.status, data }); };
      x.onerror = () => resolve({ status: 0, data: {} });
      x.onabort = () => resolve({ status: -1, data: {} });
      x.send(blob);
    });
    return (async () => {
      const s = await api(`/api/talent/campaigns/${c.id}/uploads`, { method: 'POST', body: JSON.stringify({ name: file.name, size: file.size, type: file.type, replaces }) });
      let next = 0, tries = 0;
      for (;;) {
        if (ctl.stopped) throw halt();
        const r = await put(s.id, next, file.slice(next, Math.min(next + s.chunk, file.size)));
        if (ctl.stopped || r.status === -1) throw halt();
        if (r.status === 200) {
          tries = 0;
          if (r.data.done) return r.data.account;
          next = r.data.next; onProgress(Math.min(0.99, next / file.size));
          continue;
        }
        if (r.status === 401) { clearSession(); location.replace(`/signin/${session.kind}`); throw halt(); }
        // out of step (409) or a hiccup on the way: carry on from where the server says
        if ((r.status === 409 || r.status === 0 || r.status === 502 || r.status === 503 || r.status === 504) && tries < 6) {
          tries++;
          if (Number.isInteger(r.data.next)) next = r.data.next;
          if (r.status !== 409) await wait(Math.min(1000 * 2 ** (tries - 1), 15000));
          continue;
        }
        throw new Error(r.status !== 409 && r.data.error ? r.data.error : 'The upload stopped. Check your connection and try again.');
      }
    })().finally(() => { if (upload === ctl) upload = null; });
  }
  function openUpload(campId, replaces) {
    const live = work(T).mine.filter(canUpload);
    const c = campId ? live.find((x) => String(x.id) === String(campId)) : live.length === 1 ? live[0] : null;
    if (campId ? !c : !live.length) return toast('This campaign is not taking content right now.');
    const old = replaces && c ? subsOf(c).find((s) => s.id === replaces && s.state === 'changes') : null;
    const max = T.uploads ? T.uploads.maxBytes : 0;
    const canFile = !!T.uploads;
    const hint = !canFile ? '' : T.uploads.where === 'drive' ? `Up to ${fmtSize(max)}. It goes to the Campus Creators team in Google Drive.` : `Up to ${fmtSize(max)}, like an MP4 or MOV. It goes straight to the Campus Creators team.`;
    let mode = canFile ? 'file' : 'link';
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'updlg';
      dlg.setAttribute('aria-labelledby', 'upH');
      document.body.appendChild(dlg);
      // Esc while a file is going up: keep the dialog (Cancel asks first)
      dlg.addEventListener('cancel', (e) => { if (upload) e.preventDefault(); });
      dlg.addEventListener('close', () => { if (upload) upload.stop(); });
    }
    dlg.innerHTML = `<form id="upForm" novalidate>
      <div class="up-hd"><h2 id="upH">${old ? 'Send a new version' : 'Submit content'}</h2><button class="x" type="button" data-x aria-label="Close">${icon('x')}</button></div>
      ${c ? `<div class="up-c">${logoTag(c)}<span><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small></span></div>`
        : `<div class="f"><label for="upCamp">Campaign</label><select id="upCamp">${live.map((x) => `<option value="${x.id}">${esc(x.name)} · ${esc(x.brandName)}</option>`).join('')}</select></div>`}
      ${old ? `<div class="up-old"><b>This replaces ${esc(old.name)}</b>${old.note ? `<p>The team asked: ${esc(old.note)}</p>` : ''}</div>` : ''}
      ${canFile ? `<div class="seg" role="tablist" aria-label="How to send it"><button type="button" role="tab" id="mFile" aria-selected="true">${icon('up')}Upload a file</button><button type="button" role="tab" id="mLink" aria-selected="false">${icon('link')}Paste a link</button></div>` : ''}
      <div id="pLink"${canFile ? ' hidden' : ''}>
        <div class="f"><label for="upUrl">Link to your post or video</label><input id="upUrl" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://www.tiktok.com/@you/video/…"></div>
        <div class="f"><label for="upNote">Note for the team <small>(optional)</small></label><textarea id="upNote" rows="2" maxlength="500" placeholder="Anything they should know?"></textarea></div>
        <p class="up-help">Your TikTok or Instagram post, or a video in Google Drive, Dropbox or WeTransfer. If it is private, set it so anyone with the link can view.</p>
      </div>
      <label class="drop" id="upDrop"${canFile ? '' : ' hidden'}>${icon('up')}<b id="upPick">Choose a video, photo or PDF</b><small id="upInfo">${esc(hint)}</small><input class="sr" id="upFile" type="file" accept="video/*,image/*,.pdf,application/pdf"></label>
      <div class="up-pr" id="upPr" hidden><div class="cp-tr" id="upTr" role="progressbar" aria-label="Upload progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="upBar"></i></div><p id="upPct"></p></div>
      <div class="alert bad" id="upErr" role="alert"></div>
      <div class="cp-acts"><button class="btn" type="submit" id="upGo">${icon(canFile ? 'up' : 'link')}<span id="upGoT">${canFile ? 'Upload' : 'Send link'}</span></button><button class="btn ghost" type="button" data-x>Cancel</button></div>
    </form>`;
    const q = (s) => dlg.querySelector(s);
    const form = q('#upForm'), input = q('#upFile'), drop = q('#upDrop'), err = q('#upErr'), go = q('#upGo');
    const fail = (msg) => { err.textContent = msg; err.classList.add('on'); };
    q('#upUrl').addEventListener('input', () => err.classList.remove('on'));
    const setMode = (m) => {
      mode = m; err.classList.remove('on');
      if (!canFile) return;
      q('#mFile').setAttribute('aria-selected', String(m === 'file')); q('#mLink').setAttribute('aria-selected', String(m === 'link'));
      drop.hidden = m !== 'file'; q('#pLink').hidden = m !== 'link';
      q('#upGoT').textContent = m === 'file' ? 'Upload' : 'Send link';
    };
    if (canFile) { q('#mFile').addEventListener('click', () => setMode('file')); q('#mLink').addEventListener('click', () => { setMode('link'); q('#upUrl').focus(); }); }
    const picked = () => {
      const f = input.files[0];
      err.classList.remove('on');
      drop.classList.toggle('has', !!f);
      q('#upPick').textContent = f ? f.name : 'Choose a video, photo or PDF';
      q('#upInfo').textContent = f ? `${fmtSize(f.size)} · Choose again to change it` : hint;
      if (f && f.size > max) fail(`That file is ${fmtSize(f.size)}. The most you can upload at once is ${fmtSize(max)}.`);
    };
    input.addEventListener('change', picked);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault(); drop.classList.remove('over');
      if (upload || !e.dataTransfer.files.length) return;
      input.files = e.dataTransfer.files; picked();
    });
    dlg.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => {
      if (upload && !confirm('Stop this upload? You can start it again later.')) return;
      dlg.close();
    }));
    async function sendLink() {
      const url = q('#upUrl').value.trim();
      if (!url) { fail('Paste the link to your post or video.'); q('#upUrl').focus(); return; }
      const camp = c || live.find((x) => String(x.id) === q('#upCamp').value);
      go.disabled = true;
      try {
        const r = await api(`/api/talent/campaigns/${camp.id}/links`, { method: 'POST', body: JSON.stringify({ url, note: q('#upNote').value.trim(), replaces: old ? old.id : null }) });
        T = r.account;
        dlg.close();
        showTalent({ focusId: camp.id });
        toast(old ? 'New version sent. The Campus Creators team will review it.' : 'Sent. The Campus Creators team will review it.');
      } catch (ex) { go.disabled = false; fail(ex.message); q('#upUrl').focus(); }
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (upload) return;
      err.classList.remove('on');
      if (mode === 'link') return sendLink();
      const f = input.files[0];
      if (!f) { fail('Choose a file first.'); input.focus(); return; }
      if (f.size > max) { fail(`That file is ${fmtSize(f.size)}. The most you can upload at once is ${fmtSize(max)}.`); return; }
      const camp = c || live.find((x) => String(x.id) === q('#upCamp').value);
      const lock = (on) => {
        go.disabled = on; input.disabled = on; drop.classList.toggle('off', on);
        if (q('#upCamp')) q('#upCamp').disabled = on;
        q('#upPr').hidden = !on;
        dlg.querySelector('.cp-acts [data-x]').textContent = on ? 'Stop upload' : 'Cancel';
      };
      const bar = q('#upBar'), tr = q('#upTr'), pct = q('#upPct');
      const show = (p) => {
        const n = Math.floor(p * 100);
        bar.style.width = `${n}%`; tr.setAttribute('aria-valuenow', String(n));
        pct.textContent = `Uploading… ${n}% · ${fmtSize(Math.round(f.size * p))} of ${fmtSize(f.size)}. Keep this page open.`;
      };
      lock(true); show(0);
      try {
        const account = await sendFile(camp, f, old ? old.id : null, show);
        T = account;
        dlg.close();
        showTalent({ focusId: camp.id });
        toast(old ? 'New version sent. The Campus Creators team will review it.' : 'Uploaded. The Campus Creators team will review it.');
      } catch (ex) {
        if (ex.stopped) return;
        lock(false); fail(ex.message);
      }
    });
    dlg.showModal();
    (c ? (canFile ? input : q('#upUrl')) : q('#upCamp')).focus();
  }
  // leaving while a file is going up: ask first
  window.addEventListener('beforeunload', (e) => { if (upload) { e.preventDefault(); e.returnValue = ''; } });

  // ----- Profile -----
  function profileView(a) {
    const kit = a.profile ? `<a href="/talents">View it</a>`
      : a.mediaKitRequestedAt ? `Requested ${esc(fmtDate(a.mediaKitRequestedAt))}`
      : a.status === 'approved' ? '<button class="btn ghost sm" type="button" data-kit>Request one</button>' : 'Once you are approved';
    return `${pageHead('Profile', 'Your details, password and account.')}
      <div class="grid2">
        <div>
          <section class="card">
            <h2>Your details</h2>
            <p class="sub">What the Campus Creators team and brands know you by.</p>
            <form id="profileForm" novalidate>
              <div class="alert bad" id="profErr" role="alert"></div>
              <div class="f"><label for="pEmail">Email</label><input id="pEmail" value="${esc(a.email)}" readonly aria-describedby="pEmailHint"><div class="hint" id="pEmailHint">You sign in with this email. To change it, ask the Campus Creators team.</div></div>
              <div class="f"><label for="pName">Full name</label><input id="pName" value="${esc(a.name)}" autocomplete="name" maxlength="120"></div>
              <div class="row2">
                <div class="f"><label for="pPlatform">Main platform</label><select id="pPlatform">${PLATFORMS.map((p) => `<option ${p === a.platform ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
                <div class="f"><label for="pHandle">Handle or profile link</label><input id="pHandle" value="${esc(a.handle)}" maxlength="200" autocapitalize="none" spellcheck="false"></div>
              </div>
              <div class="f"><label for="pNiche">Niche</label><input id="pNiche" value="${esc(a.niche)}" maxlength="80"></div>
              <button class="btn" type="submit">Save details</button>
            </form>
          </section>
        </div>
        <div>
          ${pwCard(a.passwordChangedAt)}
          <section class="card">
            <h2>Account</h2>
            <dl class="facts">
              <div><dt>Status</dt><dd><span class="badge ${esc(a.status)}">${esc(BADGE[a.status] || a.status)}</span></dd></div>
              <div><dt>Member since</dt><dd>${esc(fmtDate(a.createdAt))}</dd></div>
              <div><dt>Profile</dt><dd id="kitFact" tabindex="-1">${kit}</dd></div>
            </dl>
            <p class="more"><button class="btn ghost sm" type="button" data-signout>${icon('out')}Sign out</button></p>
          </section>
        </div>
      </div>`;
  }
  function wireProfile() {
    $('#profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#profErr'); err.classList.remove('on');
      const b = e.target.querySelector('[type=submit]'); b.disabled = true;
      try {
        T = await api('/api/talent/me', { method: 'POST', body: JSON.stringify({ name: $('#pName').value, platform: $('#pPlatform').value, handle: $('#pHandle').value, niche: $('#pNiche').value }) });
        setHeaderName(T.name); toast('Details saved');
      } catch (ex) { err.textContent = ex.message; err.classList.add('on'); }
      b.disabled = false;
    });
    wirePw((at) => { T.passwordChangedAt = at; });
    main.querySelector('[data-signout]').addEventListener('click', signOut);
  }

  // ----- Activity -----
  function activityView(a) {
    return `${pageHead('Activity', 'What happened on your account, newest first.')}
      <section class="card ev-card"><ol class="evs">${talentEvents(a).map(evItem).join('')}</ol></section>`;
  }

  // ----- Summary -----
  function summaryView(a) {
    const { mine } = work(a);
    const live = mine.filter((c) => LIVE.includes(c.status));
    const done = mine.filter((c) => c.status === 'completed').length;
    const tot = totals(mine);
    const brands = new Map();
    const brand = (name, logo) => {
      const k = String(name || '').trim().toLowerCase();
      if (!k) return null;
      if (!brands.has(k)) brands.set(k, { name, logo: '', camps: 0, reports: 0 });
      const b = brands.get(k); if (!b.logo && logo) b.logo = logo;
      return b;
    };
    mine.forEach((c) => { const b = brand(c.brandName, c.brandLogo); if (b) b.camps++; });
    a.campaigns.forEach((r) => { const b = brand(r.brandName, ''); if (b) b.reports++; });
    return `${pageHead('Summary', 'Your work with Campus Creators so far.')}
      <div class="stats s3">
        ${tile('Campaigns', mine.length, `${live.length} live · ${done} done`)}
        ${tile('Submitted', tot.sub, tot.sub === 1 ? 'piece of content' : 'pieces of content')}
        ${tile('Approved', tot.appr, tot.sub ? `${Math.round(tot.appr / tot.sub * 100)}% of what you submitted` : 'Nothing submitted yet')}
      </div>
      <div class="grid2">
        <div><section class="card">
          <h2>By campaign</h2>
          <p class="sub">Counts come from the Campus Creators team’s reviews.</p>
          ${mine.length ? `<div class="srows">${mine.map((c) => {
            const [d, late] = due(c);
            return `<div class="srow">
              <span class="srow-c">${logoTag(c)}<span><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small>${d ? `<small class="${late}">${esc(d.replace(/^Due /, ''))}</small>` : ''}</span></span>
              <span class="cp-st ${esc(c.status)}">${esc(TST[c.status] || c.status)}</span>
              <span class="nums">
                <span class="num"><b>${c.submitted}</b><small>submitted</small></span>
                <span class="num"><b>${c.approved}</b><small>approved</small></span>
              </span>
            </div>`;
          }).join('')}</div>` : `<p class="empty">${a.status === 'approved' ? 'Your numbers fill in once you are on a campaign.' : 'Your numbers fill in once you are approved and on a campaign.'}</p>`}
        </section></div>
        <div><section class="card">
          <h2>Brands</h2>
          <p class="sub">Who you have worked with through Campus Creators.</p>
          ${brands.size ? `<div class="list">${[...brands.values()].map((b) => `<div class="it brand-it"><span class="srow-c">${logoTag({ brandName: b.name, brandLogo: b.logo })}<b>${esc(b.name)}</b></span><small>${esc([b.camps ? plural(b.camps, 'campaign') : '', b.reports ? plural(b.reports, 'report') : ''].filter(Boolean).join(' · '))}</small></div>`).join('')}</div>` : '<p class="empty">No brands yet.</p>'}
        </section></div>
      </div>`;
  }

  // the top navigation on wide screens, and the tab bar on phones
  function talentNav(v) {
    const fixN = fixesOf(T).length, canSend = work(T).mine.some(canUpload);
    const bar = $('.bar .in');
    let nav = $('#topnav');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'topnav'; nav.className = 'topnav'; nav.setAttribute('aria-label', 'Sections');
      bar.insertBefore(nav, $('#who'));
    }
    const item = (href, view, label, badge) => `<a href="${href}" data-view="${view}"${view === v ? ' aria-current="page"' : ''}>${label}${badge ? `<i class="nb" aria-label="${badge} need changes">${badge}</i>` : ''}</a>`;
    nav.innerHTML = `${item('#overview', '', 'Overview')}${item('#campaigns', 'campaigns', 'Campaigns')}${item('#submissions', 'submissions', 'Submissions', fixN)}`;
    let cta = $('#hdCta');
    if (!cta) { cta = document.createElement('button'); cta.id = 'hdCta'; cta.type = 'button'; cta.className = 'hd-cta'; cta.addEventListener('click', () => openUpload(null, null)); bar.insertBefore(cta, $('#who')); }
    cta.hidden = !canSend; cta.innerHTML = `${icon('up')}<span>Submit content</span>`;
    let tabs = $('#tabs');
    if (!tabs) {
      tabs = document.createElement('nav');
      tabs.id = 'tabs'; tabs.className = 'tabs'; tabs.setAttribute('aria-label', 'Your account');
      document.body.appendChild(tabs);
      document.body.classList.add('has-tabs');
    }
    const tab = (href, view, ic, label, badge) => `<a href="${href}" data-view="${view}"${view === v ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${badge ? `<i class="tb" aria-label="${badge} need changes">${badge}</i>` : ''}</a>`;
    const mid = canSend ? `<button class="tab-up" type="button" data-up-any>${icon('up')}<span>Submit</span></button>` : '';
    tabs.innerHTML = `${tab('#overview', '', 'home', 'Home')}${tab('#campaigns', 'campaigns', 'flag', 'Campaigns')}${mid}${tab('#submissions', 'submissions', 'pulse', 'Submissions', fixN)}${tab('#profile', 'profile', 'user', 'Profile')}`;
    [nav, tabs].forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('[data-up-any]')) { openUpload(null, null); return; }
        const x = e.target.closest('a[href^="#"]');
        if (x && (x.hash === location.hash || (!location.hash && x.dataset.view === ''))) { e.preventDefault(); pageTop(); }
      };
    });
  }

  function showTalent(opts = {}) {
    const { v, id } = talentRoute();
    const detail = v === 'campaign' ? campaignView(T, id) : null;
    const page = v === 'campaign' && !detail ? '' : v;
    const navV = page === 'campaign' ? 'campaigns' : page;
    markView(navV);
    talentNav(navV);
    const named = page === 'campaign' ? [...work(T).mine, ...work(T).open].find((x) => x.id === id) : null;
    document.title = `${named ? named.name : page ? TLABEL[page] : 'Your account'} | Campus Creators`;
    const views = { campaigns: campaignsView, submissions: submissionsView, summary: summaryView, activity: activityView, profile: profileView };
    main.innerHTML = page === 'campaign' ? detail : (views[page] || overviewView)(T);
    const play = !!(opts.moved || opts.first);
    main.classList.toggle('enter', play);
    animateIn(main, play);
    if (page === 'profile') wireProfile();
    else wireTalent(T);
    if (!page && welcome) { welcome = false; history.replaceState(null, '', '/account'); }
    if (opts.moved) pageTop();
    if (opts.focusId) { const el = document.getElementById(`tc-${opts.focusId}`) || document.getElementById(`oc-${opts.focusId}`); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); } }
    if (opts.focusSel) { const el = main.querySelector(opts.focusSel); if (el) el.focus(); }
  }
  // filters and search re-draw only the cards
  function wireTalent(a) {
    wireOverview();
    const hook = (toolsId, attr, setter, draw, inputId, inputSetter) => {
      const tools = main.querySelector(toolsId); if (!tools) return;
      tools.addEventListener('click', (e) => {
        const f = e.target.closest(`[data-${attr}]`); if (!f) return;
        setter(f.dataset[attr]);
        tools.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === f)));
        draw();
      });
      const find = main.querySelector(inputId);
      if (find) find.addEventListener('input', () => { inputSetter(find.value); draw(); });
    };
    hook('#tcTools', 'tf', (k) => { tFilter = k; }, () => { main.querySelector('#tcs').innerHTML = campGrid(a); }, '#tcFind', (v) => { cSearch = v; });
    hook('#tsTools', 'tsf', (k) => { sFilter = k; }, () => { main.querySelector('#tsGrid').innerHTML = subGrid(a); }, '#tsFind', (v) => { sSearch = v; });
  }
  // a submission's conversation, in a dialog
  let tdlg = null;
  function openThread(campId, sid) {
    const c = work(T).mine.find((x) => String(x.id) === String(campId));
    const s = c && (c.submissions || []).find((x) => x.id === sid);
    if (!s) return;
    if (!tdlg) {
      tdlg = document.createElement('dialog');
      tdlg.className = 'updlg ctdlg';
      tdlg.setAttribute('aria-labelledby', 'thH');
      document.body.appendChild(tdlg);
      tdlg.addEventListener('close', () => { tdlg.innerHTML = ''; });
    }
    const [cls, label] = SUB_PILL[s.state] || ['soft', s.state];
    const href = s.kind === 'link' && /^https?:\/\//i.test(s.link || '') ? s.link : '';
    tdlg.innerHTML = `<div class="up-hd"><h2 id="thH">${esc(s.name)}</h2><button class="x" type="button" data-x aria-label="Close">${icon('x')}</button></div>
      <p class="up-help">${esc(c.name)} · <span class="bc-pill ${cls}">${esc(label)}</span></p>
      ${s.state === 'changes' && s.note ? `<p class="cp-note"><b>What to change:</b> ${esc(s.note)}</p>` : ''}
      <div class="cp-acts">${href ? `<a class="btn ghost sm" href="${esc(href)}" target="_blank" rel="noopener">Open post</a>` : ''}${s.state === 'changes' && canUpload(c) ? upBtn(c, s, 'Send a new version') : ''}</div>
      ${threadBox(s.thread || [], 'talent')}`;
    tdlg.querySelector('[data-x]').addEventListener('click', () => tdlg.close());
    const up = tdlg.querySelector('[data-up]');
    if (up) up.addEventListener('click', () => { tdlg.close(); openUpload(up.dataset.up, up.dataset.replaces || null); });
    wireThread(tdlg, {
      list: s.thread || [], url: `/api/talent/campaigns/${c.id}/submissions/${encodeURIComponent(s.id)}/messages`, me: 'talent',
      onSent: (list) => {
        s.thread = list;
        main.querySelectorAll(`[data-thread="${CSS.escape(s.id)}"] span`).forEach((el) => { el.textContent = `Messages (${list.length})`; });
      },
    });
    if (!tdlg.open) tdlg.showModal();
  }

  // Keeps the page current: every 20 seconds it picks up what changed (a reply,
  // a decision) without a reload. It waits while a dialog is open (that one
  // checks on its own), or while they are typing.
  function keepFresh(kind) {
    const get = () => (kind === 'talent' ? T : B);
    const count = (a) => (kind === 'talent'
      ? (a.work.mine || []).reduce((n, c) => n + (c.submissions || []).reduce((m, s) => m + (s.thread || []).length, 0), 0)
      : (a.campaigns || []).reduce((n, c) => n + (c.content || []).reduce((m, x) => m + (x.thread || []).length, 0), 0));
    const sigOf = (a) => JSON.stringify(kind === 'talent' ? a.work : a.campaigns);
    let sig = sigOf(get());
    setInterval(async () => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      const ae = document.activeElement;
      if ((ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) || [...main.querySelectorAll('textarea')].some((t) => t.value.trim())) return;
      try {
        const fresh = await api(kind === 'talent' ? '/api/talent/me' : '/api/brand/me');
        const s = sigOf(fresh);
        if (s === sig) return;
        sig = s;
        const grew = count(fresh) > count(get());
        const y = window.scrollY;
        if (kind === 'talent') { T = fresh; showTalent({}); } else { B = fresh; showBrand({}); }
        window.scrollTo(0, y);
        if (grew) toast('You have a new message.');
      } catch (ex) { /* try again next time */ }
    }, 20000);
  }

  function startTalent(a) {
    T = a;
    header(a.name, a.email, TALENT_MENU);
    // buttons on any talent page: send content, ask for a profile
    main.addEventListener('click', (e) => {
      const up = e.target.closest('[data-up]');
      if (up && !up.disabled) { openUpload(up.dataset.up, up.dataset.replaces || null); return; }
      const kit = e.target.closest('[data-kit]');
      if (kit && !kit.disabled) { requestKit(kit); return; }
      const th = e.target.closest('[data-thread]');
      if (th) openThread(th.dataset.c, th.dataset.thread);
    });
    showTalent({ first: true });
    window.addEventListener('hashchange', () => showTalent({ moved: true }));
    keepFresh('talent');
  }

  /* ---------------- BRAND ----------------
     The campaigns the Campus Creators team shared with this login (staff tick them
     in the Campaign Workspace): the plan, who's on it and how far along it
     is. The brand approves each one or asks for changes, and opens the
     brand report linked to it. Reports shared directly are listed after. */
  const CST = { draft: 'Draft', active: 'Active', review: 'In review', wrapping: 'Wrapping up', completed: 'Completed' };
  const lastReview = (c) => (c.reviews.length ? c.reviews[c.reviews.length - 1] : null);
  const needsReview = (c) => c.status !== 'completed' && !lastReview(c);
  const bar = (label, n, y, cls) => `<div class="cp-pb"><span>${label}: <b>${y ? `${n} of ${y}` : n}</b></span><div class="cp-tr"><i class="${cls}" style="width:${y ? Math.min(100, Math.round(n / y * 100)) : 0}%"></i></div></div>`;

  function reviewBox(c) {
    const r = lastReview(c);
    const open = c.status !== 'completed';
    const who = (x) => (x.mine ? 'You' : esc(x.by));
    const ask = `<form class="cp-ask" data-id="${c.id}" hidden novalidate>
        <div class="f"><label for="note-${c.id}">What should change?</label><textarea id="note-${c.id}" rows="4" maxlength="1000" placeholder="For example: swap the second requirement, or move the deadline a week."></textarea></div>
        <div class="alert bad" role="alert"></div>
        <div class="cp-acts"><button class="btn sm" type="submit">Send to Campus Creators</button><button class="btn ghost sm" type="button" data-cancel>Cancel</button></div>
      </form>`;
    if (!r) {
      if (!open) return '';
      return `<div class="cp-rv" id="rv-${c.id}" tabindex="-1"><b>Does this plan look right?</b><p>Approve it, or tell the Campus Creators team what to change.</p>
        <div class="cp-acts"><button class="btn sm" type="button" data-approve="${c.id}">Approve</button><button class="btn ghost sm" type="button" data-ask="${c.id}">Ask for changes</button></div>${ask}</div>`;
    }
    const when = esc(fmtDate(r.at));
    if (r.state === 'approved') {
      return `<div class="cp-rv ok" id="rv-${c.id}" tabindex="-1"><b>✓ ${who(r)} approved this plan</b><small>${when}</small>${r.note ? `<p class="cp-note">${esc(r.note)}</p>` : ''}
        ${open ? `<div class="cp-acts"><button class="btn ghost sm" type="button" data-ask="${c.id}">Ask for changes</button></div>${ask}` : ''}</div>`;
    }
    return `<div class="cp-rv warn" id="rv-${c.id}" tabindex="-1"><b>${who(r)} asked for changes</b><small>${when}</small><p class="cp-note">${esc(r.note)}</p>
      ${open ? `<p>The Campus Creators team will update the plan. Approve it once it looks right.</p>
      <div class="cp-acts"><button class="btn sm" type="button" data-approve="${c.id}">Approve now</button><button class="btn ghost sm" type="button" data-ask="${c.id}">Add another note</button></div>${ask}` : ''}</div>`;
  }

  // Content the Campus Creators team sent this brand to approve (stage 2), newest first.
  const CTST = { awaiting: ['Waiting for you', 'b'], approved: ['Approved', 'g'], changes: ['Changes asked', 'a'] };
  function contentBox(c) {
    const items = c.content || [];
    if (!items.length) return '';
    const wait = items.filter((x) => x.status === 'awaiting').length;
    return `<div class="cp-ct" id="ct-${c.id}" tabindex="-1"><h4>Content to review${wait ? ` <span class="cp-wait">${wait} waiting</span>` : ''}</h4>
      <ul class="cts">${items.map((x) => `<li class="ct">
        <span class="up-ic">${icon(x.kind === 'link' ? 'link' : 'file')}</span>
        <span class="up-tx"><b>${esc(x.name)}</b><small>${esc([`from ${x.by || 'a creator'}`, `sent ${when(x.sentAt)}`].join(' · '))}</small>
          ${x.status !== 'awaiting' ? `<small>${x.mine ? 'You' : esc(x.decidedBy || 'The team')} ${x.status === 'approved' ? 'approved it' : 'asked for changes'}${x.note ? `: “${esc(x.note)}”` : ''}</small>` : ''}</span>
        <span class="up-st ${x.status === 'awaiting' ? 'submitted' : esc(x.status)}">${esc(CTST[x.status] ? CTST[x.status][0] : x.status)}</span>
        <div class="up-fix"><button class="btn sm" type="button" data-cview="${c.id}" data-s="${esc(x.id)}">${x.status === 'awaiting' ? 'Watch and review' : 'Watch again'}</button></div>
      </li>`).join('')}</ul></div>`;
  }

  function campCard(c) {
    const t = c.creators.reduce((x, y) => ({ s: x.s + y.submitted, a: x.a + y.approved }), { s: 0, a: 0 });
    const [dueText, late] = due(c);
    const meta = [c.platforms.join(' · '), c.deliverables ? plural(c.deliverables, 'deliverable') : ''].filter(Boolean).join(' · ');
    const plan = `
      ${c.brief ? `<h4>Brief</h4><p class="cp-brief">${esc(c.brief)}</p>` : ''}
      ${c.requirements.length ? `<h4>Review checklist</h4><ul class="cp-check">${c.requirements.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <h4>Creators</h4>
      ${c.creators.length ? `<table class="cp-crs"><thead><tr><th>Creator</th><th>Submitted</th><th>Approved</th></tr></thead><tbody>${c.creators.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.submitted}</td><td>${x.approved}</td></tr>`).join('')}</tbody></table>` : '<p class="empty" style="margin-top:4px">The team is still choosing creators.</p>'}
      ${c.approver ? `<p class="cp-small">Client approver: ${esc(c.approver)}</p>` : ''}`;
    return `<article class="cp" id="cp-${c.id}" data-camp="${c.id}" tabindex="-1">
      <div class="cp-top">
        <span class="logo" aria-hidden="true">${c.brandLogo ? `<img src="${esc(c.brandLogo)}" alt="">` : esc(initials(c.brandName))}</span>
        <div class="cp-hd"><h3>${esc(c.name)}</h3>${meta ? `<p class="meta">${esc(meta)}</p>` : ''}${dueText ? `<p class="cp-due ${late}">${esc(dueText)}</p>` : ''}</div>
        <span class="cp-st ${esc(c.status)}">${esc(CST[c.status] || c.status)}</span>
      </div>
      ${reviewBox(c)}
      ${contentBox(c)}
      <div class="cp-prog">${bar('Submitted', t.s, c.deliverables, '')}${bar('Approved', t.a, c.deliverables, 'g')}</div>
      <details class="cp-more" open><summary>The plan: brief, checklist and creators</summary><div class="cp-plan">${plan}</div></details>
      ${c.report ? `<div class="cp-foot"><button class="btn ghost sm" type="button" data-open="${esc(c.report.id)}" data-camp-report="${c.id}">Open the report</button></div>` : ''}
    </article>`;
  }

  async function openReport(r) {
    if (!r || !r.slug) return toast('This report is not ready yet.');
    // report.js remembers an unlocked passcode under this exact key for
    // the tab's session, so saving it here opens the report straight
    // past its passcode screen. Same tab on purpose: sessionStorage is
    // per tab.
    try { await fetch('/api/report/' + encodeURIComponent(r.slug) + '/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode: r.passcode }) }); } catch (e) { /* they'll see the passcode screen instead */ }
    location.assign(`/report/${encodeURIComponent(r.slug)}`);
  }

  // ----- the brand's account -----
  // Overview (hero, numbers, campaign progress, recent activity), Review
  // content (everything the team sent, with filters), Campaigns (cards and
  // one campaign), Approved deliverables. Summary, Activity and Profile
  // open from the avatar menu.
  const BRAND_MENU = [
    { label: 'Overview', icon: 'home', href: '#overview', view: '' },
    { label: 'Review content', icon: 'check', href: '#review', view: 'review' },
    { label: 'Campaigns', icon: 'flag', href: '#campaigns', view: 'campaigns' },
    { label: 'Approved deliverables', icon: 'ok2', href: '#approved', view: 'approved' },
    { label: 'Summary', icon: 'chart', href: '#summary', view: 'summary' },
    { label: 'Activity', icon: 'pulse', href: '#activity', view: 'activity' },
    { label: 'Profile', icon: 'user', href: '#profile', view: 'profile' },
  ];
  const BPAGES = ['review', 'campaigns', 'approved', 'summary', 'activity', 'profile'];
  let B = null; // the signed-in brand, as /api/brand/me returned it
  let jumpTo = '';
  const brandRoute = () => {
    const h = location.hash.slice(1), m = /^campaign\/(\d+)$/.exec(h);
    return m ? { v: 'campaign', id: Number(m[1]) } : { v: BPAGES.includes(h) ? h : '', id: 0 };
  };
  const allContent = (a) => a.campaigns.flatMap((c) => (c.content || []).map((x) => ({ c, x })));
  const waitingContent = (a) => allContent(a).filter(({ x }) => x.status === 'awaiting');
  const waitingCount = (a) => a.campaigns.filter(needsReview).length + waitingContent(a).length;
  function jump(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  }

  // where a campaign sits for the brand, so the filters never overlap:
  // waiting (something needs their answer), changes (they asked, the team
  // is on it), approved (plan approved, nothing waiting, or finished)
  const waitOf = (c) => (needsReview(c) ? 1 : 0) + (c.content || []).filter((x) => x.status === 'awaiting').length;
  const stateOf = (c) => (waitOf(c) ? 'waiting' : (lastReview(c) || {}).state === 'changes' && c.status !== 'completed' ? 'changes' : 'approved');
  const STATE_LB = { waiting: 'Waiting for you', changes: 'Changes asked', approved: 'Approved' };
  let bFilter = 'all', bSearch = '', rFilter = '', rSearch = '', aSearch = '', aCamp = 'all';

  // numbers that count up the first time a page shows (not on every redraw)
  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function animateIn(root, play) {
    root.querySelectorAll('[data-count]').forEach((el) => {
      const n = Number(el.dataset.count), cash = el.dataset.money !== undefined;
      const show = (v) => (cash ? money(v) : String(Math.round(v)));
      if (!play || calm() || n < 2) { el.textContent = show(n); return; }
      const t0 = performance.now();
      el.textContent = show(0);
      const step = (t) => { const k = Math.min(1, (t - t0) / 700); el.textContent = show(k < 1 ? n * (1 - Math.pow(1 - k, 3)) : n); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    root.querySelectorAll('[data-w]').forEach((el) => {
      if (!play || calm()) { el.style.width = el.dataset.w; return; }
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.width = el.dataset.w; }));
    });
  }

  // a stand-in picture for a piece of content: a colour from its id, a play
  // button for files, a link mark for posts, and what kind of file it is
  const hueOf = (id) => [...String(id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  function kindOf(x) {
    if (x.kind === 'link') { let host = 'Link'; try { host = new URL(x.link).hostname.replace(/^www\./, ''); } catch (e) { /* keep "Link" */ } return host; }
    const ext = (String(x.name).match(/\.([A-Za-z0-9]{2,5})$/) || [, ''])[1].toUpperCase();
    return [ext, x.size ? fmtSize(x.size) : ''].filter(Boolean).join(' · ') || 'File';
  }
  const frame = (x) => `<span class="vt-frame" style="--h:${hueOf(x.id)}"><span class="vt-play">${icon(x.kind === 'link' ? 'link' : 'play')}</span><span class="vt-tag">${esc(kindOf(x))}</span></span>`;
  function vTile(c, x) {
    return `<button type="button" class="vt" data-cview="${c.id}" data-s="${esc(x.id)}">${frame(x)}<b>${esc(x.name)}</b><small>${esc(`${x.by || 'A creator'} · ${c.name}`)}</small></button>`;
  }
  function vCard(c, x) {
    const st = x.status === 'awaiting' ? 'waiting' : x.status;
    const line = x.status === 'awaiting' ? `Sent ${when(x.sentAt)}`
      : x.status === 'approved' ? `Approved ${when(x.decidedAt)}${x.mine ? '' : ` by ${x.decidedBy || 'the team'}`}`
      : `Changes asked ${when(x.decidedAt)}`;
    return `<button type="button" class="vc ${st}" data-cview="${c.id}" data-s="${esc(x.id)}">${frame(x)}
      <span class="vc-b"><b>${esc(x.name)}</b><small>${esc(`${x.by || 'A creator'} · ${c.name}`)}</small><small>${esc(line)}</small></span>
      <span class="bc-pill ${st}">${esc(STATE_LB[st] || st)}</span></button>`;
  }

  function bCard(c) {
    const st = stateOf(c), w = waitOf(c);
    const t = c.creators.reduce((x, y) => ({ s: x.s + y.submitted, a: x.a + y.approved }), { s: 0, a: 0 });
    const [dueText, late] = due(c);
    const meta = [c.platforms.join(' · '), c.deliverables ? plural(c.deliverables, 'deliverable') : ''].filter(Boolean).join(' · ');
    return `<a class="bc ${st}" href="#campaign/${c.id}" data-bc="${c.id}">
      <span class="bc-top">${logoTag(c)}<span class="bc-hd"><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small></span><span class="cp-st ${esc(c.status)}">${esc(CST[c.status] || c.status)}</span></span>
      ${meta ? `<span class="bc-meta">${esc(meta)}</span>` : ''}
      ${dueText ? `<span class="bc-due ${late}">${esc(dueText)}</span>` : ''}
      <span class="bc-bar">${bar('Approved', t.a, c.deliverables, 'g')}</span>
      <span class="bc-foot"><span class="bc-pill ${st}">${esc(STATE_LB[st])}${st === 'waiting' ? ` · ${w}` : ''}</span><span class="bc-go">Open${icon('go')}</span></span>
    </a>`;
  }
  const chips = (key, tabs, cur) => `<div class="flt" role="group" aria-label="Show">${tabs.map(([k, l, n]) => `<button type="button" data-${key}="${k}" aria-pressed="${cur === k}">${l}<span>${n}</span></button>`).join('')}</div>`;
  function bFilters(camps) {
    const n = (k) => camps.filter((c) => k === 'all' || stateOf(c) === k).length;
    const tabs = [['all', 'All', n('all')], ['waiting', 'Waiting for you', n('waiting')], ['approved', 'Approved', n('approved')]];
    if (n('changes')) tabs.splice(2, 0, ['changes', 'Changes asked', n('changes')]);
    return chips('flt', tabs, bFilter);
  }
  function bGrid(camps) {
    const q = bSearch.trim().toLowerCase();
    const order = (c) => ({ waiting: 0, changes: 1, approved: 2 }[stateOf(c)]) + (c.status === 'completed' ? 1 : 0);
    const shown = camps.filter((c) => (bFilter === 'all' || stateOf(c) === bFilter) && (!q || `${c.name} ${c.brandName} ${c.platforms.join(' ')}`.toLowerCase().includes(q)))
      .sort((x, y) => order(x) - order(y) || byDue(x, y));
    return shown.length ? shown.map(bCard).join('')
      : `<p class="empty bc-none">${q ? 'No campaign matches that search.' : bFilter === 'waiting' ? 'Nothing is waiting on you. You are all caught up.' : bFilter === 'approved' ? 'Nothing approved yet.' : 'No campaigns here.'}</p>`;
  }
  const searchBox = (id, val, ph) => `<div class="bc-find">${icon('search')}<input id="${id}" type="search" placeholder="${ph}" aria-label="${ph}" value="${esc(val)}"></div>`;

  // average time from "sent to you" to your answer
  function turnaround(a) {
    const ms = allContent(a).filter(({ x }) => x.decidedAt && x.sentAt && x.status !== 'awaiting').map(({ x }) => Date.parse(x.decidedAt) - Date.parse(x.sentAt)).filter((n) => n >= 0);
    if (!ms.length) return ['—', 'Once you have answered something'];
    const m = ms.reduce((x, y) => x + y, 0) / ms.length / 60000;
    const t = m < 60 ? `${Math.max(1, Math.round(m))} min` : m < 1440 ? `${(m / 60).toFixed(1)} hrs` : `${(m / 1440).toFixed(1)} days`;
    return [t, `Across ${plural(ms.length, 'answer')}`];
  }
  const sameMonth = (iso) => { const d = new Date(iso), n = new Date(); return !isNaN(d) && d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth(); };

  function brandHome(a) {
    const name = a.contactName || a.brandName;
    const plans = a.campaigns.filter(needsReview).sort(byDue);
    const cont = waitingContent(a);
    const live = a.campaigns.filter((c) => LIVE.includes(c.status));
    const all = allContent(a);
    const approvedMonth = all.filter(({ x }) => x.status === 'approved' && sameMonth(x.decidedAt)).length;
    const [turn, turnNote] = turnaround(a);
    const names = [...new Set(cont.map(({ c }) => c.name))];
    const sub = cont.length ? `Content for <b>${esc(names[0])}</b>${names.length > 1 ? ` and ${plural(names.length - 1, 'other campaign')}` : ''} has passed Campus Creators’s internal check and is waiting for your approval.`
      : plans.length ? `${plans.length === 1 ? 'A plan needs' : 'Plans need'} your yes or your changes before the creators start.` : 'Nothing is waiting on you. We will let you know when new content is ready.';
    const head = cont.length ? `${cont.length} ${cont.length === 1 ? 'post' : 'posts'} ready for you` : plans.length ? `${plans.length} ${plans.length === 1 ? 'plan' : 'plans'} to approve` : 'You are all caught up';
    const cta = cont.length ? `<button class="bh-cta" type="button" data-start>Start reviewing${icon('go')}</button>`
      : plans.length ? `<button class="bh-cta" type="button" data-goplan="${plans[0].id}">Review the plan${icon('go')}</button>`
      : `<a class="bh-cta" href="#approved">See approved work${icon('go')}</a>`;
    const strip = cont.length ? `<div class="bh-strip" role="list" aria-label="Waiting for you">${cont.slice(0, 8).map(({ c, x }) => `<div role="listitem">${vTile(c, x)}</div>`).join('')}${cont.length > 8 ? `<a class="vt more" href="#review"><span class="vt-frame"><span class="vt-more">+${cont.length - 8}</span></span><b>See all</b></a>` : ''}</div>` : '';
    const planRow = plans.length && cont.length ? `<div class="bh-plans"><span>Plans to approve</span>${plans.map((c) => `<button type="button" data-goplan="${c.id}">${esc(c.name)}${icon('go')}</button>`).join('')}</div>` : '';
    const prog = a.campaigns.filter((c) => c.status !== 'completed').slice().sort(byDue).slice(0, 4);
    const seg = (label, n, d, cls, fixed) => `<span class="bs ${cls}"><i class="bs-t"><i data-w="${fixed ? '100%' : d ? Math.min(100, Math.round(n / d * 100)) + '%' : '0%'}" style="width:0"></i></i><small>${label}</small><b>${n}${fixed ? '' : `<em>/${d || 0}</em>`}</b></span>`;
    const progress = `<section class="card bp bx-in" style="--d:3"><div class="bp-hd"><h2>Campaign progress</h2><a href="#campaigns">All campaigns${icon('go')}</a></div>
      ${prog.length ? prog.map((c) => {
        const t = c.creators.reduce((x, y) => x + y.submitted, 0);
        const sent = (c.content || []).length, ok = (c.content || []).filter((x) => x.status === 'approved').length;
        const [dt, late] = due(c);
        return `<a class="bpi" href="#campaign/${c.id}"><span class="bpi-hd"><b>${esc(c.name)}</b>${dt ? `<small class="${late}">${esc(dt)}</small>` : ''}</span>
          <span class="bsegs">${seg('Creators', c.creators.length, 0, 'k1', true)}${seg('Submitted', t, c.deliverables, 'k2')}${seg('Sent to you', sent, c.deliverables, 'k3')}${seg('Approved', ok, c.deliverables, 'k4')}</span></a>`;
      }).join('') : '<p class="empty">Your campaigns show up here once Campus Creators shares them.</p>'}
    </section>`;
    const ev = brandEvents(a).slice(0, 5);
    const recent = `<section class="card ra bx-in" style="--d:4"><div class="bp-hd"><h2>Recent activity</h2><a href="#activity">View all${icon('go')}</a></div>
      ${ev.length ? `<ol class="evs sm">${ev.map(evItem).join('')}</ol>` : '<p class="empty">Updates show up here as your campaigns move.</p>'}</section>`;
    const reports = a.reports.length ? `<h2 class="cp-sec">Reports <span>${a.reports.length}</span></h2><div class="reports">${a.reports.map((r) => `
        <article class="rep">
          <span class="logo">${r.brandLogo ? `<img src="${esc(r.brandLogo)}" alt="">` : esc(initials(r.brandName))}</span>
          <div><h3>${esc(r.title || r.brandName)}</h3><p class="meta">${r.creatorCount} creator${r.creatorCount === 1 ? '' : 's'} · ${r.postCount} post${r.postCount === 1 ? '' : 's'}${r.updatedAt ? ` · updated ${esc(fmtDate(r.updatedAt))}` : ''}</p></div>
          <button class="btn" data-open="${esc(r.id)}">Open report</button>
        </article>`).join('')}</div>` : '';
    const st = (href, label, n, note) => `<a class="stat bst" href="${href}"><span>${label}</span><b class="disp" data-count="${n}">${n}</b><small>${note}</small></a>`;
    return `
      <section class="bh bx-in" aria-labelledby="bhH"><span class="bh-glow" aria-hidden="true"></span>
        <div class="bh-row"><div class="bh-tx">
          <p class="bh-k">Welcome back, ${esc(first(name))}</p>
          <h1 class="disp bh-h" id="bhH" tabindex="-1">${esc(head)}</h1>
          <p class="bh-p">${sub}</p></div>${cta}</div>
        ${strip}${planRow}
      </section>
      ${a.campaigns.length ? `<section class="stats bx-in" style="--d:2" aria-label="Your numbers">
        ${st('#campaigns', 'Live campaigns', live.length, `${plural(a.campaigns.length, 'campaign')} in total`)}
        ${st('#review', 'Awaiting your review', cont.length + plans.length, cont.length + plans.length ? 'Tap to review' : 'You are all caught up')}
        ${st('#approved', 'Approved this month', approvedMonth, 'Pieces of content')}
        <div class="stat"><span>Avg. turnaround</span><b class="disp">${esc(turn)}</b><small>${esc(turnNote)}</small></div>
      </section>
      <div class="grid2 bgrid">${progress}${recent}</div>` : `<section class="card bx-in" style="margin-top:28px"><h2>No campaigns yet</h2><p class="sub">Your Campus Creators manager shares each campaign here, so you can review the plan and follow it.</p></section>`}
      ${reports}`;
  }

  // ----- Review content: everything the team sent, newest waiting first -----
  function reviewItems(a) {
    const q = rSearch.trim().toLowerCase();
    const f = rFilter || (waitingContent(a).length ? 'waiting' : 'all');
    const stOf = (x) => (x.status === 'awaiting' ? 'waiting' : x.status);
    return allContent(a).filter(({ x, c }) => (f === 'all' || stOf(x) === f) && (!q || `${x.name} ${x.by} ${c.name}`.toLowerCase().includes(q)))
      .sort((m, n) => (m.x.status === 'awaiting' ? 0 : 1) - (n.x.status === 'awaiting' ? 0 : 1) || String(n.x.sentAt).localeCompare(String(m.x.sentAt)));
  }
  function reviewFilters(a) {
    const items = allContent(a), n = (k) => items.filter(({ x }) => k === 'all' || (x.status === 'awaiting' ? 'waiting' : x.status) === k).length;
    const f = rFilter || (n('waiting') ? 'waiting' : 'all');
    return chips('rf', [['waiting', 'Waiting for you', n('waiting')], ['approved', 'Approved', n('approved')], ['changes', 'Changes asked', n('changes')], ['all', 'All', n('all')]], f);
  }
  function reviewGrid(a) {
    const items = reviewItems(a), f = rFilter || (waitingContent(a).length ? 'waiting' : 'all');
    return items.length ? items.map(({ c, x }) => vCard(c, x)).join('')
      : `<p class="empty bc-none">${rSearch ? 'Nothing matches that search.' : f === 'waiting' ? 'Nothing is waiting on you. You are all caught up.' : 'Nothing here yet.'}</p>`;
  }
  function brandReview(a) {
    const plans = a.campaigns.filter(needsReview).sort(byDue);
    const w = waitingContent(a).length;
    return `${pageHead('Review content', 'Everything the Campus Creators team sent you to approve.')}
      ${plans.length ? `<section class="chg wt" aria-labelledby="planH"><h2 id="planH">${icon('check')}${plural(plans.length, 'plan')} to approve</h2>
        ${plans.map((c) => `<div class="chg-it"><p class="chg-f"><b>${esc(c.name)}</b> · needs your yes or your changes</p><button class="btn sm" type="button" data-goplan="${c.id}">Review the plan</button></div>`).join('')}</section>` : ''}
      <div class="bc-tools" id="rTools">${reviewFilters(a)}${searchBox('rFind', rSearch, 'Search content')}${w ? `<button class="btn sm" type="button" data-start>Start reviewing (${w})</button>` : ''}</div>
      <div class="vgrid" id="rGrid">${reviewGrid(a)}</div>`;
  }

  // ----- Campaigns -----
  function brandCampaigns(a) {
    const camps = a.campaigns;
    return `${pageHead('Campaigns', 'Open a campaign to read its plan and see its content.')}
      ${camps.length ? `<div class="bc-tools" id="bcTools">${bFilters(camps)}${camps.length > 5 ? searchBox('bcFind', bSearch, 'Search campaigns') : ''}</div><div class="bcs" id="bcs">${bGrid(camps)}</div>`
        : `<section class="card"><h2>No campaigns yet</h2><p class="sub">Your Campus Creators manager shares each campaign here, so you can review the plan and follow it.</p></section>`}`;
  }
  // one campaign, opened from a card: the plan, the content and the report
  function brandCampaign(a, id) {
    const c = a.campaigns.find((x) => x.id === id);
    if (!c) return null;
    return `<a class="cback" href="#campaigns">${icon('back')}All campaigns</a>${campCard(c)}`;
  }

  // ----- Approved deliverables -----
  function approvedItems(a) {
    const q = aSearch.trim().toLowerCase();
    return allContent(a).filter(({ x, c }) => x.status === 'approved' && (aCamp === 'all' || String(c.id) === aCamp) && (!q || `${x.name} ${x.by} ${c.name}`.toLowerCase().includes(q)))
      .sort((m, n) => String(n.x.decidedAt).localeCompare(String(m.x.decidedAt)));
  }
  function approvedGrid(a) {
    const items = approvedItems(a);
    return items.length ? items.map(({ c, x }) => vCard(c, x)).join('') : `<p class="empty bc-none">${aSearch || aCamp !== 'all' ? 'Nothing matches that.' : 'Nothing approved yet. Content you approve shows up here.'}</p>`;
  }
  function brandApproved(a) {
    const n = allContent(a).filter(({ x }) => x.status === 'approved').length;
    const sel = a.campaigns.length > 1 ? `<select id="aCamp" aria-label="Campaign"><option value="all">All campaigns</option>${a.campaigns.map((c) => `<option value="${c.id}" ${String(c.id) === aCamp ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : '';
    return `${pageHead('Approved deliverables', n ? `${plural(n, 'piece')} of content you have approved.` : 'Content you approve shows up here.')}
      <div class="bc-tools" id="aTools">${sel}${searchBox('aFind', aSearch, 'Search approved')}</div>
      <div class="vgrid" id="aGrid">${approvedGrid(a)}</div>`;
  }

  function brandSummary(a) {
    const camps = a.campaigns;
    const live = camps.filter((c) => LIVE.includes(c.status)).length;
    const done = camps.filter((c) => c.status === 'completed').length;
    const sum = (c) => c.creators.reduce((x, y) => ({ s: x.s + y.submitted, a: x.a + y.approved }), { s: 0, a: 0 });
    const tot = camps.reduce((x, c) => { const t = sum(c); return { s: x.s + t.s, a: x.a + t.a, d: x.d + (c.deliverables || 0) }; }, { s: 0, a: 0, d: 0 });
    const cont = waitingContent(a);
    const waiting = camps.filter(needsReview).length + cont.length;
    const people = new Map();
    camps.forEach((c) => c.creators.forEach((x) => {
      const k = x.name.trim().toLowerCase();
      if (!people.has(k)) people.set(k, { name: x.name, camps: 0, s: 0, a: 0 });
      const p = people.get(k); p.camps++; p.s += x.submitted; p.a += x.approved;
    }));
    return `${pageHead('Summary', `Your campaigns with Campus Creators so far.`)}
      <div class="stats">
        ${tile('Campaigns', camps.length, `${live} live · ${done} done`)}
        ${tile('Submitted', tot.s, tot.s === 1 ? 'piece of content' : 'pieces of content')}
        ${tile('Approved', tot.a, tot.d ? `of ${tot.d} planned` : 'Approved by the Campus Creators team')}
        ${tile('Waiting', waiting, waiting ? 'for your answer' : 'You are all caught up')}
      </div>
      <div class="grid2">
        <div><section class="card">
          <h2>By campaign</h2>
          <p class="sub">Counts come from the Campus Creators team’s reviews.</p>
          ${camps.length ? `<div class="srows">${camps.slice().sort(byDue).map((c) => {
            const [d, late] = due(c), t = sum(c);
            const w = (needsReview(c) ? 1 : 0) + cont.filter((x) => x.c.id === c.id).length;
            return `<div class="srow">
              <span class="srow-c">${logoTag(c)}<span><b>${esc(c.name)}</b><small>${esc(c.brandName)}</small>${d ? `<small class="${late}">${esc(d.replace(/^Due /, ''))}</small>` : ''}</span></span>
              <span class="cp-st ${esc(c.status)}">${esc(CST[c.status] || c.status)}</span>
              <span class="nums">
                <span class="num"><b>${t.s}</b><small>submitted</small></span>
                <span class="num"><b>${t.a}</b><small>approved</small></span>
                <span class="num"><b>${w}</b><small>waiting</small></span>
              </span>
            </div>`;
          }).join('')}</div>` : '<p class="empty">Your campaigns show up here once Campus Creators shares them.</p>'}
        </section></div>
        <div><section class="card">
          <h2>Creators</h2>
          <p class="sub">Who is working on your campaigns.</p>
          ${people.size ? `<div class="list">${[...people.values()].map((p) => `<div class="it brand-it"><b>${esc(p.name)}</b><small>${esc(`${plural(p.camps, 'campaign')} · ${p.s} submitted · ${p.a} approved`)}</small></div>`).join('')}</div>` : '<p class="empty">The team is still choosing creators.</p>'}
        </section></div>
      </div>`;
  }

  function brandEvents(a) {
    const ev = [];
    const who = (x) => (x.mine ? 'You' : esc(x.by || 'A teammate'));
    a.campaigns.forEach((c) => {
      const nm = `<b>${esc(c.name)}</b>`;
      ev.push({ at: c.createdAt, k: 'camp', t: `Campus Creators set up ${nm} for you`, s: [c.platforms.join(' · '), c.deliverables ? plural(c.deliverables, 'deliverable') : ''].filter(Boolean).join(' · ') });
      c.reviews.forEach((r) => ev.push(r.state === 'approved'
        ? { at: r.at, k: 'ok', t: `${who(r)} approved the plan for ${nm}`, s: r.note || '' }
        : { at: r.at, k: 'chg', t: `${who(r)} asked for changes to the plan for ${nm}`, s: r.note || '' }));
      (c.content || []).forEach((x) => {
        const f = `<b>${esc(x.name)}</b>`;
        ev.push({ at: x.sentAt, k: 'up', t: `${esc(x.by || 'A creator')}’s content is ready for you: ${f}`, s: c.name });
        if (!x.decidedAt) return;
        const by = x.mine ? 'You' : esc(x.decidedBy || 'The team');
        ev.push(x.status === 'approved'
          ? { at: x.decidedAt, k: 'ok', t: `${by} approved ${f}`, s: c.name }
          : { at: x.decidedAt, k: 'chg', t: `${by} asked for changes on ${f}`, s: x.note || c.name });
      });
    });
    a.reports.forEach((r) => ev.push({ at: r.updatedAt, k: 'prog', t: `Report: <b>${esc(r.title || r.brandName)}</b>`, s: `${plural(r.creatorCount, 'creator')} · ${plural(r.postCount, 'post')}` }));
    const time = (e) => (e.at ? Date.parse(e.at) || 0 : 0);
    return ev.sort((x, y) => time(y) - time(x));
  }
  function brandActivity(a) {
    const ev = brandEvents(a);
    return `${pageHead('Activity', 'What happened on your campaigns, newest first.')}
      <section class="card ev-card">${ev.length ? `<ol class="evs">${ev.map(evItem).join('')}</ol>` : '<p class="empty">Nothing yet. Updates show up here as your campaigns move.</p>'}</section>`;
  }

  function brandProfile(a) {
    return `${pageHead('Profile', 'Your login with Campus Creators.')}
      <div class="one">
        <section class="card">
          <h2>Your details</h2>
          <p class="sub">What Campus Creators has on file for this login.</p>
          <div class="f"><label for="bName">Name</label><input id="bName" value="${esc(a.contactName || '')}" readonly></div>
          <div class="f"><label for="bBrand">Brand</label><input id="bBrand" value="${esc(a.brandName)}" readonly></div>
          <div class="f"><label for="bEmail">Email</label><input id="bEmail" value="${esc(a.email)}" readonly aria-describedby="bHint"><div class="hint" id="bHint">To change any of these, ask your Campus Creators manager.</div></div>
        </section>
        <section class="card">
          <h2>Account</h2>
          <dl class="facts">
            <div><dt>Campaigns</dt><dd>${a.campaigns.length}</dd></div>
            <div><dt>Reports</dt><dd>${a.reports.length + a.campaigns.filter((c) => c.report).length}</dd></div>
            ${a.createdAt ? `<div><dt>Member since</dt><dd>${esc(fmtDate(a.createdAt))}</dd></div>` : ''}
          </dl>
          <p class="more"><button class="btn ghost sm" type="button" data-signout>${icon('out')}Sign out</button></p>
        </section>
      </div>`;
  }

  // the top navigation on wide screens, and the tab bar on phones
  function brandNav(v) {
    const n = waitingCount(B);
    const bar = $('.bar .in');
    let nav = $('#topnav');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'topnav'; nav.className = 'topnav'; nav.setAttribute('aria-label', 'Sections');
      bar.insertBefore(nav, $('#who'));
    }
    const item = (href, view, label, badge) => `<a href="${href}" data-view="${view}"${view === v ? ' aria-current="page"' : ''}>${label}${badge ? `<i class="nb" aria-label="${badge} waiting">${badge}</i>` : ''}</a>`;
    nav.innerHTML = `${item('#overview', '', 'Overview')}${item('#review', 'review', 'Review content', n)}${item('#campaigns', 'campaigns', 'Campaigns')}${item('#approved', 'approved', 'Approved')}`;
    let tabs = $('#tabs');
    if (!tabs) {
      tabs = document.createElement('nav');
      tabs.id = 'tabs'; tabs.className = 'tabs'; tabs.setAttribute('aria-label', 'Your account');
      document.body.appendChild(tabs);
      document.body.classList.add('has-tabs');
    }
    const tab = (href, view, ic, label, badge) => `<a href="${href}" data-view="${view}"${view === v ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${badge ? `<i class="tb" aria-label="${badge} waiting">${badge}</i>` : ''}</a>`;
    tabs.innerHTML = `${tab('#overview', '', 'home', 'Home')}${tab('#review', 'review', 'check', 'Review', n)}${tab('#campaigns', 'campaigns', 'flag', 'Campaigns')}${tab('#approved', 'approved', 'ok2', 'Approved')}${tab('#profile', 'profile', 'user', 'Profile')}`;
    // the page they're already on: no hash change, so take them to its top
    [nav, tabs].forEach((el) => { el.onclick = (e) => { const x = e.target.closest('a[href^="#"]'); if (x && (x.hash === location.hash || (!location.hash && x.dataset.view === ''))) { e.preventDefault(); pageTop(); } }; });
  }

  function showBrand(opts = {}) {
    const { v, id } = brandRoute();
    const detail = v === 'campaign' ? brandCampaign(B, id) : null;
    const page = v === 'campaign' && !detail ? '' : v;
    const navV = page === 'campaign' ? 'campaigns' : page;
    markView(navV);
    brandNav(navV);
    document.title = page === 'campaign' ? `${B.campaigns.find((x) => x.id === id).name} | Campus Creators` : page ? `${(BRAND_MENU.find((m) => m.view === page) || {}).label} | Campus Creators` : `${B.brandName} | Campus Creators`;
    const views = { review: brandReview, campaigns: brandCampaigns, approved: brandApproved, summary: brandSummary, activity: brandActivity, profile: brandProfile };
    main.innerHTML = page === 'campaign' ? detail : (views[page] || brandHome)(B);
    const play = !!(opts.moved || opts.first);
    main.classList.toggle('enter', play);
    animateIn(main, play);
    if (page === 'profile') main.querySelector('[data-signout]').addEventListener('click', signOut);
    else wireBrand(B);
    if (opts.moved) pageTop();
    if (opts.focusId) { const el = document.getElementById(`rv-${opts.focusId}`); if (el) el.focus({ preventScroll: false }); }
    if (jumpTo) { const t = jumpTo; jumpTo = ''; setTimeout(() => jump(t), 80); }
  }
  // who is next when someone steps through what is waiting
  const queueFrom = (a, cid, sid) => {
    const q = waitingContent(a).map(({ c, x }) => ({ cid: String(c.id), sid: x.id }));
    const i = q.findIndex((m) => m.cid === String(cid) && m.sid === sid);
    return i < 0 ? [] : q.slice(i).concat(q.slice(0, i));
  };
  function wireBrand(a) {
    main.querySelectorAll('[data-open]').forEach((btn) => btn.addEventListener('click', () => {
      const camp = btn.dataset.campReport ? a.campaigns.find((c) => String(c.id) === btn.dataset.campReport) : null;
      openReport(camp ? camp.report : a.reports.find((x) => x.id === btn.dataset.open));
    }));
    main.querySelectorAll('[data-goplan]').forEach((btn) => btn.addEventListener('click', () => { jumpTo = `rv-${btn.dataset.goplan}`; location.hash = `#campaign/${btn.dataset.goplan}`; }));
    main.querySelectorAll('[data-start]').forEach((btn) => btn.addEventListener('click', () => {
      const q = waitingContent(a).map(({ c, x }) => ({ cid: String(c.id), sid: x.id }));
      if (q.length) openContent(a, q[0].cid, q[0].sid, q);
    }));
    // a tile opens its content; a waiting one carries the rest of the line
    main.querySelectorAll('[data-cview]').forEach((btn) => btn.addEventListener('click', () => openContent(a, btn.dataset.cview, btn.dataset.s, queueFrom(a, btn.dataset.cview, btn.dataset.s))));
    // filters and search re-draw only the cards
    const hook = (toolsId, attr, setter, draw, inputId, inputSetter) => {
      const tools = main.querySelector(toolsId); if (!tools) return;
      tools.addEventListener('click', (e) => {
        const f = e.target.closest(`[data-${attr}]`); if (!f) return;
        setter(f.dataset[attr]);
        tools.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === f)));
        draw();
      });
      const find = main.querySelector(inputId);
      if (find) find.addEventListener('input', () => { inputSetter(find.value); draw(); });
    };
    const redraw = (gridId, html) => { const g = main.querySelector(gridId); if (g) g.innerHTML = html; wireTiles(a); };
    hook('#bcTools', 'flt', (k) => { bFilter = k; }, () => redraw('#bcs', bGrid(a.campaigns)), '#bcFind', (v) => { bSearch = v; });
    hook('#rTools', 'rf', (k) => { rFilter = k; }, () => redraw('#rGrid', reviewGrid(a)), '#rFind', (v) => { rSearch = v; });
    const at = main.querySelector('#aTools');
    if (at) {
      const draw = () => redraw('#aGrid', approvedGrid(a));
      const find = main.querySelector('#aFind'); if (find) find.addEventListener('input', () => { aSearch = find.value; draw(); });
      const sel = main.querySelector('#aCamp'); if (sel) sel.addEventListener('change', () => { aCamp = sel.value; draw(); });
    }
    wireReviews(a);
  }
  // tiles drawn after a filter change need their click wired too
  function wireTiles(a) {
    main.querySelectorAll('#rGrid [data-cview],#aGrid [data-cview]').forEach((btn) => btn.addEventListener('click', () => openContent(a, btn.dataset.cview, btn.dataset.s, queueFrom(a, btn.dataset.cview, btn.dataset.s))));
  }
  function startBrand(a) {
    B = a;
    header(a.contactName || a.brandName, a.email, BRAND_MENU);
    showBrand({ first: true });
    window.addEventListener('hashchange', () => showBrand({ moved: true }));
    keepFresh('brand');
  }

  let bdlg = null;
  async function openContent(a, campId, sid, queue = [], pos = 0) {
    const c = a.campaigns.find((x) => String(x.id) === String(campId));
    const item = c && (c.content || []).find((x) => x.id === sid);
    if (!item) return;
    if (!bdlg) {
      bdlg = document.createElement('dialog');
      bdlg.className = 'updlg ctdlg';
      bdlg.setAttribute('aria-labelledby', 'ctH');
      document.body.appendChild(bdlg);
      bdlg.addEventListener('close', () => { bdlg.querySelectorAll('video').forEach((v) => v.pause()); bdlg.innerHTML = ''; });
    }
    bdlg.innerHTML = `<div class="up-hd"><h2 id="ctH">${esc(item.name)}</h2><button class="x" type="button" data-x aria-label="Close">${icon('x')}</button></div><p class="up-help">Loading…</p>`;
    bdlg.querySelector('[data-x]').addEventListener('click', () => bdlg.close());
    if (!bdlg.open) bdlg.showModal();
    let v;
    try { v = await api(`/api/brand/campaigns/${c.id}/content/${encodeURIComponent(sid)}/view`, { method: 'POST' }); } catch (ex) { bdlg.close(); toast(ex.message); return; }
    const waiting = item.status === 'awaiting';
    const next = waiting && pos + 1 < queue.length ? queue[pos + 1] : null;
    const href = v.link && /^https?:\/\//i.test(v.link) ? v.link : '';
    const media = v.url ? (/^image\//.test(v.type) ? `<img src="${esc(API + v.url)}" alt="${esc(item.name)}">` : /pdf/.test(v.type) ? `<a class="btn" href="${esc(API + v.url)}" target="_blank" rel="noopener">Open PDF</a>` : `<video controls playsinline preload="metadata" src="${esc(API + v.url)}"></video>`)
      : href ? `<div class="ct-link">${icon('link')}<b>${esc(new URL(href).hostname.replace(/^www\./, ''))}</b><a class="btn" href="${esc(href)}" target="_blank" rel="noopener">Open the post</a></div>`
      : '<p class="up-help">This file is no longer here.</p>';
    bdlg.innerHTML = `<form id="ctForm" novalidate>
      <div class="up-hd"><h2 id="ctH">${esc(item.name)}</h2><button class="x" type="button" data-x aria-label="Close">${icon('x')}</button></div>
      <p class="up-help">${queue.length > 1 ? `<span class="ct-pos">${pos + 1} of ${queue.length}</span> ` : ''}From ${esc(item.by || 'a creator')} for ${esc(c.name)}</p>
      <div class="ct-media">${media}</div>
      ${v.note ? `<p class="cp-note"><b>Their note:</b> ${esc(v.note)}</p>` : ''}
      ${waiting ? `<div class="f" id="ctAsk" hidden><label for="ctNote">What should change?</label><textarea id="ctNote" rows="3" maxlength="1000" placeholder="For example: make the promo code bigger on screen."></textarea></div>
        <div class="alert bad" id="ctErr" role="alert"></div>
        <div class="cp-acts" id="ctActs"><button class="btn" type="button" id="ctOk">Approve</button><button class="btn ghost" type="button" id="ctChg">Ask for changes</button>${next ? '<button class="btn ghost" type="button" id="ctSkip">Skip</button>' : ''}</div>
        <div class="cp-acts" id="ctSend" hidden><button class="btn" type="submit">Send to Campus Creators</button><button class="btn ghost" type="button" id="ctBack">Back</button></div>`
        : `<p class="up-help">${item.status === 'approved' ? 'You approved this.' : 'You asked for changes. The creator will send a new version.'}</p>`}
    </form>${threadBox(item.thread || [], 'brand')}`;
    bdlg.querySelector('[data-x]').addEventListener('click', () => bdlg.close());
    wireThread(bdlg, { list: item.thread || [], url: `/api/brand/campaigns/${c.id}/content/${encodeURIComponent(sid)}/messages`, me: 'brand', onSent: (list) => { item.thread = list; } });
    if (!waiting) return;
    const q = (s) => bdlg.querySelector(s), err = q('#ctErr');
    const send = async (state, note, btn) => {
      btn.disabled = true; err.classList.remove('on');
      try {
        const fresh = await api(`/api/brand/campaigns/${c.id}/content/${encodeURIComponent(sid)}/review`, { method: 'POST', body: JSON.stringify({ state, note }) });
        B = fresh; showBrand({ focusId: queue.length ? null : c.id });
        toast(`${state === 'approved' ? 'Approved. The Campus Creators team has been told.' : 'Sent. The Campus Creators team will work on the changes.'}${!next && queue.length > 1 ? ' That was the last one.' : ''}`);
        // stepping through what is waiting: go straight to the next one
        if (next) { openContent(B, next.cid, next.sid, queue, pos + 1); return; }
        bdlg.close();
      } catch (ex) { btn.disabled = false; err.textContent = ex.message; err.classList.add('on'); }
    };
    q('#ctOk').addEventListener('click', (e) => send('approved', '', e.currentTarget));
    const skip = q('#ctSkip'); if (skip) skip.addEventListener('click', () => openContent(a, next.cid, next.sid, queue, pos + 1));
    q('#ctChg').addEventListener('click', () => { q('#ctAsk').hidden = false; q('#ctActs').hidden = true; q('#ctSend').hidden = false; q('#ctNote').focus(); });
    q('#ctBack').addEventListener('click', () => { q('#ctAsk').hidden = true; q('#ctActs').hidden = false; q('#ctSend').hidden = true; err.classList.remove('on'); });
    q('#ctForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const note = q('#ctNote').value.trim();
      if (!note) { err.textContent = 'Tell the team what to change.'; err.classList.add('on'); q('#ctNote').focus(); return; }
      send('changes', note, q('#ctSend [type=submit]'));
    });
  }

  function wireReviews(a) {
    async function send(id, state, note, btn, err) {
      btn.disabled = true;
      try {
        const fresh = await api(`/api/brand/campaigns/${id}/review`, { method: 'POST', body: JSON.stringify({ state, note }) });
        B = fresh; showBrand({ focusId: id });
        toast(state === 'approved' ? 'Approved. The Campus Creators team has been told.' : 'Sent. The Campus Creators team will update the plan.');
      } catch (ex) {
        btn.disabled = false;
        if (err) { err.textContent = ex.message; err.classList.add('on'); } else toast(ex.message);
      }
    }
    main.querySelectorAll('[data-approve]').forEach((btn) => btn.addEventListener('click', () => send(btn.dataset.approve, 'approved', '', btn)));
    main.querySelectorAll('[data-ask]').forEach((btn) => btn.addEventListener('click', () => {
      const form = main.querySelector(`.cp-ask[data-id="${btn.dataset.ask}"]`);
      form.hidden = false;
      btn.closest('.cp-acts').hidden = true;
      form.querySelector('textarea').focus();
    }));
    main.querySelectorAll('.cp-ask').forEach((form) => {
      const err = form.querySelector('.alert');
      form.querySelector('[data-cancel]').addEventListener('click', () => {
        form.hidden = true; err.classList.remove('on');
        const acts = form.parentElement.querySelector('.cp-acts');
        acts.hidden = false;
        const back = acts.querySelector('[data-ask]'); if (back) back.focus();
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        err.classList.remove('on');
        const note = form.querySelector('textarea').value.trim();
        if (!note) { err.textContent = 'Tell the team what to change.'; err.classList.add('on'); form.querySelector('textarea').focus(); return; }
        send(form.dataset.id, 'changes', note, form.querySelector('[type=submit]'), err);
      });
    });
  }

  (async () => {
    const intro = window.CcIntro; // the Campus Creators workspace intro (intro.js)
    try {
      const me = await api(`/api/${session.kind}/me`);
      session.kind === 'brand' ? startBrand(me) : startTalent(me);
      if (intro) intro.done();
    } catch (e) {
      if (e.message === 'Signed out') return;
      main.innerHTML = `<div class="loading"><p>We couldn't load your account. <a href="">Try again</a></p></div>`;
      if (intro) intro.fail('We couldn\'t load your account.');
    }
  })();
})();
