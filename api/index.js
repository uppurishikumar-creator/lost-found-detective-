/**
 * Vercel entry point: serves every /api/* request through the same Express app
 * that `npm start` runs. Static files in public/ are served by Vercel's CDN.
 *
 * Serverless requests can land on different instances, so state is loaded from
 * (and, after writes, saved to) shared storage when it is configured.
 */
const { createApp } = require('../src/server');
const { createPersistence } = require('../src/persistence');

const { app, store, ready } = createApp({ seed: true });
const persistence = createPersistence(store);
app.locals.persistence = persistence;
let started = false;

/** Makes sure this instance holds the latest shared state before serving a request. */
async function sync() {
  await ready;
  const found = await persistence.load();
  if (!started) {
    started = true;
    if (!found) await persistence.save(); // first instance publishes the demo data
  }
}

module.exports = async (req, res) => {
  await sync();
  if (req.method !== 'GET' && persistence.enabled) {
    // Save before the response is flushed so the next instance sees the change.
    const end = res.end.bind(res);
    res.end = (...args) => {
      persistence.save().finally(() => end(...args));
      return res;
    };
  }
  return app(req, res);
};
