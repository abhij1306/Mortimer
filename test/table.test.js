import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Table } from '../src/world/table.js'
import { load } from '../src/world/life.js'
import { leaks } from '../src/world/economy.js'
import { createHash } from 'node:crypto'

const P = { poker: 10, style: 'solid', trade: 10, bet: 'up', wheel: 0, odds: 6, think: 0, watch: 'nobody', cash: 0, back: 0, letters: [], says: 'Quiet day.', note: '' }
const spots = [], rest = (ms) => new Promise((ok) => setTimeout(ok, ms))
const table = async (seen = []) => new Table({ dir: await mkdtemp(join(tmpdir(), 'city-')), purse: { reserve: async () => true, settle: async () => {}, add: async () => {} }, client: () => null, limits: () => ({ visitors: 1, day: 4 }), live: { night: 1.5, pace: 0.002 }, minds: { bet: async (a, spot) => { spots.push(spot); return { move: Math.random() < 0.7 ? 'call' : 'raise', to: 0, say: 'Sure.' } }, answer: async (w, a) => ({ words: `You said ${a.mail.at(-1).words}`, coins: 0, note: 'He asked.' }), plan: async (w, a) => { seen.push([w.day, a.name, a.mail.map((m) => m.words), a.past]); return { ...P, letters: a.name === 'Geiger' ? [{ to: 'Mortimer', coins: 1, words: 'Are you in?' }, { to: 'Scar', coins: 0, words: 'He is lying to us.' }] : [] } }, scheme: async () => ({ cut: 12, to: 'nobody', bribe: 0, words: '', says: 'Stay calm.' }) } })

const world = async (c, key) => load((await c.read(createHash('sha256').update(`city ${key}`).digest('hex').slice(0, 40))).world)

