// The desk's instruments: measurements on real market data, and an honest way to test an idea on the past.
// A bar is one day of one coin: d date, c close, v dollars traded, m whether it was among the most traded that day;
// o h l candle, t share of volume bought at market; f funding %, oi open interest, ls and big longs per short; mv, ad, nf, ex from the blockchain.
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, round = (x, n = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null);
export const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };

/** What one order costs, as a share of its size: 0.4%, a usual fee for small accounts at large exchanges, and 0.1% for the price moving as you buy. Taxes are not counted. */
export const FEE = 0.004, SLIP = 0.001, roundTrip = 2 * (FEE + SLIP);

/** Mean of a value over the last n days, if at least `need` of the days have it. */
const avg = (b, i, n, f, need = 0.8) => { if (i < n - 1) return NaN; let s = 0, k = 0; for (let j = i - n + 1; j <= i; j++) { const x = f(b[j]); if (x != null) { s += x; k++; } } return k >= n * need && k ? s / k : NaN; };
/** Where today's value stands among its own last n days, 0 lowest to 100 highest. */
const place = (b, i, n, f) => { if (i < n - 1) return NaN; const now = f(b, i); if (!Number.isFinite(now)) return NaN; let under = 0, k = 0; for (let j = i - n + 1; j < i; j++) { const x = f(b, j); if (Number.isFinite(x)) { k++; if (x < now) under++; } } return k >= n * 0.7 ? (100 * under) / k : NaN; };
const width = (b, i) => { if (i < 19) return NaN; let s = 0, q = 0; for (let k = i - 19; k <= i; k++) { s += b[k].c; q += b[k].c ** 2; } const m = s / 20; return Math.sqrt(Math.max(0, q / 20 - m * m)) / m; };

