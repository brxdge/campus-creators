// ============================================================
// Admin > Creators > Discovered creators
// What the separate Creator Search app sent to this website, as a clean list
// (or cards) you can scan, open and act on:
//   - a row per creator: photo, name, @handle, followers, email, status
//   - click a creator for the full picture in a side panel: bio, stats, links,
//     email (found in the bio, sent by Creator Search, or typed in), outreach
//   - "Email" opens a ready-made, editable message; "Send" emails the creator
//     from the website and remembers who has been emailed. Nothing is ever
//     sent unless someone presses Send.
// Private: only shown here, never on the public site.
// Loaded after admin.js, which calls render() and badge() through
// window.CCDiscovered.
// ============================================================
(function () {
  'use strict';
  const PAGE = 40;
  const VIEW_KEY = 'cc-dc-view';
  let data = null;                 // last response from /api/admin/discovered
  let filter = 'all';              // all | new | email | emailed
  let collection = '';             // '' = every collection
  let sort = 'newest';             // newest | followers | name
  let query = '';
  let shown = PAGE;                // how many rows the list is asked to show
  let rowsNow = [];                // the filtered, sorted creators behind the list
  let rendered = 0;                // how many of rowsNow are on screen
  let watcher = null;              // loads the next batch when the bottom of the list comes into view
  let navIds = [];                 // creators the side panel's previous / next buttons walk through
  let mode = 'list';               // list | cards
  let H = null;
  let ui = {};                     // the elements of the current screen
  let openId = null;               // creator shown in the side panel
  let composer = null;             // state of the email window while it is open
  let panelReturn = null;          // where focus goes when the side panel closes
  const selected = new Set();

  try { if (localStorage.getItem(VIEW_KEY) === 'cards') mode = 'cards'; } catch (e) { /* private mode: default view */ }

  function api(url, body, method) {
    const opt = { method: method || (body ? 'POST' : 'GET'), credentials: 'same-origin' };
    if (body) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(body); }
    return H.api(url, opt);
  }

  // ---------- small helpers ----------
  const svg = (inner, w, extra) => '<svg viewBox="0 0 24 24" width="' + (w || 16) + '" height="' + (w || 16) + '" fill="none" stroke="currentColor" stroke-width="' + (extra || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const ICON = {
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6.5L20.5 7"/>', 15),
    out: svg('<path d="M7 17 17 7M8 7h9v9"/>', 14, 2.2),
    link: svg('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>', 15),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>', 16),
    check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 14, 3),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>', 18, 2.2),
    cards: svg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'),
    list: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    youtube: svg('<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.5 9.5v5l4-2.5z"/>', 16),
    tiktok: svg('<path d="M14 4v10.2a3.2 3.2 0 1 1-3.2-3.2"/><path d="M14 4c.4 2.3 1.9 3.8 4.2 4"/>', 16),
    copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>', 15),
    spark: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.7 5.5-4.7s4.9 1.7 5.5 4.7"/><path d="M17 8.5v5M14.5 11h5"/>', 26, 1.8),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 16),
    prev: svg('<path d="m15 5-7 7 7 7"/>', 16, 2.4),
    next: svg('<path d="m9 5 7 7-7 7"/>', 16, 2.4),
    refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', 14, 2.2),
    send: svg('<path d="M21 3 10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"/>', 15),
  };
  const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
  function short(n) {
    if (!isNum(n)) return '–';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return String(n);
  }
  const full = (n) => (isNum(n) ? n.toLocaleString() : '');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayOnly(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const y = d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear();
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + y;
  }
  const whenLong = (iso) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  function ago(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    const d = Math.round(s / 86400);
    return d === 1 ? 'yesterday' : d + ' days ago';
  }
  function initials(c) {
    const first = (w) => (Array.from(w).find((ch) => /[\p{L}\p{N}]/u.test(ch)) || '');
    const fromName = String(c.nickname || '').split(/\s+/).map(first).filter(Boolean).slice(0, 2).join('');
    if (fromName) return fromName.toUpperCase();
    return String(c.handle).replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  }
  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(cls, html, label) {
    const b = node('button', cls);
    b.type = 'button';
    if (html != null) b.innerHTML = html;
    if (label) b.setAttribute('aria-label', label);
    return b;
  }
  function link(href, html, cls) {
    const a = node('a', cls);
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow';
    if (html != null) a.innerHTML = html;
    return a;
  }
  const barePath = (href) => String(href).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  const byId = (id) => (data ? data.items.find((c) => c.id === id) : null);
  const displayName = (c) => c.nickname || c.handle;
  async function copyText(text, done) {
    try { await navigator.clipboard.writeText(text); H.toast(done); }
    catch (e) { H.toast('Could not copy. Select the text by hand.', true); }
  }

  // sidebar badge: how many have not been opened yet
  function setBadge(n) {
    document.querySelectorAll('[data-dc-badge]').forEach((b) => { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; });
  }
  async function badge(adminApi) {
    try {
      const r = await adminApi('/api/admin/discovered/count');
      setBadge(r.unseen || 0);
    } catch (e) { /* server without the module, or signed out: no badge */ }
  }

  // ---------- the first name to greet someone with ----------
  // Display names are messy ("sasha | ugc creator 📍toronto", "TFA", "fashiondesignertoronto"),
  // so only a short, normal-looking first word is used; anything else becomes "there".
  const NOT_A_NAME = new Set(['the', 'official', 'ugc', 'creator', 'creators', 'toronto', 'canada', 'canadian', 'ontario', 'fashion', 'beauty',
    'fitness', 'food', 'travel', 'lifestyle', 'content', 'studio', 'shop', 'store', 'academy', 'school', 'club', 'team', 'media', 'agency', 'blog', 'daily',
    'vlogs', 'vlog', 'life', 'by', 'and', 'for', 'with', 'my', 'new', 'best']);
  function firstName(c) {
    const parts = String(c.nickname || '').normalize('NFKC').split(/[\s|·•,/\\\-–—:;()[\]{}@_.&+~*#"“”]+/u).filter(Boolean);
    for (const raw of parts) {
      const w = raw.replace(/[^\p{L}'’]/gu, '');
      if (w.length < 2 || w.length > 14) continue;
      if (/^\p{Lu}+$/u.test(w)) continue;                      // SHOUTING: a brand or an acronym
      if (NOT_A_NAME.has(w.toLowerCase())) continue;
      return /^\p{Ll}/u.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    }
    return 'there';
  }
  // which network a creator came from: Creator Search says "youtube" for a channel; everything older is TikTok
  const isYt = (c) => !!c && c.platform === 'youtube';
  const netName = (c) => (isYt(c) ? 'YouTube' : 'TikTok');
  function fill(text, c) {
    // the starting message talks about TikTok; for a YouTube channel it says YouTube instead (the team still edits it before sending)
    if (isYt(c)) text = String(text || '').replace(/\bTikTok\b/g, 'YouTube');
    return String(text || '').replace(/\{name\}/gi, firstName(c)).replace(/\{handle\}/gi, c.handle).replace(/\{nickname\}/gi, displayName(c));
  }

  // ---------- picture ----------
  function avatar(c, size) {
    const a = node('div', 'dc-ava dc-ava-' + (size || 'm'));
    const fallback = () => {
      let h = 0;
      for (const ch of String(c.handle)) h = (h * 31 + ch.charCodeAt(0)) % 360;
      a.style.setProperty('--h', h);
      a.textContent = initials(c);
      a.classList.add('dc-ava-none');
    };
    if (c.avatar) {
      const img = node('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = '/api/admin/discovered/' + c.id + '/avatar?v=' + (c.avatarAt || 0);
      img.addEventListener('error', () => { img.remove(); fallback(); });
      a.appendChild(img);
    } else fallback();
    return a;
  }

  // ---------- actions ----------
  async function remove(ids) {
    if (!ids.length) return;
    const label = ids.length === 1 ? 'this creator' : ids.length + ' creators';
    if (!(await window.CCAsk('Delete ' + label + '?', 'If Creator Search sends them again they will come back as new.', 'Delete'))) return;
    try {
      if (ids.length === 1) await api('/api/admin/discovered/' + ids[0], null, 'DELETE');
      else await api('/api/admin/discovered/delete', { ids });
      ids.forEach((id) => selected.delete(id));
      if (ids.includes(openId)) closePanel(true);
      H.toast(ids.length === 1 ? 'Deleted.' : ids.length + ' deleted.');
      await load(true);
    } catch (e) { H.toast(e.message, true); }
  }
  async function setSeen(c, val) {
    if (!!c.seen === val) return true;
    try {
      const r = await api('/api/admin/discovered/seen', { ids: [c.id], seen: val });
      c.seen = val;
      setBadge(r.unseen);
      syncCounts();
      refreshRow(c);
      if (ui.seenBtn && ui.seenBtn.isConnected && openId === c.id) ui.seenBtn.firstChild.textContent = c.seen ? 'Mark as new' : 'Mark as seen';
      return true;
    } catch (e) { H.toast(e.message, true); return false; }
  }
  async function setContacted(list, on) {
    try {
      const r = await api('/api/admin/discovered/contacted', { ids: list.map((c) => c.id), contacted: on });
      list.forEach((c) => {
        if (on) { c.contactedAt = r.contactedAt; c.contactedCount = (c.contactedCount || 0) + 1; c.seen = true; }
        else { c.contactedAt = ''; c.contactedCount = 0; }
        refreshRow(c);
      });
      setBadge(r.unseen);
      syncCounts();
      if (openId && list.some((c) => c.id === openId)) renderPanel();
      return true;
    } catch (e) { H.toast(e.message, true); return false; }
  }
  async function saveEmail(c, value) {
    try {
      const r = await api('/api/admin/discovered/' + c.id + '/email', { email: value });
      Object.assign(c, r.item);
      refreshRow(c);
      syncCounts();
      return true;
    } catch (e) { H.toast(e.message, true); return false; }
  }
  function pick(c, on) {
    if (on) selected.add(c.id); else selected.delete(c.id);
    syncBulk();
  }

  // ---------- pieces shared by rows, cards and the side panel ----------
  function checkbox(c, el) {
    const lab = node('label', 'dc-check');
    lab.title = 'Select';
    const box = node('input');
    box.type = 'checkbox';
    box.setAttribute('aria-label', 'Select ' + displayName(c));
    box.checked = selected.has(c.id);
    box.addEventListener('change', () => { el.classList.toggle('is-picked', box.checked); pick(c, box.checked); });
    lab.appendChild(box);
    return lab;
  }
  function emailChip(c) {
    if (!c.email) return node('span', 'dc-mail dc-mail-none', 'No email');
    const s = node('span', 'dc-mail');
    s.innerHTML = ICON.mail + '<span></span>';
    s.lastChild.textContent = c.email;
    s.title = c.email + (c.emailSource === 'bio' ? '\nFound in their bio' : c.emailSource === 'added' ? '\nAdded by your team' : '\nSent by Creator Search');
    return s;
  }
  function statusChip(c) {
    if (!c.contactedAt) return null;
    const s = node('span', 'dc-st', 'Emailed ' + dayOnly(c.contactedAt));
    s.title = 'Emailed ' + whenLong(c.contactedAt) + (c.contactedCount > 1 ? ' (' + c.contactedCount + ' times)' : '');
    return s;
  }
  function emailButton(c, small) {
    if (c.email) {
      const b = btn('btn dc-emailbtn' + (small ? ' small' : ''), ICON.mail + '<span>Email</span>');
      b.title = 'Write to ' + c.email;
      b.setAttribute('aria-label', 'Email ' + displayName(c));
      b.addEventListener('click', (e) => { e.stopPropagation(); openComposer([c], 0); });
      return b;
    }
    const b = btn('dc-addmail', '<span>Add email</span>');
    b.title = 'No email found. Add one if you have it.';
    b.addEventListener('click', (e) => { e.stopPropagation(); openPanel(c.id, { focusEmail: true }); });
    return b;
  }
  function tiktokButton(c) {
    const a = link(c.url, isYt(c) ? ICON.youtube : ICON.tiktok, 'dc-iconbtn');
    a.setAttribute('aria-label', 'Open ' + displayName(c) + ' on ' + netName(c));
    a.title = 'Open on ' + netName(c);
    a.addEventListener('click', (e) => { e.stopPropagation(); setSeen(c, true); });
    return a;
  }
  function openArea(c) {
    // the name is the one real button on a row, so the keyboard can open it
    const b = node('button', 'dc-open');
    b.type = 'button';
    const n = node('span', 'dc-name', displayName(c));
    n.dir = 'auto';
    b.appendChild(n);
    b.appendChild(node('span', 'dc-newpill', 'New'));
    b.addEventListener('click', (e) => { e.stopPropagation(); openPanel(c.id); });
    return b;
  }
  const interactive = (t) => !!(t.closest && t.closest('a,button,label,input,select,textarea'));

  // ---------- one creator, as a row ----------
  function row(c) {
    const el = node('article', 'dc-row' + (c.seen ? '' : ' is-new') + (selected.has(c.id) ? ' is-picked' : '') + (c.id === openId ? ' is-open' : ''));
    el.dataset.id = c.id;
    el.appendChild(checkbox(c, el));
    const av = avatar(c, 'm');
    av.classList.add('dc-ava-cell');
    el.appendChild(av);

    const who = node('div', 'dc-who');
    who.appendChild(openArea(c));
    who.appendChild(node('span', 'dc-handle', '@' + c.handle));
    el.appendChild(who);

    const sub = node('div', 'dc-sub');
    const fol = node('span', 'dc-fol');
    fol.innerHTML = '<b></b><span> followers</span>';
    fol.firstChild.textContent = short(c.followers);
    if (isNum(c.followers)) fol.title = full(c.followers) + ' followers';
    sub.appendChild(fol);
    sub.appendChild(emailChip(c));
    const st = statusChip(c);
    sub.appendChild(st || (c.email ? node('span', 'dc-st dc-st-none', 'Not emailed') : node('span', 'dc-st dc-st-empty')));
    el.appendChild(sub);

    const acts = node('div', 'dc-acts');
    acts.append(emailButton(c, true), tiktokButton(c));
    el.appendChild(acts);

    el.addEventListener('click', (e) => { if (!interactive(e.target)) openPanel(c.id); });
    return el;
  }

  // ---------- one creator, as a card ----------
  function card(c) {
    const el = node('article', 'dc-card' + (c.seen ? '' : ' is-new') + (selected.has(c.id) ? ' is-picked' : '') + (c.id === openId ? ' is-open' : ''));
    el.dataset.id = c.id;
    const top = node('div', 'dc-card-top');
    top.appendChild(avatar(c, 'l'));
    const who = node('div', 'dc-who');
    who.appendChild(openArea(c));
    who.appendChild(node('span', 'dc-handle', '@' + c.handle));
    const meta = node('span', 'dc-cardmeta', [isNum(c.followers) ? short(c.followers) + ' followers' : '', isNum(c.videos) ? short(c.videos) + ' videos' : ''].filter(Boolean).join(' · '));
    who.appendChild(meta);
    top.appendChild(who);
    top.appendChild(checkbox(c, el));
    el.appendChild(top);

    const bio = node('p', c.bio ? 'dc-bio' : 'dc-bio dc-bio-empty', c.bio || 'No bio');
    bio.dir = 'auto';
    el.appendChild(bio);

    const mailRow = node('div', 'dc-cardmail');
    mailRow.appendChild(emailChip(c));
    const st = statusChip(c);
    if (st) mailRow.appendChild(st);
    el.appendChild(mailRow);

    const acts = node('div', 'dc-acts');
    acts.append(emailButton(c, true), tiktokButton(c));
    el.appendChild(acts);

    el.addEventListener('click', (e) => { if (!interactive(e.target)) openPanel(c.id); });
    return el;
  }

  const build = (c) => (mode === 'cards' ? card(c) : row(c));
  function refreshRow(c) {
    if (!ui.list) return;
    const old = ui.list.querySelector('[data-id="' + c.id + '"]');
    if (!old) return;
    const fresh = build(c);
    const hadFocus = old.contains(document.activeElement);
    old.replaceWith(fresh);
    if (hadFocus) { const o = fresh.querySelector('.dc-open'); if (o) o.focus(); }
  }

  // ---------- the side panel ----------
  function ensurePanel() {
    if (ui.panel && ui.panel.isConnected) return;
    ui.scrim = node('div', 'dc-scrim');
    ui.scrim.addEventListener('click', () => closePanel());
    ui.panel = node('aside', 'dc-panel');
    ui.panel.setAttribute('role', 'dialog');
    ui.panel.setAttribute('aria-label', 'Creator details');
    ui.panel.tabIndex = -1;
    H.view.append(ui.scrim, ui.panel);
  }
  function openPanel(id, opts) {
    const c = byId(id);
    if (!c) return;
    ensurePanel();
    const wasOpen = ui.panel.classList.contains('open');
    const same = openId === id && wasOpen;
    if (!wasOpen) {
      // remember where to come back to; the row itself gets rebuilt, so note which creator and which control
      const a = document.activeElement;
      const holder = a && a.closest ? a.closest('[data-id]') : null;
      panelReturn = holder ? { id: holder.dataset.id, cls: String(a.className || '').split(' ')[0] || 'dc-open' } : { el: a };
      // the order the previous / next buttons follow. Fixed now, so a creator that just
      // turned "seen" doesn't vanish from a "New" list halfway through.
      navIds = visible().map((x) => x.id);
      if (!navIds.includes(id)) navIds.push(id);
    }
    const prev = openId;
    openId = id;
    renderPanel(opts);
    if (prev && prev !== id) ui.panel.scrollTop = 0;
    ui.panel.classList.add('open');
    ui.scrim.classList.add('open');
    if (prev && prev !== id) { const p = byId(prev); if (p) refreshRow(p); }
    refreshRow(c);
    if (!c.seen && !(opts && opts.peek)) setSeen(c, true);
    if (!same && !(opts && (opts.focusEmail || opts.keepFocus))) { const x = ui.panel.querySelector('.dc-panel-x'); if (x) x.focus({ preventScroll: true }); }
  }
  // previous (-1) or next (+1) creator in the list the panel was opened from
  function step(dir) {
    if (!ui.panel || !ui.panel.classList.contains('open')) return;
    const i = navIds.indexOf(openId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= navIds.length) return;
    showUpTo(j + 1);
    openPanel(navIds[j], { keepFocus: true });
    if (!ui.panel.contains(document.activeElement)) ui.panel.focus({ preventScroll: true });
    const r = ui.list && ui.list.querySelector('[data-id="' + navIds[j] + '"]');
    if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
  }
  function closePanel(silent) {
    if (!ui.panel) return;
    const id = openId;
    openId = null;
    navIds = [];
    ui.panel.classList.remove('open');
    ui.scrim.classList.remove('open');
    const c = id ? byId(id) : null;
    if (c) refreshRow(c);
    if (!silent && panelReturn) {
      let t = panelReturn.el || null;
      if (panelReturn.id && ui.list) t = ui.list.querySelector('[data-id="' + panelReturn.id + '"] .' + panelReturn.cls) || ui.list.querySelector('[data-id="' + panelReturn.id + '"] .dc-open');
      if (t && t.isConnected) { try { t.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    }
    panelReturn = null;
  }

  function panelEmailBlock(c, opts) {
    const box = node('section', 'dc-sec');
    box.appendChild(node('h4', null, 'Email'));
    const editor = (initial) => {
      const f = node('form', 'dc-emailform');
      const inp = node('input', 'dc-input');
      inp.type = 'email';
      inp.placeholder = 'name@example.com';
      inp.value = initial || '';
      inp.autocomplete = 'off';
      inp.setAttribute('aria-label', 'Email address');
      const save = node('button', 'btn small', 'Save');
      save.type = 'submit';
      f.append(inp, save);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = inp.value.trim();
        if (!v && !c.email) return;
        save.disabled = true;
        const ok = await saveEmail(c, v);
        save.disabled = false;
        if (ok) { H.toast(v ? 'Email saved.' : 'Email removed.'); renderPanel(); }
      });
      return { f, inp };
    };
    if (c.email) {
      const line = node('div', 'dc-emailline');
      const addr = node('strong', 'dc-addr', c.email);
      line.appendChild(addr);
      line.appendChild(node('span', 'dc-src', c.emailSource === 'bio' ? 'found in their bio' : c.emailSource === 'added' ? 'added by your team' : 'sent by Creator Search'));
      box.appendChild(line);
      const row = node('div', 'dc-btnrow');
      const send = emailButton(c, true);
      const copy = btn('btn ghost small', ICON.copy + '<span>Copy</span>');
      copy.addEventListener('click', () => copyText(c.email, 'Copied ' + c.email));
      const change = btn('dc-textbtn', '<span>Change</span>');
      row.append(send, copy, change);
      box.appendChild(row);
      const { f, inp } = editor(c.email);
      f.hidden = true;
      box.appendChild(f);
      change.addEventListener('click', () => { f.hidden = !f.hidden; if (!f.hidden) { inp.focus(); inp.select(); } });
    } else {
      box.appendChild(node('p', 'dc-muted', 'No email address was found in their bio, and Creator Search didn’t send one. If you find one on their ' + netName(c) + ' or bio link, add it here.'));
      const { f, inp } = editor('');
      box.appendChild(f);
      if (opts && opts.focusEmail) setTimeout(() => inp.focus(), 60);
    }
    return box;
  }

  function renderPanel(opts) {
    const c = byId(openId);
    const p = ui.panel;
    if (!c) { closePanel(true); return; }
    const keep = p.scrollTop;
    const was = document.activeElement && p.contains(document.activeElement) ? document.activeElement : null;
    const wasKey = was ? was.tagName + '|' + was.className + '|' + (was.type || '') + '|' + was.textContent.trim() : '';
    p.innerHTML = '';

    const head = node('header', 'dc-panel-head');
    const x = btn('dc-panel-x', ICON.close, 'Close');
    x.addEventListener('click', () => closePanel());
    head.appendChild(x);
    const pos = navIds.indexOf(c.id);
    if (navIds.length > 1 && pos >= 0) {
      const nav = node('div', 'dc-panel-nav');
      const back = btn('dc-nav dc-nav-prev', ICON.prev, 'Previous creator');
      back.title = 'Previous creator (left arrow key)';
      back.disabled = pos === 0;
      back.addEventListener('click', () => step(-1));
      const fwd = btn('dc-nav dc-nav-next', ICON.next, 'Next creator');
      fwd.title = 'Next creator (right arrow key)';
      fwd.disabled = pos === navIds.length - 1;
      fwd.addEventListener('click', () => step(1));
      nav.append(back, fwd, node('span', 'dc-nav-pos', (pos + 1) + ' of ' + navIds.length));
      head.appendChild(nav);
    }
    const id = node('div', 'dc-panel-id');
    id.appendChild(avatar(c, 'xl'));
    const nm = node('div', 'dc-panel-nm');
    const h = node('h3', null, displayName(c));
    h.dir = 'auto';
    nm.appendChild(h);
    const hb = btn('dc-handle dc-handle-btn', '@' + c.handle + ' ' + ICON.copy);
    hb.title = 'Copy @' + c.handle;
    hb.addEventListener('click', () => copyText('@' + c.handle, 'Copied @' + c.handle));
    nm.appendChild(hb);
    const chips = [];
    if (c.verified) chips.push(['Verified', 'accent']);
    if (c.business) chips.push([c.businessCategory ? 'Business · ' + c.businessCategory : 'Business account', '']);
    if (isYt(c)) chips.push(['YouTube', '']);
    if (c.seller) chips.push(['TikTok Shop', '']);
    if (c.private) chips.push(['Private account', '']);
    if (chips.length) {
      const cr = node('div', 'dc-chips');
      chips.forEach(([t, k]) => cr.appendChild(node('span', 'dc-chip' + (k ? ' dc-chip-' + k : ''), t)));
      nm.appendChild(cr);
    }
    id.appendChild(nm);
    head.appendChild(id);

    const quick = node('div', 'dc-btnrow');
    const tt = link(c.url, (isYt(c) ? ICON.youtube : ICON.tiktok) + '<span>' + netName(c) + '</span>' + ICON.out, 'btn ghost small');
    quick.appendChild(tt);
    if (c.bioLink && c.bioLink.href) {
      const b = link(c.bioLink.href, ICON.link + '<span></span>' + ICON.out, 'btn ghost small dc-biolink');
      b.querySelector('span').textContent = barePath(c.bioLink.text || c.bioLink.href);
      b.title = c.bioLink.href;
      quick.appendChild(b);
    }
    head.appendChild(quick);
    p.appendChild(head);

    const body = node('div', 'dc-panel-body');
    const stats = node('div', 'dc-stats');
    [['Followers', c.followers], ['Videos', c.videos], ['Likes', c.likes], ['Following', c.following]].forEach(([label, n]) => {
      const s = node('div', 'dc-stat');
      const num = node('strong', null, short(n));
      if (isNum(n)) num.title = full(n);
      s.append(num, node('span', null, label));
      stats.appendChild(s);
    });
    body.appendChild(stats);

    body.appendChild(panelEmailBlock(c, opts));

    const out = node('section', 'dc-sec');
    out.appendChild(node('h4', null, 'Outreach'));
    if (c.contactedAt) {
      out.appendChild(node('p', 'dc-sentline', 'Emailed ' + whenLong(c.contactedAt) + (c.contactedCount > 1 ? ' · ' + c.contactedCount + ' times' : '')));
      const undo = btn('dc-textbtn', '<span>Not emailed after all</span>');
      undo.addEventListener('click', async () => { if (await setContacted([c], false)) H.toast('Back to not emailed.'); });
      out.appendChild(undo);
    } else {
      out.appendChild(node('p', 'dc-muted', 'Not emailed yet.'));
      const mark = btn('dc-textbtn', '<span>I already emailed them</span>');
      mark.title = 'Use this if you wrote to them outside the website';
      mark.addEventListener('click', async () => { if (await setContacted([c], true)) H.toast('Marked as emailed.'); });
      out.appendChild(mark);
    }
    body.appendChild(out);

    const bioSec = node('section', 'dc-sec');
    bioSec.appendChild(node('h4', null, 'Bio'));
    const bio = node('p', c.bio ? 'dc-bio-full' : 'dc-muted', c.bio || 'No bio.');
    bio.dir = 'auto';
    bioSec.appendChild(bio);
    body.appendChild(bioSec);

    const info = node('section', 'dc-sec');
    info.appendChild(node('h4', null, 'Details'));
    const dl = node('dl', 'dc-facts');
    const add = (k, v) => { if (v == null || v === '') return; dl.append(node('dt', null, k), node('dd', null, v)); };
    if (c.collections && c.collections.length) add('Saved in', c.collections.join(', '));
    add('On ' + netName(c) + ' since', c.tiktokSince ? dayOnly(c.tiktokSince) : '');
    if (isYt(c) && c.country) add('Country', c.country);
    add('Arrived', whenLong(c.receivedAt));
    if (c.updatedAt && c.updatedAt !== c.receivedAt) add('Last updated', whenLong(c.updatedAt) + (c.deliveries > 1 ? ' (sent ' + c.deliveries + ' times)' : ''));
    if (!c.avatar) add('Picture', c.photoError ? 'Not saved: ' + c.photoError : 'No picture link came with this creator.');
    info.appendChild(dl);
    body.appendChild(info);

    const foot = node('div', 'dc-panel-foot');
    const seen = btn('dc-textbtn', '<span>' + (c.seen ? 'Mark as new' : 'Mark as seen') + '</span>');
    ui.seenBtn = seen;
    seen.addEventListener('click', () => setSeen(c, !c.seen));
    const del = btn('dc-textbtn dc-danger', ICON.trash + '<span>Delete</span>');
    del.addEventListener('click', () => remove([c.id]));
    foot.append(seen, del);
    body.appendChild(foot);
    p.appendChild(body);
    p.scrollTop = keep;
    if (was) {
      const same = Array.from(p.querySelectorAll('button,a,input')).find((e) => e.tagName + '|' + e.className + '|' + (e.type || '') + '|' + e.textContent.trim() === wasKey);
      (same || p).focus({ preventScroll: true });
    }
  }

  // ---------- the email window ----------
  const PLACEHOLDER = /\{[a-z ]{1,20}\}/i;
  function openComposer(list, start) {
    const queue = list.filter((c) => c.email);
    if (!queue.length) { H.toast('None of these creators has an email address yet.', true); return; }
    closeComposer(true);
    composer = { queue, i: Math.min(start || 0, queue.length - 1), sending: false, back: document.activeElement };
    const modal = node('div', 'dc-modal');
    const dlg = node('div', 'dc-dialog');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', 'dcMailTitle');
    dlg.tabIndex = -1;
    modal.appendChild(dlg);
    composer.modal = modal;
    composer.dlg = dlg;
    let pressedOnBackdrop = false;      // a drag that starts inside the message and ends outside must not close it
    modal.addEventListener('mousedown', (e) => { pressedOnBackdrop = e.target === modal; });
    modal.addEventListener('click', (e) => { const was = pressedOnBackdrop; pressedOnBackdrop = false; if (e.target === modal && was) closeComposer(); });
    H.view.appendChild(modal);
    paintComposer(true);
  }
  function closeComposer(silent) {
    if (!composer) return;
    const back = composer.back;
    composer.modal.remove();
    composer = null;
    if (!silent && back && back.isConnected) { try { back.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  }

  // put the starting message into the boxes for the creator now showing
  function paintComposer(first) {
    const cm = composer;
    const c = cm.queue[cm.i];
    const tpl = data.emailTemplate || { subject: '', body: '' };
    const mail = data.mail || {};
    cm.sending = false;
    const d = cm.dlg;
    d.innerHTML = '';

    const head = node('header', 'dc-dlg-head');
    const t = node('div');
    const h = node('h3', null, 'Email ' + displayName(c));
    h.id = 'dcMailTitle';
    h.dir = 'auto';
    t.appendChild(h);
    t.appendChild(node('p', 'dc-muted', cm.queue.length > 1 ? 'Creator ' + (cm.i + 1) + ' of ' + cm.queue.length + ' · @' + c.handle : '@' + c.handle));
    head.appendChild(t);
    const x = btn('dc-panel-x', ICON.close, 'Close');
    x.addEventListener('click', () => closeComposer());
    head.appendChild(x);
    d.appendChild(head);

    const to = node('div', 'dc-field');
    to.appendChild(node('label', null, 'To'));
    const toRow = node('div', 'dc-to');
    toRow.appendChild(node('strong', null, c.email));
    const edit = btn('dc-textbtn', '<span>Wrong address?</span>');
    edit.addEventListener('click', () => { closeComposer(true); openPanel(c.id, { focusEmail: true }); });
    toRow.appendChild(edit);
    to.appendChild(toRow);
    d.appendChild(to);

    const fs = node('div', 'dc-field');
    const sl = node('label', null, 'Subject');
    sl.htmlFor = 'dcMailSubject';
    const subject = node('input', 'dc-input');
    subject.id = 'dcMailSubject';
    subject.type = 'text';
    subject.maxLength = 200;
    subject.value = fill(tpl.subject, c);
    fs.append(sl, subject);
    d.appendChild(fs);

    const fb = node('div', 'dc-field');
    const bl = node('label', null, 'Message');
    bl.htmlFor = 'dcMailBody';
    const body = node('textarea', 'dc-input dc-textarea');
    body.id = 'dcMailBody';
    body.rows = 12;
    body.value = fill(tpl.body, c);
    fb.append(bl, body);
    d.appendChild(fb);

    // where it comes from, and cautions worth seeing before pressing Send
    const line = (text, quiet) => {
      const p = node('p', 'dc-hint', text);
      if (quiet) p.classList.add('dc-hint-quiet');
      d.appendChild(p);
      return p;
    };
    if (!mail.canSend) line('Sending isn’t set up yet. Add RESEND_API_KEY in Railway → Variables, then reload this page.');
    else {
      line('Sent from ' + mail.from + '. Replies go to ' + mail.replyTo + '.' + (mail.perDay ? ' ' + (mail.sentToday || 0) + ' of ' + mail.perDay + ' emails used in the last 24 hours.' : ''), true);
      if (!mail.hasAddress) line('Tip: add your business mailing address as MAIL_ADDRESS in Railway → Variables. It is added to the bottom of each email, and Canadian anti-spam rules expect it.');
    }
    if (c.contactedAt) line('You already emailed them on ' + whenLong(c.contactedAt) + '. Sending again emails them a second time.');

    const hint = node('p', 'dc-hint');
    d.appendChild(hint);
    const checkHint = () => {
      const msgs = [];
      if (PLACEHOLDER.test(subject.value + ' ' + body.value)) msgs.push('There’s still a {placeholder} in the message. Replace it before you send.');
      if (!subject.value.trim()) msgs.push('The subject is empty.');
      if (!body.value.trim()) msgs.push('The message is empty.');
      hint.textContent = msgs.join(' ');
      hint.hidden = !msgs.length;
    };
    subject.addEventListener('input', checkHint);
    body.addEventListener('input', checkHint);
    checkHint();

    const next = (afterSend) => {
      if (cm.i < cm.queue.length - 1) { cm.i += 1; paintComposer(); } else { closeComposer(); if (afterSend && cm.queue.length > 1) H.toast('That was the last one.'); }
    };

    // Send: the website emails the creator. It is only recorded as emailed once the email service accepted it.
    const actions = node('div', 'dc-btnrow dc-dlg-actions');
    const sendText = c.contactedAt ? 'Send again' : 'Send';
    const send = btn('btn small dc-send', ICON.send + '<span>' + sendText + '</span>');
    send.disabled = !mail.canSend;
    const setBusy = (on) => {
      cm.sending = on;
      send.disabled = on || !mail.canSend;
      send.querySelector('span').textContent = on ? 'Sending…' : sendText;
      subject.readOnly = on;
      body.readOnly = on;
    };
    send.addEventListener('click', async () => {
      if (cm.sending) return;
      checkHint();
      if (!subject.value.trim() || !body.value.trim() || PLACEHOLDER.test(subject.value + ' ' + body.value)) return;   // the note above says what to fix
      setBusy(true);
      try {
        const r = await api('/api/admin/discovered/' + c.id + '/send', { subject: subject.value, message: body.value });
        c.contactedAt = r.contactedAt;
        c.contactedCount = (c.contactedCount || 0) + 1;
        c.seen = true;
        if (data.mail) { data.mail.sentToday = r.sentToday; data.mail.perDay = r.perDay; }
        refreshRow(c);
        setBadge(r.unseen);
        syncCounts();
        if (openId === c.id) renderPanel();
        H.toast('Sent to ' + displayName(c) + '.');
        if (composer === cm && cm.queue[cm.i] === c) next(true);      // closed or moved on meanwhile: nothing more to do
      } catch (e) {
        if (composer === cm && cm.queue[cm.i] === c) { setBusy(false); hint.textContent = e.message; hint.hidden = false; send.focus({ preventScroll: true }); }
        else H.toast(e.message, true);
      }
    });
    const copy = btn('dc-textbtn', ICON.copy + '<span>Copy message</span>');
    copy.addEventListener('click', () => copyText('Subject: ' + subject.value + '\n\n' + body.value, 'Copied the message.'));
    actions.append(send, copy);
    d.appendChild(actions);

    const foot = node('footer', 'dc-dlg-foot');
    const tools = node('div', 'dc-tplbtns');
    const save = btn('dc-textbtn', '<span>Save as the default message</span>');
    save.title = 'Everyone who uses this admin will start from this message. The first name and @handle are filled in automatically.';
    save.addEventListener('click', async () => {
      const tp = toTemplate(subject.value, body.value, c);
      try {
        const r = await api('/api/admin/discovered/template', tp);
        data.emailTemplate = r.emailTemplate;
        H.toast('Saved. New drafts start from this message.');
      } catch (e) { H.toast(e.message, true); }
    });
    tools.appendChild(save);
    if (tpl.custom) {
      const reset = btn('dc-textbtn', '<span>Use the built-in message</span>');
      reset.addEventListener('click', async () => {
        try {
          const r = await api('/api/admin/discovered/template', { subject: '', body: '' });
          data.emailTemplate = r.emailTemplate;
          H.toast('Back to the built-in message.');
          paintComposer();
        } catch (e) { H.toast(e.message, true); }
      });
      tools.appendChild(reset);
    }
    foot.appendChild(tools);
    if (cm.queue.length > 1) {
      const nav = node('div', 'dc-btnrow');
      const back = btn('dc-textbtn', '<span>Back</span>');
      back.disabled = cm.i === 0;
      back.addEventListener('click', () => { cm.i -= 1; paintComposer(); });
      const skip = btn('dc-textbtn', '<span>' + (cm.i < cm.queue.length - 1 ? 'Skip' : 'Finish') + '</span>');
      skip.addEventListener('click', () => next(false));
      nav.append(back, skip);
      foot.appendChild(nav);
    }
    d.appendChild(foot);
    if (first) setTimeout(() => { if (composer === cm) body.focus({ preventScroll: true }); body.setSelectionRange(0, 0); }, 30);
  }

  // turn a finished message back into a template: this creator's first name and handle become placeholders
  function toTemplate(subject, body, c) {
    const handle = c.handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sub = (t) => String(t).replace(new RegExp('@' + handle + '\\b', 'gi'), '@{handle}').replace(new RegExp('\\b' + handle + '\\b', 'gi'), '{handle}');
    let b = sub(body);
    const fn = firstName(c);
    b = b.replace(/^(\s*(?:Hi|Hey|Hello|Hiya|Dear)\s+)([^\n,!]+?)([,!]?\s*)(\n|$)/i, (m, a, nm, z, nl) => (nm.trim() === fn ? a + '{name}' + z + nl : m));
    return { subject: sub(subject), body: b };
  }

  // ---------- the page ----------
  // What was typed in the search box, as separate words. "@nia", a pasted TikTok link and
  // "nia ahn" all work; every word has to be found somewhere on the creator.
  function searchWords(q) {
    let t = String(q || '').trim().toLowerCase();
    const link = t.match(/tiktok\.com\/@([^\s/?#]+)/);
    if (link) t = link[1];
    return t.split(/\s+/).map((w) => w.replace(/^@+/, '')).filter(Boolean);
  }
  function visible() {
    const words = searchWords(query);
    let rows = data.items.filter((c) => {
      if (!(filter === 'all' || (filter === 'new' && !c.seen) || (filter === 'email' && c.email) || (filter === 'emailed' && c.contactedAt))) return false;
      if (collection && !(c.collections || []).includes(collection)) return false;
      if (!words.length) return true;
      const hay = (c.handle + ' ' + (c.nickname || '') + ' ' + (c.bio || '') + ' ' + (c.email || '') + ' ' + (c.collections || []).join(' ') + ' ' + (c.businessCategory || '')).toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    if (sort === 'followers') rows = rows.slice().sort((a, b) => (b.followers || 0) - (a.followers || 0));
    else if (sort === 'name') rows = rows.slice().sort((a, b) => displayName(a).localeCompare(displayName(b), undefined, { sensitivity: 'base' }));
    return rows;
  }
  function counts() {
    const it = data.items;
    return { all: it.length, new: it.filter((c) => !c.seen).length, email: it.filter((c) => c.email).length, emailed: it.filter((c) => c.contactedAt).length };
  }
  function syncCounts() {
    if (!ui.tabs) return;
    const n = counts();
    data.unseen = n.new;
    ui.tabs.querySelectorAll('[data-f]').forEach((b) => { b.querySelector('span').textContent = n[b.dataset.f]; });
    ui.seenAll.hidden = !n.new;
    setBadge(n.new);
    syncBulk();
  }
  const idOf = (el) => { const n = Number(el.dataset.id); return Number.isFinite(n) ? n : el.dataset.id; };
  const allPicked = () => rowsNow.length > 0 && rowsNow.every((c) => selected.has(c.id));
  // after the selection changed somewhere else: bring every row on screen in line with it
  function syncPicks() {
    if (!ui.list) return;
    ui.list.querySelectorAll('.dc-row,.dc-card').forEach((el) => {
      const on = selected.has(idOf(el));
      el.classList.toggle('is-picked', on);
      const box = el.querySelector('.dc-check input');
      if (box) box.checked = on;
    });
  }
  function syncBulk() {
    if (!ui.bulk) return;
    const n = selected.size;
    if (ui.headBox && ui.headBox.isConnected) {
      const all = allPicked();
      ui.headBox.checked = all;
      ui.headBox.indeterminate = !all && rowsNow.some((c) => selected.has(c.id));
    }
    if (ui.bulkAll) {
      ui.bulkAll.hidden = allPicked();
      ui.bulkAll.textContent = 'Select all ' + rowsNow.length;
    }
    ui.bulk.hidden = !n;
    ui.bulkCount.textContent = n + ' selected';
    const withMail = data.items.filter((c) => selected.has(c.id) && c.email);
    ui.bulkMail.hidden = !n;
    ui.bulkMail.disabled = !withMail.length;
    ui.bulkMail.innerHTML = ICON.mail + '<span>' + (withMail.length ? 'Email ' + withMail.length + (withMail.length === 1 ? ' creator' : ' creators') : 'No email addresses') + '</span>';
    ui.bulkMail.title = withMail.length < n ? (n - withMail.length) + ' of the selected creators have no email address and will be skipped.' : '';
  }

  function statusLine() {
    const rc = data.receiver || {};
    ui.status.innerHTML = '';
    if (!rc.ready) {
      const n = node('div', 'notice dc-setup');
      n.innerHTML = `<h3>Creator Search can’t send here yet</h3>
        <p>${rc.shortSecret ? 'The secret on the website is too short.' : 'The website has no secret yet.'}
        In Railway → Variables, add <code>CREATOR_SEARCH_SECRET</code> with 32 or more random characters and redeploy.
        Then put the same value in Creator Search, and set its website address to this site followed by <code>${rc.path}</code>.</p>`;
      ui.status.appendChild(n);
      return;
    }
    const last = (data.deliveries || []).find((d) => !d.test) || (data.deliveries || [])[0];
    const p = node('p', 'dc-last');
    const txt = node('span', 'dc-last-text');
    if (!last) {
      txt.textContent = 'Connected. Nothing has arrived yet. In Creator Search, open Automations and choose Run now.';
    } else if (last.test) {
      txt.textContent = 'Connected. Last message from Creator Search was a test, ' + ago(last.at) + '.';
    } else if (!last.received) {
      txt.textContent = 'Connected. Creator Search last checked in ' + ago(last.at) + ' and had nothing new to send.';
    } else {
      const bits = [last.received + (last.received === 1 ? ' creator' : ' creators')];
      if (last.added) bits.push(last.added + ' new');
      if (last.updated) bits.push(last.updated + ' updated');
      txt.textContent = 'Connected. Last delivery ' + ago(last.at) + ': ' + bits.join(', ') + (last.collection ? ' from “' + last.collection + '”' : '') + '.';
    }
    p.appendChild(txt);
    // the list is loaded once when the page opens; this fetches it again without leaving the page
    const rf = btn('dc-textbtn dc-refresh', ICON.refresh + '<span>Refresh</span>');
    rf.title = 'Check for creators that arrived since this page opened';
    rf.addEventListener('click', async () => {
      const before = data.items.length;
      rf.disabled = true;
      rf.querySelector('span').textContent = 'Refreshing…';
      const ok = await load(true);
      if (ok) {
        const more = data.items.length - before;
        H.toast(more > 0 ? more + (more === 1 ? ' new creator.' : ' new creators.') : 'Up to date.');
      } else if (rf.isConnected) { rf.disabled = false; rf.querySelector('span').textContent = 'Refresh'; }
    });
    p.appendChild(rf);
    ui.status.appendChild(p);
  }

  // when most creators have no picture, say why and what to do
  function pictureNote() {
    ui.note.innerHTML = '';
    ui.note.hidden = true;
    const total = data.items.length;
    if (!total) return;
    const withPic = data.items.filter((c) => c.avatar).length;
    if (withPic >= total / 2) return;
    const ds = (data.deliveries || []).filter((d) => !d.test && d.received > 0);
    const last = ds[0];
    let why = 'Pictures haven’t come through from Creator Search yet, so initials are shown instead.';
    if (last && typeof last.photoLinks === 'number') {
      if (last.photoLinks === 0) why = 'The last delivery had no pictures in it, so initials are shown instead.';
      else if (!last.photosSaved && last.photosFailed) why = 'Picture links did arrive, but the website couldn’t save them' + (last.photoError ? ': ' + last.photoError + '.' : '.');
      else if (last.photosSaved < last.photoLinks && !last.photosFailed) why = 'Pictures are still being saved. Refresh in a moment.';
    }
    ui.note.hidden = false;
    const top = node('div', 'dc-note-top');
    top.innerHTML = ICON.info;
    const msg = node('p', null, why);
    top.appendChild(msg);
    const more = btn('dc-textbtn', '<span>What to do</span>');
    more.setAttribute('aria-expanded', 'false');
    top.appendChild(more);
    ui.note.appendChild(top);
    const det = node('div', 'dc-note-more');
    det.hidden = true;
    det.innerHTML = '<p>The website saves its own copy of each creator’s picture when they arrive. In Creator Search, open <b>Choose details</b> and tap <b>Profile picture</b>: it then sends its saved copy of the picture with each creator.</p>' +
      '<p>A TikTok picture link (in a field called <code>avatar</code>) also works, but those links stop working after a day or so.</p>' +
      '<p>Creators already here get their pictures the next time Creator Search sends them again. In Creator Search, switch off <b>Skip creators this flow already sent</b> for that one run.</p>';
    ui.note.appendChild(det);
    more.addEventListener('click', () => {
      det.hidden = !det.hidden;
      more.setAttribute('aria-expanded', det.hidden ? 'false' : 'true');
    });
  }

  function draw() {
    rowsNow = visible();
    rendered = 0;
    ui.headBox = null;
    ui.list.innerHTML = '';
    ui.list.className = 'dc-list dc-list-' + mode;
    ui.list.removeAttribute('role');
    ui.listWrap.classList.toggle('dc-panelbox', mode === 'list' && rowsNow.length > 0);
    if (!rowsNow.length) {
      const empty = node('div', 'dc-empty');
      const none = !data.items.length;
      const noFilter = !query && !collection;
      let h = 'Nothing matches', p = 'Try a different word, or clear the filters.';
      if (none) { h = 'No creators yet'; p = 'Save creators in Creator Search, then open Automations and choose Run now. They will show up here.'; }
      else if (filter === 'new' && noFilter) { h = 'Nothing new'; p = 'Every creator has been looked at.'; }
      else if (filter === 'email' && noFilter) { h = 'No emails yet'; p = 'No creator has an email address yet. Many put one in their bio, and you can add one by hand from a creator’s details.'; }
      else if (filter === 'emailed' && noFilter) { h = 'Nobody emailed yet'; p = 'Creators show up here once you’ve marked them as emailed.'; }
      empty.innerHTML = `<span class="dc-empty-ico">${ICON.spark}</span><h3></h3><p></p>`;
      empty.querySelector('h3').textContent = h;
      empty.querySelector('p').textContent = p;
      ui.list.className = 'dc-list dc-list-empty';
      ui.list.appendChild(empty);
      ui.more.innerHTML = '';
      syncBulk();
      return;
    }
    if (mode === 'list') {
      // column titles (wide screens only); the tick box here selects every creator in the list
      const th = node('div', 'dc-thead');
      const lab = node('label', 'dc-check');
      lab.title = 'Select all ' + rowsNow.length;
      const box = node('input');
      box.type = 'checkbox';
      box.setAttribute('aria-label', 'Select all ' + rowsNow.length + ' creators in this list');
      box.addEventListener('change', () => {
        if (box.checked) rowsNow.forEach((c) => selected.add(c.id)); else rowsNow.forEach((c) => selected.delete(c.id));
        syncPicks();
        syncBulk();
      });
      lab.appendChild(box);
      ui.headBox = box;
      th.appendChild(lab);
      ['', 'Creator', 'Followers', 'Email', 'Status', ''].forEach((t) => { const c = node('span', null, t); c.setAttribute('aria-hidden', 'true'); th.appendChild(c); });
      ui.list.appendChild(th);
    }
    appendRows();
    syncBulk();
  }

  // The list grows a batch at a time. The next batch loads by itself when the bottom of the
  // list scrolls into view, so 600 creators don't mean 20 clicks; the button is the fallback.
  function showUpTo(n) {
    if (n > shown) shown = n;
    appendRows();
  }
  function appendRows() {
    const upto = Math.min(Math.max(shown, PAGE), rowsNow.length);
    const frag = document.createDocumentFragment();
    for (; rendered < upto; rendered++) frag.appendChild(build(rowsNow[rendered]));
    ui.list.appendChild(frag);
    paintMore();
  }
  function paintMore() {
    ui.more.innerHTML = '';
    const left = rowsNow.length - rendered;
    ui.more.appendChild(node('span', 'dc-count', 'Showing ' + rendered + ' of ' + rowsNow.length));
    if (left > 0) {
      const b = node('button', 'btn ghost small', 'Show ' + Math.min(PAGE, left) + ' more');
      b.type = 'button';
      b.addEventListener('click', () => showUpTo(rendered + PAGE));
      ui.more.appendChild(b);
      // look again: if the bottom is still in view, the observer reports it and loads the next batch
      if (watcher) { watcher.unobserve(ui.more); watcher.observe(ui.more); }
    }
  }

  function page() {
    const view = H.view;
    view.innerHTML = '';
    view.classList.add('dc-view');
    openId = null; composer = null; navIds = [];
    if (watcher) { watcher.disconnect(); watcher = null; }
    ui = { status: node('div', 'dc-status') };
    view.appendChild(ui.status);
    statusLine();
    if (!data.items.length && !(data.receiver || {}).ready) return;   // setup notice only

    ui.note = node('div', 'dc-note');
    ui.note.hidden = true;
    view.appendChild(ui.note);
    pictureNote();

    const n = counts();
    const head = node('div', 'dc-head');
    const tabs = node('div', 'seg dc-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Show');
    [['all', 'All'], ['new', 'New'], ['email', 'Has email'], ['emailed', 'Emailed']].forEach(([k, label]) => {
      const b = node('button');
      b.type = 'button';
      b.dataset.f = k;
      b.innerHTML = label + ' <span>' + n[k] + '</span>';
      b.classList.toggle('on', filter === k);
      b.setAttribute('aria-pressed', filter === k ? 'true' : 'false');
      b.addEventListener('click', () => {
        filter = k; shown = PAGE;
        tabs.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x.dataset.f === filter); x.setAttribute('aria-pressed', x.dataset.f === filter ? 'true' : 'false'); });
        draw();
      });
      tabs.appendChild(b);
    });
    ui.tabs = tabs;
    head.appendChild(tabs);

    ui.seenAll = node('button', 'dc-textbtn dc-seenall', 'Mark all as seen');
    ui.seenAll.type = 'button';
    ui.seenAll.hidden = !n.new;
    ui.seenAll.addEventListener('click', async () => {
      const left = data.items.filter((c) => !c.seen).length;
      if (!(await window.CCAsk('Mark all ' + left + (left === 1 ? ' new creator' : ' new creators') + ' as seen?', 'The “New” marks go away.', 'Mark as seen'))) return;
      try {
        const r = await api('/api/admin/discovered/seen', { all: true });
        data.items.forEach((c) => { c.seen = true; });
        setBadge(r.unseen);
        syncCounts();
        draw();
      } catch (e) { H.toast(e.message, true); }
    });
    head.appendChild(ui.seenAll);

    const modes = node('div', 'seg dc-modes');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'View');
    [['list', 'List', ICON.list], ['cards', 'Cards', ICON.cards]].forEach(([m, label, icon]) => {
      const b = btn('', icon, label);
      b.title = label;
      b.dataset.m = m;
      b.classList.toggle('on', mode === m);
      b.setAttribute('aria-pressed', mode === m ? 'true' : 'false');
      b.addEventListener('click', () => {
        mode = m; shown = PAGE;
        try { localStorage.setItem(VIEW_KEY, mode); } catch (e) { /* not saved: fine */ }
        modes.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x.dataset.m === mode); x.setAttribute('aria-pressed', x.dataset.m === mode ? 'true' : 'false'); });
        draw();
      });
      modes.appendChild(b);
    });
    head.appendChild(modes);
    view.appendChild(head);

    const bar = node('div', 'dc-bar');
    const search = node('input', 'inbox-search dc-search');
    search.type = 'text';
    search.placeholder = 'Search name, @handle, email or bio…';
    search.setAttribute('aria-label', 'Search creators');
    search.value = query;
    search.addEventListener('input', () => { query = search.value; shown = PAGE; draw(); });
    bar.appendChild(search);

    const colSel = node('select', 'dc-select');
    colSel.setAttribute('aria-label', 'Collection');
    colSel.innerHTML = '<option value="">All collections</option>';
    (data.collections || []).forEach((c) => {
      const o = document.createElement('option');
      o.value = c.name; o.textContent = c.name + ' (' + c.count + ')';
      colSel.appendChild(o);
    });
    if (collection && !(data.collections || []).some((c) => c.name === collection)) collection = '';
    colSel.value = collection;
    colSel.hidden = !(data.collections || []).length;
    colSel.addEventListener('change', () => { collection = colSel.value; shown = PAGE; draw(); });
    bar.appendChild(colSel);

    const sortSel = node('select', 'dc-select');
    sortSel.setAttribute('aria-label', 'Sort');
    sortSel.innerHTML = '<option value="newest">Newest first</option><option value="followers">Most followers</option><option value="name">Name A to Z</option>';
    sortSel.value = sort;
    sortSel.addEventListener('change', () => { sort = sortSel.value; shown = PAGE; draw(); });
    bar.appendChild(sortSel);
    view.appendChild(bar);

    ui.listWrap = node('div', 'dc-listwrap');
    ui.list = node('div', 'dc-list');
    ui.listWrap.appendChild(ui.list);
    view.appendChild(ui.listWrap);
    ui.more = node('div', 'dc-morebar');
    view.appendChild(ui.more);
    if ('IntersectionObserver' in window) {
      watcher = new IntersectionObserver((hits) => {
        if (hits.some((h) => h.isIntersecting) && rendered < rowsNow.length) showUpTo(rendered + PAGE);
      }, { rootMargin: '0px 0px 500px 0px' });
    }

    // floating bar that appears when something is selected
    ui.bulk = node('div', 'dc-bulk');
    ui.bulk.hidden = true;
    ui.bulk.innerHTML = '<div class="dc-bulk-in" role="region" aria-label="Selected creators">' +
      '<div class="dc-bulk-top"><span class="dc-bulk-count"></span><button type="button" class="btn small dc-bulk-mail"></button></div>' +
      '<div class="dc-bulk-links">' +
      '<button type="button" class="dc-bulk-link" data-a="seen">Mark seen</button>' +
      '<button type="button" class="dc-bulk-link" data-a="all"></button>' +
      '<button type="button" class="dc-bulk-link" data-a="none">Clear</button>' +
      '<button type="button" class="dc-bulk-link dc-bulk-del">Delete</button></div></div>';
    ui.bulkCount = ui.bulk.querySelector('.dc-bulk-count');
    ui.bulkMail = ui.bulk.querySelector('.dc-bulk-mail');
    ui.bulkAll = ui.bulk.querySelector('[data-a=all]');
    ui.bulkMail.addEventListener('click', () => openComposer(data.items.filter((c) => selected.has(c.id)), 0));
    ui.bulk.querySelector('[data-a=none]').addEventListener('click', () => { selected.clear(); syncPicks(); syncBulk(); });
    ui.bulkAll.addEventListener('click', () => { rowsNow.forEach((c) => selected.add(c.id)); syncPicks(); syncBulk(); });
    ui.bulk.querySelector('[data-a=seen]').addEventListener('click', async () => {
      const ids = Array.from(selected);
      try {
        const r = await api('/api/admin/discovered/seen', { ids, seen: true });
        data.items.forEach((c) => { if (selected.has(c.id)) c.seen = true; });
        setBadge(r.unseen); selected.clear(); syncCounts(); draw();
      } catch (e) { H.toast(e.message, true); }
    });
    ui.bulk.querySelector('.dc-bulk-del').addEventListener('click', () => remove(Array.from(selected)));
    view.appendChild(ui.bulk);
    syncBulk();
    draw();
  }

  // Esc closes the email window first, then the side panel; left / right arrows walk through the creators
  function onKey(e) {
    if (!H || !H.view || !H.view.isConnected) return;
    if (composer && !composer.modal.isConnected) composer = null;      // the page was left with the window open
    if (composer) {
      if (e.key === 'Escape') { e.preventDefault(); closeComposer(); return; }
      if (e.key === 'Tab') {
        const f = Array.from(composer.dlg.querySelectorAll('a[href],button:not([disabled]),input,textarea,select')).filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || !composer.dlg.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (openId && ui.panel && ui.panel.classList.contains('open')) {
      if (e.key === 'Escape') closePanel();
      else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) {
        e.preventDefault();
        step(e.key === 'ArrowRight' ? 1 : -1);
      }
    }
  }

  async function load(keepScroll) {
    const y = window.scrollY;
    try {
      data = await api('/api/admin/discovered');
      setBadge(data.unseen || 0);
      for (const id of Array.from(selected)) if (!data.items.some((c) => c.id === id)) selected.delete(id);
      page();
      if (keepScroll) window.scrollTo(0, y);
      return true;
    } catch (e) {
      if (data && keepScroll) { H.toast('Could not refresh: ' + e.message, true); return false; }
      H.view.innerHTML = '';
      const n = node('div', 'notice');
      n.innerHTML = '<h3>Discovered creators isn’t available</h3><p></p>';
      n.querySelector('p').textContent = /404|not json/i.test(e.message)
        ? 'The server hasn’t loaded creator-inbox.js yet. Put creator-inbox.js and the new server.js in the main project folder, then restart or push to GitHub.'
        : e.message;
      H.view.appendChild(n);
      return false;
    }
  }

  // Show-only helpers for the admin tour (admin-tour.js). They never change anything that is
  // saved: the preview panel does not mark a creator as seen, nothing is sent, and the ticks
  // are put back the way they were.
  let tourPicks = null;
  const tour = {
    hasEmail() { return !!(data && ui.list && visible().some((c) => c.email)); },
    openPanel() {
      if (!data || !ui.list) return false;
      const list = visible();
      const c = list.find((x) => x.email) || list[0];
      if (!c) return false;
      openPanel(c.id, { peek: true });
      return true;
    },
    closePanel() { if (openId) closePanel(true); },
    openComposer() {
      if (!data || !ui.list) return false;
      const c = visible().find((x) => x.email);
      if (!c) return false;
      openComposer([c], 0);
      return !!composer;
    },
    closeComposer() { closeComposer(true); },
    pick(n) {
      if (!data || !ui.list) return false;
      const list = visible();
      const withMail = list.filter((c) => c.email).slice(0, n);
      const chosen = withMail.length ? withMail : list.slice(0, n);
      if (!chosen.length) return false;
      if (!tourPicks) tourPicks = new Set(selected);
      chosen.forEach((c) => selected.add(c.id));
      syncPicks();
      syncBulk();
      return true;
    },
    unpick() {
      if (!tourPicks) return;
      selected.clear();
      tourPicks.forEach((id) => selected.add(id));
      tourPicks = null;
      syncPicks();
      syncBulk();
    },
  };

  document.addEventListener('keydown', onKey);
  window.CCDiscovered = {
    render(helpers) { H = helpers; shown = PAGE; load(); },
    badge,
    tour,
  };
})();
