import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtemp } from 'node:fs/promises';
import { CoinMetrics, MEMBERS, addRows, isCopy, refresh, toBars, today } from '../src/coins.js'; import { MEASURES, readRule, roundTrip, testRule, trade } from '../src/lab.js'; import { LIMITS, follow, makePlan, record } from '../src/plan.js'; import { Mind, readJSON } from '../src/mind.js'; import { Meeting, newState } from '../src/meeting.js'; import { Recall, memories } from '../src/recall.js'; import { act, mergeMeeting } from '../src/book.js';
// Made-up series, used only to check the arithmetic.
const day = (i) => new Date(Date.UTC(2023, 0, 2) + i * 86_400_000).toISOString().slice(0, 10), bar = (i, c, x = {}) => ({ d: day(i), c, v: 5e7, m: true, ...x });
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, walk = (n = 500, p = 500) => Array.from({ length: n }, (_, i) => bar(i, (p *= 1 + (rnd() - 0.5) * 0.06)));
const SYMS = ['BTC', ...Array.from({ length: 17 }, (_, i) => `C${String.fromCharCode(65 + i)}`)], DATA = Object.fromEntries(SYMS.map((s) => [s, walk()])), INDEX = DATA.BTC, NAMES = Object.fromEntries(SYMS.map((s) => [s, s]));