/** What a condition may measure. Each uses only prices up to that day's close. */
export const MEASURES = {
  close_vs_avg: ['close, % above its n-day average', (b, i, n) => { if (i < n - 1) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += b[k].c; return (b[i].c / (s / n) - 1) * 100; }],
  return: ['% change over n days', (b, i, n) => (i < n ? NaN : (b[i].c / b[i - n].c - 1) * 100)],
  streak: ['days in a row the close has risen (above 0) or fallen (below 0); n is ignored', (b, i) => { if (i < 1) return NaN; const up = Math.sign(b[i].c - b[i - 1].c); let k = 1; while (up && i - k > 0 && Math.sign(b[i - k].c - b[i - k - 1].c) === up) k++; return up * k; }],
  from_high: ['% below the highest close of the last n days (0 means a new high, -10 means 10% under)', (b, i, n) => { if (i < n - 1) return NaN; let m = 0; for (let k = i - n + 1; k <= i; k++) m = Math.max(m, b[k].c); return (b[i].c / m - 1) * 100; }],
  rsi: ['n-day RSI, 0 to 100', (b, i, n) => { if (i < n) return NaN; let u = 0, d = 0; for (let k = i - n + 1; k <= i; k++) { const x = b[k].c - b[k - 1].c; if (x > 0) u += x; else d -= x; } return u + d ? (100 * u) / (u + d) : 50; }],
  volume_ratio: ["the day's dollars traded divided by its average over the n days before", (b, i, n) => { if (i < n) return NaN; let s = 0; for (let k = i - n; k < i; k++) s += b[k].v; return b[i].v / (s / n); }],
  daily_swing: ['typical daily move up or down over n days, %', (b, i, n) => { if (i < n) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += Math.abs(b[k].c / b[k - 1].c - 1); return (s / n) * 100; }],
  band_squeeze: ['how narrow the 20-day price band is against its own last n days, 0 narrowest to 100 widest', (b, i, n) => place(b, i, n, width)],
  vs_prior_high: ['close, % above the highest price of the n days before (above 0 is a breakout)', (b, i, n) => { if (i < n) return NaN; let m = 0; for (let k = i - n; k < i; k++) m = Math.max(m, b[k].h ?? b[k].c); return (b[i].c / m - 1) * 100; }],
  vs_prior_low: ['close, % above the lowest price of the n days before (below 0 is a breakdown)', (b, i, n) => { if (i < n) return NaN; let m = Infinity; for (let k = i - n; k < i; k++) m = Math.min(m, b[k].l ?? b[k].c); return (b[i].c / m - 1) * 100; }],
  range_place: ['where the close sits in the n-day high-low range, 0 bottom to 100 top', (b, i, n) => { if (i < n - 1) return NaN; let h = 0, l = Infinity; for (let k = i - n + 1; k <= i; k++) { h = Math.max(h, b[k].h ?? b[k].c); l = Math.min(l, b[k].l ?? b[k].c); } return h > l ? (100 * (b[i].c - l)) / (h - l) : 50; }],
  true_range: ['average daily high-low range over n days, % of price', (b, i, n) => { if (i < n - 1) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) { if (!b[k].h) return NaN; s += b[k].h / b[k].l - 1; } return (s / n) * 100; }],
  trend_gap: ['n-day average, % above the average four times as long (crossing 0 is a trend change)', (b, i, n) => { if (i < 4 * n - 1) return NaN; let f = 0, w = 0; for (let k = i - 4 * n + 1; k <= i; k++) { w += b[k].c; if (k > i - n) f += b[k].c; } return (f / n / (w / (4 * n)) - 1) * 100; }],
  market_buying: ['share of volume bought at market over n days, % (50 is even)', (b, i, n) => avg(b, i, n, (x) => x.t) * 100],
  funding: ['average daily funding rate that longs paid shorts on futures over n days, % a day', (b, i, n) => avg(b, i, n, (x) => x.f, 0.6)],
  open_interest: ['% change in futures open interest over n days (largest coins only)', (b, i, n) => (i < n || !b[i].oi || !b[i - n].oi ? NaN : (b[i].oi / b[i - n].oi - 1) * 100)],
  crowd_longs: ['how many accounts are long against its own last n days, 0 fewest to 100 most (largest coins only)', (b, i, n) => place(b, i, n, (q, k) => q[k].ls)],
  whale_longs: ['how long the biggest futures traders are against their own last n days, 0 to 100 (largest coins only)', (b, i, n) => place(b, i, n, (q, k) => q[k].big)],
  holder_profit: ['market value divided by what holders paid, on that day; n is ignored (under 1 means the average holder is losing)', (b, i) => b[i].mv ?? NaN],
  holder_profit_place: ['the same, against its own last n days, 0 lowest to 100 highest', (b, i, n) => place(b, i, n, (q, k) => q[k].mv)],
  address_growth: ['active addresses, last 7 days against the 7 days that ended n days ago, %', (b, i, n) => { const x = avg(b, i, 7, (q) => q.ad), y = i >= n ? avg(b, i - n, 7, (q) => q.ad) : NaN; return y ? (x / y - 1) * 100 : NaN; }],
  exchange_coins: ['% change over n days in coins sitting on exchanges, leaving out days that jump over 3% because those are exchanges moving their own wallets (Bitcoin and Ether only)', (b, i, n) => { if (i < n || !b[i].ex) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) { if (!b[k].ex || !b[k - 1].ex) return NaN; const x = b[k].ex / b[k - 1].ex - 1; if (Math.abs(x) <= 0.03) s += x; } return s * 100; }],
  return_rank: ['rank of its n-day change among the most traded coins that day, 0 worst to 100 best', null],
};
const OPS = { '>': (a, b) => a > b, '<': (a, b) => a < b };
/** `own` allows tools the crew built itself, named M1, M2 and so on. */
export function readRule(rule, own = false) {
  const c = rule?.conditions; if (!Array.isArray(c) || !c.length || c.length > 5) throw new Error('A rule needs 1 to 5 conditions');
  const conditions = c.map((x) => { const n = Math.round(+x.n); if (!Object.hasOwn(MEASURES, x.measure) && !(own && /^M\d+$/.test(x.measure))) throw new Error(`I can't measure "${x.measure}". I can measure: ${Object.keys(MEASURES).join(', ')}`); if (!OPS[x.op]) throw new Error('op is ">" or "<"'); if (!(n >= 1 && n <= 1460)) throw new Error('n is 1 to 1460 days'); if (!Number.isFinite(+x.value)) throw new Error('value must be a number'); return { measure: x.measure, n, op: x.op, value: +x.value, ...(x.of === 'BTC' ? { of: 'BTC' } : {}) }; });
  const stop_pct = +rule.stop_pct, target_pct = +rule.target_pct, hold_days = Math.round(+rule.hold_days);
  if (!(stop_pct >= 3 && stop_pct <= 50)) throw new Error('stop_pct is 3 to 50'); if (!(target_pct >= stop_pct && target_pct <= 500)) throw new Error('target_pct is at least stop_pct, and at most 500'); if (!(hold_days >= 2 && hold_days <= 250)) throw new Error('hold_days is 2 to 250');
  return { conditions, stop_pct, target_pct, hold_days };
}
/** Values for each day, for every coin. Ranks compare coins on the same date. */
function series(data, { measure, n, of }, built) {
  if (/^M\d+$/.test(measure)) { const v = built[measure]; if (!v) throw new Error(`There is no tool ${measure}`); if (of !== 'BTC') return v; const on = {}; data.BTC.forEach((x, i) => { on[x.d] = v.BTC[i]; }); return Object.fromEntries(Object.entries(data).map(([s, b]) => [s, b.map((x) => on[x.d] ?? NaN)])); }
  const out = {}, base = MEASURES[measure === 'return_rank' ? 'return' : measure][1];
  if (of === 'BTC') { const on = {}; data.BTC?.forEach((x, i) => { on[x.d] = base(data.BTC, i, n); }); for (const [s, b] of Object.entries(data)) out[s] = b.map((x) => on[x.d] ?? NaN); return out; }
  for (const [s, b] of Object.entries(data)) { if (measure === 'band_squeeze') { const w = b.map((_, i) => width(b, i)); out[s] = b.map((_, i) => place(b, i, n, (_, k) => w[k])); } else out[s] = b.map((_, i) => base(b, i, n)); }
  if (measure !== 'return_rank') return out;
  const days = {}; for (const [s, b] of Object.entries(data)) b.forEach((x, i) => { if (x.m !== false && Number.isFinite(out[s][i])) (days[x.d] ??= []).push([out[s][i], s, i]); });
  for (const s in out) out[s] = out[s].map(() => NaN);
  for (const rows of Object.values(days)) { if (rows.length < 5) continue; rows.sort((a, b) => a[0] - b[0]); rows.forEach(([, s, i], k) => { out[s][i] = (100 * k) / (rows.length - 1); }); }
  return out;
}
/**
 * One trade, net of costs in %. It buys at the close where the rule was met. From the next day the stop and target work on the day's real low and high.
 * If a day touches both, the stop is taken to have come first. If a day opens beyond the stop, it sells at that worse opening price.
 * Days without a candle are judged on their close alone.
 */
