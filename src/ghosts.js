// The graveyard: what really became of past trades that started out looking like yours. Coins that later died are in it.
// No model and no opinion here, only prices.
import { MEASURES, SPLIT, newest, roundTrip, sig, testRule, trade } from './lab.js';

const round = (x, n = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, middle = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const FALL = [[5, 'within 5% of its 90-day high'], [20, '5 to 20% under its 90-day high'], [40, '20 to 40% under its 90-day high'], [65, '40 to 65% under its 90-day high'], [101, 'more than 65% under its 90-day high']], SWING = [[1.5, 'very calm, moving under 1.5% a day'], [2.5, 'calm, moving 1.5 to 2.5% a day'], [4, 'moving 2.5 to 4% a day'], [6, 'rough, moving 4 to 6% a day'], [Infinity, 'violent, moving over 6% a day']];
const kind = (x, a) => a.findIndex(([top]) => x < top);

/** Four plain facts about every day of every coin, from prices up to that day only. Worked out once per load. */
export function looks(data) {
  const btc = {}, of = (b) => {
    const out = Array(b.length).fill(null); let sum = 0, move = 0; for (let i = 0; i < b.length; i++) {
      sum += b[i].c - (b[i - 200]?.c ?? 0); if (i) move += Math.abs(b[i].c / b[i - 1].c - 1); if (i > 30) move -= Math.abs(b[i - 30].c / b[i - 31].c - 1); if (i < 200) continue;
      let top = 0; for (let k = i - 89; k <= i; k++) top = Math.max(top, b[k].c); out[i] = [b[i].c > sum / 200 ? 1 : 0, kind((1 - b[i].c / top) * 100, FALL), kind((move / 30) * 100, SWING), 0];
    } return out;
  };
  const all = Object.fromEntries(Object.entries(data).map(([s, b]) => [s, of(b)])); data.BTC.forEach((x, i) => { btc[x.d] = all.BTC[i]?.[0]; });
  for (const [s, a] of Object.entries(all)) a.forEach((x, i) => { if (x) x[3] = btc[data[s][i].d] ?? null; }); return all;
}

/** The price path of one trade, in % from the entry, ending where it ended. */
function path(b, i, t) { const e = b[i].c, p = [0]; for (let k = i + 1; k <= t.out; k++) p.push(round((b[k].c / e - 1) * 100)); p[p.length - 1] = round(t.net + roundTrip * 100); return p; }

function tell(data, names, trades, lastDay) {
  const net = trades.map((t) => t.net), won = net.filter((x) => x > 0).length, by = [...trades].sort((a, b) => a.net - b.net), seen = new Set(), pick = (a, n) => { const out = []; for (const t of a) { if (out.length === n) break; if (seen.has(t.s)) continue; seen.add(t.s); out.push(t); } return out; };
  // The named dead: the losers whose coin went on to lose nearly everything within a year come first, because that is the risk an average hides.
  const fate = (t) => { if (t.fate) return t.fate; const b = data[t.s], e = b[t.i].c; let low = e, on = t.i; for (let k = t.i + 1; k <= Math.min(b.length - 1, t.i + 365); k++) if (b[k].c < low) { low = b[k].c; on = k; } return (t.fate = { fell_pct: round((low / e - 1) * 100, low / e < 0.01 ? 2 : 0), in_days: on - t.i, gone: b.at(-1).d < lastDay }); };
  const show = (t, more) => ({ coin: t.s, name: names[t.s] ?? t.s, date: data[t.s][t.i].d, result_pct: round(t.net), how: t.how, days: t.out - t.i, ...more });
  const lost = by.filter((t) => t.net <= 0), dead = pick([...lost].sort((a, b) => fate(a).fell_pct - fate(b).fell_pct), 3).map((t) => show(t, fate(t))), saved = pick([...by].reverse(), 2).filter((t) => t.net > 0).map((t) => show(t));
  const every = Math.max(1, trades.length / 260), some = new Map(); for (let k = 0; k < trades.length; k += every) some.set(trades[Math.floor(k)], 1); for (const x of [...dead, ...saved]) some.set(trades.find((t) => t.s === x.coin && data[t.s][t.i].d === x.date), 1);
  return {
    past: trades.length, coins: new Set(trades.map((t) => t.s)).size, months: new Set(trades.map((t) => data[t.s][t.i].d.slice(0, 7))).size, won, won_pct: round((100 * won) / net.length, 0), stopped: trades.filter((t) => t.how === 'stop').length, average_pct: round(mean(net)), middle_pct: round(middle(net)), worst_pct: round(by[0].net), best_pct: round(by.at(-1).net), collapsed: new Set(trades.filter((t) => fate(t).fell_pct <= -90).map((t) => t.s)).size,
    stops_by_day: trades.reduce((a, t) => { if (t.how === 'stop') a[t.out - t.i] = (a[t.out - t.i] ?? 0) + 1; return a; }, {}),
    dead, saved, paths: [...some.keys()].map((t) => ({ c: t.s, d: data[t.s][t.i].d, h: t.how, n: round(t.net), p: path(data[t.s], t.i, t) })),
  };
}

/** The coin somebody means, by symbol or name. Any coin with prices will do, also one the desk would never buy. */
export function find(m, said) {
  const x = String(said ?? '').trim(), up = x.toUpperCase(), low = x.toLowerCase(), names = Object.entries(m.names), s = m.data[up] ? up : (names.find(([, n]) => n.toLowerCase() === low) ?? names.find(([k, n]) => low.length > 3 && m.data[k] && n.toLowerCase().startsWith(low)))?.[0]; if (!s || !m.data[s]) throw new Error(`He has no prices for “${x}”. Try the symbol, like SOL or DOGE.`);
  if (m.asOf && m.data[s].at(-1).d < m.asOf) throw new Error(`${m.names[s] ?? s} stopped trading in ${new Date(`${m.data[s].at(-1).d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}. There is nothing left to buy.`); return s;
}
/** One condition of a rule against the coin as it stands today, and the price a high was set at. */
function need(m, s, c) {
  const b = m.data[c.of ?? s], v = c.measure === 'return_rank' ? rank(m, s, c.n) : MEASURES[c.measure] ? newest(Array.from({ length: 4 }, (_, k) => (b.length - 4 + k < 0 ? NaN : MEASURES[c.measure][1](b, b.length - 4 + k, c.n))), 3) : NaN, top = c.measure === 'from_high' ? Math.max(...b.slice(-c.n).map((q) => q.c)) : c.measure === 'vs_prior_high' ? Math.max(...b.slice(-c.n).map((q) => q.h ?? q.c)) : null;
  return { ...c, now: round(v, 2), ok: Number.isFinite(v) && (c.op === '>' ? v > c.value : v < c.value), ...(top ? { top: sig(top) } : {}) };
}
function rank(m, s, n) { const r = (k) => MEASURES.return[1](m.data[k], m.data[k].length - 1, n), all = (m.now ?? Object.keys(m.data)).map(r).filter(Number.isFinite), me = r(s); return Number.isFinite(me) && all.length > 1 ? (100 * all.filter((x) => x < me).length) / (all.length - 1) : NaN; }

/** Every past trade that looked the same on its first day, with these exits. The likeness is loosened only when too few days match. */
function gather(m, s, exits) {
  m.looks ??= looks(m.data); const me = m.looks[s].at(-1); if (!me) throw new Error(`${m.names[s] ?? s} has less than 200 days of prices. Nothing can be compared with it yet`);
  const lastDay = m.asOf, alike = (use) => { const out = []; for (const [c, b] of Object.entries(m.data)) { const l = m.looks[c]; for (let i = 200; i < b.length - 1; i++) { const x = l[i]; if (!x || b[i].m === false || use.some((k) => x[k] !== me[k])) continue; const t = trade(b, i, exits, lastDay); if (!t) break; out.push({ s: c, i, ...t }); i = t.out; } } return out; };
  let use = [0, 1, 2, 3], trades = alike(use); for (const without of [2, 1]) if (trades.length < 40) { use = use.filter((k) => k !== without); trades = alike(use); } if (trades.length < 5) throw new Error('Too few past days looked like this one'); return { me, use, trades };
}

/** Buying `coin` today, getting out `stop` % below, and holding `hold` days at most: what became of every past trade that looked the same on its first day. */
export function lookalikes(m, { coin, stop = 15, hold = 30, rules = [] }) {
  const s = find(m, coin), exits = { stop_pct: +stop, target_pct: 1e6, hold_days: Math.round(+hold) }; if (!(exits.stop_pct >= 3 && exits.stop_pct <= 50)) throw new Error('The stop is 3 to 50%'); if (!(exits.hold_days >= 2 && exits.hold_days <= 180)) throw new Error('Hold it 2 to 180 days');
  const { me, use, trades } = gather(m, s, exits), lastDay = m.asOf;
  trades.sort((a, b) => (m.data[a.s][a.i].d < m.data[b.s][b.i].d ? -1 : 1));
  const facts = [`${me[0] ? 'above' : 'below'} its 200-day average`, FALL[me[1]][1], SWING[me[2]][1], `with Bitcoin ${me[3] ? 'above' : 'below'} its own 200-day average`], r = tell(m.data, m.names, trades, lastDay), btc = m.data.BTC, on = Object.fromEntries(btc.map((x, i) => [x.d, i]));
  const beside = trades.map((t) => { const a = on[m.data[t.s][t.i].d], z = on[m.data[t.s][t.out].d]; return a >= 0 && z >= 0 ? (btc[z].c / btc[a].c - 1 - roundTrip) * 100 : null; }).filter(Number.isFinite);
  const last = m.data[s], out = trades.filter((t) => t.how === 'stop'), day = (k) => last.at(-1 - k), daily = Array.from({ length: Math.min(60, last.length - 1) }, (_, k) => Math.abs(day(k).c / day(k + 1).c - 1) * 100);
  // How many of those sold at the exit would have been worth more than they cost, had they been kept to the end.
  const came = out.filter((t) => { const b = m.data[t.s], k = t.i + exits.hold_days; return k < b.length && b[k].c / b[t.i].c - 1 > roundTrip; }).length, today = { listed: !m.now || m.now.includes(s), stop_day: out.length ? middle(out.map((t) => t.out - t.i)) : null, came_back: came, daily_pct: round(mean(daily)), needs: rules.map((q) => ({ id: q.id, needs: q.conditions.map((c) => need(m, s, c)) })) };
  const verdict = r.average_pct <= 0 ? 'buried' : r.months < 12 || r.middle_pct <= 0 || r.average_pct <= mean(beside) ? 'doubtful' : 'breathing';
  return { coin: s, name: m.names[s] ?? s, price: sig(m.data[s].at(-1).c), as_of: lastDay, stop: exits.stop_pct, hold: exits.hold_days, looks_like: use.map((k) => facts[k]), left_out: [0, 1, 2, 3].filter((k) => !use.includes(k)).map((k) => facts[k]), ...r, bitcoin_same_days_pct: round(mean(beside)), verdict, ...today };
}

/** Talk him into it: the same purchase in every length and with every exit on the page. Trying this many and keeping the best is how people fool themselves, so the count goes with the answer. */
export const HOLDS = [7, 14, 30, 60, 90, 180], STOPS = [5, 8, 10, 15, 20, 25, 30, 40];
export function versions(m, { coin }) {
  const all = []; let r; for (const hold of HOLDS) for (const stop of STOPS) { r = lookalikes(m, { coin, stop, hold }); all.push({ hold, stop, past: r.past, lost: 100 - r.won_pct, average_pct: r.average_pct, bitcoin_pct: r.bitcoin_same_days_pct, ok: r.verdict === 'breathing' }); }
  const over = (x) => x.average_pct - (r.coin === 'BTC' ? 0 : x.bitcoin_pct), best = [...all].sort((a, b) => b.ok - a.ok || over(b) - over(a))[0]; return { coin: r.coin, name: r.name, listed: r.listed, all, ok: all.filter((x) => x.ok).length, best };
}

/** A better version of the same purchase, found without fooling anyone: it is picked only on trades that ended before 2025, then shown by what it did on the ones since, next to the version that was asked for. */
export function better(m, { coin, hold, stop }) {
  const s = find(m, coin), on = Object.fromEntries(m.data.BTC.map((x) => [x.d, x.c])), sum = (a) => (a.length ? { trades: a.length, lost: Math.round((100 * a.filter((t) => t.net <= 0).length) / a.length), average_pct: round(mean(a.map((t) => t.net))), bitcoin_pct: round(mean(a.map((t) => t.btc))) } : { trades: 0 });
  const run = (h, x) => { const all = gather(m, s, { stop_pct: x, target_pct: 1e6, hold_days: h }).trades.map((t) => ({ net: t.net, from: m.data[t.s][t.i].d, to: m.data[t.s][t.out].d })).map((t) => ({ ...t, btc: (on[t.to] / on[t.from] - 1 - roundTrip) * 100 })).filter((t) => Number.isFinite(t.btc)); return { hold: h, stop: x, before: sum(all.filter((t) => t.to < SPLIT)), since: sum(all.filter((t) => t.from >= SPLIT)) }; };
  const over = (q) => q.average_pct - (s === 'BTC' ? 0 : q.bitcoin_pct), yours = run(+hold, +stop), all = HOLDS.flatMap((h) => STOPS.map((x) => run(h, x))).filter((v) => v.before.trades >= 30), pick = all.sort((a, b) => over(b.before) - over(a.before))[0] ?? null;
  return { coin: s, tried: all.length, yours, pick, held: !!pick && pick.since.trades >= 30 && pick.since.average_pct > 0 && over(pick.since) > 0 };
}

/** Every past trade under one of the desk's own rules, for the card of a call. */
export function ofRule(m, { rule, built }) {
  const r = testRule(m.data, rule, 1, { all: true, built }); const trades = r.all.filter((t) => t.i >= 0); if (!trades.length) throw new Error('No past trades'); return { stop: r.rule.stop_pct, hold: r.rule.hold_days, target: r.rule.target_pct, as_of: m.asOf, ...tell(m.data, m.names, trades, m.asOf) };
}
