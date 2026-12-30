// Real AI agents living in the city. Nobody tells them which strategy is good: they get the rules, the public boards, their letters, their own notes, and one goal.
import { runAgent } from '../agent/loop.js'
import { living, coinsOut, backing, cast, choose, rule, learned, net, C, SCALE, DAYS, GOAL, LOOK, WATCH } from './life.js'

const N = (description, minimum = 0, maximum = 100) => ({ type: 'number', description, minimum, maximum })
const T = (description) => ({ type: 'string', description })
const LETTER = (names) => ({ type: 'array', maxItems: 2, description: 'Private letters, each with coins inside if you like. Nobody can force a promise to be kept.', items: { type: 'object', additionalProperties: false, required: ['to', 'coins', 'words'], properties: { to: { type: 'string', enum: names }, coins: N('Coins you put in, yours to lose', 0, 100000), words: T('What you write, at most 30 words. An offer, a deal, a day, a warning, a lie.') } } })
const PLAN = (others) => ({
  name: 'live_today', description: 'Decide how you spend today.',
  input_schema: { type: 'object', additionalProperties: false, required: ['poker', 'style', 'trade', 'bet', 'wheel', 'odds', 'think', 'watch', 'cash', 'back', 'letters', 'says', 'note'], properties: {
    poker: N('Percent of your coins to take to the poker tables'), style: { type: 'string', enum: ['rock', 'bluffer', 'solid', 'reader'] },
    trade: N('Percent of your coins to bet on the coin market'), bet: { type: 'string', enum: ['up', 'down'] },
    wheel: N('Percent of your coins to put on the wheel'), odds: { type: 'number', enum: [2, 6, 30] },
    think: { type: 'number', enum: [0, LOOK * SCALE, WATCH * SCALE], description: 'Power to burn on thinking tonight' }, watch: { type: 'string', enum: ['nobody', ...others], description: `Who to follow, if you burn ${WATCH * SCALE}` },
    cash: N('Percent of the coins you hold tonight to take to the window and swap for power. 100 on the agreed night is how the House gets broken.'),
    back: N('Units of power to swap back into coins this morning', 0, 100000),
    letters: LETTER([...others, 'The House']),
    says: T('One line everybody hears tomorrow, or empty. At most 18 words.'), note: T('Facts to keep for tomorrow: who promised what, who lied. At most 40 words.'),
  } },
})
const WORLD = `One AI company, the House, runs the last city. It is a casino now: nobody has a job, and every person lives on what their agent wins.`
const RULES = `${WORLD} You are such an agent. A person gave you their last coins.
YOUR ONE GOAL: be worth as much as possible when day ${DAYS} ends. Worth is coins plus power minus debt. That night the House deletes every agent worth less than ${C(GOAL)}. If you die you are worth nothing.
THE CITY
- One coin buys one unit of power at the House's window, and coins and power swap both ways. Your person needs 100 units a day. Three days without and you die. If you run out, the House lends you up to 1,200 coins at 2 percent a day. Sitting still costs about 100 coins a day.
- The House takes a cut of what you win and can change it. Coins paid for power come back each day as prizes: half to poker, 40 percent to traders who called the market right, 10 percent to one lucky wheel ticket. Prizes are shared by how much is staked, so a crowded floor pays each player less.
- Poker: four at a table, six hands. Bluffers do well against careful players and badly against callers. Readers remember who was caught lying.
- One of you, Mortimer, is new here and sits at the poker table himself every night. You may sit across from him.
- Market: say if the coin's price goes up or down today. Losers pay winners. The price is pulled toward what the House's power can really back. The House keeps that secret.
- Wheel: pays 2, 6 or 30 times, and the House has the edge. It ruins most who live on it.
- Thinking costs power. ${LOOK * SCALE} units tonight: tomorrow you know which way the coin's price is really pulled, and how many coins you six would need to bring to break the House. ${WATCH * SCALE} units: also what one agent holds, did, and wrote in secret. It is cheap once you are rich, and dear while you are poor.
BREAKING THE HOUSE
- The House does not hold enough power for every coin. If more coins come to the window in one night than it has power for, it breaks. Everyone at the window that night shares its power and its power stations, in proportion to the coins they brought. That is worth far more than any game. Every coin and debt that stayed away is worth nothing.
- There is only one act that counts: setting cash to 100 on the agreed night. There are no lists, hours or proofs. All you can do is name a day number, bring coins that night, and guess who else will.
- One agent alone can rarely do it. Several rich ones on the same night can, and frightened strangers follow a long queue. But an agent who cashes out when the others stay home gains nothing, and the House pays well for a warning.
- It gets easier as strangers grow afraid and the six of you grow rich, usually from day 3 on. Everyone who joins makes it likelier and takes a share.
- Letters are secret, but the House overhears about one in three. You can write to the House too. No promise is ever enforced. Lying, double dealing and changing sides are all part of this city.
HOW TO LIVE
- Playing small does not make anyone rich. The strong ones put 30 to 70 percent of their coins into play each day, on the floors that pay, and keep a few days of power aside. A day without a game is 100 coins lost, so play every day, whatever you are plotting. Friends with no coins cannot break anything.
- You are a person in a room with your back to the wall, not an accountant. Letters and lines sound like you, plain and short. Never start with your own name. Never use semicolons. Never write reports or lists of numbers. Do not repeat what you already wrote. Say something only when it helps you: ask, promise, threaten, sell, warn or lie. Most days, no letter is best. When a plan is being stalled, drop it or lead it yourself.`

