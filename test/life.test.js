import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, cast, named, choose, rule, pass, over, save, load, learned, ending, net } from '../src/world/life.js'
import { sees } from '../src/world/minds.js'
import { leaks } from '../src/world/economy.js'

const dull = { poker: 20, style: 'solid', trade: 10, bet: 'up', wheel: 0, odds: 6, think: 0, watch: 'nobody', cash: 0, back: 0, letters: [], says: '', note: '' }
const all = (w, d = {}) => { for (const a of cast(w)) if (a.alive) choose(w, a, { ...dull, ...d }) }

test('a whole life keeps every coin and every unit of power accounted for', () => {
  const w = begin(4); let i = 0
  while (!over(w)) { all(w, { letters: [{ to: 'Scar', coins: 2, words: 'Friday' }], back: i % 2, think: 0.6 }); rule(w, { cut: 5 + i, to: 'Leech', bribe: 10, words: 'Stay home', says: 'All is well' }); pass(w); i++ }
  const l = leaks(w); assert.ok(Math.abs(l.coins) < 1e-6 && Math.abs(l.power) < 1e-6, JSON.stringify(l))
})
test('a saved life goes on exactly as it would have', () => {
  const run = (keep) => { let w = begin(7); for (let i = 0; i < 6; i++) { all(w); pass(w); if (keep) w = load(save(w)) } return save(w) }
  assert.equal(run(true), run(false))
})
test('coins in a letter move, and nobody can send what they do not have', () => {
  const w = begin(2), a = named(w, 'Mortimer'), b = named(w, 'Scar'); choose(w, a, { ...dull, letters: [{ to: 'Scar', coins: 9999, words: 'all of it' }] }); const had = Math.floor(a.coins)
  pass(w); assert.equal(b.mail[0].coins, had); assert.ok(a.coins >= 0)
})
test('the House\'s books stay secret from those who do not think', () => {
  const w = begin(3), a = named(w, 'Mortimer'), b = named(w, 'Scar'); all(w); choose(w, a, { ...dull, think: 1.2, watch: 'Scar' }); choose(w, b, { ...dull, letters: [{ to: 'Leech', coins: 1, words: 'day nine, both of us' }] }); pass(w)
  assert.equal(learned(w, b), null); assert.ok(!/WHAT THINKING TOLD/.test(sees(w, b)))
  assert.ok(learned(w, a).power > 0); assert.match(sees(w, a), /day nine, both of us/)
})
test('those who break the House together win; the friend who stayed home is left with nothing', () => {
  const w = begin(5); for (let i = 0; i < 4; i++) { all(w); pass(w) }
  for (const a of cast(w)) { a.coins += 900; w.ledger.made += 900 }
  all(w, { cash: 100, poker: 0, trade: 0 }); choose(w, named(w, 'Leech'), { ...dull, poker: 0, trade: 0 }); pass(w)
  assert.equal(w.broken, 5); assert.equal(ending(w, named(w, 'Scar')).how, 'broke the House'); assert.equal(ending(w, named(w, 'Leech')).won, false)
  assert.ok(net(named(w, 'Scar'), true) > 100); assert.equal(net(named(w, 'Leech'), true) < 5, true)
})
