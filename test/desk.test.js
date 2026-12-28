import test from 'node:test'; import assert from 'node:assert/strict';
import { Market, adjust, readBars } from '../src/nse.js'; import { MEASURES, atr, charges, testRule, trade } from '../src/lab.js'; import { LIMITS, makePlan, record, settle } from '../src/plan.js'; import { Mind, readJSON } from '../src/mind.js'; import { Meeting, newState } from '../src/meeting.js'; import { Recall, memories } from '../src/recall.js'; import { splice } from '../src/library.js'; import { act, mergeLearning } from '../src/book.js';
// Made-up series, used only to check the arithmetic.
const day = (i) => new Date(Date.UTC(2023, 0, 2) + i * 86_400_000).toISOString().slice(0, 10), bar = (i, c, x = {}) => ({ d: day(i), o: c, h: c * 1.01, l: c * 0.99, c, v: 5e6, ...x });
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, walk = (n = 420, p = 500) => Array.from({ length: n }, (_, i) => bar(i, (p *= 1 + (rnd() - 0.5) * 0.03)));
const DATA = Object.fromEntries(['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'].map((s) => [s, walk()])), INDEX = walk().map(({ d, c }) => ({ d, c })), CO = Object.fromEntries(Object.keys(DATA).map((s) => [s, { name: s, sector: s }]));

test('a split and a bonus on the same day are both scaled out', () => { const raw = [bar(0, 1000), bar(1, 100), bar(2, 101)], { bars } = adjust(raw, [{ exDate: day(1), actionType: 'BONUS', purpose: 'Bonus 4:1', adjustmentFactor: 0.2 }, { exDate: day(1), actionType: 'SPLIT', purpose: 'Split', adjustmentFactor: 0.5 }], 'X'); assert.equal(bars[0].c, 100); assert.equal(bars.length, 3); assert.equal(raw[0].c, 1000); });
test('history before a demerger or an unexplained jump is dropped, and said', () => { const a = adjust([bar(0, 100), bar(1, 90), bar(2, 91)], [{ exDate: day(1), actionType: 'OTHER', purpose: 'Demerger', adjustmentFactor: 1 }], 'X'); assert.equal(a.bars.length, 2); assert.match(a.notes[0], /Demerger/); assert.equal(adjust([bar(0, 100), bar(1, 50)], [], 'X').bars.length, 1); });
test('a dividend changes nothing', () => assert.equal(adjust([bar(0, 100), bar(1, 99)], [{ exDate: day(1), actionType: 'DIVIDEND', purpose: 'Dividend', adjustmentFactor: 1 }], 'X').notes.length, 0));
test('a broken row stops the read', () => { assert.throws(() => readBars({ data: [{ date: day(0), open: 10, high: 9, low: 8, close: 10, volume: 1 }] }, 'X'), /broken/); assert.throws(() => readBars({}, 'X')); });
test('NSE is asked only once for the same thing', async () => { let n = 0; const m = new Market(async () => { n++; return { x: 1 }; }); await Promise.all([m.mood(), m.mood()]); assert.equal(n, 1); });

