/* Network: the directory (search, filters, results) and the "add to shortlist" / export pickers. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  const MULTI = ['platform', 'availability', 'language', 'niche', 'industry', 'campaign', 'tag'];
  const SINGLE = ['country', 'province', 'city', 'campus'];
  const fresh = () => ({ q: '', type: '', sort: 'name', dir: '', page: 1, country: '', province: '', city: '', campus: '', platform: [], availability: [], language: [], niche: [], industry: [], campaign: [], tag: [], industryCase: false, minFollowers: '', maxFollowers: '', rateMax: '', restricted: false, stale: false });
  const F = () => (NW.S.filters = NW.S.filters || fresh());
  NW.S.sel = new Set();
  let last = null, timer = null;

  const query = (extra) => {
    const f = F();
    return NW.qs({
      q: f.q, type: f.type, sort: f.sort, dir: f.dir, country: f.country, province: f.province, city: f.city, campus: f.campus, platform: f.platform, availability: f.availability,
      language: f.language, niche: f.niche, industry: f.industry, industryCase: f.industryCase ? '1' : '', campaign: f.campaign, tag: f.tag,
      minFollowers: f.minFollowers, maxFollowers: f.maxFollowers, rateMax: f.rateMax, restricted: f.restricted ? '1' : '', stale: f.stale ? '1' : '', ...(extra || {}),
    });
  };
  NW.filterQuery = query;
  const activeCount = () => {
    const f = F();
    return SINGLE.filter((k) => f[k]).length + MULTI.filter((k) => f[k].length).length + (f.minFollowers || f.maxFollowers ? 1 : 0) + (f.rateMax ? 1 : 0) + (f.restricted ? 1 : 0) + (f.stale ? 1 : 0);
  };

  const chips = (key, items, labels) => `<div class="chips">${items.map((v) => {
    const on = F()[key].includes(v);
    return `<label class="chip${on ? ' on' : ''}"><input type="checkbox" data-change="f-multi" data-k="${key}" value="${esc(v)}"${on ? ' checked' : ''}>${esc(labels ? labels[v] : v)}</label>`;
  }).join('')}</div>`;
  const opts = (list, cur, any) => `<option value="">${any}</option>` + list.map((v) => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');

  function panel() {
    const f = F(), o = NW.opt, loc = o.locations, can = NW.me.perms;
    const grp = (label, body) => `<div class="grp"><span class="lb">${label}</span>${body}</div>`;
    return `<div class="fp" id="fpanel">
      <div class="fps">
        ${grp('Country', `<select class="sel" data-change="f-single" data-k="country" aria-label="Country">${opts(loc.countries, f.country, 'Any country')}</select>`)}
        ${grp('Province / state', `<select class="sel" data-change="f-single" data-k="province" aria-label="Province">${opts(loc.provinces, f.province, 'Any province')}</select>`)}
        ${grp('City', `<select class="sel" data-change="f-single" data-k="city" aria-label="City">${opts(loc.cities, f.city, 'Any city')}</select>`)}
        ${grp('Campus', `<select class="sel" data-change="f-single" data-k="campus" aria-label="Campus">${opts(loc.campuses, f.campus, 'Any campus')}</select>`)}
        ${grp('Followers', `<div class="row"><input class="in sm" type="number" min="0" inputmode="numeric" placeholder="Min" data-input="f-num" data-k="minFollowers" value="${esc(f.minFollowers)}" aria-label="Minimum followers" style="width:48%"><input class="in sm" type="number" min="0" inputmode="numeric" placeholder="Max" data-input="f-num" data-k="maxFollowers" value="${esc(f.maxFollowers)}" aria-label="Maximum followers" style="width:48%"></div>`)}
        ${NW.me.perms.rates !== 'none' ? grp('Rate up to', `<input class="in sm" type="number" min="0" inputmode="numeric" placeholder="e.g. 500" data-input="f-num" data-k="rateMax" value="${esc(f.rateMax)}" aria-label="Highest starting rate">`) : ''}
      </div>
      ${grp('Platform', chips('platform', Object.keys(NW.me.platforms).filter((p) => p !== 'other'), NW.me.platforms))}
      ${grp('Availability', chips('availability', ['available', 'limited', 'unavailable'], NW.AVAIL))}
      ${grp('Niche', chips('niche', o.niche))}
      ${grp('Languages', chips('language', o.language))}
      ${grp('Industries they\'ll take on', chips('industry', o.industry) + `<label class="chk" style="margin-top:4px"><input type="checkbox" data-change="f-flag" data-k="industryCase"${f.industryCase ? ' checked' : ''}><span>Include "case by case"</span></label>`)}
      ${grp('Campaign types', chips('campaign', o.campaign))}
      ${o.tag.length ? grp('Tags', chips('tag', o.tag)) : ''}
      <div class="row">
        <label class="chk"><input type="checkbox" data-change="f-flag" data-k="restricted"${f.restricted ? ' checked' : ''}><span>Eligible for restricted industries (age and location confirmed)</span></label>
        <label class="chk"><input type="checkbox" data-change="f-flag" data-k="stale"${f.stale ? ' checked' : ''}><span>Needs a check (not updated in ${NW.me.staleDays}+ days)</span></label>
        <span class="sp"></span><button class="lk mute" type="button" data-act="f-clear">Clear all filters</button>
      </div>
      <p class="mu" style="margin:0;font-size:12.5px">Gender and ethnicity are private and are never used to filter or exclude anyone.</p>
    </div>`;
  }

  const rows = (data) => data.people.map((p) => {
    const handle = (p.accounts.find((a) => a.handle) || {}).handle || '';
    const more = p.niches.length > 2 ? ` <span class="mu">+${p.niches.length - 2}</span>` : '';
    return `<tr class="link" data-act="open" data-id="${p.id}">
      <td style="width:36px"><input type="checkbox" data-change="sel" data-id="${p.id}" aria-label="Select ${esc(p.name)}"${NW.S.sel.has(p.id) ? ' checked' : ''}></td>
      <td><div class="pn">${NW.avatar(p.name)}<div><b>${esc(p.name)}</b><span>${esc(handle)}</span>${p.stale ? `<span class="flag">${NW.icon('warn', 12)} Needs a check</span>` : ''}</div></div></td>
      <td><div class="chips mini">${p.types.map((t) => `<span class="cp${t === 'creator' ? ' red' : ''}">${NW.TYPE[t]}</span>`).join('')}</div></td>
      <td>${esc([p.city, p.province].filter(Boolean).join(', ') || p.country || '–')}${p.university ? `<span class="mu" style="display:block;font-size:12.5px">${esc(p.university)}</span>` : ''}</td>
      <td class="num">${NW.num(p.totalFollowers || null)}</td>
      <td>${p.niches.slice(0, 2).map(esc).join(', ') || '<span class="mu">–</span>'}${more}</td>
      <td>${p.startingRate != null ? `<b>${NW.money(p.startingRate, p.currency)}</b>` : ''}<span class="mu" style="display:block;font-size:12.5px"><i class="dot ${p.availability}"></i>${NW.AVAIL[p.availability]}</span></td>
      <td><span title="${esc(NW.date(p.updatedAt))}">${NW.ago(p.updatedAt)}</span><span class="mu" style="display:block;font-size:12.5px">${esc(p.updatedBy)}</span></td>
    </tr>`;
  }).join('');

  const th = (label, key, cls) => {
    const f = F(), on = f.sort === key;
    return `<th${cls ? ` class="${cls}"` : ''}${on ? ` aria-sort="${f.dir === 'desc' ? 'descending' : 'ascending'}"` : ''}>${key ? `<button type="button" data-act="sort" data-k="${key}">${label}${on ? (f.dir === 'desc' ? ' ↓' : ' ↑') : ''}</button>` : label}</th>`;
  };

  function results(data) {
    const f = F(), c = data.counts;
    const tab = (k, label) => `<button class="tab${f.type === k ? ' on' : ''}" type="button" data-act="tab" data-k="${k}">${label} <b>${c[k || 'all']}</b></button>`;
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    const empty = data.total === 0;
    return `<div class="tabs" role="tablist">${tab('', 'All')}${tab('creator', 'Creators')}${tab('ambassador', 'Ambassadors')}${tab('affiliate', 'Affiliates')}</div>
    <div class="cd flat"><div class="tw">${empty ? `<div class="empty"><b>${c.all || activeCount() || f.q ? 'No one matches those filters' : 'Nobody here yet'}</b>${c.all || activeCount() || f.q ? 'Try removing a filter or searching for something else.' : (NW.me.can.add ? 'Add someone by hand, or import a spreadsheet to get started.' : 'People will show up here once the team adds them.')}</div>` : `
      <table class="t"><thead><tr><th style="width:36px"><input type="checkbox" data-change="sel-page" aria-label="Select everyone on this page"></th>${th('Person', 'name')}${th('Network')}${th('Location')}${th('Followers', 'followers', 'num')}${th('Niche')}${th(NW.me.perms.rates !== 'none' ? 'Rate / status' : 'Status', 'rate')}${th('Updated', 'updated')}</tr></thead><tbody>${rows(data)}</tbody></table>`}</div>
      ${empty ? '' : `<div class="pager"><span>Showing ${(data.page - 1) * data.pageSize + 1}–${Math.min(data.total, data.page * data.pageSize)} of ${data.total}</span><span class="row"><button class="bt sm" type="button" data-act="page" data-p="${data.page - 1}"${data.page <= 1 ? ' disabled' : ''}>Previous</button><span>Page ${data.page} of ${pages}</span><button class="bt sm" type="button" data-act="page" data-p="${data.page + 1}"${data.page >= pages ? ' disabled' : ''}>Next</button></span></div>`}</div>`;
  }
  const bulk = () => {
    const n = NW.S.sel.size;
    if (!n) return '';
    return `<div class="bulk"><b>${n} selected</b><span class="sp"></span>${NW.me.can.shortlists ? '<button class="bt sm r" type="button" data-act="sel-shortlist">Add to shortlist</button>' : ''}${NW.me.can.exportGroups.length ? '<button class="bt sm" type="button" data-act="sel-export">Export selected</button>' : ''}<button class="lk mute" type="button" data-act="sel-clear">Clear</button></div>`;
  };

  async function refresh() {
    const box = $('#dirResults'); if (!box) return;
    const f = F();
    const data = await NW.api('/people?' + query({ page: f.page }));
    if (data.people.length === 0 && f.page > 1) { f.page = 1; return refresh(); }
    last = data;
    box.innerHTML = results(data);
    $('#bulk').innerHTML = bulk();
    const n = activeCount();
    const fb = $('#fbtn'); if (fb) fb.innerHTML = `Filters${n ? ` <span class="cp red">${n}</span>` : ''}`;
    $('#dirSummary').textContent = `${data.total} ${data.total === 1 ? 'person' : 'people'}`;
  }
  const reload = () => refresh().catch((e) => NW.toast(e.message, true));
  const reset = () => { F().page = 1; return reload(); };

  NW.views.directory = async () => {
    const f = F();
    NW.opt = await NW.api('/options');
    NW.after = reload;
    return `<div class="ph"><div><h1>Directory</h1><p>Everyone in the network, in one place. Search by name, handle or email, then narrow it down with filters.</p></div>
      <div class="acts">${NW.me.can.exportGroups.length ? '<button class="bt" type="button" data-act="export-all">' + NW.icon('dl') + ' Export results</button>' : ''}${NW.me.can.shortlists ? '<button class="bt" type="button" data-act="all-shortlist">' + NW.icon('list') + ' Shortlist these results</button>' : ''}${NW.me.can.add ? '<a class="bt r" href="#/add">' + NW.icon('plus') + ' Add a person</a>' : ''}</div></div>
    <div class="cd"><div class="row"><div class="search sp" style="min-width:240px">${NW.icon('search', 18)}<input class="in" id="dirQ" type="search" placeholder="Search name, handle${NW.me.perms.contact !== 'none' ? ', email' : ''}" value="${esc(f.q)}" data-input="f-q" aria-label="Search the network" autocomplete="off"></div>
      <button class="bt" type="button" id="fbtn" data-act="f-toggle" aria-expanded="${NW.S.fopen ? 'true' : 'false'}">Filters${activeCount() ? ` <span class="cp red">${activeCount()}</span>` : ''}</button></div>
      <div id="fwrap" style="margin-top:18px"${NW.S.fopen ? '' : ' hidden'}>${panel()}</div></div>
    <div class="sum"><b id="dirSummary" class="mu"> </b></div>
    <div id="dirResults" class="stack" style="gap:0"></div><div id="bulk"></div>`;
  };

  /* ---------- filter controls ---------- */
  NW.acts['f-toggle'] = (b) => { NW.S.fopen = !NW.S.fopen; $('#fwrap').hidden = !NW.S.fopen; b.setAttribute('aria-expanded', String(NW.S.fopen)); };
  NW.acts['f-clear'] = () => { const q = F().q, type = F().type; NW.S.filters = Object.assign(fresh(), { q, type }); $('#fwrap').innerHTML = panel(); reset(); };
  NW.on.input['f-q'] = (el) => { F().q = el.value; F().page = 1; clearTimeout(timer); timer = setTimeout(reload, 250); };
  NW.on.input['f-num'] = (el) => { F()[el.dataset.k] = el.value; F().page = 1; clearTimeout(timer); timer = setTimeout(reload, 350); };
  NW.on.change['f-single'] = (el) => { F()[el.dataset.k] = el.value; reset(); };
  NW.on.change['f-flag'] = (el) => { F()[el.dataset.k] = el.checked; reset(); };
  NW.on.change['f-multi'] = (el) => {
    const arr = F()[el.dataset.k], i = arr.indexOf(el.value);
    if (el.checked && i < 0) arr.push(el.value); else if (!el.checked && i >= 0) arr.splice(i, 1);
    el.closest('.chip').classList.toggle('on', el.checked);
    reset();
  };
  NW.acts.tab = (b) => { F().type = b.dataset.k; reset(); };
  NW.acts.page = (b) => { if (b.disabled) return; F().page = Number(b.dataset.p); reload(); window.scrollTo(0, 0); };
  NW.acts.sort = (b) => { const f = F(), k = b.dataset.k; if (f.sort === k) f.dir = f.dir === 'desc' ? 'asc' : 'desc'; else { f.sort = k; f.dir = ''; } reset(); };
  NW.acts.open = (el, e) => { if (e.target.closest('input,label,button,a')) return; location.hash = '#/person/' + el.dataset.id; };

  /* ---------- selecting people ---------- */
  NW.on.change.sel = (el) => { const id = Number(el.dataset.id); if (el.checked) NW.S.sel.add(id); else NW.S.sel.delete(id); $('#bulk').innerHTML = bulk(); };
  NW.on.change['sel-page'] = (el) => {
    if (!last) return;
    last.people.forEach((p) => (el.checked ? NW.S.sel.add(p.id) : NW.S.sel.delete(p.id)));
    $$('#dirResults tbody input[type=checkbox]').forEach((c) => { c.checked = el.checked; });
    $('#bulk').innerHTML = bulk();
  };
  NW.acts['sel-clear'] = () => { NW.S.sel.clear(); $$('#dirResults input[type=checkbox]').forEach((c) => { c.checked = false; }); $('#bulk').innerHTML = ''; };
  NW.acts['sel-shortlist'] = () => NW.pickShortlist({ personIds: [...NW.S.sel] });
  NW.acts['all-shortlist'] = () => NW.pickShortlist({ fromFilters: true, count: last ? last.total : 0 });
  NW.acts['sel-export'] = () => NW.exportDialog({ ids: [...NW.S.sel] });
  NW.acts['export-all'] = () => NW.exportDialog({ count: last ? last.total : 0 });

  /* ---------- export dialog (CSV; only the kinds of information this role may export) ---------- */
  NW.exportDialog = (src) => {
    const can = NW.me.can.exportGroups, G = NW.me.groups;
    const n = src.ids ? src.ids.length : src.count;
    NW.modal(`<h2>Export ${n != null ? n + ' ' + (n === 1 ? 'person' : 'people') : ''}</h2>
      <p class="mu" style="margin-top:0">Choose what goes in the file. You can only export what your role allows. Gender and ethnicity are never exported.</p>
      <div class="stack" style="gap:6px" id="expGroups">${can.map((g) => `<label class="chk"><input type="checkbox" value="${g}" checked${g === 'basics' ? ' disabled' : ''}><span><b>${esc(G[g].label)}</b><span class="mu" style="display:block;font-size:12.5px">${esc(G[g].hint)}</span></span></label>`).join('')}</div>
      <div class="foot"><button class="bt" type="button" data-act="modal-close">Cancel</button><button class="bt r" type="button" data-act="export-go" data-ids="${src.ids ? src.ids.join(',') : ''}" data-shortlist="${src.shortlist || ''}">${NW.icon('dl')} Download CSV</button></div>`);
  };
  NW.acts['export-go'] = (b) => NW.busy(b, 'Preparing…', async () => {
    const groups = $$('#expGroups input:checked').map((i) => i.value).concat('basics');
    const q = b.dataset.shortlist ? NW.qs({ shortlist: b.dataset.shortlist, groups: [...new Set(groups)] })
      : b.dataset.ids ? NW.qs({ ids: b.dataset.ids, groups: [...new Set(groups)] }) : query({ groups: [...new Set(groups)] });
    await NW.download('/export?' + q);
    NW.closeModal(); NW.toast('Your file is downloading.');
  }).catch((e) => NW.toast(e.message, true));

  /* ---------- add to a shortlist ---------- */
  NW.pickShortlist = async (src) => {
    let lists = [];
    try { lists = (await NW.api('/shortlists')).shortlists.filter((s) => s.status !== 'closed'); } catch (e) { return NW.toast(e.message, true); }
    const n = src.personIds ? src.personIds.length : src.count;
    NW.modal(`<h2>Add ${n != null ? n : ''} to a shortlist</h2>
      ${lists.length ? `<label class="fld"><span class="l">An existing shortlist</span><select class="sel" id="slPick"><option value="">Choose…</option>${lists.map((s) => `<option value="${s.id}">${esc(s.name)}${s.brand ? ' · ' + esc(s.brand) : ''} (${s.count})</option>`).join('')}</select></label><p class="mu" style="text-align:center;margin:12px 0">or start a new one</p>` : ''}
      <div class="fg w2"><label class="fld"><span class="l">New shortlist name</span><input class="in" id="slName" placeholder="e.g. Volt Water: winter fitness push"></label>
      <label class="fld"><span class="l">Brand <span class="mu">(optional)</span></span><input class="in" id="slBrand"></label></div>
      <p class="err" id="slErr" hidden></p>
      <div class="foot"><button class="bt" type="button" data-act="modal-close">Cancel</button><button class="bt r" type="button" data-act="sl-go" data-ids="${src.personIds ? src.personIds.join(',') : ''}" data-filters="${src.fromFilters ? '1' : ''}">Add</button></div>`);
  };
  NW.acts['sl-go'] = (b) => NW.busy(b, 'Adding…', async () => {
    const pick = $('#slPick') && $('#slPick').value, name = $('#slName').value.trim();
    const ids = b.dataset.ids ? b.dataset.ids.split(',').map(Number) : [];
    const err = (m) => { const e = $('#slErr'); e.textContent = m; e.hidden = false; };
    if (!pick && !name) return err('Choose a shortlist or give a new one a name.');
    let id = pick, added = 0;
    if (pick) {
      if (b.dataset.filters) {
        const all = await NW.api('/people?' + query({ page: 1, pageSize: 200 }));
        const ids2 = all.people.map((p) => p.id);
        for (let pg = 2; pg <= Math.ceil(all.total / 200); pg++) (await NW.api('/people?' + query({ page: pg, pageSize: 200 }))).people.forEach((p) => ids2.push(p.id));
        added = (await NW.api(`/shortlists/${pick}/people`, { method: 'POST', body: { personIds: ids2 } })).added;
      } else added = (await NW.api(`/shortlists/${pick}/people`, { method: 'POST', body: { personIds: ids } })).added;
    } else {
      const body = { name, brand: $('#slBrand').value.trim() };
      if (b.dataset.filters) body.fromFilters = Object.fromEntries(new URLSearchParams(query()));
      else body.personIds = ids;
      id = (await NW.api('/shortlists', { method: 'POST', body })).id;
    }
    NW.closeModal(); NW.S.sel.clear();
    NW.toast(pick ? (added ? `Added ${added} to the shortlist.` : 'They were already on that shortlist.') : 'Shortlist created.');
    location.hash = '#/shortlists/' + id;
  }).catch((e) => { const el = $('#slErr'); if (el) { el.textContent = e.message; el.hidden = false; } });
})();
