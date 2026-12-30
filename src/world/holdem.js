// A real hand of Texas Hold'em, one decision at a time. Money is in whole chips, so nothing is ever lost to rounding.
// The table knows the rules and nothing else: who decides, and how, is somebody else's business.
import { rank, guess } from './poker.js'

const KIND = ['high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']
const FACE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'], many = (v) => (FACE[v] === 'six' ? 'sixes' : `${FACE[v]}s`)
/** What a hand is called at the table. */
export function called(cards) {
  if (cards.length < 5) { const [a, b] = cards.map((c) => c >> 2).sort((x, y) => y - x); return a === b ? `a pair of ${many(a)}` : `${FACE[a]} high` }
  const r = rank(cards), kind = Math.floor(r / 371293), rest = r % 371293, n = [Math.floor(rest / 28561), Math.floor(rest / 2197), Math.floor(rest / 169), Math.floor(rest / 13)]
  return kind === 0 ? `${FACE[n[0]]} high` : kind === 1 ? `a pair of ${many(n[1])}` : kind === 2 ? `two pair, ${many(n[2])} and ${many(n[3] % 13)}` : kind === 3 ? `three ${many(n[2])}` : kind === 6 ? `a full house, ${many(n[3])} over ${many(rest % 13)}` : kind === 7 ? `four ${many(n[3])}` : KIND[kind]
}

const live = (h) => h.seats.filter((s) => s.in), next = (h, i, ok) => { for (let k = 1; k <= h.seats.length; k++) { const j = (i + k) % h.seats.length; if (ok(h.seats[j])) return j } return -1 }
const put = (h, s, n) => { n = Math.min(n, s.stack); s.stack -= n; s.bet += n; s.put += n; h.pot += n; if (!s.stack) s.allin = true; return n }

