'use strict';
/** Structured request log (Cloud Logging format). Paths only: never bodies, queries or contact details. */

function requestLogger(req, res, next) {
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
}

module.exports = { requestLogger };
