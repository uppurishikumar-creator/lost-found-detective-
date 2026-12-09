/** Header badge (Gemini vs offline mode) and the animated hero counters. */
import { $, reduceMotion } from './dom.js';
import { api } from './api.js';

function countTo(node, target) {
  const from = Number(node.dataset.n || 0);
  node.dataset.n = target;
  if (reduceMotion || from === target) {
    node.textContent = target;
    return;
  }
  const start = performance.now();
  const duration = 900;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    node.textContent = Math.round(from + (target - from) * eased);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export async function loadStatus() {
  const badge = $('#llmBadge');
  try {
    const [health, stats] = await Promise.all([api('/api/health'), api('/api/stats')]);
    const usingGemini = health.llm !== 'heuristic-fallback';
    badge.classList.toggle('on', usingGemini);
    $('span', badge).textContent = usingGemini ? `Gemini: ${health.llm}` : 'Offline heuristic mode';
    countTo($('#m-lost'), stats.lostOpen);
    countTo($('#m-found'), stats.foundOpen);
    countTo($('#m-cases'), stats.cases);
    countTo($('#m-rec'), stats.recovered);
  } catch {
    $('span', badge).textContent = 'offline';
  }
}
