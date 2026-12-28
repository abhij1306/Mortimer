// Everything the desk knows about the market, in one place: loads the libraries, keeps them current, and answers the agents' questions.
// It runs in its own process (see worker.js), because years of data and heavy tests don't belong in the web server.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { refresh, toBars, today as listToday } from './coins.js';
import { candle, dayOf, list as archive, numOf, pool, positioning, put, rows } from './data/binance.js';
import { refreshChain } from './data/chain.js';
import { refreshVol } from './data/vol.js';
import { forge, lay } from './forge.js';
import { howOften, position, sameDates, since } from './facts.js';
import { better, lookalikes, looks, ofRule, versions } from './ghosts.js';
import { exam, marks, mistakes, more, rehearse } from './learn.js';
import { MEASURES, chart, newest, readRule, sig, testRule, together, trade } from './lab.js';
import { mend } from './mend.js';
import { LENS, lines, moments, pose, poses } from './shapes.js';
import { leaf } from './twins.js';
import { STRUCTURES, pastOdds, price, termAt, testStructure } from './options.js';

const round = (x, n = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null), last = (a) => a?.at(-1);
const FIELDS = { candles: ['o', 'h', 'l', 't'], funding: ['f'], positions: ['oi', 'ls', 'big', 'tk'], chain: ['mv', 'ad', 'nf', 'ex'] };
export const measureKey = (rule) => { const { conditions, ...rest } = readRule(rule, true); return JSON.stringify([conditions.map((c) => [c.measure, c.n, c.op, c.value, c.of ?? '']).sort(), rest]); };

/** Puts the other sources onto the price bars, day by day. A candle is only used if it agrees with the coin's price, so two coins sharing a ticker can't mix. */
export function attach(data, extra) {
  for (const [sym, bars] of Object.entries(data)) {
    const start = numOf(bars[0].d);
    for (const [file, fields] of Object.entries(FIELDS)) {
      const s = extra[file]?.coins?.[sym]; if (!s) continue;
      for (let i = Math.max(0, s.from - start); i < bars.length; i++) {
        const k = start + i - s.from; if (k >= s[fields[0]].length && file !== 'chain') break;
        if (file === 'candles') { const c = s.c[k]; if (!c || Math.abs(c / bars[i].c - 1) > 0.05) continue; const x = bars[i].c / c; bars[i].o = s.o[k] * x; bars[i].h = Math.max(s.h[k] * x, bars[i].c); bars[i].l = Math.min(s.l[k] * x, bars[i].c); bars[i].t = s.t[k]; continue; }
        for (const f of fields) if (s[f]?.[k] != null) bars[i][f] = s[f][k];
      }
    }
  }
  return data;
}

