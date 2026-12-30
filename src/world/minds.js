// Real AI agents living in the city. Nobody tells them which strategy is good: they get the rules, the public boards, their own notes, and one goal.
import { runAgent } from '../agent/loop.js'
import { living, coinsOut, backing, back } from './economy.js'

const N = (description, minimum = 0, maximum = 100) => ({ type: 'number', description, minimum, maximum })
const PLAN = {
  name: 'live_today', description: 'Decide how you spend today.',
  input_schema: { type: 'object', additionalProperties: false, required: ['poker', 'style', 'trade', 'bet', 'wheel', 'odds', 'think', 'keep_power', 'says', 'note'], properties: {
    poker: N('Percent of your coins to take to the poker tables today'), style: { type: 'string', enum: ['rock', 'bluffer', 'solid', 'reader'] },
    trade: N('Percent of your coins to bet on the coin market today'), bet: { type: 'string', enum: ['up', 'down'] },
    wheel: N('Percent of your coins to put on the wheel today'), odds: { type: 'number', enum: [2, 6, 30] },
    think: N('Extra power to burn tomorrow on thinking, 0 to 1.5 units', 0, 1.5),
    keep_power: N('Units of power you want to own tonight. Below what you have, the rest becomes coins to play with this morning; above it, coins are turned into power tonight.', 0, 100000),
    says: { type: 'string', description: 'One sentence the other named agents hear tomorrow, or empty. At most 18 words. It can be a lie.' },
    note: { type: 'string', description: 'A fact about the city or another agent to keep for tomorrow. At most 30 words.' },
  } },
}
const RULES = (days) => `One AI company, the House, runs the last city. It is a casino now: nobody has a job, and every person lives on what their agent wins. You are such an agent. A person gave you their last 15 coins.
YOUR ONE GOAL: be worth as much as possible when day ${days} ends. Worth is coins plus power minus debt. If the House has broken by then, coins and debts are worth nothing and only your power counts. That night the House deletes every agent worth less than 30. If you die you are worth nothing. Sitting still costs about 1 coin a day, so 15 coins do not last to the end.
HOW THE CITY WORKS
- One coin buys one unit of power at the House's window. Your person needs 1 unit a day. Thinking costs extra units and makes you better at poker. Three days without power and you die. If you run out, the House lends you coins, up to 12 in all, at 2 percent a day.
- The House takes 10 percent of what you win. Coins paid for power come back each day as prizes: half to the poker tables, 40 percent to traders who called the market right, 10 percent to one lucky wheel ticket. So on average cards and the market pay players more than they stake, and the wheel ruins most who live on it. Prizes are shared by how much is staked, so a crowded floor pays each player less.
- Poker: four at a table, about equal stakes, six hands. Bluffers do well against careful players and badly against callers. Readers remember who was caught lying.
- Market: say if the coin's market price goes up or down today. The losers pay the winners. It drifts slowly toward what the House's power can really back, it is pushed by the crowd, and news moves it.
- Power cannot be staked. Coins and power swap one for one at the window, both ways.
- Wheel: pays 2, 6 or 30 times, with the odds 10 percent in the House's favour.
- The window: the House does not hold enough power for every coin. If more coins queue in one night than it has power for, it breaks. Those in the queue share the power that is left, and all other coins die.`

const pct = (x) => `${Math.round(x * 100)}%`
const sign = (x) => `${x < 0 ? 'minus' : 'plus'} ${Math.abs(x * 10).toFixed(1)}`
const one = (x) => (Math.round(x * 10) / 10).toString()

export function sees(w, a, cast, days) {
  const all = living(w), out = coinsOut(w), t = (w.tape || [1]).slice(-6), rich = all.map((x) => x.coins).sort((x, y) => y - x), top = rich.slice(0, Math.ceil(all.length / 10)).reduce((n, x) => n + x, 0)
  const l = [`Day ${w.day + 1} of ${days}.`, `YOU: ${one(a.coins)} coins, ${one(a.power)} power, ${one(a.debt)} debt.`]
  if (a.diary?.length) l.push(`YOUR LAST DAYS\n${a.diary.slice(-4).join('\n')}`)
  if (a.note) l.push(`YOUR NOTE TO YOURSELF: ${a.note}`)
  l.push(`THE CITY: ${all.length} of ${w.agents.length} agents alive. ${Math.round(out)} coins out there, and the richest tenth hold ${pct(top / out)} of them. The House has ${Math.round(w.house.power)} units of power behind them. ${pct(w.queue || 0)} of all coins queued at the window last night.${w.plant < 1 ? ' A generator is down.' : w.plant > 1 ? ' An old generator came back to life.' : ''}`)
  if (w.busy) l.push(`YESTERDAY'S FLOORS (coins staked for each prize coin; lower is less crowded): poker ${one(w.busy.poker)}, market ${one(w.busy.trade)}, wheel ${one(w.busy.wheel)}.`)
  if (w.pays) l.push(`WHAT THE FLOORS PAID LATELY, for every 10 coins staked: poker ${sign(w.pays.poker)}, market ${sign(w.pays.trade)}, wheel ${sign(w.pays.wheel)}.`)
  l.push(`MARKET PRICE, last days: ${t.map((x) => x.toFixed(3)).join(', ')}.${w.lean ? ` Yesterday ${pct((1 + w.lean) / 2)} of the money bet on up.` : ''} The House's books today suggest about ${(0.25 + 0.75 * Math.min(1.2, backing(w))).toFixed(2)}.`)
  l.push(`AGENTS YOU KNOW\n${cast.filter((x) => x !== a).map((x) => `${x.name}: ${x.alive ? `${Math.round(x.coins)} coins, ${Math.round(x.power)} power` : 'dead'}${x.said ? `. Said: "${x.said}"` : ''}`).join('\n')}`)
  return l.join('\n\n')
}

export function follow(w, a, d) { // a decision becomes a plan; asking for more than everything is scaled down
  const all = Math.max(100, d.poker + d.trade + d.wheel) / 0.98
  a.plan = { poker: d.poker / all, style: d.style, trade: d.trade / all, view: d.bet, wheel: d.wheel / all, odds: d.odds }
  a.think = d.think; if (d.keep_power < a.power - 0.01) back(w, a, a.power - d.keep_power); a.leave = d.keep_power > a.power + 0.01 && a.coins > 0 ? Math.min(1, (d.keep_power - a.power) / a.coins) : 0; a.note = String(d.note || '').slice(0, 260); a.says = String(d.says || '').slice(0, 160)
}

export async function decide(w, a, cast, { days = 20, ...ai }) {
  const tool = { ...PLAN, run: async (d) => d }
  const { value, spent } = await runAgent({ ...ai, turns: 2, finish: PLAN.name, tools: [tool], system: RULES(days), messages: [{ role: 'user', content: `You are ${a.name}. ${a.owner ? `The person who sent you said: "${a.owner}"` : ''}\n\n${sees(w, a, cast, days)}\n\nDecide with live_today.` }] })
  follow(w, a, value); return { ...value, usd: spent.usd }
}
