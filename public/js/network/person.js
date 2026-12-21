/* Network: one person's profile (view and edit) and the "Add a person" screen. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  const perm = (g) => NW.me.perms[g];
  const canSee = (g) => perm(g) !== 'none';
  const canEdit = (g) => perm(g) === 'edit' || perm(g) === 'edit_export';
  const anyEdit = () => Object.keys(NW.me.groups).some(canEdit);
  const lockNote = (g) => (perm(g) === 'view' || perm(g) === 'view_export' ? `<span class="lock">${NW.icon('lock', 13)} View only</span>` : '');
  const card = (title, body, extra) => `<section class="cd"><h2 class="hd">${title}${extra || ''}</h2>${body}</section>`;
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
  let current = null;

  /* ---------- the profile ---------- */
  function hero(p, d) {
    const first = (p.accounts.find((a) => a.handle) || {}).handle || '';
    const where = [p.city, p.province, p.country].filter(Boolean).join(', ');
    return `<button class="back" type="button" data-act="back">${NW.icon('back')} Back to directory</button>
    <div class="hero"><div id="heroAv">${NW.avatar(p.name, 'lg')}</div>
      <div class="sp" style="min-width:240px"><div class="row" style="margin-bottom:8px">${p.types.map((t) => `<span class="cp${t === 'creator' ? ' red' : ''}">${NW.TYPE[t]}</span>`).join('')}</div>
        <h1>${esc(p.name)}</h1>
        <p class="mu" style="margin:6px 0 10px">${[first, where, p.university].filter(Boolean).map(esc).join(' · ')}</p>
        <div class="row" style="gap:8px"><span class="cp ${p.availability === 'available' ? 'teal' : p.availability === 'limited' ? 'amber' : 'gray'}"><i class="dot ${p.availability}" style="margin:0"></i>${NW.AVAIL[p.availability]}</span>${p.contactPref ? `<span class="cp">Prefers ${esc(p.contactPref)}</span>` : ''}${(p.tags || []).map((t) => `<span class="cp">${esc(t)}</span>`).join('')}</div></div>
      <div class="acts">${NW.me.can.shortlists ? `<button class="bt" type="button" data-act="p-shortlist" data-id="${p.id}">${NW.icon('plus')} Add to shortlist</button>` : ''}${anyEdit() ? `<a class="bt r" href="#/person/${p.id}/edit">Edit profile</a>` : ''}</div></div>
    ${d.stale ? `<div class="bn">${NW.icon('warn', 20)}<div><h3>Needs a check</h3><p>This profile hasn't been updated since ${esc(NW.date(p.updatedAt))}. Confirm availability and numbers before you pitch ${esc(p.name.split(' ')[0])} to a brand.</p></div></div>` : ''}`;
  }
  function kpis(p) {
    const fol = p.accounts.reduce((s, a) => s + (a.followers || 0), 0);
    const eng = p.accounts.map((a) => a.engRate).filter((x) => x != null && x > 0);
    const amounts = canSee('rates') ? (p.rates || []).map((r) => r.amount).filter((n) => n != null) : [];
    const cur = (p.partnerships || []).filter((x) => x.status === 'current').length;
    const t = (label, big, small) => `<div class="kpi"><span>${label}</span><b>${big}</b><span>${small || '&nbsp;'}</span></div>`;
    return `<div class="kpis">${t('Total followers', NW.num(fol || null), p.accounts.length ? p.accounts.map((a) => NW.me.platforms[a.platform]).filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 3).join(' + ') : '')}
      ${canSee('performance') ? t('Engagement rate', eng.length ? (eng.reduce((a, b) => a + b, 0) / eng.length).toFixed(1) + '%' : '–', 'Average across platforms') : ''}
      ${canSee('rates') ? t('Starting rate', amounts.length ? NW.money(Math.min(...amounts), p.currency) : '–', amounts.length ? p.currency : '') : ''}
      ${canSee('performance') ? t('Past campaigns', (p.partnerships || []).filter((x) => x.status === 'past').length, cur ? cur + ' active partnership' + (cur > 1 ? 's' : '') : '') : ''}</div>`;
  }
  function accounts(p) {
    const perf = canSee('performance');
    return card('Social accounts' + (perf ? ' &amp; performance' : ''), p.accounts.length ? `<div class="tw"><table class="t" style="min-width:${perf ? 640 : 380}px"><thead><tr><th>Platform</th><th>Handle</th><th class="r">Followers</th>${perf ? '<th class="r">Avg views</th><th class="r">Reach</th><th class="r">Eng.</th><th>Checked</th>' : ''}</tr></thead><tbody>${p.accounts.map((a) => `<tr><td><b>${esc(NW.me.platforms[a.platform] || a.platform)}${a.label ? ' · ' + esc(a.label) : ''}</b></td><td>${esc(a.handle)}</td><td class="num">${NW.num(a.followers)}</td>${perf ? `<td class="num">${NW.num(a.avgViews)}</td><td class="num">${NW.num(a.reach)}</td><td class="num">${a.engRate != null ? a.engRate + '%' : '–'}</td><td>${a.checkedAt ? esc(NW.date(a.checkedAt, true)) : '–'}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="mu" style="margin:0">No accounts added yet.</p>');
  }
  function audience(p) {
    if (!canSee('performance')) return '';
    const a = p.audience || {};
    const col = (t, l) => (l && l.length ? `<div><span class="lb">${t}</span><div class="bars">${l.map((r) => `<div class="bar"><span>${esc(r.label)}</span><i><u style="width:${Math.min(100, r.pct || 0)}%"></u></i><b>${r.pct != null ? r.pct + '%' : ''}</b></div>`).join('')}</div></div>` : '');
    const body = col('Age', a.age) + col('Top locations', a.locations) + col('Gender split', a.gender);
    return card('Audience', body ? `<div class="fg">${body}</div><p class="mu" style="margin:12px 0 0;font-size:12.5px">${a.source ? esc(a.source) + (a.asOf ? ', added ' + esc(NW.date(a.asOf)) : '') + '. ' : ''}This is the follower audience, not the person's own demographics.</p>` : '<p class="mu" style="margin:0">No audience insights added yet.</p>');
  }
  function content(p) {
    const lst = (l) => (l && l.length ? `<div class="chips mini">${l.map((x) => `<span class="cp">${esc(x)}</span>`).join('')}</div>` : '<span class="mu">–</span>');
    const ind = Object.entries(p.industries || {});
    const badge = { y: '<span class="cp teal">Yes</span>', c: '<span class="cp amber">Case by case</span>', n: '<span class="cp gray">No</span>' };
    return card('Content &amp; campaign types', `<div class="stack" style="gap:14px"><div><span class="lb">Content niche</span>${lst(p.niches)}</div><div><span class="lb">Campaign types they take on</span>${lst(p.campaignTypes)}</div><div><span class="lb">Languages</span>${lst(p.languages)}</div>${p.workArea ? `<p style="margin:0">${esc(p.workArea)}</p>` : ''}
      <div><span class="lb">Industry preferences</span>${ind.length ? `<div class="indro">${NW.opt.industry.concat(ind.map(([k]) => k).filter((k) => !NW.opt.industry.includes(k))).filter((k) => p.industries[k]).map((k) => `<div><span>${esc(k)}</span>${badge[p.industries[k]]}</div>`).join('')}</div>` : '<span class="mu">Nothing recorded yet.</span>'}
      ${p.restrictedAge === 1 || p.restrictedLocation === 1 ? `<p style="margin:12px 0 0">${p.restrictedAge === 1 ? NW.icon('check', 14) + ' Meets the age requirement for restricted industries<br>' : ''}${p.restrictedLocation === 1 ? NW.icon('check', 14) + ' Based where restricted-industry work is allowed' : ''}${p.restrictedConfirmedAt ? `<br><span class="mu">Confirmed by the team, ${esc(NW.date(p.restrictedConfirmedAt))}</span>` : ''}</p>` : ''}</div></div>`);
  }
  const contact = (p) => (canSee('contact') ? card('Contact', `<dl class="dl">${row('Email', p.email ? `<a href="mailto:${esc(p.email)}" style="color:var(--redtxt)">${esc(p.email)}</a>` : '')}${row('Phone', esc(p.phone))}${row('Preferred', esc(p.contactPref))}</dl>${!p.email && !p.phone ? '<p class="mu" style="margin:0">No contact details yet.</p>' : ''}`, lockNote('contact')) : '');
  const rates = (p) => (canSee('rates') ? card('Rates', (p.rates || []).length ? `<table class="t" style="min-width:0"><thead><tr><th>Deliverable</th><th class="r">Rate (${esc(p.currency)})</th></tr></thead><tbody>${p.rates.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${NW.money(r.amount, p.currency)}${r.unit ? ' / ' + esc(r.unit) : ''}</td></tr>`).join('')}</tbody></table>` + (p.availabilityNote ? `<p class="mu" style="margin:12px 0 0">${esc(p.availabilityNote)}</p>` : '') : '<p class="mu" style="margin:0">No rates added yet.</p>', lockNote('rates')) : '');
  const demos = (p) => (canSee('demographics') ? card('Demographics', `<dl class="dl">${row('Eligible as an adult', p.adult === 1 ? 'Yes' + (p.ageRange ? ', ' + esc(p.ageRange) : '') : p.adult === 0 ? 'No' : 'Not checked')}${row('Gender', esc(p.gender) || '<span class="mu">Not shared</span>')}${row('Ethnicity', esc(p.ethnicity) || '<span class="mu">Not shared</span>')}</dl><p class="mu" style="margin:12px 0 0;font-size:12.5px">Gender and ethnicity are only added if the person chooses to share them. They are kept private and never used to filter, export or exclude anyone.</p>`, `<span class="lock">${NW.icon('lock', 13)} Private</span>`) : '');
  function notesCard(notes) {
    if (!canSee('notes')) return '';
    const list = notes.length ? notes.map((n) => `<div class="note"><small><b>${esc(n.author)}</b> · ${esc(NW.date(n.at))}${n.author === NW.me.username || NW.me.role === 'admin' ? ` · <button class="lk mute" style="min-height:0;font-size:12px" type="button" data-act="note-del" data-id="${n.id}">Delete</button>` : ''}</small><div style="white-space:pre-wrap">${esc(n.text)}</div></div>`).join('') : '<p class="mu" style="margin:0">No notes yet.</p>';
    return card('Internal notes', `<div id="noteList">${list}</div>${canEdit('notes') ? `<form data-submit="note-add" style="margin-top:14px"><label class="fld"><span class="l">Add a note</span><textarea class="in" name="text" rows="2" maxlength="2000" placeholder="Only the team can see this."></textarea></label><div style="margin-top:10px"><button class="bt sm r" type="submit">Save note</button></div></form>` : ''}`, lockNote('notes'));
  }
  function record(p, d) {
    return card('Record', `<dl class="dl">${row('Last updated', esc(NW.date(p.updatedAt)) + (p.updatedBy ? ' by ' + esc(p.updatedBy) : ''))}${row('Added', esc(NW.date(p.createdAt)) + (p.createdBy ? ' by ' + esc(p.createdBy) : ''))}${row('Source', esc(p.source))}${d.shortlists.length ? row('On shortlists', d.shortlists.map((s) => `<a href="#/shortlists/${s.id}" style="color:var(--redtxt)">${esc(s.name)}</a> <span class="mu">(${NW.SHORT[s.status] || s.status})</span>`).join('<br>')) : ''}</dl><button class="lk" type="button" data-act="history" data-id="${p.id}" style="margin-top:10px">View change history</button>`);
  }
  const affiliate = (p) => (canSee('affiliate') ? card('Affiliate programs', (p.affiliate || []).length ? `<div class="tw"><table class="t"><thead><tr><th>Program</th><th>Tracking link / ID</th><th class="r">Referrals</th><th class="r">Conversions</th><th>Payout terms</th><th>Payment</th></tr></thead><tbody>${p.affiliate.map((a) => `<tr><td><b>${esc(a.program)}</b></td><td>${esc(a.link)}${a.code ? ` <span class="mu">ID ${esc(a.code)}</span>` : ''}</td><td class="num">${a.referrals != null ? a.referrals : '–'}</td><td class="num">${a.conversions != null ? a.conversions : '–'}</td><td>${esc(a.payout)}</td><td>${a.payStatus === 'paid' ? '<span class="cp teal">Paid</span>' : a.payStatus === 'pending' ? '<span class="cp amber">Pending</span>' : '–'}${a.payNote ? ` <span class="mu">${esc(a.payNote)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mu" style="margin:0">Not in any affiliate program yet.</p>', lockNote('affiliate')) : '');
  const partners = (p) => (canSee('performance') ? card('Partnerships &amp; past campaigns', (p.partnerships || []).length ? `<div class="tw"><table class="t"><thead><tr><th>Brand</th><th>Campaign</th><th>Type</th><th>When</th><th>Result / notes</th></tr></thead><tbody>${p.partnerships.map((x) => `<tr><td><b>${esc(x.brand)}</b></td><td>${esc(x.campaign)}</td><td>${esc(x.type)}</td><td>${x.status === 'current' ? '<span class="cp teal">Current</span> ' : x.status === 'upcoming' ? '<span class="cp amber">Upcoming</span> ' : ''}${esc(x.period)}</td><td>${x.exclusivity ? `<span class="cp red">Exclusive</span> ${esc(x.exclusivity)}<br>` : ''}${esc(x.result)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mu" style="margin:0">No campaigns logged yet.</p>') : '');

  NW.views.person = async ({ a, b }) => {
    const d = await NW.api('/people/' + Number(a));
    const p = d.person;
    current = d;
    if (b === 'edit') {
      if (!anyEdit()) { location.replace('#/person/' + p.id); return ''; }
      NW.after = () => { loadPhoto(p, true); };
      return `<button class="back" type="button" data-act="back-profile" data-id="${p.id}">${NW.icon('back')} Back to ${esc(p.name)}</button>
      <div class="ph"><div><h1>Edit profile</h1><p>${esc(p.name)}. Only the sections your role can change are shown.</p></div></div>
      ${canEdit('basics') ? `<section class="cd"><h2 class="hd">Photo</h2><div class="row"><div id="heroAv">${NW.avatar(p.name, 'lg')}</div><label class="bt sm" style="cursor:pointer">Choose a photo<input type="file" accept="image/jpeg,image/png,image/webp" data-change="photo" data-id="${p.id}" class="sr"></label>${p.hasPhoto ? `<button class="lk mute" type="button" data-act="photo-del" data-id="${p.id}">Remove photo</button>` : ''}<span class="mu" style="font-size:12.5px">JPG, PNG or WebP, up to 3 MB.</span></div></section>` : ''}
      <form id="pform" data-submit="person-save" data-id="${p.id}" data-updated="${esc(p.updatedAt)}" class="stack" novalidate>${NW.form.render(p)}
        <p class="err" id="pErr" hidden></p>
        <div class="acts"><button class="bt r" type="submit">Save changes</button><button class="bt" type="button" data-act="back-profile" data-id="${p.id}">Cancel</button>${NW.me.can.delete ? `<span class="sp"></span><button class="bt danger" type="button" data-act="person-delete" data-id="${p.id}">${NW.icon('trash')} Delete person</button>` : ''}</div></form>`;
    }
    NW.after = () => loadPhoto(p);
    return `<div class="stack">${hero(p, d)}${kpis(p)}
      <div class="grid2"><div class="stack">${accounts(p)}${audience(p)}${content(p)}</div><div class="stack">${contact(p)}${rates(p)}${demos(p)}${notesCard(d.notes)}${record(p, d)}</div></div>
      ${affiliate(p)}${partners(p)}</div>`;
  };
  async function loadPhoto(p, keepEdit) {
    if (!p.hasPhoto) return;
    const url = await NW.photo(p.id);
    const el = $('#heroAv'); if (url && el) el.innerHTML = NW.avatar(p.name, 'lg', url);
  }

  NW.acts.back = () => { location.hash = '#/directory'; };
  NW.acts['back-profile'] = (b) => { location.hash = '#/person/' + b.dataset.id; };
  NW.acts['p-shortlist'] = (b) => NW.pickShortlist({ personIds: [Number(b.dataset.id)] });
  NW.acts.history = async (b) => {
    try {
      const h = (await NW.api(`/people/${b.dataset.id}/history`)).history;
      NW.modal(`<h2>Change history</h2>${h.length ? `<ul class="hist">${h.map((x) => `<li><b>${esc(x.who)}</b> ${esc(x.detail ? x.detail.charAt(0).toLowerCase() + x.detail.slice(1) : x.action)}<br><small>${esc(NW.date(x.at))} ${esc(new Date(x.at).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }))}</small></li>`).join('')}</ul>` : '<p class="mu">No changes recorded yet.</p>'}<div class="foot"><button class="bt" type="button" data-act="modal-close">Close</button></div>`);
    } catch (e) { NW.toast(e.message, true); }
  };
  NW.on.submit['note-add'] = async (f) => {
    const text = f.elements.text.value.trim(); if (!text) return;
    try {
      const r = await NW.api(`/people/${current.person.id}/notes`, { method: 'POST', body: { text } });
      current.notes = r.notes; $('#noteList').innerHTML = r.notes.map((n) => `<div class="note"><small><b>${esc(n.author)}</b> · ${esc(NW.date(n.at))}</small><div style="white-space:pre-wrap">${esc(n.text)}</div></div>`).join(''); f.reset();
      NW.toast('Note saved.');
    } catch (e) { NW.toast(e.message, true); }
  };
  NW.acts['note-del'] = async (b) => {
    if (!(await NW.confirm('Delete this note?', 'It can\'t be brought back.', 'Delete', true))) return;
    try { await NW.api(`/people/${current.person.id}/notes/${b.dataset.id}`, { method: 'DELETE' }); NW.render(); } catch (e) { NW.toast(e.message, true); }
  };
  NW.acts['person-delete'] = async (b) => {
    if (!(await NW.confirm('Delete this person?', 'This removes their whole profile, notes and shortlist spots. It can\'t be undone.', 'Delete person', true))) return;
    try { await NW.api('/people/' + b.dataset.id, { method: 'DELETE' }); NW.toast('Deleted.'); location.hash = '#/directory'; } catch (e) { NW.toast(e.message, true); }
  };
  NW.on.change.photo = async (el) => {
    const f = el.files[0]; if (!f) return;
    const fd = new FormData(); fd.append('photo', f);
    try { await NW.api(`/people/${el.dataset.id}/photo`, { method: 'POST', form: fd }); NW.toast('Photo saved.'); const p = current.person; p.hasPhoto = true; $('#heroAv').innerHTML = NW.avatar(p.name, 'lg', URL.createObjectURL(f)); }
    catch (e) { NW.toast(e.message, true); }
  };
  NW.acts['photo-del'] = async (b) => {
    try { await NW.api(`/people/${b.dataset.id}/photo`, { method: 'DELETE' }); NW.toast('Photo removed.'); NW.render(); } catch (e) { NW.toast(e.message, true); }
  };
  NW.on.submit['person-save'] = async (f) => {
    const err = $('#pErr'); err.hidden = true;
    const body = NW.form.read(f);
    if ('name' in body && !body.name) { err.textContent = 'Add a name.'; err.hidden = false; $('[name=name]', f).focus(); return; }
    if ('types' in body && !body.types.length) { err.textContent = 'Pick at least one network: creator, ambassador or affiliate.'; err.hidden = false; return; }
    body.expectedUpdatedAt = f.dataset.updated;
    const btn = $('button[type=submit]', f);
    try {
      const r = await NW.busy(btn, 'Saving…', () => NW.api('/people/' + f.dataset.id, { method: 'PATCH', body }));
      NW.toast(r.changed.length ? 'Saved.' : 'Nothing had changed.');
      location.hash = '#/person/' + f.dataset.id;
    } catch (e) { err.textContent = e.message; err.hidden = false; err.scrollIntoView({ block: 'center' }); }
  };

  /* ---------- add a person ---------- */
  NW.views.add = async () => {
    if (!NW.me.can.add) return '<div class="bn bad"><div><h3>Your role can\'t add people</h3></div></div>';
    NW.opt = await NW.api('/options');
    return `<button class="back" type="button" data-act="back">${NW.icon('back')} Back to directory</button>
    <div class="ph"><div><h1>Add a person</h1><p>Add one creator, ambassador or affiliate by hand. Everything except the name is optional, and you can fill in the rest later. Importing a list? <a href="#/import" style="color:var(--redtxt);font-weight:700">Import a spreadsheet instead</a>.</p></div></div>
    <div id="dupBanner" hidden></div>
    <form id="pform" data-submit="person-add" data-input="add-check" class="stack" novalidate>${NW.form.render(null)}
      <p class="err" id="pErr" hidden></p>
      <div class="acts"><button class="bt r" type="submit">Add to the network</button><a class="bt" href="#/directory">Cancel</a></div></form>`;
  };
  let dupTimer = null, dupSeq = 0;
  function dupCandidate(f) {
    const b = NW.form.read(f);
    return { name: b.name, email: b.email, accounts: (b.accounts || []).filter((a) => a.handle).map((a) => ({ platform: a.platform, handle: a.handle })) };
  }
  function showDupes(matches, force) {
    const box = $('#dupBanner');
    if (!matches.length) { box.hidden = true; box.innerHTML = ''; return; }
    const strong = matches.some((m) => m.strength !== 'weak');
    box.className = 'bn' + (strong ? '' : ' info'); box.hidden = false;
    box.innerHTML = `${NW.icon('warn', 22)}<div class="sp"><h3>${strong ? 'This person may already be in the network' : 'Someone with a similar name is already here'}</h3><p>Check before you add a duplicate. You can open the existing profile, fill in its blanks with what you've typed, or add a new person anyway.</p>
      ${matches.map((m) => `<div class="dup"><div class="pn sp">${NW.avatar(m.name)}<div><b>${esc(m.name)}</b><span>${esc([m.types.map((t) => NW.TYPE[t]).join(' + '), m.location].filter(Boolean).join(' · '))} · updated ${esc(NW.date(m.updatedAt))}</span><span>${esc((m.reasons || []).join(' · '))}</span></div></div><a class="bt sm" href="#/person/${m.id}" target="_blank" rel="noopener">Open profile</a><button class="bt sm" type="button" data-act="dup-merge" data-id="${m.id}">Fill its blanks</button></div>`).join('')}
      ${strong ? '<div style="margin-top:12px"><button class="bt sm r" type="button" data-act="dup-force">Add as a new person anyway</button></div>' : ''}</div>`;
  }
  NW.on.input['add-check'] = (f, e) => {
    if (!/^(name|email|handle)$/.test(e.target.name || '')) return;
    clearTimeout(dupTimer);
    dupTimer = setTimeout(async () => {
      const cand = dupCandidate(f); if (!cand.name && !cand.email && !cand.accounts.length) return showDupes([]);
      const my = ++dupSeq;
      try { const r = await NW.api('/duplicates/check', { method: 'POST', body: cand }); if (my === dupSeq) showDupes(r.matches); } catch (e2) { /* the save will check again */ }
    }, 450);
  };
  async function save(f, force) {
    const err = $('#pErr'); err.hidden = true;
    const body = NW.form.read(f);
    if (!body.name) { err.textContent = 'Add a name.'; err.hidden = false; $('[name=name]', f).focus(); return; }
    if (!body.types.length) { err.textContent = 'Pick at least one network: creator, ambassador or affiliate.'; err.hidden = false; return; }
    const btn = $('button[type=submit]', f);
    try {
      const r = await NW.busy(btn, 'Adding…', () => NW.api('/people', { method: 'POST', body: { person: body, force } }));
      NW.toast('Added to the network.'); location.hash = '#/person/' + r.id;
    } catch (e) {
      if (e.status === 409 && e.data && e.data.duplicates) { showDupes(e.data.duplicates); $('#dupBanner').scrollIntoView({ block: 'center' }); return; }
      err.textContent = e.message; err.hidden = false; err.scrollIntoView({ block: 'center' });
    }
  }
  NW.on.submit['person-add'] = (f) => save(f, false);
  NW.acts['dup-force'] = () => save($('#pform'), true);
  NW.acts['dup-merge'] = async (b) => {
    const f = $('#pform');
    try {
      const r = await NW.busy(b, 'Filling…', () => NW.api(`/people/${b.dataset.id}/fill`, { method: 'POST', body: { person: NW.form.read(f) } }));
      NW.toast(r.filled.length ? 'Filled in: ' + r.filled.join(', ') + '.' : 'Nothing new to add. Their profile already had it.');
      location.hash = '#/person/' + b.dataset.id;
    } catch (e) { NW.toast(e.message, true); }
  };
})();
