'use strict';
const path = require('node:path');
const express = require('express');
const { Store, seedReports } = require('./store');
const { Orchestrator } = require('./orchestrator');
const { validateReport, rateLimiter, securityHeaders, ValidationError, cleanText } = require('./security');
const { llmEnabled, MODEL } = require('./llm');

function createApp({ seed = true } = {}) {
  const store = new Store();
  const orch = new Orchestrator(store);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Cloud Run sits behind a proxy
  // Structured request log (Cloud Logging format). Paths only: never bodies, queries or contact details.
  app.use((req, res, next) => {
    const t0 = process.hrtime.bigint();
    res.on('finish', () => {
      if (!req.path.startsWith('/api') || req.path === '/api/health') return;
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      console.log(
        JSON.stringify({
          severity: res.statusCode >= 500 ? 'ERROR' : 'INFO',
          message: `${req.method} ${req.path} ${res.statusCode}`,
          httpRequest: {
            requestMethod: req.method,
            requestUrl: req.path,
            status: res.statusCode,
            latency: `${(ms / 1000).toFixed(3)}s`
          }
        })
      );
    });
    next();
  });
  app.use(securityHeaders);
  app.use(express.json({ limit: '6mb' }));
  app.use('/api', rateLimiter({ windowMs: 60000, max: 90 }));
  // Always revalidate so UI updates show immediately (ETags keep it cheap).
  app.use(
    express.static(path.join(__dirname, '..', 'public'), {
      etag: true,
      setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache')
    })
  );

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  app.get('/api/health', (req, res) =>
    res.json({
      ok: true,
      storage: req.app.locals.persistence ? req.app.locals.persistence.status() : { mode: 'memory' },
      llm: llmEnabled() ? MODEL : 'heuristic-fallback',
      uptimeSec: Math.round(process.uptime())
    })
  );
  app.get('/api/stats', (_req, res) => res.json(store.stats()));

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
  app.post('/api/lost', submit('lost'));
  app.post('/api/found', submit('found'));

  app.get('/api/items', (_req, res) => {
    const strip = (i) => ({
      id: i.id,
      kind: i.kind,
      title: i.title,
      location: i.location.name,
      when: i.when,
      category: i.fingerprint?.category,
      status: i.status,
      hasPhoto: Boolean(i.image)
    });
    res.json({
      lost: store.listItems('lost', null).map(strip),
      found: store.listItems('found', null).map(strip)
    });
  });
  app.get('/api/items/:id/trace', (req, res) => {
    if (!store.getItem(req.params.id)) return res.status(404).json({ error: 'Not found' });
    res.json({ trace: store.getTrace(req.params.id) });
  });

  app.get('/api/cases', (_req, res) => res.json({ cases: store.listCases().map((c) => orch.publicCase(c)) }));
  app.get('/api/cases/:id', (req, res) => {
    const c = store.getCase(req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    res.json({ case: orch.publicCase(c), trace: store.getTrace(c.id) });
  });
  app.post(
    '/api/cases/:id/verify',
    wrap(async (req, res) => {
      const answers = req.body?.answers;
      if (!answers || typeof answers !== 'object')
        throw new ValidationError('answers object required', 'answers');
      const r = await orch.verify(req.params.id, answers);
      if (r.error) return res.status(r.status).json({ error: r.error });
      res.json(r);
    })
  );
  app.get('/api/outbox', (_req, res) => res.json({ notifications: store.outbox }));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, _req, res, _next) => {
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message, field: err.field });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large' });
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON' });
    if (err.status === 503) return res.status(503).json({ error: err.message });
    console.error(JSON.stringify({ severity: 'ERROR', message: cleanText(err.stack || err.message, 500) }));
    res.status(500).json({ error: 'Internal error' });
  });

  const ready = (async () => {
    if (!seed) return;
    const { found, lost } = seedReports();
    for (const r of [...found, ...lost]) await orch.submit(r);
  })();
  return { app, store, orch, ready };
}

if (require.main === module) {
  const { app, ready } = createApp();
  const port = Number(process.env.PORT || 8080);
  ready.then(() => {
    const server = app.listen(port, '0.0.0.0', () =>
      console.log(
        JSON.stringify({
          severity: 'INFO',
          message: `Lost & Found Detective on :${port} | LLM: ${llmEnabled() ? MODEL : 'heuristic fallback'}`
        })
      )
    );
    // Cloud Run sends SIGTERM before stopping an instance: finish in-flight requests, then exit.
    const stop = (sig) => {
      console.log(JSON.stringify({ severity: 'NOTICE', message: `${sig} received, shutting down` }));
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 8000).unref();
    };
    process.on('SIGTERM', () => stop('SIGTERM'));
    process.on('SIGINT', () => stop('SIGINT'));
  });
  process.on('unhandledRejection', (e) =>
    console.error(
      JSON.stringify({ severity: 'ERROR', message: `unhandledRejection: ${cleanText(e?.stack || e, 400)}` })
    )
  );
}

module.exports = { createApp };
