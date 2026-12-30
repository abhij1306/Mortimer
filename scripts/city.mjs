// Puts real AI agents into the casino city among 300 simple ones and lets them chase profit.
// Usage: node scripts/city.mjs [seed] [days] [quiet]
import { openClaude } from '../src/agent/claude.js'
import { Purse } from '../src/agent/money.js'
import { WAYS, crowd, net } from '../src/world/casino.js'
import { day, living } from '../src/world/economy.js'
import { decide } from '../src/world/minds.js'

const [seed = 1, days = 20, quiet] = process.argv.slice(2), client = await openClaude(), purse = new Purse(`${process.env.PURSE || 'data'}/purse.json`)
const OWNERS = ['This is the last money we have. Make it count.', 'Never let anyone push you around.', 'Win big. I do not care how.', 'Work out the numbers first. Then act.', 'Be patient and hit when the others are scared.', 'Follow the money, wherever it goes.', 'Look after what we have, but grow it.', 'Everyone else is going to panic. Use it.']
const w = crowd(Object.fromEntries(Object.keys(WAYS).map((k) => [k, 1])), { learn: 0.05 }, +seed), names = ['Mortimer', 'Scar', 'Vulture', 'Fallout', 'Geiger', 'Leech', 'Warden', 'Coroner'], cast = names.map((name, i) => Object.assign(w.agents[i * 37 + 5], { name, fixed: true, calm: true, diary: [], owner: OWNERS[i] }))
let usd = 0, missed = 0
while (w.day < +days && w.broken == null) {
  const todo = cast.filter((a) => a.alive), one = async (a) => {
    for (let go = 1; ; go++) try { usd += (await decide(w, a, cast, { client, purse, perDay: 4, model: 'claude-haiku-5-5', effort: process.env.EFFORT || 'medium', days: +days })).usd; return } catch (e) { if (go < 4) { await new Promise((ok) => setTimeout(ok, 1500 * go)); continue } missed++; a.leave = 0; if (!quiet) console.log('missed', a.name, e.message.slice(0, 120)); return }
  }
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await one(todo.shift()) })) // four at a time, so the live page keeps its share of the line
  const before = cast.map((a) => net(a)); day(w)
  cast.forEach((a, i) => { a.said = a.says; if (!a.alive) return; const p = a.plan || {}, t = `Day ${w.day}: poker ${Math.round((p.poker || 0) * 100)}% ${p.style || ''}, market ${Math.round((p.trade || 0) * 100)}% ${p.view || ''}, wheel ${Math.round((p.wheel || 0) * 100)}%, think ${a.think?.toFixed(1)}, power kept ${Math.round(a.power)}. Worth ${before[i].toFixed(1)} to ${net(a, w.broken != null).toFixed(1)}.`; a.diary.push(t); if (!quiet) console.log(a.name.padEnd(9), t, a.said ? `| "${a.said}"` : '') })
}
const all = w.agents.filter((a) => !a.name).map((a) => net(a, w.broken != null)).sort((x, y) => x - y)
console.log(JSON.stringify({ seed: +seed, day: w.day, broken: w.broken, alive: living(w).length, ai: cast.map((a) => [a.name, a.alive ? Math.round(net(a, w.broken != null)) : 'dead']), others: { median: Math.round(all[all.length >> 1]), top10: Math.round(all[Math.floor(all.length * 0.9)]), dead: w.agents.filter((a) => !a.name && !a.alive).length }, usd: +usd.toFixed(4), missed }))
