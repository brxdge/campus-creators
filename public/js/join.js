// Campus ambassador application: creates a login and a pending profile, then sends them to /portal.
(function () {
  const form = document.getElementById('joinForm');
  const err = document.getElementById('err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    const d = {}; new FormData(form).forEach((v, k) => { d[k] = v; });
    if (!d.name.trim() || !d.email.trim() || !d.school.trim()) { err.textContent = 'Name, email and school are required.'; return; }
    if (!d.instagram.trim() && !d.tiktok.trim()) { err.textContent = 'Add your Instagram or TikTok so we can review your page.'; return; }
    if (d.password.length < 8) { err.textContent = 'Use a password of at least 8 characters.'; return; }
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const r = await fetch('/api/ws/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(d) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Something went wrong. Try again.');
      location.href = '/portal';
    } catch (e2) { err.textContent = e2.message; btn.disabled = false; }
  });
})();
