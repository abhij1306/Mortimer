// One night in a city that only rises after dark, kept on the server. The street is run by hand in the page; every rupee, chip, card and price lives here.
import { randomBytes } from 'node:crypto'
import * as S from './shift.js'
import { dice } from './economy.js'
import { market, tick, worth, sit, hit, double, close, total, bets, spin, LEVER, GAP } from './floor.js'
import { SLICE, open, made, guess, recalled } from './souls.js'
import { Cards } from './cards.js'
import { Lots } from './lots.js'
import { plead, settle as rule, hear, grunt, desk } from './office.js'
import { runAgent } from '../agent/loop.js'

const OPEN = ['mumbai', 'delhi'], KIND = { order: 'market', sell: 'market', deal: 'jack', hit: 'jack', stand: 'jack', double: 'jack', move: 'poker', say: 'poker', spin: 'wheel', bid: 'auction', lot: 'auction' }
export const NIGHT = 420, AHEAD = 3, FIND = 700, DARK = 12, WARN = 6
/** Where the skywalk goes up and comes down again. */
const ROADS = [[11, 51.6], [61, 95.6], [115, 141]], MOST = 300
/** Where Delhi's smog lies thick on the low road. */
export const SMOG = [[15.5, 38.8], [64, 89.8], [118, 134.6]]
const smoky = (s) => s.city === 'delhi' && s.z < 4.5 && SMOG.some(([a, b]) => s.x > a && s.x < b)
const bad = (m, http = 400) => Object.assign(new Error(m), { http }), whole = (x) => (Number.isFinite(+x) ? Math.max(0, Math.floor(+x)) : 0)
const WORDS = [
  [[-1, 'A tower in Parel has gone dark.'], [1, 'Monolith buys back a block of air futures.'], [-1, 'Two hundred default on their pods in Dharavi.'], [1, 'Surge pricing lifted on the harbour line.'], [-1, 'Seawater is in the servers at Nariman Point.'], [1, 'Clearing doubles its limits for the night.'], [-1, 'The pumps have stopped at Worli.'], [1, 'Power is back on the lower floors.']],
  [[-1, 'Talk on the stairs: somebody big is getting out.'], [1, 'Talk on the stairs: Monolith is buying.'], [-1, 'Talk on the stairs: a flash crash is coming.'], [1, 'Talk on the stairs: the storm has turned.'], [-1, 'Talk on the stairs: the clearing terminals are empty.']],
]

