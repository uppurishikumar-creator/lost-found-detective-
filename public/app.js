/** Entry point: wires the feature modules together. */
import { initIntro } from './js/intro.js';
import { initRouter } from './js/router.js';
import { initForms } from './js/views/forms.js';
import { initDemo } from './js/demo.js';
import { initPointerEffects } from './js/pointer-effects.js';
import { initHeroEffects } from './js/hero-effects.js';
import { initCaseFilters, loadCases } from './js/views/cases.js';
import { loadStatus } from './js/status.js';
import { $ } from './js/dom.js';

document.documentElement.classList.add('js'); // enables reveal-on-scroll styles

initIntro();
initForms();
initCaseFilters();
initDemo();
initPointerEffects();
initHeroEffects();
initRouter();

$('#refresh').addEventListener('click', () => {
  loadCases();
  loadStatus();
});
