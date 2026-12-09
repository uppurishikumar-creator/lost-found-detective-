/** Home-page hero effects: rotating headline word, tilting radar, interactive particle network. */
import { $, reduceMotion } from './dom.js';

const WORDS = ['item', 'wallet', 'laptop', 'phone', 'ID card', 'backpack', 'keys'];
const WORD_INTERVAL_MS = 2600;
const WORD_SWAP_MS = 450;
const PARTICLES = 70;

function initRotatingWord() {
  const holder = $('.rot');
  const word = $('#rotWord');
  if (!holder || !word) return;
  let index = 0;
  setInterval(() => {
    holder.classList.add('out');
    setTimeout(() => {
      index = (index + 1) % WORDS.length;
      word.textContent = WORDS[index];
      holder.classList.remove('out');
      holder.classList.add('in');
      requestAnimationFrame(() => requestAnimationFrame(() => holder.classList.remove('in')));
    }, WORD_SWAP_MS);
  }, WORD_INTERVAL_MS);
}

function initRadarTilt(hero) {
  const radar = $('.radar');
  if (!radar) return;
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    radar.style.transform = `perspective(700px) rotateY(${x * 22}deg) rotateX(${-y * 22}deg)`;
  });
  hero.addEventListener('pointerleave', () => {
    radar.style.transform = '';
  });
}

/** Constellation of drifting dots that link up and reach toward the cursor. Pauses when off-screen. */
function initParticleNetwork(hero) {
  const canvas = $('#net');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const mouse = { x: -999, y: -999 };
  const points = Array.from({ length: PARTICLES }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.0007,
    vy: (Math.random() - 0.5) * 0.0007
  }));
  let width = 0;
  let height = 0;
  let visible = false;
  let looping = false;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    width = canvas.width = rect.width * dpr;
    height = canvas.height = rect.height * dpr;
  };

  const drawLine = (x1, y1, x2, y2, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  function frame() {
    if (!visible) {
      looping = false;
      return;
    }
    if (!document.hidden) {
      ctx.clearRect(0, 0, width, height);
      const linkDistance = Math.max(width, height) * 0.1;
      const dot = 1.6 * (width / Math.max(1, canvas.clientWidth));
      for (const p of points) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > 1) p.vx *= -1;
        if (p.y < 0 || p.y > 1) p.vy *= -1;
      }
      points.forEach((a, i) => {
        const ax = a.x * width;
        const ay = a.y * height;
        for (let j = i + 1; j < points.length; j++) {
          const bx = points[j].x * width;
          const by = points[j].y * height;
          const d = Math.hypot(ax - bx, ay - by);
          if (d < linkDistance) drawLine(ax, ay, bx, by, `rgba(56,217,255,${(1 - d / linkDistance) * 0.35})`);
        }
        const dm = Math.hypot(ax - mouse.x, ay - mouse.y);
        if (dm < linkDistance * 1.8)
          drawLine(ax, ay, mouse.x, mouse.y, `rgba(255,200,61,${(1 - dm / (linkDistance * 1.8)) * 0.6})`);
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        ctx.beginPath();
        ctx.arc(ax, ay, dot, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  hero.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const dpr = width / rect.width;
    mouse.x = (e.clientX - rect.left) * dpr;
    mouse.y = (e.clientY - rect.top) * dpr;
  });
  hero.addEventListener('pointerleave', () => {
    mouse.x = mouse.y = -999;
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) return;
    resize();
    if (!looping) {
      looping = true;
      frame();
    }
  }).observe(hero);
}

export function initHeroEffects() {
  if (reduceMotion) return;
  initRotatingWord();
  const hero = $('.hero');
  if (!hero) return;
  initRadarTilt(hero);
  initParticleNetwork(hero);
}
