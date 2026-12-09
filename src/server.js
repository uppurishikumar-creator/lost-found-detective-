'use strict';
const path = require('node:path');
const express = require('express');
const { Store, seedReports } = require('./store');
const { Orchestrator } = require('./orchestrator');
const { rateLimiter, securityHeaders, cleanText } = require('./security');
const { requestLogger } = require('./request-log');
const { createRouter } = require('./routes');
const { errorHandler } = require('./errors');
const { llmEnabled, MODEL } = require('./llm');

/**
 * Builds the Express app and its in-memory store.
 * @param {{ seed?: boolean }} [options] seed: load the sample reports on start-up
 */
function createApp({ seed = true } = {}) {
  const store = new Store();
  const orch = new Orchestrator(store);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Vercel and Cloud Run both sit behind a proxy
  app.use(requestLogger);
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

  app.use('/api', createRouter({ store, orch }));
  app.use(errorHandler);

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
