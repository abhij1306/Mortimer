// The head trader. Each evening he runs a loop: look at where things stand, pick one tool, read the answer, pick again.
// With a model he chooses freely. Without one, `instinct` picks with plain rules, through exactly the same tools.
import { PLAYBOOKS, fits } from '../signals.js';
import { setupVector, verdict } from '../memory.js';
import { readNews } from './news.js';
import { askAunty } from './risk-aunty.js';
import { SYSTEM, str } from './people.js';

export const MAX_STEPS = 16;
const pct = (x) => `${x >= 0 ? '+' : ''}${Math.round(x * 1000) / 10}%`, round = (x) => Math.round(x * 20) / 20;
export const TOOLS = {
  scan: '{"playbook":"breakout|pullback|bounce"} ask Dr. Chartwala which shares fit a playbook tonight',
  study: '{"sym":"..."} ask Dr. Chartwala for one share\'s numbers',
  news: '{"sym":"..."} ask Khabri what happened at one company',
  remember: '{"sym":"...","playbook":"..."} ask Munimji how similar trades went',
  propose: '{"sym":"...","playbook":"...","stop":number,"reason":"max 160 characters"} put a buy to Risk Aunty. She sets the size. Study the share and ask for its news first',
  protect: '{"sym":"...","stop":number} raise the stop on a share you own. It can never be lowered',
  sell: '{"sym":"...","reason":"max 120 characters"} sell a share you own at tomorrow\'s open',
  done: '{"summary":"max 200 characters"} finish for the evening',
};

export class Bunty {
  /** env: { view, weather, book, state, perTrade, memory, ask, say, rules } */
  constructor(env) { Object.assign(this, env); this.orders = []; this.seen = { studied: new Map(), news: new Map(), past: new Map(), refused: new Set(), scanned: {} }; this.steps = []; }
  ch(sym) { const c = this.weather.charts[sym]; if (!c) throw new Error(`no usable chart for ${String(sym).slice(0, 20)}`); return c; }
  own(sym) { const p = this.book.positions.find((x) => x.sym === sym); if (!p) throw new Error(`we do not own ${String(sym).slice(0, 20)}`); return p; }
  playbook(p) { if (!Object.hasOwn(PLAYBOOKS, p ?? '')) throw new Error('no such playbook'); return p; }

