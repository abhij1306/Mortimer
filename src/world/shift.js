// One night of work in a city that only rises after dark: pay to leave, cross the streets, win chips, get them out, pay the tax.
// Only rules and numbers live here. The street and the tables are played by hand and report what happened.
import { dice, clamp } from './economy.js'

export const TAX = 520, START = 1000, SEATS = 4, AIR = 0.5 // rupee-credits; air is paid by the second, outside
export const TIERS = [[0, 'Slum'], [25, 'Street'], [50, 'Floor'], [80, 'Penthouse']]
export const GREED = [1, 1.3, 1.7, 2.2]
/** How often the gate of the paid road finds a gun. */
export const SCAN = 0.3
/** One stretch of the city. The street is played by hand: these are what a careful player finds there, for the sums. */
export const ROUTES = {
  corridor: { toll: 40, coins: [188, 238], danger: 0, kala: [0, 0] },
  alley: { toll: 0, coins: [228, 308], danger: 0.3, kala: [1, 2] },
}
/** The gun and what it costs. Noise is paid for in heat. */
export const GUN = 160, BULLETS = 6, BOX = 70, SHOT = 3, PUFF = 2
/** Shops on the street: the gunsmith is cheaper than home, the vest takes one hit, the tailor makes you somebody else for a while. */
export const STREET = { gun: 130, ammo: 50, vest: 120, coat: 80, filter: 60 }, COOL = 30
/** Delhi: what a breath costs where the smog lies thick, without a filter and with one, and what each tier pays on the VIP line. */
export const THICK = 5, CLEAN = 1, VIP = { Slum: 1.5, Street: 1, Floor: 0.5, Penthouse: 0 }
/** A parcel nobody asks about. The paid road looks into bags. */
export const JOB = 130, LOOK = 0.3
export const MODS = {
  delay: { kala: 2, heat: 22, at: 'market', says: 'The feed reaches everyone else three seconds late.' },
  visor: { kala: 2, heat: 20, at: 'blackjack', says: 'It sees through the card the House keeps face down, for three hands.' },
  lens: { kala: 2, heat: 24, at: 'poker', says: 'A camera behind the chairs. You see one rival’s cards, for three hands.' },
  magnet: { kala: 3, heat: 30, at: 'wheel', says: 'The ball leans towards your chips, for three spins.' },
  leak: { kala: 2, heat: 24, at: 'auction', says: 'Somebody inside the auction house. You see what the next two lots are really worth.' },
  mask: { kala: 2, heat: -35, at: 'street', says: 'Another face for a while. The scanners start again.' },
}
export const CITIES = {
  mumbai: { name: 'Mumbai', games: ['market', 'blackjack', 'poker', 'wheel'], trouble: 'blackout' },
  delhi: { name: 'Delhi', games: ['poker', 'auction'], trouble: 'smog' },
  jaipur: { name: 'Jaipur', games: ['wheel'], trouble: 'sandstorm' },
  varanasi: { name: 'Varanasi', games: ['dice'], trouble: 'flood' },
}
const whole = (x) => Math.max(0, Math.round(Number.isFinite(+x) ? +x : 0))
const between = (s, [a, b]) => a + (b - a) * s.roll()
const log = (s, what, n = 0) => { s.log.push({ shift: s.shift, what, n: Math.round(n) }); return s }

export function begin(seed = 1, city = 'mumbai') {
  const s = { city, shift: 0, rc: START, vault: 0, chips: 0, stake: 0, kala: 0, tier: 25, heat: 0, tables: 0, streak: 0, debt: 0, missed: 0, bounty: false, gun: true, ammo: 5, dark: {}, shorts: [], mods: [], log: [], where: 'home', roll: dice(seed) }
  return dawn(s)
}
export const save = (s) => JSON.stringify({ ...s, roll: s.roll.at() })
export const load = (text) => { const s = JSON.parse(text); s.roll = dice(s.roll); if (s.gun == null) { s.gun = true; s.ammo = 5 } s.opened ??= []; return s }

