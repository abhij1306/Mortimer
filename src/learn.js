// How Mortimer finds out whether he is any good, and gets better without fooling himself. No model here, only prices.
// He answers thousands of old questions again: every coin on his list, twice a month since 2019, each time knowing only what was known that day. Then he compares the odds he would have given with what happened.
// His way of picking alike days is his method. A change to it is chosen on questions that ended before 2023, a boom and a crash, then sits one exam on 2023 and 2024. Years since 2025 are shown afterwards and never decide anything.
import { SPLIT, trade } from './lab.js';

const round = (x, n = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
export const EXAM = '2023-01-01', START = '2019-01-01', ASKS = [[30, 15], [90, 25]];
const band = (tops) => (x) => (Number.isFinite(x) ? tops.findIndex((t) => x < t) : null);
/** What two days can have in common. Each has a few bands, and how each is said. The first four are where he started. */
export const TRAITS = {
  trend: { about: 'the coin above or below its own 200-day average', say: ['below its 200-day average', 'above its 200-day average'] },
  fall: { about: 'how far the coin is under its 90-day high: 5, 20, 40, 65%', say: ['within 5% of its 90-day high', '5 to 20% under its 90-day high', '20 to 40% under its 90-day high', '40 to 65% under its 90-day high', 'more than 65% under its 90-day high'] },
  swing: { about: 'its usual daily move over 30 days: 1.5, 2.5, 4, 6%', say: ['very calm, moving under 1.5% a day', 'calm, moving 1.5 to 2.5% a day', 'moving 2.5 to 4% a day', 'rough, moving 4 to 6% a day', 'violent, moving over 6% a day'] },
  bitcoin: { about: 'Bitcoin above or below its own 200-day average', say: ['with Bitcoin below its own 200-day average', 'with Bitcoin above its own 200-day average'] },
  week: { about: 'the coin’s last 7 days: -15, -5, 5, 15%', cut: band([-15, -5, 5, 15, Infinity]), say: ['after losing over 15% in a week', 'after losing 5 to 15% in a week', 'after a quiet week', 'after gaining 5 to 15% in a week', 'after gaining over 15% in a week'] },
  ahead: { about: 'the coin’s last 90 days against Bitcoin’s: 25 points behind, 25 ahead', cut: band([-25, 25, Infinity]), say: ['far behind Bitcoin over 90 days', 'about level with Bitcoin over 90 days', 'far ahead of Bitcoin over 90 days'] },
  volume: { about: 'dollars traded in 20 days against 90 days: 0.7, 1.4 times', cut: band([0.7, 1.4, Infinity]), say: ['trading drying up', 'trading about as usual', 'trading much heavier than usual'] },
  bitcoin_fall: { about: 'how far Bitcoin is under its own 90-day high: 10, 25%', cut: band([10, 25, Infinity]), say: ['with Bitcoin near its 90-day high', 'with Bitcoin 10 to 25% under its high', 'with Bitcoin over 25% under its high'] },
  bitcoin_swing: { about: 'Bitcoin’s usual daily move over 30 days: 1.5, 2.5%', cut: band([1.5, 2.5, Infinity]), say: ['with Bitcoin quiet', 'with Bitcoin moving as usual', 'with Bitcoin wild'] },
};
export const NAMES = Object.keys(TRAITS), FIRST = { traits: ['trend', 'fall', 'swing', 'bitcoin'], cases: 40, years: 0 };
export function readMethod(x) {
  const traits = NAMES.filter((k) => x?.traits?.includes(k)), cases = Math.round(+x?.cases), years = Math.round(+x?.years); if (traits.length < 1 || traits.length > 6 || traits.length !== new Set(x.traits).size) throw new Error(`Pick 1 to 6 of: ${NAMES.join(', ')}`);
  if (!(cases >= 20 && cases <= 400)) throw new Error('cases is 20 to 400'); if (!(years === 0 || (years >= 2 && years <= 6))) throw new Error('years is 0 for all of them, or 2 to 6'); return { traits, cases, years };
}
/** The order in which likeness is given up when too few days match: the newest ideas first, then how rough and how far down. */
export const LOOSEN = ['bitcoin_swing', 'bitcoin_fall', 'volume', 'ahead', 'week', 'swing', 'fall'];
export function steps({ traits }) { const out = [traits]; for (const k of LOOSEN) if (out.at(-1).includes(k) && out.at(-1).length > 1) out.push(out.at(-1).filter((x) => x !== k)); return out; }

/** The bands of the five later traits, for every day of every coin. `first` holds the first four. */
export function more(data, first) {
  const btc = data.BTC, on = {}; const sums = (b, f) => { const s = [0]; for (const x of b) s.push(s.at(-1) + (f(x) || 0)); return (i, n) => (s[i + 1] - s[Math.max(0, i + 1 - n)]) / n; }, high = (b, i) => { let t = 0; for (let k = Math.max(0, i - 89); k <= i; k++) t = Math.max(t, b[k].c); return t; }, ret = (b, i, n) => (i < n ? NaN : (b[i].c / b[i - n].c - 1) * 100);
  const move = btc.map((x, i) => (i ? Math.abs(x.c / btc[i - 1].c - 1) * 100 : 0)), swing = sums(move, (x) => x); btc.forEach((x, i) => { on[x.d] = [ret(btc, i, 90), TRAITS.bitcoin_fall.cut((1 - x.c / high(btc, i)) * 100), TRAITS.bitcoin_swing.cut(swing(i, 30))]; });
  for (const [s, b] of Object.entries(data)) { const vol = sums(b, (x) => x.v); first[s].forEach((x, i) => { if (!x) return; const q = on[b[i].d]; x[4] = TRAITS.week.cut(ret(b, i, 7)); x[5] = s === 'BTC' ? 1 : TRAITS.ahead.cut(ret(b, i, 90) - (q?.[0] ?? NaN)); x[6] = TRAITS.volume.cut(vol(i, 20) / vol(i, 90)); x[7] = q?.[1] ?? null; x[8] = q?.[2] ?? null; }); }
  return first;
}

const dayN = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
/** Every day a trade could have begun on the list, and what became of it, for each of the two standing questions. Worked out once per load. */
export function ledger(m) {
  if (m.ledger) return m.ledger; const days = ASKS.map(() => []), asks = [];
  for (const [s, b] of Object.entries(m.data)) { const l = m.looks[s]; for (let i = 200; i < b.length - 1; i++) { if (!l[i] || b[i].m === false) continue; for (const [q, [hold, stop]] of ASKS.entries()) { const t = trade(b, i, { stop_pct: stop, target_pct: 1e6, hold_days: hold }, m.asOf); if (!t) continue; const row = { s, i, at: dayN(b[i].d), out: t.out, end: dayN(b[t.out].d), won: t.net > 0 ? 1 : 0, x: l[i] }; days[q].push(row); if (b[i].d >= START && /-(01|15)$/.test(b[i].d)) asks.push({ q, row, d: b[i].d, over: b[t.out].d }); } } }
  return (m.ledger = { days, asks });
}
/** Trades that began on days alike, one at a time for each coin, in the order they ended. */
function alike(rows, use) { const by = new Map(), k = use.map((t) => NAMES.indexOf(t)), free = new Map(); for (const r of rows) { const key = k.map((j) => r.x[j]).join(), own = `${r.s} ${key}`; if ((free.get(own) ?? -1) >= r.i) continue; free.set(own, r.out); let a = by.get(key); if (!a) by.set(key, (a = [])); a.push(r); } for (const a of by.values()) { a.sort((x, y) => x.end - y.end); let w = 0; a.won = [0, ...a.map((x) => (w += x.won))]; a.end = a.map((x) => x.end); } return (row) => by.get(k.map((j) => row.x[j]).join()); }
const before = (a, day) => { let lo = 0, hi = a.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid] < day) lo = mid + 1; else hi = mid; } return lo; };

