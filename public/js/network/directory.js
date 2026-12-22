/* Network: the directory (search, filters, results) and the "add to shortlist" / export pickers. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  const fresh = () => ({ q: '', type: '', sort: 'name', dir: '', page: 1, country: '', province: '', city: '', campus: '', platform: [], availability: [], language: [], niche: [], industry: [], campaign: [], tag: [], industryCase: false, minFollowers: '', maxFollowers: '', rateMax: '', restricted: false, stale: false });
  const F = () => (NW.S.filters = NW.S.filters || fresh());
  NW.S.sel = new Set();
  let last = null, timer = null, seq = 0;

  const query = (extra) => {
    const f = F();
    return NW.qs({
      q: f.q, type: f.type, sort: f.sort, dir: f.dir, country: f.country, province: f.province, city: f.city, campus: f.campus, platform: f.platform, availability: f.availability,
      language: f.language, niche: f.niche, industry: f.industry, industryCase: f.industryCase ? '1' : '', campaign: f.campaign, tag: f.tag,
      minFollowers: f.minFollowers, maxFollowers: f.maxFollowers, rateMax: f.rateMax, restricted: f.restricted ? '1' : '', stale: f.stale ? '1' : '', ...(extra || {}),
    });
  };
  NW.filterQuery = query;
  // every filter in use, as { k, v, group, label }, for the row of chips above the results
  const active = () => {
    const f = F(), out = [], plus = (k, group, label, v) => out.push({ k, v: v || '', group, label });
    [['country', 'Country'], ['province', 'Province'], ['city', 'City'], ['campus', 'Campus']].forEach(([k, g]) => { if (f[k]) plus(k, g, f[k]); });
    if (f.minFollowers || f.maxFollowers) plus('followers', 'Followers', [f.minFollowers && NW.num(Number(f.minFollowers)) + ' or more', f.maxFollowers && NW.num(Number(f.maxFollowers)) + ' or fewer'].filter(Boolean).join(', '));
    if (f.rateMax) plus('rateMax', 'Rate', 'up to ' + f.rateMax);
    [['platform', 'Platform', NW.me.platforms], ['availability', 'Availability', NW.AVAIL], ['niche', 'Niche'], ['language', 'Language'], ['industry', 'Industry'], ['campaign', 'Campaign type'], ['tag', 'Tag']]
      .forEach(([k, g, names]) => f[k].forEach((v) => plus(k, g, names ? names[v] : v, v)));
    if (f.restricted) plus('restricted', 'Restricted industries', 'eligible');
    if (f.stale) plus('stale', 'Updated', 'needs a check');
    return out;
  };

  const chips = (key, items, labels) => `<div class="chips">${items.map((v) => {
    const on = F()[key].includes(v);
    return `<label class="chip${on ? ' on' : ''}"><input type="checkbox" data-change="f-multi" data-k="${key}" value="${esc(v)}"${on ? ' checked' : ''}>${esc(labels ? labels[v] : v)}</label>`;
  }).join('')}</div>`;
  const opts = (list, cur, any) => `<option value="">${any}</option>` + list.map((v) => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');

  function panel() {
    const f = F(), o = NW.opt, loc = o.locations;
    const grp = (label, body) => `<div class="grp"><span class="lb">${label}</span>${body}</div>`;
    return `<div class="fps">
        ${grp('Country', `<select class="sel" data-change="f-single" data-k="country" aria-label="Country">${opts(loc.countries, f.country, 'Any country')}</select>`)}
        ${grp('Province / state', `<select class="sel" data-change="f-single" data-k="province" aria-label="Province">${opts(loc.provinces, f.province, 'Any province')}</select>`)}
        ${grp('City', `<select class="sel" data-change="f-single" data-k="city" aria-label="City">${opts(loc.cities, f.city, 'Any city')}</select>`)}
        ${grp('Campus', `<select class="sel" data-change="f-single" data-k="campus" aria-label="Campus">${opts(loc.campuses, f.campus, 'Any campus')}</select>`)}
        ${grp('Followers', `<div class="pair"><input class="in" type="number" min="0" inputmode="numeric" placeholder="Min" data-input="f-num" data-k="minFollowers" value="${esc(f.minFollowers)}" aria-label="Minimum followers"><input class="in" type="number" min="0" inputmode="numeric" placeholder="Max" data-input="f-num" data-k="maxFollowers" value="${esc(f.maxFollowers)}" aria-label="Maximum followers"></div>`)}
        ${NW.me.perms.rates !== 'none' ? grp('Rate up to', `<input class="in" type="number" min="0" inputmode="numeric" placeholder="e.g. 500" data-input="f-num" data-k="rateMax" value="${esc(f.rateMax)}" aria-label="Highest starting rate">`) : ''}
      </div>
      ${grp('Platform', chips('platform', Object.keys(NW.me.platforms).filter((p) => p !== 'other'), NW.me.platforms))}
      ${grp('Availability', chips('availability', ['available', 'limited', 'unavailable'], NW.AVAIL))}
      ${grp('Niche', chips('niche', o.niche))}
      ${grp('Languages', chips('language', o.language))}
      ${grp('Industries they\'ll take on', chips('industry', o.industry) + `<label class="chk" style="margin-top:8px"><input type="checkbox" data-change="f-flag" data-k="industryCase"${f.industryCase ? ' checked' : ''}><span>Include "case by case"</span></label>`)}
      ${grp('Campaign types', chips('campaign', o.campaign))}
      ${o.tag.length ? grp('Tags', chips('tag', o.tag)) : ''}
      <div>
        <label class="chk"><input type="checkbox" data-change="f-flag" data-k="restricted"${f.restricted ? ' checked' : ''}><span>Eligible for restricted industries (age and location confirmed)</span></label>
        <label class="chk"><input type="checkbox" data-change="f-flag" data-k="stale"${f.stale ? ' checked' : ''}><span>Needs a check (not updated in ${NW.me.staleDays}+ days)</span></label>
      </div>
      <p class="mu fine" style="margin:0">Gender and ethnicity are private and are never used to filter or exclude anyone.</p>`;
  }

  const AV_CP = { available: 'teal', limited: 'amber', unavailable: '' };
  const seeRates = () => NW.me.perms.rates !== 'none';
  const none = '<span class="mu">–</span>';
  const rows = (data) => data.people.map((p) => {
    const handle = (p.accounts.find((a) => a.handle) || {}).handle || '';
    const more = p.niches.length > 2 ? ` <span class="mu">+${p.niches.length - 2}</span>` : '';
    const by = `${NW.date(p.updatedAt)}${p.updatedBy ? ' by ' + p.updatedBy : ''}`;
    return `<tr class="link" data-act="open" data-id="${p.id}">
      <td class="ck"><label><input type="checkbox" data-change="sel" data-id="${p.id}" aria-label="Select ${esc(p.name)}"${NW.S.sel.has(p.id) ? ' checked' : ''}></label></td>
      <td><div class="pn">${NW.avatar(p.name)}<div><a class="nm" href="#/person/${p.id}">${esc(p.name)}</a><span>${esc(handle)}</span></div></div></td>
      <td class="c-type">${p.types.map((t) => NW.TYPE[t]).join(', ')}</td>
      <td class="c-loc">${esc([p.city, p.province].filter(Boolean).join(', ') || p.country) || none}${p.university ? `<small>${esc(p.university)}</small>` : ''}</td>
      <td class="num c-fol${p.totalFollowers ? '' : ' none'}">${p.totalFollowers ? NW.num(p.totalFollowers) : none}</td>
      <td class="c-niche" title="${esc(p.niches.join(', '))}">${p.niches.slice(0, 2).map(esc).join(', ') || none}${more}</td>
      ${seeRates() ? `<td class="num c-rate">${p.startingRate != null ? NW.money(p.startingRate, p.currency) : none}</td>` : ''}
      <td class="c-stat"><span class="cp ${AV_CP[p.availability]}"><i class="dot"></i>${NW.AVAIL[p.availability]}</span></td>
      <td class="c-upd${p.stale ? ' stale' : ''}" title="${esc(by)}">${p.stale ? `<span class="late">${NW.ago(p.updatedAt)}</span><small class="late">Needs a check</small>` : `${NW.ago(p.updatedAt)}<small>${esc(p.updatedBy)}</small>`}</td>
    </tr>`;
  }).join('');

  const th = (label, key, cls) => {
    const f = F(), on = f.sort === key;
    return `<th${cls ? ` class="${cls}"` : ''}${on ? ` aria-sort="${f.dir === 'desc' ? 'descending' : 'ascending'}"` : ''}>${key ? `<button type="button" data-act="sort" data-k="${key}">${label}${on ? NW.icon(f.dir === 'desc' ? 'desc' : 'asc', 13) : ''}</button>` : label}</th>`;
  };

  const TABS = [['', 'All'], ['creator', 'Creators'], ['ambassador', 'Ambassadors'], ['affiliate', 'Affiliates']];
  function results(data) {
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    if (data.total === 0) {
      const searched = active().length || F().q || data.counts.all;
      return `<div class="cd flat"><div class="empty"><b>${searched ? 'No one matches' : 'Nobody here yet'}</b>${searched ? 'Try removing a filter or searching for something else.' : (NW.me.can.add ? 'Add someone by hand, or import a spreadsheet to get started.' : 'People will show up here once the team adds them.')}
        ${searched ? '<div class="acts"><button class="bt sm" type="button" data-act="f-reset">Clear search and filters</button></div>' : NW.me.can.add ? '<div class="acts"><a class="bt sm" href="#/import">Import a spreadsheet</a></div>' : ''}</div></div>`;
    }
    return `<div class="cd flat"><div class="tw">
      <table class="t dir"><thead><tr><th class="ck"><label><input type="checkbox" data-change="sel-page" aria-label="Select everyone on this page"></label></th>${th('Person', 'name')}${th('Network', '', 'c-type')}${th('Location')}${th('Followers', 'followers', 'num')}${th('Niche', '', 'c-niche')}${seeRates() ? th('Rate from', 'rate', 'num') : ''}${th('Status')}${th('Updated', 'updated')}</tr></thead><tbody>${rows(data)}</tbody></table></div>
      <div class="pager"><span>Showing ${(data.page - 1) * data.pageSize + 1} to ${Math.min(data.total, data.page * data.pageSize)} of ${data.total}</span>${pages > 1 ? `<span class="row"><button class="bt sm" type="button" data-act="page" data-p="${data.page - 1}"${data.page <= 1 ? ' disabled' : ''}>Previous</button><span>Page ${data.page} of ${pages}</span><button class="bt sm" type="button" data-act="page" data-p="${data.page + 1}"${data.page >= pages ? ' disabled' : ''}>Next</button></span>` : ''}</div></div>`;
  }
  const bulk = () => {
    const n = NW.S.sel.size;
    if (!n) return '';
    return `<div class="bulk" role="region" aria-label="Selected people"><b>${n} selected</b>${NW.me.can.shortlists ? '<button class="bt sm" type="button" data-act="sel-shortlist">Add to shortlist</button>' : ''}${NW.me.can.exportGroups.length ? '<button class="bt sm" type="button" data-act="sel-export">Export</button>' : ''}<button class="lk" type="button" data-act="sel-clear">Clear</button></div>`;
  };
  // the bar at the bottom, and the tick in the table's heading
  function syncSel() {
    $('#bulk').innerHTML = bulk();
    const all = $('[data-change="sel-page"]'); if (!all || !last) return;
    const n = last.people.filter((p) => NW.S.sel.has(p.id)).length;
    all.checked = n > 0 && n === last.people.length; all.indeterminate = n > 0 && n < last.people.length;
  }

  async function refresh() {
    if (!$('#dirResults')) return;
    const f = F(), my = ++seq;
    const data = await NW.api('/people?' + query({ page: f.page }));
    const box = $('#dirResults');
    if (my !== seq || !box) return;      // a newer search has started, or the page changed
    if (data.people.length === 0 && f.page > 1) { f.page = 1; return refresh(); }
    last = data;
    const at = document.activeElement, back = box.contains(at) && at.dataset.act ? `[data-act="${at.dataset.act}"]${at.dataset.k ? `[data-k="${at.dataset.k}"]` : ''}` : '';
    box.innerHTML = results(data);
    if (back) { const el = $(back, box); if (el) el.focus({ preventScroll: true }); }
    syncSel();
    $$('#dirTabs .tab').forEach((t) => { const on = t.dataset.k === f.type; t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on)); $('b', t).textContent = data.counts[t.dataset.k || 'all']; });
    const on = active(), people = `${data.total} ${data.total === 1 ? 'person' : 'people'}`;
    $('#fbtn').innerHTML = `${NW.icon('filter')} Filters${on.length ? ` <span class="cp gray">${on.length}</span>` : ''}`;
    $('#fshow').textContent = `Show ${people}`;
    $('#fclear').disabled = !on.length;
    $('#dirSummary').textContent = people;
    $('#dirOn').innerHTML = on.length ? `<span class="n">${people}</span>${on.map((x) => `<button class="fx" type="button" data-act="f-drop" data-k="${x.k}" data-v="${esc(x.v)}" aria-label="Remove filter: ${esc(x.group)} ${esc(x.label)}"><span>${esc(x.group)}</span>${esc(x.label)}${NW.icon('x', 13)}</button>`).join('')}<button class="lk" type="button" data-act="f-clear">Clear all</button>` : '';
  }
  const reload = () => refresh().catch((e) => NW.toast(e.message, true));
  const reset = () => { F().page = 1; return reload(); };

  NW.views.directory = async () => {
    const f = F(), can = NW.me.can;
    NW.opt = await NW.api('/options');
    NW.after = () => {
      if (NW.S.focusSearch) { NW.S.focusSearch = false; setTimeout(() => { const q = $('#dirQ'); if (q) q.focus(); }, 0); }
      return reload();
    };
    return `<div class="ph"><div><h1>Directory</h1><p>Everyone in the network, in one place.</p></div>
      <div class="acts">${can.exportGroups.length ? `<button class="bt" type="button" data-act="export-all">${NW.icon('dl')} Export</button>` : ''}${can.shortlists ? `<button class="bt" type="button" data-act="all-shortlist">${NW.icon('list')} Shortlist these results</button>` : ''}${can.add ? `<a class="bt r" href="#/add">${NW.icon('plus')} Add a person</a>` : ''}</div></div>
    <div class="tbar">
      <div class="tabs" id="dirTabs" role="group" aria-label="Kind of person">${TABS.map(([k, l]) => `<button class="tab${f.type === k ? ' on' : ''}" type="button" data-act="tab" data-k="${k}" aria-pressed="${f.type === k}">${l} <b></b></button>`).join('')}</div>
      <div class="search">${NW.icon('search')}<input class="in" id="dirQ" type="search" placeholder="Search name, handle${NW.me.perms.contact !== 'none' ? ', email' : ''}" value="${esc(f.q)}" data-input="f-q" aria-label="Search the network" aria-keyshortcuts="/ Control+K Meta+K" autocomplete="off"><kbd aria-hidden="true">/</kbd></div>
      <button class="bt" type="button" id="fbtn" data-act="f-toggle" aria-expanded="false" aria-controls="fdr">${NW.icon('filter')} Filters</button>
    </div>
    <div class="fon" id="dirOn"></div>
    <p class="sr" id="dirSummary" role="status"></p>
    <div id="dirResults"></div><div id="bulk"></div>
    <div class="scrim fscrim" id="fscrim" data-act="f-toggle"></div>
    <aside class="dr" id="fdr" role="dialog" aria-labelledby="fdrTitle">
      <header><h2 id="fdrTitle">Filters</h2><button class="tb" type="button" data-act="f-toggle" aria-label="Close filters">${NW.icon('x', 18)}</button></header>
      <div class="fp" id="fpanel">${panel()}</div>
      <footer><button class="lk" type="button" id="fclear" data-act="f-clear">Clear all</button><button class="bt r" type="button" id="fshow" data-act="f-toggle">Show people</button></footer>
    </aside>`;
  };

  /* ---------- filter controls ---------- */
  NW.acts['f-toggle'] = () => {
    const open = $('#fdr').classList.toggle('open');
    $('#fscrim').classList.toggle('on', open);
    $('#fbtn').setAttribute('aria-expanded', String(open));
    (open ? $('#fdr header button') : $('#fbtn')).focus({ preventScroll: true });
  };
  document.addEventListener('keydown', (e) => {
    const d = $('#fdr.open'); if (!d) return;
    if (e.key === 'Escape') NW.acts['f-toggle']();
    if (e.key === 'Tab') NW.trap(d, e);
  });
  const redraw = () => { $('#fpanel').innerHTML = panel(); reset(); };
  NW.acts['f-clear'] = (b) => {
    const f = F(); NW.S.filters = Object.assign(fresh(), { q: f.q, type: f.type, sort: f.sort, dir: f.dir }); redraw();
    if (b.closest('.fon')) $('#fbtn').focus();
  };
  NW.acts['f-reset'] = () => { NW.S.filters = fresh(); $('#dirQ').value = ''; redraw(); $('#dirQ').focus(); };
  NW.acts['f-drop'] = (b) => {
    const f = F(), { k, v } = b.dataset;
    if (k === 'followers') f.minFollowers = f.maxFollowers = '';
    else if (Array.isArray(f[k])) f[k] = f[k].filter((x) => x !== v);
    else f[k] = typeof f[k] === 'boolean' ? false : '';
    redraw(); $('#fbtn').focus();
  };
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
  NW.acts.sort = (b) => { const f = F(), k = b.dataset.k; if (f.sort === k) f.dir = f.dir === 'desc' ? 'asc' : 'desc'; else { f.sort = k; f.dir = k === 'followers' || k === 'updated' ? 'desc' : 'asc'; } reset(); };
  NW.acts.open = (el, e) => { if (e.target.closest('input,label,button,a,.ck')) return; location.hash = '#/person/' + el.dataset.id; };

  /* ---------- selecting people ---------- */
  NW.on.change.sel = (el) => { const id = Number(el.dataset.id); if (el.checked) NW.S.sel.add(id); else NW.S.sel.delete(id); syncSel(); };
  NW.on.change['sel-page'] = (el) => {
    if (!last) return;
    last.people.forEach((p) => (el.checked ? NW.S.sel.add(p.id) : NW.S.sel.delete(p.id)));
    $$('#dirResults tbody input[type=checkbox]').forEach((c) => { c.checked = el.checked; });
    syncSel();
  };
  NW.acts['sel-clear'] = () => { NW.S.sel.clear(); $$('#dirResults input[type=checkbox]').forEach((c) => { c.checked = false; }); syncSel(); };
  NW.acts['sel-shortlist'] = () => NW.pickShortlist({ personIds: [...NW.S.sel] });
  NW.acts['all-shortlist'] = () => NW.pickShortlist({ fromFilters: true, count: last ? last.total : 0 });
  NW.acts['sel-export'] = () => NW.exportDialog({ ids: [...NW.S.sel] });
  NW.acts['export-all'] = () => NW.exportDialog({ count: last ? last.total : 0 });

  /* ---------- export dialog (CSV; only the kinds of information this role may export) ---------- */
  NW.exportDialog = (src) => {
    const can = NW.me.can.exportGroups, G = NW.me.groups;
    const n = src.ids ? src.ids.length : src.count;
    NW.modal(`<h2>Export ${n != null ? n + ' ' + (n === 1 ? 'person' : 'people') : ''}</h2>
      <p class="mu">Choose what goes in the file. You can only export what your role allows. Gender and ethnicity are never exported.</p>
      <div class="stack" style="gap:8px" id="expGroups">${can.map((g) => `<label class="chk"><input type="checkbox" value="${g}" checked${g === 'basics' ? ' disabled' : ''}><span><b>${esc(G[g].label)}</b><span class="mu fine" style="display:block">${esc(G[g].hint)}</span></span></label>`).join('')}</div>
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
      ${lists.length ? `<label class="fld"><span class="l">An existing shortlist</span><select class="sel" id="slPick"><option value="">Choose…</option>${lists.map((s) => `<option value="${s.id}">${esc(s.name)}${s.brand ? ' · ' + esc(s.brand) : ''} (${s.count})</option>`).join('')}</select></label><div class="or">or start a new one</div>` : ''}
      <div class="fg w2"><label class="fld"><span class="l">New shortlist name</span><input class="in" id="slName" placeholder="e.g. Volt Water: winter fitness push"></label>
      <label class="fld"><span class="l">Brand <span class="mu">(optional)</span></span><input class="in" id="slBrand"></label></div>
      <p class="err" id="slErr" style="margin-top:12px" hidden></p>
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