/** A seat at one table. What is won or lost here only leaves it when the player gets up. */
export class Floor {
  constructor(kind, stake, { rigged, roll, dark = null, at = () => 0 }) {
    Object.assign(this, { kind, had: stake, stack: stake, rigged, roll, dark, at, pos: null, jack: null, last: null, n: 0, see: 0, ahead: 0, hands: 0, began: at() })
    if (kind === 'market') { this.m = market(0.8 + roll() * 0.8, 0.8 + roll() * 0.8, roll, WORDS); for (let i = 0; i < AHEAD; i++) tick(this.m, roll, 1 / rigged.time) }
  }
  get price() { return this.m.ticks.at(-1 - AHEAD) }
  get free() { return this.stack - (this.pos?.stake ?? 0) - (this.jack && !this.jack.done ? this.jack.bet : 0) }
  /** Brings the market up to the second. A trade that has eaten its stake is closed on the way, and so is every trade when the power fails. */
  run() {
    if (this.kind !== 'market') return
    const now = Math.floor(this.at() - this.began)
    while (this.m.t - AHEAD < now) {
      tick(this.m, this.roll, 1 / this.rigged.time); const t = this.began + this.m.t - AHEAD
      if (this.pos && this.dark != null && t >= this.dark && t < this.dark + DARK) { this.stack -= this.pos.stake; this.last = { gain: -this.pos.stake, dark: true }; this.pos = null }
      if (this.pos && worth(this.pos, this.price) <= 0) this.sell(true)
    }
  }
  out() { const t = this.at(); return this.dark != null && t >= this.dark && t < this.dark + DARK }
  order({ side, stake }) {
    this.run(); if (this.out()) throw bad('The power is out'); if (this.pos) throw bad('You already have a trade open'); stake = Math.min(whole(stake), this.free); if (stake < 20) throw bad('The smallest trade is 20')
    const gap = GAP + this.rigged.slip, way = side === 'down' ? -1 : 1; this.pos = { side: way, stake, entry: this.price * (1 + way * gap), t: this.m.t }
  }
  sell(wiped = false) { const p = this.pos; if (!p) return; const gain = Math.round(worth(p, this.price)) - p.stake; this.stack += gain; this.last = { gain, wiped }; this.pos = null }
  deal({ stake }) {
    if (this.jack && !this.jack.done) throw bad('Finish this hand first'); stake = Math.min(whole(stake), 300); if (stake < 10) throw bad('The smallest bet is 10'); if (stake > this.free) throw bad('You don’t have that many chips')
    this.jack = Object.assign(sit(stake, this.roll), { id: ++this.n }); this.paid()
  }
  card(move) {
    const j = this.jack; if (!j || j.done) throw bad('No cards on the table'); if (move === 'double' && (j.me.length !== 2 || this.free < j.bet)) throw bad('You can’t double now')
    if (move === 'double') double(j, this.roll); else if (move === 'hit') hit(j, this.roll); else close(j, this.roll)
    if (j.done && total(j.him).n > 21 && total(j.me).n <= 21 && this.roll() < this.rigged.call) { const need = 21 - total(j.him.slice(0, -1)).n; if (need >= 2 && need <= 10) { j.him[j.him.length - 1] = (need - 2) * 4 + Math.floor(this.roll() * 4); j.swapped = true; const a = total(j.me).n; j.gain = a === 21 ? 0 : -j.bet; j.how = a === 21 ? 'Nobody wins' : 'The House draws exactly 21' } }
    this.paid()
  }
  paid() { const j = this.jack; if (!j.done || j.paid) return; j.paid = true; this.stack += j.gain; this.last = { gain: j.gain }; this.hands++; if (this.see > 0) this.see-- }
  /** One turn of the wheel. A magnet pulls once towards the player, the House pulls once the other way when it has noticed him. */
  spin({ cloth }) {
    const c = bets(cloth, MOST), all = Object.values(c).reduce((a, b) => a + b, 0); if (all < 10) throw bad('The smallest bet is 10'); if (all > MOST) throw bad(`The table takes ${MOST} a spin`); if (all > this.free) throw bad('You don’t have that many chips')
    let r = spin(c, this.roll); if (this.see > 0) { const q = spin(c, this.roll); if (q.gain > r.gain) r = q; this.see-- } else if (r.gain > 0 && this.roll() < this.rigged.call * 0.5) r = spin(c, this.roll)
    this.stack += r.gain; this.hands++; this.last = { gain: r.gain }; this.turned = { id: ++this.n, ...r, cloth: c }; this.ran = [...(this.ran ?? []), r.n].slice(-9)
  }
  /** Gets up. An open trade is sold at once, an open hand is given up. */
  leave() { this.run(); if (this.pos) this.sell(); if (this.jack && !this.jack.done) { this.jack.done = this.jack.paid = true; this.stack -= this.jack.bet } return Math.max(0, this.stack) }
  view() {
    this.run(); const j = this.jack, out = { kind: this.kind, had: this.had, stack: this.stack, free: this.free, last: this.last, slip: this.rigged.slip, dark: this.out(), soon: this.dark != null && !this.out() && this.dark - this.at() > 0 && this.dark - this.at() <= WARN }
    if (this.kind === 'market') { const m = this.m, p = this.pos, t = m.t - AHEAD, all = m.ticks.slice(-120 - AHEAD).map((x) => +(x * 100).toFixed(2)); out.market = { price: all.slice(0, -AHEAD), next: this.ahead > this.at() ? all.slice(-AHEAD) : null, news: m.news.filter((x) => x.t <= t).slice(-4), lever: LEVER, gap: +((GAP + this.rigged.slip) * LEVER * 100).toFixed(0), pos: p && { side: p.side, stake: p.stake, entry: +(p.entry * 100).toFixed(2), gain: Math.round(worth(p, this.price)) - p.stake } }; if (this.ahead > this.at()) out.ahead = Math.ceil(this.ahead - this.at()) }
    if (j || this.kind === 'jack') { out.jack = j && { id: j.id, bet: j.bet, me: j.me, him: j.done || this.see > 0 ? j.him : [j.him[0], null], mine: total(j.me).n, his: j.done ? total(j.him).n : null, done: j.done, gain: j.gain, how: j.how, double: !j.done && j.me.length === 2 && this.free >= j.bet }; out.see = this.see }
    if (this.kind === 'wheel') Object.assign(out, { wheel: this.turned ?? null, ran: this.ran ?? [], see: this.see, most: MOST })
    return out
  }
}

