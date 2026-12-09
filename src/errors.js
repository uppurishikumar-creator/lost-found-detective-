'use strict';
/** Final Express error handler: maps known failures to safe client messages and logs the rest. */
const { ValidationError, cleanText } = require('./security');

// Express identifies error handlers by their 4-argument signature, so `_next` must stay.
function errorHandler(err, _req, res, _next) {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message, field: err.field });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large' });
  if (err instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON' });
  if (err.status === 503) return res.status(503).json({ error: err.message });
  console.error(JSON.stringify({ severity: 'ERROR', message: cleanText(err.stack || err.message, 500) }));
  res.status(500).json({ error: 'Internal error' });
}

module.exports = { errorHandler };
