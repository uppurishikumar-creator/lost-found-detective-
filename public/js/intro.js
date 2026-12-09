/** Short animated splash. Shown once per session, skippable (click, Skip, Enter or Esc). */
import { el, reduceMotion } from './dom.js';

const SESSION_KEY = 'lfd-intro';
const DURATION_MS = 3000;
const TITLE = 'Lost & Found Detective';

const SPLASH_MARKUP = `
  <div class="intro-in">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <defs><linearGradient id="ig" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient></defs>
      <circle class="lens" cx="27" cy="27" r="16"/><path class="handle" d="M39 39l16 16"/><circle class="glint" cx="21" cy="20" r="3"/>
    </svg>
    <h2></h2>
    <p class="tag">Match. Verify. Return.</p>
    <div class="agents"><span>Intake</span><span>Matcher</span><span>Verifier</span><span>Notifier</span><span>Coordinator</span></div>
    <div class="bar"><i></i></div>
  </div>
  <button class="skip-btn" type="button">Skip</button>`;

function alreadySeen() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false; // storage can be unavailable (privacy modes)
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function initIntro() {
  if (reduceMotion || alreadySeen()) return;

  const splash = el('div', { class: 'intro', 'aria-hidden': 'true' });
  splash.innerHTML = SPLASH_MARKUP; // constant markup, no user data
  const title = splash.querySelector('h2');
  [...TITLE].forEach((char, i) => {
    const span = el('span', { class: char === ' ' ? 'ch sp' : 'ch', text: char === ' ' ? '' : char });
    span.style.setProperty('--i', i);
    title.append(span);
  });
  document.body.append(splash);
  document.body.classList.add('intro-on');

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    markSeen();
    document.body.classList.remove('intro-on');
    splash.classList.add('leave');
    setTimeout(() => splash.remove(), 1200);
  };

  splash.addEventListener('click', finish);
  addEventListener('keydown', (e) => (e.key === 'Escape' || e.key === 'Enter') && finish(), { once: true });
  setTimeout(finish, DURATION_MS);
}
