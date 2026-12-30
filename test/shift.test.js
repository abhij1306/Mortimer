import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../src/world/shift.js'

const bell = (s) => Math.sqrt(-2 * Math.log(s.roll() + 1e-9)) * Math.cos(6.283 * s.roll())
/** Somebody who plays a little better than even, over many cities. */
function lives(p, n = 1500, nights = 5, city = 'mumbai') {
  const cover = [], end = []
  for (let i = 0; i < n; i++) {
    const s = S.begin(i * 31 + 7, city)
    for (let d = 0; d < nights; d++) {
      const was = s.rc; S.leave(s, { mods: p.mods || [] })
      const walk = () => { const w = S.take(s, p.way) || S.take(s, 'alley'); S.cross(s, { coins: w.coins, kala: w.kala, caught: [0, 1, 2].filter(() => s.roll() < w.danger / 2.2).length }) }
      walk(); walk(); S.breathe(s, 110)
      for (let t = 0; t < p.tables; t++) { const b = S.sit(s, s.forecast.hot, s.rc * 0.45); if (!b) break; const e = 0.12 - b.rigged.slip * 4 + (s.mods[0] && S.cheat(s, s.mods[0]) ? 0.45 : 0); S.rise(s, b.chips * Math.max(0, 1 + e + 0.5 * bell(s))) }
      if (s.chips && p.way === 'alley') S.cash(s, 'broker')
      walk(); if (s.chips) S.cash(s); S.ride(s)
      if (!d) cover.push((s.rc + s.vault - was) / S.tax(s))
      S.home(s); S.next(s)
    }
    end.push(s.rc - s.debt)
  }
  return { cover: cover.reduce((a, b) => a + b, 0) / n, end: end.sort((a, b) => a - b)[n >> 1] }
}

test('safe and honest covers 75 to 85 percent of the tax, and breaking rules pays more', () => {
  const honest = lives({ way: 'corridor', tables: 1 }), crooked = lives({ way: 'alley', tables: 3, mods: ['delay'] })
  assert.ok(honest.cover > 0.75 && honest.cover < 0.85, `honest covers ${honest.cover}`)
  const delhi = lives({ way: 'corridor', tables: 1 }, 1500, 5, 'delhi'); assert.ok(delhi.cover > 0.75 && delhi.cover < 0.85, `Delhi covers ${delhi.cover}`)
  assert.ok(honest.end < 300 && crooked.end > honest.end + 400, `${honest.end} ${crooked.end}`)
})
test('greed multiplies winnings only, and the cut spares the buy-in', () => {
  const s = S.begin(3); S.leave(s); S.sit(s, 'market', 400); assert.equal(S.rise(s, 300).paid, -100)
  S.sit(s, 'market', 200); assert.equal(S.rise(s, 300).paid, 130)
  const t = S.begin(4); S.leave(t); S.sit(t, 'market', 400); S.rise(t, 400); assert.equal(S.cash(t).out, 400)
})
test('four tables a night, chips do not pay the tax, and coming up short becomes debt', () => {
  const s = S.begin(5); S.leave(s); for (let i = 0; i < 4; i++) { S.sit(s, 'market', 200); S.rise(s, 200) }
  assert.equal(S.sit(s, 'market', 50), null)
  const e = S.home(s); assert.equal(e.lost, 800); assert.ok(e.short > 0 && s.debt > e.short); assert.equal(s.rc, 0)
})
test('at full heat the terminal takes everything', () => {
  const s = S.begin(6); S.leave(s); S.sit(s, 'market', 400); S.rise(s, 900); s.heat = 90
  assert.equal(S.cash(s).out, 0); assert.ok(s.tier < 25)
})
test('a saved night goes on with the same dice', () => {
  const s = S.begin(9); S.leave(s); const t = S.load(S.save(s)); assert.deepEqual(S.take(s, 'alley'), S.take(t, 'alley'))
})
test('a gun costs money, bullets run out, and noise is heard', () => {
  const s = S.begin(3); assert.equal(s.ammo, 5); assert.equal(S.arm(s, 'gun'), null); assert.equal(S.arm(s, 'ammo'), S.BOX); assert.equal(s.ammo, 11); assert.equal(s.rc, S.START - S.BOX); S.leave(s); const h = s.heat
  assert.equal(S.fire(s, { shots: 99, puffs: 2 }).shots, 11); assert.equal(s.ammo, 0); assert.ok(s.heat > h + 20); assert.equal(s.rc, S.START - S.BOX - 2 * S.PUFF); assert.equal(S.arm(s, 'ammo'), null)
})
test('the paid road finds a gun about as often as it says', () => {
  let n = 0; for (let i = 1; i <= 600; i++) { const s = S.begin(i); S.leave(s); if (S.take(s, 'corridor').gun) { n++; assert.equal(s.gun, false); assert.equal(s.ammo, 0) } } assert.ok(Math.abs(n / 600 - S.SCAN) < 0.07, n / 600)
})
test('what a mugger took can be won back whole, and meeting Vulture never makes money from nothing twice', () => {
  const s = S.begin(5); S.leave(s); S.sit(s, 'market', 400); S.rise(s, 500); const a = [s.rc, s.chips, s.stake], r = S.cross(s, { caught: 1 }); assert.ok(r.lost > 0); S.back(s, r.took); assert.deepEqual([s.rc, s.chips, s.stake], a)
  const all = () => s.rc + s.chips; let was = all(); assert.equal(S.meet(s, 'walk', 'rob').lost, 0); S.meet(s, 'share', 'share'); assert.equal(all(), was + 90); was = all(); const m = S.meet(s, 'share', 'rob'); assert.equal(all(), was - m.lost); was = all(); S.meet(s, 'rob', 'rob'); assert.ok(all() < was); assert.ok(s.rc >= 0 && s.chips >= 0 && s.stake <= s.chips)
})
