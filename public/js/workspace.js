// Campus Creators Workspace (staff). One page, hash-routed:
// #overview  #campaigns  #campaign/<id>  #creators  #brands  #team
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PROVINCES = ['', 'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
  const CAMPAIGN_STATUS = ['draft', 'active', 'completed', 'cancelled'];
  const CREATOR_STATUS = ['pending', 'approved', 'rejected', 'paused'];

  let ME = null;
  const view = { creators: { q: '', status: '' }, campaigns: { q: '', status: '' }, content: { q: '', status: 'submitted' }, reports: { tab: 'performance', brand: '', campaign: '', from: '', to: '', who: null, q: '' } };
  const CONTENT_LABEL = { submitted: 'Needs review', changes_requested: 'Changes requested', with_client: 'With brand', approved: 'Approved' };

  // ---- api / ui helpers -------------------------------------------------------
  async function api(method, url, body) {
    const opt = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(url, opt);
    let data = {};
    try { data = await r.json(); } catch (e) {}
    if (r.status === 401 && ME) { ME = null; showGate(); }
    if (!r.ok) { const err = new Error(data.error || 'Something went wrong.'); err.status = r.status; throw err; }
    return data;
  }
  let toastT;
  function toast(msg, bad) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  const fail = (e) => toast(e.message || 'Something went wrong.', true);
  const dateText = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const ago = (iso) => {
    const s = Math.max(1, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
  };
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const money = (n) => (n == null ? '' : '$' + Number(n).toLocaleString('en-CA', { maximumFractionDigits: 2 }));
  const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n || 0));
  const pill = (s) => `<span class="pill ${esc(s)}">${esc(s)}</span>`;
  const place = (c) => [c.city, c.province].filter(Boolean).join(', ');
  const handles = (c) => [c.instagram && '@' + c.instagram + ' (IG)', c.tiktok && '@' + c.tiktok + ' (TT)'].filter(Boolean).join(' · ');
  const opts = (list, cur, label) => list.map((v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label ? label(v) : v)}</option>`).join('');
  const field = (label, name, val, extra) => `<label class="f"><span>${esc(label)}</span><input name="${name}" value="${esc(val)}" ${extra || ''}></label>`;
  const formData = (form) => { const o = {}; new FormData(form).forEach((v, k) => { o[k] = v; }); return o; };

  // ---- modal ------------------------------------------------------------------
  let lastFocus = null;
  function openModal(title, html, wide) {
    lastFocus = document.activeElement;
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    $('.modal-box').classList.toggle('wide', !!wide);
    $('#modal').hidden = false;
    const f = $('#modalBody input, #modalBody select, #modalBody textarea, #modalBody button');
    if (f) f.focus();
  }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  // ---- gate -------------------------------------------------------------------
  function showGate() { $('#app').hidden = true; $('#gate').hidden = false; }
  function showApp() { $('#gate').hidden = true; $('#app').hidden = false; $('#whoName').textContent = ME.name || ME.email; }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true; $('#gateError').textContent = '';
    try {
      const r = await api('POST', '/api/ws/login', { email: $('#lEmail').value, password: $('#lPass').value });
      if (r.user.role !== 'staff') { await api('POST', '/api/ws/logout'); location.href = '/portal'; return; }
      $('#lPass').value = ''; await boot();
    } catch (err) { $('#gateError').textContent = err.message; }
    btn.disabled = false;
  });

  // ---- router -----------------------------------------------------------------
  const routes = {
    overview: viewOverview, campaigns: viewCampaigns, campaign: viewCampaign,
    creators: viewCreators, content: viewContent, reports: viewReports, brands: viewBrands, team: viewTeam,
  };
  async function route() {
    if (!ME) return;
    const parts = (location.hash.replace(/^#/, '') || 'overview').split('/');
    const name = routes[parts[0]] ? parts[0] : 'overview';
    $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === (name === 'campaign' ? 'campaigns' : name)));
    $('#side').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
    const main = $('#main');
    try { await routes[name](main, parts[1]); }
    catch (e) { if (e.status !== 401) main.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    refreshBadge();
  }
  window.addEventListener('hashchange', route);
  // clicking the page you're already on refreshes it (the hash doesn't change, so hashchange wouldn't fire)
  $('#nav').addEventListener('click', (e) => { const a = e.target.closest('a'); if (a && a.getAttribute('href') === location.hash) route(); });
  async function refreshBadge() {
    try {
      const r = await api('GET', '/api/ws/creators?status=pending');
      const b = $('#bdgPending'); b.hidden = !r.creators.length; b.textContent = r.creators.length;
      const o = await api('GET', '/api/ws/overview');
      const cb = $('#bdgContent'); cb.hidden = !o.counts.contentToReview; cb.textContent = o.counts.contentToReview;
    } catch (e) {}
  }

  // ---- overview -----------------------------------------------------------------
  async function viewOverview(main) {
    const d = await api('GET', '/api/ws/overview');
    const c = d.counts;
    const tile = (n, l, href) => `<a class="tile" href="${href}" style="text-decoration:none;color:inherit"><b>${n}</b><span>${l}</span></a>`;
    main.innerHTML = `
      <div class="hd"><div><h1>Overview</h1><p>What’s happening across campaigns and campus ambassadors.</p></div>
        <div class="row-btns"><button class="btn small" data-act="new-campaign">+ New campaign</button></div></div>
      <div class="tiles">
        ${tile(c.activeCampaigns, 'Active campaigns', '#campaigns')}
        ${tile(c.creators, 'Approved ambassadors', '#creators')}
        ${tile(c.pendingCreators, 'Waiting for review', '#creators')}
        ${tile(c.brands, 'Brands', '#brands')}
        ${tile(c.contentToReview, 'Content to review', '#content')}
      </div>
      <div class="cols">
        <div class="card"><h2>Applications to review</h2>
          ${d.pending.length ? `<ul class="list">${d.pending.map((p) => `<li><span class="avatar">${esc(initials(p.name))}</span>
            <div class="grow"><b>${esc(p.name)}</b><span class="sub">${esc(p.school)} · ${esc(handles(p) || 'no handle')}${p.followers ? ' · ' + compact(p.followers) + ' followers' : ''}</span></div>
            <div class="row-btns"><button class="btn small" data-act="set-status" data-id="${p.id}" data-status="approved">Approve</button>
            <button class="btn small ghost" data-act="open-creator" data-id="${p.id}">Review</button></div></li>`).join('')}</ul>` : '<p class="sub">Nobody is waiting. New sign-ups from /join show up here.</p>'}
        </div>
        <div style="display:grid;gap:16px">
          <div class="card"><h2>Active campaigns by end date</h2>
            ${d.ending.length ? `<ul class="list">${d.ending.map((x) => `<li><div class="grow"><a href="#campaign/${x.id}"><b>${esc(x.name)}</b></a><span class="sub">${esc(x.brand)}</span></div>
              <span class="when">${x.overdue ? '<b style="color:var(--bad)">Overdue · </b>' : ''}${esc(dateText(x.end_date))}</span></li>`).join('')}</ul>` : '<p class="sub">No active campaigns with an end date.</p>'}
          </div>
          <div class="card"><h2>Recent activity</h2>
            ${d.activity.length ? `<ul class="list">${d.activity.map((a) => `<li><div class="grow">${esc(a.text)}</div><span class="when">${ago(a.created_at)}</span></li>`).join('')}</ul>` : '<p class="sub">Nothing yet.</p>'}
          </div>
        </div>
      </div>`;
  }

  // ---- campaigns ----------------------------------------------------------------
  async function viewCampaigns(main) {
    const v = view.campaigns;
    main.innerHTML = `
      <div class="hd"><div><h1>Campaigns</h1><p>One campaign per brand job. Add ambassadors to each.</p></div>
        <button class="btn" data-act="new-campaign">+ New campaign</button></div>
      <div class="bar"><input type="search" id="cq" placeholder="Search campaigns or brands" value="${esc(v.q)}" aria-label="Search campaigns">
        <div class="chips">${['', ...CAMPAIGN_STATUS].map((s) => `<button class="chip${v.status === s ? ' on' : ''}" data-act="camp-filter" data-status="${s}">${s ? s[0].toUpperCase() + s.slice(1) : 'All'}</button>`).join('')}</div></div>
      <div id="campList"></div>`;
    const load = async () => {
      const qs = new URLSearchParams(); if (v.q) qs.set('q', v.q); if (v.status) qs.set('status', v.status);
      const r = await api('GET', '/api/ws/campaigns?' + qs);
      $('#campList').innerHTML = r.campaigns.length ? `<table class="tbl"><thead><tr><th>Campaign</th><th>Status</th><th class="hide-s">Dates</th><th>Creators</th></tr></thead><tbody>
        ${r.campaigns.map((c) => `<tr data-act="open-campaign" data-id="${c.id}"><td><b>${esc(c.name)}</b><span class="sub">${esc(c.brand)}</span></td><td>${pill(c.status)}</td>
          <td class="hide-s">${c.start_date || c.end_date ? esc(dateText(c.start_date) || '…') + ' → ' + esc(dateText(c.end_date) || '…') : '<span class="sub">No dates</span>'}</td><td>${c.creators}</td></tr>`).join('')}</tbody></table>`
        : `<div class="empty">${v.q || v.status ? 'No campaigns match.' : 'No campaigns yet. Add a brand, then create the first campaign.'}</div>`;
    };
    let t; $('#cq').addEventListener('input', (e) => { v.q = e.target.value.trim(); clearTimeout(t); t = setTimeout(() => load().catch(fail), 200); });
    await load();
  }

  async function campaignForm(existing) {
    const { brands } = await api('GET', '/api/ws/brands');
    if (!brands.length) { openModal('New campaign', '<p>Add a brand first: every campaign belongs to one.</p><div class="modal-ft"><button class="btn" data-act="new-brand">Add a brand</button></div>'); return; }
    const c = existing || { name: '', brand_id: brands[0].id, status: 'draft', start_date: '', end_date: '', total_rate: '', brief: '' };
    openModal(existing ? 'Edit campaign' : 'New campaign', `<form id="campForm" data-id="${existing ? existing.id : ''}">
      ${field('Campaign name', 'name', c.name, 'required maxlength="100"')}
      <div class="grid2"><label class="f"><span>Brand</span><select name="brandId">${brands.map((b) => `<option value="${b.id}"${b.id === c.brand_id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Status</span><select name="status">${opts(CAMPAIGN_STATUS, c.status, (s) => s[0].toUpperCase() + s.slice(1))}</select></label></div>
      <div class="grid3">${field('Start date', 'start_date', c.start_date, 'type="date"')}${field('End date', 'end_date', c.end_date, 'type="date"')}
      ${field('Total rate ($)', 'total_rate', c.total_rate == null ? '' : c.total_rate, 'inputmode="decimal" placeholder="Optional"')}</div>
      <label class="f"><span>Brief</span><textarea name="brief" maxlength="4000" placeholder="What the brand wants, deliverables, key dates…">${esc(c.brief)}</textarea></label>
      <p class="err" id="formErr"></p>
      <div class="modal-ft"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">${existing ? 'Save' : 'Create campaign'}</button></div></form>`);
  }

  async function viewCampaign(main, id) {
    const { campaign: c } = await api('GET', '/api/ws/campaigns/' + Number(id));
    main.innerHTML = `
      <p><a href="#campaigns">← All campaigns</a></p>
      <div class="hd"><div><h1>${esc(c.name)}</h1><p>${esc(c.brand)} · ${pill(c.status)}</p></div>
        <div class="row-btns"><button class="btn ghost small" data-act="edit-campaign" data-id="${c.id}">Edit</button>
        ${ME.staffRole === 'owner' ? `<button class="btn danger small" data-act="del-campaign" data-id="${c.id}">Delete</button>` : ''}</div></div>
      <div class="cols">
        <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h2 style="margin:0">Ambassadors (${c.creatorList.length})</h2>
          <button class="btn small" data-act="add-creators" data-id="${c.id}">+ Add</button></div>
          ${c.creatorList.length ? `<ul class="list">${c.creatorList.map((p) => `<li><span class="avatar">${esc(initials(p.name))}</span>
            <div class="grow"><a href="#" data-act="open-creator" data-id="${p.id}"><b>${esc(p.name)}</b></a><span class="sub">${esc([p.school, place(p)].filter(Boolean).join(' · '))}${handles(p) ? ' · ' + esc(handles(p)) : ''}</span></div>
            ${p.status !== 'approved' ? pill(p.status) : ''}<button class="btn small ghost" data-act="remove-creator" data-id="${c.id}" data-creator="${p.id}" aria-label="Remove ${esc(p.name)}">Remove</button></li>`).join('')}</ul>` : '<p class="sub">No ambassadors on this campaign yet.</p>'}
        </div>
        <div class="card"><h2>Details</h2><dl class="kv">
          <dt>Brand</dt><dd>${esc(c.brand)}</dd>
          <dt>Dates</dt><dd>${c.start_date || c.end_date ? esc(dateText(c.start_date) || '…') + ' → ' + esc(dateText(c.end_date) || '…') : '—'}</dd>
          <dt>Total rate</dt><dd>${c.total_rate == null ? '—' : esc(money(c.total_rate))}</dd>
          <dt>Brief</dt><dd class="brief">${c.brief ? esc(c.brief) : '—'}</dd></dl></div>
      </div>
      <div class="card" style="margin-top:16px"><h2>Content (${c.content.length})</h2>
        ${c.content.length ? `<div class="cgrid">${c.content.map(contentCard).join('')}</div>` : '<p class="sub">Nothing uploaded for this campaign yet.</p>'}</div>`
      + await brandReportCard(c);
    main.dataset.campaign = JSON.stringify(c);
  }

  async function addCreatorsModal(campaignId) {
    const [{ campaign: c }, { creators }] = await Promise.all([api('GET', '/api/ws/campaigns/' + campaignId), api('GET', '/api/ws/creators?status=approved')]);
    const on = new Set(c.creatorList.map((p) => p.id));
    const free = creators.filter((p) => !on.has(p.id));
    openModal('Add ambassadors to ' + c.name, `<form id="addForm" data-id="${c.id}">
      <input type="search" id="addQ" placeholder="Search by name, school, city or handle" aria-label="Search ambassadors">
      <div class="pick" id="addList">${free.length ? free.map((p) => `<label data-s="${esc((p.name + ' ' + p.school + ' ' + p.city + ' ' + p.instagram + ' ' + p.tiktok).toLowerCase())}"><input type="checkbox" name="c" value="${p.id}">
        <span class="grow"><b>${esc(p.name)}</b><span class="sub">${esc([p.school, place(p)].filter(Boolean).join(' · '))}${p.followers ? ' · ' + compact(p.followers) : ''}</span></span></label>`).join('') : '<p class="sub" style="padding:14px">Every approved ambassador is already on this campaign (or none are approved yet).</p>'}</div>
      <p class="err" id="formErr"></p><div class="modal-ft"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">Add selected</button></div></form>`, true);
    $('#addQ').addEventListener('input', (e) => { const q = e.target.value.toLowerCase().trim(); $$('#addList label').forEach((l) => { l.hidden = !!q && !l.dataset.s.includes(q); }); });
  }

  // ---- creators -----------------------------------------------------------------
  async function viewCreators(main) {
    const v = view.creators;
    main.innerHTML = `
      <div class="hd"><div><h1>Creators</h1><p>Campus ambassadors: applications, profiles and logins.</p></div>
        <div class="row-btns"><button class="btn ghost" data-act="import-roster">Import from Talents page</button><button class="btn" data-act="new-creator">+ Add creator</button></div></div>
      <div class="bar"><input type="search" id="crq" placeholder="Search name, school, city or handle" value="${esc(v.q)}" aria-label="Search creators">
        <div class="chips">${['', ...CREATOR_STATUS].map((s) => `<button class="chip${v.status === s ? ' on' : ''}" data-act="cr-filter" data-status="${s}">${s ? s[0].toUpperCase() + s.slice(1) : 'All'}</button>`).join('')}</div></div>
      <div id="crList"></div>`;
    const load = async () => {
      const qs = new URLSearchParams(); if (v.q) qs.set('q', v.q); if (v.status) qs.set('status', v.status);
      const r = await api('GET', '/api/ws/creators?' + qs);
      $('#crList').innerHTML = r.creators.length ? `<table class="tbl"><thead><tr><th>Name</th><th class="hide-s">Handles</th><th class="hide-s">Followers</th><th>Status</th><th class="hide-s">Login</th><th class="hide-s">Campaigns</th></tr></thead><tbody>
        ${r.creators.map((p) => `<tr data-act="open-creator" data-id="${p.id}"><td><b>${esc(p.name)}</b><span class="sub">${esc([p.school, place(p)].filter(Boolean).join(' · ') || '—')}</span></td>
          <td class="hide-s">${esc(handles(p) || '—')}</td><td class="hide-s">${p.followers ? compact(p.followers) : '—'}</td><td>${pill(p.status)}</td>
          <td class="hide-s">${p.has_login ? (p.login_status === 'disabled' ? pill('disabled') : '<span class="pill login">Has login</span>') : '<span class="sub">None</span>'}</td><td class="hide-s">${p.campaigns}</td></tr>`).join('')}</tbody></table>`
        : `<div class="empty">${v.q || v.status ? 'No creators match.' : 'No creators yet. Share the sign-up page (/join), add one by hand, or import the ambassadors from the Talents page.'}</div>`;
    };
    let t; $('#crq').addEventListener('input', (e) => { v.q = e.target.value.trim(); clearTimeout(t); t = setTimeout(() => load().catch(fail), 200); });
    await load();
  }

  function creatorFormHtml(c, isNew) {
    return `<form id="creatorForm" data-id="${c.id || ''}">
      <div class="grid2">${field('Full name', 'name', c.name, 'required maxlength="80"')}${field('Email', 'email', c.email, 'type="email"')}</div>
      <div class="grid2">${field('School', 'school', c.school, 'maxlength="80"')}${field('Program / year', 'program', c.program, 'maxlength="80"')}</div>
      <div class="grid2">${field('City', 'city', c.city, 'maxlength="60"')}<label class="f"><span>Province</span><select name="province">${opts(PROVINCES, c.province, (p) => p || '—')}</select></label></div>
      <div class="grid3">${field('Instagram', 'instagram', c.instagram, 'placeholder="@handle"')}${field('TikTok', 'tiktok', c.tiktok, 'placeholder="@handle"')}${field('Followers', 'followers', c.followers || '', 'inputmode="numeric"')}</div>
      <div class="grid2">${field('Focus', 'focus', c.focus, 'maxlength="40" placeholder="Lifestyle, Fitness…"')}${field('YouTube', 'youtube', c.youtube)}</div>
      <label class="f"><span>Bio</span><textarea name="bio" maxlength="600">${esc(c.bio)}</textarea></label>
      <label class="f"><span>Internal notes (never shown to the creator)</span><textarea name="notes" maxlength="1000">${esc(c.notes)}</textarea></label>
      ${isNew ? `<label class="f"><span>Password (optional: gives them a login right away)</span><input name="password" type="password" autocomplete="new-password" minlength="8"></label>
        <label class="f"><span>Status</span><select name="status">${opts(['approved', 'pending'], 'approved', (s) => s[0].toUpperCase() + s.slice(1))}</select></label>` : ''}
      <p class="err" id="formErr"></p>
      <div class="modal-ft"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">${isNew ? 'Add creator' : 'Save changes'}</button></div></form>`;
  }

  async function openCreator(id) {
    const { creator: c } = await api('GET', '/api/ws/creators/' + id);
    const loginBlock = c.has_login
      ? `<p>${pill(c.login_status === 'disabled' ? 'disabled' : 'active')} Signs in with <b>${esc(c.email)}</b>${c.last_login ? ' · last seen ' + ago(c.last_login) : ' · never signed in'}</p>
         <div class="row-btns"><button class="btn small ghost" data-act="reset-login" data-id="${c.id}">Reset password</button>
         <button class="btn small ghost" data-act="toggle-login" data-user="${c.user_id}" data-to="${c.login_status === 'disabled' ? 'active' : 'disabled'}">${c.login_status === 'disabled' ? 'Turn login on' : 'Turn login off'}</button></div>`
      : `<p class="sub">No login yet.</p><button class="btn small ghost" data-act="reset-login" data-id="${c.id}" data-new="1">Create a login</button>`;
    openModal(c.name, `
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px">${pill(c.status)}<span class="sub" style="display:inline">${esc(c.source === 'signup' ? 'Applied online' : c.source === 'roster' ? 'From the Talents page' : 'Added by staff')}</span></div>
      <div class="row-btns">${CREATOR_STATUS.filter((s) => s !== c.status).map((s) => `<button class="btn small ${s === 'approved' ? '' : 'ghost'}" data-act="set-status" data-id="${c.id}" data-status="${s}" data-stay="1">${s === 'approved' ? 'Approve' : s === 'rejected' ? 'Reject' : s === 'paused' ? 'Pause' : 'Back to pending'}</button>`).join('')}</div>
      <h3>Profile</h3>${creatorFormHtml(c, false)}
      <h3>Login</h3>${loginBlock}
      <h3>Campaigns (${c.campaignList.length})</h3>
      ${c.campaignList.length ? `<ul class="list">${c.campaignList.map((x) => `<li><div class="grow"><a href="#campaign/${x.id}" data-act="close"><b>${esc(x.name)}</b></a><span class="sub">${esc(x.brand)}</span></div>${pill(x.status)}</li>`).join('')}</ul>` : '<p class="sub">Not on any campaign yet.</p>'}
      ${ME.staffRole === 'owner' ? `<h3>Danger zone</h3><button class="btn danger small" data-act="del-creator" data-id="${c.id}">Delete this creator</button>` : ''}`, true);
  }

  // ---- brands -------------------------------------------------------------------
  async function viewBrands(main) {
    const { brands } = await api('GET', '/api/ws/brands');
    main.innerHTML = `
      <div class="hd"><div><h1>Brands</h1><p>The companies you run campaigns for, and their logins.</p></div><button class="btn" data-act="new-brand">+ Add brand</button></div>
      ${brands.length ? `<table class="tbl"><thead><tr><th>Brand</th><th class="hide-s">Contact</th><th>Campaigns</th><th class="hide-s">Logins</th></tr></thead><tbody>
        ${brands.map((b) => `<tr data-act="open-brand" data-id="${b.id}"><td><b>${esc(b.name)}</b>${b.website ? `<span class="sub">${esc(b.website)}</span>` : ''}</td>
          <td class="hide-s">${esc(b.contact_name || '—')}${b.contact_email ? `<span class="sub">${esc(b.contact_email)}</span>` : ''}</td>
          <td>${b.campaigns}${b.active ? ` <span class="sub" style="display:inline">(${b.active} active)</span>` : ''}</td><td class="hide-s">${b.logins.length || '<span class="sub">None</span>'}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">No brands yet. Add the first one, then create campaigns for it.</div>'}`;
    main.dataset.brands = JSON.stringify(brands);
  }

  function brandForm(b) {
    return `<form id="brandForm" data-id="${b.id || ''}">${field('Brand name', 'name', b.name, 'required maxlength="80"')}
      <div class="grid2">${field('Contact name', 'contact_name', b.contact_name)}${field('Contact email', 'contact_email', b.contact_email, 'type="email"')}</div>
      ${field('Website', 'website', b.website)}
      <label class="f"><span>Notes</span><textarea name="notes" maxlength="1000">${esc(b.notes)}</textarea></label>
      <p class="err" id="formErr"></p><div class="modal-ft"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">${b.id ? 'Save changes' : 'Add brand'}</button></div></form>`;
  }
  async function openBrand(id) {
    const { brands } = await api('GET', '/api/ws/brands');
    const b = brands.find((x) => x.id === Number(id));
    if (!b) return;
    openModal(b.name, `${brandForm(b)}
      <h3>Logins (${b.logins.length})</h3>
      ${b.logins.length ? `<ul class="list">${b.logins.map((l) => `<li><div class="grow"><b>${esc(l.name)}</b><span class="sub">${esc(l.email)}${l.last_login ? ' · last seen ' + ago(l.last_login) : ' · never signed in'}</span></div>${l.status === 'disabled' ? pill('disabled') : ''}
        <button class="btn small ghost" data-act="reset-brand-login" data-user="${l.id}">Reset password</button>
        <button class="btn small ghost" data-act="toggle-login" data-user="${l.id}" data-to="${l.status === 'disabled' ? 'active' : 'disabled'}">${l.status === 'disabled' ? 'On' : 'Off'}</button>
        <button class="btn small danger" data-act="del-login" data-user="${l.id}" aria-label="Delete login for ${esc(l.name)}">Delete</button></li>`).join('')}</ul>` : '<p class="sub">No logins yet. A brand login lets them see their own campaigns and ambassadors.</p>'}
      <form id="loginAddForm" data-id="${b.id}" style="margin-top:14px"><div class="grid3">${field('Name', 'name', b.contact_name)}${field('Email', 'email', b.contact_email, 'type="email" required')}
        <label class="f"><span>Password</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label></div>
        <p class="err" id="loginErr"></p><button class="btn small">Create brand login</button></form>
      <h3>Campaigns (${b.campaigns})</h3><button class="btn small ghost" data-act="new-campaign" data-brand="${b.id}">+ New campaign for ${esc(b.name)}</button>
      ${ME.staffRole === 'owner' ? `<h3>Danger zone</h3><button class="btn danger small" data-act="del-brand" data-id="${b.id}">Delete this brand</button>` : ''}`, true);
  }

  // ---- content: review queue ----------------------------------------------------------
  const cpill = (c) => `<span class="pill ${esc(c.status)}">${esc(c.status === 'changes_requested' && c.changesFrom === 'client' ? 'Brand wants changes' : CONTENT_LABEL[c.status] || c.status)}</span>`;
  const thumb = (c, big) => c.kind === 'video'
    ? `<video class="${big ? 'media' : 'thumb'}" src="${esc(c.url)}${big ? '' : '#t=0.1'}" preload="metadata" ${big ? 'controls playsinline' : 'muted playsinline'}></video>`
    : `<img class="${big ? 'media' : 'thumb'}" src="${esc(c.url)}" alt="${esc(c.creator.name)}’s ${esc(c.platform)} post" loading="lazy">`;
  const contentCard = (c) => `<button type="button" class="ccard" data-act="open-content" data-id="${c.id}">${thumb(c)}
    <span class="ccard-b"><b>${esc(c.creator.name)}</b><span class="sub">${esc(c.campaign)} · ${esc(c.platform)}${c.version > 1 ? ' · v' + c.version : ''}</span>${cpill(c)}<span class="sub">${ago(c.updatedAt)}</span></span></button>`;

  async function viewContent(main) {
    const v = view.content;
    main.innerHTML = `
      <div class="hd"><div><h1>Content</h1><p>Review what ambassadors upload. Approved items go to the brand.</p></div></div>
      <div class="bar"><input type="search" id="ctq" placeholder="Search creator, campaign or brand" value="${esc(v.q)}" aria-label="Search content"><div class="chips" id="ctChips"></div></div>
      <div id="ctList"></div>`;
    const load = async () => {
      const qs = new URLSearchParams(); if (v.q) qs.set('q', v.q); if (v.status) qs.set('status', v.status);
      const r = await api('GET', '/api/ws/content?' + qs);
      const n = (s) => r.counts[s] || 0;
      $('#ctChips').innerHTML = ['submitted', 'changes_requested', 'with_client', 'approved', ''].map((s) =>
        `<button class="chip${v.status === s ? ' on' : ''}" data-act="ct-filter" data-status="${s}">${s ? CONTENT_LABEL[s] + ' (' + n(s) + ')' : 'All'}</button>`).join('');
      $('#ctList').innerHTML = r.content.length ? `<div class="cgrid">${r.content.map(contentCard).join('')}</div>`
        : `<div class="empty">${v.q || v.status ? (v.status === 'submitted' && !v.q ? 'Nothing is waiting for review. 🎉' : 'Nothing matches.') : 'No content yet. Approved ambassadors upload from their portal.'}</div>`;
    };
    let t; $('#ctq').addEventListener('input', (e) => { v.q = e.target.value.trim(); clearTimeout(t); t = setTimeout(() => load().catch(fail), 200); });
    main._reload = load;
    await load();
  }

  async function openContent(id) {
    const { content: c } = await api('GET', '/api/ws/content/' + id);
    const tl = c.feedback.map((f) => `<li><div class="grow"><b>${esc(f.author || f.from_role)}</b> · ${esc({ submitted: 'uploaded', resubmitted: 'sent a new version', approved: 'approved it for the brand', changes: 'asked for changes', client_approved: 'approved', client_changes: 'asked for changes' }[f.action] || f.action)}${f.version > 1 ? ' (v' + f.version + ')' : ''}${f.note ? `<span class="sub" style="white-space:pre-wrap">${esc(f.note)}</span>` : ''}</div><span class="when">${ago(f.created_at)}</span></li>`).join('');
    let actions = '';
    if (c.status === 'submitted') {
      actions = `<h3>Review</h3><form id="reviewForm" data-id="${c.id}">
        <div class="checks">${c.checklist.map((k) => `<label><input type="checkbox" name="${k.key}"${c.lastChecklist && c.lastChecklist[k.key] ? '' : ''}> <span>${esc(k.label)}</span></label>`).join('')}</div>
        <label class="f"><span>Note (required if you ask for changes; the creator sees it)</span><textarea name="note" maxlength="1000"></textarea></label>
        <p class="err" id="formErr"></p>
        <div class="modal-ft"><button type="button" class="btn ghost" data-act="review-changes">Request changes</button><button type="button" class="btn" data-act="review-approve">Approve and send to ${esc(c.brand)}</button></div></form>`;
    } else if (c.status === 'with_client') {
      actions = `<h3>Waiting on ${esc(c.brand)}</h3><p class="sub">The brand approves from their portal. If they answered you by email instead, record it here.</p>
        <form id="clientForm" data-id="${c.id}"><label class="f"><span>How did they respond?</span><textarea name="note" maxlength="1000" placeholder="e.g. Approved by email on Dec 3"></textarea></label><p class="err" id="formErr"></p>
        <div class="modal-ft"><button type="button" class="btn ghost" data-act="client-record" data-action="changes">They want changes</button><button type="button" class="btn" data-act="client-record" data-action="approve">They approved</button></div></form>`;
    } else if (c.status === 'changes_requested') {
      actions = `<p class="note">Waiting on ${c.changesFrom === 'client' ? 'the creator to fix what the brand asked for' : 'the creator to send a new version'}.</p>`;
    }
    openModal(c.creator.name + ' · ' + c.campaign, `
      <div class="cview">${thumb(c, true)}</div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0 4px">${cpill(c)}<span class="sub" style="display:inline">${esc(c.platform)} · ${esc(c.brand)} · ${esc(c.creator.school || 'No school')} · v${c.version}</span></div>
      ${c.caption ? `<p class="brief" style="margin:8px 0">${esc(c.caption)}</p>` : '<p class="sub">No caption.</p>'}
      ${c.versions.length > 1 ? `<p class="sub">Earlier versions: ${c.versions.slice(1).map((v) => `<a href="${esc(v.url)}" target="_blank" rel="noopener">v${v.version}</a>`).join(', ')}</p>` : ''}
      <p><a href="${esc(c.url)}" target="_blank" rel="noopener">Open full size ↗</a></p>
      ${c.status === 'approved' ? `<form id="linkForm" data-id="${c.id}" class="linkrow"><label class="f" style="flex:1;margin:0"><span>Live post link</span><input name="url" value="${esc(c.postUrl)}" placeholder="https://instagram.com/p/…" maxlength="500"></label><button class="btn small">Save link</button></form><p class="err" id="formErr"></p>` : ''}
      ${actions}
      <h3>History</h3><ul class="list">${tl}</ul>
      <h3>Danger zone</h3><button class="btn danger small" data-act="del-content" data-id="${c.id}">Delete this item and its files</button>`, true);
  }

  // ---- reports ---------------------------------------------------------------------------
  const dur = (hrs) => (hrs == null ? '—' : hrs < 1 ? Math.max(1, Math.round(hrs * 60)) + ' min' : hrs < 48 ? hrs.toFixed(1).replace(/\.0$/, '') + ' h' : (hrs / 24).toFixed(1).replace(/\.0$/, '') + ' days');
  const rate = (n) => (n == null ? '—' : n + '%');
  const rtile = (n, l) => `<div class="tile"><b>${esc(n)}</b><span>${esc(l)}</span></div>`;
  let reportData = null;           // what's on screen, so the CSV button exports exactly that

  function csvDownload(name, rows) {
    // a cell that starts with = + - @ would run as a formula in Excel, so it gets a leading apostrophe
    const cell = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const slug = (t) => String(t || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'report';
  const today = () => new Date().toISOString().slice(0, 10);
  function printReport(title) {
    const prev = document.title; document.title = title;
    const done = () => { document.title = prev; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); window.print();
  }

  async function viewReports(main) {
    const v = view.reports;
    main.innerHTML = `
      <div class="hd no-print"><div><h1>Reports</h1><p>How campaigns and ambassadors are doing. Download any of them as a PDF or CSV.</p></div></div>
      <div class="chips no-print" style="margin-bottom:16px">${[['performance', 'Performance'], ['individual', 'Individual'], ['brands', 'Brand reports']].map(([k, l]) => `<button class="chip${v.tab === k ? ' on' : ''}" data-act="rp-tab" data-tab="${k}">${l}</button>`).join('')}</div>
      <div id="rpBody"></div>`;
    if (v.tab === 'individual') await reportIndividual($('#rpBody'));
    else if (v.tab === 'brands') await reportBrands($('#rpBody'));
    else await reportPerformance($('#rpBody'));
  }

  async function reportPerformance(box) {
    const v = view.reports;
    const [{ brands }, { campaigns: all }] = await Promise.all([api('GET', '/api/ws/brands'), api('GET', '/api/ws/campaigns')]);
    const camps = all.filter((c) => !v.brand || String(c.brand_id) === String(v.brand));
    box.innerHTML = `<div class="bar no-print">
        <select id="rfBrand" aria-label="Brand" style="max-width:200px"><option value="">All brands</option>${brands.map((b) => `<option value="${b.id}"${String(b.id) === String(v.brand) ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
        <select id="rfCamp" aria-label="Campaign" style="max-width:240px"><option value="">All campaigns</option>${camps.map((c) => `<option value="${c.id}"${String(c.id) === String(v.campaign) ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <label class="inl">From <input type="date" id="rfFrom" value="${esc(v.from)}"></label><label class="inl">To <input type="date" id="rfTo" value="${esc(v.to)}"></label>
        <span style="flex:1"></span><button class="btn ghost small" data-act="rp-csv">Download CSV</button><button class="btn small" data-act="rp-print">Download PDF</button></div>
      <div id="rpt"></div>`;
    const load = async () => {
      const qs = new URLSearchParams(); ['brand', 'campaign', 'from', 'to'].forEach((k) => { if (v[k]) qs.set(k, v[k]); });
      const d = await api('GET', '/api/ws/reports/performance?' + qs); reportData = { kind: 'performance', d };
      const t = d.totals;
      const range = v.from || v.to ? `Content uploaded ${v.from ? 'from ' + dateText(v.from) : ''} ${v.to ? 'to ' + dateText(v.to) : ''}` : 'All time';
      $('#rpt').innerHTML = `<div class="print-hd"><b>Campus Creators</b> · Performance report<span>${esc(range)} · ${esc(dateText(today()))}</span></div>
        <div class="tiles">${rtile(t.campaigns, 'Campaigns')}${rtile(t.creators, 'Ambassadors')}${rtile(t.submitted, 'Content submitted')}${rtile(t.approved, 'Approved by brands')}${rtile(rate(t.approvalRate), 'Approval rate')}</div>
        <div class="tiles">${rtile(rate(t.firstPassRate), 'Approved without changes')}${rtile(dur(t.avgHoursToApproval), 'Avg time to approval')}${rtile(t.inReview + t.withClient, 'Waiting on review or brand')}${rtile(t.posted, 'Live post links')}${rtile(t.schools, 'Schools')}</div>
        <h2 class="rh">By campaign</h2>${t.campaigns ? `<table class="tbl"><thead><tr><th>Campaign</th><th>Status</th><th>Ambassadors</th><th>Submitted</th><th>Approved</th><th>Waiting</th><th class="hide-s">No changes</th></tr></thead><tbody>
          ${d.campaigns.map((c) => `<tr><td><a href="#campaign/${c.id}"><b>${esc(c.name)}</b></a><span class="sub">${esc(c.brand)}</span></td><td>${pill(c.status)}</td><td>${c.creators}</td><td>${c.submitted}</td><td>${c.approved}</td><td>${c.inReview + c.withClient + c.changes}</td><td class="hide-s">${rate(c.firstPassRate)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No campaigns match.</div>'}
        <h2 class="rh">By ambassador</h2>${d.creators.length ? `<table class="tbl"><thead><tr><th>Ambassador</th><th class="hide-s">School</th><th>Campaigns</th><th>Submitted</th><th>Approved</th><th class="hide-s">No changes</th></tr></thead><tbody>
          ${d.creators.map((c) => `<tr><td><a href="#" data-act="rp-who" data-id="${c.id}" data-name="${esc(c.name)}"><b>${esc(c.name)}</b></a></td><td class="hide-s">${esc(c.school || '—')}</td><td>${c.campaigns}</td><td>${c.submitted}</td><td>${c.approved}</td><td class="hide-s">${rate(c.firstPassRate)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No ambassadors on these campaigns yet.</div>'}
        <h2 class="rh">By school</h2>${d.schools.length ? `<table class="tbl"><thead><tr><th>School</th><th>Ambassadors</th><th>Submitted</th><th>Approved</th></tr></thead><tbody>
          ${d.schools.map((x) => `<tr><td><b>${esc(x.school)}</b></td><td>${x.creators}</td><td>${x.submitted}</td><td>${x.approved}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nothing to show.</div>'}`;
    };
    const bind = (id, key) => $('#' + id).addEventListener('change', (e) => { v[key] = e.target.value; if (key === 'brand') v.campaign = ''; if (key === 'brand') reportPerformance(box).catch(fail); else load().catch(fail); });
    bind('rfBrand', 'brand'); bind('rfCamp', 'campaign'); bind('rfFrom', 'from'); bind('rfTo', 'to');
    await load();
  }

  async function reportIndividual(box) {
    const v = view.reports;
    box.innerHTML = `<div class="bar no-print"><div class="assign"><input type="search" id="rpq" placeholder="Search an ambassador by name, school or handle" autocomplete="off" value="${esc(v.q)}" aria-label="Search ambassadors"><div class="pick" id="rpRes" hidden></div></div>
      <span style="flex:1"></span><span id="rpBtns"></span></div><div id="rpt"><div class="empty">Search for an ambassador to see their report.</div></div>`;
    let t;
    $('#rpq').addEventListener('input', (e) => {
      v.q = e.target.value.trim(); clearTimeout(t);
      t = setTimeout(async () => {
        const res = $('#rpRes');
        if (!v.q) { res.hidden = true; return; }
        const r = await api('GET', '/api/ws/creators?q=' + encodeURIComponent(v.q));
        res.hidden = false;
        res.innerHTML = r.creators.length ? r.creators.slice(0, 8).map((c) => `<a href="#" class="pickrow" data-act="rp-who" data-id="${c.id}" data-name="${esc(c.name)}"><span class="avatar">${esc(initials(c.name))}</span><span class="grow"><b>${esc(c.name)}</b><span class="sub">${esc([c.school, place(c)].filter(Boolean).join(' · ') || '—')}</span></span>${pill(c.status)}</a>`).join('') : '<p class="sub" style="padding:12px">No ambassadors match.</p>';
      }, 180);
    });
    if (v.who) await showIndividual(v.who.id);
  }

  async function showIndividual(id) {
    const d = await api('GET', '/api/ws/reports/creator/' + id); reportData = { kind: 'individual', d };
    const c = d.creator, t = d.totals, v = view.reports;
    v.who = { id: c.id, name: c.name };
    $('#rpRes').hidden = true; $('#rpq').value = c.name;
    $('#rpBtns').innerHTML = '<button class="btn ghost small" data-act="rp-csv">Download CSV</button> <button class="btn small" data-act="rp-print">Download PDF</button>';
    $('#rpt').innerHTML = `<div class="print-hd"><b>Campus Creators</b> · Ambassador report<span>${esc(dateText(today()))}</span></div>
      <div class="card indiv"><span class="avatar big">${esc(initials(c.name))}</span><div class="grow"><h2 style="font-size:24px;margin:0">${esc(c.name)} ${pill(c.status)}</h2>
        <p class="sub" style="display:block">${esc([c.school, c.program].filter(Boolean).join(' · ') || 'No school on file')}${place(c) ? ' · ' + esc(place(c)) : ''}</p>
        <p class="sub" style="display:block">${esc(handles(c) || 'No handles on file')}${c.followers ? ' · ' + compact(c.followers) + ' followers' : ''}${c.email ? ' · ' + esc(c.email) : ''}</p></div></div>
      <div class="tiles" style="margin-top:14px">${rtile(t.campaigns, 'Campaigns')}${rtile(t.submitted, 'Content submitted')}${rtile(t.approved, 'Approved by brands')}${rtile(rate(t.firstPassRate), 'Approved without changes')}${rtile(dur(t.avgHoursToApproval), 'Avg time to approval')}</div>
      ${d.campaigns.length ? d.campaigns.map((x) => `<h2 class="rh"><a href="#campaign/${x.id}">${esc(x.name)}</a> <span class="sub" style="display:inline">${esc(x.brand)} · ${esc(x.start_date || x.end_date ? (dateText(x.start_date) || '…') + ' → ' + (dateText(x.end_date) || '…') : 'no dates')}</span> ${pill(x.status)}</h2>
        ${x.items.length ? `<table class="tbl"><thead><tr><th>Platform</th><th>Status</th><th>Uploaded</th><th class="hide-s">Versions</th><th>Live post</th></tr></thead><tbody>${x.items.map((i) => `<tr><td>${esc(i.platform)}</td><td><span class="pill ${esc(i.status)}">${esc(CONTENT_LABEL[i.status] || i.status)}</span></td><td>${esc(dateText(i.createdAt.slice(0, 10)))}</td><td class="hide-s">${i.versions}</td>
          <td>${i.postUrl ? `<a href="${esc(i.postUrl)}" target="_blank" rel="noopener noreferrer">View post</a>` : '<span class="sub">—</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nothing uploaded for this campaign.</p>'}`).join('') : '<div class="empty">Not on any campaign yet.</div>'}`;
  }

  async function reportBrands(box) {
    const { reports } = await api('GET', '/api/ws/brand-reports');
    box.innerHTML = `<div class="bar"><span class="sub" style="display:inline">Private, passcode-protected pages you send to a brand. Start from a campaign so the creators and posts fill in by themselves.</span><span style="flex:1"></span>
      <button class="btn small" data-act="br-new">+ New from a campaign</button></div>
      ${reports.length ? `<table class="tbl"><thead><tr><th>Report</th><th>Campaign</th><th class="hide-s">Creators</th><th class="hide-s">Posts</th><th></th></tr></thead><tbody>
        ${reports.map((r) => `<tr><td><b>${esc(r.title)}</b><span class="sub">${esc(r.brand)} · passcode ${esc(r.passcode)}</span></td>
          <td>${r.campaign ? `<a href="#campaign/${r.campaignId}">${esc(r.campaign)}</a>` : '<span class="pill pending">No campaign</span>'}</td><td class="hide-s">${r.creators}</td><td class="hide-s">${r.posts}</td>
          <td><div class="row-btns" style="justify-content:flex-end"><button class="btn small ghost" data-act="br-copy" data-slug="${esc(r.slug)}" data-pass="${esc(r.passcode)}">Copy link + passcode</button>
            <a class="btn small ghost" href="/report/${esc(r.slug)}" target="_blank" rel="noopener">Open</a>
            ${r.campaignId ? `<button class="btn small ghost" data-act="br-sync" data-id="${r.id}">Update from campaign</button>` : `<button class="btn small" data-act="br-link" data-id="${r.id}">Link to a campaign</button>`}</div></td></tr>`).join('')}</tbody></table>
        <p class="sub" style="margin-top:10px">To edit a report’s look (logos, photos, rates), open it in the <a href="/admin#reports">site admin</a>.</p>`
        : '<div class="empty">No brand reports yet. Create one from a campaign.</div>'}`;
  }

  async function brandReportCard(c) {
    const r = c.brandReport;
    return `<div class="card" style="margin-top:16px"><h2>Brand report</h2>${r
      ? `<p><b>${esc(r.title)}</b><span class="sub">${r.creators} creator${r.creators === 1 ? '' : 's'} · ${r.posts} post${r.posts === 1 ? '' : 's'} · passcode ${esc(r.passcode)}</span></p>
         <div class="row-btns"><button class="btn small" data-act="br-copy" data-slug="${esc(r.slug)}" data-pass="${esc(r.passcode)}">Copy link + passcode</button><a class="btn small ghost" href="/report/${esc(r.slug)}" target="_blank" rel="noopener">Open</a>
         <button class="btn small ghost" data-act="br-sync" data-id="${r.id}">Update from campaign</button></div>`
      : `<p class="sub">Send ${esc(c.brand)} a private page with the ambassadors and posts for this campaign. It fills in from approved content and the live links ambassadors add.</p>
         <button class="btn small" data-act="br-create" data-id="${c.id}">Create brand report</button>`}</div>`;
  }

  // ---- team ---------------------------------------------------------------------
  async function viewTeam(main) {
    const { team, canManage } = await api('GET', '/api/ws/team');
    main.innerHTML = `
      <div class="hd"><div><h1>Team</h1><p>Everyone at Campus Creators with a Workspace login. Owners manage the team; managers run campaigns.</p></div>
        ${canManage ? '<button class="btn" data-act="new-member">+ Add team member</button>' : ''}</div>
      ${ME.virtual ? '<div class="note">You’re in with the admin passcode. Add named logins here so everyone signs in as themselves.</div>' : ''}
      ${team.length ? `<table class="tbl"><thead><tr><th>Name</th><th>Role</th><th class="hide-s">Last sign-in</th><th></th></tr></thead><tbody>
        ${team.map((m) => `<tr><td><b>${esc(m.name)}</b><span class="sub">${esc(m.email)}</span></td><td><span class="pill ${esc(m.staff_role)}">${esc(m.staff_role)}</span>${m.status === 'disabled' ? ' ' + pill('disabled') : ''}</td>
          <td class="hide-s">${m.last_login ? ago(m.last_login) : 'Never'}</td>
          <td>${canManage ? `<button class="btn small ghost" data-act="edit-member" data-id="${m.id}" data-json='${esc(JSON.stringify(m))}'>Manage</button>` : ''}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">No named logins yet.</div>'}`;
  }

  // ---- ctas: clicks -------------------------------------------------------------
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act, id = t.dataset.id;
    if (t.tagName === 'A' && act !== 'close') e.preventDefault();
    try {
      switch (act) {
        case 'logout': await api('POST', '/api/ws/logout'); ME = null; showGate(); break;
        case 'close': closeModal(); break;
        case 'camp-filter': view.campaigns.status = t.dataset.status; route(); break;
        case 'cr-filter': view.creators.status = t.dataset.status; route(); break;
        case 'open-campaign': location.hash = '#campaign/' + id; break;
        case 'rp-tab': view.reports.tab = t.dataset.tab; route(); break;
        case 'rp-who': {
          view.reports.tab = 'individual'; view.reports.who = { id: Number(id), name: t.dataset.name };
          if (!$('#rpq')) { await route(); } else { await showIndividual(id); }
          break;
        }
        case 'rp-print': printReport(reportData && reportData.kind === 'individual' ? `${reportData.d.creator.name} - ambassador report` : 'Campus Creators - performance report'); break;
        case 'rp-csv': {
          if (!reportData) break;
          if (reportData.kind === 'performance') {
            const d = reportData.d;
            csvDownload(`campus-creators-performance-${today()}.csv`, [['Campaign', 'Brand', 'Status', 'Start', 'End', 'Ambassadors', 'Submitted', 'Approved', 'Waiting', 'Approved without changes %']]
              .concat(d.campaigns.map((c) => [c.name, c.brand, c.status, c.start_date, c.end_date, c.creators, c.submitted, c.approved, c.inReview + c.withClient + c.changes, c.firstPassRate == null ? '' : c.firstPassRate]))
              .concat([[], ['Ambassador', 'School', 'Campaigns', 'Submitted', 'Approved', 'Approved without changes %']])
              .concat(d.creators.map((c) => [c.name, c.school, c.campaigns, c.submitted, c.approved, c.firstPassRate == null ? '' : c.firstPassRate]))
              .concat([[], ['School', 'Ambassadors', 'Submitted', 'Approved']]).concat(d.schools.map((x) => [x.school, x.creators, x.submitted, x.approved])));
          } else {
            const d = reportData.d;
            csvDownload(`${slug(d.creator.name)}-ambassador-report-${today()}.csv`, [['Ambassador', 'School', 'Campaign', 'Brand', 'Platform', 'Status', 'Uploaded', 'Versions', 'Live post']]
              .concat(d.campaigns.flatMap((c) => (c.items.length ? c.items : [{ platform: '', status: 'nothing uploaded', createdAt: '', versions: '', postUrl: '' }]).map((i) => [d.creator.name, d.creator.school, c.name, c.brand, i.platform, CONTENT_LABEL[i.status] || i.status, i.createdAt.slice(0, 10), i.versions, i.postUrl]))));
          }
          break;
        }
        case 'br-new': {
          const [{ campaigns }, { reports }] = await Promise.all([api('GET', '/api/ws/campaigns'), api('GET', '/api/ws/brand-reports')]);
          const used = new Set(reports.map((r) => r.campaignId));
          const free = campaigns.filter((c) => !used.has(c.id));
          openModal('New brand report', free.length ? `<p class="sub" style="margin-top:0">Pick the campaign. Creators and posts are filled in from approved content.</p><div class="pick">${free.map((c) => `<a href="#" class="pickrow" data-act="br-create" data-id="${c.id}"><span class="grow"><b>${esc(c.name)}</b><span class="sub">${esc(c.brand)} · ${c.creators} ambassador${c.creators === 1 ? '' : 's'}</span></span>${pill(c.status)}</a>`).join('')}</div>`
            : '<p>Every campaign already has a brand report, or there are no campaigns yet.</p>');
          break;
        }
        case 'br-create': {
          const r = await api('POST', `/api/ws/campaigns/${id}/brand-report`);
          closeModal();
          toast(r.empty ? 'Report created, but no content has been approved by the brand yet' : r.missingLinks ? `Report created. ${r.missingLinks} approved post${r.missingLinks === 1 ? ' has' : 's have'} no live link yet` : 'Brand report created');
          route(); break;
        }
        case 'br-sync': {
          const r = await api('POST', `/api/ws/brand-reports/${id}/sync`);
          toast(r.addedCreators || r.addedPosts ? `Added ${r.addedCreators} creator${r.addedCreators === 1 ? '' : 's'} and ${r.addedPosts} post${r.addedPosts === 1 ? '' : 's'}` + (r.missingLinks ? `. ${r.missingLinks} still need a live link` : '') : r.missingLinks ? `Nothing new. ${r.missingLinks} approved post${r.missingLinks === 1 ? ' has' : 's have'} no live link yet` : 'Already up to date');
          route(); break;
        }
        case 'br-link': {
          const { campaigns } = await api('GET', '/api/ws/campaigns');
          openModal('Link to a campaign', `<div class="pick">${campaigns.map((c) => `<a href="#" class="pickrow" data-act="br-link-do" data-id="${id}" data-campaign="${c.id}"><span class="grow"><b>${esc(c.name)}</b><span class="sub">${esc(c.brand)}</span></span>${pill(c.status)}</a>`).join('') || '<p class="sub" style="padding:12px">No campaigns yet.</p>'}</div>`);
          break;
        }
        case 'br-link-do': await api('PATCH', '/api/ws/brand-reports/' + id, { campaignId: Number(t.dataset.campaign) }); closeModal(); toast('Linked'); route(); break;
        case 'br-copy': {
          const text = `${location.origin}/report/${t.dataset.slug}\nPasscode: ${t.dataset.pass}`;
          try { await navigator.clipboard.writeText(text); toast('Link and passcode copied'); } catch (e2) { prompt('Copy this:', text); }
          break;
        }
        case 'ct-filter': view.content.status = t.dataset.status; route(); break;
        case 'open-content': await openContent(id); break;
        case 'review-approve': case 'review-changes': {
          const f = $('#reviewForm');
          const checklist = {}; $$('input[type=checkbox]', f).forEach((i) => { checklist[i.name] = i.checked; });
          const approve = act === 'review-approve';
          try { await api('POST', `/api/ws/content/${f.dataset.id}/review`, { action: approve ? 'approve' : 'changes', checklist, note: f.note.value }); }
          catch (err) { $('#formErr').textContent = err.message; break; }
          closeModal(); toast(approve ? 'Approved and sent to the brand' : 'Sent back to the creator'); route(); break;
        }
        case 'client-record': {
          const f = $('#clientForm');
          try { await api('POST', `/api/ws/content/${f.dataset.id}/client-review`, { action: t.dataset.action, note: f.note.value }); }
          catch (err) { $('#formErr').textContent = err.message; break; }
          closeModal(); toast('Recorded'); route(); break;
        }
        case 'del-content': if (confirm('Delete this item and every version of its file? This can’t be undone.')) { await api('DELETE', '/api/ws/content/' + id); closeModal(); toast('Deleted'); route(); } break;
        case 'new-campaign': {
          await campaignForm(null);
          if (t.dataset.brand) { const s = $('#campForm [name=brandId]'); if (s) s.value = t.dataset.brand; }
          break;
        }
        case 'edit-campaign': { const { campaign } = await api('GET', '/api/ws/campaigns/' + id); await campaignForm(campaign); break; }
        case 'del-campaign': if (confirm('Delete this campaign? Its ambassador list goes with it.')) { await api('DELETE', '/api/ws/campaigns/' + id); toast('Campaign deleted'); location.hash = '#campaigns'; } break;
        case 'add-creators': await addCreatorsModal(Number(id)); break;
        case 'remove-creator': await api('DELETE', `/api/ws/campaigns/${id}/creators/${t.dataset.creator}`); toast('Removed'); route(); break;
        case 'open-creator': if (!$('#modal').hidden) closeModal(); await openCreator(id); break;
        case 'new-creator': openModal('Add a creator', creatorFormHtml({ name: '', email: '', school: '', program: '', city: '', province: '', instagram: '', tiktok: '', youtube: '', followers: 0, focus: '', bio: '', notes: '' }, true), true); break;
        case 'set-status': {
          await api('PATCH', '/api/ws/creators/' + id, { status: t.dataset.status });
          toast(t.dataset.status === 'approved' ? 'Approved' : 'Updated');
          if (t.dataset.stay) { closeModal(); }
          route(); break;
        }
        case 'del-creator': if (confirm('Delete this creator and their login for good?')) { await api('DELETE', '/api/ws/creators/' + id); closeModal(); toast('Deleted'); route(); } break;
        case 'import-roster': {
          const r = await api('POST', '/api/ws/creators/import-roster');
          toast(r.added ? `Imported ${r.added} ambassador${r.added === 1 ? '' : 's'}` : 'Nothing new to import'); route(); break;
        }
        case 'reset-login': {
          const pw = prompt(t.dataset.new ? 'Choose a password for this creator (8+ characters):' : 'New password for this creator (8+ characters):');
          if (!pw) break;
          await api('POST', `/api/ws/creators/${id}/login`, { password: pw }); toast('Login saved'); closeModal(); route(); break;
        }
        case 'toggle-login': await api('PATCH', '/api/ws/logins/' + t.dataset.user, { status: t.dataset.to }); toast('Updated'); closeModal(); route(); break;
        case 'new-brand': openModal('Add a brand', brandForm({ name: '', contact_name: '', contact_email: '', website: '', notes: '' })); break;
        case 'open-brand': await openBrand(id); break;
        case 'del-brand': if (confirm('Delete this brand and its logins?')) { await api('DELETE', '/api/ws/brands/' + id); closeModal(); toast('Deleted'); route(); } break;
        case 'reset-brand-login': { const pw = prompt('New password for this login (8+ characters):'); if (pw) { await api('PATCH', '/api/ws/logins/' + t.dataset.user, { password: pw }); toast('Password changed'); } break; }
        case 'del-login': if (confirm('Delete this brand login?')) { await api('DELETE', '/api/ws/logins/' + t.dataset.user); toast('Deleted'); const bid = $('#brandForm').dataset.id; closeModal(); await openBrand(bid); route(); } break;
        case 'new-member': openModal('Add a team member', `<form id="memberForm">${field('Name', 'name', '', 'required')}${field('Email', 'email', '', 'type="email" required')}
          <label class="f"><span>Password</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label>
          <label class="f"><span>Role</span><select name="staff_role"><option value="manager">Manager: runs campaigns and creators</option><option value="owner">Owner: also manages the team and deletes things</option></select></label>
          <p class="err" id="formErr"></p><div class="modal-ft"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">Add</button></div></form>`); break;
        case 'edit-member': {
          const m = JSON.parse(t.dataset.json);
          openModal(m.name, `<form id="memberEdit" data-id="${m.id}">${field('Name', 'name', m.name)}
            <label class="f"><span>Role</span><select name="staff_role">${opts(['manager', 'owner'], m.staff_role, (s) => s[0].toUpperCase() + s.slice(1))}</select></label>
            <label class="f"><span>New password (leave blank to keep)</span><input name="password" type="password" minlength="8" autocomplete="new-password"></label>
            <p class="err" id="formErr"></p>
            <div class="modal-ft"><button type="button" class="btn danger" data-act="del-member" data-id="${m.id}">Delete</button>
            <button type="button" class="btn ghost" data-act="toggle-member" data-id="${m.id}" data-to="${m.status === 'disabled' ? 'active' : 'disabled'}">${m.status === 'disabled' ? 'Turn login on' : 'Turn login off'}</button>
            <button class="btn">Save</button></div></form>`);
          break;
        }
        case 'toggle-member': await api('PATCH', '/api/ws/team/' + id, { status: t.dataset.to }); closeModal(); toast('Updated'); route(); break;
        case 'del-member': if (confirm('Delete this team login?')) { await api('DELETE', '/api/ws/team/' + id); closeModal(); toast('Deleted'); route(); } break;
      }
    } catch (err) { fail(err); }
  });

  // ---- forms --------------------------------------------------------------------
  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'loginForm') return;
    e.preventDefault();
    const showErr = (m, id) => { const el = $('#' + (id || 'formErr')); if (el) el.textContent = m; else toast(m, true); };
    const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
    try {
      const d = formData(f);
      if (f.id === 'campForm') {
        const id = f.dataset.id;
        const r = await api(id ? 'PATCH' : 'POST', '/api/ws/campaigns' + (id ? '/' + id : ''), d);
        closeModal(); toast(id ? 'Saved' : 'Campaign created');
        if (!id) location.hash = '#campaign/' + r.id; else route();
      } else if (f.id === 'addForm') {
        const ids = $$('input[name=c]:checked', f).map((i) => Number(i.value));
        const r = await api('POST', `/api/ws/campaigns/${f.dataset.id}/creators`, { creatorIds: ids });
        closeModal(); toast(`Added ${r.added}`); route();
      } else if (f.id === 'creatorForm') {
        const id = f.dataset.id;
        await api(id ? 'PATCH' : 'POST', '/api/ws/creators' + (id ? '/' + id : ''), d);
        closeModal(); toast(id ? 'Saved' : 'Creator added'); route();
      } else if (f.id === 'brandForm') {
        const id = f.dataset.id;
        await api(id ? 'PATCH' : 'POST', '/api/ws/brands' + (id ? '/' + id : ''), d);
        closeModal(); toast(id ? 'Saved' : 'Brand added'); route();
      } else if (f.id === 'loginAddForm') {
        try { await api('POST', `/api/ws/brands/${f.dataset.id}/logins`, d); toast('Login created'); const bid = f.dataset.id; closeModal(); await openBrand(bid); route(); }
        catch (err) { showErr(err.message, 'loginErr'); }
      } else if (f.id === 'memberForm') {
        await api('POST', '/api/ws/team', d); closeModal(); toast('Team member added'); route();
      } else if (f.id === 'linkForm') {
        try { await api('POST', `/api/ws/content/${f.dataset.id}/post-url`, d); toast('Link saved'); } catch (err) { showErr(err.message); }
      } else if (f.id === 'memberEdit') {
        await api('PATCH', '/api/ws/team/' + f.dataset.id, d); closeModal(); toast('Saved'); route();
      }
    } catch (err) { showErr(err.message); }
    if (btn) btn.disabled = false;
  });

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  $('#modal').addEventListener('mousedown', (e) => { if (e.target === $('#modal')) closeModal(); });
  $('#menuBtn').addEventListener('click', () => { const o = $('#side').classList.toggle('open'); $('#menuBtn').setAttribute('aria-expanded', String(o)); });

  // ---- boot ---------------------------------------------------------------------
  async function boot() {
    try {
      const r = await api('GET', '/api/ws/me');
      if (!r.user) return showGate();
      if (r.user.role !== 'staff') { location.href = '/portal'; return; }
      ME = r.user; ME.virtual = r.user.id === 0;
      showApp(); await route();
    } catch (e) { showGate(); }
  }
  boot();
})();