/** Answers every old question again with one method: the odds of making money he would have given on the day, and what happened. */
export function sit(m, method) {
  const { days, asks } = ledger(m), w = steps(method), back = method.years * 365, all = ASKS.map((_, q) => ({ any: alike(days[q], []), by: w.map((use) => alike(days[q], use)) })), out = [];
  for (const { q, row, d, over } of asks) {
    const odds = (a, need) => { if (!a) return null; const hi = before(a.end, row.at), lo = back ? before(a.end, row.at - back) : 0; return hi - lo >= need ? [(a.won[hi] - a.won[lo]) / (hi - lo), hi - lo] : null; }, plain = odds(all[q].any(row), 40); if (!plain) continue; let p = null; for (const [n, f] of all[q].by.entries()) if ((p = odds(f(row), n === w.length - 1 ? 5 : method.cases))) break; if (!p) continue;
    out.push({ d, over, s: row.s, q, x: row.x, p: p[0], n: p[1], plain: plain[0], won: row.won });
  }
  return out;
}
/** How good those odds were. 0 is what anybody gets by giving every coin the same odds, 100 is knowing the future. */
export function mark(a) {
  if (!a.length) return { asked: 0 }; const miss = mean(a.map((x) => (x.p - x.won) ** 2)), dull = mean(a.map((x) => (x.plain - x.won) ** 2)), side = (f) => { const v = a.filter(f); return v.length >= 30 ? { asked: v.length, he_said_lose_pct: round(100 * (1 - mean(v.map((x) => x.p))), 0), lost_pct: round(100 * (1 - mean(v.map((x) => x.won))), 0) } : null; };
  return { asked: a.length, score: round(100 * (1 - miss / dull)), off_by_points: round(100 * Math.sqrt(miss)), said_most_would_lose: side((x) => x.p < 0.3), said_even: side((x) => x.p >= 0.3 && x.p < 0.45), said_good_odds: side((x) => x.p >= 0.45) };
}
export const part = (a, name) => a.filter((x) => (name === 'learn' ? x.over < EXAM : name === 'exam' ? x.d >= EXAM && x.over < SPLIT : x.d >= SPLIT));

