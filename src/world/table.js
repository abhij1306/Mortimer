// One visitor's lives in the city, kept on the server. The visitor is Mortimer; every other named agent, and the House, is an AI that thinks for itself.
// The others start thinking the moment a morning begins. Whoever gets a letter from Mortimer thinks again before the day is played.
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { pocket } from '../agent/door.js'
import { begin, cast, named, choose, rule, pass, send, over, save, load, learned, ending, tip, net, living, DAYS, GOAL, START, SCALE, C, LOOK, WATCH } from './life.js'
import { plan, scheme, habit, rough, bet, answer } from './minds.js'
import { Room } from './room.js'
import { shift } from './street.js'
import { pinecone } from './souls.js'

const SHARE = 0.001, MOST = 0.008, SLOW = 25_000, A_DAY = 400, LETTERS = 8
const bad = (m, http = 400) => Object.assign(new Error(m), { http }), today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)
const idOf = (key) => createHash('sha256').update(`city ${key}`).digest('hex').slice(0, 40), ME = 'Mortimer'

export class Table {
  constructor({ dir, purse, client, limits, minds = null, awake = () => {}, live = {}, souls = pinecone() }) { Object.assign(this, { dir: `${dir}/cities`, purse, client, limits, minds, awake, live, souls, rooms: new Map(), writing: new Map(), lines: new Map(), jobs: new Map(), busy: 0 }) }
  async read(id) { try { return JSON.parse(await readFile(`${this.dir}/${id}.json`, 'utf8')) } catch (e) { if (e.code !== 'ENOENT') throw e; return { id, life: 0, world: null, past: {}, record: [], day: '', n: 0 } } }
  /** One change at a time for each visitor. */
  change(id, f) {
    const line = (this.lines.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => { const p = await this.read(id), out = await f(p); await mkdir(this.dir, { recursive: true }); await writeFile(`${this.dir}/${id}.new`, JSON.stringify(p), { mode: 0o600 }); await rename(`${this.dir}/${id}.new`, `${this.dir}/${id}.json`); return out })
    this.lines.set(id, line); line.catch(() => {}).finally(() => { if (this.lines.get(id) === line) this.lines.delete(id) }); return line
  }
  /** Pays for one thought out of the visitors' money, and gives back what it didn't use. */
  async thought(ours, f) {
    const { visitors, day } = this.limits(); if (!this.minds && !this.client()) throw bad('no mind', 503)
    if (!ours && !(await this.purse.reserve(SHARE, { door: visitors, day }))) throw bad('no money', 429)
    const mine = pocket(this.purse, MOST); this.busy++; this.awake(true)
    try { return await (this.minds ? f(null, this.minds) : f({ client: this.client(), purse: mine, perDay: day, model: 'claude-haiku-5-5', effort: 'low' }, { plan, scheme, bet, answer })) } finally { if (!ours) await this.purse.settle(mine.spent - SHARE); if (!--this.busy) this.awake(false) }
  }
  /** What `who` wants to do today, thought out once and kept until the day is played. Null when it can't think. */
  think(p, w, who, ours, letter = '') {
    const tag = `${p.id}:${p.life}:${w.day}:${who}:${letter}`; if (this.jobs.has(tag)) return this.jobs.get(tag)
    const own = load(save(w)), job = Promise.race([this.thought(ours, (ai, m) => (who === 'The House' ? m.scheme(own, ai) : m.plan(own, named(own, who), ai))), new Promise((ok) => setTimeout(() => ok(null), SLOW).unref())]).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error(`City, ${who}:`, e.message); return null })
    this.jobs.set(tag, job); setTimeout(() => this.jobs.delete(tag), 20 * 60_000).unref(); return job
  }
  wake(p, ours) { if (!p.world) return; const w = load(p.world); if (over(w)) return; for (const a of cast(w)) if (a.alive && a.name !== ME) this.think(p, w, a.name, ours); this.think(p, w, 'The House', ours) }
  /** Changes the city of one visitor, and keeps the room he is in up to date. */
  world(id, f) { return this.change(id, async (p) => { if (!p.world) throw bad('There is no city yet'); const w = load(p.world); await f(w, p); p.world = save(w); const r = this.rooms.get(id); if (r) r.w = w; return p }) }
  empty(id) { const r = this.rooms.get(id); if (!r) return; r.done = r.over = r.quit = true; clearInterval(r.beat); r.turn?.(); this.rooms.delete(id) }
  /** A night is over: what happened on the floors goes into everybody's memory. */
  async closed(id, room) {
    await this.world(id, (w, p) => {
      const me = named(w, ME), s = room.sum, say = (n) => `${n >= 0 ? 'won' : 'lost'} ${Math.abs(n)}`; p.shut = `${p.life}:${w.day}`; me.night = { ...s }; if (w.tape) w.tape[w.tape.length - 1] = room.market.ticks.at(-1)
      me.felt = `Live on the floors: poker ${say(s.poker)}, market ${say(s.market)}, roulette ${say(s.wheel)}, blackjack ${say(s.jack)}.`
      for (const a of cast(w)) if (room.felt[a.name] != null) a.felt = `You sat at a poker table with Mortimer and ${say(room.felt[a.name])}; he ${say(s.poker)} there.`
    }); this.rooms.delete(id)
  }
  view(p) {
    const base = { life: p.life, record: p.record.slice(-6), days: DAYS, goal: GOAL * SCALE, start: START * SCALE, prices: { look: LOOK, watch: WATCH } }; if (!p.world) return { ...base, on: false }
    const w = load(p.world), a = named(w, ME), done = over(w), k = learned(w, a), c = (x) => Math.round(x * SCALE), room = this.rooms.get(p.id), mail = (w.letters || []).filter((m) => m.from === ME || m.to === ME).map((m) => ({ from: m.from, to: m.to, coins: c(m.coins), words: m.words, day: m.day }))
    const last = w.day ? { night: a.night || {}, cash: a.leave || 0, news: w.plant < 1 ? 'down' : w.plant > 1 ? 'up' : null } : null
    return { ...base, on: true, day: w.day, phase: done ? 'end' : room ? 'night' : p.shut === `${p.life}:${w.day}` ? 'close' : 'morning', live: room?.view() ?? null, over: done, broken: w.broken, you: { coins: c(a.coins), power: c(a.power), debt: c(a.debt), worth: c(net(a, w.broken != null)), alive: a.alive, owner: a.owner }, tonight: a.night || null, last,
      mail, writes: LETTERS - (p.wrote === `${p.life}:${w.day}` ? p.letters : 0), writing: [...(this.writing.get(p.id) ?? [])], others: cast(w).filter((x) => x !== a).map((x) => ({ name: x.name, alive: x.alive, how: x.alive ? rough(net(x)) : 'dead', said: x.said || '' })),
      house: { says: w.word, cut: Math.round(w.r.cut * 100), queue: w.queue || 0 }, city: { alive: living(w).length, of: w.agents.length }, price: (w.tape || [1]).slice(-15), lean: w.lean || 0, intel: k && { need: Number.isFinite(k.need) ? c(k.need) : null, ours: c(k.ours), side: k.side, gap: k.gap, watched: k.watched && { ...k.watched, coins: c(k.watched.coins), power: c(k.watched.power), debt: c(k.watched.debt), sent: k.watched.sent.map((m) => ({ ...m, coins: c(m.coins) })) } },
      history: w.history.map((h) => ({ day: h.day, you: c(h.worth[ME]), alive: h.alive })),
      end: done ? { ...ending(w, a), worth: c(ending(w, a).worth), others: cast(w).filter((x) => x !== a).map((x) => ({ name: x.name, ...ending(w, x), worth: c(ending(w, x).worth) })), secrets: (w.letters || []).filter((m) => m.from !== ME && m.to !== ME).map((m) => ({ ...m, coins: c(m.coins) })), took: c(w.house.profit), alive: living(w).length } : null }
  }
  async act(key, a, { ours = false } = {}) { const f = Object.hasOwn(DO, a.do) ? DO[a.do] : null; if (!f) throw bad('Not found', 404); return f(this, idOf(key), a, ours) }
}

