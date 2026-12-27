// Works out the balanced plan by self-play: two copies of the same player start clueless, play the simplified game against each
// other, and after every hand shift towards the moves they regret not making (Monte Carlo counterfactual regret minimization).
// The average of everything they tried approaches a strategy that is hard to exploit. Run with: npm run train
import { writeFile } from 'node:fs/promises';
import { equity, evaluate, shuffledDeck } from '../src/cards.js';
import { BUCKETS, playOut } from '../src/theory.js';
let seed = 20261228;
const rng = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DEALS = Number(process.env.DEALS || 24000), ROUNDS = Number(process.env.ROUNDS || 6e6), KEPT = 3000;

console.time('deals');
const raw = [];
for (let n = 0; n < DEALS; n++) {
  const d = shuffledDeck(rng), hands = [d.splice(0, 2), d.splice(0, 2)], board = d.splice(0, 5), s = hands.map((h) => evaluate([...h, ...board]));
  raw.push({ eq: hands.flatMap((h) => [0, 3, 4, 5].map((k) => equity(h, board.slice(0, k), [1], rng, 90))), win: s[0] === s[1] ? 2 : s[0] > s[1] ? 0 : 1 });
}
const cuts = [0, 1, 2, 3].map((st) => { const all = raw.flatMap((r) => [r.eq[st], r.eq[st + 4]]).sort((a, b) => a - b); return Array.from({ length: BUCKETS - 1 }, (_, k) => Math.round(all[Math.floor(((k + 1) / BUCKETS) * all.length)] * 1000) / 1000); });
const deals = raw.map((r) => [...r.eq.map((e, i) => { let b = 0; while (b < BUCKETS - 1 && e > cuts[i % 4][b]) b++; return b; }), r.win]);
console.timeEnd('deals');

const node = (table, key) => (table[key] ??= { regret: [0, 0, 0], sum: [0, 0, 0] });
const mixOf = ({ regret }) => { const p = regret.map((x) => Math.max(0, x)), t = p[0] + p[1] + p[2]; return t ? p.map((x) => x / t) : [1 / 3, 1 / 3, 1 / 3]; };
const pick = (m) => { const r = rng(); return r < m[0] ? 0 : r < m[0] + m[1] ? 1 : 2; };
/** One round of learning for `hero` on one deal. Every move open to the hero is tried; the other player's moves are sampled. */
function learn(deal, hero, table, other, weight) {
  const walk = (path) => {
    let at = 0, stop = null;
    const v = playOut(deal, (p, key) => { if (at < path.length) return path[at++]; if (stop) return 0; stop = { p, key }; return 0; });
    if (!stop) return hero === 0 ? v : -v;
    if (stop.p !== hero) {
      const n = other === table ? node(table, stop.key) : null, mix = n ? mixOf(n) : other(stop.key);
      if (n) mix.forEach((x, i) => (n.sum[i] += x * weight));
      return walk([...path, pick(mix)]);
    }
    const n = node(table, stop.key), mix = mixOf(n), vals = [0, 1, 2].map((m) => walk([...path, m])), ev = vals.reduce((s, x, i) => s + x * mix[i], 0);
    vals.forEach((x, i) => (n.regret[i] = Math.max(0, n.regret[i] + x - ev)));
    if (other !== table) mix.forEach((x, i) => (n.sum[i] += x * weight));
    return ev;
  };
  return walk([]);
}
let played = 0;
const average = (table) => Object.fromEntries(Object.entries(table).map(([k, n]) => { const t = n.sum[0] + n.sum[1] + n.sum[2]; return [k, t ? n.sum.map((x) => x / t) : [1 / 3, 1 / 3, 1 / 3]]; }));
function train(rounds, other) { const table = {}; const o = other ?? table; const t0 = Date.now(); let r = 0; for (; r < rounds; r++) { if (process.env.SECONDS && r % 500 === 0 && Date.now() - t0 > process.env.SECONDS * (other ? 500 : 1000)) break; learn(deals[Math.floor(rng() * deals.length)], r & 1, table, o, r / 1000); } played ||= r; console.log('rounds', r, 'spots', Object.keys(table).length); return average(table); }
/** Average winnings of `a` against `b`, in chips per 100 hands. */
function versus(a, b, hands = 400000) {
  let sum = 0, sq = 0;
  for (let h = 0; h < hands; h++) { const me = h & 1, v = playOut(deals[Math.floor(rng() * deals.length)], (p, key) => pick((p === me ? a : b)[key] ?? [1 / 3, 1 / 3, 1 / 3])), x = me === 0 ? v : -v; sum += x; sq += x * x; }
  return { per100: (sum / hands) * 100, give: 196 * Math.sqrt(sq / hands / hands) };
}
console.time('self-play'); const plan = train(ROUNDS); console.timeEnd('self-play');
const uniform = {}; const say = (n, r) => console.log(n, Math.round(r.per100), '±', Math.round(r.give), 'chips per 100 hands');
const attacker = train(ROUNDS / 2, (key) => plan[key] ?? [1 / 3, 1 / 3, 1 / 3]), naive = train(ROUNDS / 4, () => [0.34, 0.5, 0.16]);
const hit = versus(attacker, plan), soft = versus(naive, uniform);
say('trained attacker against the plan', hit); say('trained attacker against random moves', soft); say('plan against random moves', versus(plan, uniform));
const round = (m) => { const r = m.map((x) => Math.round(x * 100)); r[r.indexOf(Math.max(...r))] += 100 - r[0] - r[1] - r[2]; return r; };
const data = { about: { rounds: played, deals: DEALS, attackerWinsPer100: Math.round(hit.per100), attackerBeatsRandomBy: Math.round(soft.per100) }, cuts, play: Object.fromEntries(Object.entries(plan).map(([k, m]) => [k, round(m)])), deals: deals.slice(0, KEPT).map((d) => d.join('')).join('') };
await writeFile(new URL('../src/blueprint.js', import.meta.url), `// Made by scripts/train.js. Do not edit by hand.\nexport const BLUEPRINT = ${JSON.stringify(data)};\n`);
