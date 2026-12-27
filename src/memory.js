// What the regulars remember about you. A memory is one thing you visibly did, stored as a vector describing the spot
// you were in, so "when were they last in a spot like this?" is a nearest-neighbour search.
export const DIMS = 16;
const cap = (x) => Math.max(0, Math.min(1, x));

/** Built only from what the whole table can see. */
export function spotVector({ street, facing, ratio, pot, opponents, raises, position, stack, steaming, board }) {
  const ranks = board.map((c) => c >> 2), suits = [0, 1, 2, 3].map((s) => board.filter((c) => (c & 3) === s).length);
  return [
    ...[0, 1, 2, 3].map((s) => (s === street ? 0.8 : 0)), facing ? 1.5 : 0, cap(ratio) * 1.2, cap(Math.log2(1 + pot / 60) / 5), opponents / 3,
    cap(raises / 3), position * 0.4, cap(stack / 2000) * 0.5, steaming ? 0.9 : 0, new Set(ranks).size < ranks.length ? 0.3 : 0,
    Math.max(...suits) >= 3 ? 0.3 : 0, ranks.some((r) => r >= 10) ? 0.2 : 0, 0.2,
  ].map((x) => Math.round(x * 1000) / 1000);
}
const cosine = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2; } return d / Math.sqrt(x * y || 1); };

/** Stand-in for Pinecone: the same question answered from a plain list. Also the fallback if Pinecone is unreachable. */
export class LocalMemory {
  constructor(list = []) { this.list = list; }
  async save(records) { this.list.push(...records); if (this.list.length > 900) this.list.splice(0, this.list.length - 900); }
  async recall(agent, vector, { kind, k = 12 } = {}) {
    return this.list.filter((m) => m.agent === agent && (!kind || m.kind === kind))
      .map((m) => ({ ...m, score: cosine(vector, m.vector) })).sort((a, b) => b.score - a.score).slice(0, k);
  }
  all(agent) { return this.list.filter((m) => m.agent === agent); }
}

/** Turns recalled memories into a read. With no memories it is a neutral guess, and it firms up as evidence arrives. */
export function readFold(memories) {
  let folds = 0.38 * 3, n = 3;
  for (const m of memories) { const w = m.score ** 2; n += w; if (m.did === 'fold') folds += w; }
  return folds / n;
}
export function readBluff(memories) {
  let bluffs = 0.3 * 2, n = 2;
  for (const m of memories) if (m.shown) { const w = (m.score ?? 1) ** 2; n += w; if (m.shown === 'bluff') bluffs += w; }
  return bluffs / n;
}
