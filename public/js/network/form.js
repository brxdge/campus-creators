/* Network: the person form, shared by "Add a person" and "Edit profile".
   Only the sections the signed-in role may edit are drawn, and only those are sent back. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  const F = (NW.form = {});
  const edit = (g) => NW.me.perms[g] === 'edit' || NW.me.perms[g] === 'edit_export';
  const val = (x) => (x == null ? '' : esc(x));
  const lbl = (text, inner, hint, cls) => `<label class="fld${cls ? ' ' + cls : ''}"><span class="l">${text}</span>${inner}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const inp = (name, v, extra) => `<input class="in" name="${name}" value="${val(v)}"${extra || ''}>`;
  const sec = (group, title, body, note) => `<section class="cd" data-group="${group}"><h2 class="hd">${title}${note ? `<span class="lock">${NW.icon('lock', 13)} ${note}</span>` : ''}</h2>${body}</section>`;

  const chipGroup = (name, kind, items, selected) => {
    const sel = new Set((selected || []).map((s) => s.toLowerCase()));
    const all = [...items, ...(selected || []).filter((s) => !items.some((i) => i.toLowerCase() === s.toLowerCase()))];
    return `<div class="chips" data-chips="${name}">${all.map((v) => `<label class="chip${sel.has(v.toLowerCase()) ? ' on' : ''}"><input type="checkbox" name="${name}" value="${esc(v)}" data-change="chip-toggle"${sel.has(v.toLowerCase()) ? ' checked' : ''}>${esc(v)}</label>`).join('')}<button class="chip add" type="button" data-act="opt-add" data-kind="${kind}" data-name="${name}">${NW.icon('plus', 13)} Add new</button></div>`;
  };
  NW.on.change['chip-toggle'] = (el) => el.closest('.chip').classList.toggle('on', el.checked);

  const seg = (name, v) => `<div class="seg y" role="group" aria-label="${esc(name)}" data-ind="${esc(name)}" data-v="${v || ''}">${[['y', 'Yes'], ['c', 'Case by case'], ['n', 'No']].map(([k, l]) => `<button type="button" data-act="ind" data-v="${k}" class="${v === k ? 'on' : ''}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>`;
  NW.acts.ind = (b) => {
    const g = b.closest('.seg'), next = g.dataset.v === b.dataset.v ? '' : b.dataset.v;   // press again to clear
    g.dataset.v = next;
    $$('button', g).forEach((x) => { const on = x.dataset.v === next; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
  };

  /* ---------- repeating rows ---------- */
  const platformSel = (v) => `<select class="sel sm" name="platform" aria-label="Platform">${Object.entries(NW.me.platforms).map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const cell = (label, inner) => `<label class="fld"><span class="lb" style="margin:0">${label}</span>${inner}</label>`;
  const ROW = {
    account: (a = {}) => {
      const perf = edit('performance');
      return `<div class="rowed" data-row="account" data-id="${a.id || ''}" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))"><input type="hidden" name="checkedAt" value="${val(a.checkedAt)}">
        ${cell('Platform', platformSel(a.platform || 'instagram'))}${cell('Handle', `<input class="in sm" name="handle" value="${val(a.handle)}" placeholder="@handle">`)}${cell('Followers', `<input class="in sm" name="followers" type="number" min="0" value="${val(a.followers)}">`)}
        ${perf ? cell('Avg. views', `<input class="in sm" name="avgViews" type="number" min="0" value="${val(a.avgViews)}">`) + cell('Reach', `<input class="in sm" name="reach" type="number" min="0" value="${val(a.reach)}">`) + cell('Eng. rate %', `<input class="in sm" name="engRate" type="number" min="0" max="100" step="0.1" value="${val(a.engRate)}">`) : ''}
        <button class="lk mute" type="button" data-act="row-del">Remove</button></div>`;
    },
    rate: (r = {}) => `<div class="rowed" data-row="rate" style="grid-template-columns:2fr 1fr 1fr auto">${cell('Deliverable', `<input class="in sm" name="label" value="${val(r.label)}" placeholder="e.g. Instagram feed post">`)}${cell('Rate', `<input class="in sm" name="amount" type="number" min="0" step="0.01" value="${val(r.amount)}">`)}${cell('Per (optional)', `<input class="in sm" name="unit" value="${val(r.unit)}" placeholder="e.g. hour">`)}<button class="lk mute" type="button" data-act="row-del">Remove</button></div>`,
    affiliate: (a = {}) => `<div class="rowed" data-row="affiliate" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${cell('Program / brand', `<input class="in sm" name="program" value="${val(a.program)}">`)}${cell('Tracking link', `<input class="in sm" name="link" value="${val(a.link)}">`)}${cell('Code / ID', `<input class="in sm" name="code" value="${val(a.code)}">`)}${cell('Referrals', `<input class="in sm" name="referrals" type="number" min="0" value="${val(a.referrals)}">`)}${cell('Conversions', `<input class="in sm" name="conversions" type="number" min="0" value="${val(a.conversions)}">`)}${cell('Payout terms', `<input class="in sm" name="payout" value="${val(a.payout)}" placeholder="e.g. 10% per sale, net 30">`)}${cell('Payment', `<select class="sel sm" name="payStatus">${[['none', 'Not set'], ['pending', 'Pending'], ['paid', 'Paid']].map(([k, l]) => `<option value="${k}"${(a.payStatus || 'none') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}${cell('Payment note', `<input class="in sm" name="payNote" value="${val(a.payNote)}" placeholder="e.g. Due Dec 31">`)}<button class="lk mute" type="button" data-act="row-del">Remove</button></div>`,
    partner: (p = {}) => `<div class="rowed" data-row="partner" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${cell('Brand', `<input class="in sm" name="brand" value="${val(p.brand)}">`)}${cell('Campaign', `<input class="in sm" name="campaign" value="${val(p.campaign)}">`)}${cell('Type', `<input class="in sm" name="type" value="${val(p.type)}" placeholder="e.g. UGC">`)}${cell('Status', `<select class="sel sm" name="status">${[['past', 'Past'], ['current', 'Current'], ['upcoming', 'Upcoming']].map(([k, l]) => `<option value="${k}"${(p.status || 'past') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}${cell('When', `<input class="in sm" name="period" value="${val(p.period)}" placeholder="e.g. Nov 2026">`)}${cell('Exclusivity', `<input class="in sm" name="exclusivity" value="${val(p.exclusivity)}" placeholder="e.g. No other gyms until March">`)}${cell('Result / notes', `<input class="in sm" name="result" value="${val(p.result)}">`)}<button class="lk mute" type="button" data-act="row-del">Remove</button></div>`,
    aud: (kind, r = {}) => `<div class="rowed" data-row="aud-${kind}" style="grid-template-columns:2fr 1fr auto;padding:6px 0"><input class="in sm" name="label" value="${val(r.label)}" placeholder="${kind === 'age' ? 'e.g. 18–24' : kind === 'locations' ? 'e.g. Montréal' : 'e.g. Women'}" aria-label="Label"><input class="in sm" name="pct" type="number" min="0" max="100" value="${val(r.pct)}" placeholder="%" aria-label="Percent"><button class="ib" type="button" data-act="row-del" aria-label="Remove">${NW.icon('x', 14)}</button></div>`,
  };
  NW.acts['row-add'] = (b) => {
    const k = b.dataset.kind, box = $(`[data-rows="${k}"]`);
    const sub = k.startsWith('aud-') ? ROW.aud(k.slice(4)) : ROW[k]();
    box.insertAdjacentHTML('beforeend', sub);
    const last = box.lastElementChild; const f = $('input:not([type=hidden]),select', last); if (f) f.focus();
  };
  NW.acts['row-del'] = (b) => b.closest('.rowed').remove();

  /* ---------- add a new category / tag on the fly ---------- */
  NW.promptText = (title, label) => new Promise((resolve) => {
    const prev = NW.$('#modal').innerHTML;
    NW.modal(`<h2>${esc(title)}</h2><form id="promptForm"><label class="fld"><span class="l">${esc(label)}</span><input class="in" id="promptIn" maxlength="40" autocomplete="off"></label><div class="foot"><button class="bt" type="button" data-act="prompt-no">Cancel</button><button class="bt r" type="submit">Add</button></div></form>`);
    const m = $('#modal'), f = $('#promptForm');
    const done = (v) => { f.removeEventListener('submit', onSubmit); m.removeEventListener('click', onClick, true); NW.closeModal(); resolve(v); };
    const onSubmit = (e) => { e.preventDefault(); e.stopPropagation(); done($('#promptIn').value.trim()); };
    const onClick = (e) => { if (e.target.closest('[data-act="prompt-no"]')) { e.stopPropagation(); done(''); } };
    f.addEventListener('submit', onSubmit); m.addEventListener('click', onClick, true);
  });
  NW.acts['opt-add'] = async (b) => {
    const kind = b.dataset.kind, name = b.dataset.name;
    const what = { niche: 'niche', campaign: 'campaign type', language: 'language', tag: 'tag', industry: 'industry' }[kind];
    const v = await NW.promptText(`Add a ${what}`, `Name of the new ${what}`);
    if (!v) return;
    try {
      NW.opt = Object.assign(NW.opt, await NW.api('/options', { method: 'POST', body: { kind, name: v } }));
      if (kind === 'industry') {
        const rows = $('[data-rows="industry"]');
        if (rows && !$$('[data-ind]', rows).some((x) => x.dataset.ind.toLowerCase() === v.toLowerCase())) rows.insertAdjacentHTML('beforeend', `<div class="ind"><span>${esc(v)}</span>${seg(v, 'y')}</div>`);
        return;
      }
      const group = $(`[data-chips="${name}"]`);
      const ex = $$('input', group).find((i) => i.value.toLowerCase() === v.toLowerCase());
      if (ex) { ex.checked = true; ex.closest('.chip').classList.add('on'); } else b.insertAdjacentHTML('beforebegin', `<label class="chip on"><input type="checkbox" name="${name}" value="${esc(v)}" data-change="chip-toggle" checked>${esc(v)}</label>`);
    } catch (e) { NW.toast(e.message, true); }
  };

  /* ---------- the form ---------- */
  const rowsOf = (kind, list, fallback) => `<div data-rows="${kind}">${(list && list.length ? list : fallback).map((r) => ROW[kind](r)).join('')}</div>`;
  const addBtn = (kind, label) => `<button class="lk" type="button" data-act="row-add" data-kind="${kind}" style="margin-top:6px">${NW.icon('plus', 14)} ${label}</button>`;
  const typeChips = (types) => `<div class="chips" data-chips="types">${['creator', 'ambassador', 'affiliate'].map((t) => `<label class="chip${types.includes(t) ? ' on' : ''}"><input type="checkbox" name="types" value="${t}" data-change="chip-toggle"${types.includes(t) ? ' checked' : ''}>${NW.TYPE[t]}</label>`).join('')}</div>`;

  F.render = (p) => {
    p = p || { types: ['creator'], languages: [], niches: [], tags: [], campaignTypes: [], industries: {}, accounts: [], partnerships: [], rates: [], affiliate: [], audience: {}, availability: 'available', currency: 'CAD' };
    const o = NW.opt, loc = o.locations, out = [];
    if (edit('basics')) {
      const dl = (id, list) => `<datalist id="${id}">${list.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
      out.push(sec('basics', 'The basics', `
        <div class="stack" style="gap:18px">
          <div class="fg w2">${lbl('Full name <span class="mu">(required)</span>', inp('name', p.name, ' maxlength="140" autocomplete="off" required'))}<div class="fld"><span class="l">Network <span class="mu">(pick all that apply)</span></span>${typeChips(p.types)}</div></div>
          <div class="fg">${lbl('Country', inp('country', p.country, ' list="dl-country" autocomplete="off"'))}${lbl('Province / state', inp('province', p.province, ' list="dl-province" autocomplete="off"'))}${lbl('City', inp('city', p.city, ' list="dl-city" autocomplete="off"'))}${lbl('Campus / school', inp('university', p.university, ' list="dl-campus" autocomplete="off"'))}</div>
          ${dl('dl-country', loc.countries)}${dl('dl-province', loc.provinces)}${dl('dl-city', loc.cities)}${dl('dl-campus', loc.campuses)}
          <div class="fg">${lbl('Age range', inp('ageRange', p.ageRange, ' placeholder="e.g. 22–25"'))}${lbl('Eligible as an adult', `<select class="sel" name="adult"><option value="">Not checked</option><option value="1"${p.adult === 1 ? ' selected' : ''}>Yes, 18 or older</option><option value="0"${p.adult === 0 ? ' selected' : ''}>No</option></select>`)}${lbl('Availability', `<select class="sel" name="availability">${['available', 'limited', 'unavailable'].map((a) => `<option value="${a}"${p.availability === a ? ' selected' : ''}>${NW.AVAIL[a]}</option>`).join('')}</select>`)}${lbl('Availability note', inp('availabilityNote', p.availabilityNote, ' placeholder="e.g. Booked Jan 12–19" maxlength="200"'))}</div>
          <div class="fld"><span class="l">Languages</span>${chipGroup('languages', 'language', o.language, p.languages)}</div>
          <div class="fld"><span class="l">Content niche</span>${chipGroup('niches', 'niche', o.niche, p.niches)}</div>
          <div class="fld"><span class="l">Campaign types they take on</span>${chipGroup('campaignTypes', 'campaign', o.campaign, p.campaignTypes)}</div>
          <div class="fld"><span class="l">Tags</span>${chipGroup('tags', 'tag', o.tag, p.tags)}<span class="hint">Use tags for anything that doesn't fit elsewhere, like "repeat partner" or "bilingual".</span></div>
          ${lbl('Where they can work', `<textarea class="in" name="workArea" maxlength="300" rows="2" placeholder="e.g. In person in Montréal and Québec City. Remote anywhere.">${val(p.workArea)}</textarea>`)}
        </div>`));
      out.push(sec('basics', 'Industry preferences', `<p class="mu" style="margin-top:0">For each industry choose Yes, Case by case or No. Leave it blank if you don't know yet. Press the same choice again to clear it.</p>
        <div data-rows="industry">${o.industry.map((n) => `<div class="ind"><span>${esc(n)}</span>${seg(n, (p.industries || {})[n])}</div>`).join('')}</div>
        <button class="lk" type="button" data-act="opt-add" data-kind="industry" style="margin-top:8px">${NW.icon('plus', 14)} Add an industry</button>
        <div class="stack" style="gap:6px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)"><label class="chk"><input type="checkbox" name="restrictedAge"${p.restrictedAge === 1 ? ' checked' : ''}><span>Meets the age requirement for restricted industries (casinos, betting, alcohol)</span></label><label class="chk"><input type="checkbox" name="restrictedLocation"${p.restrictedLocation === 1 ? ' checked' : ''}><span>Based where restricted-industry work is allowed</span></label></div>`));
      out.push(sec('basics', 'Social accounts' + (edit('performance') ? ' &amp; performance' : ''), `${rowsOf('account', p.accounts, [{}])}${addBtn('account', 'Add platform')}<p class="mu" style="margin:10px 0 0;font-size:12.5px">Numbers are entered by the team for now and stamped with the date they were checked.</p>`));
    }
    if (edit('performance')) {
      const a = p.audience || {};
      const audBox = (kind, title, list) => `<div><span class="lb">${title}</span><div data-rows="aud-${kind}">${(list && list.length ? list : [{}]).map((r) => ROW.aud(kind, r)).join('')}</div>${addBtn('aud-' + kind, 'Add row')}</div>`;
      out.push(sec('performance', 'Audience insights', `<div class="fg">${audBox('age', 'Age', a.age)}${audBox('locations', 'Top locations', a.locations)}${audBox('gender', 'Gender split', a.gender)}</div>
        <div class="fg w2" style="margin-top:14px">${lbl('Where this came from', `<input class="in" name="audSource" value="${val(a.source)}" placeholder="e.g. Instagram Insights">`)}${lbl('As of', `<input class="in" type="date" name="audAsOf" value="${val(a.asOf)}">`)}</div>
        <p class="mu" style="margin:10px 0 0;font-size:12.5px">This is the follower audience, not the person's own demographics.</p>`));
      out.push(sec('performance', 'Partnerships &amp; past campaigns', `${rowsOf('partner', p.partnerships, [])}${addBtn('partner', 'Log a campaign')}`));
    }
    if (edit('contact')) out.push(sec('contact', 'Contact', `<div class="fg">${lbl('Email', inp('email', p.email, ' type="email" autocomplete="off" maxlength="160"'))}${lbl('Phone', inp('phone', p.phone, ' type="tel" autocomplete="off" maxlength="40"'))}${lbl('Preferred contact method', inp('contactPref', p.contactPref, ' placeholder="e.g. Email, then Instagram DM" maxlength="160"'))}</div>`, 'Limited to some roles'));
    if (edit('rates')) out.push(sec('rates', 'Rates', `<div class="fg" style="max-width:260px;margin-bottom:8px">${lbl('Currency', `<select class="sel" name="currency">${['CAD', 'USD', 'EUR', 'GBP'].map((c) => `<option${(p.currency || 'CAD') === c ? ' selected' : ''}>${c}</option>`).join('')}</select>`)}</div>${rowsOf('rate', p.rates, [])}${addBtn('rate', 'Add a rate')}`, 'Limited to some roles'));
    if (edit('affiliate')) out.push(sec('affiliate', 'Affiliate programs &amp; payouts', `${rowsOf('affiliate', p.affiliate, [])}${addBtn('affiliate', 'Add a program')}`, 'Limited to some roles'));
    if (edit('demographics')) out.push(sec('demographics', 'Private demographics', `<p class="mu" style="margin-top:0">Only add these if the person chose to share them. They stay private, are never exported and are never used to filter or exclude anyone.</p><div class="fg w2">${lbl('Gender <span class="mu">(optional)</span>', inp('gender', p.gender, ' maxlength="80" autocomplete="off"'))}${lbl('Ethnicity <span class="mu">(optional)</span>', inp('ethnicity', p.ethnicity, ' maxlength="80" autocomplete="off"'))}</div>`, 'Private'));
    return out.join('');
  };

  /* ---------- reading the form back ---------- */
  const text = (root, name) => { const e = $(`[name="${name}"]`, root); return e ? e.value.trim() : ''; };
  const numOrNull = (v) => (v === '' || v == null ? null : Number(v));
  const rowsData = (root, kind, fields) => $$(`[data-row="${kind}"]`, root).map((r) => {
    const o = {};
    fields.forEach((f) => { const e = $(`[name="${f}"]`, r); if (e) o[f] = e.value.trim(); });
    return o;
  });
  F.read = (root) => {
    const body = {};
    const has = (g) => !!$(`[data-group="${g}"]`, root);
    const checked = (name) => $$(`input[name="${name}"]:checked`, root).map((i) => i.value);
    if (has('basics')) {
      Object.assign(body, {
        name: text(root, 'name'), types: checked('types'), country: text(root, 'country'), province: text(root, 'province'), city: text(root, 'city'), university: text(root, 'university'),
        ageRange: text(root, 'ageRange'), adult: text(root, 'adult') === '' ? null : text(root, 'adult') === '1', availability: text(root, 'availability'), availabilityNote: text(root, 'availabilityNote'),
        languages: checked('languages'), niches: checked('niches'), campaignTypes: checked('campaignTypes'), tags: checked('tags'), workArea: text(root, 'workArea'),
        restrictedAge: $('[name="restrictedAge"]', root).checked, restrictedLocation: $('[name="restrictedLocation"]', root).checked,
      });
      const ind = {};
      $$('[data-ind]', root).forEach((s) => { if (s.dataset.v) ind[s.dataset.ind] = s.dataset.v; });
      body.industries = ind;
      body.accounts = $$('[data-row="account"]', root).map((r) => {
        const g = (n) => { const e = $(`[name="${n}"]`, r); return e ? e.value.trim() : ''; };
        const a = { id: r.dataset.id ? Number(r.dataset.id) : undefined, platform: g('platform'), handle: g('handle'), followers: numOrNull(g('followers')), checkedAt: g('checkedAt') || null };
        if ($('[name="avgViews"]', r)) Object.assign(a, { avgViews: numOrNull(g('avgViews')), reach: numOrNull(g('reach')), engRate: numOrNull(g('engRate')) });
        return a;
      });
    }
    if (has('performance')) {
      const aud = (k) => $$(`[data-row="aud-${k}"]`, root).map((r) => ({ label: $('[name="label"]', r).value.trim(), pct: numOrNull($('[name="pct"]', r).value) })).filter((x) => x.label);
      body.audience = { age: aud('age'), locations: aud('locations'), gender: aud('gender'), source: text(root, 'audSource'), asOf: text(root, 'audAsOf') };
      body.partnerships = rowsData(root, 'partner', ['brand', 'campaign', 'type', 'status', 'period', 'exclusivity', 'result']);
    }
    if (has('contact')) Object.assign(body, { email: text(root, 'email'), phone: text(root, 'phone'), contactPref: text(root, 'contactPref') });
    if (has('rates')) { body.currency = text(root, 'currency'); body.rates = rowsData(root, 'rate', ['label', 'amount', 'unit']).map((r) => ({ ...r, amount: numOrNull(r.amount) })); }
    if (has('affiliate')) body.affiliate = rowsData(root, 'affiliate', ['program', 'link', 'code', 'referrals', 'conversions', 'payout', 'payStatus', 'payNote']).map((r) => ({ ...r, referrals: numOrNull(r.referrals), conversions: numOrNull(r.conversions) }));
    if (has('demographics')) Object.assign(body, { gender: text(root, 'gender'), ethnicity: text(root, 'ethnicity') });
    return body;
  };
})();
