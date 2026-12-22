// Admin sidebar: the Inbox / Creators / Brands page / Talents page groups fold
// up and open again. What's open is remembered in this browser. Until you've
// chosen, every group starts folded except the one holding the page you're on,
// and moving to a page inside a folded group opens that group. A folded group
// still shows the unread count of the links inside it, and a red dot when the
// page you're on is in there.
(function () {
  'use strict';
  var nav = document.getElementById('sideNav');
  if (!nav) return;
  var KEY = 'ccAdminSidebar';
  var sections = Array.prototype.slice.call(nav.querySelectorAll('.side-section'));
  if (!sections.length) return;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; }
  }
  function save() {
    try {
      var o = {};
      sections.forEach(function (s) { o[s.dataset.group] = s.classList.contains('is-collapsed') ? 0 : 1; });
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* private window or blocked storage: it just won't be remembered */ }
  }

  function setOpen(section, open) {
    section.classList.toggle('is-collapsed', !open);
    var btn = section.querySelector('.side-group');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    countFor(section);
  }

  // the unread total of the links inside a group, shown on its header while it's folded
  function countFor(section) {
    var pill = section.querySelector('.side-group-count');
    var folded = section.classList.contains('is-collapsed');
    var total = 0, plus = false;
    section.querySelectorAll('.badge').forEach(function (b) {
      if (b.hidden) return;
      var t = (b.textContent || '').trim();
      var n = parseInt(t, 10);
      if (n > 0) total += n;
      if (/\+/.test(t)) plus = true;
    });
    if (folded && total > 0) {
      pill.textContent = plus || total > 99 ? '99+' : String(total);
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }

  function markActive() {
    sections.forEach(function (s) {
      var has = !!s.querySelector('a.active');
      s.querySelector('.side-group').classList.toggle('has-active', has);
    });
  }

  // open the group that holds the page you're on
  function revealActive() {
    sections.forEach(function (s) {
      if (s.querySelector('a.active') && s.classList.contains('is-collapsed')) setOpen(s, true);
    });
  }

  // first paint without animating, so nothing visibly folds on load
  nav.classList.add('no-anim');
  var saved = load();
  sections.forEach(function (s) {
    var v = saved ? saved[s.dataset.group] : undefined;
    setOpen(s, v === 1);                        // nothing chosen yet: folded
  });
  markActive();
  revealActive();
  window.requestAnimationFrame(function () {
    window.requestAnimationFrame(function () { nav.classList.remove('no-anim'); });
  });

  sections.forEach(function (s) {
    s.querySelector('.side-group').addEventListener('click', function () {
      setOpen(s, s.classList.contains('is-collapsed'));
      save();
    });
  });

  if ('MutationObserver' in window) {
    // admin.js marks the current link with .active; follow it
    var activeObs = new MutationObserver(function () { markActive(); revealActive(); });
    nav.querySelectorAll('a[data-view]').forEach(function (a) {
      activeObs.observe(a, { attributes: true, attributeFilter: ['class'] });
    });
    // the unread badges are filled in later by admin.js / admin-discovered.js
    var badgeObs = new MutationObserver(function () { sections.forEach(countFor); });
    nav.querySelectorAll('.badge').forEach(function (b) {
      badgeObs.observe(b, { attributes: true, attributeFilter: ['hidden'], childList: true, characterData: true, subtree: true });
    });
  }
  window.addEventListener('hashchange', function () { window.setTimeout(function () { markActive(); revealActive(); }, 0); });
  sections.forEach(countFor);
})();

// The sidebar as a strip of icons, to give the page more room: the button in the
// top bar, or the [ key. Same storage key as the workspace (ws/staff.js), so one
// choice covers both. On a phone the sidebar slides in from the menu button
// instead (admin.js opens it), so folding doesn't apply there.
(function () {
  'use strict';
  var root = document.documentElement;
  var app = document.getElementById('app');
  var fold = document.getElementById('sideFold');
  var menu = document.getElementById('sideToggle');
  var nav = document.getElementById('sideNav');
  if (!app || !fold || !menu) return;
  var KEY = 'cc-staff-side', OLD = 'ccAdminSideHidden';   // OLD: the earlier "hide the menu" choice

  function paint(min) {
    root.classList.toggle('side-min', min);
    var label = min ? 'Show sidebar labels' : 'Collapse sidebar';
    fold.setAttribute('aria-expanded', String(!min));
    fold.setAttribute('aria-label', label);
    fold.title = label + '  [';
  }
  var min = false;
  try {
    var v = localStorage.getItem(KEY);
    min = v === null ? localStorage.getItem(OLD) === '1' : v === '1';
  } catch (e) { /* storage blocked: start open */ }
  paint(min);

  function toggle() {
    min = !root.classList.contains('side-min');
    paint(min);
    try { localStorage.setItem(KEY, min ? '1' : ''); } catch (e) { /* this visit only */ }
  }
  fold.addEventListener('click', toggle);

  menu.addEventListener('click', function () {
    var a = app.classList.contains('side-open') && (nav.querySelector('a.active') || nav.querySelector('a'));
    if (a) a.focus();
  });
  // choosing the page you're already on should still put the menu away
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) app.classList.remove('side-open'); });

  // shortcuts: / or Ctrl/Cmd+K goes to the page's search box, [ folds the sidebar
  document.addEventListener('keydown', function (e) {
    if (app.hidden || e.altKey) return;
    if (e.key === 'Escape' && app.classList.contains('side-open')) { app.classList.remove('side-open'); menu.focus(); return; }
    if (document.querySelector('.tour-layer,.dc-modal,.dc-panel.open,.rp-overlay,.ask')) return;
    var mod = e.ctrlKey || e.metaKey;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') && e.target.type !== 'checkbox';
    if ((mod && e.key.toLowerCase() === 'k') || (!mod && !typing && e.key === '/')) {
      var q = document.querySelector('.inbox-search');
      if (q) { e.preventDefault(); q.focus(); q.select(); }
    } else if (!mod && !typing && e.key === '[') toggle();
  });
})();
