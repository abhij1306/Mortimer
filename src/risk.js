// The rules Risk Aunty enforces. They are code, not advice: whatever a model says, nothing gets past check().
export const LIMITS = {
  perTrade: 0.005,   // most of the account one trade may lose at its stop
  position: 0.15,    // most of the account in one share
  openRisk: 0.03,    // most that all stops together may lose
  positions: 6, perSector: 2, perDay: 2,
  stopMin: 0.015, stopMax: 0.1, // how far away a stop may sit
  liquidity: 0.01,   // most of a share's usual daily trade we may buy
  dayLoss: 0.02,     // lose this in a day and nothing new is bought that evening
  probation: 0.05, suspend: 0.1, // fall from the peak: half size, then stop until the owner says so
};
export const RISK_CHOICES = { careful: 0.0025, normal: 0.005, bold: 0.0075 };

export function standing(curve, peakFrom = 0) {
  const vals = curve.slice(peakFrom).map((x) => x.v); if (!vals.length) return { fall: 0, today: 0, word: 'fine' };
  const now = vals.at(-1), fall = 1 - now / Math.max(...vals), today = vals.length > 1 ? now / vals.at(-2) - 1 : 0;
  return { fall, today, word: fall >= LIMITS.suspend - 1e-9 ? 'suspended' : fall >= LIMITS.probation - 1e-9 ? 'probation' : 'fine' };
}
const pct = (x) => `${Math.round(x * 1000) / 10}%`;

/**
 * Sizes a proposed buy or refuses it.
 * `trim` (0 to 1) lets the risk manager's own judgement make a trade smaller, never bigger.
 */
export function check({ sym, stop, chart, company, account, cash, positions, queued, closes, state, perTrade = LIMITS.perTrade, trim = 1, companyOf }) {
  const no = (why) => ({ ok: false, why });
  if (!chart || !company) return no(`I have no proper chart for ${sym}`);
  if (!Number.isFinite(stop) || stop <= 0) return no('No stop, no trade');
  if (state.word === 'suspended') return no('The desk is suspended after a big fall. Only the owner can lift that');
  if (state.today <= -LIMITS.dayLoss) return no(`We lost ${pct(-state.today)} today. Nobody buys anything tonight`);
  if ([...positions, ...queued].some((p) => p.sym === sym)) return no('We already own it. No doubling up');
  if (queued.length >= LIMITS.perDay) return no(`That is ${LIMITS.perDay} new trades tonight already`);
  const all = [...positions, ...queued]; if (all.length >= LIMITS.positions) return no(`We hold ${LIMITS.positions} shares already. Sell something first`);
  if (all.filter((p) => companyOf(p.sym)?.sector === company.sector).length >= LIMITS.perSector) return no(`Two ${company.sector.toLowerCase()} trades is plenty`);
  const price = chart.close, gap = price - stop, far = gap / price;
  if (gap <= 0) return no('The stop has to be below the price');
  if (far < LIMITS.stopMin) return no(`A stop ${pct(far)} away gets hit by a sneeze`);
  if (far > LIMITS.stopMax) return no(`A stop ${pct(far)} away is not a stop, it is a prayer`);
  const at = (p) => (p.qty * Math.max(0, (closes[p.sym] ?? p.ref ?? p.last) - p.stop)), used = all.reduce((a, p) => a + at(p), 0);
  const budget = Math.min(perTrade, 0.01) * account * (state.word === 'probation' ? 0.5 : 1) * Math.max(0, Math.min(1, trim)), room = LIMITS.openRisk * account - used;
  if (room < budget * 0.5) return no(`Our stops already add up to ${pct(used / account)} of the account`);
  const caps = [[Math.min(budget, room) / gap, 'risk'], [(LIMITS.position * account) / price, 'position size'], [(LIMITS.liquidity * chart.value20) / price, 'how little it trades'], [(cash - queued.reduce((a, o) => a + o.qty * o.ref * 1.03, 0)) / (price * 1.035), 'cash']].sort((a, b) => a[0] - b[0]);
  const qty = Math.floor(caps[0][0]);
  if (qty < 1 || qty * price < account * 0.01) return no('What is left after the limits is too small to bother with');
  return { ok: true, qty, value: qty * price, risk: qty * gap, by: caps[0][1], far };
}
