/**
 * Vercel entry point: serves every /api/* request through the same Express app
 * that `npm start` runs. Static files in public/ are served by Vercel's CDN.
 */
const { createApp } = require('../src/server');

const { app, ready } = createApp({ seed: true });

module.exports = async (req, res) => {
  await ready; // demo data is seeded once per warm instance
  return app(req, res);
};
