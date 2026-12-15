// Brand Report (public, passcode-protected). Everything from the server is
// inserted with textContent / setAttribute, never innerHTML.
(function () {
  const slug = location.pathname.split('/').filter(Boolean).pop() || '';
  const $ = (id) => document.getElementById(id);
  const gate = $('gate'), reportEl = $('report'), msg = $('msg');
  let data = null, filter = 'all';

  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const media = (f) => '/media/' + f;
  const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '#');

  async function get(url, opts) {
    const res = await fetch(url, Object.assign({ credentials: 'same-origin' }, opts));
    let body = {};
    try { body = await res.json(); } catch (e) { /* ignore */ }
    return { status: res.status, body };
  }

  function showMessage(text) {
    gate.hidden = true; reportEl.hidden = true;
    msg.textContent = text; msg.hidden = false;
  }

  function showGate(info) {
    document.title = (info.brand ? info.brand + ' report' : 'Brand report') + ' | Campus Creators';
    $('gateTitle').textContent = info.brand ? info.brand + ' report' : 'Brand report';
    if (info.logo) { $('gateLogo').src = media(info.logo); $('gateLogo').hidden = false; }
    gate.hidden = false; reportEl.hidden = true;
    $('passcode').focus();
  }

  async function load() {
    const { status, body } = await get('/api/report/' + encodeURIComponent(slug));
    if (status === 200) return show(body.report);
    if (status === 401) return showGate(body);
    showMessage(body.error || 'This report couldn’t be loaded.');
  }

  $('unlockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('gateError').textContent = '';
    const { status, body } = await get('/api/report/' + encodeURIComponent(slug) + '/unlock', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: $('passcode').value }),
    });
    if (status === 200) { $('passcode').value = ''; return load(); }
    $('gateError').textContent = body.error || 'Something went wrong.';
  });

  function show(r) {
    data = r;
    gate.hidden = true; msg.hidden = true; reportEl.hidden = false;
    document.title = r.title + ' | Campus Creators';
    $('brandName').textContent = r.brand;
    $('reportTitle').textContent = r.title;
    if (r.logo) { $('brandLogo').src = media(r.logo); $('brandLogo').hidden = false; }
    if (r.notes) { $('notes').textContent = r.notes; $('notes').hidden = false; }

    const creators = r.creators.filter((c) => c.type !== 'page').length;
    const pages = r.creators.length - creators;
    const tabs = $('tabs');
    tabs.textContent = '';
    if (creators && pages) {
      [['all', 'All (' + r.creators.length + ')'], ['creator', 'Creators (' + creators + ')'], ['page', 'Pages (' + pages + ')']].forEach(([k, label]) => {
        const b = h('button', 'rp-tab' + (k === filter ? ' on' : ''), label);
        b.type = 'button';
        b.addEventListener('click', () => { filter = k; show(data); });
        tabs.appendChild(b);
      });
      tabs.hidden = false;
    } else { filter = 'all'; tabs.hidden = true; }
    renderList();
  }

  function renderList() {
    const list = $('list');
    list.textContent = '';
    const items = data.creators.filter((c) => filter === 'all' || c.type === filter);
    if (!items.length) { list.appendChild(h('p', 'rp-empty', 'Nothing here yet.')); return; }
    items.forEach((c) => list.appendChild(card(c)));
  }

  function card(c) {
    const el = h('article', 'rp-card');
    const top = h('div', 'rp-card-top');
    const av = h('div', 'rp-avatar');
    if (c.photo) { const i = h('img'); i.src = media(c.photo); i.alt = ''; i.loading = 'lazy'; av.appendChild(i); }
    else av.textContent = (c.name || '?').trim().charAt(0).toUpperCase();
    top.appendChild(av);

    const who = h('div', 'rp-who');
    const nameRow = h('div', 'rp-name-row');
    nameRow.appendChild(h('h2', 'rp-name', c.name));
    if (c.type === 'page') nameRow.appendChild(h('span', 'rp-chip', 'Page'));
    who.appendChild(nameRow);
    if (c.province) who.appendChild(h('p', 'rp-sub', c.province));
    if (c.profiles.length) {
      const row = h('div', 'rp-badges');
      c.profiles.forEach((p) => {
        const a = h('a', 'rp-badge');
        a.href = safeUrl(p.url); a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.appendChild(h('span', 'rp-badge-plat', p.platform));
        if (p.followers) a.appendChild(h('span', 'rp-badge-n', p.followers));
        row.appendChild(a);
      });
      who.appendChild(row);
    }
    top.appendChild(who);
    el.appendChild(top);

    if (c.deliverables.length) {
      const row = h('div', 'rp-chips');
      c.deliverables.forEach((d) => row.appendChild(h('span', 'rp-chip', (d.count ? d.count + ' × ' : '') + d.label)));
      el.appendChild(row);
    }
    if (c.rates.length) {
      const rates = h('div', 'rp-rates');
      c.rates.forEach((r) => {
        const x = h('div', 'rp-rate');
        x.appendChild(h('span', null, r.label));
        x.appendChild(h('strong', null, r.amount));
        rates.appendChild(x);
      });
      el.appendChild(rates);
    }
    if (c.posts.length) {
      el.appendChild(h('h3', 'rp-posts-h', 'Posts'));
      const grid = h('div', 'rp-posts');
      c.posts.forEach((p) => {
        const a = h('a', 'rp-post');
        a.href = safeUrl(p.url); a.target = '_blank'; a.rel = 'noopener noreferrer';
        const th = h('div', 'rp-thumb');
        if (p.thumb) { const i = h('img'); i.src = media(p.thumb); i.alt = ''; i.loading = 'lazy'; th.appendChild(i); }
        else th.appendChild(h('span', null, p.platform));
        a.appendChild(th);
        a.appendChild(h('span', 'rp-post-l', p.label || ('View on ' + p.platform)));
        grid.appendChild(a);
      });
      el.appendChild(grid);
    }
    return el;
  }

  load();
})();
