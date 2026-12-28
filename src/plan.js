// Every number on a trade plan is worked out here, from real prices. The agents choose the idea; they never write the arithmetic.
import { FEE, SLIP, chart, roundTrip, sig, together } from './lab.js';
export const LIMITS = {
  perTrade: 0.01,      // most of the account one plan may lose at its stop, costs included
  position: 0.1,       // most of the account in one coin
  openRisk: 0.03,      // most that all stops together may lose
  invested: 0.4,       // most of the account in coins at all: they fall together
  crash: 0.25, crashLoss: 0.08, // if Bitcoin falls 25%, the account may lose at most 8%
  gapLoss: 0.03,       // most the account may lose if the coin repeats its worst day of the year
  open: 6, plans: 3, chase: 0.02, rewardRisk: 1.3, smallest: 10,
};
/** How big a plan may be for what past prices proved. Anything worse than "weak" is refused. */
export const PROOF = { strong: 1, some: 0.6, weak: 0.25 };
const r2 = (x) => Math.round(x * 100) / 100, pct = (x) => `${r2(x * 100)}%`;

const value = (t, b) => (t.value / t.entry) * (b?.at(-1).c ?? t.entry);
/** The calls the owner approved that are still running. */
export const held = (trades) => trades.filter((t) => t.answer === 'approved' && ['waiting', 'open'].includes(t.status));
export function risksHeld(trades, data, index) {
  return held(trades).map((t) => { const b = data[t.sym], now = t.entry ? value(t, b) : t.value, floor = t.entry ? t.value * (t.stop / t.entry) : t.value - t.max_loss; return { sym: t.sym, value: r2(now), atStop: r2(Math.max(0, now - floor)), beta: b ? together(b, index).beta ?? 1.5 : 1.5 }; });
}
/** What a win and a loss usually came to in the test, in dollars at this size. Few trades reach the target, so this says more than the target does. */
const usual = (t, size) => (Number.isFinite(t.usual_win_pct) && Number.isFinite(t.usual_loss_pct) ? [r2((size * t.usual_win_pct) / 100), r2((-size * t.usual_loss_pct) / 100)] : [null, null]);
const winsNeeded = (t, rr) => { const [g, l] = usual(t, 1e4); return g > 0 && l > 0 ? Math.ceil((100 * l) / (g + l)) : Math.ceil(100 / (1 + rr)); };
/** Builds a plan or says exactly which limit stops it. `trim` lets Bunker Aunty make it smaller, never bigger. */
export function makePlan({ sym, test, name, data, index, settings, trades = [], approved = [], trim = 1 }) {
  const no = (why) => ({ ok: false, why }), b = data[sym]; if (!b || !name) return no(`${sym} is not a coin this desk has real prices for`);
  if (!test) return no('No plan without a test on past prices'); const keep = PROOF[test.grade]; if (!keep) return no(`The test came back "${test.grade}": ${test.why}`);
  if (!test.matches_now.includes(sym)) return no(`${sym} does not meet that rule today`);
  const c = chart(b, index), account = settings.capital, last = c.close, top = sig(last * (1 + LIMITS.chase)), stop = sig(last * (1 - test.rule.stop_pct / 100)), target = sig(last * (1 + test.rule.target_pct / 100));
  const all = [...risksHeld(trades, data, index), ...approved.map((p) => ({ sym: p.sym, value: p.value, atStop: p.max_loss, beta: p.beta }))];
  if (all.some((p) => p.sym === sym)) return no(`There is already an open call on ${sym}`); if (all.length >= LIMITS.open) return no(`${LIMITS.open} open calls is the limit`); if (approved.length >= LIMITS.plans) return no(`${LIMITS.plans} plans is the limit for one meeting`);
  const beta = Math.max(0.5, c.beta ?? 1.5), sum = (f) => all.reduce((a, p) => a + f(p), 0), invested = sum((p) => p.value), risked = sum((p) => p.atStop), crashSoFar = sum((p) => Math.min(p.value, p.value * p.beta * LIMITS.crash));
  const alike = all.filter((p) => data[p.sym] && (together(b, data[p.sym]).correlation ?? 0) > 0.6), lossShare = 1 - stop / top + (FEE + SLIP) * (1 + stop / top), worst = Math.max(0.1, -(c.worst_day ?? -20) / 100), crashShare = Math.min(1, beta * LIMITS.crash);
  const budget = Math.min(settings.perTrade ?? LIMITS.perTrade, 0.02) * account * keep * Math.max(0, Math.min(1, trim)), room = LIMITS.openRisk * account - risked;
  if (room < budget * 0.4) return no(`Open calls already risk ${pct(risked / account)} of the account`);
  const caps = [['the most one plan may lose', Math.min(budget, room) / lossShare], ['the most in one coin', LIMITS.position * account], ['the most in coins altogether', LIMITS.invested * account - invested], ['a 25% fall in Bitcoin', (LIMITS.crashLoss * account - crashSoFar) / crashShare], ['a repeat of its worst day', (LIMITS.gapLoss * account) / worst]].sort((x, y) => x[1] - y[1]);
  const size = Math.floor(caps[0][1]); if (size < LIMITS.smallest) return no(`The limit on ${caps[0][0]} leaves less than $${LIMITS.smallest} to buy with`);
  const loss = size * lossShare, gain = size * (target / top - 1 - (FEE + SLIP) * (1 + target / top)), rr = gain / loss;
  if (rr < LIMITS.rewardRisk) return no(`After costs it risks $${r2(loss)} to make $${r2(gain)}. That is ${r2(rr)} to 1, and the minimum is ${LIMITS.rewardRisk}`);
  return { ok: true, sym, name, priced_on: c.date, last_close: last, buy_up_to: top, stop, target, hold_days: test.rule.hold_days, value: size, coins: sig(size / top, 4), max_loss: r2(loss), max_loss_pct: r2((loss / account) * 100), gain_at_target: r2(gain), reward_to_risk: r2(rr), wins_needed_pct: winsNeeded(test, rr), usual_gain: usual(test, size)[0], usual_loss: usual(test, size)[1], bad_day_loss: r2(size * worst), average_past_result_pct: test.avg_net_pct, limited_by: caps[0][0], beta: r2(beta), moves_with: alike.map((p) => p.sym), crash_loss_all: r2(crashSoFar + size * crashShare), risk_all: r2(risked + loss), invested_all: r2(invested + size), grade: test.grade, chart: c };
}
/**
 * Follows every call on real closing prices, by the rules it was tested with. The clock starts at the first close after the meeting,
 * so no call can use a price the team had already seen. Nothing is bought or sold: this is how the team's calls are scored.
 */
