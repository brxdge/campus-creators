// Day / night switch shared by the Workspace, Portal and Join pages.
// Order: what the person chose last, then their device setting, then day.
(function () {
  var KEY = 'cc-theme';
  var root = document.documentElement;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function wantDark() {
    var s = saved();
    if (s === 'dark') return true;
    if (s === 'light') return false;
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function apply() {
    var dark = wantDark();
    root.classList.toggle('dark-mode', dark);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dark ? '#131315' : '#F6F4EE');
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', dark ? 'true' : 'false');
      b.setAttribute('title', dark ? 'Switch to day' : 'Switch to night');
      var t = b.querySelector('.thm-t'); if (t) t.textContent = dark ? 'Day mode' : 'Night mode';
      var i = b.querySelector('.thm-i'); if (i) i.textContent = dark ? '\u2600' : '\u263E';
    });
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) return;
    try { localStorage.setItem(KEY, wantDark() ? 'light' : 'dark'); } catch (err) {}
    apply();
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
})();
