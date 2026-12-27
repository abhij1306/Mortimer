import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
let base, server, cookie, dir;
const call = (name, body, headers = {}) => fetch(`${base}/api/${name}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body && JSON.stringify(body) });
before(async () => { dir = process.env.DATA_DIR = await mkdtemp(path.join(tmpdir(), 'wool-')); process.env.GATEWAY_URL = 'http://127.0.0.1:9'; ({ server } = await import('../server.js')); await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());
test('a visitor gets a desk, and it is remembered', async () => {
  const r = await call('state'); cookie = r.headers.get('set-cookie').split(';')[0]; const { view } = await r.json(); assert.equal(view.value, 500000); assert.equal(view.real, false);
  const n = await (await call('next', {})).json(); assert.equal(n.view.day, 1); assert.ok(n.view.meetings[0].lines.length > 2); assert.equal((await (await call('state')).json()).view.day, 1);
});
test('bad requests are refused', async () => {
  assert.equal((await fetch(`${base}/api/next`, { method: 'POST', headers: { cookie }, body: '{}' })).status, 415); assert.equal((await call('nope', {})).status, 404); assert.equal((await call('settings', { risk: 'yolo' })).status, 400);
  assert.equal((await call('answer', { id: 'x', ok: true })).status, 400); assert.equal((await call('settings', { rule: 'x'.repeat(3000) })).status, 413); assert.equal((await fetch(`${base}/../server.js`)).status, 404); assert.equal((await fetch(`${base}/evening`, { method: 'POST' })).status, 404);
});
test('the evening job runs desks set to auto', async () => {
  await call('settings', { mode: 'auto' }); const key = await readFile(path.join(dir, 'evening.key'), 'utf8'); const r = await fetch(`${base}/evening`, { method: 'POST', headers: { 'x-evening-key': key } }); assert.equal((await r.json()).ran, 1); assert.equal((await (await call('state')).json()).view.day, 2);
});
