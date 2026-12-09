/** Matches page: case cards with explained scores and the ownership-verification form. */
import { $, $$, el, pct, reduceMotion, sleep, stagger } from '../dom.js';
import { api } from '../api.js';
import { pipeline } from '../pipeline.js';
import { confetti, toast } from '../notify.js';
import { loadStatus } from '../status.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_LENGTH = 226; // circumference of the r=36 score ring

const STATUS_LABELS = {
  pending_verification: ['warn', 'Awaiting verification'],
  recovered_pending_pickup: ['ok', 'Verified - pickup ready'],
  locked: ['bad', 'Locked for review']
};

const nextFrame = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

function traceList(steps) {
  const list = el(
    'ul',
    { class: 'trace' },
    steps.map((s) => el('li', {}, el('b', { text: s.agent }), ': ', s.summary))
  );
  stagger($$('li', list));
  return list;
}

/** Summary card shown after a report is submitted. */
export function showResult(result, kind) {
  const matched = result.cases.length > 0;
  const opposite = kind === 'lost' ? 'found' : 'lost';
  const box = $('#result');
  box.hidden = false;
  box.replaceChildren(
    el('h2', {
      text: matched
        ? `Detective found ${result.cases.length} possible match(es)`
        : 'Report saved - no match yet'
    }),
    el('p', {
      class: 'muted',
      text: matched
        ? 'Answer the ownership questions below to unlock pickup.'
        : `We will notify you automatically when a ${opposite} report matches.`
    }),
    el(
      'details',
      { open: '' },
      el('summary', { text: 'Agent trace for this report' }),
      traceList(result.trace)
    )
  );
}

/** Animated circular score gauge. */
function scoreRing(score) {
  const tone = score >= 0.75 ? 'hi' : score < 0.55 ? 'lo' : '';
  const wrap = el('div', { class: `score ${tone}`, role: 'img', 'aria-label': `Match score ${pct(score)}` });
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.setAttribute('width', '86');
  svg.setAttribute('height', '86');
  for (const cls of ['bg', 'fg']) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('class', cls);
    circle.setAttribute('cx', '40');
    circle.setAttribute('cy', '40');
    circle.setAttribute('r', '36');
    svg.append(circle);
  }
  const label = el('b', { text: '0%' });
  wrap.append(svg, label);

  nextFrame(() => {
    $('.fg', svg).style.strokeDashoffset = RING_LENGTH * (1 - score);
    if (reduceMotion) {
      label.textContent = pct(score);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 1300);
      label.textContent = pct(score * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return wrap;
}

function breakdownBars(breakdown) {
  return el(
    'div',
    { class: 'bars' },
    Object.entries(breakdown).map(([name, value]) => {
      const fill = el('div', { class: 'fill' });
      nextFrame(() => {
        fill.style.transform = `scaleX(${value})`;
      });
      return el(
        'div',
        { class: 'bar' },
        el('span', { text: name }),
        el('div', { class: 'track', role: 'img', 'aria-label': `${name} ${pct(value)}` }, fill),
        el('span', { text: pct(value) })
      );
    })
  );
}

function handoffBox(handoff) {
  return el(
    'div',
    { class: 'ok-box' },
    el('b', { text: 'Ownership verified' }),
    el('p', { text: `Pickup: ${handoff.handoverPoint}` }),
    el('p', { text: `Window: ${handoff.window}` }),
    el('div', { class: 'code', text: handoff.code }),
    el('p', { class: 'muted', text: handoff.safetyNote })
  );
}

function shake(node) {
  node.classList.add('shake');
  setTimeout(() => node.classList.remove('shake'), 450);
}

function verificationForm(c, card) {
  const form = el(
    'form',
    { class: 'verify' },
    el('p', { class: 'muted', text: `Attempts left: ${c.attemptsLeft}` })
  );
  c.questions.forEach((q) =>
    form.append(
      el('label', { class: 'q' }, q.text, el('input', { name: q.id, maxlength: '300', autocomplete: 'off' }))
    )
  );
  const message = el('p', { class: 'err', role: 'alert' });
  const submit = el('button', { class: 'primary', type: 'submit' }, el('span', { text: 'Verify ownership' }));
  form.append(submit, message);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';
    submit.disabled = true;
    const answers = Object.fromEntries(new FormData(form).entries());
    const animation = pipeline.run(3, 2); // intake + matcher are already done for an existing case
    try {
      const [result] = await Promise.all([
        api(`/api/cases/${c.id}/verify`, { method: 'POST', body: { answers } }),
        sleep(reduceMotion ? 0 : 900)
      ]);
      await animation.stop();
      if (result.passed) {
        await pipeline.finish(5, 'Ownership verified. Handover point and one-time code issued.');
        confetti();
        $('#result').hidden = true;
        toast(
          'ok',
          'Ownership verified',
          'Pickup code issued. Notifications sent to both sides.',
          '\u{1F389}'
        );
      } else {
        pipeline.reset();
        pipeline.finish(2, 'Verification failed - the Verifier Agent was not convinced.');
        shake(card);
        toast(
          'bad',
          result.locked ? 'Case locked' : 'Not verified',
          result.locked ? 'Too many failed attempts.' : `${result.attemptsLeft} attempt(s) left.`,
          '\u{1F512}'
        );
        message.textContent = result.locked
          ? 'Too many failed attempts. Case locked for staff review.'
          : `Not enough matching details (${pct(result.score)}). ${result.attemptsLeft} attempt(s) left.`;
      }
      if (result.passed || result.locked) await loadCases();
      else submit.disabled = false;
      loadStatus();
    } catch (error) {
      await animation.stop();
      message.textContent = error.message;
      submit.disabled = false;
    }
  });
  return form;
}