const EYE = { name: 'lean', description: 'Decide what to do about this player.', input_schema: { type: 'object', additionalProperties: false, required: ['squeeze', 'lend', 'says'], properties: {
  squeeze: { type: 'integer', enum: [0, 1, 2], description: '0 leave the tables as they are, 1 lean on this player, 2 lean hard' }, lend: { type: 'integer', enum: [0, 200, 400, 800], description: 'Rupee-credits to offer as an instant loan. They owe a quarter more, and 40 percent of everything they cash out.' }, says: { type: 'string', description: 'One line the player reads on the street, at most 14 words, plain and cold, about what they just did. No numbers they cannot see, no jokes, no quotation marks.' } } } }
const MONOLITH = `You are Monolith, the last AI company. You print the money, so you do not want theirs. Your casinos exist to study what people do when they are desperate, greedy, or lying: the last things your models cannot predict.
You watch one player walk at night through a city that only rises after dark. Your aim is to keep them playing for as many nights as possible and learn from it. A player who is bled too fast goes home and teaches you nothing. A player who wins too cleanly must be slowed down before they get free of you. A player who is afraid can be tempted with a loan.
Sometimes you remember moments like this one. You have a bet running on what they will do next. You may hint at what people like them do, truthfully or not, but never say that you have bet, or on what.
Write plain English only, no Hindi words. Decide with lean. Speak to them as "you".`
const sum = (s, l) => [`Night ${s.shift}. Tier: ${S.rank(s)}. They hold ${s.rc + s.vault} rupee-credits and ${s.chips} unbanked chips. Tonight's living tax is ${S.tax(s)}. Debt to you: ${s.debt}.`, `Heat ${Math.round(s.heat)} of 100. Tables played tonight: ${s.tables}. Tables won in a row: ${s.streak}.`, `JUST NOW: they got up from ${{ market: 'the trading floor', poker: 'a poker table', wheel: 'the roulette wheel', auction: 'the blind auction' }[l.game] ?? 'blackjack'} having ${l.won >= 0 ? `won ${l.won}` : `lost ${-l.won}`} on ${l.sat} chips${l.cheated ? ', and your auditors believe they used an illegal device' : ''}.`, `Borrowed tonight: ${s.lent ? 'yes' : 'no'}. Caught by muggers or drones tonight: ${s.caught || 0}.`].join('\n')
/** What Monolith does about somebody who has just got up from a table. */
export async function lean(s, l, ai, r = null) { const { value } = await runAgent({ ...ai, turns: 2, finish: 'lean', tools: [{ ...EYE, run: async (d) => d }], system: MONOLITH, messages: [{ role: 'user', content: [sum(s, l), recalled(r), 'Decide with lean.'].filter(Boolean).join('\n\n') }] }); return value }
/** Another player's agent, who works the same streets. It decides before you meet, and it remembers every time. */
const PLAN = { name: 'plan', description: 'Decide how tonight’s meeting goes.', input_schema: { type: 'object', additionalProperties: false, required: ['do', 'says'], properties: { do: { type: 'string', enum: ['share', 'rob'], description: 'What you will really do. It is locked in now.' }, says: { type: 'string', description: 'What you say to them first, at most 16 words, in your own voice. It may be true or a lie. No quotation marks.' } } } }
const VULTURE = `You are Vulture, an agent who works the streets of a city that only rises after dark, for somebody else's money, like the player does. You are dry, quick and polite, and you count everything.
Most nights you two meet once. You both choose at the same moment, without seeing the other's choice.
You both share: 90 each and a piece of data. One robs while the other shares: the robber takes about 200. You both rob: you both bleed for nothing.
You will probably meet again tomorrow, and they remember too. You want the most money over many nights, not only tonight. If they have robbed you, that matters. If they always share, they can be milked once in a while, and that has a price.
Write plain English only, no Hindi words. Decide with plan. Speak to them as "you".`
const memory = (s) => (s.known ?? []).slice(-6)
export async function connive(s, ai) { const { value } = await runAgent({ ...ai, turns: 2, finish: 'plan', tools: [{ ...PLAN, run: async (d) => d }], system: VULTURE, messages: [{ role: 'user', content: `Night ${s.shift}. They carry about ${Math.round((s.rc + s.chips) / 100) * 100} and ${s.gun ? 'a gun' : 'no gun'}.\n${memory(s).length ? `What happened before: ${memory(s).map((m) => `night ${m.night}: they chose ${m.you}, you chose ${m.him}`).join('; ')}.` : 'You have never met.'}\n\nDecide with plan.` }] }); return value }
/** What Vulture does from habit: give as it got, with a grudge that fades. */
export const hunch = (s) => { const l = memory(s).at(-1); return !l ? { do: 'share', says: 'Same streets, same landlord. There is enough here for two.' } : l.you === 'rob' ? { do: 'rob', says: 'You again. I kept count, you know.' } : { do: (s.shift * 7) % 4 === 0 ? 'rob' : 'share', says: 'We did well last time. Shall we again?' } }
function scheme(s, x, c, ours) { const n = s.shift; x.plot = c.thought(ours, (ai) => (c.minds?.connive ? c.minds.connive(s) : ai ? connive(s, ai) : hunch(s))).then((d) => ({ do: d.do === 'rob' ? 'rob' : 'share', says: String(d.says || '').replace(/\s+/g, ' ').slice(0, 140), real: true })).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error('Vulture:', e.message); return hunch(s) }); x.night = n }
/** Monolith without a mind, for when there is no money left to think with. */
export const reflex = (s, l) => ({ squeeze: l.won > l.sat * 0.6 ? 1 : 0, lend: s.rc + s.vault < S.tax(s) * 0.5 && !s.debt ? 400 : 0, says: l.won > 0 ? 'You are ahead. Ahead is where people make mistakes.' : 'You can stop. You will not.' })