test('a measure never looks ahead', () => { const b = walk(300); for (const [k, [, f]] of Object.entries(MEASURES)) if (f) assert.equal(f(b, 200, 20), f(b.slice(0, 201), 200, 20), k); assert.ok(atr(b, 200) > 0); });
test('trades fill the harsh way', () => {
  const r = { stop_pct: 5, target_pct: 10, hold_days: 3 }, b = [bar(0, 100), bar(1, 100), bar(2, 90, { o: 90, h: 91, l: 89 }), bar(3, 100), bar(4, 100)];
  assert.equal(Math.round(trade(b, 0, r, 0).net), -10); // opened below the stop, sold there
  assert.deepEqual([trade([bar(0, 100), bar(1, 100, { h: 111, l: 94 }), bar(2, 100), bar(3, 100), bar(4, 100)], 0, r, 0).how, trade([bar(0, 100), bar(1, 100, { h: 111 }), bar(2, 100), bar(3, 100), bar(4, 100)], 0, r, 0).how], ['stop', 'target']);
  assert.equal(trade(b, 3, r, 0), null);
});
test('random prices do not pass as proof, and more tries raise the bar', () => {
  const rule = { conditions: [{ measure: 'rsi', n: 5, op: '<', value: 40 }], stop_pct: 5, target_pct: 8, hold_days: 10 }, a = testRule(DATA, rule, 1), b = testRule(DATA, rule, 20);
  assert.ok(!['strong'].includes(a.grade)); assert.ok(b.luck_pct >= a.luck_pct); assert.throws(() => testRule(DATA, { ...rule, stop_pct: 50 })); assert.throws(() => testRule(DATA, { ...rule, conditions: [{ measure: 'magic', n: 5, op: '<', value: 1 }] }), /can't measure/);
});

const WIDE = { stop_pct: 5, target_pct: 20, hold_days: 20 }, proof = (over = {}) => ({ id: 'T1', idea: 'x', grade: 'strong', avg_net_pct: 1.5, why: '', matches_now: Object.keys(DATA), rule: { stop_pct: 5, target_pct: 12, hold_days: 20 }, ...over }), ask = (o = {}) => makePlan({ sym: 'AAA', test: proof(), company: CO.AAA, data: DATA, index: INDEX, settings: { capital: 200_000, perTrade: 0.01 }, ...o });
test('a plan never risks more than its limits, costs included', () => {
  const p = ask(); assert.ok(p.ok, p.why); assert.ok(p.max_loss <= 2000); assert.ok(p.value <= 0.2 * 200_000 + 1); assert.ok(p.stop < p.last_close && p.target > p.buy_up_to); assert.ok(p.reward_to_risk >= LIMITS.rewardRisk);
  assert.ok(ask({ test: proof({ grade: 'weak', rule: WIDE }) }).max_loss <= 500); assert.ok(ask({ trim: 0.5 }).max_loss <= 1000); assert.ok(ask({ trim: 9 }).max_loss <= 2000);
});
test('plans without proof, a match, room or reward are refused', () => {
  assert.match(ask({ test: null }).why, /test/); assert.match(ask({ test: proof({ grade: 'against' }) }).why, /against/); assert.match(ask({ test: proof({ matches_now: [] }) }).why, /does not meet/); assert.match(ask({ test: proof({ rule: { stop_pct: 5, target_pct: 5, hold_days: 9 } }) }).why, /minimum/);
  assert.match(ask({ trades: [{ status: 'open', sym: 'AAA', qty: 1, entry: 500, stop: 490 }] }).why, /already have/); const c = DATA.BBB.at(-1).c; assert.match(ask({ trades: [{ status: 'open', sym: 'BBB', qty: Math.ceil(6000 / (c * 0.1)), entry: c, stop: c * 0.9 }] }).why, /already risk/);
});
test('an order so small that charges eat the gain is refused', () => assert.match(ask({ test: proof({ avg_net_pct: 0.05, grade: 'weak', rule: WIDE }) }).why, /charges eat/));
test('results come from the prices the owner typed in', () => { const t = settle({ qty: 10, entry: 1000, exit: 1100, stop0: 950, odds: 60 }); assert.equal(t.pnl, Math.round((1000 - charges('buy', 10_000) - charges('sell', 11_000)) * 100) / 100); assert.equal(record([t]).odds_score, 0.16); assert.deepEqual(record([]), { closed: 0 }); });

test('the owner decides, records and guides; refused actions change nothing', () => {
  const plan = { id: 'P1', ...ask(), test: { idea: 'x' }, odds: 55 }; let s = act(newState(), 'approve', { plan, today: day(1) }); assert.throws(() => act(s, 'approve', { plan }), /already/); assert.throws(() => act(s, 'bought', { id: 'P1', price: plan.stop - 1, qty: 5 }), /below the stop/); assert.equal(s.trades[0].status, 'approved');
  s = act(s, 'bought', { id: 'P1', price: plan.last_close, qty: 5, today: day(2) }); assert.throws(() => act(s, 'stop', { id: 'P1', price: plan.stop - 1 }), /raised/); s = act(s, 'sold', { id: 'P1', price: plan.target, today: day(9) }); assert.ok(s.trades[0].pnl > 0); assert.throws(() => act(s, 'guide', { note: ' ' })); assert.throws(() => act(s, 'constructor', {}), /Unknown/);
});

// A stand-in model, for testing the plumbing only. The product has no such thing.
const RULE = { conditions: [{ measure: 'close_vs_avg', n: 5, op: '>', value: -90 }], stop_pct: 5, target_pct: 12, hold_days: 10, idea: 'always true' };
function meeting({ script = {}, state = newState(), search, budget } = {}) {
  const said = { market: () => ({ final: { view: 'neutral', report: 'r' } }), research: (n) => (n === 1 ? { calls: [{ tool: 'test_idea', args: RULE }] } : { final: { report: 'r', ideas: [] } }), risk: () => ({ final: { verdict: 'approve', objection: 'o' } }), trader: () => ({ final: { summary: 'nothing today', order: [] } }), review: () => ({ final: { lessons: [{ text: 'l', from: state.guidance.map((g) => g.id) }] } }), ...script }, count = {}, prompts = [], events = [];
  const who = (t) => Object.entries({ market: 'market analyst', research: 'swing researcher', risk: 'risk manager. Fixed', trader: 'You are the lead trader', review: 'keep the records' }).find(([, v]) => t.includes(v))[0];
  const mind = new Mind(async (m) => { const w = who(m[0].content); prompts.push([w, m]); count[w] = (count[w] ?? 0) + 1; const r = said[w](count[w], m); if (r instanceof Error) throw r; return typeof r === 'string' ? r : JSON.stringify(r); }, { budget, search: search ?? (async () => ({ text: JSON.stringify({ report: 'n', items: [{ symbol: 'AAA', what: 'real', url: 'https://a.example/1?x=2' }, { symbol: 'AAA', what: 'made up', url: 'https://b.example/2' }] }), sources: [{ url: 'https://www.a.example/1' }] })), emit: (e) => events.push(e) });
  const idx = { gainers: [], losers: [] }, market = { shares: async (s) => DATA[s], index: async () => INDEX, mood: async () => ({ benchmarks: {} }), sectors: async () => idx, notes: new Set() }; return { m: new Meeting({ mind, market, companies: CO, state, emit: (e) => events.push(e), today: day(420) }), prompts, events, state };
}
test('the JSON reader copes with chatter and rejects cut-off answers', () => { assert.deepEqual(readJSON('Sure!\n{"a":"}{","b":{"c":1}} bye'), { a: '}{', b: { c: 1 } }); assert.throws(() => readJSON('{"a":1')); assert.throws(() => readJSON('hello')); });
test('no model, no meeting: nothing is made up in its place', async () => { const { m, events } = meeting({ script: { research: () => new Error('offline') } }); await assert.rejects(m.run(), /no research report/); assert.ok(!events.some((e) => e.type === 'done')); });
test('a runaway meeting is stopped by its allowance', async () => assert.rejects(meeting({ budget: 2 }).m.run(), /AI calls/));
test('news without a link the search returned is thrown away', async () => { const { m } = meeting(); const { result } = await m.run(); assert.equal(result.reports.news.items.length, 1); assert.equal(result.reports.news.dropped, 1); });
test('a share needs a news check before it can be proposed, and Bunker Aunty can refuse', async () => {
  const out = []; const p = { tool: 'propose', args: { test_id: 'T1', symbol: 'AAA', odds: 45, why: 'w', wrong_if: 'x' } };
  const { m } = meeting({ script: { risk: () => ({ final: { verdict: 'refuse', objection: 'no' } }), trader: (n, msgs) => { out.push(msgs.at(-1).content); return n === 1 ? { calls: [p] } : n === 2 ? { calls: [{ tool: 'ask_news', args: { symbols: ['AAA'], question: 'q' } }] } : n === 3 ? { calls: [p] } : { final: { summary: 's', order: [] } }; } } });
  m.load = async function () { this.data = this.pool = DATA; this.about = 'x'; this.index = INDEX; this.asOf = INDEX.at(-1).d; this.missing = []; const add = this.tests.push.bind(this.tests); this.tests.push = (t) => add({ ...t, grade: 'strong', avg_net_pct: 1.5 }); };
  const { result } = await m.run(); assert.match(out[1], /not checked the news/); assert.match(out[3], /Bunker Aunty/); assert.equal(result.plans.length, 0); assert.equal(result.refused[0].by, 'Bunker Aunty'); await assert.rejects(m.propose({ ...p.args, odds: 90 }), /too hopeful/);
});
test('guidance becomes a lesson that names its source and reaches the lead trader', async () => {
  const state = act(newState(), 'guide', { note: 'No banks this week', today: day(1) }), { m, prompts } = meeting({ state }); await m.run(); assert.equal(state.lessons[0].from[0], 'G1'); assert.ok(prompts.find(([w]) => w === 'trader')[1][0].content.includes('[G1] No banks this week')); assert.ok(prompts.find(([w]) => w === 'trader')[1][0].content.includes('[L2]'));
});
test('what the owner did during a meeting is kept', () => { const a = act(newState(), 'guide', { note: 'one' }), after = structuredClone(a); after.guidance[0].learned = true; after.lessons.push({ id: 'L2', text: 'l', from: ['G1'] }); after.next = 3; const m = mergeLearning(act(a, 'settings', { capital: 300_000 }), after); assert.equal(m.settings.capital, 300_000); assert.equal(m.lessons.length, 1); assert.ok(m.guidance[0].learned); assert.equal(m.next, 3); });
test('new days join the library, and a split in between is scaled', () => { const old = [bar(0, 100), bar(1, 102)], out = splice(old, [bar(1, 51), bar(2, 52)]); assert.deepEqual(out.map((b) => b.c), [50, 51, 52]); assert.equal(splice(old, [bar(1, 102)]), old); assert.throws(() => splice(old, [bar(5, 9)]), /in common/); });
test('a share that left the exchange still counts as a trade', () => { const r = { stop_pct: 30, target_pct: 90, hold_days: 50 }, b = walk(30); assert.equal(trade(b, 5, r, 0, b.at(-1).d), null); assert.equal(trade(b, 5, r, 0, day(400)).out, 29); });
test('only members count: an outsider is never bought', () => { const out = Object.fromEntries(Object.entries(DATA).map(([s, b]) => [s, b.map((x) => ({ ...x, m: s !== 'AAA' }))])), r = testRule(out, { conditions: [{ measure: 'close_vs_avg', n: 5, op: '>', value: -90 }], stop_pct: 5, target_pct: 12, hold_days: 10 }); assert.ok(!r.matches_now.includes('AAA') && r.matches_now.includes('BBB')); });
test('the long memory asks Pinecone the right way and holds no prices', async () => {
  const seen = [], get = async (url, o) => { const b = o.body ? JSON.parse(o.body) : null; seen.push([url, b, o.headers['api-key']]); const j = url.endsWith('/embed') ? { data: b.inputs.map(() => ({ values: [1] })) } : url.includes('/indexes/') ? { host: 'x.example', status: { ready: true } } : url.endsWith('/query') ? { matches: [{ score: 0.9, metadata: { text: 't' } }, { score: 0.01, metadata: {} }] } : {}; return { ok: true, status: 200, json: async () => j, text: async () => '' }; }, m = new Recall({ key: 'k', get });
  await m.save([{ id: 'a', text: 'hello', kind: 'x', on: 'd' }]); assert.deepEqual(await m.find('q'), [{ text: 't', closeness: 0.9 }]); assert.ok(seen.some(([u, , k]) => u === 'https://x.example/vectors/upsert' && k === 'k'));
  const { m: desk } = meeting(), { result } = await desk.run(); assert.equal(result.memory, 'off'); const plan = { id: 'P1', name: 'A', sector: 'B', why: 'w', wrong_if: 'x', objection: 'o', last_close: 1234.5, stop: 987.6 }; assert.ok(!/1234|987/.test(JSON.stringify(memories({ ...result, plans: [plan] }))));
});
