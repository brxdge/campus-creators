// ============================================================
// Admin dashboard.
//
// Placeholder media (What We Do, How it works, The Work, Talent roster)
// reuses the existing brand/upload API: each placeholder is stored as a
// "brand" whose name starts with "slot-" (e.g. slot-how-2). The public
// site splits those out of the brand library (main.js) so they never
// appear in the feed wall or Creators in Action carousel. Slot brands are
// created automatically the first time something is uploaded to them.
// ============================================================
(function () {
  const gate = document.getElementById('gate');
  const app = document.getElementById('app');
  const loginForm = document.getElementById('loginForm');
  const passcode = document.getElementById('passcode');
  const gateError = document.getElementById('gateError');
  const view = document.getElementById('view');
  const crumbPage = document.getElementById('crumbPage');
  const viewTitle = document.getElementById('viewTitle');
  const viewDesc = document.getElementById('viewDesc');
  const crumb = document.getElementById('crumb');
  const toastEl = document.getElementById('toast');
  const side = document.getElementById('side');

  const SLOT_PREFIX = 'slot-';
  const ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm';

  // ---------- placeholder definitions (must match the public site) ----------
  const GROUPS = {
    services: {
      title: 'What We Do', crumb: 'Brands page',
      desc: 'One photo or video per service card. A video plays when the card is opened; a photo in the same slot is used as its cover.',
      ratio: '3/4',
      slots: [
        ['slot-svc-content', 'Content'],
        ['slot-svc-ambassadors', 'Ambassadors'],
        ['slot-svc-digital-promotions', 'Digital promotions'],
        ['slot-svc-peer-to-peer', 'Peer-to-peer'],
        ['slot-svc-events', 'Events'],
        ['slot-svc-kits', 'Kits'],
      ],
    },
    how: {
      title: 'How It Works', crumb: 'Brands page',
      desc: 'One photo or video per step. Videos play on hover; a photo in the same slot is used as the cover.',
      ratio: '4/5',
      slots: [
        ['slot-how-1', 'Step 1: Tell us what you\u2019re launching'],
        ['slot-how-2', 'Step 2: We match the creators'],
        ['slot-how-3', 'Step 3: Content gets made on campus'],
        ['slot-how-4', 'Step 4: You get the results'],
      ],
    },
    work: {
      title: 'The Work', crumb: 'Brands page',
      desc: 'Add case studies with a title, status, short description and a cover photo or video. The Work section stays hidden on the site until at least one case study is published.',
      ratio: '16/10',
      slots: [

      ],
    },
    why: {
      title: 'Why Join', crumb: 'Talents page',
      desc: 'One video per card. It plays while someone hovers the card, on a computer. Phones and tablets keep the icon. A photo in the same slot is used as the first frame. Short clips (5 to 10 seconds, under 3 MB) load fastest.',
      ratio: '3/4',
      slots: [
        ['slot-why-1', 'Get paid to post'],
        ['slot-why-2', 'Get free stuff'],
        ['slot-why-3', 'Be creative'],
        ['slot-why-4', 'Build your campus crew'],
      ],
    },
    roster: {
      title: 'Campus Ambassadors', crumb: 'Talents page',
      desc: 'Add, edit or remove ambassadors, and give each one a photo or video. Videos play on hover; a photo in the same card is used as the cover. 12 fits best on phones (3 \u00d7 4 grid).',
      ratio: '4/5',
      slots: [
        ['slot-roster-1', 'Maya R.'], ['slot-roster-2', 'Devon K.'], ['slot-roster-3', 'Priya S.'],
        ['slot-roster-4', 'Liam O.'], ['slot-roster-5', 'Chloe M.'], ['slot-roster-6', 'Andre P.'],
        ['slot-roster-7', 'Sofia L.'], ['slot-roster-8', 'Noah T.'], ['slot-roster-9', 'Aisha B.'],
        ['slot-roster-10', 'Ethan W.'], ['slot-roster-11', 'Zara H.'], ['slot-roster-12', 'Marcus D.'],
      ],
    },
  };
  const VIEWS = {
    dashboard: { title: 'Dashboard', crumb: 'Admin', desc: 'New messages, and what the site still needs.' },
    brands: { title: 'Creators in Action', crumb: 'Brands page', desc: 'Brand campaign photos and videos. These fill the homepage feed wall, the brand carousel and any section without its own media.' },
  };
  Object.keys(GROUPS).forEach((k) => { VIEWS[k] = GROUPS[k]; });
  VIEWS['inbox-brand'] = { title: 'Brand enquiries', crumb: 'Inbox', desc: 'Messages sent through the contact form on the Brands page.', inbox: 'brand' };
  VIEWS['inbox-talent'] = { title: 'Talent applications', crumb: 'Inbox', desc: 'Applications sent through the Apply form on the Talents page.', inbox: 'talent' };
  VIEWS['inbox-affiliate'] = { title: 'Affiliate sign-ups', crumb: 'Inbox', desc: 'People who signed up through the form on the Affiliates page (campuscreators.ca/affiliates).', inbox: 'affiliate' };
  // While this is true, the Discovered creators button opens a "Coming soon" page and the
  // creator count next to it stays hidden. Nothing is deleted: the page, the data and the
  // receiver are all still there. Change it to false to bring the page back.
  const DISCOVERED_COMING_SOON = false;
  VIEWS['discovered'] = { title: 'Discovered creators', crumb: 'Creators', desc: DISCOVERED_COMING_SOON ? '' : 'Creators you saved in Creator Search and sent to the website. Private: only visible here, never on the public site.', discovered: true };

  VIEWS['reports'] = { title: 'Brand reports', crumb: 'Creators', desc: 'Private, shareable pages for one brand at a time. Send the link and passcode and they can see every creator\u2019s profile and the specific posts made for that campaign, with no login needed on their end.', reports: true };

  // readable labels + the order fields are shown in
  const FIELD_LABELS = {
    brand: [['firstName', 'First name'], ['lastName', 'Last name'], ['email', 'Email'], ['phone', 'Phone'],
      ['company', 'Company'], ['social', 'Website or social'], ['budget', 'Budget'], ['timeline', 'Timeline'], ['message', 'What they\u2019re launching']],
    talent: [['firstName', 'First name'], ['lastName', 'Last name'], ['email', 'Email'], ['phone', 'Phone'],
      ['birthday', 'Birthday'], ['hometown', 'Hometown'], ['university', 'University'], ['universityOther', 'Other school'],
      ['year', 'Year'], ['organizations', 'Organizations'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'],
      ['interests', 'Interests'], ['referredBy', 'Referred by']],
    affiliate: [['fullName', 'Full name'], ['age', 'Age'], ['email', 'Email'], ['phone', 'Phone'], ['city', 'City'],
      ['province', 'Province / State'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['otherPlatforms', 'Other platforms'],
      ['experience', 'Done affiliate, ambassador or brand work before?'], ['notes', 'Anything else']],
  };
  // the words used for each inbox in empty states and delete prompts
  const NOUN = { brand: ['enquiry', 'enquiries'], talent: ['application', 'applications'], affiliate: ['sign-up', 'sign-ups'] };

  let submissions = null;       // null = inbox not available on the server
  let unread = { brand: 0, talent: 0, affiliate: 0 };
  let inboxFilter = 'all';
  let inboxQuery = '';
  let openNext = null;          // a message picked on the dashboard: opened once its inbox is on screen
  const openBrands = new Set(); // brands left open, so an upload doesn't close the one you're working on

  let brands = [];
  let ambassadors = null;       // null = roster not available on the server
  let current = 'dashboard';

  // ---------- helpers ----------
  let toastTimer = null;
  function toast(msg, isError) {
    toastEl.textContent = msg;
    toastEl.classList.toggle('err', !!isError);
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  async function api(url, options) {
    let res;
    try {
      res = await fetch(url, Object.assign({ credentials: 'same-origin' }, options));
    } catch (netErr) {
      throw new Error('Could not reach the server. Is it still running?');
    }
    const type = res.headers.get('content-type') || '';
    if (!type.includes('application/json')) {
      throw new Error(`Server returned ${res.status} (not JSON). Open the site at http://localhost:3000/admin, not as a file.`);
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty body is fine */ }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
    return data;
  }

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  const isSlot = (b) => b.name.indexOf(SLOT_PREFIX) === 0;
  const brandByName = (name) => brands.find((b) => b.name === name);
  const mediaUrl = (m) => '/media/' + m.filename;

  // the file the public site actually shows for a slot
  function activeFor(media) {
    const v = media.find((m) => m.kind === 'video');
    const p = media.find((m) => m.kind === 'photo');
    return { video: v || null, photo: p || null };
  }

  const svg = (path, size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
  const X_ICON = svg('<path d="M6 6l12 12M18 6L6 18"/>', 14);

  // An "are you sure" window. Resolves true only for the yes button; Cancel, Esc, a click
  // outside and leaving the page all mean no. The other admin scripts use it too.
  function ask(title, text, yes) {
    return new Promise((resolve) => {
      const back = document.activeElement;
      const wrap = el('div', 'ask', `<div class="ask-box" role="alertdialog" aria-modal="true" aria-labelledby="askT" aria-describedby="askP">
        <h2 id="askT"></h2><p id="askP"></p>
        <div class="ask-foot"><button class="btn ghost" type="button" data-no>Cancel</button><button class="btn" type="button" data-yes></button></div></div>`);
      wrap.querySelector('h2').textContent = title;
      wrap.querySelector('p').textContent = text;
      const no = wrap.querySelector('[data-no]'), ok = wrap.querySelector('[data-yes]');
      ok.textContent = yes;
      const done = (answer) => {
        document.removeEventListener('keydown', onKey, true);
        window.removeEventListener('hashchange', cancel);
        wrap.remove();
        if (back && back.isConnected) back.focus({ preventScroll: true });
        resolve(answer);
      };
      const cancel = () => done(false);
      // first in line for the keys, so Esc doesn't also close what's underneath
      const onKey = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); cancel(); }
        else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === no ? ok : no).focus(); }
      };
      no.addEventListener('click', cancel);
      ok.addEventListener('click', () => done(true));
      wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) { e.preventDefault(); cancel(); } });
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('hashchange', cancel);
      document.body.appendChild(wrap);
      no.focus();
    });
  }
  window.CCAsk = ask;

  // ---------- session ----------
  async function checkSession() {
    gate.hidden = true;                    // so someone already signed in doesn't see it flash past
    try {
      const { signedIn } = await api('/api/admin/session');
      if (signedIn) { showApp(); return; }
    } catch (e) { /* show the gate */ }
    gate.hidden = false;
    passcode.focus();
  }

  function showApp() {
    gate.hidden = true;
    app.hidden = false;
    route();
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    gateError.textContent = '';
    try {
      await api('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.value }),
      });
      passcode.value = '';
      showApp();
    } catch (err) { gateError.textContent = err.message; }
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  });

  // ---------- sidebar / routing ----------
  const toggle = document.getElementById('sideToggle');
  const scrim = document.getElementById('sideScrim');
  toggle.addEventListener('click', () => app.classList.toggle('side-open'));
  scrim.addEventListener('click', () => app.classList.remove('side-open'));

  function route() {
    const key = (location.hash || '#dashboard').slice(1);
    current = VIEWS[key] ? key : 'dashboard';
    document.querySelectorAll('#sideNav a').forEach((a) => {
      const on = a.dataset.view === current;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const v = VIEWS[current];
    viewTitle.textContent = v.title;
    crumb.textContent = v.crumb;
    crumbPage.textContent = v.title;
    document.title = v.title + ' | Admin | Campus Creators';
    viewDesc.textContent = v.desc;
    app.classList.remove('side-open');
    load();
    // pages that have a guided tour get the "Take a tour" button (admin-tour.js)
    if (window.CCTour) window.CCTour.viewChanged(VIEWS[current].discovered && DISCOVERED_COMING_SOON ? '' : current);
  }
  window.addEventListener('hashchange', route);

  async function loadSubmissions() {
    try {
      const data = await api('/api/admin/submissions');
      submissions = data.submissions || [];
      unread = Object.assign({ brand: 0, talent: 0, affiliate: 0 }, data.unread || {});
    } catch (e) {
      submissions = null;
      unread = { brand: 0, talent: 0, affiliate: 0 };
    }
    document.querySelectorAll('[data-badge]').forEach((b) => {
      const n = unread[b.dataset.badge] || 0;
      b.textContent = n;
      b.hidden = !n;
    });
  }

  let cases = null;             // null = case studies not available on the server
  async function loadCases() {
    try {
      const data = await api('/api/admin/cases');
      cases = data.cases || [];
      GROUPS.work.slots = cases.map((c) => ['slot-work-' + c.id, c.title]);
    } catch (e) {
      cases = null;
    }
  }

  async function loadRoster() {
    try {
      const data = await api('/api/admin/roster');
      ambassadors = data.ambassadors || [];
      GROUPS.roster.slots = ambassadors.map((p) => ['slot-roster-' + p.id, p.name]);
    } catch (e) {
      ambassadors = null;
    }
  }

  async function load() {
    view.innerHTML = '<p class="loading">Loading…</p>';
    try {
      const [data] = await Promise.all([api('/api/admin/brands'), loadSubmissions(), loadRoster(), loadCases()]);
      brands = data.brands || [];
      if (window.CCDiscovered && !DISCOVERED_COMING_SOON) window.CCDiscovered.badge(api);
      render();
    } catch (err) {
      view.innerHTML = '<p class="loading"></p>';
      view.firstChild.textContent = err.message;
    }
  }

  function render() {
    view.innerHTML = '';
    if (VIEWS[current].discovered) {
      if (DISCOVERED_COMING_SOON) { view.appendChild(el('div', 'notice', '<h3>Coming soon</h3>')); return; }
      if (window.CCDiscovered) window.CCDiscovered.render({ api, el, toast, view, rerender: render });
      else view.appendChild(el('p', 'loading', 'Discovered creators didn\u2019t load. Check js/admin-discovered.js is on the server.'));
      return;
    }
    if (VIEWS[current].reports) {
      if (window.CCReports) window.CCReports.render({ api, el, toast, view, rerender: () => { view.innerHTML = ''; render(); } });
      else view.appendChild(el('p', 'loading', 'Brand reports didn\u2019t load. Check js/admin-reports.js is on the server.'));
      return;
    }
    if (current === 'dashboard') renderDashboard();
    else if (current === 'brands') renderBrands();
    else if (VIEWS[current].inbox) renderInbox(VIEWS[current].inbox);
    else if (current === 'roster' && ambassadors) renderRoster();
    else if (current === 'work' && cases) renderCases();
    else if (current === 'roster') {
      view.appendChild(el('div', 'notice', `<h3>Add / edit / delete isn't available yet</h3>
        <p>The server hasn't loaded <code>roster.js</code>. Put <code>roster.js</code> and the new <code>server.js</code> in the main project folder, then restart the server (or push to GitHub for the live site).</p>`));
      view.lastChild.style.marginBottom = '20px';
      renderSlots(GROUPS[current]);
    }
    else renderSlots(GROUPS[current]);
  }

  // ---------- dashboard ----------
  function renderDashboard() {
    const realBrands = brands.filter((b) => !isSlot(b));
    const brandFiles = realBrands.reduce((n, b) => n + b.media.length, 0);
    const brandVideos = realBrands.reduce((n, b) => n + b.media.filter((m) => m.kind === 'video').length, 0);
    let slotsTotal = 0, slotsFilled = 0;
    Object.values(GROUPS).forEach((g) => g.slots.forEach(([key]) => {
      slotsTotal++;
      const b = brandByName(key);
      if (b && b.media.length) slotsFilled++;
    }));

    const waiting = submissions ? submissions.filter((s) => !s.read).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) : [];
    const withMedia = realBrands.filter((b) => b.media.length).length;

    const stats = el('div', 'stats');
    [
      ['Unread messages', submissions ? waiting.length : '\u2013', submissions ? 'Across all three inboxes' : 'Inbox isn\u2019t connected', waiting.length > 0],
      ['Photo and video spots filled', slotsFilled + ' of ' + slotsTotal, slotsTotal > slotsFilled ? (slotsTotal - slotsFilled) + ' still empty' : 'All filled'],
      ['Brands', realBrands.length, withMedia + ' with photos or videos'],
      ['Brand files', brandFiles, brandVideos + ' video' + (brandVideos === 1 ? '' : 's') + ', ' + (brandFiles - brandVideos) + ' photo' + (brandFiles - brandVideos === 1 ? '' : 's')],
    ].forEach(([label, num, note, hot]) => {
      const s = el('div', 'stat' + (hot ? ' hot' : ''));
      s.append(el('span', null, label), el('strong', null, String(num)), el('small', null, note));
      stats.appendChild(s);
    });
    view.appendChild(stats);

    const cardOf = (title, note) => {
      const c = el('section', 'card', '<header><h2></h2><span></span></header>');
      c.querySelector('h2').textContent = title;
      c.querySelector('header span').textContent = note || '';
      return c;
    };
    const line = (key, cls, html) => { const a = el('a', 'ln ' + cls, html); a.href = '#' + key; return a; };
    const cols = el('div', 'dash'), left = el('div', 'stack');

    if (submissions) {
      // the newest unread messages; clicking one opens it in its inbox
      const latest = cardOf('Waiting for you', waiting.length > 5 ? 'Newest 5 of ' + waiting.length : '');
      waiting.slice(0, 5).forEach((s) => {
        const a = line('inbox-' + s.type, 'ln-msg', '<div><b></b><small></small></div><span class="rt"></span>');
        a.querySelector('b').textContent = nameOf(s);
        a.querySelector('small').textContent = [VIEWS['inbox-' + s.type].title, summaryOf(s), previewOf(s)].filter(Boolean).join(' \u00b7 ');
        a.querySelector('.rt').textContent = fmtDate(s.createdAt);
        a.addEventListener('click', () => { inboxFilter = 'all'; inboxQuery = ''; openNext = s.id; });
        latest.appendChild(a);
      });
      if (!waiting.length) latest.appendChild(el('p', 'quiet', '<b>You\u2019re all caught up</b>New messages show up here.'));
      const boxes = cardOf('Inboxes');
      ['brand', 'talent', 'affiliate'].forEach((t) => {
        const total = submissions.filter((s) => s.type === t).length;
        boxes.appendChild(line('inbox-' + t, 'ln-box', `<b>${VIEWS['inbox-' + t].title}</b><span class="rt">${unread[t] ? `<span class="need">${unread[t]} unread</span> of ${total}` : total ? `${total}, all read` : 'None yet'}</span>`));
      });
      left.append(latest, boxes);
      cols.appendChild(left);
    }

    const site = cardOf('Site photos and videos', 'Spots filled');
    const rows = [['brands', withMedia, realBrands.length]];
    Object.keys(GROUPS).forEach((k) => rows.push([k, GROUPS[k].slots.filter(([key]) => { const b = brandByName(key); return b && b.media.length; }).length, GROUPS[k].slots.length]));
    rows.forEach(([key, done, total]) => {
      const pct = total ? Math.round((done / total) * 100) : 0;
      site.appendChild(line(key, 'ln-sec', `<div><b>${VIEWS[key].title}</b><small>${VIEWS[key].crumb}</small></div>
        <div class="ov-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
        <span class="rt">${total && done === total ? '<span class="done">All filled</span>' : total ? `${done} of ${total}` : 'None yet'}</span>`));
    });
    cols.appendChild(site);
    view.appendChild(cols);
  }

  // ---------- inbox ----------
  function fmtDate(iso) {
    const d = new Date(iso);
    const today = new Date();
    const same = d.toDateString() === today.toDateString();
    return same ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
  }

  const nameOf = (s) => { const d = s.data || {}; return d.fullName || [d.firstName, d.lastName].filter(Boolean).join(' ') || '(no name)'; };
  function summaryOf(s) {
    const d = s.data || {};
    return s.type === 'brand'
      ? [d.company, d.budget].filter(Boolean).join(' \u00b7 ')
      : s.type === 'affiliate'
        ? [[d.city, d.province].filter(Boolean).join(', '), d.age ? 'Age ' + d.age : ''].filter(Boolean).join(' \u00b7 ')
        : [d.university === 'Other' && d.universityOther ? d.universityOther : d.university, d.year].filter(Boolean).join(' \u00b7 ');
  }
  function previewOf(s) {
    const d = s.data || {};
    return s.type === 'brand' ? (d.message || '')
      : s.type === 'affiliate' ? (d.experience ? 'Past brand work: ' + d.experience : '')
      : (Array.isArray(d.interests) ? d.interests.join(', ') : '');
  }

  function renderInbox(type) {
    if (!submissions) {
      view.innerHTML = `<div class="notice"><h3>Inbox isn't connected yet</h3>
        <p>The server needs the <code>submissions.js</code> module mounted before form responses can be stored and shown here.</p></div>`;
      return;
    }
    const all = submissions.filter((s) => s.type === type);

    const bar = el('div', 'inbox-bar');
    bar.innerHTML = `
      <div class="seg">
        <button type="button" data-f="all">All <span>${all.length}</span></button>
        <button type="button" data-f="unread">Unread <span>${all.filter((s) => !s.read).length}</span></button>
      </div>
      <input type="text" class="inbox-search" aria-label="Search ${VIEWS['inbox-' + type].title}" placeholder="Search name, email, ${{ brand: 'company', talent: 'school', affiliate: 'city' }[type]}…">
      <button class="btn danger bulk-del" type="button" hidden>Delete selected</button>
      <a class="btn ghost" href="/api/admin/submissions.csv?type=${type}">Export CSV</a>`;
    const selected = new Set();
    const bulkBtn = bar.querySelector('.bulk-del');
    function syncBulk() {
      bulkBtn.hidden = !selected.size;
      bulkBtn.textContent = `Delete selected (${selected.size})`;
    }
    bulkBtn.addEventListener('click', () => removeSubmissions(Array.from(selected), type));
    bar.querySelectorAll('.seg button').forEach((b) => {
      b.classList.toggle('on', b.dataset.f === inboxFilter);
      b.setAttribute('aria-pressed', String(b.dataset.f === inboxFilter));
      b.addEventListener('click', () => { inboxFilter = b.dataset.f; render(); view.querySelector('.seg .on').focus({ preventScroll: true }); });
    });
    const search = bar.querySelector('.inbox-search');
    search.value = inboxQuery;
    search.addEventListener('input', () => { inboxQuery = search.value; drawList(); });
    view.appendChild(bar);

    const list = el('div', 'inbox-list');
    view.appendChild(list);

    function drawList() {
      const q = inboxQuery.trim().toLowerCase();
      const rows = all.filter((s) => (inboxFilter === 'all' || !s.read) &&
        (!q || JSON.stringify(s.data).toLowerCase().indexOf(q) !== -1));
      list.innerHTML = '';
      if (!rows.length) {
        list.innerHTML = `<p class="inbox-empty loading">${all.length ? 'Nothing matches.' : 'No ' + NOUN[type][1] + ' yet.'}</p>`;
        return;
      }
      rows.forEach((s) => list.appendChild(inboxRow(s, type, selected, syncBulk)));
    }
    drawList();
    const picked = openNext && list.querySelector(`[data-id="${CSS.escape(String(openNext))}"]`);
    openNext = null;
    if (picked) { picked.querySelector('.msg-head').click(); picked.scrollIntoView({ block: 'nearest' }); picked.querySelector('.msg-open').focus({ preventScroll: true }); }
  }

  async function removeSubmissions(ids, type) {
    if (!ids.length) return;
    const label = ids.length === 1
      ? `this ${NOUN[type][0]}`
      : `${ids.length} ${NOUN[type][1]}`;
    if (!(await ask(`Delete ${label}?`, "This can't be undone.", 'Delete'))) return;
    let failed = 0;
    for (const id of ids) {
      try { await api('/api/admin/submissions/' + id, { method: 'DELETE' }); }
      catch (e) { failed++; }
    }
    toast(failed ? `${failed} could not be deleted.` : 'Deleted.', !!failed);
    load();
  }

  function inboxRow(s, type, selected, onSelect) {
    const d = s.data || {};
    const row = el('div', 'msg' + (s.read ? '' : ' unread'));
    row.dataset.id = s.id;
    row.innerHTML = `
      <div class="msg-head">
        <label class="msg-check"><input type="checkbox"></label>
        <span class="dot"></span>
        <div class="msg-who"><button class="msg-open" type="button" aria-expanded="false"><strong></strong></button><span class="msg-sub"></span></div>
        <p class="msg-preview"></p>
        <span class="msg-date">${fmtDate(s.createdAt)}</span>
        <button class="msg-trash" type="button" title="Delete" aria-label="Delete">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6.5h16M9 6.500V4.500h6v2M18 6.500l-.8 12.500a1 1 0 0 1-1 1H7.800a1 1 0 0 1-1-1L6 6.500M10 10.500v6M14 10.500v6"/></svg>
        </button>
      </div>
      <div class="msg-body"></div>`;
    row.querySelector('strong').textContent = nameOf(s);
    row.querySelector('.msg-check input').setAttribute('aria-label', 'Select ' + nameOf(s));
    row.querySelector('.msg-sub').textContent = [d.email, summaryOf(s)].filter(Boolean).join(' \u00b7 ');
    row.querySelector('.msg-preview').textContent = previewOf(s);

    const body = row.querySelector('.msg-body');
    const shown = Object.assign({}, d);
    if (type === 'talent' && (d.birthMonth || d.birthDay || d.birthYear)) {
      shown.birthday = [d.birthMonth, d.birthDay, d.birthYear].filter(Boolean).join(' ');
    }
    const dl = el('dl', 'msg-fields');
    FIELD_LABELS[type].forEach(([k, label]) => {
      let v = shown[k];
      if (!v || (Array.isArray(v) && !v.length)) return;
      const dt = el('dt'); dt.textContent = label;
      const dd = el('dd');
      if (Array.isArray(v)) {
        v.forEach((x) => { const t = el('span', 'tag'); t.textContent = x; dd.appendChild(t); });
      } else if (k === 'email') {
        const a = el('a'); a.href = 'mailto:' + v; a.textContent = v; dd.appendChild(a);
      } else if (/^https?:\/\//i.test(v)) {
        const a = el('a'); a.href = v; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; a.textContent = v; dd.appendChild(a);
      } else {
        dd.textContent = v;
      }
      if (k === 'message') dl.classList.add('has-message');
      dl.append(dt, dd);
    });
    body.appendChild(dl);

    const actions = el('div', 'msg-actions');
    const replySubject = type === 'brand' ? 'Re: your enquiry to Campus Creators'
      : type === 'affiliate' ? 'Your Campus Creators affiliate sign-up' : 'Your Campus Creators application';
    actions.innerHTML = `
      <a class="btn small" href="mailto:${encodeURIComponent(d.email || '')}?subject=${encodeURIComponent(replySubject)}">Reply by email</a>
      <button class="btn ghost small" type="button" data-act="toggle">${s.read ? 'Mark as unread' : 'Mark as read'}</button>
      <button class="msg-del" type="button" data-act="delete">Delete</button>
      <span class="msg-stamp">Received ${new Date(s.createdAt).toLocaleString()}</span>`;
    body.appendChild(actions);

    async function setRead(val) {
      try {
        await api('/api/admin/submissions/' + s.id, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ read: val }),
        });
        s.read = val;
        row.classList.toggle('unread', !val);
        actions.querySelector('[data-act=toggle]').textContent = val ? 'Mark as unread' : 'Mark as read';
        unread[s.type] = Math.max(0, unread[s.type] + (val ? -1 : 1));
        document.querySelectorAll(`[data-badge="${s.type}"]`).forEach((b) => { b.textContent = unread[s.type]; b.hidden = !unread[s.type]; });
      } catch (err) { toast(err.message, true); }
    }

    const check = row.querySelector('.msg-check input');
    check.checked = selected.has(s.id);
    row.classList.toggle('selected', check.checked);
    row.querySelector('.msg-check').addEventListener('click', (e) => e.stopPropagation());
    check.addEventListener('change', () => {
      if (check.checked) selected.add(s.id); else selected.delete(s.id);
      row.classList.toggle('selected', check.checked);
      onSelect();
    });
    row.querySelector('.msg-trash').addEventListener('click', (e) => {
      e.stopPropagation();
      removeSubmissions([s.id], type);
    });

    row.querySelector('.msg-head').addEventListener('click', () => {
      const open = row.classList.toggle('open');
      row.querySelector('.msg-open').setAttribute('aria-expanded', String(open));
      if (open && !s.read) setRead(true);
    });
    actions.querySelector('[data-act=toggle]').addEventListener('click', () => setRead(!s.read));
    actions.querySelector('[data-act=delete]').addEventListener('click', () => removeSubmissions([s.id], type));
    return row;
  }

  // ---------- uploads ----------
  function wireDrop(drop, input, onFiles) {
    drop.addEventListener('click', (e) => { if (e.target !== input) input.click(); });   // the keyboard presses the input itself
    // copy the FileList first: clearing input.value empties it, and the
    // upload may start only after an async slot-creation step
    input.addEventListener('change', () => {
      const list = Array.from(input.files);
      input.value = '';
      if (list.length) onFiles(list);
    });
    ['dragenter', 'dragover'].forEach((evt) => drop.addEventListener(evt, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((evt) => drop.addEventListener(evt, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => { const list = Array.from(e.dataTransfer.files); if (list.length) onFiles(list); });
  }

  function upload(brandId, files, progress) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      form.append('brandId', brandId);
      Array.from(files).forEach((f) => form.append('files', f));
      const bar = progress.querySelector('span');
      progress.classList.add('show');
      bar.style.width = '0%';
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/upload');
      xhr.withCredentials = true;
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) bar.style.width = Math.round((e.loaded / e.total) * 100) + '%';
      });
      xhr.addEventListener('load', () => {
        progress.classList.remove('show');
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || 'Upload failed.'));
      });
      xhr.addEventListener('error', () => { progress.classList.remove('show'); reject(new Error('Upload failed.')); });
      xhr.send(form);
    });
  }

  async function ensureBrand(name) {
    let b = brandByName(name);
    if (b) return b;
    await api('/api/admin/brands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await api('/api/admin/brands');
    brands = data.brands || [];
    b = brandByName(name);
    if (!b) throw new Error('Could not create a storage slot for this placeholder.');
    return b;
  }

  async function deleteMedia(m) {
    if (!(await ask('Delete this file?', "It comes off the site too. This can't be undone.", 'Delete'))) return;
    try {
      await api('/api/admin/media/' + m.id, { method: 'DELETE' });
      toast('Deleted.');
      load();
    } catch (err) { toast(err.message, true); }
  }

  function mediaThumb(m, badge) {
    const item = el('div', 'media-item');
    const src = mediaUrl(m);
    item.innerHTML = m.kind === 'video'
      ? `<video src="${src}" muted loop playsinline preload="metadata"></video>`
      : `<img src="${src}" alt="" loading="lazy">`;
    item.insertAdjacentHTML('beforeend',
      `<span class="media-kind">${badge || m.kind}</span>` +
      `<button class="media-del" type="button" title="Delete" aria-label="Delete this ${m.kind}">${X_ICON}</button>`);
    const vid = item.querySelector('video');
    if (vid) {
      item.addEventListener('mouseenter', () => vid.play().catch(() => {}));
      item.addEventListener('mouseleave', () => { vid.pause(); vid.currentTime = 0; });
    }
    item.querySelector('.media-del').addEventListener('click', (e) => { e.stopPropagation(); deleteMedia(m); });
    if (badge === 'in use' || badge === 'cover') item.classList.add('in-use');
    item.title = badge === 'cover' ? 'Used as the video cover' : badge === 'in use' ? 'Shown on the site' : 'Not currently shown';
    return item;
  }

  // ---------- Campus Ambassadors: add / edit / delete ----------
  function ambForm(values, submitLabel, onSubmit, onCancel) {
    const f = el('form', 'amb-form');
    f.innerHTML = `
      <label class="fld"><span>Name</span><input type="text" name="name" placeholder="e.g. Maya R." maxlength="60" required></label>
      <label class="fld"><span>Focus</span><input type="text" name="focus" placeholder="e.g. Lifestyle" maxlength="40"></label>
      <label class="fld"><span>School</span><input type="text" name="school" placeholder="e.g. UofT" maxlength="60"></label>
      <div class="amb-form-actions">
        <button class="btn small" type="submit"></button>
        <button class="btn ghost small" type="button" data-cancel>Cancel</button>
      </div>`;
    ['name', 'focus', 'school'].forEach((k) => { f.elements[k].value = values[k] || ''; });
    f.querySelector('[type=submit]').textContent = submitLabel;
    f.querySelector('[data-cancel]').addEventListener('click', onCancel);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = { name: f.elements.name.value.trim(), focus: f.elements.focus.value.trim(), school: f.elements.school.value.trim() };
      if (!data.name) return;
      onSubmit(data);
    });
    return f;
  }

  // ---------- The Work: case studies (add / edit / publish / delete) ----------
  function caseForm(values, submitLabel, onSubmit, onCancel) {
    const f = el('form', 'amb-form case-form');
    f.innerHTML = `
      <label class="fld"><span>Title</span><input type="text" name="title" placeholder="e.g. Beverage launch" maxlength="80" required></label>
      <label class="fld"><span>Status label</span><input type="text" name="flag" placeholder="e.g. Case study, In progress" maxlength="40"></label>
      <label class="fld wide"><span>Description</span><textarea name="desc" placeholder="One or two lines on what you did or the results" maxlength="400" rows="3"></textarea></label>
      <label class="case-pub"><input type="checkbox" name="published"> Published (show on the site)</label>
      <div class="amb-form-actions">
        <button class="btn small" type="submit"></button>
        <button class="btn ghost small" type="button" data-cancel>Cancel</button>
      </div>`;
    f.elements.title.value = values.title || '';
    f.elements.flag.value = values.flag || '';
    f.elements.desc.value = values.desc || '';
    f.elements.published.checked = !!values.published;
    f.querySelector('[type=submit]').textContent = submitLabel;
    f.querySelector('[data-cancel]').addEventListener('click', onCancel);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = {
        title: f.elements.title.value.trim(), flag: f.elements.flag.value.trim(),
        desc: f.elements.desc.value.trim(), published: f.elements.published.checked,
      };
      if (!data.title) return;
      onSubmit(data);
    });
    return f;
  }

  function renderCases() {
    const live = cases.filter((c) => c.published).length;
    const bar = el('div', 'amb-bar');
    bar.innerHTML = `<button class="btn small" type="button">+ Add case study</button>
      <span class="amb-count">${cases.length} case stud${cases.length === 1 ? 'y' : 'ies'} · ${live} published${live ? '' : ' (section hidden on the site)'}</span>`;
    view.appendChild(bar);
    const addWrap = el('div', 'amb-add');
    addWrap.hidden = true;
    addWrap.appendChild(caseForm({ flag: 'Case study' }, 'Add case study', async (data) => {
      try {
        await api('/api/admin/cases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        toast(`"${data.title}" added. Upload its cover below.`);
        load();
      } catch (err) { toast(err.message, true); }
    }, () => { addWrap.hidden = true; }));
    bar.querySelector('button').addEventListener('click', () => {
      addWrap.hidden = !addWrap.hidden;
      if (!addWrap.hidden) addWrap.querySelector('input').focus();
    });
    view.appendChild(addWrap);

    if (!cases.length) { view.appendChild(el('p', 'empty', 'No case studies yet. Add one above.')); return; }

    const grid = el('div', 'slot-grid wide');
    cases.forEach((c, i) => {
      const card = slotCard('slot-work-' + c.id, c.title, i, GROUPS.work.ratio);
      const pill = card.querySelector('.pill');
      const pub = el('span', 'pill ' + (c.published ? 'live' : 'empty'));
      pub.textContent = c.published ? 'Published' : 'Draft';
      pill.after(pub);
      const sub = el('p', 'amb-sub');
      sub.textContent = [c.flag, c.desc].filter(Boolean).join(' · ') || 'No description yet';
      card.querySelector('.slot-meta').after(sub);
      const actions = el('div', 'amb-actions');
      actions.innerHTML = '<button class="btn ghost small" type="button" data-edit>Edit</button>' +
        `<button class="btn ghost small" type="button" data-pub>${c.published ? 'Unpublish' : 'Publish'}</button>` +
        '<button class="amb-del" type="button" data-del>Delete</button>';
      sub.after(actions);
      const patch = async (data, msg) => {
        try {
          await api('/api/admin/cases/' + c.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
          toast(msg); load();
        } catch (err) { toast(err.message, true); }
      };
      actions.querySelector('[data-pub]').addEventListener('click', () => patch({ published: !c.published }, c.published ? 'Unpublished.' : 'Published. It now shows on the site.'));
      actions.querySelector('[data-edit]').addEventListener('click', () => {
        actions.hidden = true;
        const form = caseForm(c, 'Save', (data) => patch(data, 'Saved.'), () => { form.remove(); actions.hidden = false; });
        actions.after(form);
        form.querySelector('input').focus();
      });
      actions.querySelector('[data-del]').addEventListener('click', async () => {
        if (!(await ask(`Delete "${c.title}"?`, "Its photos and videos are deleted too. This can't be undone.", 'Delete'))) return;
        try {
          await api('/api/admin/cases/' + c.id, { method: 'DELETE' });
          const slot = brandByName('slot-work-' + c.id);
          if (slot) await api('/api/admin/brands/' + slot.id, { method: 'DELETE' }).catch(() => {});
          toast('Deleted.'); load();
        } catch (err) { toast(err.message, true); }
      });
      grid.appendChild(card);
    });
    view.appendChild(grid);
  }

  function renderRoster() {
    const bar = el('div', 'amb-bar');
    bar.innerHTML = `<button class="btn small" type="button">+ Add ambassador</button>
      <span class="amb-count">${ambassadors.length} ambassador${ambassadors.length === 1 ? '' : 's'}</span>`;
    const addBtn = bar.querySelector('button');
    view.appendChild(bar);

    const addWrap = el('div', 'amb-add');
    addWrap.hidden = true;
    addWrap.appendChild(ambForm({}, 'Add ambassador', async (data) => {
      try {
        await api('/api/admin/roster', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        toast(`${data.name} added. Upload their photo or video below.`);
        load();
      } catch (err) { toast(err.message, true); }
    }, () => { addWrap.hidden = true; }));
    addBtn.addEventListener('click', () => {
      addWrap.hidden = !addWrap.hidden;
      if (!addWrap.hidden) addWrap.querySelector('input').focus();
    });
    view.appendChild(addWrap);

    if (!ambassadors.length) {
      view.appendChild(el('p', 'empty', 'No ambassadors yet. Add one above.'));
      return;
    }

    const grid = el('div', 'slot-grid');
    ambassadors.forEach((p, i) => {
      const card = slotCard('slot-roster-' + p.id, p.name, i, GROUPS.roster.ratio);
      const meta = card.querySelector('.slot-meta');
      const sub = el('p', 'amb-sub');
      sub.textContent = [p.focus, p.school].filter(Boolean).join(' \u00b7 ') || 'No focus or school yet';
      meta.after(sub);

      const actions = el('div', 'amb-actions');
      actions.innerHTML = '<button class="btn ghost small" type="button" data-edit>Edit</button>' +
        '<button class="amb-del" type="button" data-del>Delete</button>';
      sub.after(actions);

      actions.querySelector('[data-edit]').addEventListener('click', () => {
        actions.hidden = true;
        const form = ambForm(p, 'Save', async (data) => {
          try {
            await api('/api/admin/roster/' + p.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
            toast('Saved.');
            load();
          } catch (err) { toast(err.message, true); }
        }, () => { form.remove(); actions.hidden = false; });
        actions.after(form);
        form.querySelector('input').focus();
      });

      actions.querySelector('[data-del]').addEventListener('click', async () => {
        if (!(await ask(`Delete ${p.name}?`, "Their photos and videos are deleted too. This can't be undone.", 'Delete'))) return;
        try {
          await api('/api/admin/roster/' + p.id, { method: 'DELETE' });
          const slot = brandByName('slot-roster-' + p.id);
          if (slot) await api('/api/admin/brands/' + slot.id, { method: 'DELETE' }).catch(() => {});
          toast(`${p.name} deleted.`);
          load();
        } catch (err) { toast(err.message, true); }
      });

      grid.appendChild(card);
    });
    view.appendChild(grid);
  }

  // ---------- placeholder slots ----------
  function renderSlots(group) {
    const grid = el('div', 'slot-grid');
    group.slots.forEach(([key, label], i) => grid.appendChild(slotCard(key, label, i, group.ratio)));
    view.appendChild(grid);
  }

  function slotCard(key, label, index, ratio) {
    const b = brandByName(key);
    const media = b ? b.media : [];
    const act = activeFor(media);
    const status = act.video ? 'Video' : act.photo ? 'Photo' : 'Empty';

    const card = el('div', 'slot' + (media.length ? ' filled' : ''));
    card.innerHTML = `
      <div class="slot-preview" style="aspect-ratio:${ratio}">
        <span class="slot-num">${index + 1}</span>
        <div class="slot-empty">
          ${svg('<path d="M12 16V5M7.5 9.500L12 5l4.500 4.500M5 16.500v1.500a1.500 1.500 0 0 0 1.500 1.500h11a1.500 1.500 0 0 0 1.500-1.500v-1.500"/>', 20)}
          <p>Drop a photo or video</p>
        </div>
        <input type="file" class="vh" multiple accept="${ACCEPT}">
      </div>
      <div class="progress"><span></span></div>
      <div class="slot-meta">
        <h3></h3>
        <span class="pill ${status.toLowerCase()}">${status}</span>
      </div>
      <div class="slot-files"></div>`;
    card.querySelector('h3').textContent = label;
    card.querySelector('input').setAttribute('aria-label', 'Add a photo or video to ' + label);

    const preview = card.querySelector('.slot-preview');
    const input = card.querySelector('input');
    const progress = card.querySelector('.progress');

    if (act.video || act.photo) {
      const shown = act.video || act.photo;
      const node = shown.kind === 'video'
        ? Object.assign(document.createElement('video'), { src: mediaUrl(shown), muted: true, loop: true, playsInline: true, autoplay: true })
        : Object.assign(document.createElement('img'), { src: mediaUrl(shown), alt: '' });
      if (shown.kind === 'video' && act.photo) node.poster = mediaUrl(act.photo);
      node.className = 'slot-media';
      preview.prepend(node);
      preview.insertAdjacentHTML('beforeend', '<span class="slot-replace">Add / replace</span>');
    }

    wireDrop(preview, input, async (files) => {
      try {
        const brand = await ensureBrand(key);
        const res = await upload(brand.id, files, progress);
        toast(`Uploaded ${res.added ? res.added.length : ''} file(s) to ${label}.`);
        load();
      } catch (err) { toast(err.message, true); }
    });

    const filesEl = card.querySelector('.slot-files');
    if (media.length) {
      media.forEach((m) => {
        let badge = m.kind;
        if (act.video && m.id === act.video.id) badge = 'in use';
        else if (m.kind === 'photo' && act.photo && m.id === act.photo.id) badge = act.video ? 'cover' : 'in use';
        filesEl.appendChild(mediaThumb(m, badge));
      });
    }
    return card;
  }

  // ---------- Creators in Action (brands) ----------
  function renderBrands() {
    const add = el('div', 'add-brand');
    add.innerHTML = '<input type="text" aria-label="New brand name" placeholder="Add a new brand…"><button class="btn" type="button">Add brand</button>';
    const addInput = add.querySelector('input');
    const addBtn = add.querySelector('button');
    async function addBrand() {
      const name = addInput.value.trim();
      if (!name) return;
      if (name.toLowerCase().indexOf(SLOT_PREFIX) === 0) { toast('That name is reserved.', true); return; }
      try {
        await api('/api/admin/brands', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        toast('Brand added.');
        load();
      } catch (err) { toast(err.message, true); }
    }
    addBtn.addEventListener('click', addBrand);
    addInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addBrand(); });
    view.appendChild(add);

    const list = el('div', 'brand-list');
    const real = brands.filter((b) => !isSlot(b));
    if (!real.length) list.innerHTML = '<p class="loading">No brands yet. Add one above.</p>';
    real.forEach((brand) => list.appendChild(brandCard(brand)));
    view.appendChild(list);
  }

  function brandCard(brand) {
    const photos = brand.media.filter((m) => m.kind === 'photo').length;
    const videos = brand.media.filter((m) => m.kind === 'video').length;
    const card = el('div', 'brand');
    card.innerHTML = `
      <div class="brand-head">
        <div class="brand-title">
          <h3><button class="brand-open" type="button" aria-expanded="false"></button></h3>
          <span class="brand-count">${brand.media.length ? `${photos} photo${photos === 1 ? '' : 's'} · ${videos} video${videos === 1 ? '' : 's'}` : 'Nothing uploaded yet'}</span>
        </div>
        <div class="brand-actions">
          <button class="brand-del" type="button">Remove</button>
          <span class="brand-chevron">${svg('<path d="M6 9l6 6 6-6"/>', 16)}</span>
        </div>
      </div>
      <div class="brand-body">
        <div class="drop">
          <input type="file" class="vh" multiple accept="${ACCEPT}" aria-label="Add photos or videos">
          <p>Drop files here, or click to choose</p>
          <small>JPG, PNG, WEBP, MP4, MOV, WEBM. Vertical crops work best.</small>
        </div>
        <div class="progress"><span></span></div>
        <div class="media-grid"></div>
      </div>`;
    const openBtn = card.querySelector('.brand-open');
    openBtn.textContent = brand.name;
    const setOpen = (open) => {
      card.classList.toggle('open', open);
      openBtn.setAttribute('aria-expanded', String(open));
      if (open) openBrands.add(brand.id); else openBrands.delete(brand.id);
    };
    setOpen(openBrands.has(brand.id));

    card.querySelector('.brand-head').addEventListener('click', (e) => {
      if (e.target.closest('.brand-del')) return;
      setOpen(!card.classList.contains('open'));
    });
    card.querySelector('.brand-del').addEventListener('click', async () => {
      if (!(await ask(`Remove "${brand.name}"?`, "All its photos and videos are deleted too. This can't be undone.", 'Remove'))) return;
      try {
        await api('/api/admin/brands/' + brand.id, { method: 'DELETE' });
        toast('Brand removed.');
        load();
      } catch (err) { toast(err.message, true); }
    });

    const grid = card.querySelector('.media-grid');
    if (!brand.media.length) grid.innerHTML = '<p class="empty">Nothing uploaded yet.</p>';
    brand.media.forEach((m) => grid.appendChild(mediaThumb(m)));

    const progress = card.querySelector('.progress');
    wireDrop(card.querySelector('.drop'), card.querySelector('.drop input'), async (files) => {
      try {
        const res = await upload(brand.id, files, progress);
        toast(`Uploaded ${res.added ? res.added.length : ''} file(s).`);
        load();
      } catch (err) { toast(err.message, true); }
    });
    return card;
  }

  checkSession();
})();
