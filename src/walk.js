// Would this way of working have made money? The desk's own code is sent back to the past and has to work with what was known on each day:
// it grades the textbook rules on trades that had already ended, picks from the ones that passed, sizes them with the same limits, and follows them on real prices.
// The AI is not in it. No model reads yesterday's news without knowing how the story ended, so only the part made of code can be tested honestly.
import { SPLIT, climate, collect, judge, roundTrip, trial, weigh } from './lab.js';
import { follow, planCoin } from './risk.js';

/** The final look: rules that earned their place before the split against rules that did not, on trades begun since. Weeks, not trades, count as evidence. */
export function lastLook(tested) {
  const side = { kept: [], retired: [] }, n = { kept: 0, retired: 0 }; for (const { trades, rule } of tested) { const k = trial(trades, rule.hold_days).stands ? 'kept' : 'retired'; n[k]++; side[k].push(...trades.filter((t) => t.d >= SPLIT && Number.isFinite(t.btc))); }
  const of = (a, rules) => { if (a.length < 5) return { rules, trades: a.length }; a.sort((x, y) => (x.d < y.d ? -1 : 1)); const w = weigh(a, 60), b = weigh(a.map((t) => ({ ...t, edge: t.net - t.btc })), 60); return { rules, trades: a.length, average_pct: r1(w.avg_net_pct), ordinary_pct: r1(w.ordinary_pct), luck_pct: r1(w.p * 100), bitcoin_pct: r1(b.ordinary_pct), luck_against_bitcoin_pct: r1(b.p * 100) }; };
  return { since: SPLIT, kept: of(side.kept, n.kept), retired: of(side.retired, n.retired) };
}
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, WINDOW = 800, RANK = { strong: 0, some: 1 };
/** `rules` are [school, name, rule]. `settings` are the owner's limits. Returns the account day by day from `from`, starting at 100. */
export async function walk(m, rules, settings, { from = '2020-01-01', to = '9999', rest = () => new Promise((r) => setImmediate(r)) } = {}) {
  const st = { ...settings, only_coins: [], never_coins: [], options: false }, btc = m.data.BTC, end = btc.findLastIndex((x) => x.d <= to), of = climate(btc), first = btc.findIndex((x) => x.d >= from), at = Object.fromEntries(Object.entries(m.data).map(([s, b]) => [s, new Map(b.map((x, i) => [x.d, i]))]));
  const add = (d, n) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10), book = []; for (const [k, [, name, rule]] of rules.entries()) { await rest(); const c = collect(m.data, rule), by = {}; for (const [s, b] of Object.entries(m.data)) for (let i = 0; i < b.length - 1; i++) if (b[i].d >= from && c.hit(s, i)) (by[b[i].d] ??= []).push(s); book.push({ k, name, by, ...c, ends: c.trades.map((t) => add(t.d, c.rule.hold_days)) }); }
  const seen = (s, d) => { const i = at[s].get(d); return i === undefined ? null : m.data[s].slice(Math.max(0, i - WINDOW), i + 1); };
  let open = [], cash = 100, month = '', graded = [], n = 0, banked = 0; const done = [], line = [], spans = [], twin = [];
  for (let i = first; i <= end; i++) {
    const d = btc[i].d;
    // What ended today is paid out, and the rest is counted at today's price.
    for (const p of open) { if (p.end.closed === d) { cash += p.paid * (1 + p.end.result_pct / 100); p.over = true; done.push(p); banked += p.paid * (btc[i].c / p.beside - 1 - roundTrip); } } open = open.filter((p) => !p.over);
    for (const p of open) { if (d === p.end.opened) { p.paid = Math.min(cash, (p.size_pct / 100) * p.account); cash -= p.paid; p.status = 'open'; p.entry = p.end.entry; p.beside = btc[i].c; } const k = at[p.coin].get(d); if (k !== undefined) p.last = m.data[p.coin][k].c; }
    const held = open.reduce((a, p) => a + (p.paid ? p.paid * (p.last / p.entry - (p.over ? 0 : roundTrip)) : 0), 0), account = cash + held; line.push([d, account]); spans.push(held / account);
    // The twin puts the same money into Bitcoin on the same days and pays the same costs. What the desk makes beyond it is what its choices were worth.
    twin.push(100 + banked + open.reduce((a, p) => a + (p.paid ? p.paid * (btc[i].c / p.beside - 1 - roundTrip) : 0), 0));
    if (i === end) break;
    // Once a month every rule is judged again, only on trades that had run their full time by then.
    if (d.slice(0, 7) !== month) { await rest(); if (m.data.BTC !== btc) throw new Error('Newer prices came in, so this has to start again'); month = d.slice(0, 7); graded = book.map((b) => { const known = b.trades.filter((_, q) => b.ends[q] < d && (!b.few || b.trades[q].d.slice(0, 4) < d.slice(0, 4))); return known.length < 5 ? 'too few' : judge(weigh(known, b.rule.hold_days, of, of[d]), rules.length).grade_now; }); }
    const wish = book.filter((b) => graded[b.k] in RANK).sort((a, b) => RANK[graded[a.k]] - RANK[graded[b.k]] || a.k - b.k).flatMap((b) => (b.by[d] ?? []).map((s) => [b, s])); if (!wish.length) continue;
    const coins = [...new Set([...wish.map((x) => x[1]), ...open.map((p) => p.coin), 'BTC'])], data = {}; for (const s of coins) { const b = seen(s, d); if (b?.length > 200) data[s] = b; } const then = { data, now: Object.keys(data), names: m.names, asOf: d }; if (!data.BTC || open.some((p) => !data[p.coin])) continue;
    const fresh = [], calls = open.map((p) => ({ ...p, answer: 'approved' }));
    for (const [b, s] of wish) {
      if (!data[s]) continue; const plan = planCoin({ coin: s, test: { grade: graded[b.k], grade_now: graded[b.k], matches_now: [s], rule: b.rule }, m: then, settings: st, calls, fresh }); if (!plan.ok) { if (/open calls is your limit|new calls a shift/.test(plan.why)) break; continue; }
      const { book_after, ...c } = plan, call = { ...c, status: 'waiting', answer: null, made_on: add(d, 1) }, end = structuredClone(call); follow([end], m); if (end.status === 'missed') continue; if (end.status !== 'closed') end.closed = null; fresh.push(call); open.push(Object.assign(call, { id: ++n, by: b.name, proof: graded[b.k], account, end, last: end.entry }));
    }
  }
  const value = line.map((x) => x[1]), b0 = btc[first].c, bit = btc.slice(first, end + 1).map((x) => (100 * x.c) / b0), fall = (v) => { let top = 0, worst = 0; for (const x of v) { top = Math.max(top, x); worst = Math.min(worst, x / top - 1); } return r1(worst * 100); }, won = done.filter((p) => p.end.result_pct > 0).length, by = {};
  const steps = (v) => v.slice(1).map((x, k) => x / v[k] - 1), spread = (a) => { const q = a.reduce((x, y) => x + y, 0) / a.length; return [q, Math.sqrt(a.reduce((x, y) => x + (y - q) ** 2, 0) / Math.max(1, a.length - 1))]; }, [dm, ds] = spread(steps(value)), [bm, bs] = spread(steps(bit)), share = bs ? ds / bs : 0, calm = [100]; for (const x of steps(bit)) calm.push(calm.at(-1) * (1 + share * x));
  for (const p of done) { const b = (by[p.by] ??= { rule: p.by, trades: 0, won: 0, result: 0 }); b.trades++; b.won += +(p.end.result_pct > 0); b.result += p.end.result_pct; }
  const on = new Map(btc.map((x) => [x.d, x.c])), beside = done.map((p) => (on.get(p.end.closed) / on.get(p.end.opened) - 1 - roundTrip) * 100), year = {}; line.forEach(([d], i) => { const y = d.slice(0, 4); (year[y] ??= { from: i ? i - 1 : 0 }).to = i; }); const every = Math.max(1, Math.floor(line.length / 160));
  return {
    from: line[0][0], to: line.at(-1)[0], desk_pct: r1(value.at(-1) - 100), bitcoin_pct: r1(bit.at(-1) - 100), desk_worst_fall_pct: fall(value), bitcoin_worst_fall_pct: fall(bit), trades: done.length, won_pct: done.length ? Math.round((100 * won) / done.length) : null, average_trade_pct: done.length ? r1(done.reduce((a, p) => a + p.end.result_pct, 0) / done.length) : null, bitcoin_same_days_pct: done.length ? r1(beside.reduce((a, x) => a + x, 0) / done.length) : null, average_in_coins_pct: r1((100 * spans.reduce((a, x) => a + x, 0)) / spans.length), still_open: open.length,
    fair: { same_money_in_bitcoin_pct: r1(twin.at(-1) - 100), same_money_worst_fall_pct: fall(twin), same_risk_in_bitcoin_pct: r1(calm.at(-1) - 100), same_risk_worst_fall_pct: fall(calm), same_risk_share_pct: r1(share * 100), return_per_risk: ds ? r2((dm / ds) * Math.sqrt(365)) : null, bitcoin_return_per_risk: bs ? r2((bm / bs) * Math.sqrt(365)) : null },
    check: lastLook(book), years: Object.entries(year).map(([y, { from: a, to: z }]) => ({ year: y, desk_pct: r1((value[z] / value[a] - 1) * 100), bitcoin_pct: r1((bit[z] / bit[a] - 1) * 100) })), rules: Object.values(by).map((b) => ({ ...b, result: r1(b.result / b.trades) })).sort((a, b) => b.trades - a.trades),
    line: line.map(([d, x], i) => [d, r1(x), r1(bit[i])]).filter((_, i) => i % every === 0 || i === line.length - 1),
  };
}
