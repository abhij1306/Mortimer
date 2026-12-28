// Every number on a call is worked out here, from real market data. The agents choose the idea; they never write the arithmetic.
// All sizes are shares of the account in %, so no dollar figure of the owner's ever reaches an agent or a visitor.
import { FEE, SLIP, exit, roundTrip, sig, together } from './lab.js';
import { openCost, settle, valueNow } from './options.js';

/** How much of the normal risk a call may take for what was proven. Anything else is refused. */
export const PROOF = { strong: 1, some: 0.6, weak: 0.25, thin: 0.25, untested: 1 / 6 };
const ORDER = ['weak', 'some', 'strong'], CHASE = 0.02, REWARD = 1.2, GAP = 3;
export const SHOCKS = [-25, -10, 10, 25];
const r2 = (x) => Math.round(x * 100) / 100, last = (b) => b.at(-1), CREDIT = new Set(['bull_put_credit', 'bear_call_credit', 'iron_condor']);
/** The calls the owner approved that are still running. */
export const held = (calls) => calls.filter((c) => c.answer === 'approved' && ['waiting', 'open'].includes(c.status));
const daysLeft = (c, asOf) => Math.max(0, c.hold_days - (c.opened ? Math.round((Date.parse(asOf) - Date.parse(c.opened)) / 86_400_000) : 0));

/** What one call would gain or lose, in % of the account, if Bitcoin moved by `shock` % at once. Coins move with their own beta; options are priced again. */
function shocked(c, m, shock) {
  const btc = m.data.BTC, s = last(btc).c;
  if (c.kind === 'option') { const now = s * (1 + shock / 100), bump = shock <= -20 ? 15 : shock < 0 ? 6 : 0, v = valueNow(m.surface()[1], now, c.legs, Math.max(0.5, daysLeft(c, m.asOf)), bump); return Math.max(-c.risk_pct, ((v - c.pays) / c.max_loss) * c.risk_pct); }
  const beta = Math.max(0.5, together(m.data[c.coin] ?? btc, btc).beta ?? 1.5), size = c.entry ? c.size_pct * (last(m.data[c.coin]).c / c.entry) : c.size_pct; return Math.max(-size, size * beta * (shock / 100));
}
/** The whole book at once: what is at risk, how it behaves in shocks, and which calls are really the same bet. */
export function book(calls, m, settings) {
  const run = held(calls), spot = run.filter((c) => c.kind !== 'option'), opt = run.filter((c) => c.kind === 'option'), sum = (a, f) => r2(a.reduce((x, c) => x + f(c), 0)), alike = [];
  for (let i = 0; i < spot.length; i++) for (let j = i + 1; j < spot.length; j++) { const k = together(m.data[spot[i].coin], m.data[spot[j].coin]).correlation; if (k > 0.6) alike.push([spot[i].coin, spot[j].coin, k]); }
  const shocks = Object.fromEntries(SHOCKS.map((s) => [s, sum(run, (c) => shocked(c, m, s))])), day = replay(spot, m);
  return { calls: run.length, risk_pct: sum(run, (c) => c.risk_pct), risk_limit: settings.risk_total, invested_pct: sum(spot, (c) => c.size_pct), invested_limit: settings.invested, options_risk_pct: sum(opt, (c) => c.risk_pct), options_limit: settings.options_risk, shocks, crash_limit: settings.crash_loss, moves_together: alike, ...day };
}
/** The worst day and month today's coins would have had together over the last two years, at today's sizes. */
function replay(spot, m) {
  if (!spot.length) return {}; const n = 730, total = Array(n).fill(0); for (const c of spot) { const b = m.data[c.coin], from = b.length - n; for (let i = 0; i < n; i++) { const k = from + i; if (k > 0) total[i] += c.size_pct * (b[k].c / b[k - 1].c - 1); } }
  let worst = 0; for (let i = 29; i < n; i++) { let s = 0; for (let k = i - 29; k <= i; k++) s += total[k]; worst = Math.min(worst, s); } return { worst_day_in_2_years_pct: r2(Math.min(...total)), worst_30_days_in_2_years_pct: r2(worst) };
}

const no = (why) => ({ ok: false, why });
/** The checks that every call goes through, whatever it is. Returns how much risk is left for it, in % of the account. */
function room(calls, fresh, m, st, proof) {
  const all = [...held(calls), ...fresh]; if (all.length >= st.open_calls) return no(`${st.open_calls} open calls is your limit`); if (fresh.length >= st.calls_per_shift) return no(`${st.calls_per_shift} new calls a shift is your limit`);
  const keep = PROOF[proof]; if (!keep) return no(`The evidence is "${proof}", which is not enough for any call`); if (proof === 'untested' ? !st.untested : proof !== 'thin' && ORDER.indexOf(proof) < ORDER.indexOf(st.proof)) return no(proof === 'untested' ? 'Untested calls are switched off' : `The evidence is only "${proof}", and you asked for "${st.proof}" or better`);
  const used = all.reduce((a, c) => a + c.risk_pct, 0), want = st.risk_per_call * keep, left = st.risk_total - used; if (left < want * 0.4) return no(`Open calls already risk ${r2(used)}% of the account, and your limit is ${st.risk_total}%`);
  return { ok: true, budget: Math.min(want, left), all };
}
const crashRoom = (all, m, st) => st.crash_loss + all.reduce((a, c) => a + Math.min(0, shocked(c, m, -25)), 0);
const coinRules = (coin, st) => (st.never_coins.includes(coin) ? `You told the desk never to trade ${coin}` : st.only_coins.length && !st.only_coins.includes(coin) ? `${coin} is not on your list of coins` : null);

