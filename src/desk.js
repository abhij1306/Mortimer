// One desk: its books, its orders and its evening meetings. Works the same on practice prices and on real ones.
import { Bunty } from './team/bunty.js';
import { review } from './team/munimji.js';
import { LocalMemory } from './memory.js';
import { adjustForSplits, newBook, tradeDay, worth } from './broker.js';
import { LIMITS, RISK_CHOICES, standing } from './risk.js';
import { weather } from './signals.js';

export class Oops extends Error { constructor(m, code = 400) { super(m); this.code = code; } }
export const CAPITAL = 500_000;
export const newDesk = (seed, date) => ({ v: 1, seed, date, start: date, book: newBook(CAPITAL), mode: 'ask', risk: 'normal', rules: [], orders: [], meetings: [], memories: [], skipped: [], peakFrom: 0, stopped: false, seen: 0, index: [], n: 0 });

export class Desk {
  /** `ask` is an AI model, or nothing for plain rules. `memory` is Pinecone, or nothing for a local list. */
  constructor(state, tape, { ask, memory } = {}) { Object.assign(this, { s: state, tape, ask, local: new LocalMemory(state.memories) }); this.far = memory; }
  get view() { return this.tape.view(this.s.date); }
  /** Pinecone when it answers, the local copy when it does not. */
  memory(say) {
    const { local, far } = this; let down = false; const oops = () => { if (!down) say('review', 'The big filing cabinet will not open tonight. Using my own notebook.'); down = true; };
    return {
      save: async (m) => { await local.save(m); if (far && !down) await far.save(m).catch(oops); },
      recall: async (v, k) => { if (far && !down) try { return await far.recall(v, k); } catch { oops(); } return local.recall(v, k); },
    };
  }
  state() { return standing(this.s.book.curve, this.s.peakFrom); }

  /** Lets the next market day happen, then holds the evening meeting. */
  async nextDay() {
    const { s } = this, date = this.tape.next(s.date); if (!date) throw new Oops(this.tape.real ? 'No new prices yet. The market has to finish first.' : 'You have reached the end of this practice market. Start a new one.');
    const lines = [], say = (who, text, extra = {}) => lines.push({ who, text, ...extra });
    s.date = date; const { view } = this, { book } = s, w = weather(view);
    for (const x of adjustForSplits(book, view)) say('review', `${x.sym} split its shares. I have adjusted our numbers.`, { sym: x.sym });
    const orders = s.orders.filter((o) => o.side === 'sell' || o.ok), waiting = s.orders.filter((o) => o.side === 'buy' && !o.ok);
    for (const o of waiting) this.shadow(o, o.ok === false ? 'you skipped it' : 'you did not answer');
    s.orders = []; const day = tradeDay(book, view, orders);
    s.index.push(this.average(view)); if (s.index.length > 600) s.index.shift();
    for (const p of day.bought) say('trader', `Bought ${p.qty} ${p.sym} at ₹${p.entry.toLocaleString('en-IN')}.`, { sym: p.sym, did: 'bought' });
    for (const m of day.missed) say('trader', `Did not get ${m.sym}. It ${m.why}.`, { sym: m.sym });
    const memory = this.memory(say);
    for (const t of day.sold) {
      say('trader', `Sold ${t.sym}: ${t.pnl >= 0 ? 'made' : 'lost'} ₹${Math.abs(Math.round(t.pnl)).toLocaleString('en-IN')}. ${t.why}.`.replace(/([.!?])\.$/, '$1'), { sym: t.sym, did: t.pnl >= 0 ? 'won' : 'lost' });
      const m = await review(t, `${++s.n}`, this.ask); t.lesson = m.lesson; await memory.save(m); say('review', m.lesson, { sym: t.sym, lesson: true });
    }
    this.chase(view, say);
    const state = this.state(); say('research', `${Math.round(w.breadth * 100)}% of the market is above its 50-day average. I call that ${w.word}.`);
    if (state.word !== 'fine') say('risk', state.word === 'suspended' ? `We are ${(state.fall * 100).toFixed(1)}% below our best. The desk is suspended. Only our owner can switch it back on.` : `We are ${(state.fall * 100).toFixed(1)}% below our best. Probation: half-size trades only.`, { no: true });
    const bunty = new Bunty({ view, weather: w, book, state: s.stopped ? { ...state, word: 'suspended' } : state, perTrade: RISK_CHOICES[s.risk], memory, ask: this.ask, say, rules: s.rules, account: worth(book, view) });
    s.orders = (await bunty.evening()).map((o, i) => ({ ...o, id: `${date}-${i}`, ok: o.side === 'sell' || s.mode === 'auto' ? true : null }));
    if (bunty.fellBack) say('review', 'The AI model stopped answering, so plain rules finished the meeting.');
    s.meetings.push({ d: date, lines, value: worth(book, view), mind: this.ask && !bunty.fellBack ? 'model' : 'rules' }); if (s.meetings.length > 40) s.meetings.shift();
    if (book.trades.length > 300) book.trades.shift(); return lines;
  }
  /** What happened to the trades you turned down, so you can judge your own judgement. */
  shadow(o, why) { this.s.skipped.push({ sym: o.sym, d: this.tape.next(o.id.split('-').slice(0, -1).join('-')) ?? this.s.date, ref: o.ref, stop: o.stop, why, left: 10 }); if (this.s.skipped.length > 30) this.s.skipped.shift(); }
  chase(view, say) {
    for (const k of this.s.skipped) {
      if (k.r !== undefined) continue; const bar = view.today(k.sym); if (!bar) continue;
      k.in ??= bar.o; const out = bar.l <= k.stop ? Math.min(bar.o, k.stop) : --k.left <= 0 ? bar.c : null; if (out === null) continue;
      k.r = Math.round(((out - k.in) / Math.max(0.05, k.in - k.stop)) * 100) / 100; say('review', `Remember ${k.sym}, which ${k.why.replace('it', '').trim()}${k.why.includes('answer') ? ' about' : ''}? It would have ${k.r >= 0 ? 'made' : 'lost'} ${Math.abs(k.r)}R before charges. ${k.r >= 0 ? 'No comment.' : 'Good call.'}`, { sym: k.sym });
    }
  }
  /** Every company in equal amounts, from the first day: the lazy alternative the team has to beat. */
  average(view) { const start = this.tape.view(this.s.start); let sum = 0, n = 0; for (const sym of view.symbols) { const a = start.close(sym), b = view.close(sym); if (a && b) { sum += b / a; n++; } } return n ? Math.round((sum / n) * 10000) / 10000 : 1; }

