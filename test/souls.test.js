import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../src/world/shift.js'
import { shift, Floor } from '../src/world/street.js'
import { shape, told, open, made, guess, SLICE, PRIZE } from '../src/world/souls.js'
import { play } from '../scripts/seed-souls.mjs'
import { dice } from '../src/world/economy.js'
import { Shelf } from './kit.js'

const rest = (n = 8) => new Promise((r) => setTimeout(r, n)), city = (souls) => { const p = {}; return { p, souls, minds: { lean: async () => ({ squeeze: 0, lend: 0, says: '' }) }, change: async (id, f) => f(p), thought: async (ours, f) => f(null) } }
test('a moment is ninety numbers and one sentence, and two alike lie close', () => {
  const s = S.begin(4), a = shape(s), dot = (x, y) => x.reduce((n, v, i) => n + v * y[i], 0); assert.equal(a.length, 90); assert.ok(Math.abs(Math.hypot(...a) - 1) < 0.01); s.rc += 10; const near = dot(a, shape(s)); s.felt = { game: 'jack', won: -300, sat: 300 }; s.debt = 700; s.heat = 90; assert.ok(near > dot(a, shape(s)) + 0.1); assert.match(told(s, 'buy'), /just lost at blackjack, in debt, hunted/)
})
test('Monolith learns a habit, seals its guess, and pays when it is wrong', async () => {
  const souls = new Shelf(), c = city(souls), go = (a) => shift(c, 'm', a, true); await go({ go: 'begin' }); let v
  for (let n = 0; n < 3; n++) { await go({ go: 'leave', carry: 9999 }); await rest(); for (const x of [30, 80, 128]) { v = await go({ go: 'street', x, z: 0.5 }); await rest() } await go({ go: 'home' }); await go({ go: 'next' }) }
  const road = souls.all.filter((d) => d.kind === 'road'); assert.equal(road.length, 9); assert.ok(road.every((d) => d.chose === 'low' && d.shape.length === 90 && d.who === c.p.soul)); assert.ok(v.mind.right >= 5)
  const kept = JSON.parse(c.p.shift); kept.rc = 900; kept.debt = 0; c.p.shift = JSON.stringify(kept); await go({ go: 'leave', carry: 9999 }); await rest(); v = await go({ go: 'look' }); assert.ok(v.sealed.includes('road')); assert.ok(!JSON.stringify(v).includes('free road')); const rc = v.rc
  v = await go({ go: 'toll', i: 0 }); const t = v.tells[0]; assert.equal(t.right, false); assert.equal(t.paid, PRIZE); assert.equal(v.rc, rc - v.toll + PRIZE); assert.equal(t.near.length, 3); assert.ok(t.near[0].you); assert.equal((await go({ go: 'look' })).tells.length, 0)
})
test('a choice is asked once, and a late answer to an old one is thrown away', async () => {
  const s = S.begin(2); S.leave(s); open(s, 'road'); assert.ok(made(s, 'road', 'low', 0).page); assert.equal(made(s, 'road', 'low', 0), null)
  let free; const slow = { search: () => new Promise((ok) => (free = ok)), put: async () => 1 }, c = city(slow), go = (a) => shift(c, 'q', a, true); await go({ go: 'begin' }); await go({ go: 'leave', carry: 999 }); await rest(); const v = await go({ go: 'street', x: 30, z: 0.5 }); assert.equal(v.tells.length, 0); free([]); assert.equal((await go({ go: 'look' })).sealed.length, 0)
})
test('the night goes on when Pinecone does not answer', async () => {
  const say = console.error; console.error = () => {}; const c = city({ search: async () => { throw new Error('gone') }, put: async () => { throw new Error('gone') } }), go = (a) => shift(c, 'x', a, true); await go({ go: 'begin' }); await go({ go: 'leave', carry: 999 }); await rest(); await go({ go: 'sit', game: 'jack', buy: 100 }); const v = await go({ go: 'rise' }); await rest(); assert.equal(v.where, 'street'); assert.equal((await go({ go: 'home' })).where, 'over'); console.error = say
})
test('it reads our own simple players far better than chance', async () => {
  const souls = new Shelf(); for (const n of ['careful', 'chaser', 'crook', 'runner']) await play(souls, n); let right = 0, of = 0; for (const n of ['careful', 'chaser', 'crook', 'runner']) { const m = await play(souls, n); right += m.right; of += m.of } assert.ok(right / of > 0.65, `${right} of ${of}`)
})
test('the wheel pays what it says and never invents chips', () => {
  const f = new Floor('wheel', 3000, { rigged: { slip: 0, time: 1, call: 0 }, roll: dice(3) }); let want = 3000; for (let i = 0; i < 300 && f.free > 60; i++) { f.spin({ cloth: { red: 20, 7: 5 } }); const w = f.view().wheel; want += w.gain; assert.equal(f.stack, want); assert.equal(w.back, (w.red ? 40 : 0) + (w.n === 7 ? 180 : 0)) } assert.throws(() => f.spin({ cloth: { red: 300, black: 300 } }), /300/); assert.throws(() => f.spin({ cloth: {} }))
})
test('shops outside: a vest takes one hit, a coat once a night, a parcel is paid once', async () => {
  const c = city(null), go = (a) => shift(c, 's', a, true); await go({ go: 'begin' }); await go({ go: 'leave', carry: 1000 }); await assert.rejects(go({ go: 'buy', what: 'constructor' })); let v = await go({ go: 'buy', what: 'vest' }); assert.equal(v.rc, 1000 - S.STREET.vest); await assert.rejects(go({ go: 'buy', what: 'vest' })); const rc = v.rc; v = await go({ go: 'street', caught: 'guard' }); assert.equal(v.rc, rc); assert.equal(v.note.vest, true); assert.ok(v.ammo > 0)
  v = await go({ go: 'parcel', how: 'take' }); assert.equal(v.parcel, true); v = await go({ go: 'parcel', how: 'bring' }); assert.equal(v.rc, rc + S.JOB); await assert.rejects(go({ go: 'parcel', how: 'bring' })); await assert.rejects(go({ go: 'parcel', how: 'take' })); await go({ go: 'buy', what: 'coat' }); await assert.rejects(go({ go: 'buy', what: 'coat' }))
  await go({ go: 'home' }); await go({ go: 'next' }); await go({ go: 'leave', carry: 999 }); v = await go({ go: 'parcel', how: 'take' }); v = await go({ go: 'parcel', how: 'open' }); assert.equal(v.parcel, false); assert.ok(v.note.parcel.kala || v.note.parcel.rc || v.note.parcel.empty)
})
