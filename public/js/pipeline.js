/** The five-agent pipeline visualiser (the shared #pipeline element is moved between pages by the router). */
import { $, reduceMotion, sleep } from './dom.js';

const AGENTS = ['intake', 'matcher', 'verifier', 'notifier', 'coordinator'];
const NOTES = {
  intake: 'Intake Agent is reading the photo and description...',
  matcher: 'Matcher Agent is comparing against every open report...',
  verifier: 'Verifier Agent is preparing ownership questions...',
  notifier: 'Notifier Agent is alerting both sides...',
  coordinator: 'Recovery Coordinator is planning a safe handover...'
};
const STEP_MS = 650;
const FINISH_STEP_MS = 160;

const steps = () => AGENTS.map((name) => $(`#pipeline [data-agent=${name}]`));

export const pipeline = {
  note(text) {
    $('#pipeNote').textContent = text;
  },

  reset() {
    steps().forEach((node) => node.classList.remove('active', 'done'));
  },

  set(index, state) {
    const node = steps()[index];
    node.classList.remove('active', 'done');
    if (state) node.classList.add(state);
  },

  /**
   * Lights agents up one by one (up to `upTo`, starting after `from` already-done agents)
   * until stop() is called. Returns { stop }.
   */
  run(upTo = 2, from = 0) {
    this.reset();
    for (let i = 0; i < from; i++) this.set(i, 'done');
    let live = true;
    const loop = (async () => {
      for (let i = from; live && i < upTo; i++) {
        this.set(i, 'active');
        this.note(NOTES[AGENTS[i]]);
        await sleep(reduceMotion ? 50 : STEP_MS);
        if (!live) return;
        this.set(i, 'done');
      }
    })();
    return {
      stop: async () => {
        live = false;
        await loop;
      }
    };
  },

  /** Marks the first `count` agents done, with a short stagger, then shows `text`. */
  async finish(count, text) {
    for (let i = 0; i < count; i++) {
      this.set(i, 'done');
      if (!reduceMotion) await sleep(FINISH_STEP_MS);
    }
    this.note(text);
  }
};
