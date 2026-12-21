/* Network: import a spreadsheet. Upload, match the columns, review what would happen, then import.
   Nothing is saved until the last step, and a finished import can be undone. */
(function () {
  'use strict';
  const NW = window.NW, { esc, $, $$ } = NW;
  const I = () => (NW.S.imp = NW.S.imp || { step: 1 });
  const STEPS = ['Upload', 'Match columns', 'Review and fix', 'Import'];
  const BULK_DEFAULT = { strong: 'merge', medium: 'keep', weak: 'keep', inFile: 'skip' };
  const GROUP_LABEL = (g) => (NW.me.groups[g] ? NW.me.groups[g].label : g);

  const steps = (n) => `<ol class="steps">${STEPS.map((s, i) => `<li class="${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}"><i>${i + 1 < n ? '✓' : i + 1}</i>${s}</li>`).join('')}</ol>`;
  const head = (n) => `<div class="ph"><div><h1>Import a spreadsheet</h1><p>Bring in an existing list. We'll match the columns, flag anyone who's already in the network, and show you everything before anything is saved.</p></div></div>${steps(n)}`;

  NW.views.import = async () => {
    const s = I();
    if (s.step === 2 && s.up) return step2();
    if (s.step === 3 && s.prev) return step3();
    if (s.step === 4 && s.result) return step4();
    s.step = 1;
    return step1();
  };

  /* ---------- 1. upload ---------- */
  async function step1() {
    let imports = [];
    try { imports = (await NW.api('/imports')).imports; } catch (e) { /* the list is a nicety */ }
    return `${head(1)}
    <section class="cd"><h2 class="hd">Choose a file</h2>
      <label class="drop" id="drop" tabindex="0">${NW.icon('up', 32)}<b>Drop a spreadsheet here, or click to choose one</b><span class="mu">Excel (.xlsx), CSV or TSV. Up to 12 MB and 20,000 rows.</span><input class="sr" id="impFile" type="file" accept=".xlsx,.csv,.tsv,.txt,text/csv" data-change="imp-file"></label>
      <p class="err" id="impErr" hidden style="margin-top:12px"></p>
      <div class="row" style="margin-top:14px"><button class="lk" type="button" data-act="imp-template">${NW.icon('dl', 14)} Download a template</button><span class="mu">The first row should be the column names. Any column layout works, you'll match them next.</span></div>
      <div class="bn info" style="margin-top:16px">${NW.icon('shield', 20)}<div><p style="margin:0">Gender and ethnicity columns are skipped unless you choose to bring them in, and they stay private. They're never used to filter or exclude anyone.</p></div></div></section>
    ${imports.length ? `<section class="cd flat"><h2 class="hd" style="padding:20px 24px 0">Recent imports</h2><div class="tw"><table class="t"><thead><tr><th>File</th><th>When</th><th>By</th><th class="r">Added</th><th class="r">Merged</th><th class="r">Skipped</th><th></th></tr></thead><tbody>${imports.map((i) => `<tr><td>${esc(i.filename)}</td><td>${esc(NW.date(i.at))}</td><td>${esc(i.who)}</td><td class="num">${i.created}</td><td class="num">${i.merged}</td><td class="num">${i.skipped}</td><td class="r">${i.undoneAt ? '<span class="mu">Undone</span>' : `<button class="lk" type="button" data-act="imp-undo" data-id="${i.id}">${NW.icon('undo', 14)} Undo</button>`}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  }
  NW.acts['imp-template'] = () => NW.download('/import/template', 'network-import-template.csv').catch((e) => NW.toast(e.message, true));
  NW.acts['imp-undo'] = async (b) => {
    if (!(await NW.confirm('Undo this import?', 'People it added will be removed, unless someone has edited them since. People it merged into keep what was filled in.', 'Undo import', true))) return;
    try { const r = await NW.api(`/import/${b.dataset.id}/undo`, { method: 'POST' }); NW.toast(`Removed ${r.removed} ${r.removed === 1 ? 'person' : 'people'}${r.kept ? `, kept ${r.kept} that were edited since` : ''}.`); NW.render(); } catch (e) { NW.toast(e.message, true); }
  };
  async function upload(file) {
    const err = $('#impErr'); if (err) err.hidden = true;
    if (file.size > 12 * 1024 * 1024) { err.textContent = 'That file is over 12 MB. Split it into smaller files.'; err.hidden = false; return; }
    const drop = $('#drop'); drop.innerHTML = '<span class="spin"></span><b>Reading ' + esc(file.name) + '…</b>';
    const fd = new FormData(); fd.append('file', file);
    try {
      const up = await NW.api('/import/parse', { method: 'POST', form: fd });
      Object.assign(I(), { step: 2, up, mapping: up.mapping.slice(), prev: null, decisions: {}, manual: new Set(), bulk: { ...BULK_DEFAULT }, fixes: {}, result: null });
      NW.render();
    } catch (e) { NW.render().then(() => { const e2 = $('#impErr'); if (e2) { e2.textContent = e.message; e2.hidden = false; } }); }
  }
  NW.on.change['imp-file'] = (el) => { if (el.files[0]) upload(el.files[0]); };
  ['dragover', 'dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
    const d = e.target.closest && e.target.closest('#drop'); if (!d) return;
    e.preventDefault(); d.classList.toggle('over', ev === 'dragover');
    if (ev === 'drop' && e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
  }));

  /* ---------- 2. match columns ---------- */
  function step2() {
    const s = I(), up = s.up;
    const groups = {};
    up.fields.forEach((f) => { (groups[f.group] = groups[f.group] || []).push(f); });
    const options = (cur) => `<option value="">Skip this column</option>` + Object.entries(groups).map(([g, fs]) => `<optgroup label="${esc(GROUP_LABEL(g))}">${fs.map((f) => `<option value="${esc(f.key)}"${cur === f.key ? ' selected' : ''}>${esc(f.label)}</option>`).join('')}</optgroup>`).join('');
    const hasName = s.mapping.some((k) => ['name', 'firstName', 'lastName'].includes(k));
    return `${head(2)}
    <div class="bn info">${NW.icon('file', 20)}<div><h3>${esc(up.filename)}</h3><p style="margin:0">${up.rowCount} ${up.rowCount === 1 ? 'row' : 'rows'}, ${up.headers.length} columns. We guessed the matches below. Change any that look wrong.</p></div></div>
    <section class="cd flat"><div style="padding:12px 18px;border-bottom:1px solid var(--line)" class="row mu"><b style="flex:1">Your column</b><b style="flex:1.2">Examples</b><b style="flex:1">Goes into</b></div>
      ${up.headers.map((h, i) => `<div class="mrow"><div><b>${esc(h)}</b></div><code>${esc(up.sample.map((r) => r[i]).filter(Boolean).slice(0, 2).join('  ·  ')) || '(empty)'}</code><select class="sel sm" data-change="imp-map" data-i="${i}" aria-label="Where ${esc(h)} goes">${options(s.mapping[i])}</select></div>`).join('')}</section>
    <p class="err" id="impErr" ${hasName ? 'hidden' : ''}>${hasName ? '' : 'Pick which column holds the person\'s name to continue.'}</p>
    <div class="acts"><button class="bt" type="button" data-act="imp-restart">Choose a different file</button><button class="bt r" type="button" data-act="imp-preview"${hasName ? '' : ' disabled'} id="impNext">Continue</button></div>`;
  }
  NW.on.change['imp-map'] = (el) => {
    const s = I(), i = Number(el.dataset.i), v = el.value;
    const multi = (s.up.fields.find((f) => f.key === v) || {}).multi;
    if (v && !multi) s.mapping.forEach((k, j) => { if (k === v && j !== i) { s.mapping[j] = ''; const o = $(`[data-i="${j}"]`); if (o) o.value = ''; } });
    s.mapping[i] = v;
    const ok = s.mapping.some((k) => ['name', 'firstName', 'lastName'].includes(k));
    $('#impNext').disabled = !ok; const e = $('#impErr'); e.hidden = ok; e.textContent = ok ? '' : 'Pick which column holds the person\'s name to continue.';
  };
  NW.acts['imp-restart'] = () => { NW.S.imp = { step: 1 }; NW.render(); };
  async function preview(btn) {
    const s = I();
    const run = async () => {
      s.prev = await NW.api('/import/preview', { method: 'POST', body: { uploadId: s.up.uploadId, mapping: s.mapping, fixes: s.fixes } });
      s.step = 3; NW.render();
    };
    try { await (btn ? NW.busy(btn, 'Checking…', run) : run()); }
    catch (e) { if (e.status === 410) { NW.S.imp = { step: 1 }; NW.toast(e.message, true); NW.render(); } else { const er = $('#impErr'); if (er) { er.textContent = e.message; er.hidden = false; } else NW.toast(e.message, true); } }
  }
  NW.acts['imp-preview'] = (b) => preview(b);

  /* ---------- 3. review ---------- */
  const top = (r) => r.matches.slice().sort((a, b) => ({ strong: 3, medium: 2, weak: 1 }[b.strength] - { strong: 3, medium: 2, weak: 1 }[a.strength]))[0];
  const effective = (r) => {
    const s = I();
    if (r.status === 'error') return 'skip';
    if (s.manual.has(r.row)) return s.decisions[r.row];
    const t = top(r);
    if (t.inFile) return s.bulk.inFile;
    return s.bulk[t.strength];
  };
  const decisionSeg = (r) => {
    const cur = effective(r), t = top(r);
    return `<div class="seg" role="group" aria-label="What to do with row ${r.row}">${(t.inFile ? [['keep', 'Keep both'], ['skip', 'Skip']] : [['merge', 'Merge'], ['keep', 'Keep both'], ['skip', 'Skip']]).map(([k, l]) => `<button type="button" data-act="imp-dec" data-row="${r.row}" data-v="${k}" class="${cur === k ? 'on' : ''}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;
  };
  const dupRow = (r) => {
    const t = top(r);
    return `<div class="rev"><div class="top"><div><b>Row ${r.row}: ${esc(r.name)}</b>${r.email ? ` <span class="mu">${esc(r.email)}</span>` : ''}</div>${decisionSeg(r)}</div>
      ${r.matches.slice(0, 3).map((m) => `<div class="mu" style="font-size:13px">${m.inFile ? `Matches row ${m.row} (${esc(m.name)}) in this file` : `Matches <a href="#/person/${m.id}" target="_blank" rel="noopener" style="color:var(--redtxt);font-weight:700">${esc(m.name)}</a>${m.location ? ' · ' + esc(m.location) : ''}`} <span class="cp ${m.strength === 'strong' ? 'red' : m.strength === 'medium' ? 'amber' : ''}" style="margin-left:6px">${esc(m.reasons.join(', '))}</span></div>`).join('')}
      ${r.warnings && r.warnings.length ? `<div class="mu" style="font-size:12.5px">${esc(r.warnings.join(' · '))}</div>` : ''}</div>`;
  };
  const errRow = (r) => {
    const fx = I().fixes[r.row] || {};
    return `<div class="rev"><div class="top"><b>Row ${r.row}${r.name ? ': ' + esc(r.name) : ''}</b><span class="cp red">${esc(r.problems.join(' · '))}</span></div>
      <div class="fg w2"><label class="fld"><span class="l">Name</span><input class="in sm" data-input="imp-fix" data-row="${r.row}" data-f="name" value="${esc(fx.name != null ? fx.name : r.name)}" placeholder="Add a name"></label><label class="fld"><span class="l">Email</span><input class="in sm" data-input="imp-fix" data-row="${r.row}" data-f="email" value="${esc(fx.email != null ? fx.email : r.email)}" placeholder="Leave blank to skip the email"></label></div></div>`;
  };
  function step3() {
    const s = I(), p = s.prev, c = p.counts;
    const dups = p.attention.filter((r) => r.status === 'duplicate'), errs = p.attention.filter((r) => r.status === 'error');
    const sel = (key, opts) => `<select class="sel sm" data-change="imp-bulk" data-k="${key}" style="min-width:150px" aria-label="${key}">${opts.map(([v, l]) => `<option value="${v}"${s.bulk[key] === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const willAdd = c.ready + p.possible.length + dups.filter((r) => ['keep'].includes(effective(r))).length;
    return `${head(3)}
    <div class="stat"><div><b>${c.total}</b><span>Rows in the file</span></div><div><b>${c.ready}</b><span>New people</span></div><div><b>${c.duplicates}</b><span>Already in the network</span></div><div><b>${c.possible}</b><span>Similar names</span></div><div><b>${c.errors}</b><span>Need a fix</span></div></div>
    ${errs.length ? `<section class="cd flat"><h2 class="hd" style="padding:20px 24px 0">Needs a fix <small>${errs.length} ${errs.length === 1 ? 'row' : 'rows'} will be skipped unless you fix them</small></h2>${errs.map(errRow).join('')}<div style="padding:14px 18px"><button class="bt sm r" type="button" data-act="imp-fixes">Apply fixes</button></div></section>` : ''}
    ${dups.length ? `<section class="cd flat"><h2 class="hd" style="padding:20px 24px 0">Already in the network <small>Decide what to do with each</small></h2>
      <div class="row" style="padding:0 24px 14px"><label class="fld"><span class="l">Same email or handle</span>${sel('strong', [['merge', 'Merge (fill blanks)'], ['keep', 'Keep both'], ['skip', 'Skip']])}</label><label class="fld"><span class="l">Same name only</span>${sel('medium', [['keep', 'Keep both'], ['merge', 'Merge (fill blanks)'], ['skip', 'Skip']])}</label><label class="fld"><span class="l">Repeated in this file</span>${sel('inFile', [['skip', 'Skip'], ['keep', 'Keep both']])}</label></div>
      ${dups.map(dupRow).join('')}${c.duplicates > dups.length ? `<p class="mu" style="padding:12px 18px;margin:0">Showing the first ${dups.length}. The rest follow the choices above.</p>` : ''}</section>` : ''}
    ${p.possible.length ? `<details class="cd"><summary style="cursor:pointer;font-weight:700">${c.possible} ${c.possible === 1 ? 'row has' : 'rows have'} a similar name to someone here (will be added as new people)</summary><div style="margin-top:12px">${p.possible.slice(0, 100).map((r) => `<div class="rev"><div class="top"><div><b>Row ${r.row}: ${esc(r.name)}</b></div>${decisionSeg(r)}</div>${r.matches.slice(0, 2).map((m) => `<div class="mu" style="font-size:13px">Similar to <a href="#/person/${m.id}" target="_blank" rel="noopener" style="color:var(--redtxt);font-weight:700">${esc(m.name)}</a> ${m.location ? '· ' + esc(m.location) : ''}</div>`).join('')}</div>`).join('')}</div></details>` : ''}
    ${p.ready.length ? `<details class="cd"><summary style="cursor:pointer;font-weight:700">Preview of new people (first ${p.ready.length})</summary><div style="margin-top:10px">${p.ready.map((r) => `<div class="note"><b>Row ${r.row}: ${esc(r.name)}</b> <span class="mu">${esc(r.email)}</span>${r.warnings.length ? `<br><span class="mu" style="font-size:12.5px">${esc(r.warnings.join(' · '))}</span>` : ''}</div>`).join('')}</div></details>` : ''}
    <div class="bn info">${NW.icon('shield', 20)}<div><p style="margin:0"><b>Merge</b> only fills in what's blank on the existing profile. Nothing already there is overwritten. You can undo the whole import afterwards.</p></div></div>
    <p class="err" id="impErr" hidden></p>
    <div class="acts"><button class="bt" type="button" data-act="imp-back">Back</button><button class="bt r" type="button" data-act="imp-commit">Import ${c.ready + dups.filter((r) => effective(r) !== 'skip').length + p.possible.filter((r) => effective(r) !== 'skip').length} people</button></div>`;
  }
  NW.on.change['imp-bulk'] = (el) => { I().bulk[el.dataset.k] = el.value; NW.render(); };
  NW.acts['imp-dec'] = (b) => {
    const s = I(), row = Number(b.dataset.row);
    s.manual.add(row); s.decisions[row] = b.dataset.v;
    const g = b.closest('.seg'); $$('button', g).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    const n = (s.prev.counts.ready) + s.prev.attention.filter((r) => r.status === 'duplicate' && effective(r) !== 'skip').length + s.prev.possible.filter((r) => effective(r) !== 'skip').length;
    $('[data-act="imp-commit"]').textContent = `Import ${n} people`;
  };
  NW.on.input['imp-fix'] = (el) => { const s = I(), r = el.dataset.row; (s.fixes[r] = s.fixes[r] || {})[el.dataset.f] = el.value; };
  NW.acts['imp-fixes'] = (b) => preview(b);
  NW.acts['imp-back'] = () => { I().step = 2; NW.render(); };
  NW.acts['imp-commit'] = async (b) => {
    const s = I();
    const decisions = {};
    [...s.prev.attention, ...s.prev.possible].forEach((r) => { if (r.status !== 'error') { const d = effective(r); decisions[r.row] = d; } });
    try {
      s.result = await NW.busy(b, 'Importing…', () => NW.api('/import/commit', { method: 'POST', body: { uploadId: s.up.uploadId, mapping: s.mapping, fixes: s.fixes, decisions, bulk: s.bulk } }));
      s.step = 4; NW.render();
    } catch (e) { const er = $('#impErr'); er.textContent = e.message; er.hidden = false; if (e.status === 410) NW.S.imp = { step: 1 }; }
  };

  /* ---------- 4. done ---------- */
  function step4() {
    const r = I().result;
    return `${head(4)}
    <div class="bn ok">${NW.icon('ok', 22)}<div><h3>Import finished</h3><p style="margin:0">${esc(r.filename)}</p></div></div>
    <div class="stat"><div><b>${r.created}</b><span>People added</span></div><div><b>${r.merged}</b><span>Profiles filled in</span></div><div><b>${r.skipped}</b><span>Rows skipped</span></div>${r.possibleAdded ? `<div><b>${r.possibleAdded}</b><span>Added with a similar name</span></div>` : ''}</div>
    ${r.possibleAdded ? `<p class="mu">Some people were added even though someone with a similar name exists. Search the directory if you want to double-check them.</p>` : ''}
    <div class="acts"><a class="bt r" href="#/directory">View the directory</a><button class="bt" type="button" data-act="imp-restart">Import another file</button><button class="bt danger" type="button" data-act="imp-undo-now" data-id="${r.importId}">${NW.icon('undo')} Undo this import</button></div>`;
  }
  NW.acts['imp-undo-now'] = async (b) => {
    if (!(await NW.confirm('Undo this import?', 'People it added will be removed. Profiles it merged into keep what was filled in.', 'Undo import', true))) return;
    try { const r = await NW.api(`/import/${b.dataset.id}/undo`, { method: 'POST' }); NW.toast(`Removed ${r.removed} ${r.removed === 1 ? 'person' : 'people'}.`); NW.S.imp = { step: 1 }; location.hash = '#/directory'; } catch (e) { NW.toast(e.message, true); }
  };
})();
