import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
test('a desk with real prices shows nothing without the owner key', async () => {
  Object.assign(process.env, { DATA_DIR: await mkdtemp(path.join(tmpdir(), 'wool-')), MARKET: 'fyers', OWNER_KEY: 'a-long-enough-secret', GATEWAY_URL: 'http://127.0.0.1:9' });
  const { server } = await import('../server.js'); await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const at = `http://127.0.0.1:${server.address().port}/api/`, post = (n, b, h = {}) => fetch(at + n, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
  assert.equal((await fetch(`${at}state`)).status, 401); assert.equal((await post('next', {})).status, 401); assert.equal((await post('login', { key: 'guess' })).status, 401); assert.equal((await fetch(`${at}state`, { headers: { cookie: 'owner=x' } })).status, 401);
  const ok = await post('login', { key: 'a-long-enough-secret' }); assert.equal(ok.status, 200); const r = await fetch(`${at}state`, { headers: { cookie: ok.headers.get('set-cookie').split(';')[0] } }); assert.equal(r.status, 503); assert.match((await r.json()).error, /watchlist/); server.close();
});