/** A plan to buy a coin, or exactly which limit stops it. `test` holds the exits and the proof. `trim` can only make it smaller. */
export function planCoin({ coin, test, m, settings: st, calls = [], fresh = [], trim = 1 }) {
  const b = m.data[coin]; if (!b || !m.now.includes(coin)) return no(`${coin} is not a coin the desk follows today`); const barred = coinRules(coin, st); if (barred) return no(barred);
  if (test.grade !== 'untested' && !test.matches_now.includes(coin)) return no(`${coin} does not meet that rule today`); const { stop_pct, target_pct, hold_days } = test.rule;
  if (hold_days < st.hold_min || hold_days > st.hold_max) return no(`It holds for up to ${hold_days} days, and you asked for ${st.hold_min} to ${st.hold_max}`);
  const proof = test.grade_now ?? test.grade, r = room(calls, fresh, m, st, proof); if (!r.ok) return proof === test.grade ? r : no(`${r.why}. Over all markets its grade is "${test.grade}", but this is about today: ${test.now.why}`); if (r.all.some((c) => c.coin === coin && c.kind !== 'option')) return no(`There is already an open call on ${coin}`);
  const c = last(b).c, top = sig(c * (1 + CHASE)), stop = sig(c * (1 - stop_pct / 100)), target = sig(c * (1 + target_pct / 100)), lossShare = 1 - stop / top + (FEE + SLIP) * (1 + stop / top), gainShare = target / top - 1 - (FEE + SLIP) * (1 + target / top);
  const beta = Math.max(0.5, together(b, m.data.BTC).beta ?? 1.5), yr = b.slice(-366), worst = Math.max(0.1, -Math.min(...yr.slice(1).map((x, k) => x.c / yr[k].c - 1))), invested = r.all.filter((x) => x.kind !== 'option').reduce((a, x) => a + x.size_pct, 0);
  const caps = [['your risk per call', (r.budget * Math.max(0, Math.min(1, trim))) / lossShare], ['your limit in one coin', st.per_coin], ['your limit in coins at once', st.invested - invested], ['your crash limit', crashRoom(r.all, m, st) / Math.min(1, beta * 0.25)], ['a repeat of its worst day', GAP / worst]].sort((x, y) => x[1] - y[1]), size = Math.floor(caps[0][1] * 100) / 100;
  if (size < 0.1) return no(`There is no room left under ${caps[0][0]}`); const rr = gainShare / lossShare; if (rr < REWARD) return no(`After costs it risks 1 to make ${r2(rr)}. The least the desk accepts is ${REWARD}`);
  const all = book([...calls, ...fresh.map((x) => ({ ...x, answer: 'approved' })), { kind: 'coin', coin, size_pct: size, risk_pct: size * lossShare, answer: 'approved', status: 'waiting' }], m, st);
  return { ok: true, kind: 'coin', coin, name: m.names[coin], priced_on: m.asOf, price: sig(c), buy_up_to: top, stop, target, stop_pct, target_pct, hold_days, size_pct: size, risk_pct: r2(size * lossShare), gain_pct: r2(size * gainShare), reward_to_risk: r2(rr), limited_by: caps[0][0], beta: r2(beta), worst_day_pct: r2(-worst * 100), proof, book_after: all };
}
/** A plan for a Bitcoin options position. Its size is set by its largest loss. */
export function planOption({ position: p, test, m, settings: st, calls = [], fresh = [], trim = 1 }) {
  if (!st.options) return no('Bitcoin options are switched off'); if (CREDIT.has(p.structure) && !st.sell_options) return no('Positions that collect premium are switched off'); const barred = coinRules('BTC', st); if (barred) return no(barred);
  if (p.days < st.hold_min || p.days > st.hold_max) return no(`It lasts ${p.days} days, and you asked for ${st.hold_min} to ${st.hold_max}`);
  const r = room(calls, fresh, m, st, test.grade); if (!r.ok) return r; const open = r.all.filter((x) => x.kind === 'option').reduce((a, x) => a + x.risk_pct, 0);
  const caps = [['your risk per call', r.budget * Math.max(0, Math.min(1, trim))], ['your limit in options', st.options_risk - open], ['your crash limit', crashRoom(r.all, m, st)]].sort((x, y) => x[1] - y[1]), risk = Math.floor(caps[0][1] * 100) / 100; if (risk < 0.05) return no(`There is no room left under ${caps[0][0]}`);
  const call = { kind: 'option', coin: 'BTC', name: p.name, view: p.view, structure: p.structure, priced_on: m.asOf, price: p.spot, legs: p.legs, pays: p.pays, pay_at_most: Math.round(p.pays + p.max_loss * 0.08), max_loss: p.max_loss, max_gain: p.max_gain, break_even: p.break_even, hold_days: p.days, risk_pct: risk, gain_pct: p.max_gain === null ? null : r2((risk * p.max_gain) / p.max_loss), reward_to_risk: p.max_gain === null ? null : r2(p.max_gain / p.max_loss), delta: p.delta, gamma: p.gamma, theta_a_day: p.theta_a_day, vega_a_point: p.vega_a_point, curve: p.curve, past_odds_pct: p.past_odds_pct, priced_from: p.priced_from, limited_by: caps[0][0], proof: test.grade };
  return { ok: true, ...call, book_after: book([...calls, ...fresh.map((x) => ({ ...x, answer: 'approved' })), { ...call, answer: 'approved', status: 'waiting' }], m, st) };
}

