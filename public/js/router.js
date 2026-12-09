/**
 * Hash router (#/lost, #/found, #/cases, ...). Each route is a <section class="view" data-route>.
 * The router shows one view, updates title/nav state/focus, and moves the shared pipeline
 * element into the view's [data-pipe-slot].
 */
import { $, $$, reduceMotion } from './dom.js';
import { loadStatus } from './status.js';
import { loadCases } from './views/cases.js';
import { loadOutbox } from './views/outbox.js';

const views = $$('.view');
const routeNames = new Set(views.map((v) => v.dataset.route));
const ON_ENTER = { cases: loadCases, outbox: loadOutbox };
let firstRender = true;

// Reveal-on-scroll for elements marked .rv
const revealObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      revealObserver.unobserve(entry.target);
    }
  },
  { threshold: 0.12 }
);

function currentRoute() {
  const name = location.hash.replace(/^#\/?/, '').split('?')[0] || 'home';
  return routeNames.has(name) ? name : 'home';
}

/** Slides the nav indicator under the current link. */
export function moveNavIndicator() {
  const current = $('.nav a[aria-current=page]');
  const indicator = $('.nav .ind');
  if (!current || !indicator) return;
  indicator.style.width = `${current.offsetWidth}px`;
  indicator.style.transform = `translateX(${current.offsetLeft}px)`;
}

function render() {
  const name = currentRoute();
  views.forEach((v) => {
    v.hidden = v.dataset.route !== name;
  });
  const view = $(`.view[data-route="${name}"]`);
  document.title = view.dataset.title;

  $$('.nav a').forEach((link) => {
    if (link.dataset.nav === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const slot = $('[data-pipe-slot]', view);
  const pipelineBox = $('#pipelineBox');
  pipelineBox.hidden = !slot;
  if (slot) slot.append(pipelineBox);

  moveNavIndicator();
  $$('.rv', view).forEach((node) => {
    node.classList.remove('in');
    revealObserver.observe(node);
  });

  if (!firstRender) {
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    const heading = $('h1', view);
    if (heading) {
      heading.setAttribute('tabindex', '-1'); // move screen-reader focus to the new page
      heading.focus({ preventScroll: true });
    }
  }
  firstRender = false;

  ON_ENTER[name]?.();
  loadStatus();
}

export function initRouter() {
  addEventListener('hashchange', render);
  addEventListener('resize', moveNavIndicator);
  render();
  document.fonts?.ready.then(moveNavIndicator);
}
