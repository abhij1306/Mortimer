import assert from 'node:assert/strict'; import { test } from 'node:test'; import { join } from 'node:path';
import { Purse, priceOf } from '../src/agent/money.js'; import { climate, exit, testRule } from '../src/lab.js'; import { STRUCTURES, option, price, settle } from '../src/options.js'; import { book, follow, planCoin, planOption, record } from '../src/risk.js'; import { change, check, defaults, loosens } from '../src/settings.js'; import { fromIndex } from '../src/data/vol.js'; import { SURFACE, market, temp } from './kit.js';

const RULE = { stop_pct: 20, target_pct: 100, hold_days: 60 }, proven = (coin, grade = 'strong') => ({ grade, matches_now: [coin], rule: RULE }), st = (x = {}) => ({ ...defaults(), ...x });

test('option prices agree with put-call parity and known values', () => {
  const c = option('call', 100, 100, 365, 20).price, p = option('put', 100, 100, 365, 20).price; assert.ok(Math.abs(c - 7.9656) < 0.001); assert.ok(Math.abs(c - p) < 1e-6); const a = option('call', 100, 90, 30, 60), b = option('put', 100, 90, 30, 60); assert.ok(Math.abs(a.price - b.price - 10) < 1e-6); assert.ok(Math.abs(a.delta - b.delta - 1) < 1e-9);
});
test('no option position can lose more than the largest loss it states', () => {
  for (const structure of Object.keys(STRUCTURES)) { const p = price(SURFACE, 50_000, { structure, days: 30, near_delta: 0.45, far_delta: 0.2 }); assert.ok(p.max_loss > 0); for (let s = 0; s <= 300_000; s += 250) assert.ok(settle(p.legs, s) - p.pays >= -p.max_loss - 1, `${structure} at ${s}`); if (p.max_gain !== null) for (let s = 0; s <= 300_000; s += 250) assert.ok(settle(p.legs, s) - p.pays <= p.max_gain + 1); }
});
test('a stop beats a target on the same day, and a gap fills at the open', () => { assert.deepEqual(exit({ o: 100, h: 130, l: 79, c: 110 }, 80, 120), ['stop', 80]); assert.deepEqual(exit({ o: 70, h: 75, l: 65, c: 72 }, 80, 120), ['stop', 70]); assert.equal(exit({ o: 100, h: 110, l: 90, c: 105 }, 80, 120), null); });

