import test from 'node:test'
import assert from 'node:assert/strict'
import { dice } from '../src/world/economy.js'
import { deal, act, legal, instinct, called } from '../src/world/holdem.js'
import { market, tick, bets, spin, sit, hit, close, double, total } from '../src/world/floor.js'

const C = (s) => s.split(' ').map((x) => '23456789TJQKA'.indexOf(x[0]) * 4 + 'cdhs'.indexOf(x[1])), rig = (h, holes, board) => { h.seats.forEach((s, i) => { s.cards = C(holes[i]) }); const b = C(board); h.deck = [b[4], 0, b[3], 0, b[2], b[1], b[0], 0]; return h }
test('no chip is made or lost in five thousand wild hands', () => {
  const roll = dice(4)
  for (let k = 0; k < 5000; k++) {
    const n = 2 + Math.floor(roll() * 5), had = Array.from({ length: n }, () => 20 + Math.floor(roll() * 3000)), h = deal(had.map((stack, i) => ({ name: `p${i}`, stack })), { btn: k, sb: 10, bb: 20, extra: 30, cut: 0.1, most: 100, roll }); let steps = 0
    while (!h.done) { assert.ok(++steps < 200); const can = legal(h), x = roll(); assert.ok(h.seats[h.turn].in && !h.seats[h.turn].allin); act(h, x < 0.2 ? 'fold' : x < 0.65 ? 'call' : 'raise', can.min + Math.floor(roll() * roll() * can.max)) }
    assert.equal(h.seats.reduce((s, p) => s + p.stack, 0) + h.rake, had.reduce((a, b) => a + b, 0) + 30); assert.ok(h.seats.every((s) => s.stack >= 0 && Number.isInteger(s.stack)))
    if (h.shown) assert.equal(h.board.length, 5)
  }
})
test('a short stack can only win what it could cover', () => {
  const h = rig(deal([{ name: 'a', stack: 100 }, { name: 'b', stack: 500 }, { name: 'c', stack: 500 }], { sb: 10, bb: 20, roll: dice(1) }), ['As Ah', 'Ks Kh', '2c 7d'], 'Kd 9s 4h 3c Jd')
  h.seats[0].cards = C('As Ah'); act(h, 'raise', 100); act(h, 'raise', 500); act(h, 'call'); assert.ok(h.done); assert.equal(h.seats[1].stack, 1100); assert.equal(h.seats[0].stack, 0)
  const g = rig(deal([{ name: 'a', stack: 100 }, { name: 'b', stack: 500 }, { name: 'c', stack: 500 }], { sb: 10, bb: 20, roll: dice(1) }), ['As Ah', 'Ks Kh', '2c 7d'], 'Qd 9s 4h 3c Jd')
  act(g, 'raise', 100); act(g, 'raise', 500); act(g, 'call'); assert.equal(g.seats[0].stack, 300); assert.equal(g.seats[1].stack, 800); assert.equal(g.seats[0].has, 'a pair of aces')
})
test('the big blind may still raise, and a bet nobody calls comes back', () => {
  const h = deal([{ name: 'a', stack: 500 }, { name: 'b', stack: 500 }, { name: 'c', stack: 500 }], { sb: 10, bb: 20, cut: 0.1, roll: dice(2) }); act(h, 'call'); act(h, 'call'); assert.equal(h.turn, 2); assert.ok(legal(h).check); act(h, 'raise', 100); act(h, 'fold'); act(h, 'fold'); assert.ok(h.done); assert.equal(h.seats[2].stack, 540); assert.equal(h.rake, 0)
})
test('hands are called by their names', () => { for (const [c, n] of [['As Kd', 'ace high'], ['6s 6d', 'a pair of sixes'], ['Ks Kd 4c 4h 9s 2d 3c', 'two pair, kings and fours'], ['Ts Td Tc 4h 4s 2d 3c', 'a full house, tens over fours'], ['As 2d 3c 4h 5s Kd Kc', 'a straight'], ['As Ad 3c 4h 9s Kd 8c', 'a pair of aces'], ['Qs Qd Qc 4h 9s Kd 8c', 'three queens'], ['As Js 3s 4s 9s Kd 8c', 'a flush']]) assert.equal(called(C(c)), n) })
test('playing by instinct beats playing blindly', () => {
  const roll = dice(9); let won = 0
  for (let k = 0; k < 1500; k++) { const h = deal([{ name: 'Scar', stack: 2000 }, { name: 'x', stack: 2000 }, { name: 'y', stack: 2000 }], { btn: k, sb: 10, bb: 20, roll }); while (!h.done) { const i = h.turn, d = i ? { move: roll() < 0.25 ? 'fold' : roll() < 0.75 ? 'call' : 'raise', to: legal(h).min } : instinct(h, i, roll); act(h, d.move, d.to) } won += h.seats[0].stack - 2000 }
  assert.ok(won > 1500 * 10, `${won}`)
})
test('news moves the price some seconds later, so reading it pays', () => {
  const roll = dice(3); let gain = 0, n = 0
  for (let k = 0; k < 200; k++) { const m = market(0.7, 0.7, roll); while (m.t < 160) { const had = m.news.length; tick(m, roll); const x = m.news.at(-1); if (m.news.length > had && x.t === m.t && x.kind !== 'dim' && !x.words.startsWith('Rumour')) { const p = m.ticks.at(-1); for (let i = 0; i < 12; i++) tick(m, roll); gain += (x.kind === 'up' ? 1 : -1) * (m.ticks.at(-1) / p - 1); n++ } } }
  assert.ok(gain / n > 0.01 && gain / n < 0.04, `${gain / n}`)
})
test('roulette and blackjack leave the House a small edge', () => {
  const roll = dice(5); let r = 0, b = 0; const cloth = bets({ red: 100, 17: 10, d2: 50, nonsense: 5, 99: 5, low: -3 }, 500); assert.deepEqual(cloth, { 17: 10, red: 100, d2: 50 })
  for (let i = 0; i < 60000; i++) r += spin(cloth, roll).gain / 160
  for (let i = 0; i < 60000; i++) { const j = sit(100, roll); while (!j.done) { const t = total(j.me), up = total([j.him[0]]).n; if (t.n === 11 && j.me.length === 2) double(j, roll); else if (t.n < (up >= 7 ? 17 : 13) || (t.soft && t.n < 18)) hit(j, roll); else close(j, roll) } b += j.gain / 100 }
  assert.ok(r / 60000 < -0.01 && r / 60000 > -0.05, `${r / 60000}`); assert.ok(b / 60000 < 0.005 && b / 60000 > -0.03, `${b / 60000}`)
})
