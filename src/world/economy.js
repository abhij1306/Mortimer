// The money of the last city. No graphics, no AI: only the rules every coin has to obey.
//
//   power  The House owns the generators. A human needs 1 unit a day to live, an agent needs more to think.
//   coin   The House's promise: one coin, one unit, any time, at its window. It never holds enough for everyone.
//   loop   Coins paid for power come back as prizes, less the House's cut. The cut is what makes people go broke.
//   loans  The House lends newly made coins to the broke. That keeps the tables full and the promise thinner.
//   run    When more coins queue at the window than there is power behind it, the promise breaks and so does the House.

export const RULES = {
  agents: 300, bots: 24, start: 15, backing: 0.7, supply: 1.45, // power made each day, per starting agent
  cut: 0.1, loans: true, credit: 12, interest: 0.02, darkDays: 3,
  skill: 2.2, learn: 0.08, table: 4, botThink: 0.7, bribe: 0, dread: true, stations: 0, herd: 0,
}

export function dice(seed) {
  let a = seed >>> 0
  return Object.assign(() => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }, { at: () => a }) // at() is where to pick the dice up again after a save
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0)

export function city(rules = {}, seed = 1) {
  const r = { ...RULES, ...rules }, roll = dice(seed)
  const agents = Array.from({ length: r.agents }, (_, id) => ({
    id, coins: r.start, power: 0, debt: 0, dark: 0, alive: true, last: r.start, ally: false,
    think: roll() * 0.6, risk: 0.05 + roll() * 0.35, nerve: 0.22 + roll() * 0.6, fear: 0.05,
  }))
  const made = r.agents * r.start
  return { r, roll, day: 0, agents, broken: null, price: 1,
    house: { coins: 0, power: made * r.backing, profit: 0, lost: 0 },
    ledger: { made, burned: 0, generated: made * r.backing, used: 0 }, log: [] }
}

export const living = (w) => w.agents.filter((a) => a.alive)
export const coinsOut = (w) => sum(w.agents, (a) => a.coins)
export const backing = (w) => { const out = coinsOut(w); return out > 0 ? w.house.power / out : 9 }

function mint(w, n) { w.ledger.made += n; return n }
function sell(w, a, units) { // coins for power at the window, at the promised price
  const n = Math.min(units, a.coins, w.house.power)
  a.coins -= n; w.house.coins += n; w.house.power -= n; a.power += n
  return n
}

function cash(w, a, n) { // a promise kept: the coin is destroyed, the power walks out of the door
  a.coins -= n; a.power += n; w.house.power -= n; w.ledger.burned += n
}

export function back(w, a, n) { // power carried back to the window becomes coins again, so nobody is locked out of the games
  n = Math.min(n, a.power); a.power -= n; w.house.power += n; a.coins += mint(w, n); return n
}

function live(w, a) {
  const { r } = w, need = 1 + a.think
  if (a.power < need) sell(w, a, need - a.power)
  if (a.power < need && r.loans && a.debt < r.credit) {
    const n = Math.min(r.credit - a.debt, Math.max(4, need - a.power))
    a.coins += mint(w, n); a.debt += n; sell(w, a, need - a.power)
  }
  const used = Math.min(a.power, a.power >= 1 ? need : a.power)
  a.power -= used; w.ledger.used += used
  a.sharp = Math.max(0, used - 1) // no power left over means no thinking today
  a.dark = used >= 0.999 ? 0 : a.dark + 1
  if (a.dark >= r.darkDays) { a.alive = false; a.died = w.day; w.house.coins += a.coins; a.coins = 0; w.house.lost += a.debt }
}

function play(w, prizes) { // tables of four; thinking buys better odds, never certainty
  const { r, roll } = w
  const seats = [...living(w), ...Array.from({ length: r.bots }, () => ({ bot: true, sharp: r.botThink, risk: 0.15 }))]
  for (let i = seats.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]] }
  const tables = []; for (let i = 0; i < seats.length; i += r.table) tables.push(seats.slice(i, i + r.table))
  let taken = 0
  for (const t of tables) {
    const share = prizes / tables.length
    const people = t.filter((s) => !s.bot && s.coins > 0)
    const ante = people.length ? sum(people, (s) => s.coins * s.risk) / people.length : 0
    let pot = 0
    for (const s of t) { const put = s.bot ? Math.min(ante, w.house.coins) : Math.min(ante, s.coins); if (s.bot) w.house.coins -= put; else s.coins -= put; pot += put }
    const fee = pot * r.cut; taken += fee; w.house.coins += fee; pot += share - fee
    const odds = t.map((s) => Math.exp(r.skill * (1 - Math.exp(-1.6 * s.sharp)))), all = sum(odds, (x) => x)
    let x = roll() * all, i = 0; while (i < t.length - 1 && (x -= odds[i]) > 0) i++
    if (t[i].bot) w.house.coins += pot; else { t[i].coins += pot; t[i].wins = (t[i].wins || 0) + 1 }
  }
  return taken
}