export function trade(b, i, { stop_pct, target_pct, hold_days }, lastDay = null, cost = roundTrip) {
  // A coin that vanished still counts: it is sold at its last price. Dropping it would hide the failures.
  if (i + hold_days >= b.length) { if (!lastDay || b.at(-1).d >= lastDay || i + 1 >= b.length) return null; hold_days = b.length - 1 - i; }
  const e = b[i].c, stop = e * (1 - stop_pct / 100), goal = e * (1 + target_pct / 100), end = (k, how, at) => ({ out: k, net: (at / e - 1 - cost) * 100, how });
  for (let k = i + 1; k <= i + hold_days; k++) { const x = exit(b[k], stop, goal); if (x) return end(k, ...x); }
  return end(i + hold_days, 'time', b[i + hold_days].c);
}
/** How a day ends a trade, if it does: ['stop' or 'target', price]. */
export function exit(x, stop, goal) {
  if (!x.h) return x.c <= stop ? ['stop', x.c] : x.c >= goal ? ['target', x.c] : null;
  if (x.l <= stop) return ['stop', Math.min(stop, x.o)]; if (x.h >= goal) return ['target', goal]; return null;
}
const tail = (t) => { const x = 1 / (1 + 0.2316419 * Math.abs(t)), p = 0.3989423 * Math.exp((-t * t) / 2) * x * (0.3193815 + x * (-0.3565638 + x * (1.781478 + x * (-1.821256 + x * 1.330274)))); return t > 0 ? p : 1 - p; };

