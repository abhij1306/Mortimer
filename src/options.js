// The arithmetic of Bitcoin options. Volatility is real and published; each premium is worked out from it with the standard Black-76 formula,
// then made worse by a trading cost. So a premium here is an estimate, never a quote, and the desk always says so.
const YEAR = 365, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), r2 = (x) => Math.round(x * 100) / 100;
/** What trading costs: each leg fills 1.5 volatility points worse than the middle, and pays 0.03% of Bitcoin's price, at most 12.5% of the premium. */
export const COST = { vol: 1.5, fee: 0.0003, feeCap: 0.125 };

const pdf = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
export function cdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x)), p = pdf(x) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - p : p;
}
/** Price and sensitivities of one option on a coin priced at `s`. `vol` is in points a year (60 means 60%). No interest is assumed. */
export function option(kind, s, k, days, vol) {
  const call = kind === 'call', t = days / YEAR, v = (vol / 100) * Math.sqrt(t);
  if (!(t > 0) || !(v > 0)) return { price: Math.max(0, call ? s - k : k - s), delta: call ? +(s > k) : -(s < k), gamma: 0, theta: 0, vega: 0 };
  const d1 = Math.log(s / k) / v + v / 2, d2 = d1 - v;
  return { price: call ? s * cdf(d1) - k * cdf(d2) : k * cdf(-d2) - s * cdf(-d1), delta: call ? cdf(d1) : cdf(d1) - 1, gamma: pdf(d1) / (s * v), theta: (-s * pdf(d1) * (vol / 100)) / (2 * Math.sqrt(t)) / YEAR, vega: (s * pdf(d1) * Math.sqrt(t)) / 100 };
}

/** At-the-money volatility, skew and wings for any number of days, between the published terms. Outside them the nearest one is used. */
export function termAt(surface, days) {
  const at = Object.entries(surface.terms).map(([d, x]) => [+d, x]).sort((a, b) => a[0] - b[0]);
  if (days <= at[0][0]) return at[0][1]; if (days >= at.at(-1)[0]) return at.at(-1)[1];
  const i = at.findIndex(([d]) => d >= days), [d1, a] = at[i - 1], [d2, b] = at[i], w = (days - d1) / (d2 - d1), variance = (1 - w) * a[0] ** 2 * d1 + w * b[0] ** 2 * d2;
  return [Math.sqrt(variance / days), (1 - w) * a[1] + w * b[1], (1 - w) * a[2] + w * b[2]];
}
/** Volatility for a strike: a curve through the at-the-money, 25-delta put and 25-delta call points, held level far out where nothing is published. */
export function volAt(surface, s, k, days) {
  const [atm, rr, bf] = termAt(surface, days), q = 0.6745, y = clamp(Math.log(k / s) / ((atm / 100) * Math.sqrt(days / YEAR)), -1.6, 1.6);
  return Math.max(5, atm + (rr / (2 * q)) * y + (bf / q ** 2) * y * y);
}
/** The strike whose delta is closest to the one asked for, rounded to a strike that is usually listed. */
export function strikeFor(surface, kind, s, days, delta) {
  let lo = s * 0.2, hi = s * 5; const want = Math.abs(delta);
  for (let n = 0; n < 60; n++) { const k = Math.sqrt(lo * hi), d = Math.abs(option(kind, s, k, days, volAt(surface, s, k, days)).delta); if ((kind === 'call') === d > want) lo = k; else hi = k; }
  return roundStrike(Math.sqrt(lo * hi), s);
}
export const roundStrike = (k, s) => { const step = s > 20_000 ? 1000 : s > 5000 ? 500 : 100; return Math.round(k / step) * step; };

