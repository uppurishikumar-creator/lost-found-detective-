'use strict';
(() => {
  document.documentElement.classList.add('js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const SVG = 'http://www.w3.org/2000/svg';

  // XSS-safe element builder: only textContent, never innerHTML for dynamic data.
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    }
    kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
    return n;
  };
  const stagger = (nodes) => nodes.forEach((n, i) => n.style.setProperty('--i', i));
  const pct = (n) => `${Math.round(n * 100)}%`;

  const PLACES = {
    'central library': [17.4000, 78.4800], canteen: [17.4010, 78.4790], 'sports ground': [17.4050, 78.4700],
    'main gate': [17.3990, 78.4810], 'computer lab block': [17.4020, 78.4805], auditorium: [17.4015, 78.4815]
  };
  const locOf = (name) => { const xy = PLACES[String(name).trim().toLowerCase()] || [null, null]; return { name: String(name).trim(), lat: xy[0], lng: xy[1] }; };
  const DEMOS = {
    lost: { title: 'Grey Samsung phone', description: 'Grey Samsung phone with a cracked corner and a blue transparent case with a cricket ball sticker.', location: 'Computer Lab Block', contactName: 'Ravi', contact: 'ravi@example.com' },
    found: { title: 'Samsung phone', description: 'Found a grey Samsung mobile phone with a blue case, corner is cracked.', secretDetail: 'Lock screen wallpaper is a golden retriever puppy; a folded Rs 100 note is behind the case.', location: 'Computer Lab Block', contactName: 'Lab assistant', contact: 'lab@example.com', handoverPoint: 'Lab help desk' }
  };

  async function api(path, opts) {
    const res = await fetch(path, opts && { ...opts, headers: { 'content-type': 'application/json' }, body: JSON.stringify(opts.body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  /* ===================== intro splash (once per session, skippable) ===================== */
  function intro() {
    let seen = false;
    try { seen = sessionStorage.getItem('lfd-intro') === '1'; } catch { /* storage unavailable */ }
    if (seen || reduceMotion) return;
    const n = el('div', { class: 'intro', 'aria-hidden': 'true' });
    n.innerHTML = `<div class="intro-in"><svg viewBox="0 0 64 64"><defs><linearGradient id="ig" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient></defs><circle class="lens" cx="27" cy="27" r="16"/><path class="handle" d="M39 39l16 16"/><circle class="glint" cx="21" cy="20" r="3"/></svg><h2></h2><p class="tag">Match. Verify. Return.</p><div class="agents"><span>Intake</span><span>Matcher</span><span>Verifier</span><span>Notifier</span><span>Coordinator</span></div><div class="bar"><i></i></div></div><button class="skip-btn" type="button">Skip</button>`;
    const h = $('h2', n);
    [...'Lost & Found Detective'].forEach((c, i) => { const s = el('span', { class: c === ' ' ? 'ch sp' : 'ch', text: c === ' ' ? '' : c }); s.style.setProperty('--i', i); h.append(s); });
    document.body.append(n); document.body.classList.add('intro-on');
    let done = false;
    const end = () => {
      if (done) return; done = true;
      try { sessionStorage.setItem('lfd-intro', '1'); } catch { /* ignore */ }
      document.body.classList.remove('intro-on'); n.classList.add('leave');
      setTimeout(() => n.remove(), 1200);
    };
    $('.skip-btn', n).addEventListener('click', end);
    n.addEventListener('click', end);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Enter') end(); }, { once: true });
    setTimeout(end, 3000);
  }

  /* ===================== count-up metrics ===================== */
  function countTo(node, target) {
    const from = Number(node.dataset.n || 0);
    node.dataset.n = target;
    if (reduceMotion || from === target) { node.textContent = target; return; }
    const t0 = performance.now(), dur = 900;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - (1 - p) ** 3;
      node.textContent = Math.round(from + (target - from) * e);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ===================== agent pipeline visualiser ===================== */
  const AGENTS = ['intake', 'matcher', 'verifier', 'notifier', 'coordinator'];
  const NOTES = {
    intake: 'Intake Agent is reading the photo and description...',
    matcher: 'Matcher Agent is comparing against every open report...',
    verifier: 'Verifier Agent is preparing ownership questions...',
    notifier: 'Notifier Agent is alerting both sides...',
    coordinator: 'Recovery Coordinator is planning a safe handover...'
  };
  const pipe = {
    items: () => AGENTS.map((a) => $(`#pipeline [data-agent=${a}]`)),
    note: (t) => { $('#pipeNote').textContent = t; },
    reset() { this.items().forEach((n) => n.classList.remove('active', 'done')); },
    set(i, state) { const n = this.items()[i]; n.classList.remove('active', 'done'); if (state) n.classList.add(state); },
    /** Animate agents one by one until stop() is called. */
    run(upTo = 2, from = 0) {
      this.reset(); let i = from; let live = true;
      for (let j = 0; j < from; j++) this.set(j, 'done');
      const step = async () => {
        while (live && i < upTo) {
          this.set(i, 'active'); this.note(NOTES[AGENTS[i]]);
          await sleep(reduceMotion ? 50 : 650);
          if (!live) break;
          this.set(i, 'done'); i++;
        }
      };
      const p = step();
      return { stop: async () => { live = false; await p; } };
    },
    async finish(n, text) {
      for (let i = 0; i < n; i++) { this.set(i, 'done'); if (!reduceMotion) await sleep(160); }
      this.note(text);
    }
  };

  /* ===================== confetti + toasts ===================== */
  function confetti() {
    if (reduceMotion) return;
    const c = $('#confetti'), ctx = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const colors = ['#ffc83d', '#ff4f8b', '#38d9ff', '#3ddc97', '#ffffff'];
    const parts = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35,
      vx: (Math.random() - .5) * 16, vy: -Math.random() * 14 - 4, s: 5 + Math.random() * 6,
      r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: colors[(Math.random() * colors.length) | 0]
    }));
    let frames = 0;
    (function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach((p) => { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); });
      if (++frames < 170) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
    })();
  }
  function toast(type, title, text, icon = '\u{1F514}') {
    const t = el('div', { class: `toast ${type}` }, el('div', { class: 'ic', 'aria-hidden': 'true', text: icon }), el('div', {}, el('b', { text: title }), el('span', { text })));
    $('#toasts').append(t);
    setTimeout(() => { t.classList.add('leave'); setTimeout(() => t.remove(), 450); }, 4200);
  }

  /* ===================== router (hash based: #/lost, #/found, ...) ===================== */
  const views = $$('.view');
  const names = new Set(views.map((v) => v.dataset.route));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  let firstRender = true;

  const currentRoute = () => { const r = location.hash.replace(/^#\/?/, '').split('?')[0] || 'home'; return names.has(r) ? r : 'home'; };

  function moveInd() {
    const sel = $('.nav a[aria-current=page]'), ind = $('.nav .ind');
    if (!sel || !ind) return;
    ind.style.width = `${sel.offsetWidth}px`; ind.style.transform = `translateX(${sel.offsetLeft}px)`;
  }

  function render() {
    const name = currentRoute();
    views.forEach((v) => { v.hidden = v.dataset.route !== name; });
    const view = $(`.view[data-route="${name}"]`);
    document.title = view.dataset.title;
    $$('.nav a').forEach((a) => { if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const slot = $('[data-pipe-slot]', view), box = $('#pipelineBox');
    box.hidden = !slot; if (slot) slot.append(box);
    moveInd();
    $$('.rv', view).forEach((n) => { n.classList.remove('in'); io.observe(n); });
    if (!firstRender) {
      scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      const h = $('h1', view); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
    firstRender = false;
    if (name === 'cases') loadCases();
    if (name === 'outbox') loadOutbox();
    loadStatus();
  }
  addEventListener('hashchange', render);
  addEventListener('resize', moveInd);

  /* ===================== status ===================== */
  async function loadStatus() {
    try {
      const [h, s] = await Promise.all([api('/api/health'), api('/api/stats')]);
      const on = h.llm !== 'heuristic-fallback';
      $('#llmBadge').classList.toggle('on', on);
      $('#llmBadge span').textContent = on ? `Gemini: ${h.llm}` : 'Offline heuristic mode';
      countTo($('#m-lost'), s.lostOpen); countTo($('#m-found'), s.foundOpen); countTo($('#m-cases'), s.cases); countTo($('#m-rec'), s.recovered);
    } catch { $('#llmBadge span').textContent = 'offline'; }
  }

  /* ===================== forms ===================== */
  const nowLocal = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  $$('input[name=when]').forEach((i) => { i.value = nowLocal(); i.max = nowLocal(); });

  async function shrink(file) {
    const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, 1024 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }

  $$('form.report').forEach((form) => {
    const kind = form.dataset.kind, err = $('.err', form), prev = $('.preview', form), btn = $('.primary', form), label = $('span', btn).textContent;
    $('input[name=photo]', form).addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) { prev.hidden = true; form._img = null; return; }
      try { form._img = await shrink(f); prev.src = form._img; prev.alt = 'Preview of the uploaded photo'; prev.hidden = false; }
      catch { err.textContent = 'Could not read that image.'; }
    });
    $('[data-demo]', form).addEventListener('click', () => {
      for (const [k, v] of Object.entries(DEMOS[kind])) { const f = form.elements[k]; if (f) f.value = v; }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); err.textContent = '';
      const fd = Object.fromEntries(new FormData(form).entries());
      const body = { ...fd, location: locOf(fd.location || ''), when: fd.when ? new Date(fd.when).toISOString() : '', image: form._img || null };
      delete body.photo;
      btn.disabled = true; $('span', btn).textContent = 'Agents are working...';
      scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      const anim = pipe.run(2);
      try {
        const [r] = await Promise.all([api(`/api/${kind}`, { method: 'POST', body }), sleep(reduceMotion ? 0 : 1500)]);
        await anim.stop();
        if (r.cases.length) await pipe.finish(4, `Match found! ${r.cases.length} case(s) opened. Answer the ownership questions to unlock pickup.`);
        else await pipe.finish(2, 'No match yet. The Matcher will keep watching and notify you automatically.');
        toast('ok', r.cases.length ? 'Match found!' : 'Report saved', r.cases.length ? `${r.cases.length} possible match(es) - verify ownership to unlock pickup.` : 'We will notify you when something matches.', r.cases.length ? '\u{1F575}' : '\u{1F4DD}');
        showResult(r, kind); form.reset(); form._img = null; prev.hidden = true;
        $$('input[name=when]', form).forEach((i) => { i.value = nowLocal(); });
        location.hash = '#/cases';
      } catch (ex) {
        await anim.stop(); pipe.reset(); pipe.note('Something went wrong - agents are standing by.');
        err.textContent = ex.message; const card = form.closest('.card'); card.classList.add('shake'); setTimeout(() => card.classList.remove('shake'), 450);
      } finally { btn.disabled = false; $('span', btn).textContent = label; }
    });
  });

  /* ===================== rendering ===================== */
  const traceList = (steps) => { const ul = el('ul', { class: 'trace' }, steps.map((s) => el('li', {}, el('b', { text: s.agent }), ': ', s.summary))); stagger($$('li', ul)); return ul; };

  function showResult(r, kind) {
    const box = $('#result'); box.hidden = false; box.replaceChildren(
      el('h2', { text: r.cases.length ? `Detective found ${r.cases.length} possible match(es)` : 'Report saved - no match yet' }),
      el('p', { class: 'muted', text: r.cases.length ? 'Answer the ownership questions below to unlock pickup.' : `We will notify you automatically when a ${kind === 'lost' ? 'found' : 'lost'} report matches.` }),
      el('details', { open: '' }, el('summary', { text: 'Agent trace for this report' }), traceList(r.trace))
    );
  }

  function ring(score) {
    const wrap = el('div', { class: `score ${score >= .75 ? 'hi' : score < .55 ? 'lo' : ''}`, role: 'img', 'aria-label': `Match score ${pct(score)}` });
    const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', '0 0 80 80'); svg.setAttribute('width', '86'); svg.setAttribute('height', '86');
    for (const cls of ['bg', 'fg']) { const c = document.createElementNS(SVG, 'circle'); c.setAttribute('class', cls); c.setAttribute('cx', '40'); c.setAttribute('cy', '40'); c.setAttribute('r', '36'); svg.append(c); }
    const num = el('b', { text: '0%' }); wrap.append(svg, num);
    const off = 226 * (1 - score);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $('.fg', svg).style.strokeDashoffset = off;
      if (reduceMotion) { num.textContent = pct(score); return; }
      const t0 = performance.now();
      const tick = (t) => { const p = Math.min(1, (t - t0) / 1300); num.textContent = `${Math.round(score * 100 * (1 - (1 - p) ** 3))}%`; if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }));
    return wrap;
  }

  function caseCard(c) {
    const status = { pending_verification: ['warn', 'Awaiting verification'], recovered_pending_pickup: ['ok', 'Verified - pickup ready'], locked: ['bad', 'Locked for review'] }[c.status] || ['warn', c.status];
    const bars = el('div', { class: 'bars' }, Object.entries(c.breakdown).map(([k, v]) => {
      const fill = el('div', { class: 'fill' });
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${v})`; }));
      return el('div', { class: 'bar' }, el('span', { text: k }), el('div', { class: 'track', role: 'img', 'aria-label': `${k} ${pct(v)}` }, fill), el('span', { text: pct(v) }));
    }));
    const card = el('article', { class: 'card case', 'aria-label': `Case ${c.id}` },
      el('div', { class: 'case-head' }, ring(c.score), el('div', {},
        el('h3', {}, `${c.lost?.title || 'Lost item'} `, el('span', { class: 'muted', text: `(${c.id})` })),
        el('span', { class: `pill ${status[0]}`, text: status[1] }), el('span', { class: 'pill', text: c.found?.category || '' }),
        el('p', { class: 'muted', text: `Lost at ${c.lost?.location}; found at ${c.found?.location}.` }))),
      bars
    );
    card.append(el('details', {}, el('summary', { text: 'Why the Detective thinks so' }), el('ul', {}, c.reasons.map((x) => el('li', { text: x })))));

    if (c.status === 'recovered_pending_pickup' && c.handoff) {
      card.append(el('div', { class: 'ok-box' }, el('b', { text: 'Ownership verified' }), el('p', { text: `Pickup: ${c.handoff.handoverPoint}` }), el('p', { text: `Window: ${c.handoff.window}` }),
        el('div', { class: 'code', text: c.handoff.code }), el('p', { class: 'muted', text: c.handoff.safetyNote })));
    } else if (c.status === 'pending_verification') {
      const form = el('form', { class: 'verify' }, el('p', { class: 'muted', text: `Attempts left: ${c.attemptsLeft}` }));
      c.questions.forEach((q) => form.append(el('label', { class: 'q' }, q.text, el('input', { name: q.id, maxlength: '300', autocomplete: 'off' }))));
      const msg = el('p', { class: 'err', role: 'alert' });
      const submit = el('button', { class: 'primary', type: 'submit' }, el('span', { text: 'Verify ownership' }));
      form.append(submit, msg);
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); msg.textContent = ''; submit.disabled = true;
        const answers = Object.fromEntries(new FormData(form).entries());
        const anim = pipe.run(3, 2); // intake + matcher already completed for this case
        try {
          const [r] = await Promise.all([api(`/api/cases/${c.id}/verify`, { method: 'POST', body: { answers } }), sleep(reduceMotion ? 0 : 900)]);
          await anim.stop();
          if (r.passed) {
            await pipe.finish(5, 'Ownership verified. Handover point and one-time code issued.');
            confetti(); $('#result').hidden = true; toast('ok', 'Ownership verified', 'Pickup code issued. Notifications sent to both sides.', '\u{1F389}');
          } else {
            pipe.reset(); pipe.finish(2, 'Verification failed - the Verifier Agent was not convinced.');
            card.classList.add('shake'); setTimeout(() => card.classList.remove('shake'), 450);
            toast('bad', r.locked ? 'Case locked' : 'Not verified', r.locked ? 'Too many failed attempts.' : `${r.attemptsLeft} attempt(s) left.`, '\u{1F512}');
            msg.textContent = r.locked ? 'Too many failed attempts. Case locked for staff review.' : `Not enough matching details (${pct(r.score)}). ${r.attemptsLeft} attempt(s) left.`;
          }
          if (r.passed || r.locked) await loadCases(); else submit.disabled = false;
          loadStatus();
        } catch (ex) { await anim.stop(); msg.textContent = ex.message; submit.disabled = false; }
      });
      card.append(form);
    }
    return card;
  }

  async function loadCases() {
    const { cases } = await api('/api/cases');
    const root = $('#cases');
    const cards = cases.length ? cases.map(caseCard) : [el('p', { class: 'muted', text: 'No cases yet. Report a lost or found item and the Detective will start matching.' })];
    root.replaceChildren(...cards); stagger(cards);
  }

  async function loadOutbox() {
    const { notifications } = await api('/api/outbox');
    const notes = notifications.length ? notifications.map((n) =>
      el('div', { class: 'note' }, el('h2', { class: 'nt', text: n.subject }), el('p', { text: n.body }), el('p', { class: 'muted', text: `${n.channel} to ${n.toMasked} | ${new Date(n.at).toLocaleTimeString()}` })))
      : [el('p', { class: 'muted', text: 'Nothing sent yet.' })];
    $('#outbox').replaceChildren(...notes); stagger(notes);
  }
  $('#refresh').addEventListener('click', () => { loadCases(); loadStatus(); });

  /* ===================== one-click live demo ===================== */
  let demoBusy = false;
  async function runDemo() {
    if (demoBusy) return; demoBusy = true;
    const btns = [$('#demoBtn'), $('#demoBtn2')]; btns.forEach((b) => { b.disabled = true; });
    const when = (h) => new Date(Date.now() - h * 3600e3).toISOString();
    const L = DEMOS.lost, F = DEMOS.found;
    try {
      location.hash = '#/cases'; await sleep(700);
      toast('ok', 'Live demo started', 'Watch the five agents solve a case.', '▶');
      pipe.note('Demo: filing a lost report...');
      let a = pipe.run(2);
      await Promise.all([api('/api/lost', { method: 'POST', body: { ...L, location: locOf(L.location), when: when(4), image: null } }), sleep(1500)]);
      await a.stop(); await pipe.finish(2, 'Lost report filed. No match yet.');
      await sleep(700);

      pipe.note('Demo: someone files a found report...'); a = pipe.run(4);
      const [r] = await Promise.all([api('/api/found', { method: 'POST', body: { ...F, location: locOf(F.location), when: when(2), image: null } }), sleep(2400)]);
      await a.stop();
      if (!r.cases.length) { pipe.reset(); pipe.note('No match this time.'); toast('bad', 'Demo stopped', 'No match was produced.', '⚠'); return; }
      await pipe.finish(4, 'Match found! The Verifier prepared an ownership quiz.');
      showResult(r, 'found'); await loadCases(); loadStatus();
      toast('ok', 'Match found!', 'Now the owner answers the private quiz.', '\u{1F575}');
      await sleep(1600);

      const best = r.cases[0], all = 'golden retriever puppy wallpaper, folded Rs 100 note behind the blue case, grey Samsung, cracked corner, cricket ball sticker';
      const answers = Object.fromEntries(best.questions.map((q) => [q.id, all]));
      pipe.note('Demo: the owner answers the ownership quiz...'); a = pipe.run(3, 2);
      const [v] = await Promise.all([api(`/api/cases/${best.id}/verify`, { method: 'POST', body: { answers } }), sleep(1400)]);
      await a.stop();
      if (v.passed) { await pipe.finish(5, 'Ownership verified. Handover point and one-time code issued.'); confetti(); $('#result').hidden = true; toast('ok', 'Ownership verified', 'Pickup code issued to the owner.', '\u{1F389}'); }
      else { pipe.reset(); pipe.note('Verification did not pass in the demo.'); }
      await loadCases(); loadStatus();
    } catch (ex) { toast('bad', 'Demo failed', ex.message, '⚠'); }
    finally { demoBusy = false; btns.forEach((b) => { b.disabled = false; }); }
  }
  $('#demoBtn').addEventListener('click', runDemo);
  $('#demoBtn2').addEventListener('click', runDemo);

  /* ===================== polish: progress, spotlight, ripple, hero effects ===================== */
  const prog = $('#prog');
  const onScroll = () => { const h = document.documentElement; prog.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)})`; };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.card, .metrics li');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.primary, .ghost, .btn');
    if (!b || reduceMotion) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) / 4;
    const s = el('span', { class: 'ripple' });
    s.style.width = s.style.height = `${d}px`; s.style.left = `${e.clientX - r.left - d / 2}px`; s.style.top = `${e.clientY - r.top - d / 2}px`;
    b.append(s); setTimeout(() => s.remove(), 700);
  });

  const words = ['item', 'wallet', 'laptop', 'phone', 'ID card', 'backpack', 'keys'];
  const rot = $('.rot'), rw = $('#rotWord');
  if (rot && !reduceMotion) {
    let wi = 0;
    setInterval(() => {
      rot.classList.add('out');
      setTimeout(() => { wi = (wi + 1) % words.length; rw.textContent = words[wi]; rot.classList.remove('out'); rot.classList.add('in'); requestAnimationFrame(() => requestAnimationFrame(() => rot.classList.remove('in'))); }, 450);
    }, 2600);
  }

  const hero = $('.hero'), radar = $('.radar');
  if (hero && radar && !reduceMotion) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      radar.style.transform = `perspective(700px) rotateY(${x * 22}deg) rotateX(${-y * 22}deg)`;
    });
    hero.addEventListener('pointerleave', () => { radar.style.transform = ''; });
  }

  const net = $('#net');
  if (net && hero && !reduceMotion) {
    const ctx = net.getContext('2d'); let W = 0, H = 0, run = false, looping = false; const mouse = { x: -999, y: -999 };
    const pts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .0007, vy: (Math.random() - .5) * .0007 }));
    const size = () => { const r = net.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = net.width = r.width * dpr; H = net.height = r.height * dpr; };
    addEventListener('resize', size);
    hero.addEventListener('pointermove', (e) => { const r = net.getBoundingClientRect(), dpr = W / r.width; mouse.x = (e.clientX - r.left) * dpr; mouse.y = (e.clientY - r.top) * dpr; });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; });
    new IntersectionObserver(([e]) => { run = e.isIntersecting; if (run) { size(); if (!looping) { looping = true; frame(); } } }).observe(hero);
    function frame() {
      if (!run) { looping = false; return; }
      if (!document.hidden) {
        ctx.clearRect(0, 0, W, H);
        for (const p of pts) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > 1) p.vx *= -1; if (p.y < 0 || p.y > 1) p.vy *= -1; }
        const L = Math.max(W, H) * .1, dot = 1.6 * (W / Math.max(1, net.clientWidth));
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], ax = a.x * W, ay = a.y * H;
          for (let j = i + 1; j < pts.length; j++) {
            const b = pts[j], d = Math.hypot(ax - b.x * W, ay - b.y * H);
            if (d < L) { ctx.strokeStyle = `rgba(56,217,255,${(1 - d / L) * .35})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(b.x * W, b.y * H); ctx.stroke(); }
          }
          const dm = Math.hypot(ax - mouse.x, ay - mouse.y);
          if (dm < L * 1.8) { ctx.strokeStyle = `rgba(255,200,61,${(1 - dm / (L * 1.8)) * .6})`; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
          ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(ax, ay, dot, 0, 6.283); ctx.fill();
        }
      }
      requestAnimationFrame(frame);
    }
  }

  /* ===================== boot ===================== */
  intro();
  render();
  document.fonts?.ready.then(moveInd);
})();
