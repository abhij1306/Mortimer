import test from 'node:test'
import assert from 'node:assert/strict'
import { run, living, leaks, day, city } from '../src/world/economy.js'

test('no coin and no power appears from nowhere or gets lost', () => {
  for (const rules of [{}, { cut: 0.3 }, { loans: false }, { bribe: 0.02 }]) for (const seed of [1, 2, 3]) {
    const l = leaks(run(rules, seed, 80))
    assert.ok(Math.abs(l.coins) < 1e-6 && Math.abs(l.power) < 1e-6, JSON.stringify({ rules, seed, l }))
  }
})
test('the same city plays out the same way twice', () => assert.deepEqual(run({}, 5, 40).log, run({}, 5, 40).log))
test('nobody holds less than nothing', () => {
  const w = city({}, 4); for (let i = 0; i < 60; i++) { day(w); for (const a of w.agents) assert.ok(a.coins >= -1e-9 && a.power >= -1e-9); assert.ok(w.house.power >= -1e-9) }
})
test('a greedy House breaks itself, a patient one does not', () => {
  const broke = (cut) => [1, 2, 3, 4, 5, 6].filter((s) => run({ cut }, s, 90).broken != null).length
  assert.equal(broke(0.1), 0); assert.equal(broke(0.35), 6)
})
test('half the city leaving together breaks the House, a tenth does not', () => {
  const walk = (share, seed) => run({}, seed, 14, (w) => { if (w.day === 10) living(w).filter((a) => (a.id * 7 % 10) < share * 10).forEach((a) => { a.ally = true }) }).broken != null
  for (const s of [1, 2, 3, 4]) { assert.equal(walk(0.1, s), false); assert.equal(walk(0.6, s), true) }
})
test('thinking pays, and betting everything does not', () => {
  const lives = (think, risk) => Array.from({ length: 24 }, (_, i) => run({}, i + 1, 60, (w) => Object.assign(w.agents[0], { think, risk, fixed: true })).agents[0].alive).filter(Boolean).length
  assert.ok(lives(1.2, 0.05) > lives(0, 0.05) + 8); assert.ok(lives(0.7, 0.03) > lives(0.7, 0.6))
})
