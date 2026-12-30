// The blind auction. Four people want one lot and nobody knows what it is worth, only what their own man told them. The highest sealed bid wins and pays itself.
// The rivals write their bids down before the player does, and what they say out loud may be a lie.
import { runAgent } from '../agent/loop.js'

export const LOTS = 6, FEE = 0.05, NOISE = 0.4, WANT = 0.4, MIN = 10
const ME = 'You', bad = (m, http = 400) => Object.assign(new Error(m), { http }), whole = (x) => (Number.isFinite(+x) ? Math.max(0, Math.floor(+x)) : 0), wait = (ms) => new Promise((ok) => setTimeout(ok, ms).unref?.()), clean = (x, n) => String(x ?? '').replace(/\s+/g, ' ').replace(/["“”]/g, '').trim().slice(0, n)
export const GOODS = [['A window that opens', 'Forty-first floor. The air is somebody else’s problem.'], ['A judge’s good mood', 'Lasts until lunch.'], ['One night without adverts', 'Inside your own head.'], ['Forty votes, used once', 'Kept in a dry place.'], ['The minister’s second phone', 'It has been ringing since Tuesday.'], ['A quiet street', 'Residents not included.'], ['A clean surname', 'One careful owner.'], ['The last mango tree', 'Bears fruit. Bears witness.'], ['A place in the queue', 'Nobody remembers what for.'], ['Somebody’s alibi', 'Fits most sizes.'], ['The right to be forgotten', 'Monolith keeps a copy.'], ['A seat near the exit', 'Any table, any night.'], ['One honest policeman', 'Sold as seen.'], ['A wedding, guests included', 'Bride and groom to be supplied.']]
export const BIDDERS = [
  { name: 'Begum', soul: 'You are Begum, an agent who buys for old money. You are rich, patient and rude about everybody’s shoes. You hate to be seen losing.', lean: 0.68 },
  { name: 'Clerk', soul: 'You are Clerk, an agent from the tax office. You count every coin, you bid low, and you complain about the prices.', lean: 0.58 },
  { name: 'Colonel', soul: 'You are Colonel, an agent who once ran a war and misses it. You are loud, you bluff, and you do not like to be second.', lean: 0.72 },
]
const PADDLE = { name: 'bid', description: 'Write down your sealed bid.', input_schema: { type: 'object', additionalProperties: false, required: ['chips', 'says'], properties: { chips: { type: 'integer', minimum: 0, description: 'Your sealed bid. 0 means you stay out.' }, says: { type: 'string', description: 'What you say out loud before anybody opens a bid, at most 12 words, in your own voice. It may be true, a bluff or an insult. Never your exact bid. No quotation marks.' } } } }
const HALL = `You sit in a blind auction in Delhi, at night, run by Monolith, the last AI company. Four people bid once, sealed. The highest bid wins the lot and pays exactly what it wrote. Everybody else pays nothing.
Nobody knows what the lot is worth. Each of you has been told a private figure that can be wrong by up to ${NOISE * 100} percent, either way. The lot is worth the same to whoever wins it, except that now and then one of you has a client who pays ${WANT * 100} percent more for it. Only that person knows.
Whoever wins is usually the one whose figure was too high. Bidding your own figure loses money. Most good bids lie well below it.
You want to end the evening with the most chips. Write plain English only, no Hindi words. Decide with bid.`
/** What one rival writes down, thought out by a real mind. */
export async function paddle(p, sees, ai) { const { value } = await runAgent({ ...ai, turns: 2, finish: 'bid', tools: [{ ...PADDLE, run: async (d) => d }], system: `${p.soul}\n\n${HALL}`, messages: [{ role: 'user', content: `${sees}\n\nDecide with bid.` }] }); return value }
/** What he would write from habit. */
export const habit = (p, clue, roll, want = 0) => ({ chips: Math.round(clue * (1 + want) * (p.lean + (roll() - 0.5) * 0.2)), says: '' })

export class Lots {
  constructor(stake, { rigged, roll, think = null, over = () => false }) {
    Object.assign(this, { kind: 'auction', had: stake, stack: stake, rigged, roll, think, over, see: 0, n: 0, last: null, lot: null, past: [], goods: [...GOODS].sort(() => roll() - 0.5) })
    this.them = BIDDERS.map((p) => ({ ...p, stack: Math.round(stake * (0.9 + roll() * 0.7)) })); this.next()
  }
  get free() { return this.stack }
  /** Puts the next lot under the glass. The others start to think at once. */
  next() {
    if (this.lot && !this.lot.done) throw bad('This lot is not sold yet'); if (this.n >= LOTS) throw bad('That was the last lot tonight')
    const roll = this.roll, worth = Math.round(this.had * (0.3 + 0.6 * roll())), client = () => (roll() < 0.3 ? WANT : 0), hint = () => Math.max(MIN, Math.round(worth * (1 - NOISE + 2 * NOISE * roll()))), [name, words] = this.goods[this.n]
    const l = (this.lot = { n: ++this.n, name, words, worth, clue: hint(), want: client(), done: false, from: Date.now(), bids: this.them.map((p) => ({ p, clue: hint(), want: client(), chips: null, says: '' })) })
    for (const p of this.them) if (p.stack < this.had * 0.3) p.stack = Math.round(this.had * (0.9 + roll() * 0.5)) // somebody pays his debts, for a reason
    l.wait = Promise.all(l.bids.map(async (b) => { const d = await this.decide(l, b); b.says = clean(d.says, 90); b.chips = Math.min(whole(d.chips), Math.round(b.clue * (1.25 + b.want)), b.p.stack); if (b.chips < MIN) b.chips = 0 }))
  }
  async decide(l, b) {
    const rule = habit(b.p, b.clue, this.roll, b.want); if (!this.think) return rule
    const d = await Promise.race([this.think((ai, m) => (m?.paddle ?? paddle)(b.p, this.sees(l, b), ai)), wait(7000)]).catch((e) => { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error(`Lots, ${b.p.name}:`, e.message); return null })
    if (!d || !Number.isFinite(+d.chips)) return rule; this.minds = (this.minds || 0) + 1; return d
  }
  sees(l, b) {
    return [`LOT ${l.n} of ${LOTS}: ${l.name}. ${l.words}`, `YOUR PRIVATE FIGURE: ${b.clue}. The truth lies between ${Math.round(b.clue / (1 + NOISE))} and ${Math.round(b.clue / (1 - NOISE))}. You hold ${b.p.stack} chips.${b.want ? ` You have a client for this one: you alone get ${WANT * 100} percent on top of what it is worth.` : ''}`, `Also bidding: ${this.them.filter((p) => p !== b.p).map((p) => p.name).join(', ')}, and the player, who is called Mortimer.`,
      this.past.length ? `SOLD SO FAR TONIGHT\n${this.past.map((x) => `${x.name}: ${x.bids.map((q) => `${q.name === ME ? 'Mortimer' : q.name} ${q.chips || 'stayed out'}`).join(', ')}. It was worth ${x.worth}.`).join('\n')}` : 'This is the first lot.'].join('\n\n')
  }
  /** His envelope. After it nothing can be changed, so all four are opened. */
  bid({ chips, n }) {
    const l = this.lot; if (!l || l.done || (n != null && +n !== l.n)) throw bad('That lot is gone', 409); if (l.bids.some((b) => b.chips == null)) throw bad('The others are still writing', 409); let mine = whole(chips); if (mine && mine < MIN) throw bad(`The smallest bid is ${MIN}`); if (mine > this.stack) throw bad('You don’t have that many chips')
    const top = [...l.bids].sort((a, b) => b.chips - a.chips)[0]; l.tip = false // once the House has noticed him, somebody may read his envelope first
    if (mine > top.chips && this.roll() < this.rigged.call * 0.6) { const over = mine + 5; if (over < l.worth * (1 + (l.bids.find((b) => b === top).want || 0)) && over <= top.p.stack) { top.chips = over; l.tip = true } }
    const all = [{ name: ME, chips: mine, clue: l.clue }, ...l.bids.map((b) => ({ name: b.p.name, chips: b.chips, clue: b.clue }))], best = Math.max(...all.map((x) => x.chips)), won = best ? all.find((x) => x.chips === best && x.name !== ME) ?? all[0] : null; l.fee = won ? Math.round(best * (FEE + this.rigged.slip)) : 0; l.gain = 0
    if (won?.name === ME) { l.extra = Math.round(l.worth * l.want); l.gain = l.worth + l.extra - best - l.fee; this.stack = Math.max(0, this.stack + l.gain) } else if (won) { const p = this.them.find((x) => x.name === won.name); p.stack = Math.max(0, p.stack + Math.round(l.worth * (1 + l.bids.find((b) => b.p === p).want)) - best - l.fee) }
    Object.assign(l, { done: true, won: won?.name ?? null, paid: best, all }); this.last = { gain: l.gain }; this.past.push({ name: l.name, worth: l.worth, bids: all }); if (this.see > 0) this.see--
  }
  run() {}
  leave() { return Math.max(0, this.stack) }
  view() {
    const l = this.lot, ready = l.bids.every((b) => b.chips != null)
    return { kind: 'auction', had: this.had, stack: this.stack, free: this.stack, last: this.last, slip: this.rigged.slip, see: this.see, closed: this.over() || (l.done && (this.n >= LOTS || this.stack < MIN)),
      lot: { n: l.n, of: LOTS, name: l.name, words: l.words, clue: l.clue, want: l.want, low: Math.round(l.clue / (1 + NOISE)), high: Math.round(l.clue / (1 - NOISE)), ready, done: l.done, fee: Math.round((FEE + this.rigged.slip) * 100), them: l.bids.map((b) => ({ name: b.p.name, stack: b.p.stack, says: b.says, ready: b.chips != null })), worth: l.done || this.see > 0 ? l.worth : null, ...(l.done ? { all: l.all, won: l.won, paid: l.paid, gain: l.gain, took: l.fee, extra: l.extra || 0, tip: l.tip } : {}) } }
  }
}
