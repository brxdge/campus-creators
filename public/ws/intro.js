/* =========================================================
   Campus Creators WORKSPACE INTRO — runs the #bxIntro overlay (see intro.css).
   Loaded right after the overlay's markup, before the page's own
   script. The page calls:
     CcIntro.done()      when its content is ready (the intro fades
                          out once its animation has played)
     CcIntro.fail(msg)   if loading failed (keeps the logo, shows msg)
   A click or key press skips the rest of the animation once ready.
   ========================================================= */
(function () {
  var el = document.getElementById('bxIntro');
  if (!el) return;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var MIN = reduce ? 300 : 1650; // how long the wordmark plays before it can leave
  var start = 0, ready = false, finished = false;
  document.documentElement.classList.add('bx-lock');

  function play() {
    if (start) return;
    start = Date.now();
    el.classList.add('play');
    setTimeout(function () {
      if (finished) return;
      if (ready) finish(); else if (!el.classList.contains('err')) el.classList.add('wait');
    }, MIN);
  }
  function finish() {
    if (finished) return;
    finished = true;
    document.removeEventListener('keydown', onKey);
    el.classList.add('out');
    document.documentElement.classList.remove('bx-lock');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 700);
  }

  // Start once the wordmark's font is in (heavy Inter, or data-font on the
  // overlay), so the letters don't change font mid-animation; never wait more than 800ms for it.
  var fallback = setTimeout(play, 800);
  try {
    document.fonts.load(el.getAttribute('data-font') || '900 100px Inter').then(function () { clearTimeout(fallback); play(); }, function () {});
  } catch (e) { /* older browser: the timeout starts it */ }

  function skip() { if (ready && !finished) finish(); }
  function onKey(e) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip(); }
  el.addEventListener('click', skip);
  document.addEventListener('keydown', onKey);

  window.CcIntro = {
    done: function () {
      ready = true;
      if (start && Date.now() - start >= MIN) finish();
    },
    fail: function (msg) {
      el.classList.remove('wait');
      el.classList.add('err');
      var box = el.querySelector('.bx-msg');
      box.textContent = (msg || 'Something went wrong.') + ' ';
      var a = document.createElement('a');
      a.href = location.href; a.textContent = 'Try again';
      box.appendChild(a);
      box.setAttribute('role', 'alert');
    },
  };
})();