/**
 * Follows every call on real prices, approved or not. The clock starts at the first close after the call was made, so it can't use a price the team had already seen.
 * Nothing is bought or sold: this is how the desk's calls are scored.
 */
export function follow(calls, m) {
  const news = [];
  for (const c of calls) {
    if (['closed', 'missed'].includes(c.status)) continue; const b = m.data[c.coin], first = b?.findIndex((x) => x.d >= c.made_on); if (!b || first < 0) continue; const miss = (why) => { c.status = 'missed'; c.why_missed = why; news.push(c); };
    if (c.kind === 'option') {
      if (c.status === 'waiting') { const s = volOn(m, b[first].d); if (!s) continue; const cost = openCost(s, b[first].c, c.legs.map((l) => ({ kind: l.kind, strike: l.strike, side: l.side === 'buy' ? 1 : -1 })), c.hold_days).total; c.opened = b[first].d; if (cost > c.pay_at_most) { miss('By the first close it cost more than the call allowed.'); continue; } c.entry = b[first].c; c.pays = Math.round(cost); c.status = 'open'; }
      const end = b.findIndex((x) => x.d === c.opened) + c.hold_days, left = end - (b.length - 1);
      if (left > 0) { const s = volOn(m, last(b).d); if (s) c.now_pct = r2(((valueNow(s, last(b).c, c.legs, left) - c.pays) / c.max_loss) * 100); c.now = last(b).c; continue; }
      const got = Math.max(-1, (settle(c.legs, b[end].c) - c.pays) / c.max_loss); Object.assign(c, { status: 'closed', closed: b[end].d, exit: b[end].c, how: 'expiry', result_pct: r2(got * 100), account_pct: r2(got * c.risk_pct) }); news.push(c); continue;
    }
    if (c.status === 'waiting') { const x = b[first]; c.opened = x.d; if (x.c > c.buy_up_to || x.c <= c.stop) { miss(x.c <= c.stop ? 'It fell to the stop before the first price.' : 'It rose past the highest price the call allowed.'); continue; } c.entry = x.c; c.status = 'open'; }
    const i = b.findIndex((x) => x.d === c.opened); c.now = last(b).c; c.now_pct = r2((c.now / c.entry - 1) * 100);
    for (let k = i + 1; k < b.length; k++) { const x = exit(b[k], c.stop, c.target) ?? (k - i >= c.hold_days ? ['time', b[k].c] : null); if (!x) continue; const net = x[1] / c.entry - 1 - roundTrip; Object.assign(c, { status: 'closed', closed: b[k].d, exit: sig(x[1]), how: x[0], result_pct: r2(net * 100), account_pct: r2(net * c.size_pct) }); news.push(c); break; }
  }
  return news;
}
const volOn = (m, d) => { for (let n = 0; n < 4; n++) { const s = m.vol.days[new Date(Date.parse(d) - n * 86_400_000).toISOString().slice(0, 10)]; if (s) return s; } return null; };

/** Results so far, and whether the odds each specialist gave matched what happened (0 is perfect, 0.25 is a coin toss). */
export function record(calls) {
  const of = (a) => { const done = a.filter((c) => c.status === 'closed'), avg = (f) => done.reduce((x, c) => x + f(c), 0) / done.length; return { open: a.filter((c) => ['open', 'waiting'].includes(c.status)).length, closed: done.length, ...(done.length ? { won: done.filter((c) => c.result_pct > 0).length, account_pct: r2(done.reduce((x, c) => x + c.account_pct, 0)), average_odds_given: Math.round(avg((c) => c.odds)), odds_score: r2(avg((c) => (c.odds / 100 - +(c.result_pct > 0)) ** 2)) } : {}) }; };
  return { approved: of(calls.filter((c) => c.answer === 'approved')), not_approved: of(calls.filter((c) => c.answer !== 'approved')), by_specialist: Object.fromEntries([...new Set(calls.map((c) => c.by))].map((w) => [w, of(calls.filter((c) => c.by === w))])) };
}
