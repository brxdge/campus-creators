/* Network: team access (admins only). Who can open the Network, and what each role can see, edit and export. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  let data = null;
  const ACTION = { add: 'added', delete: 'deleted', export: 'exported', import: 'imported', 'import-undo': 'undid an import:', shortlist: 'shortlist:', access: 'access:' };   // edits, notes, merges and list changes already read as a sentence

  NW.views.access = async () => {
    const [acc, lg] = await Promise.all([NW.api('/access'), NW.api('/log?limit=30')]);
    data = acc;
    const roles = acc.roles, nonAdmin = roles.filter((r) => r !== 'admin');
    const lvls = (g) => (g === 'demographics' ? ['none', 'view', 'edit'] : g === 'basics' ? ['view', 'view_export', 'edit', 'edit_export'] : acc.levels);
    return `<div class="ph"><div><h1>Team access</h1><p>The Network is hidden from everyone until you give their login a role. Admins always have full access.</p></div></div>
    <div class="grid2">
    <section class="cd"><h2 class="hd">Team members</h2>
      <div class="tw"><table class="mx narrow"><thead><tr><th>Login</th><th>Network role</th></tr></thead><tbody>
        <tr><td><b>Admin passcode</b><small>Signing in with the admin passcode</small></td><td><span class="cp red">Admin</span> <span class="mu">always</span></td></tr>
        ${acc.staff.map((s) => `<tr><td><b>${esc(s.username)}</b>${s.updatedBy ? `<small>Set by ${esc(s.updatedBy)}, ${esc(NW.ago(s.updatedAt))}</small>` : ''}</td><td><select class="sel sm" data-change="acc-role" data-u="${esc(s.username)}" aria-label="Network role for ${esc(s.username)}" style="min-width:160px"><option value="">No access</option>${roles.map((r) => `<option value="${r}"${s.role === r ? ' selected' : ''}>${esc(acc.roleLabels[r])}</option>`).join('')}</select></td></tr>`).join('')}
        ${acc.staff.length ? '' : '<tr><td colspan="2" class="mu">No other staff logins yet. Add them in the workspace under Team.</td></tr>'}
      </tbody></table></div></section>
    <section class="cd"><h2 class="hd">Always true</h2><div class="stack" style="gap:12px">
      ${['Gender and ethnicity are optional and private. They are never exported, never used to filter and never used to exclude anyone.', 'Staff without a role here can\'t see that the Network exists.', 'Only admins can delete people, change roles or undo someone else\'s import.', 'Every export, import and permission change is written to the activity log below.'].map((t) => `<div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:12px"><span style="color:var(--teal);margin-top:2px">${NW.icon('check', 16)}</span><span>${t}</span></div>`).join('')}</div></section></div>
    <section class="cd"><h2 class="hd">What each role can do <small>Changes apply to everyone with that role</small></h2><div class="tw">
      <table class="mx" id="matrix"><thead><tr><th>Kind of information</th><th>Admin</th>${nonAdmin.map((r) => `<th>${esc(acc.roleLabels[r])}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(acc.groups).map(([g, info]) => `<tr><td><b>${esc(info.label)}</b><small>${esc(info.hint)}</small></td><td><span class="cp gray">${esc(NW.LEVEL[acc.perms.admin[g]])}</span></td>${nonAdmin.map((r) => `<td><select class="sel sm" data-r="${r}" data-g="${g}" aria-label="${esc(acc.roleLabels[r])}: ${esc(info.label)}" style="min-width:150px">${lvls(g).map((l) => `<option value="${l}"${acc.perms[r][g] === l ? ' selected' : ''}>${esc(NW.LEVEL[l])}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="acts" style="margin-top:16px"><button class="bt r" type="button" data-act="perm-save">Save permissions</button><button class="bt" type="button" data-act="perm-reset">Reset to the starting settings</button></div>
      <p class="mu" style="margin:12px 0 0;font-size:12.5px">Everyone with a role can at least see who is in the network. Private demographics can't be exported by anyone. "Edit" lets a role add and change that kind of information.</p></section>
    <section class="cd"><h2 class="hd">Recent activity</h2>${lg.log.length ? lg.log.map((l) => `<div class="logrow"><time>${esc(NW.date(l.at))} ${esc(new Date(l.at).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }))}</time><span><b>${esc(l.who)}</b> ${esc(ACTION[l.action] || '')} ${esc(l.detail ? (ACTION[l.action] ? l.detail : l.detail.charAt(0).toLowerCase() + l.detail.slice(1)) : l.action)}${l.personId ? ` <a href="#/person/${l.personId}" style="color:var(--redtxt)">open</a>` : ''}</span></div>`).join('') : '<p class="mu" style="margin:0">Nothing yet.</p>'}</section>`;
  };
  NW.on.change['acc-role'] = async (el) => {
    try { await NW.api('/access/' + encodeURIComponent(el.dataset.u), { method: 'PUT', body: { role: el.value || null } }); NW.toast(el.value ? 'Access saved.' : 'Access removed.'); }
    catch (e) { NW.toast(e.message, true); NW.render(); }
  };
  NW.acts['perm-save'] = (b) => NW.busy(b, 'Saving…', async () => {
    const perms = {};
    $$('#matrix select').forEach((s) => { (perms[s.dataset.r] = perms[s.dataset.r] || {})[s.dataset.g] = s.value; });
    await NW.api('/permissions', { method: 'PUT', body: { perms } });
    NW.toast('Permissions saved.');
  }).catch((e) => NW.toast(e.message, true));
  NW.acts['perm-reset'] = async () => {
    if (!(await NW.confirm('Reset permissions?', 'Manager, Coordinator and Viewer go back to the starting settings.', 'Reset'))) return;
    $$('#matrix select').forEach((s) => { const v = data.defaults[s.dataset.r][s.dataset.g]; if ([...s.options].some((o) => o.value === v)) s.value = v; });
    NW.acts['perm-save']($('[data-act="perm-save"]'));
  };
})();
