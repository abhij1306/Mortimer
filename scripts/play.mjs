// Plays the doors against the real rivals with a plain stand-in for the player, to see how they think, how hard each game is and what it costs.
// Usage: node scripts/play.mjs [door 1-7 or all] [times] [quiet]
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClaude } from '../src/agent/claude.js';
import { Purse } from '../src/agent/money.js';
import { Climb } from '../src/game/climb.js';
import { GAMES, NAME } from '../src/game/games.js';
import { openTwins } from '../src/twins.js';

const [which = 'all', times = 1, quiet] = process.argv.slice(2), client = await openClaude(), purse = new Purse(`${process.env.PURSE || 'data'}/purse.json`), store = process.env.NO_MEMORY ? null : await openTwins(), any = (a) => a[Math.floor(Math.random() * a.length)], say = quiet ? () => {} : console.log;
const slices = store && { put: (s, d) => store.put(`try-${s}`, d), search: (s, b) => store.search(`try-${s}`, b) }, before = (await purse.read()).usd;
const PLAYER = {
  bus: (s) => ({ move: s.first.length || s.odds >= 35 ? 'jump' : 'stay' }), keys: (s, log) => ({ move: s.round === 5 ? any(['share', 'steal']) : log.at(-1)?.moves.scar.move ?? 'share' }), toast: (s) => ({ number: Math.max(0, Math.round((s.last ?? 34) * 0.45) + any([-1, 0, 1, 2])) }), tank: (s) => ({ litres: Math.min(any([5, 6, 7]), Math.floor(s.water * 0.24)) }),
  wheel: () => ({ weights: any([[0, 0, 4, 4, 4], [0, 2, 0, 5, 5], [0, 1, 5, 6, 0], [1, 0, 1, 4, 6], [2, 3, 0, 0, 7]]) }), cut: (s) => (s.phase === 'vote' ? { vote: s.split.you >= 25 ? 'yes' : 'no' } : { split: Object.fromEntries(s.in.map((k) => [k, { you: 60, scar: 40 }[k] ?? 0])) }), eye: () => ({ climb: any([1, 2, 3]) }),
};
const LINE = { bus: 'I am never getting off this bus.', keys: 'Share every turn and we both walk out.', toast: 'I am going low, darling.', tank: 'Five litres each and nobody dies.', wheel: 'Everything I have goes on five.', cut: 'Look after me and I vote yes.', eye: 'One step at a time, that is me.' };
for (const [i, G] of GAMES.entries()) {
  if (which !== 'all' && i + 1 !== +which) continue;
  const dir = await mkdtemp(join(tmpdir(), 'play-')), climb = new Climb({ dir, purse, client: () => client, limits: () => ({ visitors: 1, day: 4 }), memory: () => slices }), key = randomBytes(16).toString('hex'), id = createHash('sha256').update(`climb ${key}`).digest('hex').slice(0, 40), act = (a) => climb.act(key, a, { ours: true }), slow = [], t0 = Date.now(); let won = 0, rounds = 0;
  for (let n = 0; n < +times; n++) {
    await climb.change(id, (p) => { Object.assign(p, { level: i, wins: [], freed: false, water: 3, play: null }); }); let v = await act({ do: 'arrive', level: i, chips: 0 }); say(`\n===== ${G.name}, game ${n + 1}`);
    while (!v.play.over) {
      if (v.play.state.round === 2 && v.play.words === 3 && v.play.yours) { v = await act({ do: 'say', to: G.rivals[0], text: LINE[G.id] }); const c = v.play.chat.at(-1); say(`   Mortimer to ${NAME[G.rivals[0]]}: "${LINE[G.id]}"  ${NAME[c.who]}: "${c.text}"  suggested: ${v.play.replies[c.who].join(' / ')}`); }
      const t = Date.now(); v = await act({ do: 'move', beat: v.play.beat, ...(v.play.yours ? PLAYER[G.id](v.play.state, v.play.log) : {}) }); slow.push(Date.now() - t); rounds++; const l = v.play.log.at(-1); say(l.said.join(' ')); for (const [k, w] of Object.entries(l.why)) say(`     ${NAME[k]}: "${l.says[k]}"  [${w}]`);
    }
    if (v.play.over.won) won++; say(`>>> ${v.play.over.won ? 'WON' : 'LOST'}: ${v.play.over.why}\n    remembered: ${v.play.over.kept[0].said}`);
  }
  slow.sort((a, b) => a - b); console.log(`\n${G.name}: won ${won} of ${times}, ${(rounds / times).toFixed(1)} rounds, slowest answer ${(slow.at(-1) / 1000).toFixed(1)}s, usual ${(slow[slow.length >> 1] / 1000).toFixed(1)}s, ${((Date.now() - t0) / 1000).toFixed(0)}s in all`);
}
await new Promise((r) => setTimeout(r, 1500)); console.log(`spent $${((await purse.read()).usd - before).toFixed(4)}`); process.exit(0);
