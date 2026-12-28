// Price history as shapes. Ninety days of a coin become ninety numbers, four different ways, so the closest moment in all of crypto's past can be looked up like a face.
// A shape only ever holds days up to its last one. What happened next is written beside it, never inside it.
import { roundTrip } from './lab.js';

export const DAYS = 90, STEP = 4, GAP = 90;
const round = (x, n = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null), numOf = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
/** Centred and brought to length one, so that comparing two shapes gives their correlation: 1 is the same shape, 0 is no likeness. */
export function unit(a) { const m = a.reduce((x, y) => x + y, 0) / a.length, c = a.map((x) => x - m), n = Math.sqrt(c.reduce((x, y) => x + y * y, 0)); return n > 1e-9 ? c.map((x) => +(x / n).toFixed(4)) : null; }
const smooth = (a, n) => a.map((_, i) => { const w = a.slice(Math.max(0, i - n + 1), i + 1); return w.reduce((x, y) => x + y, 0) / w.length; });

/** Each of these agents looks at the same ninety days through its own eyes, and keeps its own slice of the memory. */
export const LENS = {
  technical: { slice: 'scar', sees: 'the price', of: (b, i) => win(b, i, (x) => Math.log(x.c)) },
  regime: { slice: 'fallout', sees: 'the race with Bitcoin', of: (b, i, btc) => win(b, i, (x) => Math.log(x.c / btc[x.d])) },
  positioning: { slice: 'leech', sees: 'how busy the trading was', of: (b, i) => { const v = win(b, i, (x) => Math.log(x.v)); return v && smooth(v, 5); } },
  risk: { slice: 'warden', sees: 'how wild the days were', of: (b, i) => { if (i < DAYS) return null; const v = win(b, i, (x, k) => Math.abs(Math.log(x.c / b[k - 1].c))); return v && smooth(v, 10); } },
};
function win(b, i, f) { if (i < DAYS - 1) return null; const a = []; for (let k = i - DAYS + 1; k <= i; k++) { const x = f(b[k], k); if (!Number.isFinite(x)) return null; a.push(x); } return a; }

/** The four shapes of one coin on one day. An agent that lacks the figures has no shape. */
export function shapes(b, i, btc) { return Object.fromEntries(Object.entries(LENS).map(([k, l]) => { const a = l.of(b, i, btc); return [k, a && unit(a)]; }).filter(([, v]) => v)); }

/** The plain facts kept next to a shape. The highest-to-lowest `span` keeps a sleepy coin from being matched with a rocket. `died` is hindsight, for the line-up of dead coins only. */
export function facts(b, i, { coin, name }) {
  const w = b.slice(i - DAYS + 1, i + 1).map((x) => x.c); let low = b[i].c; for (let k = i + 1; k <= Math.min(b.length - 1, i + 365); k++) low = Math.min(low, b[k].c);
  return { coin, name, day: b[i].d, n: numOf(b[i].d), span: round(Math.log(Math.max(...w) / Math.min(...w)), 3), moved: round((w.at(-1) / w[0] - 1) * 100), ...(low / b[i].c <= 0.1 ? { died: true } : {}) };
}
export const idOf = (coin, day) => `${coin}-${day}`;
/** Every moment worth keeping: each coin that was among the large ones, every few days, and today for the coins still followed. */
export function* moments(m, { since = '', today = false } = {}) {
  const btc = Object.fromEntries(m.data.BTC.map((x) => [x.d, x.c]));
  for (const [coin, b] of Object.entries(m.data)) for (let i = DAYS; i < b.length; i++) { const last = i === b.length - 1 && m.now.includes(coin); if (today ? !last : numOf(b[i].d) % STEP || b[i].m === false || b[i].d <= since) continue; yield { id: idOf(coin, b[i].d), shapes: shapes(b, i, btc), facts: facts(b, i, { coin, name: m.names[coin] ?? coin }) }; }
}

const find = (m, coin, day) => { const b = m.data[coin], i = b?.findLastIndex((x) => x.d <= day) ?? -1; if (i < DAYS) throw new Error(`No shape for ${coin}`); return [b, i]; };
const btcOf = (m) => (m.btcBy?.day === m.asOf ? m.btcBy : (m.btcBy = Object.assign(Object.fromEntries(m.data.BTC.map((x) => [x.d, x.c])), { day: m.asOf })));
/** How a coin looks today, to every agent. */
export function pose(m, { coin, day }) { const b = m.data[coin]; if (!b) throw new Error(`No prices for ${coin}`); if (b.length < DAYS + 1) throw new Error(`${m.names[coin] ?? coin} is too young. He needs ${DAYS} days of prices to know a face.`); const [, i] = find(m, coin, day ?? b.at(-1).d); return { shapes: shapes(b, i, btcOf(m)), facts: facts(b, i, { coin, name: m.names[coin] ?? coin }) }; }
export const poses = (m) => m.now.filter((s) => m.data[s].length > DAYS).map((coin) => pose(m, { coin }));

/** Buying on that day and holding `hold` days at most, no exit: the result with costs, or null when the days are not over yet. A coin that stopped trading ends at its last price. */
export function ending(m, coin, day, hold) { const [b, i] = find(m, coin, day), gone = b.at(-1).d < m.asOf, z = b[i + hold] ?? (gone ? b.at(-1) : null); return z ? round((z.c / b[i].c - 1 - roundTrip) * 100) : null; }
/** The picture: ninety days before as that agent sees them, all ending at zero, then what the price did. */
export function lines(m, { coin, hits, hold, open = false }) {
  const btc = btcOf(m), pic = (who, b, i) => { const a = who === 'technical' ? b.slice(i - DAYS + 1, i + 1).map((x) => (x.c / b[i].c - 1) * 100) : unit(LENS[who].of(b, i, btc)).map((x, _, u) => (x - u.at(-1)) * 100); return a.map((x) => round(x)); }, [mb, mi] = find(m, coin, m.data[coin].at(-1).d);
  return Object.fromEntries(Object.entries(hits).map(([who, a]) => [who, { mine: pic(who, mb, mi), twins: a.map(({ id, coin: c, close }) => { const day = id.slice(c.length + 1), [b, i] = find(m, c, day); return { coin: c, name: m.names[c] ?? c, day, close: Math.round(close * 100), before: pic(who, b, i), after: b.slice(i, i + hold + 1).map((x) => round((x.c / b[i].c - 1) * 100)), result: ending(m, c, day, hold) }; }).filter((x) => open || x.result !== null) }]));
}
