// Brand Report (public, passcode-protected). Everything from the server is
// inserted with textContent / setAttribute, never innerHTML.
(function () {
  const slug = location.pathname.split('/').filter(Boolean).pop() || '';
  const $ = (id) => document.getElementById(id);
  const gate = $('gate'), reportEl = $('report'), msg = $('msg');
  let data = null, filter = 'all', query = '';

  // ---- light / dark ----
  const root = document.documentElement;
  const SUN = 'M12 4V2m0 20v-2M4 12H2m20 0h-2M5.6 5.6 4.2 4.2m15.6 15.6-1.4-1.4M18.4 5.6l1.4-1.4M4.2 19.8l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z';
  const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z';
  function svg(d) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '18'); s.setAttribute('height', '18');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.appendChild(p);
    return s;
  }
  function setTheme(t, save) {
    root.setAttribute('data-theme', t);
    if (save) { try { localStorage.setItem('ccr-theme', t); } catch (e) { /* private mode */ } }
    const b = $('theme'); b.textContent = ''; b.appendChild(svg(t === 'dark' ? SUN : MOON));
  }
  let saved = null; try { saved = localStorage.getItem('ccr-theme'); } catch (e) { /* ignore */ }
  setTheme(saved === 'light' ? 'light' : 'dark');
  $('theme').addEventListener('click', () => setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true));

  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const media = (f) => '/media/' + f;
  const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '#');

  // "4,900,000" / "5M" / "91k" -> number (0 if it isn't a count)
  function parseCount(v) {
    const m = String(v || '').replace(/[,\s]/g, '').match(/^(\d+(?:\.\d+)?)([kmb]?)/i);
    if (!m) return 0;
    return Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()] || 1);
  }
  function compact(n) {
    const f = (x, u) => (Math.round(x * 10) / 10).toString().replace(/\.0$/, '') + u;
    return n >= 1e9 ? f(n / 1e9, 'B') : n >= 1e6 ? f(n / 1e6, 'M') : n >= 1e3 ? f(n / 1e3, 'K') : String(Math.round(n));
  }
  // show a typed count the way it was entered; plain digits get thousands commas
  const showCount = (v) => (/^\d+$/.test(String(v).trim()) ? Number(v).toLocaleString('en-US') : String(v).trim());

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
    document.title = (info.brand ? info.brand + ' report' : 'Campaign report') + ' | Campus Creators';
    $('gateTitle').textContent = info.brand ? info.brand + ' report' : 'Campaign report';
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

  $('search').addEventListener('input', (e) => { query = e.target.value.trim().toLowerCase(); if (data) renderList(); });

  const SHORT = { Instagram: 'IG', TikTok: 'TikTok', YouTube: 'YT' };
  const UNIT = { YouTube: 'Subscribers' };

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

    // audience totals per platform, summed from the follower counts the admin typed in
    const totals = {};
    r.creators.forEach((c) => c.profiles.forEach((p) => { totals[p.platform] = (totals[p.platform] || 0) + parseCount(p.followers); }));
    const plats = Object.keys(totals);
    const parts = [];
    if (creators) parts.push(creators + (creators === 1 ? ' Creator.' : ' Creators.'));
    if (pages) parts.push(pages + (pages === 1 ? ' Page.' : ' Pages.'));
    plats.filter((p) => totals[p] > 0).forEach((p) => parts.push(compact(totals[p]) + ' ' + (UNIT[p] || 'Followers') + ' on ' + (SHORT[p] || p) + '.'));
    $('summary').textContent = parts.join(' ');
    $('summary').hidden = !parts.length;

    const when = new Date(r.updated_at || r.created_at);
    const stats = [[creators, creators === 1 ? 'Creator' : 'Creators'], [pages, pages === 1 ? 'Page' : 'Pages'],
      [plats.length, plats.length === 1 ? 'Platform' : 'Platforms'],
      [isNaN(when) ? '' : when.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), 'Last updated']];
    const sb = $('stats'); sb.textContent = '';
    stats.forEach(([n, label]) => {
      const t = h('div', 'rp-stat'); t.appendChild(h('strong', null, String(n))); t.appendChild(h('span', null, label)); sb.appendChild(t);
    });

    const tabs = $('tabs');
    tabs.textContent = '';
    if (creators && pages) {
      [['all', 'All'], ['creator', 'Creators'], ['page', 'Pages']].forEach(([k, label]) => {
        const b = h('button', 'rp-tab' + (k === filter ? ' on' : ''), label);
        b.type = 'button';
        b.addEventListener('click', () => { filter = k; show(data); });
        tabs.appendChild(b);
      });
      tabs.hidden = false;
    } else { filter = 'all'; tabs.hidden = true; }
    $('search').placeholder = pages && !creators ? 'Search pages…' : 'Search creators…';
    renderList();
  }

  function renderList() {
    const list = $('list');
    list.textContent = '';
    const items = data.creators.filter((c) => (filter === 'all' || c.type === filter) && (!query || c.name.toLowerCase().includes(query)));
    $('count').textContent = items.length + (items.length === 1 ? ' result' : ' results');
    if (!items.length) { list.appendChild(h('p', 'rp-empty', query ? 'No match for “' + query + '”.' : 'Nothing here yet.')); return; }
    items.forEach((c) => list.appendChild(card(c)));
  }

  function badge(p) {
    const a = h('a', 'rp-badge');
    a.href = safeUrl(p.url); a.target = '_blank'; a.rel = 'noopener noreferrer';
    const ic = h('span', 'rp-ico rp-ico-' + p.platform.toLowerCase(), p.platform === 'TikTok' ? '♪' : p.platform === 'YouTube' ? '▶' : p.platform === 'Instagram' ? '' : p.platform.charAt(0));
    ic.setAttribute('aria-hidden', 'true');
    a.appendChild(ic);
    a.appendChild(h('span', null, p.platform + (p.followers ? ' · ' + showCount(p.followers) : '')));
    return a;
  }

  function card(c) {
    const el = h('article', 'rp-card');
    const top = h('div', 'rp-card-top');
    const av = h('div', 'rp-avatar');
    if (c.photo) { const i = h('img'); i.src = media(c.photo); i.alt = ''; i.loading = 'lazy'; av.appendChild(i); }
    else av.textContent = (c.name || '?').trim().charAt(0).toUpperCase();
    top.appendChild(av);

    const nameRow = h('div', 'rp-name-row');
    nameRow.appendChild(h('h2', 'rp-name', c.name));
    if (c.rates.length && c.rates[0].amount) nameRow.appendChild(h('span', 'rp-rate', c.rates[0].amount));
    if (c.type === 'page') nameRow.appendChild(h('span', 'rp-tag', 'Page'));
    const who = h('div', 'rp-who');
    who.appendChild(nameRow);
    if (c.province) who.appendChild(h('p', 'rp-sub', c.province));
    top.appendChild(who);
    el.appendChild(top);

    // labelled rates ("Instagram Reel \u00b7 $500"); the first amount is also the pill beside the name
    const labelled = c.rates.filter((r) => r.label);
    if (labelled.length) {
      const row = h('div', 'rp-chips');
      labelled.forEach((r) => row.appendChild(h('span', 'rp-chip rp-chip-rate', r.label + (r.amount ? ' \u00b7 ' + r.amount : ''))));
      el.appendChild(row);
    }
    if (c.deliverables.length) {
      const row = h('div', 'rp-chips');
      c.deliverables.forEach((d) => row.appendChild(h('span', 'rp-chip', (d.count ? d.count + ' × ' : '') + d.label)));
      el.appendChild(row);
    }
    if (c.profiles.length) {
      const row = h('div', 'rp-badges');
      c.profiles.forEach((p) => row.appendChild(badge(p)));
      el.appendChild(row);
    }
    if (c.posts.length) {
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
    } else {
      el.appendChild(h('p', 'rp-noposts', 'No posts linked yet.'));
    }
    return el;
  }

  load();
})();
