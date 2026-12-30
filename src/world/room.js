// One night on the floors, played live. The clock runs for everything at once: a trade stays open while the cards are dealt.
// The room only holds what is on the tables right now. Money changes hands in the city itself, the moment a hand, a spin or a trade is finished.
import { cast, named, net, learned, C, SCALE } from './life.js'
import { dice } from './economy.js'
import { worthOf } from './casino.js'
import { deal, act, legal, instinct, chance, plain, called } from './holdem.js'
import { market, tick, worth, bets, spin, sit, hit, double, close, total, LEVER, GAP } from './floor.js'
import { bet } from './minds.js'

export const NIGHT = 180, TURN = 25, BLINDS = [[10, 20], [10, 20], [20, 40], [30, 60], [40, 80], [50, 100], [75, 150]], MOST = [500, 500, 800, 1000, 1500, 2000, 3000]
const ME = 'Mortimer', bad = (m, http = 400) => Object.assign(new Error(m), { http }), whole = (x) => (Number.isFinite(+x) ? Math.floor(+x) : 0), wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
const card = (c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3], text = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

export class Room {
  constructor(c, id, w, { ours = false, life = 1, seed, night = NIGHT, pace = 1, plans = [] }) {
    Object.assign(this, { c, id, w, ours, life, pace, day: w.day, roll: dice(seed), night, began: Date.now(), over: false, done: false, seat: null, hand: null, pos: null, jack: null, wheel: [], talk: [], table: [], story: [], sum: { poker: 0, market: 0, wheel: 0, jack: 0 }, felt: {}, last: null, n: 0 })
    this.level = Math.min(w.day, BLINDS.length - 1); this.market = market((w.tape || [1]).at(-1), worthOf(w), this.roll)
    for (const [name, p] of plans) p.then((d) => { const a = named(this.w, name), size = Math.round((a?.coins || 0) * (d?.trade || 0)); if (size > 20 && !this.over) this.market.orders.push({ t: this.market.t + 4 + Math.floor(this.roll() * Math.max(6, night * 0.6 - this.market.t)), name, side: d.bet === 'down' ? -1 : 1, size: size.toLocaleString('en-US') }) }).catch(() => {})
    this.beat = setInterval(() => this.tock().catch((e) => console.error('Room:', e.message)), 1000); this.beat.unref?.()
  }
  get left() { return Math.max(0, this.night * 1000 - (Date.now() - this.began)) }
  me(w = this.w) { return named(w, ME) }
  /** Coins he can still put on a table, in chips. */
  get free() { return Math.max(0, Math.floor(this.me().coins * SCALE + 1e-6) - (this.seat?.stack ?? 0) - (this.pos?.stake ?? 0) - (this.jack && !this.jack.done ? this.jack.bet : 0)) }
  settle(f) { return this.c.world(this.id, (w, p) => { if (w.day !== this.day || p.life !== this.life) throw bad('That night has passed', 409); f(w, this.me(w)) }) }
  /** Money between Mortimer and the House, in chips. What the House cannot pay, it prints. */
  pay(w, n) { const me = this.me(w), x = n / SCALE; if (x > w.house.coins) { w.ledger.made += x - w.house.coins; w.house.coins = x } w.house.coins -= x; me.coins += x }
  still() { if (this.over) throw bad('The floors are closed for tonight', 409) }

  async tock() {
    if (this.done) return clearInterval(this.beat)
    if (!this.over) { while (this.market.t < Math.min(this.night, Math.floor((Date.now() - this.began) / 1000))) { tick(this.market, this.roll); if (this.pos && !this.pos.busy && worth(this.pos, this.market.ticks.at(-1)) <= 0) await this.sell(true) } if (!this.left) this.shut() }
  }
  /** The bell: no new games. The hand on the table is played to its end. */
  shut(quit = false) {
    this.over = true; if (quit) { this.quit = true; this.turn?.() }
    return (this.closing ??= (async () => {
      if (this.pos) await this.sell(); if (this.jack && !this.jack.done) await this.card('stand', true); await this.loop; this.seat = null
      await this.c.closed(this.id, this); this.done = true; clearInterval(this.beat)
    })())
  }

