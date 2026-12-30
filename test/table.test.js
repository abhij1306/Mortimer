import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Table } from '../src/world/table.js'

const P = { poker: 10, style: 'solid', trade: 10, bet: 'up', wheel: 0, odds: 6, think: 0, watch: 'nobody', cash: 0, back: 0, letters: [], says: 'Quiet day.', note: '' }
const table = async (seen = []) => new Table({ dir: await mkdtemp(join(tmpdir(), 'city-')), purse: { reserve: async () => true, settle: async () => {}, add: async () => {} }, client: () => null, limits: () => ({ visitors: 1, day: 4 }), minds: { plan: async (w, a) => { seen.push([w.day, a.name, a.mail.map((m) => m.words), a.past]); return { ...P, letters: a.name === 'Geiger' ? [{ to: 'Mortimer', coins: 1, words: 'Are you in?' }, { to: 'Scar', coins: 0, words: 'He is lying to us.' }] : [] } }, scheme: async () => ({ cut: 12, to: 'nobody', bribe: 0, words: '', says: 'Stay calm.' }) } })

test('a life runs from the first morning to the last night', async () => {
  const seen = [], c = await table(seen); let v = await c.act('k', { do: 'home' }); assert.equal(v.on, false)
  v = await c.act('k', { do: 'start' }); assert.equal(v.you.worth, 15)
  v = await c.act('k', { do: 'day', day: 0, plan: { ...P, letters: [{ to: 'Scar', coins: 3, words: 'Night nine. You and me.' }] } })
  assert.equal(v.day, 1); assert.equal(v.house.cut, 12); assert.equal(v.letters[0].words, 'Are you in?'); assert.ok(seen.some(([d, n, m]) => d === 0 && n === 'Scar' && m[0] === 'Night nine. You and me.'), 'the letter is read before Scar decides')
  assert.ok(!JSON.stringify(v).includes('lying to us'), 'what the others write each other stays secret while the life goes on')
  await assert.rejects(c.act('k', { do: 'day', day: 0, plan: P }), /passed/)
  while (!v.over) v = await c.act('k', { do: 'day', day: v.day, plan: P })
  assert.ok(v.end.secrets.some((m) => m.words === 'He is lying to us.')); assert.equal(v.record.length, 1)
  v = await c.act('k', { do: 'start' }); await new Promise((ok) => setTimeout(ok, 20)); assert.match(seen.filter(([d, n]) => d === 0 && n === 'Scar').at(-1)[3][0], /Night nine/)
  assert.equal((await c.act('k', { do: 'forget' })).on, false)
})
test('when nobody can think, the day still happens', async () => { const c = await table(); c.minds = null; await c.act('x', { do: 'start' }); const v = await c.act('x', { do: 'day', day: 0, plan: P }); assert.equal(v.day, 1) })
test('nonsense plans are cleaned up', async () => { const c = await table(); await c.act('y', { do: 'start' }); const v = await c.act('y', { do: 'day', day: 0, plan: { poker: 1e9, trade: 'x', wheel: -4, think: 99, cash: NaN, back: -5, letters: [{ to: 'Nobody', coins: 5 }, 7, { to: 'Scar', coins: -50, words: 'hi' }] } }); assert.equal(v.day, 1); assert.ok(v.you.coins >= 0) })
