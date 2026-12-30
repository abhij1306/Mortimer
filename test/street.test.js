import test from 'node:test'
import assert from 'node:assert/strict'
import { Floor, shift, DARK } from '../src/world/street.js'
import { dice } from '../src/world/economy.js'

const calm = { slip: 0, time: 1, call: 0 }, city = (lean) => { const p = {}; return { p, minds: { lean }, change: async (id, f) => f(p), thought: async (ours, f) => f(null) } }
test('a power cut takes every open trade, and nothing else', () => {
  let now = 0; const f = new Floor('market', 400, { rigged: calm, roll: dice(5), dark: 20, at: () => now }); f.order({ side: 'up', stake: 100 }); now = 15; assert.equal(f.view().soon, true); now = 21; const v = f.view(); assert.equal(v.stack, 300); assert.equal(v.last.dark, true); assert.throws(() => f.order({ side: 'up', stake: 50 })); now = 20 + DARK; f.order({ side: 'up', stake: 50 })
})
test('the delay shows the very prices that come next', () => {
  let now = 3; const f = new Floor('market', 400, { rigged: calm, roll: dice(6), at: () => now }); f.ahead = 30; const next = f.view().market.next; now = 6; assert.deepEqual(f.view().market.price.slice(-3), next)
})
test('chips are neither made nor lost at blackjack beyond what each hand says', () => {
  const f = new Floor('jack', 5000, { rigged: { ...calm, call: 0.5 }, roll: dice(7) }); let want = 5000
  for (let i = 0; i < 400 && f.free >= 20; i++) { f.deal({ stake: 20 }); while (!f.jack.done) f.card(f.view().jack.mine < 16 ? 'hit' : 'stand'); want += f.jack.gain; assert.equal(f.stack, want); assert.ok(!f.jack.swapped || f.view().jack.his === 21) }
})
test('one whole night: out, across, a table, Monolith, the broker, home', async () => {
  const c = city(async (s, l) => ({ squeeze: 1, lend: 200, says: `You sat down with ${l.sat}.` })), go = (a) => shift(c, 'me', a); assert.equal((await go({})).on, false); await go({ go: 'begin' })
  let v = await go({ go: 'leave', carry: 700 }); assert.equal(v.vault, 300); assert.equal(v.where, 'street'); v = await go({ go: 'street', coins: 200, kala: 2, x: 40, taken: [1, 2] }); assert.equal(v.rc, 900); assert.equal(v.kala, 2); assert.equal((await go({ go: 'street', coins: 99999 })).rc, 900 + 500)
  v = await go({ go: 'sit', game: 'market', buy: 400 }); assert.equal(v.floor.stack, 400); await assert.rejects(go({ go: 'deal', stake: 50 })); v = await go({ go: 'rise' }); assert.equal(v.where, 'street'); await new Promise((r) => setTimeout(r, 5)); v = await go({}); assert.equal(v.mono.lend, 200); v = await go({ go: 'borrow', n: 200 }); assert.equal(v.debt, 250)
  v = await go({ go: 'street', caught: 'drone' }); assert.ok(v.note.lost > 0); if (v.chips) v = await go({ go: 'cash', where: 'broker' }); assert.equal(v.chips, 0); v = await go({ go: 'home' }); assert.equal(v.where, 'over'); assert.equal(v.end.due, 520); v = await go({ go: 'next' }); assert.equal(v.shift, 2); assert.equal(v.where, 'home')
})
test('whoever is still outside at dawn loses the chips', async () => {
  const c = city(async () => ({})), go = (a) => shift(c, 'me', a); await go({ go: 'begin' }); await go({ go: 'leave' }); const s = JSON.parse(c.p.shift); s.began -= 460_000; s.chips = 500; c.p.shift = JSON.stringify(s); const v = await go({}); assert.equal(v.where, 'over'); assert.ok(v.end.late > 0); assert.equal(v.end.lost, 500)
})
test('Vulture chooses first, never tells, and remembers', async () => {
  const c = city(async () => ({ squeeze: 0, lend: 0, says: '' })); const seen = []; c.minds.connive = async (s) => { seen.push((s.known ?? []).length); return { do: s.known?.length ? 'rob' : 'share', says: 'Good evening.' } }; const go = (a) => shift(c, 'v', a, true); await go({ go: 'begin' }); await go({ go: 'leave', carry: 1000 }); await new Promise((r) => setTimeout(r, 20))
  let v = await go({ go: 'look' }); assert.equal(v.rival.says, 'Good evening.'); assert.ok(!JSON.stringify(v).includes('"share"')); v = await go({ go: 'meet', how: 'rob' }); assert.deepEqual([v.note.met.him, v.note.met.rc], ['share', 200]); await assert.rejects(go({ go: 'meet', how: 'rob' }), /nobody/)
  await go({ go: 'home' }); await go({ go: 'next' }); await go({ go: 'leave', carry: 9999 }); await new Promise((r) => setTimeout(r, 20)); v = await go({ go: 'look' }); assert.equal(v.rival.last.you, 'rob'); v = await go({ go: 'meet', how: 'share' }); assert.ok(v.note.met.lost > 0); assert.deepEqual(seen, [0, 1])
})
test('a cashbox comes back once, a crate opens once, a guard takes the bullets', async () => {
  const c = city(async () => ({ squeeze: 0, lend: 0, says: '' })), go = (a) => shift(c, 'k', a, true); await go({ go: 'begin' }); await go({ go: 'leave', carry: 1000 }); let v = await go({ go: 'street', caught: 'mugger' }); assert.equal(v.rc, 900); assert.ok(v.took); v = await go({ go: 'street', back: true }); assert.equal(v.rc, 1000); assert.equal((await go({ go: 'street', back: true })).rc, 1000)
  v = await go({ go: 'crack', i: 2 }); assert.ok(v.note.crate); await assert.rejects(go({ go: 'crack', i: 2 }), /empty/); v = await go({ go: 'street', shots: 1 }); const left = v.ammo; assert.ok(left >= 4); v = await go({ go: 'street', caught: 'guard' }); assert.equal(v.ammo, 0); assert.equal(v.note.ammo, left)
})
