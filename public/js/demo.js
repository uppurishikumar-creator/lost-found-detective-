/** One-click guided demo: files a lost and a found report, answers the quiz and hands over the item. */
import { $, reduceMotion, sleep } from './dom.js';
import { api } from './api.js';
import { DEMOS, DEMO_ANSWER, locationOf } from './config.js';
import { pipeline } from './pipeline.js';
import { confetti, toast } from './notify.js';
import { loadStatus } from './status.js';
import { loadCases, showResult } from './views/cases.js';

const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const report = (data, hours) => ({
  ...data,
  location: locationOf(data.location),
  when: hoursAgo(hours),
  image: null
});
const pause = (ms) => sleep(reduceMotion ? 0 : ms);

async function playDemo() {
  location.hash = '#/cases';
  await sleep(700);
  toast('ok', 'Live demo started', 'Watch the five agents solve a case.', '▶');

  // 1. The owner reports the loss.
  pipeline.note('Demo: filing a lost report...');
  let animation = pipeline.run(2);
  await Promise.all([api('/api/lost', { method: 'POST', body: report(DEMOS.lost, 4) }), pause(1500)]);
  await animation.stop();
  await pipeline.finish(2, 'Lost report filed. No match yet.');
  await sleep(700);

  // 2. Someone reports the find: the Matcher opens a case.
  pipeline.note('Demo: someone files a found report...');
  animation = pipeline.run(4);
  const [found] = await Promise.all([
    api('/api/found', { method: 'POST', body: report(DEMOS.found, 2) }),
    pause(2400)
  ]);
  await animation.stop();
  if (!found.cases.length) {
    pipeline.reset();
    pipeline.note('No match this time.');
    toast('bad', 'Demo stopped', 'No match was produced.', '⚠');
    return;
  }
  await pipeline.finish(4, 'Match found! The Verifier prepared an ownership quiz.');
  showResult(found, 'found');
  await loadCases();
  loadStatus();
  toast('ok', 'Match found!', 'Now the owner answers the private quiz.', '\u{1F575}');
  await sleep(1600);

  // 3. The owner answers the quiz and gets the handover code.
  const best = found.cases[0];
  const answers = Object.fromEntries(best.questions.map((q) => [q.id, DEMO_ANSWER]));
  pipeline.note('Demo: the owner answers the ownership quiz...');
  animation = pipeline.run(3, 2);
  const [verdict] = await Promise.all([
    api(`/api/cases/${best.id}/verify`, { method: 'POST', body: { answers } }),
    pause(1400)
  ]);
  await animation.stop();
  if (verdict.passed) {
    await pipeline.finish(5, 'Ownership verified. Handover point and one-time code issued.');
    confetti();
    $('#result').hidden = true;
    toast('ok', 'Ownership verified', 'Pickup code issued to the owner.', '\u{1F389}');
  } else {
    pipeline.reset();
    pipeline.note('Verification did not pass in the demo.');
  }
  await loadCases();
  loadStatus();
}

export function initDemo() {
  const buttons = [$('#demoBtn'), $('#demoBtn2')];
  let running = false;
  const start = async () => {
    if (running) return;
    running = true;
    buttons.forEach((b) => (b.disabled = true));
    try {
      await playDemo();
    } catch (error) {
      toast('bad', 'Demo failed', error.message, '⚠');
    } finally {
      running = false;
      buttons.forEach((b) => (b.disabled = false));
    }
  };
  buttons.forEach((b) => b.addEventListener('click', start));
}
