// The rest of the casino, played live: a coin market that never stops moving, a roulette wheel, and blackjack against the House.
import { clamp } from './economy.js'

// ---- the market. One tick a second. News moves what the coin is worth at once; the price needs some seconds to follow, and that gap is the game.
export const LEVER = 10, GAP = 0.004 // every trade starts a little behind: that is the House's price for the seat
const NEWS = [[-1, 'A generator goes dark in the east.'], [1, 'The House brings a spare generator up.'], [-1, 'A crowd is forming at the window.'], [1, 'The line at the window is gone.'], [-1, 'Four agents were deleted for debt.'], [1, 'The House halves its fee on large bets.'], [-1, 'The lights fail on three floors.'], [1, 'Power is back on the lower floors.']]
const TALK = [[-1, 'Rumour: the House is printing coins tonight.'], [1, 'Rumour: somebody big is buying.'], [-1, 'Rumour: the window will not open tomorrow.'], [1, 'Rumour: the House found more fuel.'], [-1, 'Rumour: a big one is about to cash out.']]
export function market(price, real, roll, words = [NEWS, TALK]) {
  const m = { said: words, t: -90, ticks: [price], fair: Math.log(price), real: Math.log(real), drift: 0, next: 5 + Math.floor(roll() * 6), undo: null, news: [], orders: [] }
  while (m.t < 0) tick(m, roll); return m // the market was open before he came in
}
export function tick(m, roll, pace = 1) {
  m.t++; const [NEWS, TALK] = m.said; const p = Math.log(m.ticks.at(-1)), tell = (words, kind) => { m.news.push({ t: m.t, words, kind }); m.news = m.news.slice(-12) }
  if (m.t === m.next) {
    m.next = m.t + 16 + Math.floor(roll() * 16); const loose = roll() < 0.4, [side, words] = (loose ? TALK : NEWS)[Math.floor(roll() * (loose ? TALK : NEWS).length)], size = side * (0.02 + roll() * 0.03)
    tell(words, side > 0 ? 'up' : 'down'); m.fair += size; if (loose && roll() < 0.55) m.undo = { t: m.t + 9 + Math.floor(roll() * 6), size } // half of what people whisper is wrong
  }
  if (m.undo?.t === m.t) { m.fair -= m.undo.size; m.undo = null; tell('That rumour was wrong.', 'dim') }
  for (const o of m.orders.filter((o) => o.t === m.t)) { m.fair += o.side * 0.008; tell(`${o.name} bets ${o.size} on ${o.side > 0 ? 'up' : 'down'}.`, o.side > 0 ? 'up' : 'down') }
  m.fair += (m.real - m.fair) * 0.0015 // underneath it all, the pull of what the House really has
  m.drift = m.drift * 0.55 + (m.fair - p) * 0.12 * pace; m.ticks.push(Math.exp(p + m.drift + (roll() + roll() + roll() - 1.5) * 0.0042)); return m.ticks.at(-1)
}
export const worth = (pos, price) => Math.max(0, pos.stake * (1 + LEVER * pos.side * (price / pos.entry - 1)))

// ---- roulette, one zero
export const RING = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])
const WINS = { red: (n) => RED.has(n), black: (n) => n > 0 && !RED.has(n), odd: (n) => n % 2 === 1, even: (n) => n > 0 && n % 2 === 0, low: (n) => n >= 1 && n <= 18, high: (n) => n >= 19, d1: (n) => n >= 1 && n <= 12, d2: (n) => n >= 13 && n <= 24, d3: (n) => n >= 25 }
/** Reads the chips on the cloth: { red: 50, 17: 10 }. Unknown places are ignored. */
export function bets(cloth, most) {
  const out = {}; for (const [k, x] of Object.entries(cloth && typeof cloth === 'object' ? cloth : {})) { const n = Math.floor(+x), number = /^\d{1,2}$/.test(k) && +k <= 36; if (n > 0 && Number.isFinite(n) && (number || Object.hasOwn(WINS, k))) out[number ? +k : k] = Math.min(n, number ? Math.floor(most / 5) : most) } return out
}
export function spin(cloth, roll) {
  const n = Math.floor(roll() * 37); let back = 0, all = 0
  for (const [k, x] of Object.entries(cloth)) { all += x; if (/^\d/.test(k) ? +k === n : WINS[k](n)) back += x * (/^\d/.test(k) ? 36 : /^d\d$/.test(k) ? 3 : 2) }
  return { n, red: RED.has(n), all, back, gain: back - all }
}

// ---- blackjack. The dealer stands on 17, blackjack pays 3 to 2, you may double on two cards
export function total(cards) { let n = 0, aces = 0; for (const c of cards) { const v = c >> 2; if (v === 12) { aces++; n += 11 } else n += v >= 8 ? 10 : v + 2 } while (n > 21 && aces) { n -= 10; aces-- } return { n, soft: aces > 0 } }
const draw = (roll) => Math.floor(roll() * 52) // eight decks, shuffled after every hand
export function sit(bet, roll) { const j = { bet, me: [draw(roll), draw(roll)], him: [draw(roll), draw(roll)], done: false }; if (total(j.me).n === 21 || total(j.him).n === 21) close(j, roll); return j }
export function hit(j, roll) { j.me.push(draw(roll)); if (total(j.me).n >= 21) close(j, roll) }
export function double(j, roll) { j.bet *= 2; j.twice = true; j.me.push(draw(roll)); close(j, roll) }
export function close(j, roll) {
  const a = total(j.me).n, ace = j.me.length === 2 && a === 21, his = j.him.length === 2 && total(j.him).n === 21
  if (a <= 21 && !ace && !his) while (total(j.him).n < 17) j.him.push(draw(roll))
  const b = total(j.him).n; j.done = true
  j.gain = a > 21 ? -j.bet : ace && !his ? Math.floor(j.bet * 1.5) : his && !ace ? -j.bet : b > 21 || a > b ? j.bet : a < b ? -j.bet : 0
  j.how = a > 21 ? 'You went over' : ace && !his ? 'Blackjack' : his && !ace ? 'The House has blackjack' : b > 21 ? 'The House went over' : a > b ? 'You win' : a < b ? 'The House wins' : 'Nobody wins'
}
export { clamp }