export function follow(trades, data) {
  const news = [];
  for (const t of trades) {
    if (t.status === 'closed' || t.status === 'missed') continue; const b = data[t.sym]; if (!b) continue;
    if (t.status === 'waiting') {
      const first = b.find((x) => x.d >= t.made_on); if (!first) continue; t.opened = first.d; if (first.c > t.buy_up_to || first.c <= t.stop) { t.status = 'missed'; t.why_missed = first.c <= t.stop ? 'It fell to the stop before the first price.' : 'It rose past the highest price the plan allowed.'; news.push(t); continue; }
      t.entry = first.c; t.status = 'open';
    }
    const i = b.findIndex((x) => x.d === t.opened), later = b.slice(i + 1), k = later.findIndex((x, n) => x.c <= t.stop || x.c >= t.target || n + 1 >= t.hold_days); t.now = later.at(-1)?.c ?? t.entry; t.now_pct = r2((t.now / t.entry - 1) * 100); if (k < 0) continue;
    const x = later[k]; Object.assign(t, { status: 'closed', closed: x.d, exit: x.c, how: x.c <= t.stop ? 'stop' : x.c >= t.target ? 'target' : 'time', result_pct: r2((x.c / t.entry - 1 - roundTrip) * 100) }); t.profit = r2((t.value * t.result_pct) / 100); news.push(t);
  }
  return news;
}
/** Did the odds the desk gave match what happened? 0 is perfect, 0.25 is a coin toss. */
export function record(trades) {
  const of = (list) => { const done = list.filter((t) => t.status === 'closed'); if (!done.length) return { closed: 0 }; const avg = (f) => done.reduce((a, t) => a + f(t), 0) / done.length; return { closed: done.length, won: done.filter((t) => t.result_pct > 0).length, average_result_pct: r2(avg((t) => t.result_pct)), total: r2(done.reduce((a, t) => a + t.profit, 0)), average_odds_given: Math.round(avg((t) => t.odds)), odds_score: r2(avg((t) => (t.odds / 100 - (t.result_pct > 0 ? 1 : 0)) ** 2)) }; };
  return { approved: of(trades.filter((t) => t.answer === 'approved')), not_approved: of(trades.filter((t) => t.answer !== 'approved')) };
}
