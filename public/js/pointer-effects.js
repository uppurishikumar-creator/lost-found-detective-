/** Small interaction polish: scroll progress bar, cursor spotlight on cards, button ripple. */
import { $, el, reduceMotion } from './dom.js';

function initScrollProgress() {
  const bar = $('#prog');
  const update = () => {
    const root = document.documentElement;
    bar.style.transform = `scaleX(${root.scrollTop / Math.max(1, root.scrollHeight - root.clientHeight)})`;
  };
  addEventListener('scroll', update, { passive: true });
  update();
}

function initSpotlight() {
  document.addEventListener(
    'pointermove',
    (event) => {
      const target = event.target.closest?.('.card, .metrics li');
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      target.style.setProperty('--my', `${event.clientY - rect.top}px`);
    },
    { passive: true }
  );
}

function initRipple() {
  if (reduceMotion) return;
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('.primary, .ghost, .btn');
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) / 4;
    const ripple = el('span', { class: 'ripple' });
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
    button.append(ripple);
    setTimeout(() => ripple.remove(), 700);
  });
}

export function initPointerEffects() {
  initScrollProgress();
  initSpotlight();
  initRipple();
}
