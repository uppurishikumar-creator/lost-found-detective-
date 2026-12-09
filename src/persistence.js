'use strict';
/**
 * Optional shared storage for serverless hosting (Vercel runs each request on any
 * instance, so memory alone is not enough). Uses an Upstash/Vercel KV Redis REST
 * endpoint when configured, and does nothing otherwise.
 */
const KEY = 'lfd:state:v1';
const TTL_SECONDS = 24 * 60 * 60;

function config() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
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

  /** Loads shared state into the store. Returns true when a saved snapshot was found. */
  async function load() {
    if (!cfg) return false;
    try {
      const raw = await command(cfg, ['GET', KEY]);
      if (!raw) return false;
      store.restore(JSON.parse(raw));
      return true;
    } catch (error) {
      console.error(JSON.stringify({ severity: 'WARNING', message: `state load failed: ${error.message}` }));
      return false;
    }
  }

  async function save() {
    if (!cfg) return;
    try {
      await command(cfg, ['SET', KEY, JSON.stringify(store.snapshot()), 'EX', String(TTL_SECONDS)]);
    } catch (error) {
      console.error(JSON.stringify({ severity: 'WARNING', message: `state save failed: ${error.message}` }));
    }
  }

  return { enabled: Boolean(cfg), load, save };
}

module.exports = { createPersistence };