/** The morning: what the city will cost tonight. */
export function dawn(s) {
  const c = CITIES[s.city]; s.shift++; Object.assign(s, { where: 'home', heat: Math.max(0, s.heat - 30), tables: 0, streak: 0, mods: [], air: 0, coat: false, filter: false, planted: false, eased: false, desk: null, job: false, parcel: false, felt: null })
  s.forecast = { hot: c.games[Math.floor(s.roll() * c.games.length)], surge: s.roll() < 0.25 ? 2 : 1, trouble: s.roll() < 0.3 + (s.dark[s.city] ? 0.2 : 0) ? c.trouble : null, cut: 0.15 + 0.2 * s.roll() }
  return s
}
/** The night train to another city. The weather there is its own. */
export function travel(s, city) { const c = CITIES[city]; if (s.where !== 'home' || !c) return null; s.city = city; s.forecast.hot = c.games[Math.floor(s.roll() * c.games.length)]; s.forecast.trouble = s.roll() < 0.3 + (s.dark[city] ? 0.2 : 0) ? c.trouble : null; return s }
export const tax = (s) => Math.round(TAX * (1 + 0.06 * (s.shift - 1)) * (s.eased ? 0.5 : 1))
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
export function toll(s, way) { const r = ROUTES[way]; return Math.round((r?.toll || 0) * s.forecast.surge * (s.debt ? 2 : 1) * (s.city === 'delhi' ? VIP[rank(s)] : 1)) }
/** Chooses a way across. The collar shuts the corridor for anyone who has missed a payment and cannot pay double. */
export function take(s, way) {
  const cost = toll(s, way); if (s.where !== 'street' || !ROUTES[way] || cost > s.rc) return null
  s.rc -= cost; s.way = way; let scanned = 0, gun = false, bag = false
  if (way === 'corridor' && s.kala > 0 && s.roll() < 0.25) { scanned = s.kala; s.kala = 0; warm(s, 15); log(s, 'scanned') } // the paid road has a gate that looks into pockets
  if (way === 'corridor' && s.gun && s.roll() < SCAN) { gun = true; s.gun = false; s.ammo = 0; warm(s, 12); log(s, 'disarmed') }
  if (way === 'corridor' && s.parcel && s.roll() < LOOK) { bag = true; s.parcel = false; warm(s, 8) }
  const framed = way === 'corridor' && s.planted && frame(s)
  return { cost, scanned, gun, bag, framed, danger: danger(s, way), coins: Math.round(between(s, ROUTES[way].coins)), kala: Math.round(between(s, ROUTES[way].kala)) }
}
/** A gate has found what somebody else put in his pocket. Nobody asks whose it is. */
export function frame(s) { if (!s.planted) return false; s.planted = false; warm(s, 25); s.tier = clamp(s.tier - 6, 0, 100); log(s, 'framed'); return true }
/** How likely one stretch of street is to go wrong for somebody careless. Chips on you make it worse. */
export const danger = (s, way = s.way) => clamp((ROUTES[way]?.danger || 0) + (way === 'alley' ? Math.min(0.3, s.chips / 8000) + 0.05 * s.tables + (s.forecast.trouble ? 0.08 : 0) + (s.dark[s.city] ? 0.1 : 0) : 0) + (s.bounty ? 0.2 : 0) + (alarm(s) === 3 ? 0.25 : 0), 0, 0.85)
/** Home sells iron like bread. */
export function arm(s, what) {
  const cost = what === 'gun' ? GUN : BOX; if (s.where !== 'home' || cost > s.rc || (what === 'gun' ? s.gun : !s.gun || s.ammo >= 18)) return null
  s.rc -= cost; if (what === 'gun') { s.gun = true; s.ammo = 3 } else s.ammo += BULLETS; return cost
}
/** The shops outside. Nothing is sold twice that cannot be worn twice. */
export function buy(s, what) {
  const cost = Object.hasOwn(STREET, what) && STREET[what]; if (s.where !== 'street' || !cost || cost > s.rc || (what === 'gun' ? s.gun : what === 'ammo' ? !s.gun || s.ammo >= 18 : what === 'vest' ? s.vest : what === 'filter' ? s.filter || s.city !== 'delhi' : s.coat)) return null
  s.rc -= cost; if (what === 'gun') { s.gun = true; s.ammo = 3 } else if (what === 'ammo') s.ammo += BULLETS; else if (what === 'vest') s.vest = true; else if (what === 'filter') s.filter = true; else { s.coat = true; warm(s, -COOL) } return cost
}
/** The courier's job: take it, bring it, or look inside and never be paid. */
export function parcel(s, how) {
  if (s.where !== 'street') return null
  if (how === 'take') { if (s.job) return null; s.job = s.parcel = true; return { took: true } }
  if (!s.parcel) return null; s.parcel = false
  if (how === 'bring') { s.rc += JOB; s.tier = clamp(s.tier + 1, 0, 100); return { paid: JOB } }
  warm(s, 12); const x = s.roll(); if (x < 0.4) { s.kala += 2; return { kala: 2 } } if (x < 0.75) { const n = Math.round(90 + 120 * s.roll()); s.rc += n; return { rc: n } } warm(s, 8); return { empty: true }
}
/** What the noise did: bullets gone, people who heard it, air burnt by running for his life. */
export function fire(s, { shots = 0, guards = 0, drones = 0, puffs = 0, cut = false } = {}) {
  if (s.where !== 'street') return null; const n = Math.min(whole(shots), s.gun ? s.ammo || 0 : 0); s.ammo = (s.ammo || 0) - n; warm(s, n * SHOT + Math.min(3, whole(guards)) * 9 + Math.min(3, whole(drones)) * 4 + (cut ? 10 : 0)); const air = Math.min(s.rc, Math.min(20, whole(puffs)) * PUFF); s.rc -= air; s.air = (s.air || 0) + air; return { shots: n, air }
}
/** Something locked, broken open. What was in it is the city's business until it is open. */
export function crack(s) {
  if (s.where !== 'street') return null; warm(s, 4); const x = s.roll(); if (x < 0.5) { const n = Math.round(50 + 80 * s.roll()); s.rc += n; return { rc: n } } if (x < 0.72 && s.gun) { s.ammo += 3; return { ammo: 3 } } if (x < 0.9) { s.kala++; return { kala: 1 } } warm(s, 10); return { alarm: true }
}
/** Two people who live off the same streets meet, and choose at the same moment. */
export function meet(s, you, him) {
  if (s.where !== 'street') return null; const all = s.rc + s.chips, r = { you, him, rc: 0, kala: 0, lost: 0 }
  if (you === 'walk') return r
  if (you === 'share' && him === 'share') { r.rc = 90; r.kala = 1 } else if (you === 'rob' && him === 'share') { r.rc = 200; warm(s, 8) } else if (you === 'share' && him === 'rob') r.lost = Math.min(260, Math.round(all * 0.2)); else { r.lost = Math.min(60, all); r.shots = Math.min(1, s.gun ? s.ammo : 0); if (s.gun) s.ammo -= r.shots; else r.lost = Math.min(140, all); warm(s, 6) }
  s.rc += r.rc; s.kala += r.kala; const a = Math.min(s.rc, r.lost), b = r.lost - a; s.rc -= a; s.chips -= b; s.stake = Math.min(s.stake, s.chips); log(s, `met, ${you} and ${him}`, r.rc - r.lost); return r
}
/** The street reports back: what was picked up and how often the player was caught. */
export function cross(s, { coins = 0, kala = 0, caught = 0 } = {}) {
  if (s.where !== 'street') return null
  s.rc += whole(coins); s.kala += whole(kala); let lost = 0, vest = false; const took = { rc: 0, chips: 0, stake: s.stake }; if (caught && s.vest) { s.vest = false; vest = true; caught-- }
  for (let i = 0; i < Math.min(3, whole(caught)); i++) { const n = Math.round(s.chips * 0.3), m = Math.round(s.rc * 0.1); s.chips -= n; s.rc -= m; s.stake = Math.min(s.stake, s.chips); lost += n + m; took.rc += m; took.chips += n }
  if (lost) log(s, 'robbed', -lost)
  took.stake -= s.stake; return { lost, took, vest }
}
/** He got it back. */
export function back(s, took) { s.rc += took.rc; s.chips += took.chips; s.stake += took.stake; return took.rc + took.chips }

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
export function breathe(s, seconds, thick = false) { const n = Math.min(s.rc, Math.round(Math.max(0, seconds) * (thick ? (s.filter ? CLEAN : THICK) : AIR))); s.rc -= n; s.air = (s.air || 0) + n; return n }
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
