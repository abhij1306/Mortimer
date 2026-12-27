// Plain arithmetic on past bars. No opinions here.
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
export const sma = (x, n) => (x.length < n ? null : mean(x.slice(-n)));
export function ema(x, n) { if (x.length < n) return null; const k = 2 / (n + 1); let e = mean(x.slice(0, n)); for (const v of x.slice(n)) e += (v - e) * k; return e; }
export function rsi(x, n) {
  if (x.length < n + 1) return null;
  let up = 0, down = 0;
  for (let i = 1; i <= n; i++) { const d = x[i] - x[i - 1]; if (d > 0) up += d; else down -= d; }
  up /= n; down /= n;
  for (let i = n + 1; i < x.length; i++) { const d = x[i] - x[i - 1]; up = (up * (n - 1) + Math.max(d, 0)) / n; down = (down * (n - 1) + Math.max(-d, 0)) / n; }
  return down === 0 ? (up === 0 ? 50 : 100) : 100 - 100 / (1 + up / down);
}
/** Average true range: how far a share usually moves in a day, in rupees. */
export function atr(bars, n = 14) { if (bars.length < n + 1) return null; const t = []; for (let i = bars.length - n; i < bars.length; i++) t.push(Math.max(bars[i].h, bars[i - 1].c) - Math.min(bars[i].l, bars[i - 1].c)); return mean(t); }

export const PLAYBOOKS = {
  breakout: { name: 'Breakout', what: 'in an uptrend, closing above its 40-day high on heavy volume', stop: 2.2, trail: 3 },
  pullback: { name: 'Pullback', what: 'in an uptrend, resting near its 20-day average', stop: 2, trail: 3 },
  bounce: { name: 'Bounce', what: 'above its long average but sold off hard for a day or two', stop: 2.5, days: 8 },
};

export const MIN_BARS = 160;
/** Everything the chart says about one share as of the view's date. Null when there is too little history or it did not trade. */
export function chart(view, sym) {
  const bars = view.bars(sym); if (bars.length < MIN_BARS || !view.today(sym)) return null;
  const c = bars.map((b) => b.c), last = bars.at(-1), a = atr(bars), prior = c.slice(-41, -1);
  const back = (n) => last.c / c.at(-1 - n) - 1;
  return {
    sym, close: last.c, atr: a, atrPct: a / last.c, sma50: sma(c, 50), sma150: sma(c, 150), ema20: ema(c.slice(-120), 20), rsi2: rsi(c.slice(-60), 2), rsi3: rsi(c.slice(-60), 3),
    high40: Math.max(...prior), volRatio: last.v / (mean(bars.slice(-21, -1).map((b) => b.v)) || 1), value20: mean(bars.slice(-20).map((b) => b.c * b.v)),
    month: back(21), quarter: back(63), half: back(126), day: back(1),
  };
}
export function fits(ch) {
  const out = [], up = ch.sma50 > ch.sma150 && ch.close > ch.sma50;
  if (up && ch.close > ch.high40 && ch.volRatio > 1.3) out.push('breakout');
  if (up && ch.rsi3 < 35 && Math.abs(ch.close / ch.ema20 - 1) < 0.03) out.push('pullback');
  if (ch.close > ch.sma150 && ch.rsi2 < 7) out.push('bounce');
  return out;
}
/** How the whole market looks: the share of companies above their 50-day average, and the average month. */
export function weather(view) {
  const all = view.symbols.map((s) => chart(view, s)).filter(Boolean); if (!all.length) return { breadth: 0, month: 0, word: 'no data', count: 0, charts: {} };
  const breadth = all.filter((x) => x.close > x.sma50).length / all.length, month = mean(all.map((x) => x.month));
  const ranked = [...all].sort((a, b) => a.half + a.quarter - b.half - b.quarter), charts = {};
  ranked.forEach((x, i) => { charts[x.sym] = { ...x, strength: Math.round((i / Math.max(1, ranked.length - 1)) * 100) }; });
  return { breadth, month, count: all.length, charts, word: breadth > 0.6 ? 'friendly' : breadth < 0.35 ? 'nasty' : 'undecided' };
}