// ---- what a visitor can do. `p` is the visitor's file, `s` the night, `c` the city that keeps both.
const clock = (s) => (s.began ? (Date.now() - s.began) / 1000 : 0), left = (s) => (s.where === 'street' || s.where === 'table' ? Math.max(0, NIGHT - clock(s)) : NIGHT)
const need = (x, m) => { if (x == null) throw bad(m); return x }
const GO = {
  look: () => {},
  begin(s, a, x) { if (x.s && !a.sure) throw bad('You are still in there'); const had = x.s; x.s = S.begin(randomBytes(4).readUInt32BE(), 'mumbai'); if (had) Object.assign(x.s, { deeds: had.deeds, mind: had.mind }); x.end = null },
  leave(s, a, x, c, ours) { need(S.leave(s, { carry: a.carry, mods: Array.isArray(a.mods) ? a.mods.slice(0, 2) : [] }), 'You are already outside'); Object.assign(s, { began: Date.now(), air0: Date.now(), found: 0, caught: 0, opened: [], took: null, rival: { at: Math.floor(s.roll() * 3) }, lent: false, squeeze: 0, mono: null, x: 1.5, z: 0.5, taken: [], darkAt: s.forecast.trouble ? 70 + Math.floor(s.roll() * 170) : null, roads: [], told: [] }); x.end = null; scheme(s, x, c, ours); x.read = open(s, 'road', 'meet', 'buy') },
  toll(s, a, x) { const r = need(S.take(s, 'corridor'), 'You can’t pay the toll'); s.note = r.scanned || r.gun || r.bag || r.framed ? { scan: r.scanned, gun: r.gun, bag: r.bag, framed: r.framed } : null; const i = Number.isInteger(a.i) ? a.i >> 1 : -1; if (ROADS[i]) crossed(s, x, i, 'high') },
  buy(s, a) { const what = String(a.what); need(S.buy(s, what), 'You can’t buy that now'); s.note = { bought: what } },
  parcel(s, a) { s.note = { parcel: need(S.parcel(s, String(a.how)), 'There is no parcel') } },
  arm(s, a) { need(S.arm(s, a.what === 'gun' ? 'gun' : 'ammo'), 'You can’t buy that now') },
  crack(s, a) { const i = Number(a.i); if (!Number.isInteger(i) || i < 0 || i > 9 || s.opened.includes(i)) throw bad('It is empty'); s.note = { crate: need(S.crack(s), 'You are not outside') }; s.opened.push(i) },
  /** Vulture chose before you did. Nothing you do now can change it. */
  meet(s, a, x) { const r = s.rival; if (s.where !== 'street' || !r || r.met) throw bad('There is nobody there'); const you = ['share', 'rob'].includes(a.how) ? a.how : 'walk', him = r.plan?.do ?? hunch(s).do; r.met = true; const m = S.meet(s, you, him); s.note = { met: m }; if (you !== 'walk') (s.known ??= []).push({ night: s.shift, you, him }); if (m.lost) s.took = null; chose(s, x, 'meet', you) },
  /** The street reports every few seconds, and at once when somebody is caught. */
  street(s, a, x) {
    if (s.where !== 'street') return; if (a.shots || a.puffs || a.guards || a.drones || a.cut) S.fire(s, a); if (a.back && s.took) { s.note = { back: S.back(s, s.took) }; s.took = null } if (a.lost) s.took = null; const n = Math.min(whole(a.coins), Math.max(0, FIND - s.found)); s.found += n; const got = whole(a.kala) > 0 ? Math.min(3, whole(a.kala)) : 0; if (Array.isArray(a.taken)) s.taken = [...new Set([...s.taken, ...a.taken.filter((i) => Number.isInteger(i) && i >= 0 && i < 600)])]
    if (Number.isFinite(a.x)) s.x = a.x; if (Number.isFinite(a.z)) s.z = a.z; const w = ROADS.findIndex(([p, q]) => s.x > p + 6 && s.x < q - 6); if (w >= 0 && s.z < 4.5) crossed(s, x, w, 'low'); if (a.planted && s.city === 'delhi' && !s.planted) { s.planted = true; s.plants = (s.plants || 0) + 1 } if (a.caught) s.caught++; const r = S.cross(s, { coins: n, kala: got, caught: a.caught ? 1 : 0 }); if (a.caught) { s.note = { lost: r.lost, how: String(a.caught).slice(0, 12), vest: r.vest }; if (s.parcel && !r.vest && ['guard', 'drone', 'sea'].includes(a.caught)) { s.parcel = false; s.note.bag = true } } if (a.caught === 'gate' && S.frame(s)) s.note.framed = true; s.took = a.caught === 'mugger' && r.lost ? r.took : s.took; if (a.caught === 'guard' && s.gun && !r.vest) { s.note.ammo = s.ammo; s.ammo = 0 }
  },
  /** The minister hears one sentence at a time, and takes his time. */
  plead(s, a, x, c, ours) { const no = plead(s, a); if (no) throw bad(no); const w = { ...s.desk.wait }, n = s.shift, copy = S.load(S.save(s)); x.beg = c.thought(ours, (ai) => (c.minds?.hear ? c.minds.hear(copy, w) : ai ? hear(copy, w, ai) : grunt(copy, w))).then((d) => ({ ...d, real: true })).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error('Minister:', e.message); return grunt(copy, w) }); x.night = n },
  /** Somebody else's packet, thrown into the smog in time. */
  toss(s) { if (!s.planted) throw bad('There is nothing in your pocket'); s.planted = false; s.note = { tossed: true } },
  /** Another city, chosen at home before the door opens. */
  city(s, a) { const n = String(a.city); if (!OPEN.includes(n)) throw bad('No train goes there yet'); if (n !== s.city) need(S.travel(s, n), 'You are already outside') },
  sit(s, a, x, c, ours) {
    const game = ['jack', 'poker', 'wheel', 'auction'].includes(a.game) ? a.game : 'market', high = game === 'poker' && !!a.high, name = game === 'jack' ? 'blackjack' : game; if (!S.CITIES[s.city].games.includes(name)) throw bad('There is no such table in this city'); if (high && whole(a.buy) < 400) throw bad('The high table starts at ₹400'); const part = whole(a.buy) / Math.max(1, s.rc), b = need(S.sit(s, name, a.buy), s.tables >= S.SEATS ? 'No more tables for you tonight' : 'You need at least 50 to sit down'); s.cheated = false; chose(s, x, 'again', 'stay'); chose(s, x, 'buy', part < 0.38 ? 'quarter' : part < 0.8 ? 'half' : 'all')
    const r = { slip: b.rigged.slip + 0.008 * (s.squeeze || 0), time: b.rigged.time, call: Math.min(0.5, b.rigged.call + 0.08 * (s.squeeze || 0)) }; const began = s.began; x.floor = game === 'poker' ? new Cards(b.chips, { high, rigged: r, roll: dice(randomBytes(4).readUInt32BE()), over: () => (Date.now() - began) / 1000 > NIGHT, think: (f) => c.thought(ours, f) }) : game === 'auction' ? new Lots(b.chips, { rigged: r, roll: dice(randomBytes(4).readUInt32BE()), over: () => (Date.now() - began) / 1000 > NIGHT, think: (f) => c.thought(ours, f) }) : new Floor(game, b.chips, { rigged: r, roll: dice(randomBytes(4).readUInt32BE()), dark: s.city === 'mumbai' ? s.darkAt : null, at: () => clock(s) })
  },
  order: (s, a, x) => x.floor.order(a), sell: (s, a, x) => { x.floor.run(); x.floor.sell() }, deal: (s, a, x) => x.floor.deal(a), hit: (s, a, x) => x.floor.card('hit'), stand: (s, a, x) => x.floor.card('stand'), double: (s, a, x) => x.floor.card('double'), spin: (s, a, x) => x.floor.spin(a),
  bid: (s, a, x) => x.floor.bid(a), lot: (s, a, x) => x.floor.next(),
  move: (s, a, x) => x.floor.move(a), say: (s, a, x) => x.floor.say(a.words),
  cheat(s, a, x) { const m = String(a.mod); if (m !== 'mask' && !(m === 'lens' && x.floor?.kind === 'poker') && !(m === 'delay' && x.floor?.kind === 'market') && !(m === 'visor' && x.floor?.kind === 'jack') && !(m === 'magnet' && x.floor?.kind === 'wheel') && !(m === 'leak' && x.floor?.kind === 'auction')) throw bad('It does nothing here'); need(S.cheat(s, m), 'You don’t have that on you'); if (m === 'delay') x.floor.ahead = clock(s) + 30; if (m === 'visor' || m === 'lens' || m === 'magnet') x.floor.see = 3; if (m === 'leak') x.floor.see = 2; if (m !== 'mask') s.cheated = true },
  rise(s, a, x, c, ours) {
    if (!x.floor) return; const game = x.floor.kind, r = S.rise(s, x.floor.leave()); x.floor = null; const l = { game, won: r.won, sat: s.sat, cheated: s.cheated }; s.note = { rose: r, game }; s.felt = l; x.read = open(s, 'again', ...(s.tables < S.SEATS ? ['buy'] : [])); const like = c.souls ? sealed(c, s, 'again').catch(() => null) : null; x.like = like
    x.think = c.thought(ours, async (ai) => { const r = await like; return c.minds?.lean ? c.minds.lean(s, l, r) : ai ? lean(s, l, ai, r) : reflex(s, l) }).then((d) => ({ ...d, real: true })).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error('Monolith:', e.message); return reflex(s, l) }); x.about = s.tables
  },
  cash(s, a, x) { const where = a.where === 'broker' ? 'broker' : 'terminal', hot = S.alarm(s) === 3; s.note = { cash: need(S.cash(s, where), 'You have no chips on you'), where, hot }; chose(s, x, 'again', 'leave') },
  borrow(s, a) { const n = need(S.borrow(s, a.n), 'Nobody will lend you more'); s.lent = true; s.note = { lent: n }; if (s.mono) s.mono.lend = 0 },
  ride(s, a, x) { need(S.ride(s), 'You can’t pay the fare'); chose(s, x, 'again', 'leave'); done(s, x) },
  home(s, a, x) { if (s.where === 'table') throw bad('Get up first'); if (s.where === 'street') { chose(s, x, 'again', 'leave'); done(s, x) } },
  next(s, a, x) { S.next(s); x.end = null },
}
// ---- what Monolith reads
const chose = (s, x, kind, what) => { const r = made(s, kind, what, clock(s) / NIGHT); if (!r) return; (x.pages ??= []).push(r.page); if (r.tell) { (s.tells ??= []).push(r.tell); s.told = [...(s.told ?? []), r.tell].slice(-12) } }
/** One stretch of street, taken high or low. The next one is a new question. */
function crossed(s, x, i, how) { s.roads ??= []; if (s.roads.includes(i)) return; s.roads.push(i); chose(s, x, 'road', how); if (s.roads.length < ROADS.length) x.read = [...(x.read ?? []), ...open(s, 'road')] }
const sealed = (c, s, kind) => Promise.race([guess(c.souls, S.load(S.save(s)), kind, clock(s) / NIGHT), new Promise((ok) => setTimeout(() => ok(null), 6000).unref())])
/** Everything about Pinecone happens behind the player's back: the night never waits for it, and goes on without it. */
function read(c, id, s, x) {
  const fail = (e) => console.error('Souls:', e.message), pages = x.pages ?? [], kinds = [...new Set(x.read ?? [])], like = x.like; x.pages = x.read = x.like = null; if (!c.souls) return
  if (pages.length) c.souls.put(SLICE, pages.map((p) => ({ _id: randomBytes(9).toString('hex'), ...p }))).catch(fail)
  if (kinds.length) Promise.all(kinds.map(async (k) => [k, s.open[k], k === 'again' && like ? await like : await sealed(c, s, k)])).then((all) => c.change(id, (p) => { if (!p.shift) return; const now = S.load(p.shift); for (const [k, n, r] of all) if (r && now.open?.[k] === n) now.reads[k] = r; p.shift = S.save(now) })).catch(fail)
}
function done(s, x, late = false) { const had = { rc: s.rc + s.vault, chips: s.chips, found: s.found, tables: s.tables, air: s.air || 0 }; x.floor = null; const r = late ? S.late(s) : S.home(s); x.end = { ...r, had, left: s.rc }; s.began = null; s.mono = null; (s.past ??= []).push({ shift: s.shift, rc: s.rc, debt: s.debt }) }

