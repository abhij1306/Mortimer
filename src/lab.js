// Dr. Fallout's instruments: measurements on real prices, and an honest way to test an idea on past ones.
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, round = (x, n = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null);
export const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };

/** What one order costs, as a share of its size: 0.4%, a usual fee for small accounts at large exchanges, and 0.1% for the price moving as you buy. Taxes are not counted. */
export const FEE = 0.004, SLIP = 0.001, roundTrip = 2 * (FEE + SLIP);

/** What a condition may measure. Each uses only prices up to that day's close. */
export const MEASURES = {
  close_vs_avg: ['close, % above its n-day average', (b, i, n) => { if (i < n - 1) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += b[k].c; return (b[i].c / (s / n) - 1) * 100; }],
  return: ['% change over n days', (b, i, n) => (i < n ? NaN : (b[i].c / b[i - n].c - 1) * 100)],
  from_high: ['% below the highest close of the last n days (0 means a new high, -10 means 10% under)', (b, i, n) => { if (i < n - 1) return NaN; let m = 0; for (let k = i - n + 1; k <= i; k++) m = Math.max(m, b[k].c); return (b[i].c / m - 1) * 100; }],
  rsi: ['n-day RSI, 0 to 100', (b, i, n) => { if (i < n) return NaN; let u = 0, d = 0; for (let k = i - n + 1; k <= i; k++) { const x = b[k].c - b[k - 1].c; if (x > 0) u += x; else d -= x; } return u + d ? (100 * u) / (u + d) : 50; }],
  volume_ratio: ["the day's dollars traded divided by its average over the n days before", (b, i, n) => { if (i < n) return NaN; let s = 0; for (let k = i - n; k < i; k++) s += b[k].v; return b[i].v / (s / n); }],
  daily_swing: ['typical daily move up or down over n days, %', (b, i, n) => { if (i < n) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += Math.abs(b[k].c / b[k - 1].c - 1); return (s / n) * 100; }],
  btc_vs_avg: ["Bitcoin's distance in % from its own n-day average", null],
  return_rank: ['rank of its n-day change among the most traded coins that day, 0 worst to 100 best', null],
};
const OPS = { '>': (a, b) => a > b, '<': (a, b) => a < b };
export function readRule(rule) {
  const c = rule?.conditions; if (!Array.isArray(c) || !c.length || c.length > 5) throw new Error('A rule needs 1 to 5 conditions');
  const conditions = c.map((x) => { const n = Math.round(+x.n); if (!MEASURES[x.measure]) throw new Error(`I can't measure "${x.measure}". I can measure: ${Object.keys(MEASURES).join(', ')}`); if (!OPS[x.op]) throw new Error('op is ">" or "<"'); if (!(n >= 1 && n <= 365)) throw new Error('n is 1 to 365 days'); if (!Number.isFinite(+x.value)) throw new Error('value must be a number'); return { measure: x.measure, n, op: x.op, value: +x.value }; });
  const stop_pct = +rule.stop_pct, target_pct = +rule.target_pct, hold_days = Math.round(+rule.hold_days);
  if (!(stop_pct >= 3 && stop_pct <= 50)) throw new Error('stop_pct is 3 to 50'); if (!(target_pct >= stop_pct && target_pct <= 500)) throw new Error('target_pct is at least stop_pct, and at most 500'); if (!(hold_days >= 2 && hold_days <= 250)) throw new Error('hold_days is 2 to 250');
  return { conditions, stop_pct, target_pct, hold_days };
}
/** Values for each day, for every coin. Ranks compare coins on the same date. */
function series(data, { measure, n }) {
  const out = {}; if (measure === 'btc_vs_avg') { const btc = data.BTC, on = {}; btc?.forEach((x, i) => { on[x.d] = MEASURES.close_vs_avg[1](btc, i, n); }); for (const [s, b] of Object.entries(data)) out[s] = b.map((x) => on[x.d] ?? NaN); return out; } const base = MEASURES[measure === 'return_rank' ? 'return' : measure][1];
  for (const [s, b] of Object.entries(data)) out[s] = b.map((_, i) => base(b, i, n));
  if (measure !== 'return_rank') return out;
  const days = {}; for (const [s, b] of Object.entries(data)) b.forEach((x, i) => { if (x.m !== false && Number.isFinite(out[s][i])) (days[x.d] ??= []).push([out[s][i], s, i]); });
  for (const s in out) out[s] = out[s].map(() => NaN);
  for (const rows of Object.values(days)) { if (rows.length < 5) continue; rows.sort((a, b) => a[0] - b[0]); rows.forEach(([, s, i], k) => { out[s][i] = (100 * k) / (rows.length - 1); }); }
  return out;
}
/**
 * One trade, net of costs in %. Prices are daily closes at 00:00 UTC, so it buys at the close where the rule was met and looks once a day:
 * the first close at or under the stop, at or over the target, or after `hold_days` ends it, at that close. A crash can end far below the stop.
 */
export function trade(b, i, { stop_pct, target_pct, hold_days }, lastDay = null, cost = roundTrip) {
  // A coin that vanished still counts: it is sold at its last price. Dropping it would hide the failures.
  if (i + hold_days >= b.length) { if (!lastDay || b.at(-1).d >= lastDay || i + 1 >= b.length) return null; hold_days = b.length - 1 - i; }
  const e = b[i].c, stop = e * (1 - stop_pct / 100), goal = e * (1 + target_pct / 100), end = (k, how) => ({ out: k, net: (b[k].c / e - 1 - cost) * 100, how });
  for (let k = i + 1; k <= i + hold_days; k++) { if (b[k].c <= stop) return end(k, 'stop'); if (b[k].c >= goal) return end(k, 'target'); }
  return end(i + hold_days, 'time');
}
const tail = (t) => { const x = 1 / (1 + 0.2316419 * Math.abs(t)), p = 0.3989423 * Math.exp((-t * t) / 2) * x * (0.3193815 + x * (-0.3565638 + x * (1.781478 + x * (-1.821256 + x * 1.330274)))); return t > 0 ? p : 1 - p; };