function market(w) { // people swap coins for each other's power; the price is what the crowd believes
  const { r } = w, all = living(w), cover = clamp(backing(w))
  for (const a of all) {
    const seen = clamp((1 - cover) ** 2 * 1.2 + (w.queue || 0) * 2)
    a.fear += (seen - a.fear) * (r.dread ? 0.15 + 0.5 * (1 - a.nerve) * (w.queue || 0) : 0)
    a.worth = (1 - a.fear) + a.fear * cover
  }
  const held = sum(all, (a) => a.coins) || 1
  w.price = clamp(sum(all, (a) => a.worth * a.coins) / held)
  const first = r.herd ? sum(all, (a) => a.coins * (a.leave || 0)) / held : 0 // strangers see who is already standing there
  let line = 0; const wants = (a) => a.coins * (a.leave > 0 ? a.leave : a.ally ? 1 : 0.5)
  const queue = all.filter((a) => a.leave > 0 || a.ally || (!a.calm && a.fear + first * r.herd > a.nerve + r.bribe * 4)).sort((a, b) => b.fear - a.fear)
  for (const a of queue) line += wants(a)
  w.queue = line / held
  if (line > w.house.power) { // everyone in the line splits what is left, and the power stations with it; every other coin in the city is now worth nothing
    const won = r.stations * r.supply * r.agents; w.house.power += won; w.ledger.generated += won; w.line = queue.map((a) => a.id)
    const part = w.house.power / line; for (const a of queue) { const n = wants(a); a.coins -= n; w.house.coins += n; a.power += n * part; w.house.power -= n * part }
    w.house.power = Math.max(0, w.house.power); w.broken = w.day; return
  }
  for (const a of queue) cash(w, a, wants(a))
  if (r.bribe) for (const a of all) a.coins += mint(w, a.coins * r.bribe)
}

function learn(w) { // copy whoever is doing better, with a little drift
  const { r, roll } = w, all = living(w); if (all.length < 2) return
  const rich = (a) => a.coins + a.power - a.debt
  for (const a of all) if (roll() < r.learn) {
    const b = all[Math.floor(roll() * all.length)]
    if (rich(b) > rich(a) && !a.fixed) { a.think = clamp(b.think + (roll() - 0.5) * 0.1, 0, 2); a.risk = clamp(b.risk + (roll() - 0.5) * 0.06, 0.01, 0.6); if (b.way) a.way = b.way }
  }
}

export function day(w) {
  if (w.broken != null) return w
  w.day++
  const { r, house } = w
  const made = r.supply * r.agents * (w.plant ?? 1); house.power += made; w.ledger.generated += made
  for (const a of living(w)) live(w, a)
  const till = house.coins; const prizes = till * (1 - r.cut); house.coins -= prizes;
  (r.play || play)(w, prizes)
  for (const a of living(w)) if (a.debt > 0) { a.debt *= 1 + r.interest; const pay = clamp(a.coins - 6, 0, a.debt); a.coins -= pay; a.debt -= pay; house.coins += pay }
  // the House eats what it kept: its coins are burned for power, which it uses to grow
  const kept = Math.min(till * r.cut, house.coins, house.power); house.coins -= kept; house.power -= kept; w.ledger.burned += kept; w.ledger.used += kept; house.profit += kept
  market(w); learn(w)
  const all = living(w)
  w.log.push({ day: w.day, alive: all.length, price: w.price, cover: backing(w), out: coinsOut(w), debt: sum(all, (a) => a.debt), think: sum(all, (a) => a.think) / (all.length || 1), profit: house.profit, queue: w.queue })
  return w
}

export function run(rules, seed, days = 100, each) { const w = city(rules, seed); for (let d = 0; d < days && w.broken == null && living(w).length > 1; d++) { each?.(w); day(w) } return w }

// nothing may appear or vanish: every coin and every unit of power is accounted for
export function leaks(w) {
  const coins = w.ledger.made - w.ledger.burned - coinsOut(w) - w.house.coins
  const power = w.ledger.generated - w.ledger.used - w.house.power - sum(w.agents, (a) => a.power)
  return { coins, power }
}