/** Some sources publish a day or three late. For what is true today, the newest figure within that time is used; past trades never are. */
export const LATE = 3, newest = (v, i, late = LATE) => { for (let k = i; k >= Math.max(0, i - late); k--) if (Number.isFinite(v[k])) return v[k]; return NaN; };

/** Which kind of market a day belonged to, from what was known that day. */
export const climate = (btc) => { const v = btc ? MEASURES.close_vs_avg[1] : null, of = {}; if (v) for (let i = 199; i < btc.length; i++) of[btc[i].d] = v(btc, i, 200) > 0 ? 'above' : 'below'; return of; };
const LADDER = ['weak', 'some', 'strong'], calendar = (d, span) => Math.floor((+d.slice(0, 4) * 12 + +d.slice(5, 7) - 1) / span), spanOf = (hold) => Math.max(1, Math.ceil(hold / 30));
/** The chance that luck alone did this well or better. Trades that began in the same weeks count as one piece of evidence, and few pieces make luck likelier. */
function lucky(trades, span) {
  const blocks = {}; let sum = 0; for (const t of trades) { const k = calendar(t.d, span); blocks[k] = (blocks[k] ?? 0) + t.edge; sum += t.edge; } const all = Object.values(blocks), n = all.length, t = sum / Math.sqrt(all.reduce((x, y) => x + y * y, 0) || 1), df = Math.max(1, n - 1);
  return { blocks: n, p: tail((t * (1 - 1 / (4 * df))) / Math.sqrt(1 + (t * t) / (2 * df))) };
}
/** The figures a rule is judged on. `side` is the kind of market to look at separately, and `of` says which kind each day was. */
export function weigh(trades, hold, of = {}, side = null) {
  const net = trades.map((t) => t.net), edge = trades.map((t) => t.edge), mid = trades[Math.floor(trades.length / 2)].d, early = [], late = []; trades.forEach((t, i) => (t.d < mid ? early : late).push(edge[i])); const luck = lucky(trades, spanOf(hold)), avg = mean(net), e = mean(edge);
  const out = { trades: trades.length, months: new Set(trades.map((t) => t.d.slice(0, 7))).size, blocks: luck.blocks, p: luck.p, won_pct: round((net.filter((x) => x > 0).length / net.length) * 100, 0), avg_net_pct: round(avg), ordinary_pct: round(avg - e), edge_pct: round(e), edge_first_half: round(early.length ? mean(early) : 0), edge_second_half: round(mean(late)) }; if (!side) return out;
  const a = trades.filter((t) => of[t.d] === side), market = `Bitcoin ${side} its 200-day average`; if (!a.length) return { ...out, now: { market, trades: 0 } }; const n = a.map((t) => t.net), x = mean(n), y = mean(a.map((t) => t.edge)), l = lucky(a, spanOf(hold));
  return { ...out, now: { market, trades: a.length, months: new Set(a.map((t) => t.d.slice(0, 7))).size, blocks: l.blocks, p: l.p, won_pct: round((n.filter((v) => v > 0).length / n.length) * 100, 0), avg_net_pct: round(x), ordinary_pct: round(x - y), edge_pct: round(y) } };
}
/**
 * The grade, from those figures alone. `tries` is how many rules the desk has tested in all: the chance of luck is multiplied by it for every one of them, first or last,
 * because the best of thirty tries looks good by accident far more often than a single one.
 */
