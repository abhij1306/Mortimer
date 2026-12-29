// Plays real nights with real AI and prints them, to see what they cost and whether they are any good.
// Usage: node scripts/night.mjs [nights] [lesson ...]
import { randomBytes } from 'node:crypto';
import { openClaude } from '../src/agent/claude.js';
import { Purse } from '../src/agent/money.js';
import { secureRandom } from '../src/game/cards.js';
import { nameOf, rentFor } from '../src/game/cast.js';
import { Memory } from '../src/game/memory.js';
import { Minds } from '../src/game/mind.js';
import { Night } from '../src/game/night.js';
import { openTwins } from '../src/twins.js';

const [n = 1, ...lessons] = process.argv.slice(2), client = await openClaude(), purse = new Purse(`${process.env.PURSE || 'data'}/purse.json`);
const memory = new Memory({ store: process.env.NO_MEMORY ? null : await openTwins(), slices: 'try' }), bunker = randomBytes(6).toString('hex'), mine = [], own = [], past = {};
let stash = 500;
for (let i = 1; i <= +n; i++) {
  const minds = new Minds({ client, purse, perDay: 4 }), t0 = Date.now(), buyin = Math.min(200, stash), secs = () => ((Date.now() - t0) / 1000).toFixed(0);
  const show = ({ type, ...x }) => {
    if (type === 'moves') for (const m of x.moves) console.log(`  ${nameOf(m.who)} goes ${m.go}${m.with ? ` with ${m.with}` : ''} ${m.says ? `"${m.says}" (to ${m.to})` : ''} [${m.thinks}]${m.lesson ? ` {lesson ${m.lesson} ${m.obeyed}}` : ''}`);
    else if (type === 'hour') console.log(`\n== ${x.time} coin ${x.price} ${Object.entries(x.who).map(([k, w]) => `${k} ${w.chips}${w.coins ? `+${w.coins}c` : ''}`).join(', ')} (${secs()}s)`);
    else if (type === 'act') console.log(`    ${nameOf(x.who)} ${x.move} ${x.chips ?? ''} ${x.says ? `"${x.says}"` : ''} [${x.thinks ?? ''}]`);
    else console.log('   ', type, JSON.stringify(x).slice(0, 420));
  };
  const night = new Night({ minds, memory, rng: secureRandom, emit: show, buyin, night: i, rent: rentFor(i), stash: stash - buyin, lessons, own, bunker, mine, past, id: `${bunker}-${i}` });
  await night.play(); const rep = await night.report(); stash += night.who.mortimer.chips - buyin; own.push(rep.learned); mine.push(...night.moments); await memory.file(bunker, night.moments);
  console.log(`\nREPORT ${JSON.stringify(rep)}\nstash ${stash}, rent ${rentFor(i)}, ${minds.asked} choices, ${minds.failed} failed, $${minds.usd.toFixed(4)}, ${secs()}s`);
  stash -= rentFor(i); if (stash < 0) { console.log('EVICTED'); break; }
}
