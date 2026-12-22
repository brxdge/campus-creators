/* =========================================================
   SIGN-IN PORTALS — the forms on signin.html.
   One page serves every path; render() picks the view:
     /signin            → choose talent, brand or staff
     /signin/talent     → talent sign-in   (#forgot → reset request)
     /signup            → talent sign-up
     /signin/brand      → brand sign-in    (#forgot → reset request)
     /signin/staff      → staff sign-in (existing admin accounts)
     /reset-password    → choose a new password from an emailed link
   Talent and brand sessions are stored under PORTAL_KEY and read by
   account.js. Staff sign-in stores its token under the sessionStorage
   key admin.js already uses and opens the admin site, or the campaign
   workspace (/staff) when it sent them here with ?next=staff.
   ========================================================= */
(function () {
  const PORTAL_KEY = 'cc-portal';
  const ADMIN_KEY = 'cc-admin-token';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = $('#view');

  const ICONS = {
    talent: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
    brand: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 8h6M9 12h6M9 16h6"/>',
    staff: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

  const ART = {
    choose: ['Bridging brands<br><span>and campuses.</span>', 'One place for Campus Creators ambassadors, brand partners and the team behind them.'],
    talent: ['Welcome back,<br><span>ambassador.</span>', 'See where your application stands and the campaigns you are part of.'],
    signup: ['Build a career,<br><span>not just a following.</span>', 'Create your account and tell us about your channels. The Campus Creators team reviews every application personally.'],
    brand: ['From brief<br><span>to results.</span>', 'Everything about your campaigns on campus, from the first plan to the final numbers.'],
    staff: ['Behind<br><span>the campus.</span>', 'Sign in to manage ambassadors, brands, campaigns and reports.'],
    reset: ['Back in<br><span>a minute.</span>', 'Choose a new password and you will be signed out everywhere else.'],
  };

  /* ---------- session helpers ---------- */
  function saveSession(kind, token, remember) {
    const val = JSON.stringify({ kind, token });
    try {
      localStorage.removeItem(PORTAL_KEY); sessionStorage.removeItem(PORTAL_KEY);
      (remember ? localStorage : sessionStorage).setItem(PORTAL_KEY, val);
    } catch (e) { /* storage blocked: the session only lasts this page load */ }
  }
  function getSession() {
    try { return JSON.parse(localStorage.getItem(PORTAL_KEY) || sessionStorage.getItem(PORTAL_KEY) || 'null'); } catch (e) { return null; }
  }

  async function post(path, body, headers = {}) {
    let res;
    try {
      res = await fetch(API + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(body) });
    } catch (e) {
      return { ok: false, data: { error: 'Could not reach Campus Creators. Check your connection and try again.' } };
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* non-JSON */ }
    return { ok: res.ok, status: res.status, data };
  }

  /* ---------- small UI builders ---------- */
  const field = (id, label, type, attrs = '', extra = '') => `
    <div class="f">
      <label for="${id}">${label}${extra}</label>
      ${type === 'password'
        ? `<div class="pw"><input id="${id}" name="${id}" type="password" ${attrs}><button type="button" data-toggle="${id}" aria-label="Show password">Show</button></div>`
        : `<input id="${id}" name="${id}" type="${type}" ${attrs}>`}
      <div class="err" id="${id}-err" role="alert"></div>
    </div>`;
  const alertBox = `<div class="alert bad" id="formErr" role="alert"></div>`;
  const others = (current) => {
    const links = [['talent', 'Ambassador sign in'], ['brand', 'Brand sign in'], ['staff', 'Staff sign in']].filter(([k]) => k !== current);
    return `<div class="others">${links.map(([k, l]) => `<a href="/signin/${k}">${l}</a>`).join('')}</div>`;
  };

  // the panel behind the words: the wall of videos for ambassadors, the logo's star for everyone else but brands
  const WALL = `<div class="wall">${`<div>${'<i></i>'.repeat(6)}</div>`.repeat(4)}</div><div class="wall-fade"></div>`;
  const STAR = '<svg class="star" viewBox="0 0 100 100"><path d="M50 0C53 36 64 47 100 50 64 53 53 64 50 100 47 64 36 53 0 50 36 47 47 36 50 0Z"/></svg>';
  let artKey = '';
  function setArt(key) {
    if (key === artKey) return; // already up: don't restart the wall
    artKey = key;
    document.documentElement.dataset.view = key;
    $('#deco').innerHTML = key === 'talent' || key === 'signup' ? WALL : STAR;
    $('#artTitle').innerHTML = ART[key][0];
    $('#artText').textContent = ART[key][1];
  }
  function clearErrors(form) {
    form.querySelectorAll('.err').forEach((e) => { e.textContent = ''; e.classList.remove('on'); });
    form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
    const fe = $('#formErr'); if (fe) { fe.textContent = ''; fe.classList.remove('on'); }
  }
  function showError(msg, fieldId) {
    const input = fieldId && document.getElementById(fieldId);
    const slot = fieldId && document.getElementById(fieldId + '-err');
    if (input && slot) {
      slot.textContent = msg; slot.classList.add('on');
      input.setAttribute('aria-invalid', 'true'); input.focus();
    } else {
      const fe = $('#formErr'); fe.textContent = msg; fe.classList.add('on');
    }
  }
  // Once someone edits a field that was flagged, drop its error message.
  ['input', 'change'].forEach((type) => document.addEventListener(type, (e) => {
    const el = e.target;
    if (!el || !el.id || el.getAttribute('aria-invalid') !== 'true') return;
    el.removeAttribute('aria-invalid');
    const slot = document.getElementById(el.id + '-err');
    if (slot) { slot.textContent = ''; slot.classList.remove('on'); }
  }));

  function busy(form, on, label) {
    const b = form.querySelector('[type=submit]');
    b.disabled = on;
    if (on) { b.dataset.label = b.textContent; b.textContent = label || 'One moment…'; } else if (b.dataset.label) b.textContent = b.dataset.label;
  }

  /* ---------- views ---------- */
  function chooseView() {
    setArt('choose');
    document.title = 'Sign in | Campus Creators';
    view.innerHTML = `
      <h2 class="disp">Sign in to Campus Creators</h2>
      <p class="lead">Choose how you work with us.</p>
      <div class="choose">
        ${[['talent', 'Ambassador', 'Campus ambassadors on the Campus Creators roster'], ['brand', 'Brand', 'Partners reviewing campaigns and reports'], ['staff', 'Staff', 'The Campus Creators team']].map(([k, t, s]) => `
          <a class="choice" href="/signin/${k}"><span class="ic">${icon(k)}</span><span><b>${t}</b><small>${s}</small></span><span class="go">${icon('arrow')}</span></a>`).join('')}
      </div>
      <p class="alt">New campus ambassador? <a href="/signup">Create an ambassador account</a></p>`;
  }

  function signinView(kind) {
    setArt(kind);
    const label = { talent: 'Ambassador', brand: 'Brand partner', staff: 'Staff' }[kind];
    document.title = `${label} sign in | Campus Creators`;
    const staff = kind === 'staff';
    view.innerHTML = `
      <h2 class="disp">${{ talent: 'Ambassador sign in', brand: 'Brand sign in', staff: 'Team sign in' }[kind]}</h2>
      <p class="lead">${kind === 'talent' ? 'See your campaigns, send content and read feedback.' : kind === 'brand' ? 'Use the login your Campus Creators manager set up for you.' : 'Use your team username and password. With the admin passcode, type admin (or leave the username empty).'}</p>
      <form id="form" novalidate>
        ${alertBox}
        ${staff
          ? field('username', 'Username', 'text', 'autocomplete="username" required autocapitalize="none" spellcheck="false"')
          : field('email', 'Email', 'email', 'autocomplete="email" required inputmode="email" autocapitalize="none" spellcheck="false"')}
        ${field('password', 'Password', 'password', 'autocomplete="current-password" required', staff ? '' : `<a href="#forgot">Forgot password?</a>`)}
        ${staff ? '' : `<label class="chk" for="remember"><input type="checkbox" id="remember" checked>Keep me signed in on this device</label>`}
        <button class="btn block" type="submit">Sign in</button>
      </form>
      ${kind === 'talent' ? `<p class="alt">New to Campus Creators? <a href="/signup">Create an ambassador account</a></p>` : ''}
      ${others(kind)}`;
    const form = $('#form');
    (staff ? $('#username') : $('#email')).focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      const password = $('#password').value;
      if (staff) {
        const username = $('#username').value.trim();
        if (!password) return showError('Enter your password.', 'password');
        busy(form, true, 'Signing in…');
        const r = await post('/api/login', { username, password });
        busy(form, false);
        if (!r.ok || !r.data.ok) return showError(r.data.error || 'That username and password don\'t match.');
        try { sessionStorage.setItem(ADMIN_KEY, r.data.token); } catch (err) { /* the workspace will just ask again */ }
        location.assign(staffHome());
        return;
      }
      const email = $('#email').value.trim();
      if (!email) return showError('Enter your email.', 'email');
      if (!password) return showError('Enter your password.', 'password');
      busy(form, true, 'Signing in…');
      const r = await post('/api/portal/login', { kind, email, password });
      busy(form, false);
      if (!r.ok) return showError(r.data.error || 'Something went wrong. Try again.');
      saveSession(kind, r.data.token, $('#remember').checked);
      location.assign('/account');
    });
  }

  function forgotView(kind) {
    setArt(kind);
    document.title = 'Reset your password | Campus Creators';
    view.innerHTML = `
      <span class="kind">${icon(kind)} ${kind === 'brand' ? 'Brand partner' : 'Ambassador'}</span>
      <h2 class="disp">Forgot your password?</h2>
      <p class="lead">Enter the email on your account and we will send you a link to choose a new one.</p>
      <form id="form" novalidate>
        ${alertBox}
        <div class="alert ok" id="formOk" role="status"></div>
        ${field('email', 'Email', 'email', 'autocomplete="email" required inputmode="email" autocapitalize="none" spellcheck="false"')}
        <button class="btn block" type="submit">Send reset link</button>
      </form>
      <p class="alt"><a href="/signin/${kind}">Back to sign in</a></p>`;
    const form = $('#form');
    $('#email').focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      const email = $('#email').value.trim();
      if (!email) return showError('Enter your email.', 'email');
      busy(form, true, 'Sending…');
      const r = await post('/api/portal/forgot', { kind, email });
      busy(form, false);
      if (!r.ok) return showError(r.data.error || 'Something went wrong. Try again.');
      const ok = $('#formOk'); ok.textContent = r.data.message; ok.classList.add('on');
    });
  }

  function strength(pw) {
    let s = 0;
    if (pw.length >= 8) s++;
    if (pw.length >= 12) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/\d/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(4, s);
  }
  function wireMeter(inputId) {
    const input = document.getElementById(inputId);
    const bar = document.getElementById(inputId + '-meter');
    const hint = document.getElementById(inputId + '-hint');
    input.addEventListener('input', () => {
      const pw = input.value, s = pw ? strength(pw) : 0;
      bar.style.width = (pw ? Math.max(10, s * 25) : 0) + '%';
      bar.style.background = ['var(--bad)', 'var(--bad)', 'var(--warn)', 'var(--ok)', 'var(--ok)'][s];
      hint.textContent = !pw ? 'At least 8 characters.' : pw.length < 8 ? `${8 - pw.length} more character${8 - pw.length === 1 ? '' : 's'} to go.` : ['Weak', 'Weak', 'Okay', 'Strong', 'Very strong'][s] + ' password.';
    });
  }
  const meter = (id) => `<div class="meter"><i id="${id}-meter"></i></div><div class="hint" id="${id}-hint">At least 8 characters.</div>`;

  function signupView() {
    setArt('signup');
    document.title = 'Create an ambassador account | Campus Creators';
    const platforms = ['TikTok', 'Instagram', 'YouTube', 'Twitch', 'Facebook', 'X / Twitter', 'Snapchat', 'Other'];
    view.innerHTML = `
      <span class="kind">${icon('talent')} Ambassador</span>
      <h2 class="disp">Become an ambassador</h2>
      <p class="lead">Create your account and tell us where you post. We review every application, and approved ambassadors can join campaigns.</p>
      <form id="form" novalidate>
        ${alertBox}
        ${field('name', 'Full name', 'text', 'autocomplete="name" required maxlength="120"')}
        ${field('email', 'Email', 'email', 'autocomplete="email" required inputmode="email" autocapitalize="none" spellcheck="false"')}
        <div class="f">
          <label for="password">Password</label>
          <div class="pw"><input id="password" type="password" autocomplete="new-password" required minlength="8"><button type="button" data-toggle="password" aria-label="Show password">Show</button></div>
          ${meter('password')}
          <div class="err" id="password-err" role="alert"></div>
        </div>
        <div class="row2">
          <div class="f">
            <label for="platform">Main platform</label>
            <select id="platform" required><option value="">Choose…</option>${platforms.map((p) => `<option>${p}</option>`).join('')}</select>
            <div class="err" id="platform-err" role="alert"></div>
          </div>
          ${field('handle', 'Handle or profile link', 'text', 'required placeholder="@yourname" autocapitalize="none" spellcheck="false" maxlength="200"')}
        </div>
        ${field('niche', 'Niche <span style="font-weight:400;color:var(--mute)">(optional)</span>', 'text', 'placeholder="Comedy, fashion, gaming…" maxlength="80"')}
        <label class="chk" for="agree"><input type="checkbox" id="agree"><span>I agree to the <a href="/terms" target="_blank" rel="noopener">Terms</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
        <div class="err" id="agree-err" role="alert"></div>
        <button class="btn block" type="submit">Create account</button>
      </form>
      <p class="alt">Already have an account? <a href="/signin/talent">Sign in</a></p>
      ${others('talent')}`;
    wireMeter('password');
    $('#name').focus();
    const form = $('#form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      const body = {
        name: $('#name').value.trim(), email: $('#email').value.trim(), password: $('#password').value,
        platform: $('#platform').value, handle: $('#handle').value.trim(), niche: $('#niche').value.trim(), agree: $('#agree').checked,
      };
      if (!body.name) return showError('Add your name.', 'name');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) return showError('That email doesn\'t look right.', 'email');
      if (body.password.length < 8) return showError('Use at least 8 characters for your password.', 'password');
      if (!body.platform) return showError('Pick the platform you post on most.', 'platform');
      if (!body.handle) return showError('Add your handle or a link to your profile.', 'handle');
      if (!body.agree) return showError('Please accept the Terms and Privacy Policy.', 'agree');
      busy(form, true, 'Creating your account…');
      const r = await post('/api/talent/signup', body);
      busy(form, false);
      if (!r.ok) return showError(r.data.error || 'Something went wrong. Try again.', r.data.field);
      saveSession('talent', r.data.token, true);
      location.assign('/account?welcome=1');
    });
  }

  function resetView() {
    setArt('reset');
    document.title = 'Choose a new password | Campus Creators';
    const params = new URLSearchParams(location.search);
    const token = params.get('token') || '';
    const kind = params.get('kind') === 'brand' ? 'brand' : 'talent';
    if (!token) {
      view.innerHTML = `<h2 class="disp">This link is incomplete</h2><p class="lead">Open the link from your email again, or ask for a new one.</p><p class="alt"><a href="/signin/${kind}#forgot">Send a new reset link</a></p>`;
      return;
    }
    view.innerHTML = `
      <h2 class="disp">Choose a new password</h2>
      <p class="lead">You will be signed out on every other device.</p>
      <form id="form" novalidate>
        ${alertBox}
        <div class="f">
          <label for="password">New password</label>
          <div class="pw"><input id="password" type="password" autocomplete="new-password" required minlength="8"><button type="button" data-toggle="password" aria-label="Show password">Show</button></div>
          ${meter('password')}
          <div class="err" id="password-err" role="alert"></div>
        </div>
        ${field('confirm', 'Type it again', 'password', 'autocomplete="new-password" required')}
        <button class="btn block" type="submit">Save new password</button>
      </form>`;
    wireMeter('password');
    $('#password').focus();
    const form = $('#form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      const password = $('#password').value;
      if (password.length < 8) return showError('Use at least 8 characters for your password.', 'password');
      if (password !== $('#confirm').value) return showError('Those two passwords don\'t match.', 'confirm');
      busy(form, true, 'Saving…');
      const r = await post('/api/portal/reset', { token, password });
      busy(form, false);
      if (!r.ok) return showError(r.data.error || 'Something went wrong. Try again.', r.data.field);
      history.replaceState(null, '', '/reset-password');
      view.innerHTML = `<h2 class="disp">Password saved</h2><p class="lead">Sign in with your new password.</p><p style="margin-top:24px"><a class="btn block" href="/signin/${r.data.kind === 'brand' ? 'brand' : 'talent'}">Go to sign in</a></p>`;
    });
  }

  /* ---------- show/hide password (delegated) ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (!t) return;
    const input = document.getElementById(t.dataset.toggle);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    t.textContent = show ? 'Hide' : 'Show';
    t.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  /* ---------- already signed in? skip the form ---------- */
  async function alreadySignedIn(kind) {
    const s = getSession();
    if (!s || s.kind !== kind) return false;
    try {
      const res = await fetch(`${API}/api/${kind}/me`, { headers: { Authorization: `Bearer ${s.token}` } });
      return res.ok;
    } catch (e) { return false; }
  }

  // Only these places, never an arbitrary ?next= address.
  const staffHome = () => (new URLSearchParams(location.search).get('next') === 'network' ? '/staff/network' : '/staff');

  async function staffSignedIn() {
    let token = null;
    try { token = sessionStorage.getItem(ADMIN_KEY); } catch (e) { /* blocked */ }
    if (!token) {
      // signed in at /admin with the passcode? that counts here too
      try {
        const r = await fetch(`${API}/api/login/admin-session`, { method: 'POST' });
        if (!r.ok) return false;
        const d = await r.json();
        sessionStorage.setItem(ADMIN_KEY, d.token);
        return true;
      } catch (e) { return false; }
    }
    try {
      const res = await fetch(`${API}/api/me`, { headers: { Authorization: `Bearer ${token}` } });
      return res.ok;
    } catch (e) { return false; }
  }

  async function render() {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    const forgot = location.hash === '#forgot';
    if (path === '/signin/talent' || path === '/signin/brand') {
      const kind = path.endsWith('brand') ? 'brand' : 'talent';
      setArt(kind); // before the session check, so the right panel shows straight away
      if (forgot) return forgotView(kind);
      if (await alreadySignedIn(kind)) return location.replace('/account');
      return signinView(kind);
    }
    if (path === '/signin/staff') {
      setArt('staff');
      if (await staffSignedIn()) return location.replace(staffHome());
      return signinView('staff');
    }
    if (path === '/signup') {
      setArt('signup');
      if (await alreadySignedIn('talent')) return location.replace('/account');
      return signupView();
    }
    if (path === '/reset-password') return resetView();
    return chooseView();
  }
  window.addEventListener('hashchange', render);
  render();
})();
