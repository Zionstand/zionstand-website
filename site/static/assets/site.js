(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // nav
  const burger = $('.burger'), menu = $('#menu');
  burger?.addEventListener('click', () => { const o = menu.classList.toggle('open'); burger.setAttribute('aria-expanded', o); });
  $$('#menu a').forEach(a => { if (a.getAttribute('href') === document.body.dataset.path) a.setAttribute('aria-current', 'page'); a.addEventListener('click', () => { menu.classList.remove('open'); burger?.setAttribute('aria-expanded', false); }); });
  // reveal
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 }) : null;
  $$('.rv').forEach(el => io ? io.observe(el) : el.classList.add('in'));
  // counters
  const cio = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, end = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = end + suf; return; }
    const tick = t => { const p = Math.min((t - t0) / 1400, 1); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf; if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: .6 }) : null;
  $$('[data-count]').forEach(el => cio ? cio.observe(el) : el.textContent = el.dataset.count + (el.dataset.suffix || ''));
  // marquee duplicate
  $$('.track').forEach(t => t.innerHTML += t.innerHTML);
  // live product status
  const label = { operational: 'Operational', degraded: 'Degraded', down: 'Down', unknown: 'Unavailable' };
  const chips = $$('[data-status-chip]');
  if (chips.length) fetch('/api/status').then(r => r.json()).then(d => {
    chips.forEach(c => { const p = d.products.find(x => x.id === c.dataset.statusChip); const s = p ? p.status : 'unknown'; c.className = 'chip ' + s; $('b', c).textContent = label[s]; if (p && p.ms) c.title = p.ms + ' ms'; });
    const all = d.products.every(p => p.status === 'operational'), sum = $('#status-summary');
    if (sum) { sum.textContent = all ? 'All systems operational' : 'Some systems need attention'; sum.previousElementSibling?.classList.add(all ? 'operational' : 'degraded'); }
    const ts = $('#status-time'); if (ts) ts.textContent = 'Checked ' + new Date(d.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }).catch(() => chips.forEach(c => { c.className = 'chip'; $('b', c).textContent = 'Unavailable'; }));
  // forms
  $$('form[data-form]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('.form-msg', f), btn = $('button[type=submit]', f), email = $('input[name=email]', f);
    msg.className = 'form-msg';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { email.setAttribute('aria-invalid', true); msg.textContent = 'Enter a valid email address, like name@company.com.'; msg.classList.add('err'); email.focus(); return; }
    email.removeAttribute('aria-invalid');
    const label = btn.textContent; btn.disabled = true; btn.textContent = 'Sending...';
    try {
      const r = await fetch('/api/' + f.dataset.form, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Something went wrong.');
      f.reset(); msg.textContent = f.dataset.success || 'Thank you. We will be in touch shortly.'; msg.classList.add('ok');
    } catch (err) { msg.textContent = err.message + ' You can also email info@zionstand.com.'; msg.classList.add('err'); }
    btn.disabled = false; btn.textContent = label;
  }));
})();