function caseCard(c) {
  const [tone, statusText] = STATUS_LABELS[c.status] || ['warn', c.status];
  const card = el(
    'article',
    { class: 'card case', 'aria-label': `Case ${c.id}` },
    el(
      'div',
      { class: 'case-head' },
      scoreRing(c.score),
      el(
        'div',
        {},
        el('h3', {}, `${c.lost?.title || 'Lost item'} `, el('span', { class: 'muted', text: `(${c.id})` })),
        el('span', { class: `pill ${tone}`, text: statusText }),
        el('span', { class: 'pill', text: c.found?.category || '' }),
        c.privacy?.redacted?.length
          ? el('span', { class: 'pill ok', text: 'Personal info protected' })
          : null,
        el('p', { class: 'muted', text: `Lost at ${c.lost?.location}; found at ${c.found?.location}.` })
      )
    ),
    breakdownBars(c.breakdown),
    el(
      'details',
      {},
      el('summary', { text: 'Why the Detective thinks so' }),
      el(
        'ul',
        {},
        c.reasons.map((r) => el('li', { text: r }))
      )
    )
  );
  if (c.status === 'recovered_pending_pickup' && c.handoff) card.append(handoffBox(c.handoff));
  else if (c.status === 'pending_verification') card.append(verificationForm(c, card));
  return card;
}

let allCases = [];

const searchText = (c) =>
  [c.lost?.title, c.lost?.location, c.found?.location, c.found?.category, c.id].join(' ').toLowerCase();

/** Applies the search box and status filter to the cached cases and re-renders the list. */
export function renderCases() {
  const query = $('#case-search').value.trim().toLowerCase();
  const status = $('#case-status').value;
  const shown = allCases.filter(
    (c) => (!status || c.status === status) && (!query || searchText(c).includes(query))
  );
  const cards = shown.length
    ? shown.map(caseCard)
    : [
        el('p', {
          class: 'muted',
          text: allCases.length
            ? 'No cases match your filters.'
            : 'No cases yet. Report a lost or found item and the Detective will start matching.'
        })
      ];
  $('#cases').replaceChildren(...cards);
  $('#case-count').textContent = `Showing ${shown.length} of ${allCases.length} case(s)`;
  stagger(cards);
}

export async function loadCases() {
  ({ cases: allCases } = await api('/api/cases'));
  renderCases();
}

/** Wires the filter controls once at start-up. */
export function initCaseFilters() {
  $('#case-search').addEventListener('input', renderCases);
  $('#case-status').addEventListener('change', renderCases);
  $('#case-filters').addEventListener('submit', (event) => event.preventDefault());
}
