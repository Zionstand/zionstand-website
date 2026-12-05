(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // nav
  const burger = $('.burger'), menu = $('#menu');
  burger?.addEventListener('click', () => { const o = menu.classList.toggle('open'); burger.setAttribute('aria-expanded', o); });
  $$('#menu a').forEach(a => { if (a.getAttribute('href') === document.body.dataset.path) a.setAttribute('aria-current', 'page'); a.addEventListener('click', () => { menu.classList.remove('open'); burger?.setAttribute('aria-expanded', false); }); });
  // motion: GSAP when available and allowed, otherwise lightweight observer fallback
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const useGsap = !!(window.gsap && window.ScrollTrigger) && !reduce;
  const setCount = el => { el.textContent = el.dataset.count + (el.dataset.suffix || ''); };
  if (useGsap) {
    const { gsap, ScrollTrigger } = window; gsap.registerPlugin(ScrollTrigger);
    document.documentElement.classList.add('gs');
    const hero = $('.hero');
    if (hero) {
      gsap.timeline({ defaults: { ease: 'power3.out', duration: .9 } })
        .from('.hero .eyebrow', { y: 20, opacity: 0 })
        .from('.hero h1', { y: 44, opacity: 0, duration: 1.1 }, '-=.6')
        .from('.hero .lead', { y: 28, opacity: 0 }, '-=.7')
        .from('.hero .cta > *', { y: 22, opacity: 0, stagger: .1 }, '-=.6')
        .from('.hero-stack path', { y: -40, opacity: 0, stagger: .15, duration: 1 }, 0.2);
      gsap.to('.hero-stack', { yPercent: -12, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    }
    ScrollTrigger.batch('.rv', { start: 'top 88%', once: true, onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: .9, stagger: .12, ease: 'power3.out', overwrite: true, onComplete: () => els.forEach(e => e.classList.add('in')) }) });
    $$('.photo').forEach(ph => {
      const img = $('img', ph); if (!img) return;
      gsap.fromTo(img, { scale: 1.18, yPercent: -6 }, { scale: 1, yPercent: 6, ease: 'none', scrollTrigger: { trigger: ph, start: 'top bottom', end: 'bottom top', scrub: .6 } });
    });
    $$('[data-count]').forEach(el => {
      const end = +el.dataset.count, suf = el.dataset.suffix || '', o = { v: 0 };
      ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 1.6, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v) + suf; }, onComplete: () => setCount(el) }) });
    });
    if ($('.stats')) gsap.from('.stat', { y: 30, opacity: 0, stagger: .1, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: '.stats', start: 'top 88%', once: true } });
    addEventListener('load', () => ScrollTrigger.refresh());
  } else {
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 }) : null;
    $$('.rv').forEach(el => io ? io.observe(el) : el.classList.add('in'));
    const cio = 'IntersectionObserver' in window && !reduce ? new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; cio.unobserve(e.target);
      const el = e.target, end = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now();
      const tick = t => { const p = Math.min((t - t0) / 1400, 1); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf; if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }), { threshold: .6 }) : null;
    $$('[data-count]').forEach(el => cio ? cio.observe(el) : setCount(el));
  }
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
  const src = new URLSearchParams(location.search).get('src');
  if (src) $$('form[data-form] input[name=src]').forEach(i => { i.value = src.slice(0, 60); });
  $$('form[data-form]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('.form-msg', f), btn = $('button[type=submit]', f), email = $('input[name=email]', f), next = $('.form-next', f);
    msg.className = 'form-msg';
    if (next) next.textContent = '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { email.setAttribute('aria-invalid', true); msg.textContent = 'Enter a valid email address, like name@company.com.'; msg.classList.add('err'); email.focus(); return; }
    email.removeAttribute('aria-invalid');
    const consent = $('input[name=consent]', f);
    if (consent && !consent.checked) { msg.textContent = 'Please tick the box so we can send you the joining link and reminders.'; msg.classList.add('err'); consent.focus(); return; }
    const label = btn.textContent; btn.disabled = true; btn.textContent = 'Sending...';
    try {
      const r = await fetch('/api/' + f.dataset.form, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Something went wrong.');
      f.reset(); msg.textContent = f.dataset.success || 'Thank you. We will be in touch shortly.'; msg.classList.add('ok');
      if (next) {
        const add = (href, text, ghost) => { const a = document.createElement('a'); a.className = 'btn' + (ghost ? ' btn-ghost' : ''); a.href = href; a.textContent = text; if (/^https:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; } next.appendChild(a); };
        if (d.calendar && d.calendar.startsWith('/')) add(d.calendar, 'Add to my calendar');
        if (d.join && /^https:\/\//.test(d.join)) add(d.join, 'Open the Zoom link', true);
      }
    } catch (err) { msg.textContent = err.message + ' You can also email info@zionstand.com.'; msg.classList.add('err'); }
    btn.disabled = false; btn.textContent = label;
  }));
})();
