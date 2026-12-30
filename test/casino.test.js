import test from 'node:test'
import assert from 'node:assert/strict'
import { rank, guess, hand } from '../src/world/poker.js'
import { WAYS, STYLES, crowd, live, net } from '../src/world/casino.js'
import { leaks, dice } from '../src/world/economy.js'

const cards = (s) => s.split(' ').map((x) => '23456789TJQKA'.indexOf(x[0]) * 4 + 'cdhs'.indexOf(x[1]))
const even = Object.fromEntries(Object.keys(WAYS).map((k) => [k, 1]))

test('poker hands rank in the right order', () => {
  const best = ['As Ks Qs Js Ts 2d 3c', '9c 9d 9h 9s 2d 3c 4h', '9c 9d 9h 2s 2d 3c 4h', 'As 9s 7s 4s 2s Kd Kc', 'Ac 2d 3h 4s 5c Kd 9h', '9c 9d 9h 2s 5d Kc 4h', '9c 9d 4h 4s 5d Kc 2h', '9c 9d 4h 6s Jd Kc 2h', '9c 3d 4h 6s Jd Kc 2h'].map((x) => rank(cards(x)))
  best.reduce((a, b) => { assert.ok(a > b); return b })
})
test('imagined deals agree with the known odds', () => {
  assert.ok(Math.abs(guess(cards('As Ad'), [], 1, 12000, dice(1)) - 0.852) < 0.015)
  assert.ok(Math.abs(guess(cards('7s 2d'), [], 1, 12000, dice(2)) - 0.346) < 0.02)
})
test('chips on a table only change hands', () => {
  const roll = dice(3), seats = Object.values(STYLES).map((style) => ({ style, sharp: 0.3, stack: 40, lies: () => 0.2, saw() {} }))
  for (let i = 0; i < 300; i++) hand(seats, 1, 0.5, roll)
  assert.ok(Math.abs(seats.reduce((n, s) => n + s.stack, 0) - 310) < 1e-6); assert.ok(seats.every((s) => s.stack >= -1e-9))
})
test('the three floors neither make nor lose a coin', () => {
  const l = leaks(live(crowd(even, {}, 2), 15)); assert.ok(Math.abs(l.coins) < 1e-6 && Math.abs(l.power) < 1e-6, JSON.stringify(l))
})
test('a way of making money stops working when everybody copies it', () => {
  const earns = (way, mix) => { const l = [1, 2].flatMap((s) => live(crowd(mix, { learn: 0 }, s), 16).agents.filter((a) => a.first === way)); return l.reduce((n, a) => n + net(a), 0) / l.length }
  for (const [way, busy] of [['reader', 'reader'], ['value', 'value']]) assert.ok(earns(way, { ...even, [busy]: 0.6 }) > earns(way, { ...even, [busy]: 15 }), way)
})
test('an AI agent cannot bet more than it has, and swapping power back makes no money', async () => {
  const { follow, sees } = await import('../src/world/minds.js'), w = crowd(even, { learn: 0 }, 3); live(w, 3)
  const a = w.agents.find((x) => x.alive), all = () => a.coins + a.power; a.name = 'Scar'; a.power += 5; w.ledger.generated += 5; const had = all()
  follow(w, a, { poker: 90, style: 'solid', trade: 90, bet: 'up', wheel: 90, odds: 6, think: 0, keep_power: 1, says: '', note: '' })
  assert.ok(a.plan.poker + a.plan.trade + a.plan.wheel < 1); assert.ok(Math.abs(all() - had) < 1e-9)
  live(w, 3); const l = leaks(w); assert.ok(Math.abs(l.coins) < 1e-6 && Math.abs(l.power) < 1e-6); assert.match(sees(w, a, [a], 20), /Day 7 of 20/)
})
