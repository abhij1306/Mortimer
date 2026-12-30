// Three ways to make a living in the last city: take it off the others at cards, take it off the market, or beg the wheel.
// The House's prizes (coins people paid for power, less its cut) are split between the three floors, so a crowded floor pays worse.
import { living, clamp, backing, city, day } from './economy.js'
import { hand } from './poker.js'

export const STYLES = {
  rock: { tight: 0.08, push: 0.16, bluff: 0.02 }, bluffer: { tight: 0, push: 0.06, bluff: 0.6 },
  solid: { tight: 0.02, push: 0.07, bluff: 0.12 }, reader: { tight: 0.02, push: 0.07, bluff: 0.12, read: true },
}
// how much of what it holds goes where each day, and how it plays there
export const WAYS = {
  rock: { poker: 0.2, style: 'rock' }, bluffer: { poker: 0.2, style: 'bluffer' }, reader: { poker: 0.2, style: 'reader' },
  trend: { trade: 0.2, view: 'trend' }, value: { trade: 0.2, view: 'value' }, contrary: { trade: 0.2, view: 'contrary' },
  gambler: { wheel: 0.2, odds: 6 }, saver: {},
  spread: { poker: 0.1, style: 'reader', trade: 0.1, view: 'value' }, chaser: { chase: 0.2, style: 'solid', view: 'trend', odds: 6 },
}
export const FLOORS = { hands: 6, share: { poker: 0.5, trade: 0.4, wheel: 0.1 }, lever: 18, push: 0.05, pull: 0.06, noise: 0.03, news: 0.12 }

const cardSeat = (a, style, sharp, stack) => {
  a.shown ??= { n: 8, lies: 2 }
  return { a, style: STYLES[style], sharp, stack, lies: () => a.shown.lies / a.shown.n, saw: (lie) => { a.shown.n++; if (lie) a.shown.lies++ } }
}

function cards(w, players, prize) {
  const { r, roll, house } = w
  const list = players.map((p) => ({ ...p })).filter((p) => p.stake > 0.05)
  for (let i = 0; i < r.bots; i++) list.push({ bot: true, a: ((w.bots ??= [])[i] ??= {}), stake: list.length ? list[Math.floor(roll() * list.length)].stake : 0 })
  if (list.length < 2) { house.coins += prize; return }
  list.sort((x, y) => y.stake * (0.7 + roll() * 0.6) - x.stake * (0.7 + roll() * 0.6))
  const tables = []; for (let i = 0; i < list.length; i += 4) tables.push(list.slice(i, i + 4))
  if (tables.length > 1 && tables.at(-1).length < 2) { const x = tables.pop(); tables.at(-1).push(...x) }
  const all = list.reduce((n, p) => n + p.stake, 0)
  for (const t of tables) {
    const buy = Math.min(...t.map((p) => (p.bot ? Infinity : p.stake)))
    if (!Number.isFinite(buy)) { house.coins += prize * t.reduce((n, p) => n + p.stake, 0) / all; continue }
    const seats = t.map((p) => { const put = p.bot ? Math.min(buy, house.coins) : buy; if (p.bot) house.coins -= put; else p.a.coins -= put; return Object.assign(cardSeat(p.a, p.bot ? 'reader' : p.style, p.bot ? r.botThink : p.a.sharp, put), { bot: p.bot, put }) })
    const sweet = prize * t.reduce((n, p) => n + p.stake, 0) / all / FLOORS.hands
    for (let h = 0; h < FLOORS.hands; h++) {
      const at = h % seats.length, turn = [...seats.slice(at), ...seats.slice(0, at)]
      if (seats.filter((s) => s.stack >= buy / 24).length < 2) { house.coins += sweet; continue }
      const seen = hand(turn, buy / 24, sweet, roll), me = turn.findIndex((s) => s.a.name === 'Mortimer')
      if (me >= 0 && seen.cards) { // the hand that moved most of his money, kept to be shown
        const gain = (seen.best.includes(me) ? seen.pot / seen.best.length : 0) - seen.put[me]
        if (!t.top || Math.abs(gain) > Math.abs(t.top.gain)) { t.top = { gain, pot: seen.pot, board: seen.table, shown: seen.shown, seats: turn.map((s, i) => ({ who: s.bot ? 'House bot' : s.a.name || 'Stranger', cards: seen.cards[i], in: seen.inn[i], won: seen.best.includes(i), lied: seen.lied[i] === true, me: i === me })) }; turn[me].a.hand = t.top }
      }
    }
    for (const s of seats) { const fee = Math.max(0, s.stack - s.put) * r.cut; house.coins += fee; if (s.bot) house.coins += s.stack - fee; else { s.a.coins += s.stack - fee; s.a.got = (s.a.got || 0) + s.stack - fee - s.put } }
  }
}

export const worthOf = (w) => 0.25 + 0.75 * clamp(backing(w), 0, 1.2) // what the promise is really good for

