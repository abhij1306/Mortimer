// One night of work in a city that only rises after dark: pay to leave, cross the streets, win chips, get them out, pay the tax.
// Only rules and numbers live here. The street and the tables are played by hand and report what happened.
import { dice, clamp } from './economy.js'

export const TAX = 520, START = 1000, SEATS = 4, AIR = 0.5 // rupee-credits; air is paid by the second, outside
export const TIERS = [[0, 'Slum'], [25, 'Street'], [50, 'Floor'], [80, 'Penthouse']]
export const GREED = [1, 1.3, 1.7, 2.2]
/** One stretch of the city. The street is played by hand: these are what a careful player finds there, for the sums. */
export const ROUTES = {
  corridor: { toll: 40, coins: [188, 238], danger: 0, kala: [0, 0] },
  alley: { toll: 0, coins: [228, 308], danger: 0.3, kala: [1, 2] },
}
export const MODS = {
  delay: { kala: 2, heat: 22, at: 'market', says: 'The feed reaches everyone else three seconds late.' },
  visor: { kala: 2, heat: 20, at: 'blackjack', says: 'It sees through the card the House keeps face down, for three hands.' },
  lens: { kala: 2, heat: 24, at: 'poker', says: 'A camera behind the chairs. You see one rival’s cards, for three hands.' },
  magnet: { kala: 3, heat: 30, at: 'wheel', says: 'The ball leans towards your half of the wheel.' },
  mask: { kala: 2, heat: -35, at: 'street', says: 'Another face for a while. The scanners start again.' },
}
export const CITIES = {
  mumbai: { name: 'Mumbai', games: ['market', 'blackjack'], trouble: 'blackout' },
  delhi: { name: 'Delhi', games: ['poker'], trouble: 'smog' },
  jaipur: { name: 'Jaipur', games: ['wheel'], trouble: 'sandstorm' },
  varanasi: { name: 'Varanasi', games: ['dice'], trouble: 'flood' },
}
const whole = (x) => Math.max(0, Math.round(Number.isFinite(+x) ? +x : 0))
const between = (s, [a, b]) => a + (b - a) * s.roll()
const log = (s, what, n = 0) => { s.log.push({ shift: s.shift, what, n: Math.round(n) }); return s }

export function begin(seed = 1, city = 'mumbai') {
  const s = { city, shift: 0, rc: START, vault: 0, chips: 0, stake: 0, kala: 0, tier: 25, heat: 0, tables: 0, streak: 0, debt: 0, missed: 0, bounty: false, dark: {}, shorts: [], mods: [], log: [], where: 'home', roll: dice(seed) }
  return dawn(s)
}
export const save = (s) => JSON.stringify({ ...s, roll: s.roll.at() })
export const load = (text) => { const s = JSON.parse(text); s.roll = dice(s.roll); return s }

/** The morning: what the city will cost tonight. */
export function dawn(s) {
  const c = CITIES[s.city]; s.shift++; Object.assign(s, { where: 'home', heat: Math.max(0, s.heat - 30), tables: 0, streak: 0, mods: [], air: 0 })
  s.forecast = { hot: c.games[Math.floor(s.roll() * c.games.length)], surge: s.roll() < 0.25 ? 2 : 1, trouble: s.roll() < 0.3 + (s.dark[s.city] ? 0.2 : 0) ? c.trouble : null, cut: 0.15 + 0.2 * s.roll() }
  return s
}
/** The night train to another city. The weather there is its own. */
export function travel(s, city) { const c = CITIES[city]; if (s.where !== 'home' || !c) return null; s.city = city; s.forecast.hot = c.games[Math.floor(s.roll() * c.games.length)]; s.forecast.trouble = s.roll() < 0.3 + (s.dark[city] ? 0.2 : 0) ? c.trouble : null; return s }
export const tax = (s) => Math.round(TAX * (1 + 0.06 * (s.shift - 1)))
export const rank = (s) => TIERS.filter(([n]) => s.tier >= n).at(-1)[1]
export const alarm = (s) => (s.heat >= 85 ? 3 : s.heat >= 55 ? 2 : s.heat >= 25 ? 1 : 0)
export const greed = (s) => GREED[Math.min(s.tables, GREED.length - 1)]
const warm = (s, n) => { s.heat = clamp(s.heat + n, 0, 100) }

