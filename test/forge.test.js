import assert from 'node:assert/strict'; import { rm } from 'node:fs/promises'; import { after, before, test } from 'node:test'; import { forge, lay } from '../src/forge.js'; import { readRule, testRule } from '../src/lab.js';
const day = (i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), make = (n, f) => Array.from({ length: n }, (_, i) => { const c = f(i); return { d: day(i), o: c, h: c * 1.02, l: c * 0.98, c, v: 1e6 }; }), data = { BTC: make(400, (i) => 100 + i), ETH: make(300, (i) => 50 + 10 * Math.sin(i / 9)) }; let table;
before(async () => { table = await lay(data); }); after(() => rm(table.dir, { recursive: true, force: true }));
const says = (code) => forge(table, code, { ms: 4000 });
test('a tool sees each day and nothing after it', async () => {
  const last = await says('(b, i) => (b.length === i + 1 && b[i + 1] === undefined ? b[i].c : -1)'); assert.deepEqual([...last.ETH], data.ETH.map((x) => x.c)); assert.equal(last.BTC.length, 400);
  const btc = await says('(b, i, btc) => btc.at(-1).d === b[i].d ? btc.length : -1'); assert.equal(btc.ETH[299], 300); assert.equal(btc.BTC[399], 400);
  const holes = await says('(b, i) => (i < 5 ? NaN : b[i].f ?? 7)'); assert.ok(Number.isNaN(holes.BTC[4])); assert.equal(holes.BTC[5], 7);
});
test('a tool cannot read files, start programs, reach the network or run forever', async () => {
  const get = "b.constructor.constructor('return process')().getBuiltinModule"; // the way out of a plain JavaScript sandbox, which the outer walls have to stop
  await assert.rejects(says(`(b) => ${get}('fs').readFileSync('/etc/passwd').length`), /restricted/); await assert.rejects(says(`(b) => ${get}('fs').writeFileSync('/tmp/x', '1') ?? 1`), /restricted/); await assert.rejects(says(`(b) => ${get}('child_process').execSync('id').length`), /restricted/);
  const nets = await says(`(b) => Object.values(${get}('os').networkInterfaces()).flat().length`).catch((e) => e); assert.ok(nets instanceof Error || nets.BTC[0] === 0); await assert.rejects(says('(b) => { for (;;) {} }'), /longer than/); await assert.rejects(says('not code at all'), /did not run/); await assert.rejects(forge(table, 'x'.repeat(5000)), /4000/);
});
test('a rule can use a built tool, and visitors cannot name one', async () => {
  const rule = { conditions: [{ measure: 'M1', n: 1, op: '>', value: 0 }], stop_pct: 10, target_pct: 20, hold_days: 10 }; assert.throws(() => readRule(rule), /can't measure/); assert.throws(() => testRule(data, rule), /no tool M1/);
  const M1 = await says('(b, i) => (i < 20 ? NaN : b[i].c - b[i - 20].c)'), r = testRule(data, rule, 1, { built: { M1 } }); assert.ok(r.trades > 0); assert.ok(r.matches_now.includes('BTC'));
});
