// The game theory. A simplified two-player poker game, small enough to solve approximately by self-play (scripts/train.js),
// with the result kept in blueprint.js. The real table has four players and more bet sizes, so there it is a sound
// starting point that is hard to take advantage of, and not a perfect answer.
import { BLUEPRINT } from './blueprint.js';

export const BUCKETS = 10, STACK = 1000, SB = 10, BB = 20;
export const MOVES = [['check', 'half', 'pot'], ['fold', 'call', 'raise']];
export const EXPLOITS = {
  none: 'plays the balanced plan', steal: 'bluffs more, because they fold too much', value: 'stops bluffing and bets big with good hands, because they call too much',
  call_down: 'calls more, because they bluff too much', give_up: 'folds more when they bet, because they only bet with the goods',
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** What a decision depends on. The trainer and the live table build the same key, so what is trained is what is played.
 *  facing: 0 nothing, 1 a small bet, 2 a big bet, 3 a raise. last: acts last on this street. deep: stacks compared with the pot. */
export const spotKey = ({ street, bucket, facing, last, pot, behind }) => street * 1000 + bucket * 100 + facing * 10 + (last ? 5 : 0) + (behind > pot * 5 ? 2 : behind > pot * 1.5 ? 1 : 0);
export const facingOf = (toCall, potBefore, raises) => (!toCall ? 0 : raises > 1 ? 3 : toCall <= potBefore * 0.75 ? 1 : 2);
export const bucketOf = (equity, street, cuts = BLUEPRINT.cuts) => { let b = 0; while (b < BUCKETS - 1 && equity > cuts[street][b]) b++; return b; };
export const blueprint = (key) => BLUEPRINT.play[key]?.map((x) => x / 100) ?? (key % 100 >= 10 ? [0.4, 0.45, 0.15] : [0.6, 0.25, 0.15]); // the second is for the rare spot training never reached

/** Leans a balanced mix towards one weakness. The same function is used in practice and at the real table. */
export function tilt(mix, { bucket, facing }, exploit = 'none', strength = 0, safe = 0) {
  let [a, b, c] = mix;
  const shift = (from, share) => from * clamp(share, 0, 1);
  if (!facing) {
    if (exploit === 'steal' && bucket <= 5) { const m = shift(a, strength * 0.8); a -= m; b += m; }
    if (exploit === 'value' && bucket <= 5) { const m = strength; a += (b + c) * m; b *= 1 - m; c *= 1 - m; }
    if (exploit === 'value' && bucket >= 7) { const m = shift(a, strength * 0.7); a -= m; c += m; const n = shift(b, strength * 0.7); b -= n; c += n; }
    if (safe > 0 && bucket <= 6) { a += (b + c) * safe; b *= 1 - safe; c *= 1 - safe; }
    if (safe < 0 && bucket <= 7) { const m = shift(a, -safe * 0.5); a -= m; c += m; }
  } else {
    if (exploit === 'steal' && bucket <= 3) { const m = shift(a, strength * 0.12); a -= m; c += m; }
    if (exploit === 'value' && bucket <= 4) { a += c * strength; c *= 1 - strength; }
    if (exploit === 'call_down' && bucket >= 4) { const m = shift(a, strength * 0.8); a -= m; b += m; }
    if (exploit === 'give_up' && bucket <= 7) { const m = shift(b, strength * 0.6); b -= m; a += m; }
    if (safe > 0 && bucket <= 6) { const m = shift(b, safe * 0.5), n = shift(c, safe); b -= m; c -= n; a += m + n; }
    if (safe < 0 && bucket >= 3) { const m = shift(a, -safe * 0.4); a -= m; b += m * 0.6; c += m * 0.4; }
  }
  return [a, b, c];
}
export const choose = (mix, r) => (r < mix[0] ? 0 : r < mix[0] + mix[1] ? 1 : 2);

/** The simplified game. `ask(player, key, info)` returns a move index. Returns chips won by player 0, who posts the small blind. */
export function playOut(deal, ask) {
  const put = [SB, BB]; let street = 0, bets = 1, turn = 0, moved = 0;
  for (;;) {
    const me = turn, you = 1 - me, toCall = put[you] - put[me], pot = put[0] + put[1], behind = STACK - Math.max(...put);
    const info = { street, bucket: deal[me * 4 + street], facing: facingOf(toCall, pot - toCall, street ? bets : bets - 1 || (toCall ? 1 : 0)), last: street ? me === 0 : me === 1, pot, behind };
    let m = ask(me, spotKey(info), info);
    if (!info.facing) {
      if (m && behind > 0) { put[me] = Math.min(STACK, put[me] + Math.max(BB, Math.round(pot * (m === 1 ? 0.5 : 1)))); bets++; moved = 1; turn = you; continue; }
      if (++moved < 2) { turn = you; continue; }
    } else {
      if (m === 0) return me === 0 ? -put[0] : put[1];
      if (m === 2 && (behind <= 0 || bets >= 4)) m = 1;
      if (m === 2) { put[me] = Math.min(STACK, put[you] + Math.max(BB, Math.round(pot + toCall))); bets++; moved = 1; turn = you; continue; }
      put[me] = put[you];
      if (!street && bets === 1 && !moved) { moved = 1; turn = you; continue; } // the big blind may still act
    }
    if (street === 3 || put[0] >= STACK) return deal[8] === 2 ? 0 : deal[8] === 0 ? put[1] : -put[0];
    street++; bets = 0; moved = 0; turn = 1;
  }
}

/** A stand-in for a rival: the balanced plan bent until it folds and bluffs about as often as the real one was seen to. */
export function standIn({ fold = null, bluff = null } = {}) {
  return (mix, { facing, bucket }) => {
    let [a, b, c] = mix;
    if (facing && fold !== null) { const k = clamp(fold / 0.42, 0.1, 2.4), want = clamp(a * k + (k > 1 && bucket < 8 ? (k - 1) * 0.25 : 0), 0, 0.97), rest = b + c || 1; b = (b / rest) * (1 - want); c = (c / rest) * (1 - want); a = want; }
    if (!facing && bluff !== null && bucket <= 4) { const k = clamp(bluff / 0.3, 0, 3), bet = clamp((b + c) * k, 0, 0.9), old = b + c || 1; b = (b / old) * bet; c = (c / old) * bet; a = 1 - b - c; }
    return [a, b, c];
  };
}
/** Chips per 100 hands that `mine` wins from `theirs` in the simplified game. Same deals and dice for every plan compared. */
export async function match(mine, theirs, { hands = 4000, seed = 1, rest = () => new Promise((r) => setTimeout(r, 0)) } = {}) {
  let total = 0, x = seed;
  const rng = () => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const D = BLUEPRINT.deals, N = D.length / 9;
  for (let h = 0; h < hands; h++) {
    const at = Math.floor(rng() * N) * 9, deal = Array.from(D.slice(at, at + 9), Number), dice = Array.from({ length: 40 }, rng);
    for (const seat of [0, 1]) { // each deal is played from both sides
      const d = seat ? [...deal.slice(4, 8), ...deal.slice(0, 4), deal[8] === 2 ? 2 : 1 - deal[8]] : deal;
      let n = 0; const mySeat = seat;
      const won = playOut(d, (p, key, info) => choose((p === mySeat ? mine : theirs)(blueprint(key), info), dice[n++ % 40]));
      total += mySeat === 0 ? won : -won;
    }
    if (h % 500 === 499) await rest();
  }
  return (total / hands / 2) * 100;
}
/** Is a plan worth it? What it earns if the read is right, and what it costs if the rival notices and answers back. */
export async function testPlan({ exploit, strength, fold, bluff }, opts) {
  const plan = (mix, info) => tilt(mix, info, exploit, strength), base = (mix) => mix, rival = standIn({ fold, bluff });
  const gain = (await match(plan, rival, opts)) - (await match(base, rival, opts));
  const answer = { steal: { fold: 0.08 }, value: { fold: 0.75 }, call_down: { bluff: 0 }, give_up: { bluff: 0.9 }, none: {} }[exploit];
  const risk = (await match(plan, standIn(answer), opts)) - (await match(base, standIn(answer), opts));
  return { gain: Math.round(gain / 10) * 10, risk: Math.round(risk / 10) * 10 };
}
