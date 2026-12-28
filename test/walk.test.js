import assert from 'node:assert/strict'; import { test } from 'node:test'; import { judge } from '../src/lab.js'; import { optionGrade } from '../src/agent/desk.js'; import { defaults } from '../src/settings.js'; import { walk } from '../src/walk.js'; import { bars } from './kit.js';
const rule = (value) => ({ conditions: [{ measure: 'return', n: 1, op: '<', value }], stop_pct: 5, target_pct: 25, hold_days: 3 }), rules = [['technical', 'After a dip', rule(-1)], ['technical', 'After any day', rule(50)]];
/** Prices with a real bounce after each fall, so an honest judge has something to find. */
const made = (n, seed) => { const b = bars(n, { seed, wave: 0.001 }); let c = 100; return b.map((x, i) => { const o = c; c *= i % 9 === 4 ? 0.97 : i % 9 === 5 ? 1.01 : i % 9 === 6 ? 1.035 : i % 2 ? 1.001 : 0.998; return { ...x, o, c, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * 0.999 }; }); };
const world = (n) => { const data = { BTC: made(n, 1), ETH: made(n, 2), TRX: made(n, 3) }; return { data, asOf: data.BTC.at(-1).d, now: Object.keys(data), names: { BTC: 'Bitcoin', ETH: 'Ether', TRX: 'TRON' } }; };
const st = { ...defaults(), hold_min: 2, proof: 'some' }, opt = { from: '2025-03-01' };
test('the walk through the past uses nothing from the future', async () => {
  const long = await walk(world(1300), rules, st, opt), short = await walk(world(1000), rules, st, opt); assert.ok(long.trades > 5, 'the made-up market gives it something to trade'); const all = new Map(long.line.map(([d, x]) => [d, x])); let same = 0;
  for (const [d, x] of short.line) if (all.has(d)) { same++; assert.equal(all.get(d), x, d); } assert.ok(same > 10); assert.ok(long.desk_worst_fall_pct <= 0); assert.equal(long.line[0][1], 100);
});
test('every rule faces the same bar, whenever it was tested', () => {
  const w = { trades: 200, months: 40, blocks: 30, p: 0.002, avg_net_pct: 5, edge_pct: 3, edge_first_half: 3, edge_second_half: 3 }; assert.equal(judge(w, 1).grade, 'strong'); assert.equal(judge(w, 30).grade, 'some'); assert.equal(judge(w, 200).grade, 'weak'); assert.equal(judge(w, 30).luck_pct, 6);
  const now = { trades: 90, months: 20, blocks: 15, avg_net_pct: 4, edge_pct: 2 }; assert.equal(judge({ ...w, now: { ...now, p: 0.01 } }, 1).grade_now, 'strong'); assert.equal(judge({ ...w, now: { ...now, p: 0.1 } }, 1).grade_now, 'some'); assert.equal(judge({ ...w, now: { ...now, p: 0.4 } }, 1).grade_now, 'weak'); assert.equal(judge({ ...w, now: { ...now, edge_pct: -1, p: 0.6 } }, 1).grade_now, 'against');
});
test('an option position must hold up on days like today', () => {
  const g = (grade, like) => optionGrade({ grade, on_days_like_today: { grade: like } }); assert.equal(g('some', 'some'), 'some'); assert.equal(g('some', 'against'), 'against'); assert.equal(g('against', 'weak'), 'against'); assert.equal(g('against', 'some'), 'thin'); assert.equal(g('weak', 'too few'), 'thin'); assert.equal(optionGrade({ grade: 'against' }), 'against');
});