test('the library takes rows as they come, fills a missing day and never rewrites the past', () => {
  const row = (asset, i, p) => ({ asset, time: `${day(i)}T00:00:00Z`, PriceUSD: String(p), volume_reported_spot_usd_1d: '7' }), l = addRows({ coins: {} }, [row('btc', 0, 1), row('btc', 1, 2), row('btc', 3, 4), row('btc', 3, 5), { asset: 'x', time: `${day(0)}T00:00:00Z`, PriceUSD: null }]);
  assert.deepEqual(l.coins.btc.c, [1, 2, 2, 5]); assert.deepEqual(l.coins.btc.v, [7, 7, 0, 7]); assert.equal(l.coins.x, undefined);
});
test('copies, stablecoins, wrapped coins and impossible jumps are kept out; a collapsed coin is kept in', () => {
  assert.ok(isCopy('usdc_eth') && isCopy('aaplx_sol') && isCopy('arb_arb.eth') && isCopy('usdc.e_op.eth')); assert.ok(!isCopy('btc') && !isCopy('sky_sky'));
  const n = 600, from = Math.round(Date.parse(day(0)) / 86_400_000), c = (f) => { let p = 100; return { from, c: Array.from({ length: n }, (_, i) => f(i, (p *= 1 + (rnd() - 0.5) * 0.08))), v: Array(n).fill(2e7) }; }, btc = c((_, p) => p), coins = { btc, eth: c((_, p) => p), usdx: c((i) => 1 + (i % 2) * 1e-4), wbtc: { ...btc, c: btc.c.map((x) => x * 1.001) }, dead: c((i, p) => (i < 500 ? p : p / 1e4)), glitch: c((i, p) => (i < 100 ? p / 1000 : p)) };
  const r = toBars({ coins, names: { btc: 'Bitcoin' }, last: day(n - 1) }); assert.deepEqual(r.wrapped, ['wbtc']); assert.deepEqual(Object.keys(r.data).sort(), ['BTC', 'DEAD', 'ETH', 'GLITCH']); assert.equal(r.data.GLITCH[0].d, day(100)); assert.equal(r.data.DEAD.length, n); assert.equal(r.names.BTC, 'Bitcoin'); assert.ok(!r.data.BTC[179].m && r.data.BTC[190].m);
  assert.ok(today(r.data, r.asOf).includes('BTC')); const many = Object.fromEntries(Array.from({ length: MEMBERS + 9 }, (_, i) => [`k${i}`, { ...c((_, p) => p), v: Array(n).fill(1e7 + i * 1e6) }])); assert.equal(today(toBars({ coins: { btc, ...many }, names: {}, last: day(n - 1) }).data, day(n - 1)).length, MEMBERS);
});
test('prices are fetched once a day, page by page, and an outage is said plainly', async () => {
  const f = `${await mkdtemp('/tmp/coins-')}/p.json`, asked = [], ok = (j) => ({ ok: true, json: async () => j }), now = Date.parse(day(3)) + 3_600_000, row = (i) => ({ asset: 'btc', time: `${day(i)}T00:00:00Z`, PriceUSD: '5' });
  const get = async (u) => { asked.push(u); return u.includes('catalog') ? ok({ data: [{ asset: 'btc' }, { asset: 'usdc_eth' }] }) : u.includes('reference') ? ok({ data: [{ asset: 'btc', full_name: 'Bitcoin' }] }) : u === 'next' ? ok({ data: [row(2)] }) : ok({ data: [row(0), row(1)], next_page_url: 'next' }); };
  const l = await refresh(f, { source: new CoinMetrics({ get, pause: 0 }), now }); assert.equal(l.last, day(2)); assert.equal(l.names.btc, 'Bitcoin'); const n = asked.length; await refresh(f, { source: new CoinMetrics({ get, pause: 0 }), now }); assert.equal(asked.length, n);
  await assert.rejects(new CoinMetrics({ get: async () => ({ ok: false, status: 403 }), pause: 0 }).ids(), /didn't answer.*403/);
});

test('a measure never looks ahead', () => { const b = walk(300); for (const [k, [, f]] of Object.entries(MEASURES)) if (f) assert.equal(f(b, 200, 20), f(b.slice(0, 201), 200, 20), k); });
test('a trade ends at the first close past the stop or target, however far past it is', () => {
  const r = { stop_pct: 20, target_pct: 50, hold_days: 3 }, b = (...c) => c.map((x, i) => bar(i, x)), cost = roundTrip * 100, near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} is not ${y}`);
  const crash = trade(b(100, 85, 40, 90, 90), 0, r); near(crash.net, -60 - cost); assert.equal(crash.how, 'stop'); assert.deepEqual([trade(b(100, 160, 90, 90), 0, r).how, trade(b(100, 101, 102, 103), 0, r).how], ['target', 'time']); assert.equal(trade(b(100, 101), 0, r), null);
  near(trade(b(100, 90, 85), 0, r, day(400)).net, -15 - cost); // a coin that vanished is sold at its last price
});
test('random prices do not pass as proof, and more tries raise the bar', () => {
  const rule = { conditions: [{ measure: 'rsi', n: 5, op: '<', value: 40 }], stop_pct: 10, target_pct: 20, hold_days: 10 }, a = testRule(DATA, rule, 1), b = testRule(DATA, rule, 20); assert.notEqual(a.grade, 'strong'); assert.ok(b.luck_pct >= a.luck_pct);
  assert.throws(() => readRule({ ...rule, stop_pct: 60 })); assert.throws(() => readRule({ ...rule, conditions: [{ measure: 'magic', n: 5, op: '<', value: 1 }] }), /can't measure/); assert.throws(() => readRule({ ...rule, conditions: [] }));
});
test('a coin outside the most traded group is never bought in a test', () => { const d = { ...DATA, CA: DATA.CA.map((x) => ({ ...x, m: false })) }, r = testRule(d, { conditions: [{ measure: 'close_vs_avg', n: 5, op: '>', value: -90 }], stop_pct: 10, target_pct: 20, hold_days: 10 }); assert.ok(!r.matches_now.includes('CA') && r.matches_now.includes('CB')); });
test('a rule can depend on Bitcoin’s own trend', () => { const c = (op) => testRule(DATA, { conditions: [{ measure: 'btc_vs_avg', n: 50, op, value: 0 }], stop_pct: 20, target_pct: 40, hold_days: 10 }).matches_now.length; assert.deepEqual([c('>'), c('<')].sort((a, b) => a - b), [0, SYMS.length]); });

const proof = (over = {}) => ({ id: 'T1', idea: 'x', grade: 'strong', avg_net_pct: 4, why: '', won_pct: 45, usual_win_pct: 30, usual_loss_pct: -18, matches_now: SYMS, rule: { stop_pct: 20, target_pct: 80, hold_days: 30 }, ...over }), ask = (o = {}) => makePlan({ sym: 'CA', test: proof(), name: 'CA', data: DATA, index: INDEX, settings: { capital: 10_000, perTrade: 0.01 }, ...o });
test('a plan never risks more than its limits, costs included', () => {
  const p = ask(); assert.ok(p.ok, p.why); assert.ok(p.max_loss <= 100.01); assert.ok(p.value <= 1000); assert.ok(p.stop < p.last_close && p.target > p.buy_up_to && p.reward_to_risk >= LIMITS.rewardRisk); assert.ok(Math.abs(p.max_loss - (p.value - (p.value * p.stop) / p.buy_up_to + 0.005 * (p.value + (p.value * p.stop) / p.buy_up_to))) < 0.02);
  assert.ok(ask({ test: proof({ grade: 'weak' }) }).max_loss <= 25.01); assert.ok(ask({ trim: 0.5 }).max_loss <= 50.01); assert.ok(ask({ trim: 9 }).max_loss <= 100.01);
});
test('plans without proof, a match, room or reward are refused', () => {
  assert.match(ask({ test: null }).why, /test/); assert.match(ask({ test: proof({ grade: 'against' }) }).why, /against/); assert.match(ask({ test: proof({ matches_now: [] }) }).why, /does not meet/); assert.match(ask({ test: proof({ rule: { stop_pct: 20, target_pct: 21, hold_days: 9 } }) }).why, /minimum/);
  const run = (sym, value) => ({ sym, value, entry: DATA[sym].at(-1).c, stop: DATA[sym].at(-1).c * 0.7, status: 'open', answer: 'approved' }); assert.match(ask({ trades: [run('CA', 100)] }).why, /already/); assert.match(ask({ trades: [run('CB', 1000)] }).why, /already risk/); assert.ok(ask({ trades: [{ ...run('CB', 1000), answer: 'rejected' }] }).ok);
});
test('a call starts at the first close after the meeting and is scored after costs', () => {
  const data = { X: [100, 100, 110, 130, 70, 75].map((c, i) => bar(i, c)) }, call = (o = {}) => ({ id: 'P1', sym: 'X', made_on: day(2), status: 'waiting', buy_up_to: 112, stop: 80, target: 200, hold_days: 10, value: 1000, max_loss: 1, odds: 40, answer: 'approved', ...o });
  const a = call(); follow([a], { X: data.X.slice(0, 2) }); assert.equal(a.status, 'waiting'); follow([a], data); assert.deepEqual([a.entry, a.status, a.exit, a.how, a.closed], [110, 'closed', 70, 'stop', day(4)]); assert.equal(a.result_pct, Math.round((70 / 110 - 1 - roundTrip) * 10_000) / 100); assert.equal(a.profit, Math.round(10 * a.result_pct * 100) / 100);
  const high = call({ buy_up_to: 105 }); follow([high], data); assert.equal(high.status, 'missed'); const timed = call({ hold_days: 1, answer: null }); follow([timed], data); assert.equal(timed.how, 'time'); const r = record([a, timed, high]); assert.deepEqual([r.approved.closed, r.approved.won, r.not_approved.closed, r.not_approved.won], [1, 0, 1, 1]); const before = JSON.stringify(a); follow([a], data); assert.equal(JSON.stringify(a), before);
});
test('the owner answers and guides; refused actions change nothing', () => {
  const s0 = { ...newState(), trades: [{ id: 'P1', status: 'waiting', answer: null }] }; let s = act(s0, 'reject', { id: 'P1', note: ' too  risky ' }); assert.equal(s.trades[0].note, 'too risky'); assert.equal(s0.trades[0].answer, null); s = act(act(s, 'undo', { id: 'P1' }), 'approve', { id: 'P1' }); assert.equal(s.trades[0].answer, 'approved'); s.trades[0].status = 'open';
  assert.throws(() => act(s, 'undo', { id: 'P1' }), /already fixed/); assert.throws(() => act(s, 'approve', { id: 'P9' }), /no longer/); assert.throws(() => act(s, 'guide', { note: ' ' })); assert.throws(() => act(s, 'constructor', {}), /Unknown/); assert.throws(() => act(s, 'settings', { perTrade: 0.5 }));
});
test('what the owner did during a meeting is kept', () => {
  const before = act({ ...newState(), trades: [{ id: 'P9', status: 'waiting', answer: null }] }, 'guide', { note: 'one' }), after = structuredClone(before); after.guidance[0].learned = true; after.lessons.push({ id: 'L2', text: 'l', from: ['G1'] }); after.trades.push({ id: 'P3', status: 'waiting', answer: null }); after.next = 4;
  const m = mergeMeeting(act(act(act(before, 'settings', { perTrade: 0.02 }), 'approve', { id: 'P9' }), 'guide', { note: 'two' }), after); assert.equal(m.settings.perTrade, 0.02); assert.equal(m.trades[0].answer, 'approved'); assert.equal(m.trades.length, 2); assert.deepEqual(m.guidance.map((g) => g.text), ['one', 'two']); assert.ok(m.guidance[0].learned); assert.equal(m.lessons.length, 1); const ids = [...m.guidance, ...m.lessons, ...m.trades].map((x) => x.id); assert.equal(new Set(ids).size, ids.length);
});

// A stand-in model, for testing the plumbing only. The product has no such thing.
const RULE = { conditions: [{ measure: 'close_vs_avg', n: 5, op: '>', value: -90 }], stop_pct: 20, target_pct: 80, hold_days: 10, idea: 'always true' };
function meeting({ script = {}, state = newState(), search, budget, asOf = day(499) } = {}) {
  const said = { market: () => ({ final: { view: 'neutral', report: 'r' } }), research: (n) => (n === 1 ? { calls: [{ tool: 'test_idea', args: RULE }] } : { final: { report: 'r', ideas: [] } }), risk: () => ({ final: { verdict: 'approve', objection: 'o' } }), trader: () => ({ final: { summary: 'nothing today', order: [] } }), review: () => ({ final: { lessons: [{ text: 'l', from: state.guidance.map((g) => g.id) }] } }), ...script }, count = {}, prompts = [], events = [];
  const who = (t) => Object.entries({ market: 'You are the market analyst', research: 'You are the researcher', risk: 'risk manager. Fixed', trader: 'You are the lead trader', review: 'keep the records' }).find(([, v]) => t.includes(v))[0];
  const mind = new Mind(async (m) => { const w = who(m[0].content); prompts.push([w, m]); count[w] = (count[w] ?? 0) + 1; const r = said[w](count[w], m); if (r instanceof Error) throw r; return typeof r === 'string' ? r : JSON.stringify(r); }, { budget, search: search ?? (async () => ({ text: JSON.stringify({ report: 'n', items: [{ symbol: 'CA', what: 'real', url: 'https://a.example/1?x=2' }, { symbol: 'CA', what: 'made up', url: 'https://b.example/2' }] }), sources: [{ url: 'https://www.a.example/1' }] })), emit: (e) => events.push(e) });
  return { m: new Meeting({ mind, coins: async () => ({ data: DATA, asOf, names: NAMES }), state, emit: (e) => events.push(e), today: day(500) }), prompts, events, state };
}
const strong = (m) => { const load = m.load; m.load = async function () { await load.call(this); const add = this.tests.push.bind(this.tests); this.tests.push = (t) => add({ ...t, grade: 'strong', avg_net_pct: 4, won_pct: 45, usual_win_pct: 30, usual_loss_pct: -18 }); }; return m; };
test('the JSON reader copes with chatter and rejects cut-off answers', () => { assert.deepEqual(readJSON('Sure!\n{"a":"}{","b":{"c":1}} bye'), { a: '}{', b: { c: 1 } }); assert.throws(() => readJSON('{"a":1')); assert.throws(() => readJSON('hello')); });
test('no model, no meeting: nothing is made up in its place', async () => { const { m, events } = meeting({ script: { research: () => new Error('offline') } }); await assert.rejects(m.run(), /no research report/); assert.ok(!events.some((e) => e.type === 'done')); });
test('old prices stop the meeting', async () => assert.rejects(meeting({ asOf: day(490) }).m.run(), /Only 0 coins|too old/));
test('a runaway meeting is stopped by its allowance', async () => assert.rejects(meeting({ budget: 2 }).m.run(), /AI calls/));
test('news without a link the search returned is thrown away', async () => { const { m } = meeting(); const { result } = await m.run(); assert.equal(result.reports.news.items.length, 1); assert.equal(result.reports.news.dropped, 1); });
const PROPOSE = { tool: 'propose', args: { test_id: 'T1', symbol: 'CA', odds: 45, why: 'w', wrong_if: 'x' } }, NEWS = { tool: 'ask_news', args: { symbols: ['CA'], question: 'q' } };
test('a coin needs a news check and honest odds, and Bunker Aunty can refuse', async () => {
  const out = [], { m, state } = meeting({ script: { risk: () => ({ final: { verdict: 'refuse', objection: 'no' } }), trader: (n, msgs) => { out.push(msgs.at(-1).content); return n === 1 ? { calls: [PROPOSE] } : n === 2 ? { calls: [NEWS] } : n === 3 ? { calls: [PROPOSE] } : { final: { summary: 's', order: [] } }; } } }); strong(m);
  const { result } = await m.run(); assert.match(out[1], /not checked the news/); assert.match(out[3], /Bunker Aunty/); assert.equal(result.plans.length, 0); assert.equal(state.trades.length, 0); assert.equal(result.refused[0].by, 'Bunker Aunty'); await assert.rejects(m.propose({ ...PROPOSE.args, odds: 90 }), /too hopeful/); await assert.rejects(m.propose({ ...PROPOSE.args, symbol: 'ZZZ' }), /not one of today/);
});
test('an accepted call waits for the owner and the next close; a dropped one leaves no trace', async () => {
  const run = async (order) => { const { m, state } = meeting({ script: { trader: (n) => (n === 1 ? { calls: [NEWS] } : n === 2 ? { calls: [PROPOSE] } : { final: { summary: 's', order } }) } }); return { ...(await strong(m).run()), state }; }, a = await run(['P1']), t = a.state.trades[0];
  assert.equal(a.result.plans[0].line.length, 180); assert.deepEqual([t.status, t.answer, t.made_on, t.entry, t.line, t.news], ['waiting', null, day(500), undefined, undefined, undefined]); const b = await run([]); assert.equal(b.state.trades.length, 0); assert.deepEqual(b.result.withdrawn, ['CA']);
});
test('guidance becomes a lesson that names its source and reaches the lead trader', async () => {
  const state = act(newState(), 'guide', { note: 'No meme coins', today: day(1) }), { m, prompts } = meeting({ state }); await m.run(); assert.equal(state.lessons[0].from[0], 'G1'); const told = prompts.find(([w]) => w === 'trader')[1][0].content; assert.ok(told.includes('[G1] No meme coins') && told.includes('[L2]'));
});
test('the long memory asks Pinecone the right way and holds no prices', async () => {
  const seen = [], get = async (url, o) => { const b = o.body ? JSON.parse(o.body) : null; seen.push([url, b, o.headers['api-key']]); const j = url.endsWith('/embed') ? { data: b.inputs.map(() => ({ values: [1] })) } : url.includes('/indexes/') ? { host: 'x.example', status: { ready: true } } : url.endsWith('/query') ? { matches: [{ score: 0.9, metadata: { text: 't' } }, { score: 0.01, metadata: {} }] } : {}; return { ok: true, status: 200, json: async () => j, text: async () => '' }; }, m = new Recall({ key: 'k', get });
  await m.save([{ id: 'a', text: 'hello', kind: 'x', on: 'd' }]); assert.deepEqual(await m.find('q'), [{ text: 't', closeness: 0.9 }]); assert.ok(seen.some(([u, , k]) => u === 'https://x.example/vectors/upsert' && k === 'k'));
  const { m: desk } = meeting(), { result } = await desk.run(); assert.equal(result.memory, 'off'); const plan = { id: 'P1', name: 'A', sym: 'B', why: 'bought at $1,234.5', wrong_if: 'x', objection: 'o', last_close: 1234.5, stop: 987.6 }; assert.ok(!/1,?234|987/.test(JSON.stringify(memories({ ...result, plans: [plan] }))));
});