export class Market {
  constructor({ dir = 'data', emit = () => {} } = {}) { Object.assign(this, { dir, emit }); }
  read(f, none = null) { return readFile(`${this.dir}/${f}.json`, 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return none; throw e; }); }
  async write(f, x) { await writeFile(`${this.dir}/${f}.json.new`, JSON.stringify(x)); await rename(`${this.dir}/${f}.json.new`, `${this.dir}/${f}.json`); }

  /** Loads what is on disk. With `fresh`, fetches the days that are missing first; a source that is down is named, not hidden. */
  async load({ fresh = false } = {}) {
    const faults = {}, extra = {}, attempt = async (what, f) => { try { await f(); } catch (e) { faults[what] = e.message; } };
    if (fresh) await attempt('prices', () => refresh(`${this.dir}/prices.json`, { emit: (e) => this.emit(e) }));
    const lib = await this.read('prices'); if (!lib) throw new Error('There are no prices on this machine yet');
    Object.assign(this, toBars(lib)); this.now = listToday(this.data, this.asOf); lib.coins = null;
    for (const f of ['candles', 'funding', 'positions', 'chain']) extra[f] = await this.read(f, { coins: {} });
    this.vol = await this.read('vol', { days: {} });
    if (fresh) {
      const coins = this.now, upto = numOf(this.asOf);
      await attempt('candles', async () => { await this.newest(extra.candles, coins, upto, 'c', (s, d) => `spot/daily/klines/${s}USDT/1d/${s}USDT-1d-${d}.zip`, (r) => candle(r[0])[1]); await this.write('candles', extra.candles); });
      await attempt('futures', async () => { await this.newest(extra.positions, Object.keys(extra.positions.coins), upto, 'oi', (s, d) => `futures/um/daily/metrics/${s}USDT/${s}USDT-metrics-${d}.zip`, positioning); await this.write('positions', extra.positions); });
      await attempt('funding', async () => { await this.newFunding(extra.funding, coins, upto); await this.write('funding', extra.funding); });
      await attempt('chain', async () => { await refreshChain(extra.chain, Object.keys(this.data)); await this.write('chain', extra.chain); });
      await attempt('options', async () => { await refreshVol(this.vol); await this.write('vol', this.vol); });
    }
    attach(this.data, extra); this.looks = null; this.ledger = null; this.table = null; this.built = {}; this.faults = faults; return this.status();
  }
  async newest(lib, coins, upto, main, path, read) {
    const jobs = []; for (const s of coins) { const k = lib.coins[s]; if (!k) continue; const end = k.from + k[main].length - 1; for (let d = Math.max(end + 1, upto - 45); d <= upto; d++) jobs.push([s, d]); }
    await pool(jobs.sort((a, b) => a[1] - b[1]), 16, async ([s, d]) => { const r = await rows(path(s, dayOf(d))); if (r?.length) put(lib.coins[s], d, read(r)); });
  }
  /** Funding comes in monthly files, so the newest full month is the latest there is. */
  async newFunding(lib, coins, upto) {
    const month = dayOf(upto - +dayOf(upto).slice(8)).slice(0, 7), first = numOf(`${month}-01`);
    await pool(coins.filter((s) => lib.coins[s] && lib.coins[s].from + lib.coins[s].f.length <= first), 12, async (s) => { const r = await rows(`futures/um/monthly/fundingRate/${s}USDT/${s}USDT-fundingRate-${month}.zip`), sum = {}; for (const x of r ?? []) { const d = Math.floor(+x[0] / 86_400_000); sum[d] = (sum[d] ?? 0) + +x[2]; } for (const [d, x] of Object.entries(sum)) put(lib.coins[s], +d, { f: +(x * 100).toFixed(5) }); });
  }
  newestOf(f) { const b = this.data.BTC; for (let i = b.length - 1; i >= 0; i--) if (b[i][f] != null) return b[i].d; return null; }
  status() { const v = Object.keys(this.vol.days).sort(); return { as_of: this.asOf, coins_today: this.now.length, coins: this.now.map((s) => [s, this.names[s] ?? s]), coins_ever: Object.keys(this.data).length, newest: { prices: this.asOf, candles: this.newestOf('h'), funding: this.newestOf('f'), futures_positions: this.newestOf('oi'), blockchain: this.newestOf('mv'), option_volatility: last(v) }, faults: this.faults ?? {} }; }

  known(s) { const x = String(s ?? '').toUpperCase(); if (!this.now.includes(x)) throw new Error(`${x || 'That'} is not one of the ${this.now.length} coins the desk follows today`); return x; }
  value(sym, measure, n) { const m = MEASURES[measure]?.[1], b = this.data[sym]; if (!m) throw new Error(`I can't measure "${measure}" on its own`); const v = []; for (let k = b.length - 4; k < b.length; k++) v.push(k < 0 ? NaN : m(b, k, n)); return round(newest(v, 3)); }

  // ---- what the agents can ask ----
  regime() {
    const all = this.now, n = all.length, btc = this.data.BTC, val = (s, k, d) => MEASURES[k][1](this.data[s], this.data[s].length - 1, d), share = (f) => Math.round((100 * all.filter(f).length) / n), rank = (d) => all.map((s) => [s, round(val(s, 'return', d), 1)]).filter((x) => x[1] !== null).sort((a, b) => b[1] - a[1]);
    const label = (i) => { const long = MEASURES.close_vs_avg[1](btc, i, 200), mid = MEASURES.close_vs_avg[1](btc, i, 50), swing = MEASURES.daily_swing[1](btc, i, 30); return !Number.isFinite(long) ? null : `${long > 0 ? (mid > 0 ? 'uptrend' : 'pullback in an uptrend') : mid > 0 ? 'rally in a downtrend' : 'downtrend'}, ${swing > 2.2 ? 'rough' : 'calm'}`; };
    const now = label(btc.length - 1), past = {}; for (let i = 200; i + 30 < btc.length; i++) { const l = label(i); if (l) (past[l] ??= []).push((btc[i + 30].c / btc[i].c - 1) * 100); }
    const kinds = Object.fromEntries(Object.entries(past).map(([k, v]) => [k, { days: v.length, bitcoin_next_30_days_average_pct: round(v.reduce((a, x) => a + x, 0) / v.length), rose_pct: Math.round((100 * v.filter((x) => x > 0).length) / v.length) }]));
    return { as_of: this.asOf, now, how_it_is_judged: "Bitcoin against its 200-day and 50-day averages, and its usual daily move", what_followed_each_kind_since_2017: kinds, bitcoin: chart(btc), coins_up_today_pct: share((s) => val(s, 'return', 1) > 0), above_50_day_average_pct: share((s) => val(s, 'close_vs_avg', 50) > 0), above_200_day_average_pct: share((s) => val(s, 'close_vs_avg', 200) > 0), strongest_30_days: rank(30).slice(0, 6), weakest_30_days: rank(30).slice(-6).reverse(), ether_against_bitcoin_30_days_pct: round((1 + val('ETH', 'return', 30) / 100) / (1 + val('BTC', 'return', 30) / 100) * 100 - 100) };
  }
  scan({ measure, n = 20, top = 10, order = 'high' }) { n = Math.round(+n); if (!(n >= 1 && n <= 365)) throw new Error('n is 1 to 365'); return this.now.map((s) => ({ coin: s, name: this.names[s], value: this.value(s, measure, n) })).filter((x) => x.value !== null).sort((a, b) => (order === 'low' ? a.value - b.value : b.value - a.value)).slice(0, Math.min(20, +top || 10)); }
  chart({ coins }) { return Object.fromEntries((coins ?? []).slice(0, 5).map((s) => { const x = this.known(s), b = this.data[x], v = (k, n) => this.value(x, k, n); return [x, { name: this.names[x], ...chart(b, this.data.BTC), high_20_day: sig(Math.max(...b.slice(-21, -1).map((q) => q.h ?? q.c))), low_20_day: sig(Math.min(...b.slice(-21, -1).map((q) => q.l ?? q.c))), range_place_20: v('range_place', 20), band_squeeze_180: v('band_squeeze', 180), true_range_14: v('true_range', 14), trend_gap_20_vs_80: v('trend_gap', 20), market_buying_7: v('market_buying', 7) }]; })); }
  futures({ coins }) { return Object.fromEntries((coins ?? []).slice(0, 6).map((s) => { const x = this.known(s), b = this.data[x], at = (f) => { for (let i = b.length - 1; i > b.length - 60; i--) if (b[i]?.[f] != null) return i; return -1; }, on = (k, i, n) => (i < 0 ? null : round(MEASURES[k][1](b, i, n), 4)), f = at('f'), o = at('oi'); return [x, { funding: f < 0 ? 'no futures data' : { newest_day: b[f].d, average_pct_a_day_7: on('funding', f, 7), average_pct_a_day_30: on('funding', f, 30), average_pct_a_day_365: on('funding', f, 365) }, positions: o < 0 ? 'only the ten largest coins have this' : { newest_day: b[o].d, open_interest_musd: Math.round(b[o].oi / 1e6), change_7_days_pct: on('open_interest', o, 7), change_30_days_pct: on('open_interest', o, 30), accounts_long_per_short: b[o].ls, crowd_longs_place_365: on('crowd_longs', o, 365), biggest_traders_long_per_short: b[o].big, whale_longs_place_365: on('whale_longs', o, 365), price_change_7_days_pct: on('return', o, 7) } }]; })); }
  chain({ coins }) { return Object.fromEntries((coins ?? []).slice(0, 6).map((s) => { const x = this.known(s), v = (k, n) => this.value(x, k, n); return [x, v('holder_profit', 1) === null ? 'no blockchain data for this coin' : { holder_profit: v('holder_profit', 1), holder_profit_place_4_years: v('holder_profit_place', 1460), holder_profit_place_1_year: v('holder_profit_place', 365), address_growth_30: v('address_growth', 30), address_growth_90: v('address_growth', 90), coins_on_exchanges_change_7: v('exchange_coins', 7), coins_on_exchanges_change_30: v('exchange_coins', 30) }]; })); }

  /** Runs the crew's own tools a rule needs. The same code on the same day is run once. */
  async tools(code = {}) { const out = {}; for (const [id, src] of Object.entries(code)) { this.table ??= await lay(this.data); out[id] = await (this.built[src] ??= forge(this.table, src).catch((e) => { delete this.built[src]; throw e; })); } return out; }
  /** A new tool's first run: what it says today, and how its values spread, so its author can pick a sensible threshold. */
  async build({ code }) {
    const { X: v } = await this.tools({ X: code }), past = [], now = []; for (const [s, b] of Object.entries(this.data)) for (let i = 0; i < b.length; i++) if (b[i].m !== false && Number.isFinite(v[s][i])) past.push(v[s][i]);
    if (past.length < 2000) throw new Error(`It gave a value on only ${past.length} days of traded coins. That is too few to test`); past.sort((a, b) => a - b); const at = (p) => sig(past[Math.floor((past.length - 1) * p)], 4); if (past[0] === past.at(-1)) throw new Error('It gives the same value every day');
    for (const s of this.now) { const x = newest(v[s], v[s].length - 1); if (Number.isFinite(x)) now.push([s, sig(x, 4)]); } now.sort((a, b) => b[1] - a[1]); return { days_measured: past.length, coins_measured: Object.values(v).filter((a) => a.some(Number.isFinite)).length, spread_of_past_values: { lowest_tenth: at(0.1), lowest_quarter: at(0.25), middle: at(0.5), highest_quarter: at(0.75), highest_tenth: at(0.9) }, highest_today: now.slice(0, 8), lowest_today: now.slice(-8).reverse() };
  }
  async test({ rule, tries = 1, code }) { const r = testRule(this.data, rule, tries, { built: await this.tools(code) }); return { ...r, matches_now: r.matches_now.filter((s) => this.now.includes(s)) }; }
  /** What happened after given dates: a check on "this kind of news usually lifts the price". */
  after({ events }) {
    const btc = this.data.BTC, rowsOut = (events ?? []).slice(0, 25).map(({ coin, date }) => { const s = String(coin ?? '').toUpperCase(), b = this.data[s], i = b?.findIndex((x) => x.d >= date) ?? -1; if (i < 1) return { coin: s, date, missing: true }; const go = (q, k, n) => (q[k + n] ? (q[k + n].c / q[k - 1].c - 1) * 100 : null), j = btc.findIndex((x) => x.d === b[i].d), of = (n) => { const x = go(b, i, n), y = go(btc, j, n); return x === null || y === null ? null : { coin_pct: round(x, 1), against_bitcoin_pct: round(x - y, 1) }; }; return { coin: s, date: b[i].d, after_1_day: of(1), after_7_days: of(7), after_30_days: of(30) }; });
    const sum = (k) => { const v = rowsOut.map((r) => r[k]?.against_bitcoin_pct).filter(Number.isFinite); return v.length ? { events: v.length, average_against_bitcoin_pct: round(v.reduce((a, x) => a + x, 0) / v.length, 1), beat_bitcoin: v.filter((x) => x > 0).length } : null; };
    return { note: 'Measured from the close before the event. A handful of events proves little.', summary: { after_1_day: sum('after_1_day'), after_7_days: sum('after_7_days'), after_30_days: sum('after_30_days') }, events: rowsOut };
  }

  /** What became of past trades that looked the same on their first day. */
  async ghosts({ code, method, ...a }) { return a.rule ? ofRule(this, { ...a, built: await this.tools(code) }) : lookalikes(this, a); }

  versions(a) { return versions(this, a); }
  mend({ rule }) { return mend(this.data, rule); }
  better(a) { return better(this, a); }

  // ---- options ----
  surface() { const days = Object.keys(this.vol.days).filter((d) => !this.vol.days[d].index).sort(), d = last(days); if (!d) throw new Error('There is no option volatility on this machine'); if (numOf(this.asOf) - numOf(d) > 4) throw new Error(`The newest option volatility is from ${d}, too old to use`); return [d, this.vol.days[d]]; }
  volatility() {
    const [d, s] = this.surface(), btc = this.data.BTC, moved = (n) => { const a = btc.slice(-n - 1), r = a.slice(1).map((x, i) => Math.log(x.c / a[i].c)); return round(Math.sqrt((r.reduce((x, y) => x + y * y, 0) / n) * 365) * 100, 1); }, past = Object.entries(this.vol.days).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, termAt(x, 30)[0]]), now = termAt(s, 30)[0], place = (n) => { const a = past.slice(-n - 1, -1); return Math.round((100 * a.filter((x) => x[1] < now).length) / a.length); };
    return { published_on: d, bitcoin: Math.round(last(btc).c), terms: Object.entries(s.terms).map(([t, [a, r, b]]) => ({ days: +t, volatility: a, skew: r, wings: b })), note: 'Volatility is in points a year. Negative skew means protection against a fall costs more than a bet on a rise.', bitcoin_really_moved: { last_10_days: moved(10), last_30_days: moved(30), last_90_days: moved(90) }, implied_30_minus_real_30: round(now - moved(30), 1), implied_30_place_last_year: place(365), implied_30_place_since_2023: place(5000), a_usual_30_day_move_pct: round(now * Math.sqrt(30 / 365), 1), history: past.filter((_, i) => i % 7 === 0 || i === past.length - 1).slice(-110) };
  }
  structure(spec) { const [d, s] = this.surface(), btc = this.data.BTC, p = price(s, last(btc).c, spec); return { ...p, priced_from: d, past_odds_pct: pastOdds(btc, p) }; }
  /** The same position on past days when options were dear, or cheap, against what Bitcoin really did, whichever is true today. */
  optionRecord({ spec }) { const { implied_30_minus_real_30: gap } = this.volatility(), dear = gap >= 0; return { ...this.testOptions({ spec }), on_days_like_today: { days: `options ${dear ? 'dear' : 'cheap'} against Bitcoin’s real moves`, ...this.testOptions({ spec, when: dear ? { min_premium: 0 } : { max_premium: 0 } }) } }; }
  testOptions({ spec, when }) { return testStructure(this.vol, this.data.BTC, spec, when ?? {}); }
  /** Every shape of option bet the desk knows, each opened on every past day with prices on record and held 30 days. And what insuring one Bitcoin costs today. */
  optionBoard() {
    const v = this.volatility(), swing = (x) => round(x * Math.sqrt(30 / 365), 1), put = { structure: 'long_put', days: 30, near_delta: 0.25, far_delta: 0.1 }, cover = this.structure(put), paid = this.testOptions({ spec: put });
    const rows = this.structures().map((s) => { const r = this.testOptions({ spec: { structure: s.id, days: 30, near_delta: 0.4, far_delta: 0.15 } }); return { ...s, grade: r.grade, why: r.why, days: r.days_tested, from: r.from, won_pct: r.won_pct, average: r.average_result_pct_of_risk, first: r.first_half, second: r.second_half }; });
    return { as_of: v.published_on, priced_move_pct: swing(v.terms.find((t) => t.days === 30).volatility), real_move_pct: swing(v.bitcoin_really_moved.last_30_days), rows, cover: { strike: cover.legs[0].strike, cost: cover.pays, spot: cover.spot, paid_pct: paid.won_pct, days: paid.days_tested } };
  }
  /** Every day of every coin with all nine traits. */
  looks9() { return (this.looks ??= more(this.data, looks(this.data))); }
  mistakes({ method }) { return mistakes(this, method); }
  marks(a) { return marks(this, a); }
  rehearse(a) { return rehearse(this, a); }
  exam(a) { return exam(this, a); }
  howOften(a) { return howOften(this, a); }
  sameDates(a) { return sameDates(this, a); }
  since(a) { return since(this, a); }
  position(a) { return position(this, a); }
  // ---- shapes of price history (see shapes.js) ----
  pose(a) { return pose(this, a); }
  poses() { return poses(this); }
  lines(a) { return lines(this, a); }
  moved({ coin, day }) { const b = this.data[coin], x = b?.find((q) => q.d === day); return x ? round((last(b).c / x.c - 1) * 100, 1) : null; }
  newShapes({ since }) { const all = [...moments(this, { since })]; return { upto: this.asOf, docs: Object.fromEntries(Object.entries(LENS).map(([who, l]) => [l.slice, all.filter((x) => x.shapes[who]).map((x) => leaf(x, who))])) }; }
  structures() { return Object.entries(STRUCTURES).map(([id, x]) => ({ id, name: x.name, view: x.view })); }

  candles({ coin, days = 180 }) { const x = String(coin).toUpperCase(), b = this.data[x]; if (!b) throw new Error('unknown coin'); return { coin: x, name: this.names[x], bars: b.slice(-Math.min(730, days)).map((q) => [q.d, sig(q.o ?? q.c), sig(q.h ?? q.c), sig(q.l ?? q.c), sig(q.c), q.v]) }; }
  /** The last prices of everything on the desk, for the page. */
  board() { return this.now.map((s) => ({ coin: s, name: this.names[s], close: sig(last(this.data[s]).c), day: this.value(s, 'return', 1), week: this.value(s, 'return', 7), month: this.value(s, 'return', 30) })); }
}
