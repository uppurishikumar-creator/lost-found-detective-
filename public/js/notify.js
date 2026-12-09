/** Feedback effects: confetti burst and toast notifications. */
import { $, el, reduceMotion } from './dom.js';

const CONFETTI_COLORS = ['#ffc83d', '#ff4f8b', '#38d9ff', '#3ddc97', '#ffffff'];
const CONFETTI_PIECES = 140;
const CONFETTI_FRAMES = 170;

export function confetti() {
  if (reduceMotion) return;
  const canvas = $('#confetti');
  const ctx = canvas.getContext('2d');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const pieces = Array.from({ length: CONFETTI_PIECES }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 16,
    vy: -Math.random() * 14 - 4,
    size: 5 + Math.random() * 6,
    rotation: Math.random() * 6,
    spin: (Math.random() - 0.5) * 0.4,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]
  }));
  let frame = 0;
  (function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      p.vy += 0.35;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (++frame < CONFETTI_FRAMES) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })();
}

/** @param {'ok'|'bad'|''} type colour accent */
export function toast(type, title, text, icon = '\u{1F514}') {
  const node = el(
    'div',
    { class: `toast ${type}` },
    el('div', { class: 'ic', 'aria-hidden': 'true', text: icon }),
    el('div', {}, el('b', { text: title }), el('span', { text }))
  );
  $('#toasts').append(node);
  setTimeout(() => {
    node.classList.add('leave');
    setTimeout(() => node.remove(), 450);
  }, 4200);
}