export function deal(players, { btn = 0, sb, bb, extra = 0, cut = 0, most = Infinity, roll }) {
  const deck = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  const seats = players.map((p) => ({ name: p.name, stack: p.stack, had: p.stack, cards: [deck.pop(), deck.pop()], in: true, allin: false, bet: 0, put: 0, acted: false, did: '' }))
  const h = { seats, deck, board: [], street: 0, pot: extra, extra, high: bb, step: bb, sb, bb, btn: btn % seats.length, cut, most, turn: -1, done: false }
  const small = seats.length === 2 ? h.btn : next(h, h.btn, () => true), big = next(h, small, () => true)
  put(h, seats[small], sb); seats[small].did = 'small blind'; put(h, seats[big], bb); seats[big].did = 'big blind'; h.turn = big; go(h); return h
}
/** What the player whose turn it is may do. */
export function legal(h, i = h.turn) {
  const s = h.seats[i], owe = Math.min(h.high - s.bet, s.stack), all = s.bet + s.stack, others = h.seats.some((x) => x !== s && x.in && !x.allin)
  return { owe, check: owe === 0, raise: all > h.high && others, min: Math.min(all, h.high + h.step), max: all }
}
/** `move` is fold, call (also checking) or raise; `to` is the whole bet on this street after raising. */
export function act(h, move, to = 0) {
  const s = h.seats[h.turn], can = legal(h); s.acted = true
  if (move === 'raise' && can.raise) {
    to = Math.round(Math.min(can.max, Math.max(can.min, Number.isFinite(to) ? to : can.min))); const first = h.high === 0; put(h, s, to - s.bet)
    h.step = Math.max(h.step, s.bet - h.high); h.high = s.bet; for (const x of h.seats) if (x !== s) x.acted = false
    s.did = s.allin ? `all in for ${s.bet}` : first ? `bets ${s.bet}` : `raises to ${s.bet}`
  } else if (move === 'fold' && can.owe) { s.in = false; s.did = 'folds' }
  else if (can.owe) { put(h, s, can.owe); s.did = s.allin ? `all in, calls ${can.owe}` : `calls ${can.owe}` } else s.did = 'checks'
  go(h)
}
function go(h) {
  if (live(h).length === 1) return finish(h)
  const j = next(h, h.turn, (s) => s.in && !s.allin && (!s.acted || s.bet < h.high))
  const able = h.seats.filter((s) => s.in && !s.allin)
  if (j >= 0 && !(able.length === 1 && able[0].bet >= h.high)) { h.turn = j; return }
  if (h.street === 3) return finish(h)
  for (const s of h.seats) { s.bet = 0; s.acted = false; if (s.in && !s.allin) s.did = '' }
  h.street++; h.high = 0; h.step = h.bb; h.deck.pop(); for (let k = h.street === 1 ? 3 : 1; k; k--) h.board.push(h.deck.pop())
  if (able.length < 2) { h.ran = true; return go(h) } // nobody left to bet against: the rest of the board is simply dealt
  h.turn = h.btn; go(h)
}
function finish(h) {
  const inn = live(h), puts = h.seats.map((s) => s.put).sort((a, b) => b - a), top = h.seats.find((s) => s.put === puts[0])
  if (puts[0] > puts[1]) { const n = puts[0] - puts[1]; top.stack += n; top.put -= n; h.pot -= n } // chips nobody called go back
  h.done = true; h.turn = -1; h.shown = inn.length > 1; h.rake = h.board.length ? Math.min(h.most, Math.floor(h.pot * h.cut)) : 0; const won = h.seats.map(() => 0), score = h.seats.map((s) => (s.in && h.shown ? rank([...s.cards, ...h.board]) : s.in ? 1 : -1))
  let floor = 0, left = h.pot - h.rake
  const levels = [...new Set(inn.map((s) => s.put))].sort((a, b) => a - b)
  levels.forEach((lv, k) => { // one pot for every size of stack that went all in
    let pot = h.seats.reduce((n, s) => n + Math.max(0, Math.min(s.put, k === levels.length - 1 ? Infinity : lv) - floor), k ? 0 : h.extra); pot = k === levels.length - 1 ? left : Math.min(left, Math.floor(pot * (1 - h.rake / h.pot))); left -= pot; floor = lv
    const able = h.seats.map((s, i) => i).filter((i) => h.seats[i].in && h.seats[i].put >= lv), best = Math.max(...able.map((i) => score[i])), who = able.filter((i) => score[i] === best), each = Math.floor(pot / who.length)
    who.forEach((i, n) => { won[i] += each + (n < pot - each * who.length ? 1 : 0) })
  })
  h.seats.forEach((s, i) => { s.stack += won[i]; s.won = won[i]; if (h.shown && s.in) s.has = called([...s.cards, ...h.board]) })
}

// how each of them plays when there is no time, or no need, to think: what it needs to stay, what it needs to bet, how often it lies
export const HABITS = { Scar: [0.03, 0.1, 0.12], Vulture: [-0.02, 0.05, 0.35], Fallout: [0.04, 0.09, 0.08], Geiger: [0.02, 0.12, 0.05], Leech: [0.0, 0.14, 0.15], House: [0.03, 0.07, 0.12] }
export const chance = (h, i, roll, tries = 160) => guess(h.seats[i].cards, h.board, Math.min(3, live(h).length - 1), tries, roll)
export function instinct(h, i, roll, e = chance(h, i, roll)) {
  const [tight, push, lie] = HABITS[h.seats[i].name] ?? HABITS.House, can = legal(h, i), rivals = Math.min(3, live(h).length - 1), fair = 1 / (rivals + 1), fear = can.owe > h.bb ? 0.06 : 0, pot = h.pot
  const size = (x) => (h.street ? h.high + Math.max(h.step, Math.round((pot + can.owe) * x / 10) * 10) : Math.max(can.min, h.high * 3))
  if (can.raise && e - fear > fair + push + (h.high > h.bb * 6 ? 0.2 : 0) && roll() < 0.75) return { move: 'raise', to: size(0.4 + roll() * 0.4) }
  if (can.raise && h.street && !can.owe && roll() < lie) return { move: 'raise', to: size(0.5) }
  if (can.owe && e - fear < can.owe / (pot + can.owe) + tight) return { move: 'fold' }
  return { move: 'call' }
}
/** Hands nobody needs to think about: rubbish before the flop. */
export const plain = (h, i, e) => h.street === 0 && e < 1 / (Math.min(3, live(h).length - 1) + 1) - 0.01