export function judge(w, tries = 1) {
  if (!(w.trades >= 5)) return { grade: 'too few', grade_now: 'too few', why: `Only ${w.trades} past trades. That proves nothing.` };
  const chance = Math.min(1, w.p * tries), avg = w.avg_net_pct, both = w.edge_first_half > 0 && w.edge_second_half > 0;
  const [grade, why] = avg <= 0 || w.edge_pct <= 0 ? ['against', avg <= 0 ? 'It lost money after costs.' : 'It did worse than ordinary buying of these coins.']
    : w.trades >= 60 && w.months >= 18 && w.blocks >= 12 && avg >= 0.8 && chance < 0.025 && both ? ['strong', 'It beat ordinary buying in both halves, and luck is an unlikely explanation.']
    : w.trades >= 30 && w.months >= 10 && w.blocks >= 8 && avg >= 0.4 && chance < 0.2 && both ? ['some', 'It beat ordinary buying in both halves, but luck could still explain part of it.']
    : ['weak', w.trades < 30 || w.months < 10 ? 'Too few trades or months to trust.' : !both ? 'It only worked in one half of the period.' : avg < 0.4 ? 'It beat ordinary buying, but what is left after costs is too thin to rely on.' : 'Luck explains it well enough.'];
  const seen = { grade, why, tries, luck_pct: round(chance * 100, 1), ...today(w.now, grade) }; return w.trial && !w.trial.stands && grade !== 'against' ? { ...seen, grade_now: 'retired', now: { ...seen.now, why: `This rule is retired. ${w.trial.why}` } } : seen;
}
/** The same rule, counting only trades that began in the kind of market we have today. Good years must not vouch for a rule in bad ones, so this can lower a grade and never raise it. */
function today(q, grade) {
  if (!q || !LADDER.includes(grade)) return { grade_now: grade, ...(q ? { now: q } : {}) }; if (!q.trades) return { grade_now: 'too few', now: { ...q, why: 'It has never traded in a market like this one.' } }; const lower = (k) => LADDER[Math.max(0, LADDER.indexOf(grade) - k)];
  const [g, why] = q.avg_net_pct <= 0 || q.edge_pct <= 0 ? ['against', q.avg_net_pct <= 0 ? 'In a market like this one it lost money.' : 'In a market like this one it did worse than ordinary buying.'] : q.trades < 30 || q.months < 8 ? ['weak', 'It has seldom been tried in a market like this one.'] : q.blocks >= 8 && q.p < 0.05 ? [grade, 'It also held up in markets like this one.'] : q.p < 0.2 ? [lower(1), 'It made money in markets like this one, but luck could explain that.'] : ['weak', 'It made a little in markets like this one, and luck explains it well enough.'];
  return { grade_now: g, now: { ...q, luck_pct: round(q.p * 100, 1), why } };
}
/** Every past trade a rule would have made, each next to buying ordinary coins on the same day with the same exits, so a rising market can't pass for skill. */
/** `quick` leaves out the comparison with ordinary buying, which is most of the work, and `memo` keeps measures between rules that share them. */
export function collect(data, given, built = {}, { quick = false, memo = {} } = {}) {
  const rule = readRule(given, true), vals = rule.conditions.map((c) => (memo[`${c.measure} ${c.n} ${c.of ?? ''}`] ??= series(data, c, built))), trades = [], base = {}, now = [];
  const lastDay = Object.values(data).reduce((a, b) => (b.at(-1).d > a ? b.at(-1).d : a), ''), hit = (s, i, late = 0) => data[s][i].m !== false && rule.conditions.every((c, k) => { const v = newest(vals[k][s], i, late); return Number.isFinite(v) && OPS[c.op](v, c.value); });
  const warm = Math.max(...rule.conditions.map((c) => c.n)), fits = Object.keys(data).filter((s) => vals.every((v) => v[s].some(Number.isFinite))), few = fits.length < 10, own = {};
  // A rule that only some coins can meet (futures or blockchain data) is compared with buying those coins, not the whole market.
  for (const s of fits) {
    const b = data[s], can = (i) => vals.every((v) => Number.isFinite(v[s][i]));
    if (!quick) for (let i = warm; i < b.length - 1; i++) { if (b[i].m === false || !can(i)) continue; const t = trade(b, i, rule, lastDay); if (t) (own[`${s}${b[i].d.slice(0, 4)}`] ??= []).push(t.net); if (t) for (const k of [b[i].d, b[i].d.slice(0, 7)]) (base[k] ??= []).push(t.net); }
    for (let i = warm; i < b.length - 1; i++) if (hit(s, i)) { const t = trade(b, i, rule, lastDay); if (!t) break; trades.push({ s, i, d: b[i].d, ...t }); i = t.out; }
    if (b.at(-1).d === lastDay && hit(s, b.length - 1, LATE)) now.push(s);
  }
  // Ordinary buying means any of the coins bought the same day. Comparing with the whole month would credit a rule that buys after falls for the market's own bounce.
  // With few coins, it means the same coin bought on any day of the same year.
  const avgOf = {}, ordinary = (t) => { const d = t.d, k = few ? `${t.s}${d.slice(0, 4)}` : d; return (avgOf[k] ??= mean(few ? own[k] : base[d]?.length >= 10 ? base[d] : base[d.slice(0, 7)])); };
  const usable = trades.filter((t) => quick || base[t.d.slice(0, 7)]).sort((a, b) => (a.d < b.d ? -1 : 1)); const btc = new Map((data.BTC ?? []).map((x) => [x.d, x.c])); for (const t of usable) { if (!quick) t.edge = t.net - ordinary(t); t.end = data[t.s][t.out].d; const a = btc.get(t.d), z = btc.get(t.end); if (a && z) t.btc = (z / a - 1 - roundTrip) * 100; } return { rule, trades: usable, hit, now, coins: fits.length, few, lastDay };
}
/** Rules earn their place on trades that ended before this day. Everything after it was set aside for one final look. */
export const SPLIT = '2025-01-01';
const beside = (a) => { const b = a.filter((t) => Number.isFinite(t.btc)); return b.length ? { bitcoin_pct: round(mean(b.map((t) => t.btc))), beats_bitcoin_by_pct: round(mean(b.map((t) => t.net - t.btc))) } : {}; };
/** Whether a rule earned its place before the split, and what it did afterwards, next to ordinary coins and to Bitcoin itself. */
export function trial(trades, hold) {
  const before = trades.filter((t) => t.end < SPLIT), since = trades.filter((t) => t.d >= SPLIT); if (before.length < 30) return { stands: false, why: `It had only ${before.length} finished trades before 2025, too few to earn a place.` };
  const w = weigh(before, hold), stands = w.avg_net_pct > 0 && w.edge_first_half > 0 && w.edge_second_half > 0 && w.p < 0.1, brief = (a) => (a.length ? (({ avg_net_pct, ordinary_pct, edge_pct, won_pct }) => ({ trades: a.length, avg_net_pct, ordinary_pct, edge_pct, won_pct, ...beside(a) }))(weigh(a, hold)) : { trades: 0 });
  return { stands, why: stands ? 'It earned its place on trades that ended before 2025.' : w.avg_net_pct <= 0 ? 'Before 2025 it already lost money.' : w.edge_first_half <= 0 || w.edge_second_half <= 0 ? 'Before 2025 it did not beat ordinary buying in both halves.' : 'Before 2025 luck explained it well enough.', before: brief(before), since: brief(since) };
}
/** Tests a rule on every coin given and grades it. */
export function testRule(data, given, tries = 1, { all = false, built = {} } = {}) {
  const { rule, trades, now, coins, few, lastDay } = collect(data, given, built), of = climate(data.BTC), out = { rule, coins, compared_with: few ? 'the same coins bought on any day of the same year' : 'the same coins bought on the same days', trades: trades.length, matches_now: now, ...(all ? { all: trades } : {}) };
  if (trades.length < 5) return { ...out, ...judge(out) };
  const w = weigh(trades, rule.hold_days, of, of[lastDay]), net = trades.map((t) => t.net), wins = net.filter((x) => x > 0), losses = net.filter((x) => x <= 0), dates = Object.values(data).flatMap((b) => [b[0]?.d, b.at(-1)?.d]).filter(Boolean).sort(), ended = (how) => round((trades.filter((x) => x.how === how).length / trades.length) * 100, 0);
  const tried = trial(trades, rule.hold_days); return { ...out, ...w, ...beside(trades), trial: tried, ...judge({ ...w, trial: tried }, tries), from: dates[0], to: dates.at(-1), hit_stop_pct: ended('stop'), hit_target_pct: ended('target'), usual_win_pct: wins.length ? round(mean(wins)) : null, usual_loss_pct: losses.length ? round(mean(losses)) : null, worst_pct: round(Math.min(...net)), typical_miss_pct: round(sd(net)) };
}