/** Every structure here has a largest loss known before it is entered. */
export const STRUCTURES = {
  long_call: { name: 'Long call', view: 'up, sharply', legs: [['call', 1, 'near']] },
  long_put: { name: 'Long put', view: 'down, sharply', legs: [['put', 1, 'near']] },
  bull_call_spread: { name: 'Bull call spread', view: 'up, to a point', legs: [['call', 1, 'near'], ['call', -1, 'far']] },
  bear_put_spread: { name: 'Bear put spread', view: 'down, to a point', legs: [['put', 1, 'near'], ['put', -1, 'far']] },
  bull_put_credit: { name: 'Bull put credit spread', view: 'not much lower', legs: [['put', -1, 'near'], ['put', 1, 'far']] },
  bear_call_credit: { name: 'Bear call credit spread', view: 'not much higher', legs: [['call', -1, 'near'], ['call', 1, 'far']] },
  iron_condor: { name: 'Iron condor', view: 'stays in a range', legs: [['put', -1, 'near'], ['put', 1, 'far'], ['call', -1, 'near'], ['call', 1, 'far']] },
  long_straddle: { name: 'Long straddle', view: 'a big move either way', legs: [['call', 1, 'near'], ['put', 1, 'near']] },
};
/** Turns a spec (deltas or exact strikes) into legs with strikes. */
export function build(surface, s, spec) {
  const shape = STRUCTURES[spec.structure]; if (!shape) throw new Error(`structure is one of ${Object.keys(STRUCTURES).join(', ')}`);
  const days = Math.round(+spec.days); if (!(days >= 5 && days <= 120)) throw new Error('days is 5 to 120');
  const near = +(spec.near_delta ?? 0.5), far = +(spec.far_delta ?? 0.2); if (!(near >= 0.05 && near <= 0.7) || !(far >= 0.03 && far < near)) throw new Error('near_delta is 0.05 to 0.7, and far_delta is smaller than it');
  const legs = shape.legs.map(([kind, side, which]) => ({ kind, side, strike: spec.structure === 'long_straddle' ? roundStrike(s, s) : strikeFor(surface, kind, s, days, which === 'near' ? near : far) }));
  for (const kind of ['call', 'put']) { const two = legs.filter((l) => l.kind === kind); if (two.length === 2 && two[0].strike === two[1].strike) two[1].strike += (kind === 'call' ? 1 : -1) * (s > 20_000 ? 1000 : 500); }
  return { legs, days };
}
const worth = (legs, s) => legs.reduce((a, l) => a + l.side * Math.max(0, l.kind === 'call' ? s - l.strike : l.strike - s), 0);
/** What the whole position costs to open (negative: money received), for one Bitcoin of size, after trading costs. */
export function openCost(surface, s, legs, days, cost = COST) {
  let total = 0, middle = 0; const parts = [];
  for (const l of legs) {
    const iv = volAt(surface, s, l.strike, days), mid = option(l.kind, s, l.strike, days, iv), fill = option(l.kind, s, l.strike, days, Math.max(1, iv + l.side * cost.vol)).price, fee = Math.min(cost.fee * s, cost.feeCap * Math.max(fill, 0));
    total += l.side * fill + fee; middle += l.side * mid.price; parts.push({ ...l, vol: r2(iv), estimate: Math.round(fill), ...mid });
  }
  return { total, middle, parts };
}
/** The full picture of a position, per Bitcoin of size. */
export function price(surface, s, spec) {
  const { legs, days } = build(surface, s, spec), { total, middle, parts } = openCost(surface, s, legs, days), strikes = legs.map((l) => l.strike), at = [0, ...strikes, s * 10].map((x) => worth(legs, x) - total);
  const loss = -Math.min(...at), open = at.at(-1) > Math.max(...at.slice(0, -1)) + 1, best = open ? null : Math.max(...at); if (!(loss > 0)) throw new Error('These strikes make no sense together');
  const lo = Math.min(s, ...strikes) * 0.72, hi = Math.max(s, ...strikes) * 1.28, curve = [], even = []; let last = null;
  for (let i = 0; i <= 120; i++) { const x = lo + ((hi - lo) * i) / 120, y = worth(legs, x) - total; if (last && y * last[1] < 0) even.push(Math.round(last[0] + ((x - last[0]) * -last[1]) / (y - last[1]))); last = [x, y]; if (i % 2 === 0) curve.push([Math.round(x), Math.round(y)]); }
  const greek = (g) => parts.reduce((a, p) => a + p.side * p[g], 0);
  return { structure: spec.structure, name: STRUCTURES[spec.structure].name, view: STRUCTURES[spec.structure].view, days, spot: Math.round(s), legs: parts.map((p) => ({ side: p.side > 0 ? 'buy' : 'sell', kind: p.kind, strike: p.strike, vol: p.vol, estimated_premium: p.estimate, delta: r2(p.delta) })), pays: Math.round(total), costs_of_trading: Math.round(total - middle), max_loss: Math.round(loss), max_gain: best === null ? null : Math.round(best), break_even: even, delta: r2(greek('delta')), gamma: +greek('gamma').toPrecision(3), theta_a_day: r2(greek('theta')), vega_a_point: r2(greek('vega')), curve };
}
export const settle = (legs, s) => worth(legs.map((l) => ({ ...l, side: l.side === 'buy' ? 1 : l.side === 'sell' ? -1 : l.side })), s);
/** What an open position would fetch now, at today's volatility, before the cost of closing it. */
export const valueNow = (surface, s, legs, daysLeft, bump = 0) => legs.reduce((a, l) => { const side = l.side === 'buy' ? 1 : l.side === 'sell' ? -1 : l.side; return a + side * option(l.kind, s, l.strike, daysLeft, volAt(surface, s, l.strike, Math.max(1, daysLeft)) + bump).price; }, 0);

