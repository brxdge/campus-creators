// Admin: Brand Reports (list + editor). Loaded after admin.js, which calls
// window.CCReports.render({ api, el, toast, view }) when the view is opened.
(function () {
  const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Twitch', 'Facebook', 'X', 'Snapchat', 'LinkedIn', 'Website', 'Other'];
  const PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
  const X = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  let ctx;

  const reportUrl = (r) => location.origin + '/report/' + r.slug;

  function field(label, node) {
    const w = ctx.el('label', 'rp-field');
    w.appendChild(ctx.el('span', 'rp-label')).textContent = label;
    w.appendChild(node);
    return w;
  }
  function input(value, ph, max) {
    const i = document.createElement('input');
    i.type = 'text'; i.value = value || ''; i.placeholder = ph || '';
    if (max) i.maxLength = max;
    return i;
  }
  function select(options, value) {
    const s = document.createElement('select');
    options.forEach((o) => { const op = document.createElement('option'); op.value = o; op.textContent = o; s.appendChild(op); });
    s.value = options.includes(value) ? value : options[0];
    return s;
  }

  // photo / logo / thumbnail picker: shows the current image, uploads on choose
  function imagePicker(initial, label) {
    const box = ctx.el('div', 'rp-img');
    const state = { value: initial || '' };
    const preview = ctx.el('div', 'rp-img-prev');
    const btn = ctx.el('button', 'btn ghost small');
    btn.type = 'button';
    const clear = ctx.el('button', 'btn ghost small', 'Remove');
    clear.type = 'button';
    const file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; file.hidden = true;
    function paint() {
      preview.textContent = '';
      if (state.value) { const i = document.createElement('img'); i.src = '/media/' + state.value; i.alt = ''; preview.appendChild(i); }
      btn.textContent = state.value ? 'Replace ' + label : 'Upload ' + label;
      clear.hidden = !state.value;
    }
    btn.addEventListener('click', () => file.click());
    clear.addEventListener('click', () => { state.value = ''; paint(); });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      const fd = new FormData();
      fd.append('file', f);
      btn.disabled = true; btn.textContent = 'Uploading…';
      try {
        const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd, credentials: 'same-origin' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed.');
        state.value = data.filename;
      } catch (err) { ctx.toast(err.message, true); }
      btn.disabled = false; file.value = ''; paint();
    });
    box.append(preview, btn, clear, file);
    paint();
    box.get = () => state.value;
    return box;
  }

  // a repeating group of rows (rates, deliverables, profile links, posts)
  function rows(items, makeRow, addLabel) {
    const wrap = ctx.el('div', 'rp-rows');
    const holder = ctx.el('div');
    const getters = [];
    function add(item) {
      const r = ctx.el('div', 'rp-row');
      const g = makeRow(item || {}, r);
      const x = ctx.el('button', 'rp-x', X);
      x.type = 'button'; x.title = 'Remove'; x.setAttribute('aria-label', 'Remove');
      const entry = { get: g };
      x.addEventListener('click', () => { r.remove(); getters.splice(getters.indexOf(entry), 1); });
      r.appendChild(x);
      holder.appendChild(r);
      getters.push(entry);
    }
    (items || []).forEach(add);
    const b = ctx.el('button', 'btn ghost small', addLabel);
    b.type = 'button';
    b.addEventListener('click', () => add());
    wrap.append(holder, b);
    wrap.get = () => getters.map((g) => g.get());
    return wrap;
  }

  function creatorBlock(c) {
    c = c || {};
    const box = ctx.el('div', 'rp-creator');
    const head = ctx.el('div', 'rp-creator-head');
    const type = select(['Creator', 'Page'], c.type === 'page' ? 'Page' : 'Creator');
    const rm = ctx.el('button', 'amb-del', 'Remove');
    rm.type = 'button';
    rm.addEventListener('click', () => box.remove());
    head.append(type, rm);

    const name = input(c.name, 'Name', 80);
    const photo = imagePicker(c.photo, 'photo');
    const province = select(['Not specified'].concat(PROVINCES), c.province || 'Not specified');
    const rates = rows(c.rates, (r, row) => {
      const a = input(r.label, 'e.g. Instagram Reel', 60), b = input(r.amount, 'e.g. $500', 30);
      row.append(a, b);
      return () => ({ label: a.value, amount: b.value });
    }, '+ Add rate');
    const deliv = rows(c.deliverables, (d, row) => {
      const a = input(d.label, 'e.g. Reels', 60), b = input(d.count, 'Qty', 10);
      b.className = 'rp-qty';
      row.append(a, b);
      return () => ({ label: a.value, count: b.value });
    }, '+ Add deliverable');
    const profiles = rows(c.profiles, (p, row) => {
      const pl = select(PLATFORMS, p.platform), u = input(p.url, 'https://instagram.com/…', 500), f = input(p.followers, 'Followers (e.g. 5M)', 20);
      f.className = 'rp-qty';
      row.append(pl, u, f);
      return () => ({ platform: pl.value, url: u.value, followers: f.value });
    }, '+ Add profile link');
    const posts = rows(c.posts, (p, row) => {
      const pl = select(PLATFORMS, p.platform), u = input(p.url, 'Post link', 500), l = input(p.label, 'Label (optional)', 80);
      const th = imagePicker(p.thumb, 'thumbnail');
      row.classList.add('rp-row-post');
      row.append(pl, u, l, th);
      return () => ({ platform: pl.value, url: u.value, label: l.value, thumb: th.get() });
    }, '+ Add post');

    box.append(head, field('Name', name), field('Photo', photo), field('Province (optional)', province),
      field('Rates (optional, shown on the report)', rates), field('Deliverables (shown as chips)', deliv),
      field('Profile links (follower count shown on the badge)', profiles), field('Post links', posts));
    box.get = () => ({
      type: type.value === 'Page' ? 'page' : 'creator', name: name.value, photo: photo.get(),
      province: province.value === 'Not specified' ? '' : province.value,
      rates: rates.get(), deliverables: deliv.get(), profiles: profiles.get(), posts: posts.get(),
    });
    return box;
  }

  function openEditor(report, onSaved) {
    const r = report || {};
    const overlay = ctx.el('div', 'rp-overlay');
    const modal = ctx.el('div', 'rp-modal');
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    const close = ctx.el('button', 'rp-close', X);
    close.type = 'button'; close.setAttribute('aria-label', 'Close');
    const dismiss = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') dismiss(); };
    document.addEventListener('keydown', onKey);
    close.addEventListener('click', dismiss);

    modal.appendChild(ctx.el('h3', null, report ? 'Edit brand report' : 'Add brand report'));
    modal.appendChild(ctx.el('p', 'rp-hint', 'A private, passcode-protected link for one brand. Add each creator who posted for this campaign, their profile link(s), and the specific posts they made.'));

    const title = input(r.title, 'e.g. Nike Brand Post', 100);
    const brand = input(r.brand, 'e.g. Nike CA', 80);
    const logo = imagePicker(r.logo, 'logo');
    const notes = document.createElement('textarea');
    notes.rows = 3; notes.maxLength = 1000; notes.value = r.notes || '';
    notes.placeholder = 'e.g. Here are the posts our talents made for your campaign!';
    const pass = input(r.passcode, report ? '' : 'Leave blank to generate one', 60);

    modal.append(field('Report title', title), field('Brand name', brand), field('Brand logo (optional)', logo),
      field('Notes shown to the brand (optional)', notes), field('Passcode', pass));

    const list = ctx.el('div', 'rp-creators');
    (r.creators || []).forEach((c) => list.appendChild(creatorBlock(c)));
    const bar = ctx.el('div', 'rp-bar');
    bar.appendChild(ctx.el('h4', null, 'Creators &amp; pages'));
    const addC = ctx.el('button', 'btn ghost small', '+ Add creator'), addP = ctx.el('button', 'btn ghost small', '+ Add page');
    addC.type = addP.type = 'button';
    addC.addEventListener('click', () => list.appendChild(creatorBlock({ type: 'creator' })));
    addP.addEventListener('click', () => list.appendChild(creatorBlock({ type: 'page' })));
    bar.append(addC, addP);
    modal.append(bar, list);

    const actions = ctx.el('div', 'rp-actions');
    const save = ctx.el('button', 'btn', report ? 'Save changes' : 'Create report');
    save.type = 'button';
    const cancel = ctx.el('button', 'btn ghost', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', dismiss);
    save.addEventListener('click', async () => {
      const body = {
        title: title.value, brand: brand.value, logo: logo.get(), notes: notes.value, passcode: pass.value,
        creators: Array.from(list.children).map((n) => n.get()),
      };
      if (!body.title.trim() || !body.brand.trim()) return ctx.toast('Add a report title and a brand name.', true);
      save.disabled = true;
      try {
        await ctx.api('/api/admin/reports' + (report ? '/' + report.id : ''), {
          method: report ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        ctx.toast(report ? 'Saved.' : 'Report created.');
        dismiss(); onSaved();
      } catch (err) { ctx.toast(err.message, true); save.disabled = false; }
    });
    actions.append(save, cancel);
    modal.append(actions, close);
    overlay.appendChild(modal);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) dismiss(); });
    document.body.appendChild(overlay);
    title.focus();
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }

  async function render(c) {
    ctx = c;
    const { view } = ctx;
    let reports;
    try { reports = (await ctx.api('/api/admin/reports')).reports; }
    catch (err) { view.appendChild(ctx.el('p', 'loading', err.message)); return; }

    const top = ctx.el('div', 'amb-bar');
    const add = ctx.el('button', 'btn small', '+ Add brand report');
    add.type = 'button';
    add.addEventListener('click', () => openEditor(null, ctx.rerender));
    top.append(add, ctx.el('span', 'amb-count', reports.length + ' report' + (reports.length === 1 ? '' : 's')));
    view.appendChild(top);

    if (!reports.length) { view.appendChild(ctx.el('p', 'empty', 'No brand reports yet. Add one above.')); return; }

    const table = ctx.el('div', 'rp-table');
    reports.forEach((r) => {
      const row = ctx.el('div', 'rp-trow');
      const logo = ctx.el('div', 'rp-tlogo');
      if (r.logo) { const i = document.createElement('img'); i.src = '/media/' + r.logo; i.alt = ''; logo.appendChild(i); }
      else logo.textContent = (r.brand || '?').charAt(0).toUpperCase();
      const info = ctx.el('div', 'rp-tinfo');
      info.appendChild(ctx.el('strong')).textContent = r.title;
      info.appendChild(ctx.el('span')).textContent = r.brand + ' · ' + r.creators.length + ' creator' + (r.creators.length === 1 ? '' : 's/pages') + (r.campaign_id ? ' · linked to a Workspace campaign' : '');
      const pc = ctx.el('span', 'rp-pass');
      pc.textContent = 'Passcode';
      pc.appendChild(ctx.el('b')).textContent = r.passcode;
      const acts = ctx.el('div', 'rp-tacts');
      const link = ctx.el('button', 'btn ghost small', 'Copy link');
      const both = ctx.el('button', 'btn ghost small', 'Copy link + passcode');
      const open = ctx.el('a', 'rp-quiet', 'Open');
      open.href = '/report/' + r.slug; open.target = '_blank'; open.rel = 'noopener';
      const edit = ctx.el('button', 'rp-quiet', 'Edit');
      const del = ctx.el('button', 'amb-del', 'Delete');
      [link, both, edit, del].forEach((b) => { b.type = 'button'; });
      link.addEventListener('click', async () => ctx.toast((await copy(reportUrl(r))) ? 'Link copied.' : 'Couldn’t copy: ' + reportUrl(r), false));
      both.addEventListener('click', async () => ctx.toast((await copy(`${reportUrl(r)}\nPasscode: ${r.passcode}`)) ? 'Link and passcode copied.' : 'Couldn’t copy.', false));
      edit.addEventListener('click', () => openEditor(r, ctx.rerender));
      del.addEventListener('click', async () => {
        if (!(await window.CCAsk(`Delete "${r.title}"?`, "The brand's link will stop working. This can't be undone.", 'Delete'))) return;
        try { await ctx.api('/api/admin/reports/' + r.id, { method: 'DELETE' }); ctx.toast('Deleted.'); ctx.rerender(); }
        catch (err) { ctx.toast(err.message, true); }
      });
      const more = ctx.el('div', 'rp-more');
      more.append(open, edit, del);
      acts.append(link, both, more);
      row.append(logo, info, pc, acts);
      table.appendChild(row);
    });
    view.appendChild(table);
  }

  window.CCReports = { render };
})();