/** Where the method is wrong on the learning years: for each trait, the bands where what happened was furthest from the odds he gave. */
export function mistakes(m, method) {
  m.looks9(); const a = part(sit(m, method), 'learn'), rows = []; for (const [j, k] of NAMES.entries()) for (const [v, say] of TRAITS[k].say.entries()) { const g = a.filter((x) => x.x[j] === v); if (g.length < 60) continue; rows.push({ when: say, trait: k, used: method.traits.includes(k), questions: g.length, he_said_win_pct: round(100 * mean(g.map((x) => x.p))), won_pct: round(100 * mean(g.map((x) => x.won))) }); }
  rows.sort((x, y) => Math.abs(y.he_said_win_pct - y.won_pct) * Math.sqrt(y.questions) - Math.abs(x.he_said_win_pct - x.won_pct) * Math.sqrt(x.questions)); return { method, learning_years: mark(a), worst: rows.slice(0, 12), traits: Object.fromEntries(NAMES.map((k) => [k, TRAITS[k].about])) };
}
/** His marks with one method, for the three stretches of years. */
export function marks(m, { method }) { m.looks9(); const a = sit(m, method); return { learn: mark(part(a, 'learn')), exam: mark(part(a, 'exam')), since: mark(part(a, 'since')) }; }
/** A change, marked on the learning years only. */
export function rehearse(m, { method, to }) { m.looks9(); const now = mark(part(sit(m, method), 'learn')), then = mark(part(sit(m, readMethod(to)), 'learn')); return { to: readMethod(to), learning_years: { now, then }, better_by: round(then.score - now.score) }; }
/** One exam on years he has not learned from. The new method has to win by more than luck would explain, months counted as whole blocks, and every exam ever sat makes that harder. */
export function exam(m, { method, to, sat = 1 }) {
  m.looks9(); const next = readMethod(to), a = sit(m, method), b = sit(m, next), key = (x) => `${x.s} ${x.d} ${x.q}`, pair = (name) => { const y = new Map(part(b, name).map((x) => [key(x), x])), both = part(a, name).filter((x) => y.has(key(x))); return [both, both.map((x) => y.get(key(x)))]; }, [e0, e1] = pair('exam'), [s0, s1] = pair('since'), months = {};
  e0.forEach((x, i) => { (months[x.d.slice(0, 7)] ??= []).push((x.p - x.won) ** 2 - (e1[i].p - x.won) ** 2); }); const gain = Object.values(months).map((v) => v.reduce((q, w) => q + w, 0)), k = gain.length; let seed = 7, worse = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ROUNDS = 4000;
  for (let r = 0; r < ROUNDS; r++) { let t = 0; for (let i = 0; i < k; i++) t += gain[Math.floor(rnd() * k)]; if (t <= 0) worse++; } const luck = Math.min(1, (worse / ROUNDS) * sat), now = mark(e0), then = mark(e1);
  return { to: next, sat, months: k, better_in_months: gain.filter((x) => x > 0).length, luck_pct: round(100 * luck), exam_years: { now, then }, kept: then.score > now.score && luck < 0.1, since_2025: { now: mark(s0), then: mark(s1) } };
}
