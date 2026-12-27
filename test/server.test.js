import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// A stand-in for the Sprites gateway with Pinecone and Gemini behind it, shaped like their documented APIs.
const seen = [], stored = new Map(); let index = false;
const gw = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null, base = `http://127.0.0.1:${gw.address().port}`;
  seen.push({ method: req.method, url: req.url, headers: req.headers, body });
  const json = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/list') return json({ connections: [{ provider: 'pinecone', gateway_base_url: `${base}/pinecone/c1` }, { provider: 'gemini', gateway_base_url: `${base}/gemini/c2` }] });
  if (req.url === '/pinecone/c1/indexes/tiltedsouls') return index ? json({ name: 'tiltedsouls' }) : json({ error: 'missing' }, 404);
  if (req.url === '/pinecone/c1/indexes' && req.method === 'POST') { index = true; return json({}, 201); }
  if (req.url.endsWith('/vectors/upsert')) { for (const v of body.vectors) { assert.equal(v.values.length, 16); for (const m of Object.values(v.metadata)) assert.notEqual(m, null); stored.set(v.id, v); } return json({ upsertedCount: body.vectors.length }); }
  if (req.url.endsWith('/query')) return json({ matches: [...stored.values()].filter((v) => Object.entries(body.filter).every(([k, f]) => v.metadata[k] === f.$eq)).slice(0, body.topK).map((v) => ({ id: v.id, score: 0.9, metadata: v.metadata })) });
  if (req.url.includes(':generateContent')) return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ belief: 'Smells like a caller.', order: 9999, rumour: { bad: true, text: 'They hum.' }, lines: { raise: ['Hum this!'] } }) }] } }] });
  json({}, 404);
});
await new Promise((r) => gw.listen(0, r));
process.env.GATEWAY_URL = `http://127.0.0.1:${gw.address().port}`;
process.env.DATA_DIR = await mkdtemp(path.join(tmpdir(), 'souls-'));
const { server } = await import('../server.js');
await new Promise((r) => server.listen(0, r));
const site = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); gw.close(); });
const visitor = () => { let cookie = ''; return async (name, body, type = 'application/json') => {
  const r = await fetch(`${site}/api/${name}`, body === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'content-type': type }, body: JSON.stringify(body) });
  cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie; return { code: r.status, ...(await r.json()) }; }; };

test('a visitor plays, and the regulars use Pinecone and the model through the gateway', async () => {
  const v = visitor(); assert.equal((await v('state')).view.hand, 0);
  let all = [];
  for (let h = 0; h < 4; h++) { let r = await v('deal', {}); all.push(...r.events); while (r.view.phase === 'playing') { r = await v('play', { type: 'call' }); assert.equal(r.code, 200); all.push(...r.events); } }
  assert.ok(stored.size > 0); assert.ok(seen.some((s) => s.url.endsWith('/query')));
  assert.ok(seen.every((s) => !s.headers.authorization && !s.headers['api-key'] && !s.headers['x-goog-api-key']), 'no key is ever sent');
  assert.ok(all.some((e) => e.type === 'trade')); assert.ok(all.some((e) => /They hum/.test(e.text ?? '')));
  const s = await v('state'); assert.equal(s.view.hand, 4); assert.ok(s.view.beliefs.some((b) => b.text === 'Smells like a caller.'));
  assert.ok((await v('review')).decisions >= 4);
});
test('Sal works through the gateway, survives you leaving, and does a night round', async () => {
  const v = visitor(); await v('create', { name: 'Lou', buyin: 1500 }); await v('teach', { text: 'play safe', limit: 250 }); let r = await v('salIn', {}); assert.equal(r.view.sal.on, true);
  assert.equal((await v('deal', {})).code, 409); assert.equal((await v('teach', { text: 'be bold' })).code, 200);
  for (let n = 0; r.view.sal.on && n < 200; n++) { r = await v('salStep', { hurry: n > 5 }); assert.equal(r.code, 200, r.error); }
  assert.equal(r.view.sal.on, false); assert.equal(r.view.sal.reports.length, 1); assert.ok(r.view.sal.reports[0].net >= -270);
  await v('salIn', {}); r = await v('salOut', {}); assert.equal(r.view.sal.on, false);
  assert.equal((await fetch(`${site}/night`, { method: 'POST' })).status, 404);
  const { awayRound } = await import('../server.js'), { readdir, readFile, writeFile } = await import('node:fs/promises'), dir = path.join(process.env.DATA_DIR, 'viewers');
  for (const f of await readdir(dir)) { const p = path.join(dir, f), s = JSON.parse(await readFile(p, 'utf8')); s.seen -= 3_600_000; await writeFile(p, JSON.stringify(s)); }
  const sent = await awayRound({ force: true }); assert.ok(sent >= 1); assert.equal(await awayRound({ force: true }), 0, 'one shift per absence');
  const night = path.join(import.meta.dirname, '../scripts/night-shift.js'), { execFile } = await import('node:child_process');
  const out = await new Promise((ok, no) => execFile(process.execPath, [night], { env: { ...process.env, PORT: server.address().port } }, (e, o) => (e ? no(e) : ok(o)))); assert.match(out, /200/);
});
test('visitors are separate and bad requests are refused', async () => {
  const a = visitor(), b = visitor(); await a('deal', {});
  assert.equal((await b('state')).view.hand, 0);
  assert.equal((await b('play', { type: 'call' })).code, 409);
  assert.equal((await a('deal', {}, 'text/plain')).code, 415); assert.equal((await a('constructor', {})).code, 404);
  assert.equal((await fetch(`${site}/../server.js`)).status, 404); assert.equal((await fetch(`${site}/`)).status, 404 - 204);
});
