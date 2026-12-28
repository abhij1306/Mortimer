// Every number on a trade plan is worked out here, from real prices. The agents choose the idea; they never write the arithmetic.
import { ORDER, SLIP, charges, chart, roundTrip, together } from './lab.js';
export const LIMITS = {
  perTrade: 0.01,      // most of the account one plan may lose at its stop, costs included
  position: 0.2,       // most of the account in one share
  openRisk: 0.03,      // most that all stops together may lose
  sameWay: 0.35,       // most of the account in shares that move together
  crash: 0.05, crashLoss: 0.035, // if the market falls 5% in a day, the account may lose at most 3.5%
  gapLoss: 0.02,       // most the account may lose if the share repeats its worst overnight fall of the year
  open: 6, plans: 3, chase: 0.01, liquidity: 0.005, rewardRisk: 1.3,
};
/** How big a plan may be for what past prices proved. Anything worse than "weak" is refused. */
export const PROOF = { strong: 1, some: 0.6, weak: 0.25 };
const r2 = (x) => Math.round(x * 100) / 100, tick = (x) => Math.round(x * 20) / 20, pct = (x) => `${r2(x * 100)}%`;

export function risksHeld(trades, data, index) {
  return trades.filter((t) => t.status === 'open').map((t) => { const b = data[t.sym], now = b?.at(-1).c ?? t.entry; return { sym: t.sym, qty: t.qty, value: now * t.qty, atStop: Math.max(0, (now - t.stop) * t.qty), beta: b ? together(b, index).beta ?? 1 : 1 }; });
}
/** What a win and a loss usually came to in the test, in rupees at this order size. Few trades reach the target, so this says more than the target does. */
const usual = (t, average, value) => { const extra = t.avg_net_pct - average; return Number.isFinite(t.usual_win_pct) && Number.isFinite(t.usual_loss_pct) ? [r2((value * (t.usual_win_pct - extra)) / 100), r2((value * (extra - t.usual_loss_pct)) / 100)] : [null, null]; };
/** How often it must win to break even, from those usual results. */
const winsNeeded = (t, average, rr) => { const [g, l] = usual(t, average, 1e4); return g > 0 && l > 0 ? Math.ceil((100 * l) / (g + l)) : Math.ceil(100 / (1 + rr)); };
/** Builds a plan or says exactly which limit stops it. `trim` lets Bunker Aunty make it smaller, never bigger. */
export function makePlan({ sym, test, company, data, index, settings, trades = [], approved = [], trim = 1 }) {
  const no = (why) => ({ ok: false, why }), b = data[sym]; if (!b || !company) return no(`${sym} is not a share this desk has real prices for`);
  if (!test) return no('No plan without a test on past prices'); const keep = PROOF[test.grade]; if (!keep) return no(`The test came back "${test.grade}": ${test.why}`);
  if (!test.matches_now.includes(sym)) return no(`${sym} does not meet that rule today`);
  const c = chart(b, index), account = settings.capital, entry = c.close, top = tick(entry * (1 + LIMITS.chase)), stop = tick(entry * (1 - test.rule.stop_pct / 100)), target = tick(entry * (1 + test.rule.target_pct / 100));
  const held = risksHeld(trades, data, index), all = [...held, ...approved.map((p) => ({ sym: p.sym, value: p.value, atStop: p.max_loss, beta: p.beta }))];
  if (all.some((p) => p.sym === sym)) return no(`You already have ${sym}`); if (all.length >= LIMITS.open) return no(`${LIMITS.open} open trades is the limit`); if (approved.length >= LIMITS.plans) return no(`${LIMITS.plans} plans is the limit for one morning`);
  const beta = Math.max(0.3, c.beta ?? 1), invested = all.reduce((a, p) => a + p.value, 0), risked = all.reduce((a, p) => a + p.atStop, 0), crashSoFar = all.reduce((a, p) => a + p.value * p.beta * LIMITS.crash, 0);
  const alike = all.filter((p) => data[p.sym] && (together(b, data[p.sym]).correlation ?? 0) > 0.6), alikeValue = alike.reduce((a, p) => a + p.value, 0), perShare = top * (1 + SLIP) - stop * (1 - SLIP), gap = Math.max(0.03, -(c.worst_overnight_gap ?? -5) / 100);
  const lossAt = (q) => q * perShare + charges('buy', q * top) + charges('sell', q * stop), budget = Math.min(settings.perTrade ?? LIMITS.perTrade, 0.02) * account * keep * Math.max(0, Math.min(1, trim)), room = LIMITS.openRisk * account - risked;
  if (room < budget * 0.4) return no(`Your open trades already risk ${pct(risked / account)} of the account`);
  const caps = [['the most one plan may lose', Math.min(budget, room) / perShare], ['the most in one share', (LIMITS.position * account) / top], ['cash left', (account - invested) / (top * 1.003)], ['shares that move together', (LIMITS.sameWay * account - alikeValue) / top], ['a 5% market fall', (LIMITS.crashLoss * account - crashSoFar) / (top * beta * LIMITS.crash)], ['a bad overnight gap', (LIMITS.gapLoss * account) / (top * gap)], ['how much it trades', (LIMITS.liquidity * c.traded_per_day_crore * 1e7) / top]].sort((x, y) => x[1] - y[1]);
  let qty = Math.floor(caps[0][1]); while (qty > 0 && lossAt(qty) > Math.min(budget, room)) qty--;
  if (qty < 1) return no(`Even one share at ₹${entry} breaks the limit on ${caps[0][0]} for an account of ₹${account}`);
  const loss = lossAt(qty), gain = qty * (target * (1 - SLIP) - top * (1 + SLIP)) - charges('buy', qty * top) - charges('sell', qty * target), rr = gain / loss;
  if (rr < LIMITS.rewardRisk) return no(`After costs it risks ₹${r2(loss)} to make ₹${r2(gain)}. That is ${r2(rr)} to 1, and the minimum is ${LIMITS.rewardRisk}`);
  // The test assumed an ordinary order size. Fixed charges bite harder on a small one, so what it earned on average is worked out again.
  const average = test.avg_net_pct + (roundTrip(ORDER) - roundTrip(qty * top)) * 100;
  if (average <= 0) return no(`At ${qty} share${qty === 1 ? '' : 's'} the fixed charges eat the whole average gain of this rule (${r2(average)}% per trade). Too small to be worth it`);
  return { ok: true, sym, name: company.name, sector: company.sector, kind: 'Swing, buy shares', priced_on: c.date, last_close: entry, buy_up_to: top, stop, target, hold_days: test.rule.hold_days, qty, value: r2(qty * top), max_loss: r2(loss), max_loss_pct: r2((loss / account) * 100), gain_at_target: r2(gain), reward_to_risk: r2(rr), wins_needed_pct: winsNeeded(test, average, rr), usual_gain: usual(test, average, qty * top)[0], usual_loss: usual(test, average, qty * top)[1], gap_loss: r2(qty * top * gap), average_past_result_pct: r2(average), limited_by: caps[0][0], beta: r2(beta), moves_with: alike.map((p) => p.sym), crash_loss_all: r2(crashSoFar + qty * top * beta * LIMITS.crash), risk_all: r2(risked + loss), grade: test.grade, chart: c };
}
/** What a real closed trade made, from the prices the owner typed in. */
export function settle(t) { const cost = charges('buy', t.qty * t.entry) + charges('sell', t.qty * t.exit), pnl = r2((t.exit - t.entry) * t.qty - cost); return { ...t, status: 'closed', costs: r2(cost), pnl, r: r2(pnl / Math.max(1, (t.entry - t.stop0) * t.qty)) }; }
/** Did the odds the desk gave match what happened? 0 is perfect, 0.25 is a coin toss. */
export function record(trades) {
  const done = trades.filter((t) => t.status === 'closed'); if (!done.length) return { closed: 0 };
  return { closed: done.length, won: done.filter((t) => t.pnl > 0).length, pnl: r2(done.reduce((a, t) => a + t.pnl, 0)), costs: r2(done.reduce((a, t) => a + t.costs, 0)), average_r: r2(done.reduce((a, t) => a + t.r, 0) / done.length), average_odds_given: Math.round(done.reduce((a, t) => a + t.odds, 0) / done.length), odds_score: r2(done.reduce((a, t) => a + (t.odds / 100 - (t.pnl > 0 ? 1 : 0)) ** 2, 0) / done.length) };
}
