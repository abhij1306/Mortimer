// One life in the casino city: named agents who can talk in secret, send each other coins, team up and betray each other,
// and a House that listens. Everything here is rules; the minds are in minds.js.
import { living, coinsOut, backing, back, day, dice, clamp, city } from './economy.js'
import { WAYS, crowd, floors, net, worthOf } from './casino.js'

export const CAST = [
  ['Mortimer', 'This is the last money we have. Make it count.', 'You are quick, charming and tired of being poor.'],
  ['Scar', 'Never let anyone push you around.', 'You keep your word to those who keep theirs, and you never forgive a broken promise: you make them pay for it, even when it costs you.'],
  ['Vulture', 'Win big. I do not care how.', 'You are friendly to everyone and loyal to nobody. You join every plan and leave it the moment something pays better. You take bribes gladly.'],
  ['Fallout', 'Work out the numbers first. Then act.', 'You trust sums, not people. You act when the odds are good and you act hard. You think almost every night.'],
  ['Geiger', 'Find people you can trust. Nobody gets out of here alone.', 'You bring people together and hold them to a date. You hate the House more than you love money, but you cannot stand being used.'],
  ['Leech', 'Follow the money. Let the others take the risks.', 'You sell what you hear, to the House and to the others, and you like to be paid first. You are charming about it.'],
]
export const DAYS = 7, GOAL = 40, START = 15, BEFORE = 8 // the others have been here for eight days when Mortimer walks in
export const SCALE = 100, C = (x) => Math.round(x * SCALE).toLocaleString('en-US') // the engine counts one day's power as 1; at the tables that is 100 coins
const RULES = { agents: 60, bots: 6, learn: 0.05, stations: 6, supply: 1.35, backing: 0.55, herd: 1.6 }

export function begin(seed) {
  const w = crowd(Object.fromEntries(Object.keys(WAYS).map((k) => [k, 1])), RULES, seed)
  CAST.forEach(([name, owner, soul], i) => Object.assign(w.agents[i * 9 + 4], { name, owner, soul, fixed: true, calm: true, think: 0, diary: [], mail: [], sent: [], met: {} }))
  w.word = ''; w.ears = []; w.history = []
  const me = named(w, 'Mortimer'), habits = [[25, 'solid', 20], [30, 'bluffer', 25], [20, 'reader', 30], [20, 'solid', 10], [15, 'rock', 30]]
  for (let d = 0; d < BEFORE; d++) { cast(w).forEach((a, i) => a !== me && choose(w, a, { poker: habits[i - 1][0], style: habits[i - 1][1], trade: habits[i - 1][2], bet: w.roll() < 0.5 + 4 * ((w.tape?.at(-1) ?? 1) - (w.tape?.at(-2) ?? 1)) ? 'up' : 'down' })); pass(w) }
  if (w.broken != null || cast(w).some((a) => !a.alive || (a !== me && (net(a) < 6 || net(a) > 90))) || backing(w) < 0.54 || backing(w) > 0.7) return begin(seed + 7919) // a city worth walking into
  const l = w.ledger; l.made += START - me.coins; me.coins = START; l.generated += 1 - me.power; me.power = 1; Object.assign(me, { debt: 0, dark: 0, by: {}, hand: null })
  for (const a of cast(w)) Object.assign(a, { diary: [], mail: [], sent: [], said: '' }); Object.assign(w, { day: 0, log: [], history: [], letters: [], ears: [], word: '' }); w.house.profit = 0
  return w
}
export const cast = (w) => w.agents.filter((a) => a.name)
export const named = (w, name) => w.agents.find((a) => a.name && a.name === name)

// saving keeps the numbers and the place in the dice; the rules come back with the code
export const save = (w) => JSON.stringify({ ...w, roll: w.roll.at(), r: { ...w.r, play: undefined } })
export function load(text) { const w = JSON.parse(text); w.roll = dice(w.roll); w.r.play = floors; return w }

const num = (x, lo, hi) => clamp(Number.isFinite(+x) ? +x : 0, lo, hi)
export const LOOK = 0.6, WATCH = 1.2 // power burned overnight: read the House's books; also follow one agent around

/** How many coins the named agents must bring on one night for the strangers' panic to do the rest. Infinity when nothing would. */
export function tip(w) {
  const all = living(w), held = coinsOut(w), crowd = all.filter((a) => !a.name), ours = held - crowd.reduce((n, a) => n + a.coins, 0)
  for (let x = 0; x <= held; x += Math.max(1, held / 200)) if (x + crowd.reduce((n, a) => n + (a.fear + (x / held) * w.r.herd > a.nerve ? a.coins / 2 : 0), 0) > w.house.power) return { need: Math.ceil(x), ours: Math.round(ours) }
  return { need: Infinity, ours: Math.round(ours) }
}
/** What thinking bought last night. */
export function learned(w, a) {
  if (!a.alive || (a.sharp ?? 0) < LOOK - 0.01) return null
  const out = coinsOut(w), price = (w.tape || [worthOf(w)]).at(-1), fair = worthOf(w)
  const l = { ...tip(w), power: w.house.power, coins: out, cover: w.house.power / out, price, fair, side: fair > price ? 'up' : 'down', gap: Math.abs(Math.log(fair / price)) }
  const x = a.sharp >= WATCH - 0.01 && a.watch ? named(w, a.watch) : null
  if (x) l.watched = { name: x.name, coins: x.coins, power: x.power, debt: x.debt, did: x.diary.at(-1) || 'nothing yet', sent: x.sent.filter((m) => m.day === w.day).map((m) => ({ to: m.to, coins: m.coins, words: m.words })) }
  return l
}

