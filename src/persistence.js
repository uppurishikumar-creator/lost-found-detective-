'use strict';
/**
 * Optional shared storage for serverless hosting (Vercel runs each request on any
 * instance, so memory alone is not enough). Uses an Upstash/Vercel KV Redis REST
 * endpoint when configured, and does nothing otherwise.
 */
const KEY = 'lfd:state:v1';
const TTL_SECONDS = 24 * 60 * 60;

/** Finds a variable by suffix so a prefix such as STORAGE_ added by the host still works. */
function envBySuffix(...suffixes) {
  const name = Object.keys(process.env).find((key) => suffixes.some((suffix) => key.endsWith(suffix)));
  return name ? process.env[name] : undefined;
}

function config() {
  const url = envBySuffix('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL');
  const token = envBySuffix('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN');
  return url && token ? { url, token } : null;
}

async function command(cfg, args) {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(4000)
  });
  if (!res.ok) throw new Error(`state store responded ${res.status}`);
  return (await res.json()).result;
}

function createPersistence(store) {
  const cfg = config();
  let lastError = null;

  /** Loads shared state into the store. Returns true when a saved snapshot was found. */
  async function load() {
    if (!cfg) return false;
    try {
      const raw = await command(cfg, ['GET', KEY]);
      if (!raw) return false;
      store.restore(JSON.parse(raw));
      lastError = null;
      return true;
    } catch (error) {
      lastError = `load: ${error.message}`;
      console.error(JSON.stringify({ severity: 'WARNING', message: `state load failed: ${error.message}` }));
      return false;
    }
  }

  async function save() {
    if (!cfg) return;
    try {
      await command(cfg, ['SET', KEY, JSON.stringify(store.snapshot()), 'EX', String(TTL_SECONDS)]);
      lastError = null;
    } catch (error) {
      lastError = `save: ${error.message}`;
      console.error(JSON.stringify({ severity: 'WARNING', message: `state save failed: ${error.message}` }));
    }
  }

  /** Safe to expose: says whether shared storage is on and the last failure, never any secret. */
  const status = () => ({ mode: cfg ? 'shared' : 'memory', lastError });

  return { enabled: Boolean(cfg), load, save, status };
}

module.exports = { createPersistence };