/** Plain facts about one coin's chart. */
export function chart(b, index = []) {
  const i = b.length - 1; if (i < 90) throw new Error('Less than three months of prices'); const m = (k, n) => round(MEASURES[k][1](b, i, n)), yr = b.slice(-366);
  return { date: b[i].d, close: sig(b[i].c), change_1d: m('return', 1), change_1w: m('return', 7), change_1m: m('return', 30), change_3m: m('return', 90), change_1y: m('return', Math.min(365, i)), vs_50day_avg: m('close_vs_avg', 50), vs_200day_avg: m('close_vs_avg', Math.min(200, i)), below_year_high: m('from_high', Math.min(365, i)), rsi14: m('rsi', 14), volume_vs_20day: m('volume_ratio', 20), daily_move_pct: m('daily_swing', 30), low_30day: sig(Math.min(...b.slice(-30).map((x) => x.c))), high_30day: sig(Math.max(...b.slice(-30).map((x) => x.c))), worst_day: round(Math.min(...yr.slice(1).map((x, k) => (x.c / yr[k].c - 1) * 100))), traded_per_day_musd: round(mean(b.slice(-30).map((x) => x.v)) / 1e6, 1), ...(index.length ? together(b, index) : {}) };
}
export const sig = (x, n = 5) => (Number.isFinite(x) ? +x.toPrecision(Math.max(n, Math.floor(Math.log10(Math.abs(x) || 1)) + 3)) : null);
const moves = (b) => Object.fromEntries(b.slice(1).map((x, k) => [x.d, x.c / b[k].c - 1]));
/** How two price series move together over the last year. */
export function together(b, other) {
  const x = moves(b.slice(-366)), y = moves(other.slice(-366)), d = Object.keys(x).filter((k) => k in y); if (d.length < 60) return { beta: null, correlation: null };
  const a = d.map((k) => x[k]), c = d.map((k) => y[k]), ma = mean(a), mc = mean(c), cov = mean(a.map((v, i) => (v - ma) * (c[i] - mc))), va = mean(a.map((v) => (v - ma) ** 2)), vc = mean(c.map((v) => (v - mc) ** 2));
  return { beta: round(cov / vc), correlation: round(cov / Math.sqrt(va * vc)) };
}