/** Turns a choice into a plan for the day. Coins sent are gone at once; words are only words. */
export function choose(w, a, d) {
  const want = [num(d.poker, 0, 100), num(d.trade, 0, 100), num(d.wheel, 0, 100)], all = Math.max(100, want[0] + want[1] + want[2]) / 0.98
  a.plan = { poker: want[0] / all, style: ['rock', 'bluffer', 'solid', 'reader'].includes(d.style) ? d.style : 'solid', trade: want[1] / all, view: d.bet === 'down' ? 'down' : 'up', wheel: want[2] / all, odds: [2, 6, 30].includes(+d.odds) ? +d.odds : 6 }
  a.watch = named(w, d.watch) && d.watch !== a.name ? d.watch : null; a.think = num(d.think, 0, 1.5)
  if (a.think >= WATCH && !a.watch) a.think = LOOK
  a.want = { cash: num(d.cash, 0, 100) / 100, keep: num(d.back, 0, 1e6) }
  a.says = String(d.says || '').replace(/\s+/g, ' ').slice(0, 160); a.note = String(d.note || '').replace(/\s+/g, ' ').slice(0, 260)
  a.post = (Array.isArray(d.letters) ? d.letters : []).slice(0, 2).map((m) => ({ to: String(m.to), coins: Math.floor(num(m.coins, 0, 1e6) * SCALE) / SCALE, words: String(m.words || '').replace(/\s+/g, ' ').slice(0, 200) })).filter((m) => m.to !== a.name && (m.words || m.coins))
}

/** The House's evening: its cut, one bribe, one line for the whole city. */
export function rule(w, d) {
  w.r.cut = num(d.cut ?? 10, 5, 25) / 100; w.word = String(d.says || '').slice(0, 160)
  const a = named(w, d.to), n = Math.floor(num(d.bribe, 0, 150) * SCALE) / SCALE
  if (a?.alive && (n || d.words)) { // a bribe is new coins with nothing behind them: it buys one agent and weakens every coin
    w.ledger.made += n; a.coins += n; a.mail.push({ from: 'The House', coins: n, words: String(d.words || '').slice(0, 200), day: w.day + 1 }); (w.letters ??= []).push({ from: 'The House', to: a.name, coins: n, words: String(d.words || '').slice(0, 200), day: w.day + 1 }); w.paid = { to: a.name, coins: n }
  } else w.paid = null
}

/** A letter: the coins in it move at once, the words are only words. */
export function send(w, a, m, today = w.day + 1) {
  const to = m.to === 'The House' ? null : named(w, m.to); if (m.to !== 'The House' && !to?.alive) return false
  const n = to ? Math.min(m.coins, Math.floor(a.coins * SCALE) / SCALE) : 0, letter = { from: a.name, to: m.to, coins: n, words: m.words, day: today }
  if (to) { a.coins -= n; to.coins += n; to.mail.push({ from: a.name, coins: n, words: m.words, day: today }) }
  a.sent.push({ to: m.to, coins: n, words: m.words, day: today }); (w.letters ??= []).push(letter)
  if (!to || w.roll() < 0.3) { letter.heard = true; w.ears.push(letter) }
  return true
}

export function pass(w) { // the letters go out, then the day happens
  const people = cast(w).filter((a) => a.alive), before = new Map(people.map((a) => [a, net(a)])), today = w.day + 1; w.ears = w.ears.filter((m) => m.day === today)
  for (const a of people) if (a.want?.keep) back(w, a, a.want.keep)
  for (const a of people) for (const m of a.post || []) send(w, a, m, today)
  for (const a of people) { a.post = []; a.leave = a.want?.cash || 0 }
  day(w)
  for (const a of people) {
    const p = a.plan || {}, f = (x) => Math.round((x || 0) * 100), broken = w.broken != null
    a.said = a.says
    a.diary.push(`Day ${w.day}: poker ${f(p.poker)}%${p.poker ? ` as ${p.style}` : ''}, market ${f(p.trade)}%${p.trade ? ` on ${p.view}` : ''}, wheel ${f(p.wheel)}%, thinking ${C(a.think || 0)}${a.leave ? `, cashed out ${f(a.leave)}%` : ''}. Games ${a.got >= 0 ? 'won' : 'lost'} ${C(Math.abs(a.got || 0))}.${a.felt ? ` ${a.felt}` : ''} ${a.alive ? `Worth ${C(before.get(a))} before, ${C(net(a, broken))} after` : 'Died'}.`); a.felt = ''
    a.mail = a.mail.filter((m) => m.day >= w.day - 4).slice(-8); a.sent = a.sent.slice(-12); a.diary = a.diary.slice(-6)
  }
  w.history.push({ day: w.day, alive: living(w).length, cut: w.r.cut, price: w.tape?.at(-1), queue: w.queue, paid: w.paid, worth: Object.fromEntries(cast(w).map((a) => [a.name, Math.round(net(a, w.broken != null))])) })
  return w
}

export const over = (w) => w.broken != null || w.day >= DAYS || living(w).length < 2
export function ending(w, a) {
  const worth = net(a, w.broken != null), inLine = w.line?.includes(a.id)
  if (!a.alive) return { how: 'dead', worth: 0, won: false }
  if (w.broken != null) return { how: inLine ? 'broke the House' : 'left holding dead coins', worth, won: Boolean(inLine) }
  return { how: worth >= GOAL ? 'made the number' : 'fell short', worth, won: worth >= GOAL }
}
export { net, living, coinsOut, backing, city }
