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

  const LABEL = { submitted: 'In review', changes_requested: 'Changes requested', with_client: 'Waiting on brand', approved: 'Approved' };
  const ago = (iso) => { const s = Math.max(1, (Date.now() - new Date(iso).getTime()) / 1000); return s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
  const cpill = (c) => `<span class="pill ${esc(c.status)}">${esc(c.status === 'with_client' && PORTAL.role === 'brand' ? 'Needs your approval' : c.status === 'changes_requested' && c.changesFrom === 'client' && PORTAL.role === 'brand' ? 'You asked for changes' : LABEL[c.status] || c.status)}</span>`;
  const thumb = (c, big) => c.kind === 'video'
    ? `<video class="${big ? 'media' : 'thumb'}" src="${esc(c.url)}${big ? '' : '#t=0.1'}" preload="metadata" ${big ? 'controls playsinline' : 'muted playsinline'}></video>`
    : `<img class="${big ? 'media' : 'thumb'}" src="${esc(c.url)}" alt="${esc(c.platform)} post by ${esc(c.creator.name)}" loading="lazy">`;
  let PORTAL = { role: '' };

  // multipart upload with a progress bar (fetch can't report upload progress)
  function upload(url, fd, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', url); x.withCredentials = true;
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onerror = () => reject(new Error('The upload failed. Check your connection and try again.'));
      x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch (e) {} x.status >= 200 && x.status < 300 ? resolve(d) : reject(new Error(d.error || 'The upload failed.')); };
      x.send(fd);
    });
  }
  function uploadForm(title, url, hasPlatform, submitText) {
    const plats = PORTAL.platforms || ['Instagram', 'TikTok', 'YouTube'];
    openModal(title, `<form id="uploadForm" data-url="${esc(url)}">
      <label class="f"><span>Photo or video (JPG, PNG, WEBP, MP4, MOV, WEBM)</span><input type="file" name="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" required></label>
      ${hasPlatform ? `<label class="f"><span>Where will it be posted?</span><select name="platform">${plats.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>` : ''}
      <label class="f"><span>${hasPlatform ? 'Caption' : 'Caption (leave blank to keep the old one)'}</span><textarea name="caption" maxlength="2200" placeholder="Include the brand tags, hashtags and #ad"></textarea></label>
      <label class="f"><span>Note for the team (optional)</span><input name="note" maxlength="500"></label>
      <div class="prog" id="prog" hidden><i></i></div><p class="err" id="formErr"></p>
      <div class="modal-ft"><button type="button" class="btn ghost" id="upCancel">Cancel</button><button class="btn">${submitText}</button></div></form>`);
    $('#upCancel').addEventListener('click', closeModal);
  }
  function reviewForm(c, action) {
    const approve = action === 'approve';
    openModal(approve ? 'Approve this post?' : 'Ask for changes', `<form id="clientForm" data-id="${c.id}" data-action="${action}">
      <div class="cview">${thumb(c, true)}</div>
      <label class="f" style="margin-top:12px"><span>${approve ? 'Note (optional)' : 'What would you like changed?'}</span><textarea name="note" maxlength="1000" ${approve ? '' : 'required'}></textarea></label>
      <p class="err" id="formErr"></p><div class="modal-ft"><button type="button" class="btn ghost" id="upCancel">Cancel</button><button class="btn">${approve ? 'Approve' : 'Send feedback'}</button></div></form>`);
    $('#upCancel').addEventListener('click', closeModal);
  }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const id = t.dataset.id, c = PORTAL.items && PORTAL.items[id];
    try {
      switch (t.dataset.act) {
        case 'upload': uploadForm('Upload content', `/api/ws/campaigns/${id}/content`, true, 'Upload'); break;
        case 'resubmit': uploadForm('Send a new version', `/api/ws/content/${id}/resubmit`, false, 'Send new version'); break;
        case 'link': openModal('Live post link', `<form id="linkForm" data-id="${id}"><label class="f"><span>Paste the link to your live post</span><input name="url" value="${esc(c ? c.postUrl : '')}" placeholder="https://instagram.com/p/…" maxlength="500" required></label><p class="err" id="formErr"></p><div class="modal-ft"><button class="btn">Save link</button></div></form>`); break;
        case 'delete': if (confirm('Delete this upload?')) { await api('DELETE', '/api/ws/content/' + id); toast('Deleted'); boot(); } break;
        case 'approve': case 'changes': if (c) reviewForm(c, t.dataset.act); break;
        case 'view': if (c) openModal(c.creator.name + ' · ' + c.platform, `<div class="cview">${thumb(c, true)}</div>${c.caption ? `<p class="brief" style="margin-top:12px">${esc(c.caption)}</p>` : ''}${(c.feedback || []).length ? `<h3>History</h3><ul class="list">${c.feedback.map((f) => `<li><div class="grow"><b>${esc(f.author || f.from_role)}</b>${f.note ? `<span class="sub" style="white-space:pre-wrap">${esc(f.note)}</span>` : `<span class="sub">${esc(f.action.replace('_', ' '))}</span>`}</div><span class="when">${ago(f.created_at)}</span></li>`).join('')}</ul>` : ''}`); break;
      }
    } catch (err) { toast(err.message, true); }
  });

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
    } else if (f.id === 'uploadForm') {
      e.preventDefault();
      const btn = f.querySelector('button.btn:not(.ghost)'); btn.disabled = true;
      const bar = $('#prog'); bar.hidden = false; $('#formErr').textContent = '';
      try {
        await upload(f.dataset.url, new FormData(f), (p) => { bar.firstElementChild.style.width = Math.round(p * 100) + '%'; });
        closeModal(); toast('Uploaded. We’ll review it shortly.'); boot();
      } catch (err) { $('#formErr').textContent = err.message; btn.disabled = false; bar.hidden = true; }
    } else if (f.id === 'linkForm') {
      e.preventDefault();
      try { await api('POST', `/api/ws/content/${f.dataset.id}/post-url`, { url: f.url.value }); closeModal(); toast('Link saved'); boot(); } catch (err) { $('#formErr').textContent = err.message; }
    } else if (f.id === 'clientForm') {
      e.preventDefault();
      try {
        await api('POST', `/api/ws/content/${f.dataset.id}/client-review`, { action: f.dataset.action, note: f.note.value });
        closeModal(); toast(f.dataset.action === 'approve' ? 'Approved' : 'Feedback sent'); boot();
      } catch (err) { $('#formErr').textContent = err.message; }
    } else if (f.id === 'profileForm') {
      e.preventDefault();
      const d = {}; new FormData(f).forEach((v, k) => { d[k] = v; });
      const btn = f.querySelector('button'); btn.disabled = true;
      try { await api('PATCH', '/api/ws/portal/profile', d); toast('Saved'); } catch (err) { toast(err.message, true); }
      btn.disabled = false;
    }
  });

  const creatorContent = (c) => `<h4 class="ch">Your content</h4>${c.content.length ? c.content.map((x) => `<div class="mini"><button type="button" class="thumbbtn" data-act="view" data-id="${x.id}" aria-label="View this upload">${thumb(x)}</button>
      <div class="grow"><b>${esc(x.platform)}</b> ${cpill(x)}<span class="sub">${x.version > 1 ? 'Version ' + x.version + ' · ' : ''}${ago(x.updatedAt)}</span>
      ${x.postUrl ? `<span class="sub"><a href="${esc(x.postUrl)}" target="_blank" rel="noopener noreferrer">View live post</a></span>` : x.status === 'approved' ? '<span class="lbl">Approved. Add the link to your live post.</span>' : ''}
      ${x.changeNote ? `<span class="lbl">${esc(x.changeNote.by)} asked: ${esc(x.changeNote.note)}</span>` : ''}</div>
      <div class="mini-btns">${x.status === 'approved' ? `<button class="btn small${x.postUrl ? ' ghost' : ''}" data-act="link" data-id="${x.id}">${x.postUrl ? 'Edit post link' : 'Add live post link'}</button>` : ''}${x.status === 'changes_requested' ? `<button class="btn small" data-act="resubmit" data-id="${x.id}">Send new version</button>` : ''}${x.status === 'submitted' || x.status === 'changes_requested' ? `<button class="btn small ghost" data-act="delete" data-id="${x.id}">Delete</button>` : ''}</div></div>`).join('') : '<p class="sub">Nothing uploaded yet.</p>'}
    ${c.status === 'active' ? `<button class="btn small" style="margin-top:10px" data-act="upload" data-id="${c.id}">+ Upload content</button>` : '<p class="sub">This campaign isn’t open for uploads.</p>'}`;
  const brandContent = (c) => `<h4 class="ch">Content (${c.content.length})</h4>${c.content.length ? c.content.map((x) => `<div class="mini"><button type="button" class="thumbbtn" data-act="view" data-id="${x.id}" aria-label="View this post">${thumb(x)}</button>
      <div class="grow"><b>${esc(x.creator.name)}</b> · ${esc(x.platform)} ${cpill(x)}<span class="sub">${esc(x.caption.slice(0, 90))}${x.caption.length > 90 ? '…' : ''}${x.postUrl ? ` · <a href="${esc(x.postUrl)}" target="_blank" rel="noopener noreferrer">Live post</a>` : ''}</span></div>
      <div class="mini-btns">${x.status === 'with_client' ? `<button class="btn small" data-act="approve" data-id="${x.id}">Approve</button><button class="btn small ghost" data-act="changes" data-id="${x.id}">Ask for changes</button>` : ''}</div></div>`).join('') : '<p class="sub">Posts appear here once Campus Creators has reviewed them.</p>'}`;

  const campaignCard = (c, withCreators) => `<div class="card camp"><h3>${esc(c.name)} ${pill(c.status)}</h3>
    <div class="meta">${esc(c.brand || '')}${c.brand && (c.start_date || c.end_date) ? ' · ' : ''}${c.start_date || c.end_date ? esc(dateText(c.start_date) || '…') + ' → ' + esc(dateText(c.end_date) || '…') : ''}</div>
    ${c.brief ? `<div class="brief">${esc(c.brief)}</div>` : ''}
    ${withCreators ? (c.creators.length ? `<ul class="list" style="margin-top:10px">${c.creators.map((p) => `<li><span class="avatar">${esc(String(p.name).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase())}</span><div class="grow"><b>${esc(p.name)}</b>
      <span class="sub">${esc([p.school, place(p)].filter(Boolean).join(' · '))}${p.instagram ? ' · @' + esc(p.instagram) : ''}</span></div></li>`).join('')}</ul>` : '<p class="sub" style="margin-top:10px">Ambassadors will appear here once they’re assigned.</p>') : ''}
    ${withCreators ? brandContent(c) : creatorContent(c)}</div>`;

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
      PORTAL = { role: d.role, platforms: d.platforms, items: {} };
      (d.campaigns || []).forEach((c) => (c.content || []).forEach((x) => { PORTAL.items[x.id] = x; }));
      d.role === 'creator' ? creatorView(d) : brandView(d);
    } catch (e) { showGate(); }
  }
  boot();
})();
