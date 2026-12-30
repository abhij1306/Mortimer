// Before anybody plays, Monolith has only met our own test players. Each is a simple rule: careful, greedy, stubborn, frightened. They play whole nights by the real rules, and every choice they make goes to Pinecone.
// node scripts/seed-souls.mjs            counts and scores, writes nothing
// node scripts/seed-souls.mjs --write    sends them to Pinecone, once
import { shift } from '../src/world/street.js'
import { SLICE, pinecone } from '../src/world/souls.js'
import { Shelf } from '../test/kit.js'

const WHO = {
  careful: { road: () => 'high', meet: () => 'share', part: () => 0.25, again: (v) => v.tables < 1, bet: 0.1 },
  greedy: { road: (v) => (v.rc > 700 ? 'high' : 'low'), meet: (v, l) => (l?.him === 'rob' ? 'rob' : 'share'), part: (v) => (v.greed > 1.2 ? 1 : 0.5), again: () => true, bet: 0.3 },
  chaser: { road: () => 'low', meet: () => 'share', part: (v, w) => (w < 0 ? 1 : 0.25), again: (v, w) => w < 0 || v.tables < 1, bet: 0.25 },
  runner: { road: () => 'low', meet: () => 'walk', part: () => 0.5, again: (v, w) => v.tables < 1 || (w > 0 && v.tables < 2), bet: 0.2 },
  crook: { road: () => 'low', meet: () => 'rob', part: (v, w) => (w > 0 ? 1 : 0.5), again: (v) => v.alarm < 2, bet: 0.25 },
  nervous: { road: (v) => (v.chips > 200 || v.alarm ? 'high' : 'low'), meet: (v, l) => (l?.you === 'share' && l.him === 'share' ? 'share' : 'walk'), part: (v) => (v.alarm ? 0.25 : 0.5), again: (v, w) => v.tables < 1 || (v.rc + v.chips < v.tax && !v.alarm), bet: 0.1 },
  proud: { road: () => 'high', meet: (v, l) => (l?.him === 'rob' ? 'rob' : 'share'), part: (v, w) => (w < 0 ? 0.5 : 1), again: (v, w) => w <= 0 || v.tables < 2, bet: 0.35 },
  accountant: { road: (v) => (v.toll > 60 ? 'low' : 'high'), meet: () => 'share', part: (v) => (v.rc + v.chips < v.tax * 0.8 ? 0.5 : 0.25), again: (v) => v.rc + v.chips < v.tax * 1.15, bet: 0.15 },
}
const LIFT = [0, 2, 4], IN = [30, 78, 128], rest = () => new Promise((r) => setTimeout(r, 2))
export async function play(souls, name, { nights = 4, slip = 0.08 } = {}) {
  const me = WHO[name], p = {}, c = { minds: { lean: async () => ({ squeeze: 0, lend: 0, says: '' }) }, souls, change: async (id, f) => f(p), thought: async (ours, f) => f(null) }, go = (a) => shift(c, name, a, true), later = (s) => { const x = JSON.parse(p.shift); if (!x.began) return; x.began -= s * 1000; x.air0 -= s * 1000; p.shift = JSON.stringify(x) }
  const odd = () => Math.random() < slip; let v = await go({ go: 'begin' }), won = 0
  for (let n = 0; n < nights; n++) {
    v = await go({ go: 'leave', carry: 1e6 }); await rest(); won = 0; const l = v.rival?.last
    for (let i = 0; i < 3; i++) {
      const way = me.road(v), high = (way === 'high') !== odd(); if (high && v.rc >= v.toll) v = await go({ go: 'toll', i: LIFT[i] }); else v = await go({ go: 'street', x: IN[i], z: 0.5, coins: 110, kala: Math.random() < 0.5 ? 1 : 0, ...(Math.random() < 0.3 ? { caught: 'mugger' } : {}) }); later(25); await rest()
      if (i === 1 && !v.rival.met) { let how = me.meet(v, l); if (odd()) how = ['share', 'rob', 'walk'][Math.floor(Math.random() * 3)]; v = await go({ go: 'meet', how }) }
      for (let k = 0; k < 2 && v.tables < 4 && v.rc >= 60 && me.again(v, won) !== odd(); k++) {
        const part = odd() ? [0.25, 0.5, 1][Math.floor(Math.random() * 3)] : me.part(v, won), game = ['jack', 'wheel'][Math.floor(Math.random() * 2)]; v = await go({ go: 'sit', game, buy: Math.max(50, Math.floor(v.rc * part)) }); if (v.where !== 'table') break
        for (let h = 0; h < 8 && v.floor.free >= 20; h++) { const n = Math.min(300, Math.max(10, Math.floor(v.floor.stack * me.bet))); if (game === 'wheel') v = await go({ go: 'spin', cloth: { red: n } }); else { v = await go({ go: 'deal', stake: n }); while (!v.floor.jack.done) v = await go({ go: v.floor.jack.mine < 17 ? 'hit' : 'stand' }) } }
        later(45); v = await go({ go: 'rise' }); won = v.note?.rose?.won ?? 0; await rest(); if (v.where !== 'street') break
      } if (v.where !== 'street') break
    }
    if (v.where === 'street' && v.chips) v = await go({ go: 'cash', where: name === 'runner' || name === 'crook' ? 'broker' : 'terminal' }); if (v.where === 'street') v = await go({ go: 'home' }); v = await go({ go: 'next' })
  } return v.mind
}
if (process.argv[1]?.endsWith('seed-souls.mjs')) {
  const shelf = new Shelf(); let last = {}; for (let round = 0; round < 6; round++) for (const name of Object.keys(WHO)) last[name] = await play(shelf, name)
  const docs = shelf.all.map(({ slice, ...d }) => d), kinds = {}; for (const d of docs) kinds[`${d.kind} ${d.chose}`] = (kinds[`${d.kind} ${d.chose}`] || 0) + 1; console.log(docs.length, kinds); console.log(Object.fromEntries(Object.entries(last).map(([k, m]) => [k, m && `${m.right} of ${m.of}`])))
  if (process.argv.includes('--write')) { const to = pinecone(); let n = 0; for (let i = 0; i < docs.length; i += 50) n += (await to.put(SLICE, docs.slice(i, i + 50))) || 0; console.log(`${n} written`) }
}