/**
 * Runs a structure over every past day with real volatility on record, held to its last day and settled on Bitcoin's real closing price.
 * `btc` is Bitcoin's bars. `when` may ask for volatility that is dear or cheap against what Bitcoin really did over the last 30 days.
 */
export function testStructure(vol, btc, spec, when = {}) {
  const index = new Map(btc.map((b, i) => [b.d, i])), out = [], days = Math.round(+spec.days);
  const moved = (i) => { const a = []; for (let k = i - 29; k <= i; k++) a.push(Math.log(btc[k].c / btc[k - 1].c)); return Math.sqrt((a.reduce((x, y) => x + y * y, 0) / 30) * YEAR) * 100; };
  for (const [d, s] of Object.entries(vol.days).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const i = index.get(d); if (i === undefined || i < 31 || !btc[i + days]) continue; if (s.index && (days < 14 || days > 45)) continue; // the old index only speaks for about 30 days
    const gap = termAt(s, 30)[0] - moved(i); if (when.min_premium !== undefined && gap < when.min_premium) continue; if (when.max_premium !== undefined && gap > when.max_premium) continue;
    let p; try { p = price(s, btc[i].c, spec); } catch { continue; }
    out.push({ d, net: ((settle(p.legs, btc[i + days].c) - p.pays) / p.max_loss) * 100 });
  }
  if (out.length < 20) return { days_tested: out.length, grade: 'too few', why: `Only ${out.length} past days fit. That proves nothing.` };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, net = out.map((x) => x.net), spells = {}; for (const x of out) (spells[Math.floor(Date.parse(x.d) / 86_400_000 / days)] ??= []).push(x.net);
  const each = Object.values(spells).map(mean), avg = mean(each), sd = Math.sqrt(each.reduce((a, x) => a + (x - avg) ** 2, 0) / Math.max(1, each.length - 1)), t = avg / (sd / Math.sqrt(each.length) || 1), half = Math.floor(each.length / 2), h1 = mean(each.slice(0, half)), h2 = mean(each.slice(half));
  const [grade, why] = avg <= 0 ? ['against', 'It lost money after costs.'] : h1 <= 0 || h2 <= 0 ? ['weak', 'It only made money in one half of the record.'] : t > 2 && each.length >= 15 ? ['some', 'It made money in both halves, but the record is short, so this is the best grade an option test can get.'] : ['weak', 'It made a little, but the record is too short to rule out luck.'];
  return { days_tested: out.length, separate_spells: each.length, from: out[0].d, to: out.at(-1).d, grade, why, won_pct: Math.round((net.filter((x) => x > 0).length / net.length) * 100), average_result_pct_of_risk: r2(avg), first_half: r2(h1), second_half: r2(h2), worst_pct_of_risk: r2(Math.min(...net)), t: r2(t) };
}
/** How often Bitcoin's real past moves over the same number of days would have made this position money. */
export function pastOdds(btc, p, years = 3) {
  const from = Math.max(0, btc.length - years * 365 - p.days); let n = 0, won = 0;
  for (let i = from; i + p.days < btc.length; i++) { n++; if (settle(p.legs, p.spot * (btc[i + p.days].c / btc[i].c)) > p.pays) won++; }
  return n ? Math.round((won / n) * 100) : null;
}