/** Leaves the safehouse. What stays in the vault cannot be lost, or used. */
export function leave(s, { carry = s.rc, mods = [] } = {}) {
  if (s.where !== 'home') return null
  const n = Math.min(whole(carry), s.rc); s.vault = s.rc - n; s.rc = n
  for (const m of new Set(mods)) if (MODS[m] && s.kala >= MODS[m].kala && s.mods.length < 2) { s.kala -= MODS[m].kala; s.mods.push(m) }
  s.where = 'street'; return s
}
export function toll(s, way) { const r = ROUTES[way]; return Math.round((r?.toll || 0) * s.forecast.surge * (s.debt ? 2 : 1)) }
/** Chooses a way across. The collar shuts the corridor for anyone who has missed a payment and cannot pay double. */
export function take(s, way) {
  const cost = toll(s, way); if (s.where !== 'street' || !ROUTES[way] || cost > s.rc) return null
  s.rc -= cost; s.way = way; let scanned = 0
  if (way === 'corridor' && s.kala > 0 && s.roll() < 0.25) { scanned = s.kala; s.kala = 0; warm(s, 15); log(s, 'scanned') } // the paid road has a gate that looks into pockets
  return { cost, scanned, danger: danger(s, way), coins: Math.round(between(s, ROUTES[way].coins)), kala: Math.round(between(s, ROUTES[way].kala)) }
}
/** How likely one stretch of street is to go wrong for somebody careless. Chips on you make it worse. */
export const danger = (s, way = s.way) => clamp((ROUTES[way]?.danger || 0) + (way === 'alley' ? Math.min(0.3, s.chips / 8000) + 0.05 * s.tables + (s.forecast.trouble ? 0.08 : 0) + (s.dark[s.city] ? 0.1 : 0) : 0) + (s.bounty ? 0.2 : 0) + (alarm(s) === 3 ? 0.25 : 0), 0, 0.85)
/** The street reports back: what was picked up and how often the player was caught. */
export function cross(s, { coins = 0, kala = 0, caught = 0 } = {}) {
  if (s.where !== 'street') return null
  s.rc += whole(coins); s.kala += whole(kala); let lost = 0
  for (let i = 0; i < Math.min(3, whole(caught)); i++) { const n = Math.round(s.chips * 0.3), m = Math.round(s.rc * 0.1); s.chips -= n; s.rc -= m; s.stake = Math.min(s.stake, s.chips); lost += n + m }
  if (lost) log(s, 'robbed', -lost)
  return { lost }
}

/** Buys in. Rupees become chips, and chips pay for nothing but more play. */
export function sit(s, game, buy) {
  const n = Math.min(whole(buy), s.rc); if (s.where !== 'street' || s.tables >= SEATS || n < 50) return null
  s.rc -= n; s.chips += n; s.stake += n; s.where = 'table'; s.game = game; s.sat = n; return { chips: n, times: greed(s), rigged: rigged(s) }
}
/** What the House changes once it has noticed you. */
export const rigged = (s) => [{ slip: 0, time: 1, call: 0 }, { slip: 0.01, time: 0.85, call: 0.1 }, { slip: 0.02, time: 0.7, call: 0.2 }, { slip: 0.03, time: 0.5, call: 0.3 }][alarm(s)]
export function cheat(s, mod) {
  if (!s.mods.includes(mod) || (MODS[mod].at !== 'street' && s.where !== 'table')) return null
  s.mods.splice(s.mods.indexOf(mod), 1); warm(s, MODS[mod].heat); return MODS[mod]
}
/** Gets up from a table with what is left of the buy-in, or more. Greed multiplies winnings only, never losses. */
export function rise(s, left) {
  if (s.where !== 'table') return null
  const won = whole(left) - s.sat, paid = won > 0 ? Math.round(won * greed(s)) : won
  s.chips = Math.max(0, s.chips + paid); s.streak = won > 0 ? s.streak + 1 : 0; s.tables++
  if (won > 0) warm(s, 6 + 5 * Math.max(0, s.streak - 1) + Math.min(18, (12 * won) / s.sat)); s.tier = clamp(s.tier + (won > 0 ? 1 : 0), 0, 100); s.where = 'street'
  const fee = alarm(s) >= 2 ? Math.min(s.rc, 60) : 0; s.rc -= fee; return { won, paid, fee, alarm: alarm(s) }
}