test('settings have floors and ceilings, and know which changes add risk', () => {
  assert.throws(() => check('risk_per_call', 9)); assert.throws(() => check('nonsense', 1)); assert.equal(check('risk_per_call', '0.5%'), 0.5); assert.deepEqual(check('never_coins', 'hype, doge'), ['HYPE', 'DOGE']); assert.throws(() => change(defaults(), 'hold_max', 2));
  assert.ok(loosens('per_coin', 10, 15)); assert.ok(!loosens('per_coin', 10, 5)); assert.ok(loosens('proof', 'some', 'weak')); assert.ok(!loosens('proof', 'some', 'strong')); assert.ok(loosens('never_coins', ['HYPE'], [])); assert.ok(!loosens('never_coins', [], ['HYPE'])); assert.ok(loosens('only_coins', ['BTC'], []));
});
test('a coin call stays inside every limit', () => {
  const m = market(), p = planCoin({ coin: 'TRX', test: proven('TRX'), m, settings: st() }); assert.ok(p.ok, p.why); assert.ok(p.risk_pct <= 1.001 && p.size_pct <= 10); const lossAtStop = (p.size_pct / 100) * (1 - p.stop / p.buy_up_to) * 100; assert.ok(lossAtStop <= p.risk_pct);
  const some = planCoin({ coin: 'TRX', test: proven('TRX', 'some'), m, settings: st() }); assert.ok(some.risk_pct <= 0.601); const half = planCoin({ coin: 'TRX', test: proven('TRX'), m, settings: st(), trim: 0.5 }); assert.ok(half.size_pct < p.size_pct);
});
test('the owner’s limits stop a call and say why', () => {
  const m = market(), no = (more, set, why) => { const r = planCoin({ coin: 'TRX', test: proven('TRX'), m, settings: st(set), ...more }); assert.equal(r.ok, false); assert.match(r.why, why); };
  no({}, { never_coins: ['TRX'] }, /never/); no({}, { only_coins: ['BTC'] }, /not on your list/); no({}, { hold_max: 30 }, /3 to 30/); no({ test: proven('TRX', 'weak') }, {}, /only "weak"/); no({ test: proven('TRX', 'against') }, { proof: 'weak' }, /not enough/); no({ test: proven('ETH') }, {}, /does not meet/); no({ test: { ...proven('TRX'), grade: 'untested' } }, { untested: false }, /switched off/);
  const open = { kind: 'coin', coin: 'ETH', size_pct: 10, risk_pct: 4, answer: 'approved', status: 'open', entry: 2000 }; no({ calls: [open] }, {}, /already risk/);
});
test('option calls are sized by their largest loss and can be switched off', () => {
  const m = market(), position = { ...price(SURFACE, m.data.BTC.at(-1).c, { structure: 'bull_put_credit', days: 30, near_delta: 0.3, far_delta: 0.15 }), past_odds_pct: 70, priced_from: m.asOf }, go = (set, grade = 'thin') => planOption({ position, test: { grade }, m, settings: st(set) }); const p = go({}); assert.ok(p.ok, p.why); assert.ok(p.risk_pct <= 0.25);
  assert.match(go({ options: false }).why, /switched off/); assert.match(go({ sell_options: false }).why, /collect premium/); assert.equal(go({}, 'against').ok, false);
});
test('the book adds up risk and shocks across coins and options', () => {
  const m = market(), a = { kind: 'coin', coin: 'ETH', size_pct: 10, risk_pct: 1, answer: 'approved', status: 'open' }, b = { ...a, coin: 'TRX', size_pct: 5 }, r = book([a, b, { ...a, answer: 'rejected' }], m, st()); assert.equal(r.calls, 2); assert.equal(r.invested_pct, 15); assert.ok(r.shocks['-25'] < r.shocks['-10'] && r.shocks['-10'] < 0 && r.shocks['25'] > 0);
});
test('a call is only scored on prices after it was made', () => {
  const m = market(100), at = 90, d = m.data.TRX[at].d, mk = (x) => ({ id: 'C1', by: 'technical', kind: 'coin', coin: 'TRX', made_on: d, answer: 'approved', status: 'waiting', buy_up_to: 1, stop: 0.01, target: 9, hold_days: 5, size_pct: 5, risk_pct: 1, odds: 40, ...x }), c = mk(); follow([c], m); assert.equal(c.opened, d); assert.equal(c.entry, m.data.TRX[at].c); assert.equal(c.status, 'closed'); assert.equal(c.how, 'time'); assert.equal(c.closed, m.data.TRX[at + 5].d);
  const missed = mk({ buy_up_to: 0.0001, stop: 0.00001 }); follow([missed], m); assert.equal(missed.status, 'missed'); const later = mk({ made_on: '2030-01-01' }); follow([later], m); assert.equal(later.status, 'waiting'); const r = record([c, missed]); assert.equal(r.approved.closed, 1); assert.equal(r.by_specialist.technical.closed, 1);
});
test('AI spending is priced from real use, kept on disk, and stopped at both limits', async () => {
  assert.ok(Math.abs(priceOf({ input_tokens: 1e6, output_tokens: 1e6 }, 'claude-sonnet-5-6') - 12) < 1e-9); assert.ok(Math.abs(priceOf({ server_tool_use: { web_search_requests: 3 } }, 'claude-sonnet-5-6') - 0.03) < 1e-9);
  const f = join(await temp(), 'purse.json'), p = new Purse(f, { total: 5 }); await Promise.all([p.add(1), p.add(1), p.add(1)]); assert.equal((await new Purse(f).read()).usd, 3); await p.check(4); await assert.rejects(p.check(3), { code: 'budget' }); await p.add(2); await assert.rejects(p.check(99), /whole AI budget/);
});
test('the old volatility index is brought down to what options near the price cost, once', () => { assert.deepEqual(fromIndex(50), { terms: { 30: [44, 0, 1.54] }, index: 50 }); });
test('a call is judged by markets like today’s, not by the best grade a rule ever earned', () => {
  const m = market(), was = { ...proven('TRX'), grade_now: 'against', now: { why: 'It lost money while Bitcoin was falling.' } }, r = planCoin({ coin: 'TRX', test: was, m, settings: st() }); assert.equal(r.ok, false); assert.match(r.why, /lost money while Bitcoin was falling/);
  const some = planCoin({ coin: 'TRX', test: { ...was, grade_now: 'some' }, m, settings: st() }); assert.ok(some.ok, some.why); assert.equal(some.proof, 'some'); assert.ok(some.risk_pct <= 0.601);
});
test('evidence is split by market with nothing from the future, and is never better than the whole record', () => {
  const m = market(), turn = 450; m.data.BTC.forEach((b, i) => { const c = i < turn ? 100 + i : 100 + turn - (i - turn) * 0.9; Object.assign(b, { o: c, c, h: c * 1.01, l: c * 0.99 }); });
  const all = climate(m.data.BTC), cut = climate(m.data.BTC.slice(0, 600)); for (const d in cut) assert.equal(cut[d], all[d]); const today = m.data.BTC.at(-1).d; assert.equal(all[today], 'below'); assert.equal(all[m.data.BTC[400].d], 'above');
  const RANK = { against: 0, 'too few': 0, weak: 1, some: 2, strong: 3 }; for (const [op, value] of [['>', 0], ['<', 0]]) { const r = testRule(m.data, { conditions: [{ measure: 'close_vs_avg', n: 20, op, value }], stop_pct: 10, target_pct: 20, hold_days: 10 }, 1, { all: true }); assert.ok(r.trades > 5); assert.ok(RANK[r.grade_now] <= RANK[r.grade]); if (r.now) assert.equal(r.now.trades, r.all.filter((t) => all[t.d] === 'below').length); }
});
