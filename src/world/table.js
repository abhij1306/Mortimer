// One visitor's lives in the city, kept on the server. The visitor is Mortimer; every other named agent, and the House, is an AI that thinks for itself.
// The others start thinking the moment a morning begins. Whoever gets a letter from Mortimer thinks again before the day is played.
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { pocket } from '../agent/door.js'
import { begin, cast, named, choose, rule, pass, send, over, save, load, learned, ending, tip, net, living, DAYS, GOAL, LOOK, WATCH } from './life.js'
import { plan, scheme, habit, rough } from './minds.js'

const SHARE = 0.001, MOST = 0.008, SLOW = 25_000, A_DAY = 400
const bad = (m, http = 400) => Object.assign(new Error(m), { http }), today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)
const idOf = (key) => createHash('sha256').update(`city ${key}`).digest('hex').slice(0, 40), ME = 'Mortimer'

export class Table {
  constructor({ dir, purse, client, limits, minds = null, awake = () => {} }) { Object.assign(this, { dir: `${dir}/cities`, purse, client, limits, minds, awake, lines: new Map(), jobs: new Map(), busy: 0 }) }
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
    try { return await (this.minds ? f(null, this.minds) : f({ client: this.client(), purse: mine, perDay: day, model: 'claude-haiku-5-5', effort: 'low' }, { plan, scheme })) } finally { if (!ours) await this.purse.settle(mine.spent - SHARE); if (!--this.busy) this.awake(false) }
  }
  /** What `who` wants to do today, thought out once and kept until the day is played. Null when it can't think. */
  think(p, w, who, ours, letter = '') {
    const tag = `${p.id}:${p.life}:${w.day}:${who}:${letter}`; if (this.jobs.has(tag)) return this.jobs.get(tag)
    const own = load(save(w)), job = Promise.race([this.thought(ours, (ai, m) => (who === 'The House' ? m.scheme(own, ai) : m.plan(own, named(own, who), ai))), new Promise((ok) => setTimeout(() => ok(null), SLOW).unref())]).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error(`City, ${who}:`, e.message); return null })
    this.jobs.set(tag, job); setTimeout(() => this.jobs.delete(tag), 20 * 60_000).unref(); return job
  }
  wake(p, ours) { if (!p.world) return; const w = load(p.world); if (over(w)) return; for (const a of cast(w)) if (a.alive && a.name !== ME) this.think(p, w, a.name, ours); this.think(p, w, 'The House', ours) }
  view(p) {
    const base = { life: p.life, record: p.record.slice(-6), days: DAYS, goal: GOAL, prices: { look: LOOK, watch: WATCH } }; if (!p.world) return { ...base, on: false }
    const w = load(p.world), a = named(w, ME), done = over(w), k = learned(w, a), r1 = (x) => Math.round(x * 10) / 10
    const last = w.day ? { by: a.by || {}, plan: a.plan, got: a.got, hand: a.hand && { ...a.hand, seats: a.hand.seats.map((s) => ({ ...s, cards: s.me || (s.in && a.hand.shown) ? s.cards : null, lied: a.hand.shown && s.in ? s.lied : null })) }, cash: a.leave || 0, think: a.sharp || 0, news: w.plant < 1 ? 'down' : w.plant > 1 ? 'up' : null, paid: w.paid?.to === ME ? w.paid : null } : null
    return { ...base, on: true, day: w.day, over: done, broken: w.broken, you: { coins: r1(a.coins), power: r1(a.power), debt: r1(a.debt), worth: r1(net(a, w.broken != null)), alive: a.alive, owner: a.owner }, last,
      letters: a.mail, sent: a.sent, others: cast(w).filter((x) => x !== a).map((x) => ({ name: x.name, alive: x.alive, how: x.alive ? rough(net(x)) : 'dead', said: x.said || '' })),
      house: { says: w.word, cut: Math.round(w.r.cut * 100), queue: w.queue || 0 }, city: { alive: living(w).length, of: w.agents.length }, price: (w.tape || [1]).slice(-15), lean: w.lean || 0, pays: w.pays || null, busy: w.busy || null, intel: k && { ...k, need: Number.isFinite(k.need) ? k.need : null },
      history: w.history.map((h) => ({ day: h.day, you: h.worth[ME], alive: h.alive })),
      end: done ? { ...ending(w, a), others: cast(w).filter((x) => x !== a).map((x) => ({ name: x.name, ...ending(w, x) })), secrets: (w.letters || []).filter((m) => m.from !== ME && m.to !== ME), took: Math.round(w.house.profit), alive: living(w).length } : null }
  }
  async act(key, a, { ours = false } = {}) { const f = Object.hasOwn(DO, a.do) ? DO[a.do] : null; if (!f) throw bad('Not found', 404); return f(this, idOf(key), a, ours) }
}

