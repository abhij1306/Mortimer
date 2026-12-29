// Cards are 0..51: rank = c >> 2 (0 is a two, 12 an ace), suit = c & 3.
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';
export const cardName = (c) => RANKS[c >> 2] + SUITS[c & 3];

export function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}
export function shuffledDeck(rng) {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

function straightHigh(mask) {
  for (let hi = 12; hi >= 4; hi--) if (((mask >> (hi - 4)) & 31) === 31) return hi;
  return (mask & 0b1000000001111) === 0b1000000001111 ? 3 : -1; // the wheel, A to 5
}
const HAND_NAMES = ['high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush'];
const pack = (cat, ranks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ranks[i] ?? 0); return v; };
export const handName = (score) => HAND_NAMES[Math.floor(score / 13 ** 5)];

/** Scores the best five-card hand in 5 to 7 cards. Higher wins; equal scores split. */
export function evaluate(cards) {
  const count = new Array(13).fill(0), suitCount = [0, 0, 0, 0], suitMask = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) { const r = c >> 2, s = c & 3; count[r]++; suitCount[s]++; suitMask[s] |= 1 << r; mask |= 1 << r; }
  const flush = suitCount.findIndex((n) => n >= 5);
  if (flush >= 0) { const sf = straightHigh(suitMask[flush]); if (sf >= 0) return pack(8, [sf]); }
  const quads = [], trips = [], pairs = [], singles = [];
  for (let r = 12; r >= 0; r--) if (count[r]) (count[r] === 4 ? quads : count[r] === 3 ? trips : count[r] === 2 ? pairs : singles).push(r);
  const kick = (used, n) => { const out = []; for (let r = 12; r >= 0 && out.length < n; r--) if (count[r] && !used.includes(r)) out.push(r); return out; };
  if (quads.length) return pack(7, [quads[0], ...kick([quads[0]], 1)]);
  if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  if (flush >= 0) { const f = []; for (let r = 12; r >= 0 && f.length < 5; r--) if (suitMask[flush] >> r & 1) f.push(r); return pack(5, f); }
  const st = straightHigh(mask);
  if (st >= 0) return pack(4, [st]);
  if (trips.length) return pack(3, [trips[0], ...kick([trips[0]], 2)]);
  if (pairs.length > 1) return pack(2, [pairs[0], pairs[1], ...kick(pairs.slice(0, 2), 1)]);
  if (pairs.length) return pack(1, [pairs[0], ...kick([pairs[0]], 3)]);
  return pack(0, singles.slice(0, 5));
}

// How good two starting cards look, as a share of all hands that look better (0 is aces).
function startScore(a, b) {
  const hi = Math.max(a >> 2, b >> 2), lo = Math.min(a >> 2, b >> 2);
  if (hi === lo) return 16 + hi * 2;
  const gap = hi - lo;
  return hi * 1.3 + lo * 0.7 + ((a & 3) === (b & 3) ? 3 : 0) + (gap === 1 ? 2 : gap === 2 ? 1 : 0);
}
const ALL_STARTS = [];
for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) ALL_STARTS.push(startScore(a, b));
ALL_STARTS.sort((x, y) => y - x);
const PERCENTILE = new Map();
ALL_STARTS.forEach((s, i) => { if (!PERCENTILE.has(s)) PERCENTILE.set(s, i / ALL_STARTS.length); });
export const startPercentile = (a, b) => PERCENTILE.get(startScore(a, b));

/** Chance of winning (ties count as a share) against opponents holding the top `ranges[i]` of starting hands. */
export function equity(hole, board, ranges, rng, trials = 200) {
  if (!ranges.length) return 1;
  const used = new Set([...hole, ...board]);
  const deck = []; for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  let won = 0;
  for (let t = 0; t < trials; t++) {
    let n = deck.length;
    const take = (i) => { const c = deck[i]; deck[i] = deck[--n]; deck[n] = c; return c; };
    const draw = () => take(Math.floor(rng() * n));
    const opp = ranges.map((range) => {
      for (let tries = 0; ; tries++) {
        const a = draw(), b = draw();
        if (tries >= 14 || range >= 1 || startPercentile(a, b) <= range) return [a, b];
        n += 2;
      }
    });
    const full = [...board]; while (full.length < 5) full.push(draw());
    const mine = evaluate([...hole, ...full]);
    let ties = 1, lost = false;
    for (const o of opp) { const s = evaluate([...o, ...full]); if (s > mine) { lost = true; break; } if (s === mine) ties++; }
    if (!lost) won += 1 / ties;
  }
  return won / trials;
}