  answer({ id, ok }) { const o = this.s.orders.find((x) => x.id === id && x.side === 'buy'); if (!o) throw new Oops('That order is gone.'); o.ok = ok === true; }
  settings({ mode, risk, stopped, resume, rule, forget }) {
    const { s } = this;
    if (mode !== undefined) { if (!['ask', 'auto'].includes(mode)) throw new Oops('No such mode.'); s.mode = mode; if (mode === 'auto') for (const o of s.orders) o.ok ??= true; }
    if (risk !== undefined) { if (!Object.hasOwn(RISK_CHOICES, risk)) throw new Oops('No such risk level.'); s.risk = risk; }
    if (stopped !== undefined) { s.stopped = stopped === true; if (s.stopped) s.orders = s.orders.filter((o) => o.side === 'sell'); }
    if (resume) { s.peakFrom = Math.max(0, s.book.curve.length - 1); s.stopped = false; }
    if (rule !== undefined) { const t = String(rule).replace(/\s+/g, ' ').trim().slice(0, 140); if (!t) throw new Oops('Write a rule first.'); if (s.rules.length >= 8) throw new Oops('Eight rules is plenty. Remove one first.'); s.rules.push(t); }
    if (Number.isInteger(forget)) s.rules.splice(forget, 1);
  }
  shown() {
    const { s, view } = this, { book } = s, value = worth(book, view), closed = book.trades, wins = closed.filter((t) => t.pnl > 0).length;
    const plays = {}; for (const t of closed) { const p = (plays[t.playbook] ??= { n: 0, wins: 0, r: 0 }); p.n++; if (t.pnl > 0) p.wins++; p.r = Math.round((p.r + t.r) * 100) / 100; }
    return {
      date: s.date, market: this.tape.name, real: this.tape.real, day: this.tape.dates.indexOf(s.date) - this.tape.dates.indexOf(s.start), more: !!this.tape.next(s.date),
      value, capital: book.capital, cash: book.cash, costs: book.costs, curve: book.curve.map((x) => x.v), index: s.index, state: { ...this.state(), stopped: s.stopped },
      positions: book.positions.map((p) => ({ sym: p.sym, name: view.company(p.sym)?.name, qty: p.qty, entry: p.entry, now: view.close(p.sym), stop: p.stop, held: p.held, playbook: p.playbook, reason: p.reason, pnl: Math.round((view.close(p.sym) - p.entry) * p.qty), line: view.bars(p.sym).slice(-40).map((b) => b.c) })),
      orders: s.orders.map(({ vector, ...o }) => ({ ...o, name: view.company(o.sym)?.name, sector: view.company(o.sym)?.sector, line: view.bars(o.sym).slice(-60).map((b) => b.c) })),
      meetings: s.meetings.slice(-12), trades: closed.slice(-30).reverse().map(({ vector, setup, ...t }) => t), done: closed.length, wins, plays, lessons: s.memories.length,
      skipped: s.skipped.filter((k) => k.r !== undefined).slice(-8), mode: s.mode, risk: s.risk, rules: s.rules, limits: { ...LIMITS, perTrade: RISK_CHOICES[s.risk] },
    };
  }
}