/** Chips into rupees. The cut is taken from what was won, and the House gets its debt before you get anything. */
export function cash(s, where = 'terminal') {
  if (s.where !== 'street' || !s.chips) return null
  const over = Math.max(0, s.chips - s.stake), base = s.chips - over, cut = where === 'broker' ? 0.05 : clamp(s.forecast.cut + 0.03 * s.tables, 0.15, 0.35); let out = base + over * (1 - cut), robbed = 0
  if (where === 'broker' && s.roll() < 0.1 + (s.bounty ? 0.15 : 0)) { robbed = Math.round(out * 0.5); out -= robbed; log(s, 'the broker ran', -robbed) }
  if (where === 'terminal' && alarm(s) === 3) { robbed = Math.round(out); out = 0; s.tier = clamp(s.tier - 15, 0, 100); s.heat = 40; log(s, 'seized', -robbed) }
  const kept = where === 'broker' ? 0 : Math.min(s.debt, Math.round(out * 0.4)); s.debt -= kept; out = Math.round(out - kept); s.rc += out; Object.assign(s, { chips: 0, stake: 0 })
  return { out, cut, robbed, kept }
}

/** One tap and the money is there. */
export function borrow(s, n) { n = Math.min(whole(n), 1500 - s.debt); if (n <= 0) return null; s.rc += n; s.debt += Math.round(n * 1.25); return n }
/** A bet that a district goes dark tonight. Whoever cuts the power themselves always wins it. */
export function short(s, stake) { const n = Math.min(whole(stake), s.rc); if (s.where !== 'home' || n < 50 || s.shorts.length) return null; s.rc -= n; s.shorts.push({ city: s.city, stake: n }); return n }
export function sabotage(s) { if (s.where !== 'street') return null; s.dark[s.city] = true; s.cutPower = true; warm(s, 25); return log(s, 'you cut the power') }

/** The last local. It costs what it likes, and nobody is robbed on it. */
export const FARE = 40
export function ride(s) { const n = fare(s); if (s.where !== 'street' || n > s.rc) return null; s.rc -= n; return n }
export const fare = (s) => Math.round(FARE * s.forecast.surge * (s.debt ? 2 : 1))
/** Outside, the air is not free either. */
export function breathe(s, seconds) { const n = Math.min(s.rc, Math.round(Math.max(0, seconds) * AIR)); s.rc -= n; s.air = (s.air || 0) + n; return n }
/** The sun is up and the door is shut: chips are gone, and somebody has been through your pockets. */
export function late(s) { const n = Math.round(s.rc * 0.25); s.rc -= n; s.where = 'street'; log(s, 'dawn', -n); return { ...home(s), late: n } }

/** Home. The House takes the tax first and lends whatever is missing. */
export function home(s) {
  if (s.where === 'table') return null
  s.rc += s.vault; s.vault = 0; const lost = s.chips; s.chips = s.stake = 0 // chips do not open the door
  let paid = 0; for (const b of s.shorts) if (s.cutPower || s.forecast.trouble === 'blackout') paid += b.stake * 3
  s.rc += paid; s.shorts = []; s.cutPower = false
  const due = tax(s), short = Math.max(0, due - s.rc); s.rc = Math.max(0, s.rc - due)
  if (short) { s.missed++; s.debt += Math.round(short * 1.25); s.tier = clamp(s.tier - 8, 0, 100) } else { s.missed = 0; s.tier = clamp(s.tier + 4, 0, 100) }
  s.debt = Math.round(s.debt * 1.1); s.bounty = s.missed >= 2; log(s, 'tax', -due); s.where = 'over'
  return { due, short, paid, lost, debt: s.debt, bounty: s.bounty, rank: rank(s) }
}
export const next = (s) => (s.where === 'over' ? dawn(s) : null)