/** What each rival takes into the next life: only what Mortimer did to it, in plain facts. */
function lessons(p, w) {
  const e = ending(w, named(w, ME))
  for (const a of cast(w)) if (a.name !== ME) {
    const mine = (w.letters || []).filter((m) => m.from === ME && m.to === a.name).slice(-3).map((m) => `on day ${m.day} he wrote you "${m.words.slice(0, 110)}"${m.coins ? ` with ${C(m.coins)} coins` : ''}`), you = ending(w, a)
    const line = `Life ${p.life}: ${mine.length ? mine.join('; ') : 'he never wrote to you'}. He ended "${e.how}" worth ${C(e.worth)}. You ended "${you.how}" worth ${C(you.worth)}.`
    p.past[a.name] = [...(p.past[a.name] || []), line].slice(-4)
  }
}
const quota = (p, ours) => { if (p.day !== today()) Object.assign(p, { day: today(), n: 0 }); if (!ours && ++p.n > A_DAY) throw bad('The city needs some rest. Come back tomorrow.', 429) }
const DO = {
  /** The Shift: one night in a city that only rises after dark. */
  async shift(c, id, a, ours) { if (a.go === 'begin' || a.go === 'leave' || a.go === 'sit') await c.change(id, (p) => quota(p, ours)); return shift(c, id, a, ours) },
  async home(c, id, a, ours) { const p = await c.read(id); c.wake(p, ours); return c.view(p) },
  /** A new life: a new city, the same rivals, who remember the last ones. */
  async start(c, id, a, ours) {
    const p = await c.change(id, (p) => { quota(p, ours); if (p.world && !over(load(p.world)) && !a.sure) throw bad('You are still alive in there'); c.empty(id); p.life++; const w = begin(randomBytes(4).readUInt32BE()); for (const x of cast(w)) x.past = p.past[x.name] || []; p.world = save(w); p.shut = ''; return p }); c.wake(p, ours); return c.view(p)
  },
  /** The doors open, and the clock starts. */
  async open(c, id, a, ours) {
    if (!c.rooms.has(id)) { const p = await c.change(id, (p) => { quota(p, ours); if (!p.world) throw bad('There is no city yet'); const w = load(p.world); if (over(w)) throw bad('That life is over'); if (p.shut === `${p.life}:${w.day}`) throw bad('The floors are closed for tonight', 409); if (!c.rooms.has(id)) c.rooms.set(id, new Room(c, id, w, { ours, life: p.life, seed: randomBytes(4).readUInt32BE(), ...c.live, plans: cast(w).filter((x) => x.alive && x.name !== ME).map((x) => [x.name, c.think(p, w, x.name, ours)]) })); return p }); return c.view(p) }
    return c.view(await c.read(id))
  },
  /** Everything that happens on the floors. Answers with what is on the tables right now. */
  async live(c, id, a) {
    const r = c.rooms.get(id); if (!r) return { gone: true }
    const f = { look: null, sit: () => r.sitDown(a), leave: () => r.stand(), move: () => r.move(a), say: () => r.say(a.words), order: () => r.order(a), sell: () => r.sell(), spin: () => r.spin(a), deal: () => r.sit21(a), hit: () => r.card('hit'), stand: () => r.card('stand'), double: () => r.card('double'), shut: () => r.shut(true) }[a.go ?? 'look']
    if (f === undefined) throw bad('Not found', 404); await f?.(); const v = r.done ? { gone: true } : r.view(); return { ...v, letters: r.w.letters?.length ?? 0 }
  },
  /** A letter goes out now, and whoever gets it answers now. */
  async write(c, id, a, ours) {
    const words = String(a.words ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), to = String(a.to), coins = Math.max(0, Math.floor(+a.coins || 0)); if (!words && !coins) throw bad('An empty letter says nothing')
    const p = await c.world(id, (w, p) => {
      const me = named(w, ME), room = c.rooms.get(id), at = `${p.life}:${w.day}`; if (over(w)) throw bad('That life is over'); if (p.wrote !== at) Object.assign(p, { wrote: at, letters: 0 }); if (p.letters >= LETTERS) throw bad('No more letters today'); if (coins > (room ? room.free : Math.floor(me.coins * SCALE))) throw bad('You don’t have that many coins free')
      if (!send(w, me, { to, coins: coins / SCALE, words })) throw bad('Nobody opens that door'); p.letters++
    })
    if (to !== 'The House') {
      const w = load(p.world), day = w.day, on = c.writing.get(id) ?? new Set(); on.add(to); c.writing.set(id, on)
      Promise.race([c.thought(ours, (ai, m) => (m.answer ?? answer)(w, named(w, to), ai)), new Promise((ok) => setTimeout(() => ok(null), 15_000).unref())]).then((d) => d && c.world(id, (w) => { const x = named(w, to); if (w.day !== day || !x?.alive || over(w)) return; if (d.note) x.note = `${x.note ? `${x.note} ` : ''}${String(d.note)}`.replace(/\s+/g, ' ').slice(-420); if (d.words || d.coins) send(w, x, { to: ME, coins: Math.min(d.coins || 0, x.coins * 0.5), words: String(d.words || '').replace(/\s+/g, ' ').slice(0, 200) }) })).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error(`Letter, ${to}:`, e.message) }).finally(() => { on.delete(to) })
    }
    return c.view(await c.read(id))
  },
  /** The night ends: the window, some thinking, and sleep. */
  async day(c, id, a, ours) {
    await c.rooms.get(id)?.shut(true)
    const p = await c.change(id, async (p) => {
      quota(p, ours); if (!p.world) throw bad('There is no city yet'); const w = load(p.world); if (over(w)) throw bad('That life is over'); if (a.day !== w.day) throw bad('That day has passed', 409)
      const me = named(w, ME), d = a.plan || {}, mine = (w.letters || []).filter((m) => m.from === ME && m.day === w.day + 1); choose(w, me, { cash: d.cash, think: d.think, watch: d.watch, says: d.says, back: (+d.back || 0) / SCALE })
      const minds = [...cast(w).filter((x) => x.alive && x !== me).map((x) => x.name), 'The House']
      const plans = await Promise.all(minds.map((who) => c.think(p, w, who, ours, mine.filter((m) => m.to === who).map((m) => m.words + m.coins).join('|')))); let slow = 0 // whoever got a letter today thinks again
      minds.forEach((who, i) => { if (who === 'The House') { if (plans[i]) rule(w, plans[i]) } else if (plans[i]) choose(w, named(w, who), plans[i]); else { habit(w, named(w, who)); slow++ } })
      pass(w); w.plain = slow; if (over(w)) { lessons(p, w); const e = ending(w, me); p.record.push({ life: p.life, how: e.how, worth: Math.round(e.worth * SCALE), day: w.day, won: e.won }); p.record = p.record.slice(-20) }
      p.world = save(w); return p
    })
    c.wake(p, ours); return c.view(p)
  },
  async forget(c, id) { c.empty(id); return c.view(await c.change(id, (p) => { Object.assign(p, { life: 0, world: null, past: {}, record: [] }); return p })) },
}