  // ---- the market
  async order({ side, stake }) {
    this.still(); if (this.pos) throw bad('You already have a trade open'); stake = Math.min(whole(stake), this.free); if (stake < 20) throw bad('The smallest trade is 20 coins')
    this.pos = { side: side === 'down' ? -1 : 1, stake, entry: this.market.ticks.at(-1) * (1 + (side === 'down' ? -GAP : GAP)), t: this.market.t }
  }
  async sell(wiped = false) {
    const p = this.pos; if (!p || p.busy) return; p.busy = true; const raw = Math.round(worth(p, this.market.ticks.at(-1))) - p.stake, gain = raw > 0 ? raw - Math.floor(raw * this.w.r.cut) : raw
    await this.settle((w) => this.pay(w, gain)); this.sum.market += gain; this.last = { floor: 'market', gain, wiped }; this.pos = null
  }

  // ---- roulette
  async spin({ cloth }) {
    this.still(); const b = bets(cloth, MOST[this.level]), all = Object.values(b).reduce((n, x) => n + x, 0); if (!all) throw bad('Put some chips down first'); if (all > this.free) throw bad('You don’t have that many coins free')
    const r = spin(b, this.roll); await this.settle((w) => this.pay(w, r.gain)); this.sum.wheel += r.gain; this.wheel = [...this.wheel, { n: r.n, red: r.red, gain: r.gain, back: r.back, id: ++this.n }].slice(-12)
  }

  // ---- blackjack
  async sit21({ stake }) {
    this.still(); if (this.jack && !this.jack.done) throw bad('Finish this hand first'); stake = Math.min(whole(stake), MOST[this.level]); if (stake < 10) throw bad('The smallest bet is 10'); if (stake > this.free) throw bad('You don’t have that many coins free')
    this.jack = Object.assign(sit(stake, this.roll), { id: ++this.n }); await this.paid21()
  }
  async card(move, late = false) {
    const j = this.jack; if (!late && this.done) throw bad('Closed', 409); if (!j || j.done) throw bad('No cards on the table')
    if (move === 'double') { if (j.me.length !== 2 || this.free < j.bet) throw bad('You can’t double now'); double(j, this.roll) } else if (move === 'hit') hit(j, this.roll); else close(j, this.roll)
    await this.paid21()
  }
  async paid21() { const j = this.jack; if (!j.done || j.paid) return; j.paid = true; await this.settle((w) => this.pay(w, j.gain)); this.sum.jack += j.gain }

  // ---- poker
  sitDown({ buy }) {
    this.still(); if (this.seat) throw bad('You are already sitting'); const bb = BLINDS[this.level][1], n = Math.min(whole(buy), this.free); if (n < bb * 2) throw bad(`You need at least ${bb * 2} coins to sit down`)
    this.seat = { stack: n, away: 0, up: false }; if (!this.playing) { this.playing = true; this.loop = this.play().catch((e) => { if (!e.http) console.error('Table:', e) }).finally(() => { this.playing = false; this.hand = null; this.seat = null }) }
  }
  stand() { if (!this.seat) return; this.seat.up = true; if (!this.hand || this.hand.done) this.seat = null; else this.turn?.() }
  move(m) { const h = this.hand; if (!h || h.done || h.turn !== this.mine || m.n !== h.n) throw bad('It is not your turn', 409); this.turn?.({ move: ['fold', 'raise'].includes(m.move) ? m.move : 'call', to: whole(m.to) }) }
  say(words) { words = text(words, 120); if (words) this.speak(ME, words) }
  speak(who, words) { this.talk = [...this.talk, { who, words, id: ++this.n }].slice(-12) }