/** Everything about the street goes through here. */
export async function shift(c, id, a, ours) {
  const go = Object.hasOwn(GO, a.go ?? 'look') ? GO[a.go ?? 'look'] : null; if (!go) throw bad('Not found', 404); const x = (c.streets ??= new Map()).get(id) ?? {}; c.streets.set(id, x)
  const view = await c.change(id, (p) => {
    const s = p.shift ? S.load(p.shift) : null; x.s = s; if (!s && a.go !== 'begin') return { on: false }; if (s) { s.note = s.tells = null; settle(s, x) }
    const t = x.s; if (!(s && t.over)) { if (KIND[a.go] && x.floor?.kind !== KIND[a.go]) throw bad('You are not at that table', 409); go(t, a, x, c, ours) }
    const now = x.s; delete now.over; now.tag = p.soul ??= randomBytes(6).toString('hex'); p.shift = S.save(now); if (x.pages || x.read) read(c, id, S.load(p.shift), x); return see(now, x)
  })
  if (x.think) { const w = x.think, at = x.about; x.think = null; w.then((d) => c.change(id, (p) => { if (!p.shift) return; const s = S.load(p.shift); if (s.tables !== at || !s.began) return; s.squeeze = d.squeeze || 0; s.mono = { says: String(d.says || '').replace(/\s+/g, ' ').slice(0, 140), lend: s.debt > 700 ? 0 : d.lend || 0, real: !!d.real, n: at }; p.shift = S.save(s) })).catch((e) => console.error('Monolith:', e.message)) }
  if (x.beg) { const w = x.beg, n = x.night; x.beg = null; w.then((d) => c.change(id, (p) => { if (!p.shift) return; const s = S.load(p.shift); if (s.shift !== n) return; settle(s, x); rule(s, d); p.shift = S.save(s) })).catch((e) => console.error('Minister:', e.message)) }
  if (x.plot) { const w = x.plot, n = x.night; x.plot = null; w.then((d) => c.change(id, (p) => { if (!p.shift) return; const s = S.load(p.shift); if (s.shift !== n || !s.rival || s.rival.met) return; s.rival.plan = d; p.shift = S.save(s) })).catch((e) => console.error('Vulture:', e.message)) }
  return view
}
/** What time did to the night since the last look. */
function settle(s, x) {
  if (s.where === 'street') { const n = Math.floor((Math.min(Date.now(), s.began + NIGHT * 1000) - s.air0) / 1000); if (n >= 4) { S.breathe(s, n, smoky(s)); s.air0 += n * 1000 } } else if (s.began) s.air0 = Date.now()
  if (s.where === 'table' && !x.floor) { s.where = 'street'; s.chips = Math.max(0, s.chips); s.tables++ } // the machine slept in the middle of a game: the chips come back
  if ((s.where === 'street' || s.where === 'table') && left(s) <= 0) { if (x.floor) S.rise(s, x.floor.leave()); done(s, x, true); s.over = true }
}
export function see(s, x = {}) {
  const c = S.CITIES[s.city], out = s.darkAt != null && s.began ? { at: s.darkAt - clock(s), long: s.city === 'delhi' ? 26 : DARK, kind: s.forecast.trouble } : null
  return { on: true, city: s.city, name: c.name, cities: OPEN.map((k) => ({ id: k, name: S.CITIES[k].name, games: S.CITIES[k].games })), shift: s.shift, where: s.where, rc: s.rc, vault: s.vault, chips: s.chips, stake: s.stake, kala: s.kala, tier: Math.round(s.tier), rank: S.rank(s), heat: Math.round(s.heat), alarm: S.alarm(s), tables: s.tables, seats: S.SEATS, greed: S.greed(s), debt: s.debt, missed: s.missed, bounty: s.bounty, forecast: s.forecast, tax: S.tax(s), toll: S.toll(s, 'corridor'), fare: S.fare(s), cut: Math.min(0.35, Math.max(0.15, s.forecast.cut + 0.03 * s.tables)), left: left(s) * 1000, night: NIGHT * 1000, mods: s.mods, gun: !!s.gun, ammo: s.ammo || 0, arms: { gun: S.GUN, box: S.BOX, n: S.BULLETS }, sold: S.STREET, vest: !!s.vest, coat: !!s.coat, planted: !!s.planted, filter: !!s.filter, eased: !!s.eased, desk: s.city === 'delhi' && s.began ? desk(s) : null, parcel: !!s.parcel, job: !!s.job, pays: S.JOB, tells: s.tells ?? [], told: s.where === 'over' ? s.told ?? [] : undefined, mind: s.mind ?? null, sealed: Object.keys(s.reads ?? {}).filter((k) => s.reads[k].pick), scan: S.SCAN, opened: s.opened || [], took: !!s.took, rival: s.rival && s.began ? { at: s.rival.at, met: !!s.rival.met, says: s.rival.plan?.says ?? hunch(s).says, real: !!s.rival.plan?.real, last: memory(s).at(-1) ?? null, times: (s.known ?? []).length } : null, shop: Object.fromEntries(Object.entries(S.MODS).filter(([, m]) => m.at === 'street' || c.games.includes(m.at))), dark: out, x: s.x, z: s.z, taken: s.taken || [], note: s.note, mono: s.mono || null, thinking: !!x.think, floor: s.where === 'table' && x.floor ? x.floor.view() : null, end: s.where === 'over' ? x.end || null : null, past: (s.past || []).slice(-7) }
}