/**
 * Tests a rule on every coin given. Each trade is compared with buying any of the most traded coins on the same day with the same exits,
 * so a rising market can't pass for skill. `tries` is how many rules were tested before this one tonight; the bar rises with it.
 */
export function testRule(data, given, tries = 1) {
  const rule = readRule(given), vals = rule.conditions.map((c) => series(data, c)), trades = [], base = {}, now = [];
  const lastDay = Object.values(data).reduce((a, b) => (b.at(-1).d > a ? b.at(-1).d : a), ''), hit = (s, i) => data[s][i].m !== false && rule.conditions.every((c, k) => { const v = vals[k][s][i]; return Number.isFinite(v) && OPS[c.op](v, c.value); });
  const warm = Math.max(...rule.conditions.map((c) => c.n));
  for (const [s, b] of Object.entries(data)) {
    for (let i = warm; i < b.length - 1; i++) { if (b[i].m === false) continue; const t = trade(b, i, rule, lastDay); if (t) for (const k of [b[i].d, b[i].d.slice(0, 7)]) (base[k] ??= []).push(t.net); }
    for (let i = warm; i < b.length - 1; i++) if (hit(s, i)) { const t = trade(b, i, rule, lastDay); if (!t) break; trades.push({ s, d: b[i].d, ...t }); i = t.out; }
    if (b.at(-1).d === lastDay && hit(s, b.length - 1)) now.push(s);
  }
  // Ordinary buying means any of the coins bought the same day. Comparing with the whole month would credit a rule that buys after falls for the market's own bounce.
  const avgOf = {}, ordinary = (d) => (avgOf[d] ??= mean(base[d]?.length >= 10 ? base[d] : base[d.slice(0, 7)]));
  const usable = trades.filter((t) => base[t.d.slice(0, 7)]), out = { rule, coins: Object.keys(data).length, trades: usable.length, tries, matches_now: now };
  if (usable.length < 5) return { ...out, grade: 'too few', why: `Only ${usable.length} past trades. That proves nothing.` };
  usable.sort((a, b) => (a.d < b.d ? -1 : 1)); const months = {}, span = Math.max(1, Math.ceil(rule.hold_days / 30)); // trades held over the same weeks count as one piece of evidence
  for (const t of usable) { t.edge = t.net - ordinary(t.d); const m = Math.floor((+t.d.slice(0, 4) * 12 + +t.d.slice(5, 7) - 1) / span); months[m] = (months[m] ?? 0) + t.edge; }
  const net = usable.map((t) => t.net), edge = usable.map((t) => t.edge), dates = Object.values(data).flatMap((b) => [b[0]?.d, b.at(-1)?.d]).filter(Boolean).sort(), mid = usable[Math.floor(usable.length / 2)].d;
  const early = edge.filter((_, i) => usable[i].d < mid), late = edge.filter((_, i) => usable[i].d >= mid), nm = new Set(usable.map((x) => x.d.slice(0, 7))).size, blocks = Object.keys(months).length, wins = net.filter((x) => x > 0), losses = net.filter((x) => x <= 0);
  const t = edge.reduce((a, b) => a + b, 0) / Math.sqrt(Object.values(months).reduce((a, x) => a + x * x, 0) || 1), chance = Math.min(1, tail(t) * tries), avg = mean(net), e = mean(edge), h1 = early.length ? mean(early) : 0, h2 = mean(late);
  const [grade, why] = avg <= 0 || e <= 0 ? ['against', avg <= 0 ? 'It lost money after costs.' : 'It did worse than buying any of these coins on the same days.']
    : usable.length >= 60 && nm >= 18 && blocks >= 12 && avg >= 0.8 && chance < 0.025 && h1 > 0 && h2 > 0 ? ['strong', 'It beat ordinary buying in both halves, and luck is an unlikely explanation.']
    : usable.length >= 30 && nm >= 10 && blocks >= 8 && avg >= 0.4 && chance < 0.2 && h1 > 0 && h2 > 0 ? ['some', 'It beat ordinary buying in both halves, but luck could still explain part of it.']
    : ['weak', usable.length < 30 || nm < 10 ? 'Too few trades or months to trust.' : h1 <= 0 || h2 <= 0 ? 'It only worked in one half of the period.' : avg < 0.4 ? 'It beat ordinary buying, but what is left after costs is too thin to rely on.' : 'Luck explains it well enough.'];
  return { ...out, grade, why, from: dates[0], to: dates.at(-1), months: nm, won_pct: round((net.filter((x) => x > 0).length / net.length) * 100, 0), avg_net_pct: round(avg), ordinary_pct: round(avg - e), edge_pct: round(e), edge_first_half: round(h1), edge_second_half: round(h2), luck_pct: round(chance * 100, 1), hit_stop_pct: round((usable.filter((x) => x.how === 'stop').length / usable.length) * 100, 0), hit_target_pct: round((usable.filter((x) => x.how === 'target').length / usable.length) * 100, 0), usual_win_pct: wins.length ? round(mean(wins)) : null, usual_loss_pct: losses.length ? round(mean(losses)) : null, worst_pct: round(Math.min(...net)), typical_miss_pct: round(sd(net)) };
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
