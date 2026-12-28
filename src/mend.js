// Mortimer repairs a rule somebody made up. He tries one change at a time, keeps the one that did best before 2025, and only then looks at what it has done since.
// The two periods never mix, so a repair that merely fits the past is caught.
import { SPLIT, collect, readRule } from './lab.js';
const has = (r, m, of) => r.conditions.some((c) => c.measure === m && c.of === of), add = (r, c) => ({ ...r, conditions: [...r.conditions, c] }), c = (measure, n, op, value, of) => ({ measure, n, op, value, ...(of ? { of } : {}) });

/** The changes he tries, each a whole rule with a name for what was changed. */
export function changes(given) {
  const r = readRule(given), out = [], room = r.conditions.length < 5, put = (id, rule) => { try { out.push({ id, rule: readRule(rule) }); } catch { /* not a rule he could trade */ } };
  if (room) {
    if (!has(r, 'close_vs_avg', 'BTC')) { put('btc_up', add(r, c('close_vs_avg', 200, '>', 0, 'BTC'))); put('btc_down', add(r, c('close_vs_avg', 200, '<', 0, 'BTC'))); }
    if (!has(r, 'close_vs_avg')) { put('own_up', add(r, c('close_vs_avg', 200, '>', 0))); put('own_down', add(r, c('close_vs_avg', 200, '<', 0))); }
    if (!has(r, 'daily_swing')) put('calm', add(r, c('daily_swing', 60, '<', 3.5))); if (!has(r, 'return_rank')) put('leader', add(r, c('return_rank', 90, '>', 75))); if (!has(r, 'volume_ratio')) put('volume', add(r, c('volume_ratio', 20, '>', 2)));
  }
  put('longer', { ...r, hold_days: Math.min(180, r.hold_days * 2) }); put('shorter', { ...r, hold_days: Math.max(3, Math.round(r.hold_days / 2)) }); put('wider', { ...r, stop_pct: Math.min(40, r.stop_pct * 2), target_pct: Math.max(r.target_pct, Math.min(40, r.stop_pct * 2)) }); put('tighter', { ...r, stop_pct: Math.max(4, Math.round(r.stop_pct / 2)) }); put('goal', { ...r, target_pct: Math.max(r.stop_pct, 40) });
  const me = JSON.stringify(r); return out.filter((x) => JSON.stringify(x.rule) !== me);
}
const mean = (a) => Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 100) / 100, sum = (a) => (a.length ? { trades: a.length, won_pct: Math.round((100 * a.filter((t) => t.net > 0).length) / a.length), average_pct: mean(a.map((t) => t.net)), bitcoin_pct: mean(a.map((t) => t.btc)) } : { trades: 0 });
/** Up to two rounds: the best change is kept, and then changed once more if that helps on the same early years. */
export function mend(data, given) {
  const memo = {}, look = (rule) => { const t = collect(data, rule, {}, { quick: true, memo }).trades.filter((x) => Number.isFinite(x.btc)); return { rule, before: sum(t.filter((x) => x.end < SPLIT)), since: sum(t.filter((x) => x.d >= SPLIT)) }; }, over = (x) => (x.before.trades >= 60 ? x.before.average_pct - x.before.bitcoin_pct : -Infinity);
  const yours = look(readRule(given)), steps = []; let best = yours, tried = 0;
  for (let round = 0; round < 2; round++) { const all = changes(best.rule).filter((x) => !steps.some((q) => q.id === x.id)).map((x) => ({ id: x.id, ...look(x.rule) })), top = all.reduce((a, b) => (over(b) > over(a) ? b : a)); tried += all.length; if (!(over(top) > over(best) + 0.2)) break; steps.push({ id: top.id, tried: all.map((x) => ({ id: x.id, over_pct: x.before.trades >= 60 ? Math.round(over(x) * 100) / 100 : null })), before: top.before }); best = top; }
  const s = best.since; return { tried, steps, yours, pick: steps.length ? best : null, held: !!steps.length && s.trades >= 30 && s.average_pct > 0 && s.average_pct > s.bitcoin_pct };
}
