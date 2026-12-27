// What the team remembers about finished trades. Each one is stored as 16 numbers describing the moment it was bought,
// so "how did trades like this one go?" is a nearest-neighbour search.
export const DIMS = 16;
const cap = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
export function setupVector({ playbook, chart, breadth, news = 0 }) {
  return [
    ...['breakout', 'pullback', 'bounce'].map((p) => (p === playbook ? 1 : 0)), (breadth - 0.5) * 1.6, cap(news) * 0.8,
    ((chart.strength ?? 50) - 50) / 60, cap((chart.atrPct - 0.02) * 40), cap((chart.volRatio - 1) / 2), cap(chart.month * 5), cap(chart.quarter * 3), cap(chart.half * 2),
    cap((chart.close / chart.sma50 - 1) * 6), cap((chart.close / chart.high40 - 1) * 8), (chart.rsi2 - 50) / 100, cap(chart.day * 12), 0.2,
  ].map((x) => Math.round(x * 1000) / 1000);
}
export function cosine(a, b) { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2; } return d / Math.sqrt(x * y || 1); }

/** Stand-in for Pinecone, and what the desk falls back to if Pinecone cannot be reached. */
export class LocalMemory {
  constructor(list = []) { this.list = list; }
  async save(m) { this.list.push(m); if (this.list.length > 400) this.list.shift(); }
  async recall(vector, k = 8) { return this.list.map((m) => ({ ...m, score: cosine(vector, m.vector) })).filter((m) => m.score > 0.6).sort((a, b) => b.score - a.score).slice(0, k); }
}

/** Average result of similar trades, pulled towards zero when there are few of them. R is profit divided by what was at risk. */
export function verdict(memories) {
  const n = memories.length, wins = memories.filter((m) => m.r > 0).length, sum = memories.reduce((a, m) => a + m.r, 0);
  return { n, wins, expect: Math.round((sum / (n + 4)) * 100) / 100 };
}