  async use(tool, a = {}) {
    const { say } = this;
    if (tool === 'scan') {
      const p = this.playbook(a.playbook); say('trader', `Doctor, any ${PLAYBOOKS[p].name.toLowerCase()}s tonight?`);
      const list = Object.values(this.weather.charts).filter((c) => fits(c).includes(p) && !this.book.positions.some((x) => x.sym === c.sym)).sort((x, y) => y.strength - x.strength).slice(0, 5);
      this.seen.scanned[p] = list.map((c) => c.sym);
      say('research', list.length ? `${list.length === 1 ? 'One fits' : `${list.length} fit`}: ${list.map((c) => c.sym).join(', ')}.` : `Nothing is ${PLAYBOOKS[p].what}. I checked ${this.weather.count}.`, { syms: list.map((c) => c.sym) });
      return list.map((c) => ({ sym: c.sym, strength: c.strength, close: c.close }));
    }
    if (tool === 'study') {
      const c = this.ch(a.sym); this.seen.studied.set(c.sym, c);
      const facts = { close: c.close, month: pct(c.month), quarter: pct(c.quarter), stronger_than: `${c.strength}% of the market`, volume: `${c.volRatio.toFixed(1)}x usual`, usual_day: `${(c.atrPct * 100).toFixed(1)}%`, above_50_day: c.close > c.sma50, fits: fits(c) };
      say('research', `${this.view.company(c.sym).name}: ${pct(c.month)} in a month, stronger than ${c.strength}% of the market, volume ${c.volRatio.toFixed(1)} times the usual.`, { sym: c.sym }); return { ...facts, atr: c.atr };
    }
    if (tool === 'news') {
      const c = this.ch(a.sym), items = await this.view.news(c.sym).catch(() => null), r = await readNews(items, this.ask); this.seen.news.set(c.sym, r);
      say('news', `${c.sym}: ${r.say}`, { sym: c.sym, tip: r.tips > 0 }); return { mood: r.mood, say: r.say };
    }
    if (tool === 'remember') {
      const c = this.ch(a.sym), p = this.playbook(a.playbook), vector = this.vector(c, p), like = await this.memory.recall(vector), v = verdict(like);
      this.seen.past.set(`${c.sym}:${p}`, v);
      say('review', v.n ? `I have ${v.n} old trade${v.n > 1 ? 's' : ''} like this ${c.sym} one. ${v.wins} made money. Closest was ${like[0].sym}: ${like[0].lesson}` : `Nothing like this ${c.sym} trade in my books yet.`, { sym: c.sym }); return { ...v, lessons: like.slice(0, 3).map((m) => m.lesson) };
    }
    if (tool === 'propose') {
      const c = this.ch(a.sym), p = this.playbook(a.playbook), stop = round(Number(a.stop)), reason = str(a.reason, 180) ?? PLAYBOOKS[p].what;
      if (!this.seen.studied.has(c.sym)) throw new Error('study it first');
      if (!this.seen.news.has(c.sym)) throw new Error('ask Khabri for its news first');
      if (!this.seen.past.has(`${c.sym}:${p}`)) await this.use('remember', { sym: c.sym, playbook: p });
      say('trader', `I want ${c.sym}. ${reason} Stop at ₹${stop.toLocaleString('en-IN')}.`, { sym: c.sym });
      const facts = { chart: c, breadth: this.weather.breadth, news: this.seen.news.get(c.sym).mood, past: this.seen.past.get(`${c.sym}:${p}`) };
      const r = await askAunty({ sym: c.sym, playbook: p, stop, reason }, facts, { company: this.view.company(c.sym), companyOf: (s) => this.view.company(s), account: this.account, cash: this.book.cash, positions: this.book.positions, queued: this.orders.filter((o) => o.side === 'buy'), closes: Object.fromEntries(this.book.positions.map((x) => [x.sym, this.view.close(x.sym)])), state: this.state, perTrade: this.perTrade }, this.ask);
      say('risk', r.say, { sym: c.sym, no: !r.ok }); if (!r.ok) { this.seen.refused.add(c.sym); return { refused: r.say }; }
      this.orders.push({ side: 'buy', sym: c.sym, playbook: p, stop, ref: c.close, qty: r.qty, risk: Math.round(r.risk), value: Math.round(r.value), reason, aunty: r.say, vector: this.vector(c, p, facts.news), setup: { weather: this.weather.word, breadth: Math.round(this.weather.breadth * 100) / 100, strength: c.strength, news: facts.news } });
      return { approved: { qty: r.qty, risk: Math.round(r.risk) } };
    }
    if (tool === 'protect') {
      const p = this.own(a.sym), stop = round(Number(a.stop)), now = this.view.close(p.sym);
      if (!(stop > p.stop)) throw new Error('a stop only ever goes up'); if (stop >= now) throw new Error('that is above the price; sell instead');
      p.stop = stop; say('trader', `${p.sym}: stop up to ₹${stop.toLocaleString('en-IN')}${stop > p.entry ? '. Even if it falls, we keep something.' : '.'}`, { sym: p.sym }); return { stop };
    }
    if (tool === 'sell') {
      const p = this.own(a.sym); if (this.orders.some((o) => o.sym === p.sym)) throw new Error('already selling it');
      const reason = str(a.reason, 140) ?? 'Time to go'; this.orders.push({ side: 'sell', sym: p.sym, qty: p.qty, reason, ref: this.view.close(p.sym) });
      say('trader', `Selling ${p.sym} tomorrow. ${reason}`, { sym: p.sym }); return { selling: p.sym };
    }
    if (tool === 'done') { this.over = true; say('trader', str(a.summary, 220) ?? 'That is it for tonight.'); return {}; }
    throw new Error('no such tool');
  }
  vector(c, playbook, news = this.seen.news.get(c.sym)?.mood ?? 0) { return setupVector({ playbook, chart: c, breadth: this.weather.breadth, news }); }