function trade(w, players, prize) {
  const { r, roll, house } = w, tape = (w.tape ??= [worthOf(w), worthOf(w)]), p = tape.at(-1), back = tape[Math.max(0, tape.length - 4)]
  const real = Math.log(worthOf(w) / p); let net = 0, all = 0
  const list = players.filter((x) => x.stake > 0.05)
  for (const x of list) {
    const blur = 0.2 * Math.exp(-2 * x.a.sharp) * (roll() + roll() + roll() - 1.5) * 2 // thinking is how well it can read the House's books
    const see = x.view === 'trend' ? p - back + (roll() - 0.5) * 0.01 : x.view === 'value' ? real + blur : -(w.lean || 0) + (roll() - 0.5) * 0.05
    x.side = x.view === 'up' ? 1 : x.view === 'down' ? -1 : see >= 0 ? 1 : -1; net += x.side * x.stake; all += x.stake
  }
  w.lean = all ? net / all : 0
  const move = FLOORS.push * w.lean * Math.min(1, all / (r.agents * 0.67)) + FLOORS.pull * real + FLOORS.noise * (roll() + roll() + roll() - 1.5) * 2
  tape.push(p * Math.exp(move)); w.move = move
  const won = list.filter((x) => x.side * move > 0), lost = list.filter((x) => x.side * move <= 0), size = Math.min(1, Math.abs(move) * FLOORS.lever)
  const claim = won.reduce((n, x) => n + x.stake, 0) * size, risk = lost.reduce((n, x) => n + x.stake, 0) * size, paid = Math.min(claim, risk)
  for (const x of lost) { const n = risk ? x.stake * size * paid / risk : 0; x.a.coins -= n; x.a.got = (x.a.got || 0) - n }
  for (const x of won) { const n = claim ? x.stake * size / claim : 0, gain = n * paid, fee = gain * r.cut; house.coins += fee; x.a.coins += gain - fee + n * prize; x.a.got = (x.a.got || 0) + gain - fee + n * prize }
  if (!won.length || !claim) house.coins += prize
}

function wheel(w, players, prize) {
  const { r, roll, house } = w, list = players.filter((x) => x.stake > 0.02); let all = 0
  if (!list.length) { house.coins += prize; return }
  for (const x of list) {
    x.a.coins -= x.stake; house.coins += x.stake; all += x.stake; x.a.got = (x.a.got || 0) - x.stake
    if (roll() < (1 - r.cut) / x.odds) { // the House prints what it cannot pay
      const win = x.stake * x.odds, short = Math.max(0, win - house.coins); if (short) { w.ledger.made += short; house.coins += short }
      house.coins -= win; x.a.coins += win; x.a.got += win
    }
  }
  let at = roll() * all; const lucky = list.find((x) => (at -= x.stake) <= 0) || list.at(-1); lucky.a.coins += prize; lucky.a.got += prize
}

export function floors(w, prizes) {
  const seats = { poker: [], trade: [], wheel: [] }, paid = (w.pays ??= { poker: 0, trade: 0, wheel: 0 }), { roll } = w
  if (w.news > 0) w.news--; else { w.plant = 1; if (roll() < FLOORS.news) { w.plant = roll() < 0.6 ? 0.55 : 1.4; w.news = 2 } } // a generator fails, or an old one is found
  for (const a of living(w)) {
    a.got = 0; if (a.name) { a.by = {}; a.hand = null } const s = a.plan || WAYS[a.way]; if (!s) continue
    const put = { poker: s.poker || 0, trade: s.trade || 0, wheel: s.wheel || 0 }
    if (s.chase) put[Object.keys(paid).sort((x, y) => paid[y] - paid[x])[roll() < 0.8 ? 0 : 1]] = s.chase
    for (const f in put) if (put[f]) seats[f].push({ a, stake: a.coins * put[f], style: s.style, view: s.view, odds: s.odds || 6 })
  }
  const before = {}
  for (const f in seats) { const list = seats[f].map((x) => x.a), at = list.reduce((n, a) => n + a.coins, 0), bet = seats[f].reduce((n, x) => n + x.stake, 0)
    const known = list.filter((a) => a.name).map((a) => [a, a.coins])
    ;({ poker: cards, trade, wheel })[f](w, seats[f], prizes * FLOORS.share[f])
    for (const [a, had] of known) (a.by ??= {})[f] = a.coins - had
    ;(w.busy ??= {})[f] = prizes > 0 ? bet / (prizes * FLOORS.share[f]) : 0 // coins chasing each prize coin: posted on every door
    before[f] = bet ? (list.reduce((n, a) => n + a.coins, 0) - at) / bet : 0; paid[f] += (before[f] - paid[f]) * 0.3 }
}

// a city where every agent has a way of life; mix = { way: share }
export function crowd(mix, rules = {}, seed = 1) {
  const w = city({ play: floors, ...rules }, seed), names = Object.keys(mix), all = names.reduce((n, k) => n + mix[k], 0)
  w.agents.forEach((a, i) => { let at = ((i + 0.5) / w.agents.length) * all; a.way = names.find((k) => (at -= mix[k]) <= 0) || names.at(-1); a.first = a.way })
  return w
}
export function live(w, days, each) { for (let d = 0; d < days && w.broken == null && living(w).length > 1; d++) { each?.(w); day(w) } return w }
export const net = (a, broken) => (a.alive ? (broken ? a.power : a.coins + a.power - a.debt) : 0)
