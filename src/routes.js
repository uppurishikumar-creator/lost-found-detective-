'use strict';
/** HTTP API routes. Everything here returns the public projection of the data, never secrets or contacts. */
const { Router } = require('express');
const { validateReport, ValidationError } = require('./security');
const { llmEnabled, MODEL } = require('./llm');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** List-view projection of a report. */
const summarize = (i) => ({
  id: i.id,
  kind: i.kind,
  title: i.title,
  location: i.location.name,
  when: i.when,
  category: i.fingerprint?.category,
  status: i.status,
  hasPhoto: Boolean(i.image)
});

/** @param {{ store: import('./store').Store, orch: import('./orchestrator').Orchestrator }} deps */
function createRouter({ store, orch }) {
  const api = Router();

  api.get('/health', (req, res) =>
    res.json({
      ok: true,
      storage: req.app.locals.persistence ? req.app.locals.persistence.status() : { mode: 'memory' },
      llm: llmEnabled() ? MODEL : 'heuristic-fallback',
      uptimeSec: Math.round(process.uptime())
    })
  );
  api.get('/stats', (_req, res) => res.json(store.stats()));

  const submit = (kind) =>
    wrap(async (req, res) => {
      const report = validateReport(req.body, kind);
      const { item, cases } = await orch.submit(report);
      res.status(201).json({
        id: item.id,
        fingerprint: item.fingerprint,
        cases: cases.map((c) => orch.publicCase(c)),
        trace: store.getTrace(item.id)
      });
    });
  api.post('/lost', submit('lost'));
  api.post('/found', submit('found'));

  api.get('/items', (_req, res) =>
    res.json({
      lost: store.listItems('lost', null).map(summarize),
      found: store.listItems('found', null).map(summarize)
    })
  );
  api.get('/items/:id/trace', (req, res) => {
    if (!store.getItem(req.params.id)) return res.status(404).json({ error: 'Not found' });
    res.json({ trace: store.getTrace(req.params.id) });
  });

  api.get('/cases', (_req, res) => res.json({ cases: store.listCases().map((c) => orch.publicCase(c)) }));
  api.get('/cases/:id', (req, res) => {
    const c = store.getCase(req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    res.json({ case: orch.publicCase(c), trace: store.getTrace(c.id) });
  });
  api.post(
    '/cases/:id/verify',
    wrap(async (req, res) => {
      const answers = req.body?.answers;
      if (!answers || typeof answers !== 'object')
        throw new ValidationError('answers object required', 'answers');
      const r = await orch.verify(req.params.id, answers);
      if (r.error) return res.status(r.status).json({ error: r.error });
      res.json(r);
    })
  );
  api.get('/outbox', (_req, res) => res.json({ notifications: store.outbox }));

  api.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  return api;
}

module.exports = { createRouter };
