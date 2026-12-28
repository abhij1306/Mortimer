import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtemp, writeFile, readFile } from 'node:fs/promises'; import { createServer } from 'node:http';
import { claude, priceOf, purse } from '../src/claude-api.js'; import { gemini, limitOf } from '../src/gemini.js';
const fail = (status, m) => Object.assign(new Error(m), { status }), says = (t) => ({ candidates: [{ content: { parts: [{ text: 'secret thoughts', thought: true }, { text: t }] } }] });
test('a used-up free model hands over to the next, and none left means no answer', async () => {
  const asked = [], call = async (u) => { const m = /models\/([^:]+)/.exec(u)[1]; asked.push(m); if (m === 'a') throw fail(429, 'Quota exceeded: GenerateRequestsPerDayPerProjectPerModel'); return says('{"ok":1}'); }, g = gemini({ base: 'x', models: ['a', 'b'], call, pause: async () => {} });
  assert.equal(await g.ask([{ role: 'user', content: 'hi' }]), '{"ok":1}'); await g.ask([{ role: 'user', content: 'hi' }]); assert.deepEqual(asked, ['a', 'b', 'b']); assert.deepEqual(g.used, { b: 2, failed: 1 });
  await assert.rejects(gemini({ base: 'x', models: ['a'], call, pause: async () => {} }).ask([{ role: 'user', content: 'hi' }]), /used up/); assert.deepEqual(limitOf('PerMinute "retryDelay": "12s"'), { daily: false, ms: 13_000 });
});
test('news search hands the model only what was found, and lists those pages as the sources', async () => {
  let prompt; const call = async (u, b) => (u.endsWith('/search') ? { results: [{ title: 'T', url: 'https://n.example/1', highlights: ['c'] }] } : (prompt = b.contents[0].parts[0].text, says('{"report":"r"}'))), r = await gemini({ base: 'x', news: { name: 'exa', base: 'y' }, models: ['a'], call }).search('find', ['one', 'two']);
  assert.deepEqual(r.sources, [{ url: 'https://n.example/1' }]); assert.ok(prompt.includes('n.example/1'));
});
test('visitors can read and test rules; only the owner can answer, guide or start a meeting', async () => {
  const dir = await mkdtemp('/tmp/desk-'), trade = { id: 'P1', sym: 'AAA', name: 'A', status: 'waiting', answer: null, note: 'private words', odds: 40 }, n = 500, from = 19_000; let x = 3; const c = () => { let p = 50; return { from, c: Array.from({ length: n }, () => (p *= 1 + (((x = (x * 16807) % 2147483647) / 2147483647) - 0.5) * 0.06)), v: Array(n).fill(3e7) }; };
  await writeFile(`${dir}/desk.json`, JSON.stringify({ settings: { capital: 10_000, perTrade: 0.01 }, trades: [trade], guidance: [{ id: 'G1', text: 'private guidance: never buy the dog coins' }], lessons: [{ id: 'L1', text: 'from my words', from: ['G1'] }, { id: 'L2', text: 'open lesson', from: ['P2'] }, { id: 'L3', text: 'a lesson on my hidden reason', from: ['P1'] }], next: 5 })); await writeFile(`${dir}/last-meeting.json`, JSON.stringify({ date: 'd', as_of: 'd', used: ['G1'], summary: 'Bitcoin rose. We never buy the dog coins, so none today. G1 was followed. Nothing is worth it.', plans: [{ id: 'P1', used: ['G1'] }] }));
  await writeFile(`${dir}/prices.json`, JSON.stringify({ last: new Date((from + n - 1) * 86_400_000).toISOString().slice(0, 10), names: {}, coins: Object.fromEntries(['btc', ...Array.from({ length: 12 }, (_, i) => `k${i}`)].map((k) => [k, c()])) }));
  const gate = createServer((q, r) => r.end('{"connections":[]}')).listen(0), port = 18_000 + Math.floor(Math.random() * 9000), p = spawn(process.execPath, ['server.js'], { env: { ...process.env, DATA: dir, PORT: port, OWNER_CODE: 'right', GATEWAY_URL: `http://localhost:${gate.address().port}`, HTTP_PROXY: '', http_proxy: '' } }), at = `http://localhost:${port}`, me = { 'x-owner': 'right' };
  const post = (u, b, h = {}) => fetch(at + u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) }), yes = { name: 'approve', body: { id: 'P1' } };
  try {
    await new Promise((ok) => p.stdout.once('data', ok)); const seen = await (await fetch(`${at}/api/desk`)).text(); assert.ok(!/private|from my words|G1/.test(seen), seen); assert.ok(!/dog coins|hidden reason/.test(seen)); assert.equal(JSON.parse(seen).meeting.summary, 'Bitcoin rose. Nothing is worth it.'); assert.ok(seen.includes('open lesson')); assert.equal(JSON.parse(seen).owner, false);
    for (const [u, b] of [['/api/do', yes], ['/api/meet', {}], ['/api/ask', { q: 'hi' }]]) { assert.equal((await post(u, b)).status, 401); assert.equal((await post(u, b, { 'x-owner': 'wrong' })).status, 401); }
    assert.equal((await post('/api/do', yes, { ...me, 'sec-fetch-site': 'cross-site' })).status, 403); assert.equal((await (await post('/api/do', yes, me)).json()).state.trades[0].answer, 'approved'); assert.equal((await post('/api/do', { name: 'constructor' }, me)).status, 400); assert.equal((await post('/api/meet', {}, me)).status, 400);
    assert.ok((await (await fetch(`${at}/api/desk`, { headers: me })).text()).includes('private guidance')); assert.equal(JSON.parse(await readFile(`${dir}/desk.json`)).trades[0].answer, 'approved');
    const rule = { conditions: [{ measure: 'close_vs_avg', n: 5, op: '>', value: -90 }], stop_pct: 20, target_pct: 80, hold_days: 10 }, r = await (await post('/api/try', { rule })).json(); assert.ok(r.trades > 50, JSON.stringify(r)); assert.equal((await post('/api/try', { rule: { ...rule, stop_pct: 99 } })).status, 400);
    for (const u of ['/', '/app.js', '/link.js', '/people.js', '/team.js', '/style.css']) assert.equal((await fetch(at + u)).status, 200, u); for (const u of ['/data/desk.json', '/owner-code', '/..%2fpackage.json']) assert.equal((await fetch(at + u)).status, 404);
  } finally { p.kill(); gate.close(); }
});
const answer = (text, stop_reason = 'end_turn') => ({ beta: { messages: { stream: () => ({ finalMessage: async () => ({ stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }], usage: { input_tokens: 100_000, output_tokens: 10_000 } }) }) } } });
test('every AI call is priced, and the day limit survives a restart', async () => {
  const f = `${await mkdtemp('/tmp/purse-')}/spend.json`, ask = (n) => claude({ client: answer('{"ok":1}'), money: purse(f, 1), model: 'claude-opus-5-6' }).ask([{ role: 'user', content: n }]);
  assert.equal(priceOf({ input_tokens: 1e6, cache_creation_input_tokens: 1e6, cache_read_input_tokens: 1e6, output_tokens: 1e6 }, 'claude-opus-5-6'), 29.2);
  assert.equal(await ask('a'), '{"ok":1}'); await ask('b'); const s = await purse(f).read(); assert.deepEqual([s.calls, Math.round(s.usd * 100)], [2, 120]); await assert.rejects(ask('c'), /AI limit of \$1/);
  await assert.rejects(claude({ client: answer('', 'refusal'), money: purse(`${f}2`) }).ask([]), /declined/);
  const capped = { beta: { messages: { stream: () => ({ finalMessage: async () => { throw new Error('400 You have reached your monthly spend limit'); } }) } } }; await assert.rejects(claude({ client: capped, money: purse(`${f}3`) }).ask([]), /spending cap/);
});
