// The strategy book: every rule this desk has tested, what came of it, and which coins meet it today.
// It is what makes "I tried many things and this one worked" honest: each new rule raises the bar for the next.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { judge } from './lab.js';
import { measureKey } from './market.js';
const c = (measure, n, op, value, of) => ({ measure, n, op, value, ...(of ? { of } : {}) }), rule = (conditions, stop_pct, target_pct, hold_days) => ({ conditions, stop_pct, target_pct, hold_days });
/** Well-known ideas from each school, tested by code when the desk is first set up. Most of them fail, and that is worth knowing. */
export const STARTERS = [
  ['technical', 'Breakout to a 20-day high on twice the usual volume', rule([c('vs_prior_high', 20, '>', 0), c('volume_ratio', 20, '>', 2)], 12, 40, 20)],
  ['technical', 'Breakout to a 55-day high', rule([c('vs_prior_high', 55, '>', 0)], 15, 60, 40)],
  ['technical', 'Breakout after an unusually narrow band', rule([c('band_squeeze', 180, '<', 20), c('vs_prior_high', 20, '>', 0)], 12, 40, 30)],
  ['technical', 'Sharp dip inside a long uptrend', rule([c('rsi', 5, '<', 30), c('close_vs_avg', 200, '>', 0)], 12, 25, 14)],
  ['technical', 'Fresh cross of the 20-day over the 80-day average', rule([c('trend_gap', 20, '>', 0), c('trend_gap', 20, '<', 3)], 15, 60, 60)],
  ['technical', 'Within 3% of a 90-day high', rule([c('from_high', 90, '>', -3)], 20, 100, 30)],
  ['technical', 'Calm coins: small daily moves for 60 days', rule([c('daily_swing', 60, '<', 2.5)], 20, 100, 60)],
  ['technical', 'Calm leaders: small moves and stronger than most over 90 days', rule([c('daily_swing', 60, '<', 3.5), c('return_rank', 90, '>', 75)], 20, 100, 60)],
  ['technical', 'The strongest tenth of coins over 30 days', rule([c('return_rank', 30, '>', 90)], 20, 100, 30)],
  ['technical', 'The weakest tenth of coins over 7 days', rule([c('return_rank', 7, '<', 10)], 20, 40, 14)],
  ['technical', 'A new high while Bitcoin is above its 200-day average', rule([c('vs_prior_high', 20, '>', 0), c('close_vs_avg', 200, '>', 0, 'BTC')], 15, 60, 30)],
  ['positioning', 'Shorts pay longs for a week', rule([c('funding', 7, '<', -0.02)], 15, 40, 14)],
  ['positioning', 'Longs pay heavily for a week', rule([c('funding', 7, '>', 0.1)], 15, 40, 14)],
  ['positioning', 'A fifth of open interest wiped out in a week', rule([c('open_interest', 7, '<', -20)], 15, 40, 30)],
  ['positioning', 'Fewest accounts long in a year', rule([c('crowd_longs', 365, '<', 10)], 15, 40, 30)],
  ['positioning', 'The biggest traders at their most long in a year', rule([c('whale_longs', 365, '>', 90)], 15, 40, 30)],
  ['onchain', 'The average holder is losing money', rule([c('holder_profit', 1, '<', 1)], 25, 150, 180)],
  ['onchain', 'Holder profit near a two-year low', rule([c('holder_profit_place', 730, '<', 10)], 25, 150, 180)],
  ['onchain', 'Coins leaving exchanges for a month', rule([c('exchange_coins', 30, '<', -2)], 15, 60, 60)],
  ['onchain', 'Active addresses up a quarter in a month', rule([c('address_growth', 30, '>', 25)], 20, 60, 30)],
];
export const METHOD = 4; // METHOD goes up when the way rules are judged changes, so every rule is judged again
export class Strategies {
  constructor(file, market) { Object.assign(this, { file, market, all: [], tools: [], asOf: null, n: 0, method: null }); }
  async open() { try { Object.assign(this, JSON.parse(await readFile(this.file, 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') throw e; } return this; }
  async save() { await mkdir(this.file.replace(/\/[^/]*$/, '') || '.', { recursive: true }); await writeFile(`${this.file}.new`, JSON.stringify({ n: this.n, asOf: this.asOf, method: this.method, all: this.all, tools: this.tools })); await rename(`${this.file}.new`, this.file); }
  /** How many different rules were ever tested. Each one is judged against this number, whenever it was tested. */
  get tries() { return this.all.length; }
  /** One more test raises the bar for every rule in the book, not only for the newest. */
  rejudge() { for (const t of this.all) if (t.trades >= 5 && Number.isFinite(t.p)) Object.assign(t, judge(t, this.tries)); }
  /** Tests a rule once. The same rule again returns what is on file instead of counting twice. */
  add(given, { idea, by, today }) { return (this.line = (this.line ?? Promise.resolve()).catch(() => {}).then(async () => { const key = measureKey(given), old = this.all.find((t) => t.key === key); if (old) return old; const result = await this.market.call('test', { rule: given, tries: this.tries + 1, code: this.code(given) }); const t = { id: `T${++this.n}`, key, idea, by, first_tested: today, ...result }; this.all.push(t); this.rejudge(); await this.save(); return t; })); }
  /** True when the way rules are judged has changed since the book was last gone over. */
  get stale() { return !!this.asOf && this.method !== METHOD; }
  /** On a new day, every rule that could still matter is run again on the longer record. */
  async renew(asOf, today, emit = () => {}) {
    const had = new Set(this.all.map((t) => t.key)); for (const [by, idea, r] of STARTERS) if (!had.has(measureKey(r))) { await this.add(r, { by, idea, today }); emit(); }
    const fresh = this.method !== METHOD; if (this.asOf === asOf && !fresh) return; for (const t of this.all) if (['strong', 'some', 'weak'].includes(t.grade) || fresh) Object.assign(t, await this.market.call('test', { rule: t.rule, tries: this.tries, code: this.code(t.rule) })); else t.matches_now = []; this.rejudge(); this.asOf = asOf; this.method = METHOD; await this.save();
  }
  /** The code behind any tool of the crew's own that a rule uses. */
  code(rule) { return Object.fromEntries(rule.conditions.filter((c) => /^M\d+$/.test(c.measure)).map((c) => { const t = this.tools.find((x) => x.id === c.measure); if (!t) throw new Error(`There is no tool ${c.measure}`); return [t.id, t.code]; })); }
  /** Keeps a tool the crew wrote. Its code stays on this machine and is run again every day a rule needs it. */
  build({ name, what, code, by, today }) { return (this.line = (this.line ?? Promise.resolve()).catch(() => {}).then(async () => { const old = this.tools.find((t) => t.code === code), first = await this.market.call('build', { code }); if (old) return { ...old, first }; const t = { id: `M${this.tools.length + 1}`, name, what, code, by, made_on: today, first }; this.tools.push(t); await this.save(); return t; })); }
  get(id) { return this.all.find((t) => t.id === id); }
}
export const brief = (t) => ({ id: t.id, idea: t.idea, tested_for: t.by, grade: t.grade, why: t.why, grade_today: t.grade_now, in_markets_like_today: t.now && (({ p, blocks, ...q }) => q)(t.now), past_trades: t.trades, average_result_pct: t.avg_net_pct, ordinary_buying_pct: t.ordinary_pct, bitcoin_same_days_pct: t.bitcoin_pct, earned_its_place: t.trial?.stands, since_2025_the_final_check: t.trial?.since, won_pct: t.won_pct, usual_win_pct: t.usual_win_pct, usual_loss_pct: t.usual_loss_pct, worst_pct: t.worst_pct, ended_at_stop_pct: t.hit_stop_pct, ended_at_target_pct: t.hit_target_pct, luck_pct: t.luck_pct, better_than_ordinary_first_half_pct: t.edge_first_half, better_than_ordinary_second_half_pct: t.edge_second_half, exits: t.rule && { stop_pct: t.rule.stop_pct, target_pct: t.rule.target_pct, hold_days: t.rule.hold_days }, coins_that_meet_it_today: t.matches_now?.slice(0, 25) });