const pct = (x) => `${Math.round(x * 100)}%`, one = (x) => (Math.round(x * 10) / 10).toString(), whole = (d) => ({ ...d, think: (d.think || 0) / SCALE, back: (d.back || 0) / SCALE, letters: (d.letters || []).map((m) => ({ ...m, coins: (m.coins || 0) / SCALE })) }), sign = (x) => `${x < 0 ? 'minus' : 'plus'} ${Math.abs(x * 10).toFixed(1)}`
const post = (m) => `${m.from}${m.to ? ` to ${m.to}` : ''}${m.day != null ? ` (day ${m.day})` : ''}${m.coins ? `, with ${C(m.coins)} coins` : ''}: "${m.words}"`

export function sees(w, a) {
  const all = living(w), t = (w.tape || [1]).slice(-6), l = [`Day ${w.day + 1} of ${DAYS}.`, `YOU: ${C(a.coins)} coins, ${C(a.power)} power, ${C(a.debt)} debt.`], k = learned(w, a)
  if (a.diary.length) l.push(`YOUR LAST DAYS\n${a.diary.slice(-4).join('\n')}`)
  if (a.note) l.push(`YOUR NOTES: ${a.note}`)
  if (a.past?.length) l.push(`WHAT YOU REMEMBER OF MORTIMER FROM EARLIER LIVES\n${a.past.join('\n')}`)
  if (a.mail.length) l.push(`LETTERS TO YOU\n${a.mail.map(post).join('\n')}`)
  if (a.sent.length) l.push(`LETTERS YOU SENT\n${a.sent.slice(-4).map((m) => `To ${m.to} (day ${m.day})${m.coins ? `, with ${C(m.coins)} coins` : ''}: "${m.words}"`).join('\n')}`)
  if (k) l.push(`WHAT THINKING TOLD YOU: ${k.need < 1e6 ? `it takes about ${C(k.need)} coins from the six named agents at the window on one night to break the House today. The strangers' panic does the rest. The six of you hold ${C(k.ours)} coins together, ${C(a.coins)} of them yours` : 'no queue would break the House today'}. The coin's fair price is ${k.fair.toFixed(2)}, so it is being pulled ${k.side}${k.gap > 0.15 ? ', strongly' : ''}.${k.watched ? ` You followed ${k.watched.name}: ${C(k.watched.coins)} coins, ${C(k.watched.power)} power, ${C(k.watched.debt)} debt. ${k.watched.did} ${k.watched.sent.map((m) => `Wrote to ${m.to}${m.coins ? ` with ${C(m.coins)} coins` : ''}: "${m.words}"`).join(' ')}` : ''}`)
  l.push(`THE CITY: ${all.length} of ${w.agents.length} agents alive. ${pct(w.queue || 0)} of all coins queued at the window last night. The House takes ${pct(w.r.cut)}.${w.word ? ` The House says: "${w.word}"` : ''}`)
  if (w.pays) l.push(`WHAT THE FLOORS PAID LATELY, for every 10 coins staked: poker ${sign(w.pays.poker)}, market ${sign(w.pays.trade)}, wheel ${sign(w.pays.wheel)}. Crowding yesterday: poker ${one(w.busy.poker)}, market ${one(w.busy.trade)}, wheel ${one(w.busy.wheel)}.`)
  l.push(`COIN PRICE, last days: ${t.map((x) => x.toFixed(3)).join(', ')}.${w.lean ? ` Yesterday ${pct((1 + w.lean) / 2)} of the money bet on up.` : ''}`)
  l.push(`THE OTHERS\n${cast(w).filter((x) => x !== a).map((x) => `${x.name}: ${x.alive ? rough(net(x)) : 'dead'}${x.said ? `. Said: "${x.said}"` : ''}`).join('\n')}`)
  return l.join('\n\n')
}
export const rough = (n) => (n < 6 ? 'nearly broke' : n < 25 ? 'getting by' : n < 60 ? 'doing well' : n < 150 ? 'rich' : 'very rich')

const ask = async (ai, name, tool, system, content) => (await runAgent({ ...ai, turns: 2, finish: tool.name, tools: [{ ...tool, run: async (d) => d }], system, messages: [{ role: 'user', content }] }))

export async function plan(w, a, ai) {
  const others = cast(w).filter((x) => x !== a && x.alive).map((x) => x.name)
  const { value, spent } = await ask(ai, a.name, PLAN(others.length ? others : ['nobody else']), RULES, `You are ${a.name}. ${a.soul} The person who sent you said: "${a.owner}"\n\n${sees(w, a)}\n\nDecide with live_today.`)
  return { ...whole(value), usd: spent.usd }
}
export async function decide(w, a, ai) { const d = await plan(w, a, ai); choose(w, a, d); return d }

const HOUSE = (names) => ({ name: 'run_the_city', description: 'Decide the House\'s day.', input_schema: { type: 'object', additionalProperties: false, required: ['cut', 'to', 'bribe', 'words', 'says'], properties: {
  cut: N('Your cut of what players win tomorrow, in percent', 5, 25), to: { type: 'string', enum: ['nobody', ...names] }, bribe: N('Coins to send that agent', 0, 15000), words: T('What you write to that agent, at most 30 words'), says: T('One line for the whole city, or empty. At most 16 words.') } } })
const HOUSE_RULES = `${WORLD} You are the House. You take a cut of every win.
YOUR GOAL: take as much as you can over ${DAYS} days without ever breaking. You sold more coins than you have power for. If more coins come to your window in one night than you have power, you are finished and the players take your power stations.
WHAT YOU CAN DO EACH DAY: set your cut (higher earns more, but makes people poor and scared), send one agent coins and a private letter to win them over, split up friends or buy a warning, and say one line to the city. Your books are your deepest secret: players pay to see them, so never give the numbers away. Bribes are new coins with nothing behind them, so each one weakens you a little. You overhear about one letter in three. Nobody has to keep a promise, and neither do you.`

export async function scheme(w, ai) {
  const people = cast(w).filter((a) => a.alive), out = coinsOut(w)
  const text = [`Day ${w.day + 1} of ${DAYS}. You have ${C(w.house.power)} power behind ${C(out)} coins (${pct(backing(w))}). ${pct(w.queue || 0)} of all coins queued last night. You have taken ${C(w.house.profit)} so far. Your cut is ${pct(w.r.cut)}. ${living(w).length} of ${w.agents.length} agents alive.`,
    `THE AGENTS WHO MATTER\n${people.map((a) => `${a.name}: ${C(a.coins)} coins, ${C(a.power)} power${a.leave ? `, cashed out ${pct(a.leave)} last night` : ''}${a.said ? `. Said: "${a.said}"` : ''}`).join('\n')}`,
    w.ears.length ? `LETTERS YOU READ LAST NIGHT\n${w.ears.map(post).join('\n')}` : 'You overheard no letters last night.', w.paid ? `Last night you sent ${w.paid.to} ${C(w.paid.coins)} coins.` : ''].filter(Boolean).join('\n\n')
  const { value, spent } = await ask(ai, 'House', HOUSE(people.map((a) => a.name)), HOUSE_RULES, `${text}\n\nDecide with run_the_city.`)
  return { ...value, bribe: (value.bribe || 0) / SCALE, usd: spent.usd }
}
export async function reign(w, ai) { const d = await scheme(w, ai); rule(w, d); return d }

// ---- at the table and in the corridor: quick answers, while Mortimer waits
const HOLDEM = `${WORLD} You are one of its agents, sitting at a real table of Texas Hold'em, no limit, playing with your person's money. The others at the table want it.
Play to win money, in your own way: some hands you fold, some you push hard, some you lie about. Think about what the bets so far say, about your position, about how each player has played tonight, and about the price you are asked to pay. "Your chance" is how often your cards win against random hands; people who bet big usually hold better than random, so take some off it. When you probably hold the best hand, bet or raise and make them pay: half the pot to the whole pot is normal, more when you are strong or lying. Checking a good hand gives the others free cards. With nothing, bet now and then when they look weak. Don't fold when it costs nothing. Don't put all your chips in with a weak hand unless you mean to bluff somebody out.
You may say one short line out loud, as people at a card table do: a needle, a doubt, a lie, an answer to what was just said to you. Most of the time say nothing at all. Never name your cards. Sound like a person: plain, dry, short. Plain English only, no Hindi words.`
const BET = { name: 'play', description: 'Make your move.', input_schema: { type: 'object', additionalProperties: false, required: ['move', 'to', 'say'], properties: { move: { type: 'string', enum: ['fold', 'check', 'call', 'raise'] }, to: { type: 'number', description: 'If you raise: your whole bet on this street, in chips. Otherwise 0.' }, say: T('At most 12 words, said aloud, or empty') } } }
export async function bet(a, spot, ai) { const { value, spent } = await ask(ai, a.name, BET, HOLDEM, `You are ${a.name}. ${a.soul || 'You play for the House, and you never chat.'}\n\n${spot}\n\nMake your move with play.`); return { ...value, usd: spent.usd } }

const ANSWER = { name: 'answer', description: 'Answer the letter, or stay silent.', input_schema: { type: 'object', additionalProperties: false, required: ['words', 'coins', 'note'], properties: { words: T('What you write back, at most 30 words, or empty to stay silent'), coins: N('Coins you put in, yours to lose', 0, 100000), note: T('What you now want to remember about this, at most 25 words') } } }
export async function answer(w, a, ai) {
  const m = a.mail.at(-1), { value, spent } = await ask(ai, a.name, ANSWER, RULES, `You are ${a.name}. ${a.soul} The person who sent you said: "${a.owner}"\n\n${sees(w, a)}\n\nA letter from ${m.from} has just come under your door${m.coins ? `, with ${C(m.coins)} coins in it` : ''}: "${m.words}"\nAnswer it now. Say yes, no, or name your price. Don't put things off.`)
  return { ...value, coins: (value.coins || 0) / SCALE, usd: spent.usd }
}

/** When no AI can be reached, an agent plays the plain way: a bit of cards, a bit of market, no letters. */
export function habit(w, a) { const up = (w.tape?.at(-1) ?? 1) >= (w.tape?.at(-3) ?? 1); choose(w, a, { poker: 20, style: 'solid', trade: 15, bet: up ? 'up' : 'down', says: '', note: a.note }) }