  rivals(bb) { // whoever has the money to sit, and the House fills the empty chairs
    const can = cast(this.w).filter((a) => a.name !== ME && a.alive && a.coins * SCALE >= bb * 8).map((a) => a.name); this.table = this.table.filter((n) => can.includes(n)); for (const n of can.sort(() => this.roll() - 0.5)) if (this.table.length < 4 && !this.table.includes(n)) this.table.push(n)
    const all = this.table.map((name) => ({ name, stack: Math.min(Math.floor(named(this.w, name).coins * SCALE), bb * 150) })); for (let i = 1; all.length < 3; i++) all.push({ name: `House ${i}`, stack: bb * 60, bot: true }); return all
  }
  async play() {
    let k = 0; const ms = (n) => wait(n * this.pace)
    while (this.seat && !this.over) {
      const [sb, bb] = BLINDS[this.level]; if (this.seat.up || this.seat.stack < bb) { this.seat = null; break }
      const them = this.rivals(bb), at = Math.min(2, them.length), list = [...them.slice(0, at), { name: ME, stack: this.seat.stack }, ...them.slice(at)]; this.mine = at
      const extra = bb // the House drops a little in every pot, to keep them coming
      const h = this.hand = Object.assign(deal(list, { btn: k++, sb, bb, extra, cut: this.w.r.cut / 2, most: bb * 2, roll: this.roll }), { n: ++this.n, log: [], bots: list.map((s) => !!s.bot) }); await ms(1300)
      while (!h.done) {
        const i = h.turn, s = h.seats[i], street = h.street, from = Date.now(); let d
        if (i === this.mine) d = await this.wantMe(h); else { d = await this.decide(h, i); await ms(Math.max(0, (h.seats[this.mine].in ? 1100 : 450) - (Date.now() - from))) }
        act(h, d.move, d.to); h.log.push(`${s.name} ${s.did}`); if (d.say && i !== this.mine && (this.talk.at(-1)?.who === ME || (this.talk.at(-1)?.who !== s.name && this.roll() < 0.35))) this.speak(s.name, text(d.say, 90))
        if (!h.done && h.street !== street) { h.log.push(`Board: ${h.board.map(card).join(' ')}`); await ms(800) }
      }
      await this.finish(h); await ms(h.shown ? 5500 : 2600); if (this.seat && (this.seat.up || this.seat.away > 1)) this.seat = null
    }
  }
  wantMe(h) {
    if (this.quit || this.seat?.up) return { move: legal(h).check ? 'call' : 'fold' }
    return new Promise((ok) => { this.until = Date.now() + TURN * 1000; const t = setTimeout(() => { if (this.seat) this.seat.away++; this.turn({ move: legal(h).check ? 'call' : 'fold', late: true }) }, TURN * 1000); this.turn = (d) => { clearTimeout(t); this.turn = this.until = null; if (d && !d.late && this.seat) this.seat.away = 0; ok(d ?? { move: legal(h).check ? 'call' : 'fold' }) } })
  }
  async decide(h, i) {
    const name = h.seats[i].name, e = chance(h, i, this.roll), rule = instinct(h, i, this.roll, e); if (h.bots[i] || !h.seats[this.mine].in || plain(h, i, e)) return rule
    const a = named(this.w, name), d = await Promise.race([this.c.thought(this.ours, (ai, m) => (m.bet ?? bet)(a, this.spot(h, i, e), ai)), wait(7000)]).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error(`Table, ${name}:`, e.message); return null })
    if (!d) return { ...rule, dumb: true }; this.minds = (this.minds || 0) + 1; return { move: d.move === 'check' ? 'call' : d.move, to: Math.round(d.to || 0), say: d.say }
  }
  spot(h, i, e) {
    const s = h.seats[i], can = legal(h, i), street = ['before the flop', 'on the flop', 'on the turn', 'on the river'][h.street]
    return [`Night ${this.day + 1}. Blinds ${h.sb} and ${h.bb}. ${street}. Board: ${h.board.map(card).join(' ') || 'nothing yet'}. Pot: ${h.pot}.`, `YOUR CARDS: ${s.cards.map(card).join(' ')} (${called([...s.cards, ...h.board])}). Your chance: ${Math.round(e * 100)}% against ${h.seats.filter((x) => x.in).length - 1} still in, where an even share is ${Math.round(100 / h.seats.filter((x) => x.in).length)}%. You have ${s.stack} chips left.`,
      `TO PLAY: ${can.check ? 'you may check' : `calling costs ${can.owe}, into a pot of ${h.pot}`}. ${can.raise ? `A raise must be to at least ${can.min} and at most ${can.max}.` : 'You cannot raise.'}`,
      `THE TABLE, in seat order\n${h.seats.map((x, k) => `${x.name}${k === i ? ' (you)' : ''}${k === h.btn ? ', dealer button' : ''}: ${x.in ? `${x.stack} chips behind, ${x.put} put in this hand` : 'folded'}`).join('\n')}`, `THIS HAND\n${h.log.join('\n') || 'Nobody has acted yet.'}`,
      this.story.length ? `EARLIER HANDS TONIGHT\n${this.story.slice(-5).join('\n')}` : '', this.talk.length ? `SAID AT THE TABLE\n${this.talk.slice(-6).map((t) => `${t.who}: "${t.words}"`).join('\n')}` : ''].filter(Boolean).join('\n\n')
  }
  async finish(h) {
    await this.settle((w) => { let house = h.rake - h.extra; h.seats.forEach((s, i) => { const d = s.stack - s.had; if (h.bots[i]) house += d; else named(w, s.name).coins += d / SCALE }); house /= SCALE; if (w.house.coins + house < 0) { w.ledger.made -= w.house.coins + house; w.house.coins = 0 } else w.house.coins += house })
    const me = h.seats[this.mine]; this.sum.poker += me.stack - me.had; if (this.seat) this.seat.stack = me.stack
    for (const s of h.seats) if (s.name !== ME) this.felt[s.name] = (this.felt[s.name] || 0) + s.stack - s.had
    const won = h.seats.filter((s) => s.won); this.story.push(`${won.map((s) => s.name).join(' and ')} won ${won.reduce((n, s) => n + s.won, 0)}${h.shown ? ` with ${won[0].has}. Shown: ${h.seats.filter((s) => s.in).map((s) => `${s.name} ${s.cards.map(card).join(' ')}`).join(', ')}` : ', nobody called, cards not shown'}.`)
  }

  view() {
    const me = this.me(), h = this.hand, m = this.market, mark = this.pos ? Math.round(worth(this.pos, m.ticks.at(-1))) - this.pos.stake : 0, j = this.jack, my = h?.seats[this.mine], turn = h && !h.done && h.turn === this.mine && this.turn ? legal(h) : null
    return { left: this.left, night: this.night, over: this.over, done: this.done, free: this.free, coins: Math.floor(me.coins * SCALE), worth: Math.round(net(me) * SCALE) + mark, level: { blinds: BLINDS[this.level], most: MOST[this.level] }, sum: this.sum, talk: this.talk,
      seat: this.seat && { stack: h && !h.done && my.name === ME ? my.stack : this.seat.stack },
      hand: h && { n: h.n, street: h.street, board: h.board, pot: h.pot, extra: h.extra, btn: h.btn, turn: h.turn, me: this.mine, done: h.done, shown: h.shown, rake: h.rake, bb: h.bb, can: turn, left: turn && this.until ? this.until - Date.now() : null, mine: my.in ? called([...my.cards, ...h.board]) : '',
        seats: h.seats.map((s, i) => ({ name: s.name, stack: s.stack, bet: s.bet, in: s.in, allin: s.allin, did: s.did, won: s.won || 0, has: s.has, cards: i === this.mine || (h.done && h.shown && s.in) ? s.cards : null })) },
      market: { price: m.ticks.slice(-120).map((x) => +(x * 100).toFixed(2)), news: m.news.slice(-5), lever: LEVER, pos: this.pos && { side: this.pos.side, stake: this.pos.stake, entry: +(this.pos.entry * 100).toFixed(2), gain: mark, ago: m.t - this.pos.t } }, last: this.last,
      wheel: this.wheel, jack: j && { id: j.id, bet: j.bet, me: j.me, him: j.done ? j.him : [j.him[0], null], mine: total(j.me).n, his: j.done ? total(j.him).n : null, done: j.done, gain: j.gain, how: j.how, double: !j.done && j.me.length === 2 && this.free >= j.bet } }
  }
}
