/* Network: campaign shortlists. Pick people for a brand's campaign, track who's confirmed, export the list. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  let cur = null, timer = null;
  const STATUS_CP = { draft: '', sent: 'teal', closed: 'gray' };
  const STATUS_LABEL = { draft: 'Draft', sent: 'Sent to brand', closed: 'Closed' };

  NW.views.shortlists = async ({ a }) => {
    if (a) return detail(Number(a));
    const { shortlists } = await NW.api('/shortlists');
    return `<div class="ph"><div><h1>Shortlists</h1><p>Lists of people for a brand's campaign. Track who has said yes, then export the list for the brand.</p></div>
      <div class="acts">${NW.me.can.shortlists ? `<button class="bt r" type="button" data-act="sl-new">${NW.icon('plus')} New shortlist</button>` : ''}</div></div>
      <div class="cd flat"><div class="tw">${shortlists.length ? `<table class="t"><thead><tr><th>Shortlist</th><th>Brand</th><th>Campaign type</th><th class="r">People</th><th class="r">Confirmed</th><th>Status</th><th>Updated</th></tr></thead><tbody>${shortlists.map((s) => `<tr class="link" data-act="sl-open" data-id="${s.id}"><td><a class="nm" href="#/shortlists/${s.id}">${esc(s.name)}</a></td><td>${esc(s.brand) || '<span class="mu">–</span>'}</td><td>${esc(s.campaignType) || '<span class="mu">–</span>'}</td><td class="num">${s.count}</td><td class="num">${s.confirmed}</td><td><span class="cp ${STATUS_CP[s.status]}">${STATUS_LABEL[s.status] || s.status}</span></td><td>${NW.ago(s.updatedAt)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>No shortlists yet</b>Select people in the directory and choose "Add to shortlist", or start an empty one here.</div>`}</div></div>`;
  };
  NW.acts['sl-open'] = (el, e) => { if (e.target.closest('a')) return; location.hash = '#/shortlists/' + el.dataset.id; };
  NW.acts['sl-new'] = () => {
    NW.modal(`<h2>New shortlist</h2><form data-submit="sl-create"><div class="stack" style="gap:16px"><label class="fld"><span class="l">Name</span><input class="in" name="name" maxlength="120" placeholder="e.g. Volt Water: winter fitness push" required></label>
      <div class="fg w2"><label class="fld"><span class="l">Brand</span><input class="in" name="brand" maxlength="120"></label><label class="fld"><span class="l">Campaign type</span><input class="in" name="campaignType" list="dl-sl-type" maxlength="60" placeholder="e.g. UGC"></label></div><datalist id="dl-sl-type">${NW.opt.campaign.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <p class="err" id="slErr" hidden></p></div><div class="foot"><button class="bt" type="button" data-act="modal-close">Cancel</button><button class="bt r" type="submit">Create</button></div></form>`);
  };
  NW.on.submit['sl-create'] = async (f) => {
    try {
      const r = await NW.api('/shortlists', { method: 'POST', body: { name: f.elements.name.value, brand: f.elements.brand.value, campaignType: f.elements.campaignType.value } });
      NW.closeModal(); location.hash = '#/shortlists/' + r.id;
    } catch (e) { const el = $('#slErr'); el.textContent = e.message; el.hidden = false; }
  };

  async function detail(id) {
    cur = await NW.api('/shortlists/' + id);
    const s = cur.shortlist, people = cur.people, canEdit = NW.me.can.shortlists;
    const counts = Object.fromEntries(cur.statuses.map((k) => [k, people.filter((p) => p.shortlistStatus === k).length]));
    const rateCol = NW.me.perms.rates !== 'none';
    return `<button class="back" type="button" data-act="sl-back">${NW.icon('back')} Back to shortlists</button>
    <div class="ph"><div><h1>${esc(s.name)}</h1><p>${[s.brand, s.campaignType].filter(Boolean).map(esc).join(' · ') || 'Add a brand and campaign type so the team knows what this is for.'}</p></div>
      <div class="acts">${NW.me.can.exportGroups.length ? `<button class="bt" type="button" data-act="sl-export">${NW.icon('dl')} Export CSV</button>` : ''}${canEdit ? `<button class="bt" type="button" data-act="sl-edit">Edit details</button>` : ''}</div></div>
    <div class="stat"><div><b>${people.length}</b><span>On the list</span></div>${cur.statuses.map((k) => `<div><b data-count="${k}">${counts[k]}</b><span>${NW.SHORT[k]}</span></div>`).join('')}</div>
    ${canEdit ? `<div class="cd" id="slAdd"><div class="search" style="max-width:480px">${NW.icon('search', 18)}<input class="in" id="slFind" type="search" placeholder="Add someone: search by name or handle" data-input="sl-find" autocomplete="off" aria-label="Search people to add"></div><div id="slFound"></div></div>` : ''}
    <div class="cd flat"><div class="tw">${people.length ? `<table class="t pl"><thead><tr><th>Person</th><th>Network</th><th class="r">Followers</th>${rateCol ? '<th class="r">Starting rate</th>' : ''}<th>Status</th><th>Note</th><th></th></tr></thead><tbody>${people.map((p) => `<tr>
      <td><a class="pn" href="#/person/${p.id}">${NW.avatar(p.name)}<div><b class="nm">${esc(p.name)}</b><span>${esc((p.accounts.find((a) => a.handle) || {}).handle || '')}${p.availability !== 'available' ? ' · ' + NW.AVAIL[p.availability] : ''}</span></div></a></td>
      <td>${p.types.map((t) => NW.TYPE[t]).join(', ')}</td><td class="num">${NW.num(p.totalFollowers || null)}</td>${rateCol ? `<td class="num">${p.startingRate != null ? NW.money(p.startingRate, p.currency) : '–'}</td>` : ''}
      <td>${canEdit ? `<select class="sel sm" data-change="sl-status" data-pid="${p.id}" aria-label="Status for ${esc(p.name)}" style="min-width:130px">${cur.statuses.map((k) => `<option value="${k}"${p.shortlistStatus === k ? ' selected' : ''}>${NW.SHORT[k]}</option>`).join('')}</select>` : NW.SHORT[p.shortlistStatus]}</td>
      <td>${canEdit ? `<input class="in sm" data-change="sl-note" data-pid="${p.id}" value="${esc(p.shortlistNote)}" maxlength="300" placeholder="Add a note" aria-label="Note for ${esc(p.name)}" style="min-width:160px">` : esc(p.shortlistNote)}</td>
      <td>${canEdit ? `<button class="ib" type="button" data-act="sl-remove" data-pid="${p.id}" aria-label="Remove ${esc(p.name)}">${NW.icon('x', 16)}</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>Nobody on this list yet</b>Search above, or go to the directory, select people and choose "Add to shortlist".</div>`}</div></div>`;
  }
  NW.acts['sl-back'] = () => { location.hash = '#/shortlists'; };
  NW.acts['sl-export'] = () => NW.exportDialog({ shortlist: cur.shortlist.id, count: cur.people.length });
  NW.acts['sl-edit'] = () => {
    const s = cur.shortlist;
    NW.modal(`<h2>Shortlist details</h2><form data-submit="sl-save"><div class="stack" style="gap:16px"><label class="fld"><span class="l">Name</span><input class="in" name="name" maxlength="120" value="${esc(s.name)}" required></label>
      <div class="fg w2"><label class="fld"><span class="l">Brand</span><input class="in" name="brand" maxlength="120" value="${esc(s.brand)}"></label><label class="fld"><span class="l">Campaign type</span><input class="in" name="campaignType" maxlength="60" value="${esc(s.campaignType)}"></label></div>
      <label class="fld"><span class="l">Status</span><select class="sel" name="status">${Object.entries(STATUS_LABEL).map(([k, l]) => `<option value="${k}"${s.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label><p class="err" id="slErr" hidden></p></div>
      <div class="foot"><button class="bt danger" type="button" data-act="sl-delete">Delete shortlist</button><button class="bt" type="button" data-act="modal-close">Cancel</button><button class="bt r" type="submit">Save</button></div></form>`);
  };
  NW.on.submit['sl-save'] = async (f) => {
    try { await NW.api('/shortlists/' + cur.shortlist.id, { method: 'PATCH', body: { name: f.elements.name.value, brand: f.elements.brand.value, campaignType: f.elements.campaignType.value, status: f.elements.status.value } }); NW.closeModal(); NW.toast('Saved.'); NW.render(); }
    catch (e) { const el = $('#slErr'); el.textContent = e.message; el.hidden = false; }
  };
  NW.acts['sl-delete'] = async () => {
    if (!(await NW.confirm('Delete this shortlist?', 'The people stay in the network. Only the list is removed.', 'Delete shortlist', true))) return;
    try { await NW.api('/shortlists/' + cur.shortlist.id, { method: 'DELETE' }); NW.toast('Shortlist deleted.'); location.hash = '#/shortlists'; } catch (e) { NW.toast(e.message, true); }
  };
  NW.on.change['sl-status'] = async (el) => { try { await NW.api(`/shortlists/${cur.shortlist.id}/people/${el.dataset.pid}`, { method: 'PATCH', body: { status: el.value } });
    const p = cur.people.find((x) => x.id === Number(el.dataset.pid)); if (p) p.shortlistStatus = el.value;
    cur.statuses.forEach((k) => { const b = $(`[data-count="${k}"]`); if (b) b.textContent = cur.people.filter((x) => x.shortlistStatus === k).length; });
    NW.toast('Updated.'); } catch (e) { NW.toast(e.message, true); } };
  NW.on.change['sl-note'] = async (el) => { try { await NW.api(`/shortlists/${cur.shortlist.id}/people/${el.dataset.pid}`, { method: 'PATCH', body: { note: el.value } }); } catch (e) { NW.toast(e.message, true); } };
  NW.acts['sl-remove'] = async (b) => { try { await NW.api(`/shortlists/${cur.shortlist.id}/people/${b.dataset.pid}`, { method: 'DELETE' }); NW.render(); } catch (e) { NW.toast(e.message, true); } };
  NW.on.input['sl-find'] = (el) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = el.value.trim(), box = $('#slFound'); if (!box) return;
      if (!q) { box.innerHTML = ''; return; }
      try {
        const r = await NW.api('/people?' + NW.qs({ q, pageSize: 8 }));
        const on = new Set(cur.people.map((p) => p.id));
        box.innerHTML = r.people.length ? r.people.map((p) => `<div class="dup" style="margin-top:6px"><div class="pn sp">${NW.avatar(p.name)}<div><b>${esc(p.name)}</b><span>${esc([p.types.map((t) => NW.TYPE[t]).join(' + '), [p.city, p.province].filter(Boolean).join(', '), NW.num(p.totalFollowers || null) + ' followers'].filter(Boolean).join(' · '))}</span></div></div>${on.has(p.id) ? '<span class="mu">On the list</span>' : `<button class="bt sm" type="button" data-act="sl-add" data-pid="${p.id}">${NW.icon('plus', 14)} Add</button>`}</div>`).join('') : '<p class="mu" style="margin:10px 0 0">No one found.</p>';
      } catch (e) { box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    }, 250);
  };
  NW.acts['sl-add'] = async (b) => {
    try { await NW.api(`/shortlists/${cur.shortlist.id}/people`, { method: 'POST', body: { personIds: [Number(b.dataset.pid)] } }); NW.toast('Added.'); const q = $('#slFind').value; await NW.render(); const f = $('#slFind'); if (f) { f.value = q; f.dispatchEvent(new Event('input', { bubbles: true })); } }
    catch (e) { NW.toast(e.message, true); }
  };
})();
