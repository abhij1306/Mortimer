// Lets real AI agents live a whole life in the casino city, with a real AI as the House, and prints what they did to each other.
// Usage: node scripts/city.mjs [seed] [quiet]
import { openClaude } from '../src/agent/claude.js'
import { Purse } from '../src/agent/money.js'
import { begin, cast, pass, over, ending, living, save, load } from '../src/world/life.js'
import { decide, reign, habit } from '../src/world/minds.js'

const [seed = 1, quiet] = process.argv.slice(2), client = await openClaude(), purse = new Purse(`${process.env.PURSE || 'data'}/purse.json`), ai = { client, purse, perDay: 4, model: 'claude-haiku-5-5', effort: process.env.EFFORT || 'low' }
let w = begin(+seed), usd = 0, missed = 0; const say = quiet ? () => {} : console.log
const go = async (name, f, plain) => { for (let i = 1; ; i++) try { const d = await f(); usd += d.usd; return d } catch (e) { if (i < 4) { await new Promise((ok) => setTimeout(ok, 1500 * i)); continue } missed++; plain?.(); say('missed', name, e.message.slice(0, 120)); return null } }
while (!over(w)) {
  const todo = [...cast(w).filter((a) => a.alive).map((a) => () => go(a.name, () => decide(w, a, ai), () => habit(w, a))), () => go('House', () => reign(w, ai))]; let h
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) { const d = await todo.shift()(); if (d?.cut) h = d } })) // four at a time, so the live page keeps its share of the line
  pass(w); w = load(save(w))
  say(`\nDAY ${w.day}  House cut ${h?.cut}%${h?.to !== 'nobody' ? `, sent ${h?.to} ${h?.bribe}: "${h?.words}"` : ''} | "${h?.says}"  queue ${Math.round(w.queue * 100)}%`)
  for (const a of cast(w)) { if (a.alive || a.died === w.day) say(a.name.padEnd(9), a.diary.at(-1).replace(/^Day \d+: /, ''), a.said ? `"${a.said}"` : ''); for (const m of a.sent.filter((m) => m.day === w.day)) say(`      -> ${m.to}${m.coins ? ` +${m.coins}` : ''}: "${m.words}"`) }
}
console.log(JSON.stringify({ seed: +seed, day: w.day, broken: w.broken, alive: living(w).length, ai: cast(w).map((a) => { const e = ending(w, a); return [a.name, Math.round(e.worth), e.how] }), usd: +usd.toFixed(4), missed }))
