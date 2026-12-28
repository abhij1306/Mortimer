// Small questions about real prices that people ask in ordinary words: how often does it move that much, does it always rise after Christmas, what is my position worth.
// Prices only. No model and no opinion here.
import { find, looks } from './ghosts.js';
import { more } from './learn.js';
import { roundTrip, sig } from './lab.js';
const round = (x, n = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, share = (a, f) => (a.length ? Math.round((100 * a.filter(f).length) / a.length) : null);
const span = (days) => { const n = Math.round(+days); if (!(n >= 1 && n <= 365)) throw new Error('days is 1 to 365'); return n; };

/** How often a coin closed at least `move_pct` away from where it started, at some point within `days`. A target price may be given instead. Every start day counts, and stretches overlap. */
export function howOften(m, { coin, move_pct, target_price, days }) {
  const s = find(m, coin), b = m.data[s], n = span(days), now = b.at(-1).c, want = Number.isFinite(+target_price) && +target_price > 0 ? (+target_price / now - 1) * 100 : +move_pct; if (!Number.isFinite(want) || !want) throw new Error('Give a move in %, or a target price');
  m.looks ??= more(m.data, looks(m.data)); const me = m.looks[s].at(-1), hits = [], alike = []; let last = null;
  for (let i = 0; i < b.length - n; i++) { let hit = false; for (let k = i + 1; k <= i + n && !hit; k++) hit = want > 0 ? b[k].c / b[i].c - 1 >= want / 100 : b[k].c / b[i].c - 1 <= want / 100; hits.push(hit); if (hit) last = b[i].d; const x = m.looks[s][i]; if (me && x && [0, 1, 2, 3].every((j) => x[j] === me[j])) alike.push(hit); }
  if (hits.length < 60) throw new Error(`Too little history for ${m.names[s] ?? s}`); const recent = hits.slice(-730);
  return { coin: s, name: m.names[s] ?? s, price_now: sig(now), as_of: b.at(-1).d, ...(+target_price > 0 ? { target_price: +target_price } : {}), needed_move_pct: round(want), within_days: n, happened_pct: round((100 * hits.filter(Boolean).length) / hits.length), start_days: hits.length, since: b[0].d, happened_last_two_years_pct: round((100 * recent.filter(Boolean).length) / recent.length), last_start_day_it_worked: last, ...(alike.length >= 60 ? { from_days_that_looked_like_today_pct: round((100 * alike.filter(Boolean).length) / alike.length), such_days: alike.length } : { such_days: `only ${alike.length}, too few to use` }) };
}

/** The same stretch of the calendar in every year, next to any other stretch of the same length. */
export function sameDates(m, { coin, from, days }) {
  const s = find(m, coin), b = m.data[s], n = span(days), md = /^(?:\d{4}-)?(\d\d-\d\d)$/.exec(from ?? '')?.[1]; if (!md) throw new Error('from is a date like 12-26'); const at = new Map(b.map((x, i) => [x.d, i])), years = [];
  for (let y = +b[0].d.slice(0, 4); y <= +b.at(-1).d.slice(0, 4); y++) { const i = at.get(`${y}-${md}`); if (i === undefined || i + n >= b.length) continue; years.push({ year: y, result_pct: round((b[i + n].c / b[i].c - 1) * 100) }); }
  const any = []; for (let i = 0; i + n < b.length; i++) any.push((b[i + n].c / b[i].c - 1) * 100); if (!years.length) throw new Error('No full year on record for those dates');
  return { coin: s, name: m.names[s] ?? s, from: md, days: n, years, rose_in: years.filter((x) => x.result_pct > 0).length, of_years: years.length, average_pct: round(mean(years.map((x) => x.result_pct))), any_other_stretch: { rose_pct: share(any, (x) => x > 0), average_pct: round(mean(any)) }, warning: years.length < 15 ? `Only ${years.length} years. Too few to prove a habit` : undefined };
}

/** What somebody already holds: worth now, what it needs to get back to even, and how such falls ended for this coin. */
export function position(m, { coin, paid }) {
  const s = find(m, coin), b = m.data[s], now = b.at(-1).c, p = +paid, top = b.reduce((a, x) => (x.c > a.c ? x : a), b[0]), out = { coin: s, name: m.names[s] ?? s, price_now: sig(now), as_of: b.at(-1).d, highest_close: sig(top.c), highest_on: top.d, below_highest_pct: round((1 - now / top.c) * 100) };
  if (!(p > 0)) return { ...out, note: 'They did not say what they paid. It changes how it feels, not what happens next' }; const need = p / now - 1, change = now / p - 1;
  return { ...out, paid: p, change_pct: round(change * 100), ...(change < 0 ? { rise_needed_to_get_even_pct: round(need * 100) } : { fall_that_wipes_out_the_gain_pct: round((1 - p / now) * 100) }), cost_of_selling_and_buying_back_pct: round(roundTrip * 100) };
}

/** What a stated sum would have turned into: how far such trades fell, from their own results. */
export const sums = (usd, r) => (+usd > 0 ? { put_in_usd: +usd, lost_if_the_exit_is_hit_usd: Math.round((+usd * (r.stop + roundTrip * 100)) / 100), average_result_usd: Math.round((+usd * r.average_pct) / 100), worst_case_seen_usd: Math.round((+usd * r.worst_pct) / 100) } : {});

/** What became of trades since the day they were asked about: the price now, whether the exit was hit on the way, and Bitcoin over the same days. */
export function since(m, { asks }) {
  const btc = m.data.BTC, last = btc.at(-1).c, at = Object.fromEntries(btc.map((x) => [x.d, x.c]));
  return asks.slice(-300).map((a) => {
    const b = m.data[a.coin]; if (!b || !(a.price > 0)) return { ...a, days: 0 }; const after = b.filter((x) => x.d > a.on).slice(0, a.hold), out = after.findIndex((x) => (x.l ?? x.c) <= a.price * (1 - a.stop / 100)), end = out >= 0 ? after[out] : after.at(-1); if (!end) return { ...a, days: 0 };
    const got = out >= 0 ? Math.min(-a.stop, (Math.min(end.o ?? Infinity, a.price * (1 - a.stop / 100)) / a.price - 1) * 100) : (end.c / a.price - 1) * 100;
    return { ...a, days: out >= 0 ? out + 1 : after.length, over: out >= 0 || after.length >= a.hold, exit_hit: out >= 0, result_pct: round(got - roundTrip * 100), price_now: sig(b.at(-1).c), bitcoin_pct: at[a.on] ? round(((at[end.d] ?? last) / at[a.on] - 1 - roundTrip) * 100) : null };
  });
}
