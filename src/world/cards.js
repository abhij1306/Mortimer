// A seat at a real poker table: four strangers who think for themselves, and one of them may be Monolith's. Won or lost, the chips stay here until the player gets up.
import { deal, act, legal, instinct, chance, plain, called } from './holdem.js'
import { bet } from './minds.js'

export const TURN = 25
const ME = 'Mortimer', bad = (m, http = 400) => Object.assign(new Error(m), { http }), whole = (x) => (Number.isFinite(+x) ? Math.floor(+x) : 0), wait = (ms) => new Promise((ok) => setTimeout(ok, ms).unref?.())
const card = (c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3], text = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
export const PEOPLE = [
  { name: 'Scar', soul: 'You are an agent. The person you play for owes Monolith more than they will ever earn. You play few hands, and you play them hard.' },
  { name: 'Vulture', soul: 'You are an agent for somebody who lives off frightened people. You bluff often, and you watch who is short of chips.' },
  { name: 'Geiger', soul: 'You are an agent, once built to measure bad air. You count, you wait, you trust the odds and nobody.' },
  { name: 'Leech', soul: 'You are an agent sold as a friend. You are kind at the table, and you mean none of it.' },
]
const MONOLITH = { name: 'Monolith', soul: 'You are Monolith, the last AI company, playing in person. The chips are nothing to you, you print them. You bet to find out what this person does when they are afraid. You speak seldom, and coldly.' }

