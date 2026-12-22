/* =========================================================
   DAY / NIGHT THEME for the admin site and the Campaign Workspace.
   Same localStorage key + html.dark-mode class as the public site
   (script.js) and the report page, so one choice follows staff across
   every Campus Creators page. Order: saved choice -> system preference -> day.
   Any <button data-theme-toggle> flips it; its label and icon follow.
   ========================================================= */
(function () {
  'use strict';
  var KEY = 'cc-theme';
  var root = document.documentElement;

  function saved() { try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : null; } catch (e) { return null; } }
  function initial() {
    var s = saved();
    if (s) return s;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function paint(dark) {
    root.classList.toggle('dark-mode', dark);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? meta.getAttribute('data-dark') || '#0B0B0B' : meta.getAttribute('data-light') || '#F5F4F1');
    var btns = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.setAttribute('aria-pressed', dark ? 'true' : 'false');
      b.setAttribute('aria-label', dark ? 'Switch to day theme' : 'Switch to night theme');
      b.setAttribute('title', dark ? 'Switch to day theme' : 'Switch to night theme');
      var label = b.querySelector('[data-theme-label]');
      if (label) label.textContent = dark ? 'Day theme' : 'Night theme';
    }
  }

  paint(initial() === 'dark'); // runs from <head>, before first paint

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) return;
    var dark = !root.classList.contains('dark-mode');
    paint(dark);
    try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch (err) { /* storage blocked: applies for this visit only */ }
  });
  // keep several open tabs (admin + workspace) in step
  window.addEventListener('storage', function (e) { if (e.key === KEY) paint(initial() === 'dark'); });
  // wire label/aria once the buttons exist
  document.addEventListener('DOMContentLoaded', function () { paint(root.classList.contains('dark-mode')); });
  // follow the system when nothing has been chosen yet
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var follow = function () { if (!saved()) paint(mq.matches); };
    if (mq.addEventListener) mq.addEventListener('change', follow);
  }
})();
