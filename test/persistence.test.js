'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../src/server');

/** Minimal stand-in for the Redis REST endpoint (GET/SET only). */
function fakeKv() {
  const data = new Map();
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const [cmd, key, value] = JSON.parse(body);
      if (cmd === 'SET') data.set(key, value);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ result: cmd === 'GET' ? (data.get(key) ?? null) : 'OK' }));
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, port: server.address().port })));
}

test('state saved by one instance is visible to another', async () => {
  const { server, port } = await fakeKv();
  process.env.KV_REST_API_URL = `http://127.0.0.1:${port}`;
  process.env.KV_REST_API_TOKEN = 'test';
  try {
    delete require.cache[require.resolve('../src/persistence')];
    const { createPersistence } = require('../src/persistence');
    const a = createApp({ seed: true });
    const b = createApp({ seed: false });
    await Promise.all([a.ready, b.ready]);
    const pa = createPersistence(a.store);
    const pb = createPersistence(b.store);
    assert.equal(pa.enabled, true);
    assert.equal(await pb.load(), false, 'nothing saved yet');
    await pa.save();
    assert.equal(await pb.load(), true);
    assert.deepEqual(b.store.stats(), a.store.stats());
    const someCase = a.store.listCases()[0];
    assert.equal(b.store.getCase(someCase.id).id, someCase.id, 'case is found on the other instance');
  } finally {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    server.close();
  }
});

test('without configuration persistence is a harmless no-op', async () => {
  const { createPersistence } = require('../src/persistence');
  const { store } = createApp({ seed: false });
  const p = createPersistence(store);
  assert.equal(p.enabled, false);
  assert.equal(await p.load(), false);
  await p.save();
});