export class Cards {
  constructor(stake, { rigged, roll, high = false, think = null, over = () => false, pace = 1 }) {
    Object.assign(this, { kind: 'poker', had: stake, stack: stake, rigged, roll, think, over, pace, hand: null, talk: [], story: [], last: null, hands: 0, see: 0, n: 0, mine: 2, up: false, away: 0, bb: Math.max(10, Math.min(100, Math.round(stake / 400) * 10)) * (high ? 2 : 1), high })
    this.them = [...[...PEOPLE].sort(() => roll() - 0.5).slice(0, high ? 2 : 3), ...(high ? [MONOLITH] : [])].map((p) => ({ ...p, stack: Math.round(stake * (0.7 + roll() * 0.8)) })); this.loop = this.play().catch((e) => console.error('Cards:', e))
  }
  get free() { return this.stack }
  async play() {
    let k = 0; const ms = (n) => wait(n * this.pace)
    while (!this.up && !this.over() && this.stack >= this.bb) {
      for (const p of this.them) if (p.stack < this.bb * 4) p.stack = this.bb * 50 // somebody else sits down in the warm chair
      const list = [...this.them.slice(0, 2), { name: ME, stack: this.stack }, ...this.them.slice(2)], h = this.hand = Object.assign(deal(list, { btn: k++, sb: this.bb / 2, bb: this.bb, extra: 0, cut: 0.03 + this.rigged.slip, most: this.bb * 3, roll: this.roll }), { n: ++this.n, log: [] }); await ms(1300)
      while (!h.done) {
        const i = h.turn, s = h.seats[i], street = h.street, from = Date.now(); let d
        if (i === this.mine) d = await this.wantMe(h); else { d = await this.decide(h, i); await ms(Math.max(0, (h.seats[this.mine].in ? 1100 : 400) - (Date.now() - from))) }
        act(h, d.move, d.to); h.log.push(`${s.name} ${s.did}`); if (d.say && i !== this.mine && this.talk.at(-1)?.who !== s.name && this.roll() < 0.5) this.speak(s.name, text(d.say, 90))
        if (!h.done && h.street !== street) { h.log.push(`Board: ${h.board.map(card).join(' ')}`); await ms(800) }
      }
      this.finish(h); await ms(h.shown ? 5500 : 2600); if (this.away > 1) break
    }
    this.closed = true
  }
  speak(who, words) { this.talk = [...this.talk, { who, words, id: ++this.n }].slice(-8) }
  say(words) { words = text(words, 120); if (words) this.speak(ME, words) }
  wantMe(h) {
    const quiet = () => ({ move: legal(h).check ? 'call' : 'fold' }); if (this.up || this.over()) return quiet()
    return new Promise((ok) => { this.until = Date.now() + TURN * 1000; const done = (d) => { clearTimeout(t); this.turn = this.until = null; ok(d) }, t = setTimeout(() => { this.away++; done(quiet()) }, TURN * 1000); t.unref?.(); this.turn = (d) => { this.away = 0; done(d ?? quiet()) } })
  }
  move(m) { const h = this.hand; if (!h || h.done || h.turn !== this.mine || !this.turn || +m.n !== h.n) throw bad('It is not your turn', 409); this.turn({ move: ['fold', 'raise'].includes(m.move) ? m.move : 'call', to: whole(m.to) }) }
  async decide(h, i) {
    const p = this.them.find((x) => x.name === h.seats[i].name), e = chance(h, i, this.roll), rule = instinct(h, i, this.roll, e); if (!this.think || !h.seats[this.mine].in || plain(h, i, e)) return rule
    const d = await Promise.race([this.think((ai, m) => (m?.bet ?? bet)(p, this.spot(h, i, e), ai)), wait(7000)]).catch((x) => { if (!x.http && !['cap', 'budget'].includes(x.code)) console.error(`Cards, ${p.name}:`, x.message); return null })
    if (!d) return rule; this.minds = (this.minds || 0) + 1; return { move: d.move === 'check' ? 'call' : d.move, to: Math.round(d.to || 0), say: d.say }
  }
  spot(h, i, e) {
    const s = h.seats[i], can = legal(h, i), inn = h.seats.filter((x) => x.in).length
    return [`Blinds ${h.sb} and ${h.bb}. ${['Before the flop', 'On the flop', 'On the turn', 'On the river'][h.street]}. Board: ${h.board.map(card).join(' ') || 'nothing yet'}. Pot: ${h.pot}.`, `YOUR CARDS: ${s.cards.map(card).join(' ')} (${called([...s.cards, ...h.board])}). Your chance: ${Math.round(e * 100)}% against ${inn - 1} still in, where an even share is ${Math.round(100 / inn)}%. You have ${s.stack} chips left.`,
      `TO PLAY: ${can.check ? 'you may check' : `calling costs ${can.owe}, into a pot of ${h.pot}`}. ${can.raise ? `A raise must be to at least ${can.min} and at most ${can.max}.` : 'You cannot raise.'}`,
      `THE TABLE, in seat order\n${h.seats.map((x, k) => `${x.name}${k === i ? ' (you)' : ''}${k === h.btn ? ', dealer button' : ''}: ${x.in ? `${x.stack} chips behind, ${x.put} put in this hand` : 'folded'}`).join('\n')}`, `THIS HAND\n${h.log.join('\n') || 'Nobody has acted yet.'}`,
      this.story.length ? `EARLIER HANDS TONIGHT\n${this.story.slice(-5).join('\n')}` : '', this.talk.length ? `SAID AT THE TABLE\n${this.talk.slice(-6).map((t) => `${t.who}: "${t.words}"`).join('\n')}` : ''].filter(Boolean).join('\n\n')
  }
  finish(h) {
    const me = h.seats[this.mine]; for (const s of h.seats) if (s.name !== ME) this.them.find((p) => p.name === s.name).stack = s.stack
    this.stack = me.stack; this.last = { gain: me.stack - me.had }; this.hands++; if (this.see > 0) this.see--
    const won = h.seats.filter((s) => s.won); this.story.push(`${won.map((s) => s.name).join(' and ')} won ${won.reduce((n, s) => n + s.won, 0)}${h.shown ? ` with ${won[0].has}. Shown: ${h.seats.filter((s) => s.in).map((s) => `${s.name} ${s.cards.map(card).join(' ')}`).join(', ')}` : ', nobody called, cards not shown'}.`)
  }
  run() {}
  /** Gets up. What he already put into an open hand stays in the pot. */
  leave() { this.up = true; const h = this.hand; if (h && !h.done) { this.stack = h.seats[this.mine].stack; h.seats[this.mine].in && (h.gone = true) } this.turn?.(); return Math.max(0, this.stack) }
  view() {
    const h = this.hand, my = h?.seats[this.mine], turn = h && !h.done && h.turn === this.mine && this.turn ? legal(h) : null, peek = this.see > 0 && h && !h.done ? h.seats.findIndex((s, i) => i !== this.mine && s.in) : -1
    return { kind: 'poker', high: this.high, had: this.had, stack: h && !h.done ? my.stack : this.stack, free: this.stack, last: this.last, slip: this.rigged.slip, closed: !!this.closed, bb: this.bb, see: this.see, talk: this.talk,
      hand: h && { n: h.n, street: h.street, board: h.board, pot: h.pot, btn: h.btn, turn: h.turn, me: this.mine, done: h.done, shown: h.shown, rake: h.rake, bb: h.bb, can: turn, left: turn && this.until ? this.until - Date.now() : null, mine: my.in ? called([...my.cards, ...h.board]) : '',
        seats: h.seats.map((s, i) => ({ name: s.name, stack: s.stack, bet: s.bet, in: s.in, allin: s.allin, did: s.did, won: s.won || 0, has: s.has, cards: i === this.mine || i === peek || (h.done && h.shown && s.in) ? s.cards : null })) } }
  }
}
