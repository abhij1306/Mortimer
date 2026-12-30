import test from 'node:test'
import assert from 'node:assert/strict'
import { Cards } from '../src/world/cards.js'
import { dice } from '../src/world/economy.js'
const until = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited too long'); await new Promise((r) => setTimeout(r, 2)) } }
const seat = (x = {}) => new Cards(500, { rigged: { slip: 0 }, roll: dice(7), pace: 0, ...x })

test('hands follow each other, no chip appears or vanishes, and rivals’ cards stay hidden', async () => {
  const c = seat(); let n = 0
  while (n < 12 && !c.closed) {
    await until(() => c.closed || c.view().hand?.can); if (c.closed) break; const v = c.view(), h = v.hand; assert.ok(h.seats.every((s, i) => i === h.me || !s.cards)); const all = h.seats.reduce((a, s) => a + s.stack, 0) + h.pot
    assert.throws(() => c.move({ n: h.n + 1, move: 'call' }), /not your turn/); c.move({ n: h.n, move: 'call' }); await until(() => c.hand.n !== h.n || c.hand.turn !== h.me || c.hand.done || c.view().hand.can); if (c.hand.n === h.n) { const g = c.hand; assert.ok(Math.abs(g.seats.reduce((a, s) => a + s.stack, 0) + (g.done ? g.rake : g.pot) - all) <= 0) } n++
  }
  const left = c.leave(); assert.ok(left >= 0 && Number.isInteger(left)); await until(() => c.closed)
})
test('a rival can think for itself, and speak; getting up in a hand leaves what is in the pot', async () => {
  let asked = 0; const c = seat({ think: (f) => f(null, { bet: async () => { asked++; return { move: 'call', to: 0, say: 'I am patient.' } } }) }); for (let i = 0; i < 6 && !c.closed; i++) { await until(() => c.closed || c.view().hand?.can); if (!c.closed) c.move({ n: c.hand.n, move: 'call' }); await new Promise((r) => setTimeout(r, 5)) }
  assert.ok(asked > 0); c.see = 3; await until(() => c.closed || c.view().hand?.can); if (!c.closed) assert.equal(c.view().hand.seats.filter((s, i) => i !== 2 && s.cards).length, 1)
  const h = c.hand, me = h.seats[2]; assert.equal(c.leave(), h.done ? c.stack : me.stack); await until(() => c.closed)
})
