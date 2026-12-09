'use strict';
/**
 * Matching accuracy benchmark. Runs the production Intake + Matcher scoring on a labelled dataset
 * (heuristic mode, so results are deterministic and need no API key) and prints precision / recall.
 *   npm run eval            -> table + metrics
 *   npm run eval -- --json  -> machine readable
 */
process.env.DISABLE_LLM = '1';
const HOLDOUT = process.argv.includes('--holdout');
const data = require(HOLDOUT ? './dataset_holdout.json' : './dataset.json');
const intake = require('../src/agents/intake');
const { scorePair, THRESHOLD } = require('../src/agents/matcher');

const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);
const build = async (kind, r) => {
  const rec = {
    kind,
    title: r.title,
    description: r.description,
    location: { name: r.place, lat: null, lng: null },
    when: new Date(NOW - r.hoursAgo * 3600e3).toISOString(),
    image: null
  };
  rec.fingerprint = (await intake.run(rec)).fingerprint;
  return { id: r.id, ...rec };
};

(async () => {
  const lost = await Promise.all(data.lost.map((r) => build('lost', r)));
  const found = await Promise.all(data.found.map((r) => build('found', r)));
  const truth = new Set(data.truePairs.map(([l, f]) => `${l}|${f}`));

  // Same policy as production: each found report is paired with its best-scoring lost report above the threshold.
  const predicted = [];
  const rows = [];
  for (const f of found) {
    const ranked = lost.map((l) => ({ l, ...scorePair(l, f) })).sort((a, b) => b.score - a.score);
    const top = ranked[0];
    const hit = top.score >= THRESHOLD ? `${top.l.id}|${f.id}` : null;
    if (hit) predicted.push(hit);
    rows.push({
      found: f.id,
      best: top.l.id,
      score: +top.score.toFixed(2),
      predicted: Boolean(hit),
      correct: hit ? truth.has(hit) : null
    });
  }
  const tp = predicted.filter((p) => truth.has(p)).length;
  const precision = predicted.length ? tp / predicted.length : 0;
  const recall = tp / truth.size;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const result = {
    set: HOLDOUT ? 'holdout' : 'dev',
    threshold: THRESHOLD,
    lost: lost.length,
    found: found.length,
    truePairs: truth.size,
    predicted: predicted.length,
    truePositives: tp,
    falsePositives: predicted.length - tp,
    falseNegatives: truth.size - tp,
    precision: +precision.toFixed(3),
    recall: +recall.toFixed(3),
    f1: +f1.toFixed(3)
  };

  // Regression gate used by CI: fail if accuracy drops below the floor.
  if (process.argv.includes('--check')) {
    const ok = result.recall >= 0.9 && result.precision >= 0.75;
    console.log(
      `${ok ? 'PASS' : 'FAIL'} ${result.set}: precision ${result.precision} (min 0.75), recall ${result.recall} (min 0.9)`
    );
    if (!ok) process.exit(1);
    return;
  }
  if (process.argv.includes('--json')) return console.log(JSON.stringify({ result, rows }, null, 2));
  console.table(rows);
  console.log(result);
  const bad = rows.filter(
    (r) => r.correct === false || (r.correct === null && data.truePairs.some(([, f]) => f === r.found))
  );
  if (bad.length)
    console.log('Misses / errors:', bad.map((b) => `${b.found}->${b.best} (${b.score})`).join(', '));
})();