/** What each rival takes into the next life: only what Mortimer did to it, in plain facts. */
function lessons(p, w) {
  const e = ending(w, named(w, ME))
  for (const a of cast(w)) if (a.name !== ME) {
    const mine = (w.letters || []).filter((m) => m.from === ME && m.to === a.name).slice(-3).map((m) => `on day ${m.day} he wrote you "${m.words.slice(0, 110)}"${m.coins ? ` with ${m.coins} coins` : ''}`), you = ending(w, a)
    const line = `Life ${p.life}: ${mine.length ? mine.join('; ') : 'he never wrote to you'}. He ended "${e.how}" worth ${Math.round(e.worth)}. You ended "${you.how}" worth ${Math.round(you.worth)}.`
    p.past[a.name] = [...(p.past[a.name] || []), line].slice(-4)
  }
}
const quota = (p, ours) => { if (p.day !== today()) Object.assign(p, { day: today(), n: 0 }); if (!ours && ++p.n > A_DAY) throw bad('The city needs some rest. Come back tomorrow.', 429) }
const DO = {
  async home(c, id, a, ours) { const p = await c.read(id); c.wake(p, ours); return c.view(p) },
  /** A new life: a new city, the same rivals, who remember the last ones. */
  async start(c, id, a, ours) {
    const p = await c.change(id, (p) => { quota(p, ours); if (p.world && !over(load(p.world)) && !a.sure) throw bad('You are still alive in there'); p.life++; const w = begin(randomBytes(4).readUInt32BE()); for (const x of cast(w)) x.past = p.past[x.name] || []; p.world = save(w); return p }); c.wake(p, ours); return c.view(p)
  },
  /** Plays one day. */
  async day(c, id, a, ours) {
    const p = await c.change(id, async (p) => {
      quota(p, ours); if (!p.world) throw bad('There is no city yet'); const w = load(p.world); if (over(w)) throw bad('That life is over'); if (a.day !== w.day) throw bad('That day has passed', 409)
      const me = named(w, ME), clean = load(save(w)); choose(w, me, a.plan || {}); const post = me.post; me.post = []; const told = new Map()
      for (const m of post) if (send(w, me, m)) told.set(m.to, JSON.stringify(m))
      const minds = [...cast(w).filter((x) => x.alive && x !== me).map((x) => x.name), 'The House']
      const plans = await Promise.all(minds.map((who) => { const heard = told.has(who); return c.think(p, heard ? w : clean, who, ours, heard ? told.get(who) : '') })); let slow = 0
      minds.forEach((who, i) => { if (who === 'The House') { if (plans[i]) rule(w, plans[i]) } else if (plans[i]) choose(w, named(w, who), plans[i]); else { habit(w, named(w, who)); slow++ } })
      pass(w); w.plain = slow; if (over(w)) { lessons(p, w); const e = ending(w, me); p.record.push({ life: p.life, how: e.how, worth: Math.round(e.worth), day: w.day, won: e.won }); p.record = p.record.slice(-20) }
      p.world = save(w); return p
    })
    c.wake(p, ours); return c.view(p)
  },
  async forget(c, id) { return c.view(await c.change(id, (p) => { Object.assign(p, { life: 0, world: null, past: {}, record: [] }); return p })) },
}
