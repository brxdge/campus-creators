/* Network (staff only): shared pieces. Sign-in, API calls, routing, small helpers.
   The pages live in the other files in this folder and register themselves on window.NW. */
(function () {
  'use strict';
  const NW = (window.NW = { views: {}, acts: {}, on: { input: {}, change: {}, submit: {} }, S: { filters: null } });
  const TOKEN_KEY = 'cc-admin-token';
  let token = null;

  /* ---------- small helpers ---------- */
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  NW.esc = esc; NW.$ = $; NW.$$ = $$;
  NW.num = (n) => (n == null || n === '' ? '–' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K' : n >= 1000 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n));
  NW.money = (n, cur) => (n == null ? '–' : new Intl.NumberFormat('en-CA', { style: 'currency', currency: cur || 'CAD', maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n));
  NW.date = (iso, short) => { const t = Date.parse(iso || ''); return t ? new Date(t).toLocaleDateString('en-CA', short ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }) : '–'; };
  NW.ago = (iso) => {
    const t = Date.parse(iso || ''); if (!t) return '';
    const d = Math.floor((Date.now() - t) / 86400000);
    if (d < 1) return 'Today'; if (d === 1) return 'Yesterday'; if (d < 31) return d + ' days ago';
    const m = Math.floor(d / 30); return m < 12 ? m + (m === 1 ? ' month ago' : ' months ago') : NW.date(iso);
  };
  NW.initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0] || '').join('').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const AVC = ['#5b4a3c', '#3f4f63', '#4c5e4d', '#634a5c', '#5f5a48', '#4a4a58'];
  NW.avatar = (name, cls, photoUrl) => `<i class="av ${cls || ''}" style="background:${AVC[[...String(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length]}">${esc(NW.initials(name))}${photoUrl ? `<img src="${esc(photoUrl)}" alt="">` : ''}</i>`;
  NW.TYPE = { creator: 'Creator', ambassador: 'Ambassador', affiliate: 'Affiliate' };
  NW.AVAIL = { available: 'Available', limited: 'Limited', unavailable: 'Unavailable' };
  NW.SHORT = { shortlisted: 'Shortlisted', contacted: 'Contacted', confirmed: 'Confirmed', declined: 'Declined' };
  NW.LEVEL = { none: 'No access', view: 'View only', view_export: 'View + export', edit: 'View + edit', edit_export: 'View, edit + export' };
  NW.IC = {
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12l5 5 9-10"/>', tilde: '<path d="M4 12c3-5 5-5 8 0s5 5 8 0"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>', dl: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', up: '<path d="M12 20V9M7 13l5-5 5 5M5 4h14"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
    star: '<path d="M12 3l2.8 5.9 6.2.8-4.6 4.3 1.2 6.3L12 17.3 6.4 20.3l1.2-6.3L3 9.7l6.2-.8z"/>', file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>', out: '<path d="M14 4H6a1 1 0 00-1 1v14a1 1 0 001 1h8M10 12h10M16.5 8l4 4-4 4"/>', board: '<rect x="4" y="4" width="7" height="16" rx="1.5"/><rect x="13" y="4" width="7" height="9" rx="1.5"/>',
    asc: '<path d="M12 19V6M6 12l6-6 6 6"/>', desc: '<path d="M12 5v13M6 12l6 6 6-6"/>',
    undo: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4"/>', shield: '<path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/>',
  };
  NW.icon = (k, w = 16) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${NW.IC[k] || ''}</svg>`;

  /* ---------- toast and modal ---------- */
  let toastTimer;
  NW.toast = (msg, bad) => {
    const t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), bad ? 6000 : 3200);
  };
  let lastFocus = null, onClose = null;
  // onClosed runs once however the dialog goes away: a button, Esc or a click outside
  NW.modal = (html, wide, onClosed) => {
    const m = $('#modal');
    if (m.hidden) lastFocus = document.activeElement;
    const prev = onClose; onClose = null; if (prev) prev();
    m.innerHTML = `<div class="box${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    const h = $('h2', m); if (h) { h.id = 'modalTitle'; m.firstElementChild.setAttribute('aria-labelledby', 'modalTitle'); }
    m.hidden = false;
    onClose = onClosed || null;
    const f = $('input:not([disabled]),select,textarea,button', m); if (f) f.focus();
    return m;
  };
  NW.closeModal = () => {
    const m = $('#modal'); m.hidden = true; m.innerHTML = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    const done = onClose; onClose = null; if (done) done();
  };
  // keep the Tab key inside a dialog or drawer
  NW.trap = (box, e) => {
    const f = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,summary', box).filter((x) => x.getClientRects().length);
    if (!f.length) return;
    const first = f[0], end = f[f.length - 1], on = document.activeElement;
    if (!box.contains(on) || (e.shiftKey && on === first)) { e.preventDefault(); (e.shiftKey ? end : first).focus(); }
    else if (!e.shiftKey && on === end) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', (e) => {
    const m = $('#modal'); if (m.hidden) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); NW.closeModal(); }
    if (e.key === 'Tab') NW.trap(m, e);
  });
  // a small "are you sure" that returns a promise. Anything but the yes button means no.
  NW.confirm = (title, text, yes) => new Promise((resolve) => {
    let said = false;
    const m = $('#modal');
    const onClick = (e) => { const b = e.target.closest('[data-act]'); if (!b) return; e.stopPropagation(); said = b.dataset.act === 'modal-yes'; NW.closeModal(); };
    NW.modal(`<h2>${esc(title)}</h2><p class="mu">${esc(text)}</p><div class="foot"><button class="bt" type="button" data-act="modal-no">Cancel</button><button class="bt r" type="button" data-act="modal-yes">${esc(yes || 'Yes')}</button></div>`,
      false, () => { m.removeEventListener('click', onClick, true); resolve(said); });
    m.addEventListener('click', onClick, true);
  });

  /* ---------- sign-in and API ---------- */
  const toSignin = () => location.replace('/signin/staff?next=network');
  async function getToken() {
    try { token = sessionStorage.getItem(TOKEN_KEY); } catch (e) { /* storage blocked */ }
    if (token) return token;
    try {   // signed in to /admin with the passcode? that counts too
      const r = await fetch('/api/login/admin-session', { method: 'POST' });
      if (r.ok) { const d = await r.json(); token = d.token; try { sessionStorage.setItem(TOKEN_KEY, token); } catch (e) { /* fine */ } }
    } catch (e) { /* offline */ }
    return token;
  }
  NW.api = async (path, opts = {}) => {
    const headers = { Authorization: 'Bearer ' + token };
    let body;
    if (opts.form) body = opts.form;
    else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
    let res;
    try { res = await fetch('/api/network' + path, { method: opts.method || 'GET', headers, body }); }
    catch (e) { throw Object.assign(new Error('Couldn\'t reach the server. Check your connection and try again.'), { status: 0 }); }
    if (res.status === 401) { try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* fine */ } toSignin(); throw Object.assign(new Error('Please sign in again.'), { status: 401 }); }
    if (opts.raw && res.ok) return res;
    let data = null; try { data = await res.json(); } catch (e) { /* not json */ }
    if (!res.ok) throw Object.assign(new Error((data && (data.error === 'no_access' ? data.message : data.error)) || 'Something went wrong. Try again.'), { status: res.status, data });
    return data;
  };
  // download a file the API returns (CSV), with the sign-in header
  NW.download = async (path, fallbackName) => {
    const res = await NW.api(path, { raw: true });
    const cd = res.headers.get('Content-Disposition') || '';
    const name = (/filename="([^"]+)"/.exec(cd) || [])[1] || fallbackName || 'download.csv';
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  // photos need the sign-in header, so they're fetched and shown from a blob
  NW.photo = async (id) => {
    try { const res = await NW.api(`/people/${id}/photo`, { raw: true }); return URL.createObjectURL(await res.blob()); } catch (e) { return null; }
  };
  NW.qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`).join('&');

  /* ---------- options and who I am ---------- */
  NW.loadOptions = async () => { NW.opt = await NW.api('/options'); return NW.opt; };

  /* ---------- routing ---------- */
  const TITLE = { directory: 'Directory', person: 'Profile', add: 'Add a person', shortlists: 'Shortlists', import: 'Import spreadsheet', access: 'Team access' };
  NW.go = (path) => { if (location.hash === '#' + path) NW.render(); else location.hash = path; };
  let renderToken = 0;
  NW.render = async () => {
    const my = ++renderToken;
    const parts = (location.hash.replace(/^#\/?/, '') || 'directory').split('/');
    const view = $('#view');
    const [name, a, b] = parts;
    const route = { directory: 'directory', person: 'person', add: 'add', shortlists: 'shortlists', import: 'import', access: 'access' }[name];
    $$('#nav [data-nav]').forEach((n) => {
      const on = n.dataset.nav === ({ person: 'directory' }[route] || route);
      n.classList.toggle('on', on); if (on) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current');
    });
    closeMenu();
    if (!route || (route === 'access' && !NW.me.can.access) || ((route === 'add' || route === 'import') && !NW.me.can.add)) { location.replace('#/directory'); return; }
    $('#crumb').innerHTML = `<span class="pre">Network / </span><b>${TITLE[route]}</b>`;
    document.title = `${TITLE[route]} | Network | Campus Creators`;
    view.innerHTML = '<p class="mu"><span class="spin"></span> Loading…</p>';
    try {
      const html = await NW.views[route]({ a, b, my: () => my === renderToken });
      if (my !== renderToken) return;
      if (typeof html === 'string') view.innerHTML = html;
      const after = NW.after; NW.after = null; if (after) after(view);
    } catch (e) {
      if (my !== renderToken) return;
      view.innerHTML = `<div class="bn bad">${NW.icon('warn', 20)}<div><h3>Couldn't open this page</h3><p>${esc(e.message)}</p><button class="bt sm" type="button" data-act="reload">Try again</button></div></div>`;
    }
    if (my === renderToken) { window.scrollTo(0, 0); view.focus({ preventScroll: true }); }
  };
  window.addEventListener('hashchange', () => NW.render());

  /* ---------- events: one listener per kind, pages register handlers by name ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const fn = NW.acts[t.dataset.act];
    if (fn) { if (t.tagName === 'A' && !t.getAttribute('href')) e.preventDefault(); fn(t, e); }
  });
  document.addEventListener('input', (e) => { const t = e.target.closest('[data-input]'); if (t && NW.on.input[t.dataset.input]) NW.on.input[t.dataset.input](t, e); });
  document.addEventListener('change', (e) => { const t = e.target.closest('[data-change]'); if (t && NW.on.change[t.dataset.change]) NW.on.change[t.dataset.change](t, e); });
  document.addEventListener('submit', (e) => { const t = e.target.closest('[data-submit]'); if (t && NW.on.submit[t.dataset.submit]) { e.preventDefault(); NW.on.submit[t.dataset.submit](t, e); } });
  const closeMenu = () => { $('#side').classList.remove('open'); $('#scrim').classList.remove('on'); };
  NW.acts.menu = () => { const open = $('#side').classList.toggle('open'); $('#scrim').classList.toggle('on', open); if (open) { const n = $('#nav a'); if (n) n.focus(); } };
  // the sidebar as a strip of icons. Same key as the workspace (ws/staff.js), so one choice covers both.
  const SIDE_KEY = 'cc-staff-side';
  function sideMin(min) {
    document.documentElement.classList.toggle('side-min', min);
    const b = $('.sidet'), l = min ? 'Show sidebar labels' : 'Collapse sidebar';
    b.setAttribute('aria-expanded', String(!min)); b.setAttribute('aria-label', l); b.title = `${l}  [`;
  }
  try { sideMin(localStorage.getItem(SIDE_KEY) === '1'); } catch (e) { sideMin(false); }
  NW.acts.side = () => {
    const min = !document.documentElement.classList.contains('side-min'); sideMin(min);
    try { localStorage.setItem(SIDE_KEY, min ? '1' : ''); } catch (e) { /* this visit only */ }
  };
  // shortcuts: / or Ctrl/Cmd+K searches the directory from any page, [ folds the sidebar
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#side').classList.contains('open')) { closeMenu(); $('.menu').focus(); return; }
    if (!$('#modal').hidden || $('.dr.open') || $('#app').hidden || e.altKey) return;
    const mod = e.ctrlKey || e.metaKey, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '');
    if ((mod && e.key.toLowerCase() === 'k') || (!mod && !typing && e.key === '/')) {
      e.preventDefault();
      const q = $('#dirQ');
      if (q) { q.focus(); q.select(); } else { NW.S.focusSearch = true; location.hash = '#/directory'; }
    } else if (!mod && !typing && e.key === '[') NW.acts.side();
  });
  NW.acts.reload = () => NW.render();
  NW.acts['modal-close'] = () => NW.closeModal();
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') NW.closeModal(); });
  NW.acts.signout = () => {
    fetch('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {}).finally(() => {
      try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* fine */ }
      location.assign('/signin/staff');
    });
  };

  // a button that shows "working" while its promise runs, and always comes back
  NW.busy = async (btn, label, fn) => {
    const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${esc(label)}`;
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
  };

  /* ---------- start ---------- */
  function nav() {
    const c = NW.me.can;
    const item = (k, label, ic) => `<a class="ni" data-nav="${k}" href="#/${k}" title="${label}">${NW.icon(ic, 18)}<span class="nt">${label}</span></a>`;
    const group = (label, items) => (items ? `<div class="ng"><div class="nl">${label}</div>${items}</div>` : '');
    $('#nav').innerHTML = group('People', item('directory', 'Directory', 'users') + item('shortlists', 'Shortlists', 'list')) +
      group('Manage', (c.add ? item('add', 'Add a person', 'plus') + item('import', 'Import spreadsheet', 'up') : '') + (c.access ? item('access', 'Team access', 'shield') : ''));
    $('#slinks').innerHTML = `<a class="ni" href="/staff" title="Back to workspace">${NW.icon('board', 18)}<span class="nt">Back to workspace</span></a>
      <button class="ni" type="button" data-act="signout" title="Sign out">${NW.icon('out', 18)}<span class="nt">Sign out</span></button>`;
    const { username, roleLabel } = NW.me;
    $('#me').innerHTML = `${NW.avatar(username)}<div>${esc(username)}${username === roleLabel ? '' : `<small>${esc(roleLabel)}</small>`}</div>`;
  }
  NW.start = async () => {
    await getToken();
    if (!token) return toSignin();
    try { NW.me = await NW.api('/me'); }
    catch (e) {
      if (e.status === 403) {
        $('#boot').innerHTML = `<div class="none"><h1>No access yet</h1><p class="mu">${esc(e.message)}</p><p><a class="bt" href="/staff">Back to workspace</a></p></div>`;
        return;
      }
      $('#boot').textContent = e.message; return;
    }
    try { await NW.loadOptions(); } catch (e) { NW.opt = { niche: [], industry: [], campaign: [], language: [], tag: [], locations: { countries: [], provinces: [], cities: [], campuses: [] } }; }
    $('#boot').hidden = true; $('#app').hidden = false;
    nav();
    NW.render();
  };
})();