test('a life runs from the first morning to the last night', async () => {
  const seen = [], c = await table(seen); let v = await c.act('k', { do: 'home' }); assert.equal(v.on, false)
  v = await c.act('k', { do: 'start' }); assert.equal(v.phase, 'morning'); assert.equal(v.you.coins, 1500)
  v = await c.act('k', { do: 'write', to: 'Scar', coins: 300, words: 'Night three. You and me.' }); assert.equal(v.you.coins, 1200); await rest(60)
  v = await c.act('k', { do: 'home' }); assert.equal(v.mail.at(-1).words, 'You said Night three. You and me.')
  await assert.rejects(c.act('k', { do: 'write', to: 'Scar', coins: 99999, words: 'x' }), /free/)
  v = await c.act('k', { do: 'day', day: 0, plan: {} }); assert.equal(v.day, 1); assert.equal(v.house.cut, 12); assert.ok(seen.some(([d, n, m]) => d === 0 && n === 'Scar' && m.includes('Night three. You and me.')))
  assert.ok(!JSON.stringify(v).includes('lying to us'), 'what the others write each other stays secret while the life goes on')
  await assert.rejects(c.act('k', { do: 'day', day: 0, plan: {} }), /passed/)
  while (!v.over) v = await c.act('k', { do: 'day', day: v.day, plan: {} })
  assert.ok(v.end.secrets.some((m) => m.words === 'He is lying to us.')); assert.equal(v.record.length, 1)
  v = await c.act('k', { do: 'start' }); await rest(20); assert.match(seen.filter(([d, n]) => d === 0 && n === 'Scar').at(-1)[3][0], /Night three/)
  assert.equal((await c.act('k', { do: 'forget' })).on, false)
})
test('a whole night on the floors: every game is played, and no coin appears or vanishes', async () => {
  const c = await table(), go = (go, x = {}) => c.act('n', { do: 'live', go, ...x }); await c.act('n', { do: 'start' }); let v = await c.act('n', { do: 'open' }); assert.equal(v.phase, 'night'); assert.equal(v.live.free, 1500)
  await go('order', { side: 'up', stake: 200 }); let l = await go('sit', { buy: 800 }); assert.equal(l.free, 500); assert.equal(l.market.pos.stake, 200); await assert.rejects(go('order', { side: 'up', stake: 50 }), /already/)
  l = await go('spin', { cloth: { red: 100, 7: 10 } }); assert.equal(l.wheel.length, 1); await assert.rejects(go('spin', { cloth: { red: 500, black: 500 } }), /free/); await assert.rejects(go('spin', { cloth: {} }), /chips/)
  l = await go('deal', { stake: 50 }); while (!l.jack.done) { assert.equal(l.jack.him[1], null); l = await go('hit') } assert.ok(Number.isFinite(l.jack.gain))
  let hands = new Set(), mine = 0; await go('say', { words: 'Evening, all.' })
  for (const stop = Date.now() + 8000; Date.now() < stop;) { await rest(1); l = await go('look'); if (l.gone) break; const h = l.hand; if (h) { hands.add(h.n); if (!h.done) assert.ok(h.seats.every((s, k) => k === h.me || !s.cards), 'cards of the others are hidden'); if (h.can) { mine++; await go('move', { n: h.n, move: h.can.check ? 'call' : Math.random() < 0.5 ? 'call' : 'raise', to: h.can.min }).catch((e) => { if (e.http !== 409) throw e }) } } }
  assert.ok(l.gone, 'the night ends by itself'); assert.ok(hands.size > 2 && mine > 2, `${hands.size} hands, ${mine} moves`); assert.ok(spots.some((s) => s.includes('Evening, all.') && s.includes('Your chance')))
  v = await c.act('n', { do: 'home' }); assert.equal(v.phase, 'close'); await assert.rejects(c.act('n', { do: 'open' }), /closed/)
  const w = await world(c, 'n'), x = leaks(w); assert.ok(Math.abs(x.coins) < 1e-6 && Math.abs(x.power) < 1e-6, JSON.stringify(x)); assert.equal(Math.round(w.agents.find((a) => a.name === 'Mortimer').coins * 100), 1500 + Object.values(v.tonight).reduce((a, b) => a + b, 0))
  v = await c.act('n', { do: 'day', day: 0, plan: { cash: 50, think: 0.6 } }); assert.equal(v.phase, v.over ? 'end' : 'morning'); if (!v.over) assert.ok(v.intel)
})
test('leaving early folds, sells and closes', async () => { const c = await table(); c.live = { night: 60, pace: 0.002 }; await c.act('e', { do: 'start' }); await c.act('e', { do: 'open' }); await c.act('e', { do: 'live', go: 'order', side: 'down', stake: 100 }); await c.act('e', { do: 'live', go: 'sit', buy: 1000 }); await rest(20); const l = await c.act('e', { do: 'live', go: 'shut' }); assert.ok(l.gone); assert.equal((await c.act('e', { do: 'home' })).phase, 'close') })
test('a new life started in the middle of a night leaves the old tables behind', async () => { const c = await table(); c.live = { night: 60, pace: 0.002 }; await c.act('z', { do: 'start' }); await c.act('z', { do: 'open' }); await c.act('z', { do: 'live', go: 'sit', buy: 1500 }); await rest(20); await c.act('z', { do: 'start', sure: true }); await rest(80); const v = await c.act('z', { do: 'home' }); assert.equal(v.you.coins, 1500); assert.equal(v.phase, 'morning') })
test('when nobody can think, the day still happens', async () => { const c = await table(); c.minds = null; await c.act('x', { do: 'start' }); await c.act('x', { do: 'open' }); await c.act('x', { do: 'live', go: 'sit', buy: 1500 }); await rest(30); const v = await c.act('x', { do: 'day', day: 0, plan: {} }); assert.equal(v.day, 1) })
test('nonsense is cleaned up', async () => { const c = await table(); await c.act('y', { do: 'start' }); await assert.rejects(c.act('y', { do: 'live', go: 'constructor' }).then((x) => { if (x.gone) throw new Error('gone') }), /gone/); await assert.rejects(c.act('y', { do: 'write', to: 'Nobody', coins: 5, words: 'x' })); const v = await c.act('y', { do: 'day', day: 0, plan: { cash: NaN, think: 99, back: -5 } }); assert.equal(v.day, 1); assert.ok(v.you.coins >= 0) })