  /** The plain-rules trader. */
  instinct() {
    const { seen, orders, weather: w } = this, close = (s) => this.view.close(s), busy = (s) => orders.some((o) => o.sym === s);
    for (const p of this.book.positions) {
      if (busy(p.sym)) continue; const c = w.charts[p.sym]; if (!c) continue;
      if (!seen.news.has(p.sym)) return ['news', { sym: p.sym }];
      if (seen.news.get(p.sym).mood < -0.5) return ['sell', { sym: p.sym, reason: 'Real bad news. I am in love, not blind.' }];
      if (p.playbook === 'bounce') { if (c.rsi2 > 70 || p.held >= PLAYBOOKS.bounce.days) return ['sell', { sym: p.sym, reason: c.rsi2 > 70 ? 'It bounced. That was the whole plan.' : 'Eight days is long enough for a bounce.' }]; continue; }
      if (p.held >= 15 && c.close < p.entry) return ['sell', { sym: p.sym, reason: 'Three weeks and still under water. Next.' }];
      const lift = round(p.top - PLAYBOOKS[p.playbook].trail * c.atr); if (lift > p.stop * 1.005 && lift < close(p.sym)) return ['protect', { sym: p.sym, stop: lift }];
    }
    if (this.state.word === 'suspended') return ['done', { summary: 'We are suspended, so I looked after what we own and kept my hands in my pockets.' }];
    const order = w.breadth < 0.35 ? ['bounce'] : w.breadth > 0.6 ? ['breakout', 'pullback'] : ['pullback', 'breakout', 'bounce'];
    for (const p of order) if (!seen.scanned[p]) return ['scan', { playbook: p }];
    const buys = orders.filter((o) => o.side === 'buy').length;
    const list = order.flatMap((p) => seen.scanned[p].map((sym) => ({ sym, p, c: w.charts[sym] }))).filter((x, i, l) => !busy(x.sym) && !seen.refused.has(x.sym) && x.c.strength >= (x.p === 'bounce' ? 40 : 60) && l.findIndex((y) => y.sym === x.sym) === i).sort((x, y) => y.c.strength - x.c.strength).slice(0, 2);
    if (buys < 2) for (const { sym, p, c } of list) {
      if (!seen.studied.has(sym)) return ['study', { sym }];
      if (!seen.news.has(sym)) return ['news', { sym }];
      if (seen.news.get(sym).mood < -0.3) { seen.refused.add(sym); continue; }
      if (!seen.past.has(`${sym}:${p}`)) return ['remember', { sym, playbook: p }];
      const v = seen.past.get(`${sym}:${p}`); if (v.n >= 5 && v.expect < -0.2) { seen.refused.add(sym); continue; }
      const why = { breakout: `New 40-day high on ${c.volRatio.toFixed(1)} times the usual volume.`, pullback: 'Strong share having a nap near its 20-day average.', bounce: 'Good share, two bad days. People panic, I shop.' }[p];
      return ['propose', { sym, playbook: p, stop: round(c.close - PLAYBOOKS[p].stop * c.atr), reason: why }];
    }
    const n = orders.length;
    return ['done', { summary: buys ? `${buys === 1 ? 'One trade' : 'Two trades'} for tomorrow. My mother would be proud.` : n ? 'Only selling tomorrow. Very grown-up of me.' : 'Nothing worth buying. Doing nothing is also a trade, I am told.' }];
  }
  prompt() {
    return `Evening of ${this.view.date}. Account ₹${Math.round(this.account)}, cash ₹${Math.round(this.book.cash)}, standing: ${this.state.word} (down ${(this.state.fall * 100).toFixed(1)}% from the peak).
Market: ${Math.round(this.weather.breadth * 100)}% of ${this.weather.count} companies are above their 50-day average, average month ${pct(this.weather.month)}.
You own: ${JSON.stringify(this.book.positions.map((p) => ({ sym: p.sym, playbook: p.playbook, days: p.held, entry: p.entry, now: this.view.close(p.sym), stop: p.stop, usual_daily_move_rupees: round(this.weather.charts[p.sym]?.atr ?? 0), why: p.reason })))}
Ordered tonight: ${JSON.stringify(this.orders.map((o) => ({ side: o.side, sym: o.sym, qty: o.qty })))}
Playbooks: ${JSON.stringify(Object.fromEntries(Object.entries(PLAYBOOKS).map(([k, v]) => [k, v.what])))}
The owner's rules, which you follow unless they conflict with a limit: ${JSON.stringify(this.rules ?? [])}
What you did so far tonight: ${JSON.stringify(this.steps.slice(-10))}
Tools: ${Object.entries(TOOLS).map(([k, v]) => `\n- ${k} ${v}`).join('')}
You have ${MAX_STEPS - this.steps.length} steps left. Look after what you own first. Return {"tool":"...","args":{...}}`;
  }
  async evening() {
    let fails = 0;
    while (!this.over && this.steps.length < MAX_STEPS + (this.ask ? 0 : 14)) {
      let tool, args, by = 'rules';
      if (this.ask && fails < 3) try { const r = await this.ask(SYSTEM.trader, this.prompt()); tool = r?.tool; args = r?.args && typeof r.args === 'object' ? r.args : {}; by = 'model'; } catch { fails = 3; this.fellBack = true; }
      if (!tool) [tool, args] = this.instinct();
      try { this.steps.push({ tool, args, by, result: await this.use(tool, args) }); }
      catch (e) { this.steps.push({ tool: String(tool).slice(0, 20), args, by, error: e.message }); if (++fails >= 3 && by === 'rules') break; }
    }
    if (!this.over) this.say('trader', 'Out of time. What is decided is decided.');
    return this.orders;
  }
}
