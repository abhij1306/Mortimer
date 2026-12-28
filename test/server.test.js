// What a stranger can reach once the page is public.
import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtemp, readFile, rm } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { after, before, test } from 'node:test';
const PORT = 18000 + Math.floor(Math.random() * 2000), at = `http://127.0.0.1:${PORT}`; let dir, child;
const post = (name, body = {}, more = {}) => fetch(`${at}/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', ...more }, body: JSON.stringify(body) });
before(async () => { dir = await mkdtemp(join(tmpdir(), 'desk-')); const { OWNER_CODE, ...env } = process.env; child = spawn(process.execPath, ['server.js'], { env: { ...env, DATA: dir, PORT }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { if (await fetch(`${at}/health`).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error('The desk did not open'); });
after(async () => { child?.kill(); await rm(dir, { recursive: true, force: true }); });
test('a stranger can watch and test, and nothing else', async () => {
  for (const name of ['say', 'shift', 'hear', 'stop', 'answer', 'setting', 'crew', 'hire', 'fire', 'confirm', 'guide', 'forget', 'share', 'newcode']) assert.equal((await post(name)).status, 401, name);
  const v = await (await post('view')).json(); assert.equal(v.owner, false); for (const k of ['account', 'mandate', 'day_budget']) { assert.ok(!(k in v.settings), k); assert.ok(!(k in v.fields), k); } assert.ok(!('spend' in v)); assert.equal((await post('view', {}, { 'sec-fetch-site': 'cross-site' })).status, 403); assert.equal((await fetch(`${at}/data/owner-code`)).status, 404);
});
test('wrong codes never lock the owner out, and a new code ends the old one', async () => {
  const code = (await readFile(join(dir, 'owner-code'), 'utf8')).trim(); let last; for (let i = 0; i < 55; i++) last = (await post('enter', { code: `no${i}` })).status; assert.equal(last, 429);
  const jar = async (c) => (await post('enter', { code: c })).headers.get('set-cookie')?.split(';')[0], owner = async (cookie) => (await (await post('view', {}, { cookie })).json()).owner, old = await jar(code); assert.equal(await owner(old), true);
  const { code: fresh } = await (await post('newcode', {}, { cookie: old })).json(); assert.notEqual(fresh, code); assert.equal(fresh.length, 24); assert.equal(await owner(old), false); assert.equal(await jar(code), undefined); assert.equal(await owner(await jar(fresh)), true);
});
test('every file the page asks for is served', async () => { const seen = new Set(), pull = async (f) => { if (seen.has(f)) return; seen.add(f); const r = await fetch(`${at}/${f}`); assert.equal(r.status, 200, f); for (const m of (await r.text()).matchAll(/^import .* from '\.\/([\w.]+)'/gm)) await pull(m[1]); }; await pull('app.js'); assert.ok(seen.size > 8); });
test('a stranger can tempt him without costing AI, and gets no private path back', async () => {
  const bad = await post('versions', { coin: '../x' }); assert.ok(bad.status >= 400 && bad.status < 500); assert.equal((await post('rounds')).status, 401); assert.equal((await post('retell', { talk: 'X1' })).status, 401); const v = await (await post('view')).json(); assert.deepEqual(Object.keys(v.pulls).sort(), ['maybe', 'nah', 'no']); });
