// Sign-in and home for campus ambassadors and brand partners.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PROVINCES = ['', 'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
  const dateText = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const place = (c) => [c.city, c.province].filter(Boolean).join(', ');
  const pill = (s) => `<span class="pill ${esc(s)}">${esc(s)}</span>`;

  async function api(method, url, body) {
    const opt = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(url, opt);
    let data = {}; try { data = await r.json(); } catch (e) {}
    if (!r.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = r.status; throw e; }
    return data;
  }
  let tt;
  function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3200); }
  const openModal = (title, html) => { $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').hidden = false; const f = $('#modalBody input'); if (f) f.focus(); };
  const closeModal = () => { $('#modal').hidden = true; };
  $('#modalX').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  $('#modal').addEventListener('mousedown', (e) => { if (e.target === $('#modal')) closeModal(); });

  function showGate() { $('#app').hidden = true; $('#gate').hidden = false; }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#gateError').textContent = '';
    try {
      const r = await api('POST', '/api/ws/login', { email: $('#lEmail').value, password: $('#lPass').value });
      if (r.user.role === 'staff') { location.href = '/workspace'; return; }
      $('#lPass').value = ''; await boot();
    } catch (err) { $('#gateError').textContent = err.message; }
  });
  $('#outBtn').addEventListener('click', async () => { try { await api('POST', '/api/ws/logout'); } catch (e) {} showGate(); });
  $('#pwBtn').addEventListener('click', () => {
    openModal('Change password', `<form id="pwForm"><label class="f"><span>Current password</span><input type="password" name="current" autocomplete="current-password" required></label>
      <label class="f"><span>New password (8+ characters)</span><input type="password" name="next" autocomplete="new-password" minlength="8" required></label>
      <p class="err" id="formErr"></p><div class="modal-ft"><button class="btn">Change password</button></div></form>`);
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'pwForm') {
      e.preventDefault();
      const d = {}; new FormData(f).forEach((v, k) => { d[k] = v; });
      try { await api('POST', '/api/ws/password', d); closeModal(); toast('Password changed'); } catch (err) { $('#formErr').textContent = err.message; }
    } else if (f.id === 'profileForm') {
      e.preventDefault();
      const d = {}; new FormData(f).forEach((v, k) => { d[k] = v; });
      const btn = f.querySelector('button'); btn.disabled = true;
      try { await api('PATCH', '/api/ws/portal/profile', d); toast('Saved'); } catch (err) { toast(err.message, true); }
      btn.disabled = false;
    }
  });

  const campaignCard = (c, withCreators) => `<div class="card camp"><h3>${esc(c.name)} ${pill(c.status)}</h3>
    <div class="meta">${esc(c.brand || '')}${c.brand && (c.start_date || c.end_date) ? ' · ' : ''}${c.start_date || c.end_date ? esc(dateText(c.start_date) || '…') + ' → ' + esc(dateText(c.end_date) || '…') : ''}</div>
    ${c.brief ? `<div class="brief">${esc(c.brief)}</div>` : ''}
    ${withCreators ? (c.creators.length ? `<ul class="list" style="margin-top:10px">${c.creators.map((p) => `<li><span class="avatar">${esc(String(p.name).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase())}</span><div class="grow"><b>${esc(p.name)}</b>
      <span class="sub">${esc([p.school, place(p)].filter(Boolean).join(' · '))}${p.instagram ? ' · @' + esc(p.instagram) : ''}</span></div></li>`).join('')}</ul>` : '<p class="sub" style="margin-top:10px">Ambassadors will appear here once they’re assigned.</p>') : ''}</div>`;

  function creatorView(d) {
    const p = d.profile;
    const msg = p.status === 'pending' ? '<div class="note">Your application is being reviewed. We’ll approve you once we’ve checked your page. You can update your details below in the meantime.</div>'
      : p.status === 'rejected' ? '<div class="note bad">Thanks for applying. We can’t offer you a spot right now. Reply to our email if you’d like to know more.</div>'
      : p.status === 'paused' ? '<div class="note">Your ambassador profile is paused. Get in touch with Campus Creators to reactivate it.</div>' : '';
    const f = (label, name, val, extra) => `<label class="f"><span>${label}</span><input name="${name}" value="${esc(val)}" ${extra || ''}></label>`;
    $('#main').innerHTML = `<h1 style="font-size:32px;margin-bottom:4px">Hi ${esc(p.name.split(' ')[0])}</h1>
      <p style="color:var(--mute);margin:0 0 18px">${pill(p.status)} Campus ambassador${p.school ? ' · ' + esc(p.school) : ''}</p>${msg}
      ${p.status === 'approved' ? `<h2 style="font-size:15px;margin:0 0 10px">Your campaigns</h2>${d.campaigns.length ? d.campaigns.map((c) => campaignCard(c, false)).join('') : '<div class="empty" style="margin-bottom:16px">No campaigns yet. We’ll assign you when one fits your school and audience.</div>'}` : ''}
      <div class="card" style="margin-top:18px"><h2>Your profile</h2><form id="profileForm">
        <div class="grid2">${f('Full name', 'name', p.name, 'required maxlength="80"')}${f('Email (your login)', 'email_ro', p.email, 'disabled')}</div>
        <div class="grid2">${f('School', 'school', p.school)}${f('Program / year', 'program', p.program)}</div>
        <div class="grid2">${f('City', 'city', p.city)}<label class="f"><span>Province</span><select name="province">${PROVINCES.map((v) => `<option value="${v}"${v === p.province ? ' selected' : ''}>${v || '—'}</option>`).join('')}</select></label></div>
        <div class="grid3">${f('Instagram', 'instagram', p.instagram, 'placeholder="@handle"')}${f('TikTok', 'tiktok', p.tiktok, 'placeholder="@handle"')}${f('Followers', 'followers', p.followers || '', 'inputmode="numeric"')}</div>
        ${f('Focus', 'focus', p.focus)}
        <label class="f"><span>Bio</span><textarea name="bio" maxlength="600">${esc(p.bio)}</textarea></label>
        <button class="btn">Save profile</button></form></div>`;
  }
  function brandView(d) {
    $('#main').innerHTML = `<h1 style="font-size:32px;margin-bottom:4px">${esc(d.brand ? d.brand.name : 'Your campaigns')}</h1>
      <p style="color:var(--mute);margin:0 0 18px">Signed in as ${esc(d.user.name)}</p>
      ${d.campaigns.length ? d.campaigns.map((c) => campaignCard(c, true)).join('') : '<div class="empty">No live campaigns yet. Your Campus Creators contact will set them up here.</div>'}`;
  }

  async function boot() {
    try {
      const me = await api('GET', '/api/ws/me');
      if (!me.user) return showGate();
      if (me.user.role === 'staff') { location.href = '/workspace'; return; }
      const d = await api('GET', '/api/ws/portal');
      $('#gate').hidden = true; $('#app').hidden = false;
      d.role === 'creator' ? creatorView(d) : brandView(d);
    } catch (e) { showGate(); }
  }
  boot();
})();
