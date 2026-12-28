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
test('the desk saves what the owner does, uses its own copy of a plan, and refuses other sites', async () => {
  const dir = await mkdtemp('/tmp/desk-'), day = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10), plan = { id: 'P1', sym: 'AAA', name: 'A', stop: 90, target: 130, qty: 2, buy_up_to: 101, facts: {}, news: {}, test: { idea: 'i' } };
  await writeFile(`${dir}/last-meeting.json`, JSON.stringify({ date: day, plans: [plan] })); const gate = createServer((q, r) => r.end('{"connections":[]}')).listen(0), port = 18_000 + Math.floor(Math.random() * 9000);
  const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, DATA: dir, PORT: port, GATEWAY_URL: `http://localhost:${gate.address().port}`, HTTP_PROXY: '', http_proxy: '' } }), at = `http://localhost:${port}`, post = (u, b, h = {}) => fetch(at + u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
  try {
    await new Promise((ok) => p.stdout.once('data', ok)); const j = await (await post('/api/do', { name: 'approve', body: { plan: 'P1', stop: 1, today: '1999-01-01' } })).json(); assert.equal(j.state.trades[0].stop, 90); assert.equal(j.state.trades[0].answered, day);
    assert.equal((await post('/api/do', { name: 'approve', body: { plan: 'P9' } })).status, 400); assert.equal((await post('/api/do', { name: 'constructor' })).status, 400); assert.equal((await post('/api/do', { name: 'guide', body: { note: 'x' } }, { 'sec-fetch-site': 'cross-site' })).status, 403);
    assert.equal((await post('/api/meet', {})).status, 400); const d = await (await fetch(`${at}/api/desk`)).json(); assert.equal(d.mind, false); assert.equal(d.state.trades.length, 1); assert.equal(JSON.parse(await readFile(`${dir}/desk.json`)).trades.length, 1);
    for (const u of ['/', '/app.js', '/link.js', '/people.js', '/team.js', '/lab.js', '/plan.js', '/book.js', '/style.css']) assert.equal((await fetch(at + u)).status, 200, u); assert.equal((await fetch(`${at}/data/desk.json`)).status, 404);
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
