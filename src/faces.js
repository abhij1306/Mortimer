// "Have I seen you before?" Puts the memory of shapes to work: for a visitor's coin, for the line-up of dead coins, and for the crew while they argue.
// Pinecone finds the moments. What became of them is read from the desk's own price history, never from the index, and always from days after the moment.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { GAP, LENS } from './shapes.js';
import { openTwins } from './twins.js';

const TEST = JSON.parse(await readFile(new URL('./shapes-test.json', import.meta.url), 'utf8')), utc = () => new Date().toISOString().slice(0, 10), month = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const SHOWN = 9, MOST = 1500; // faces on one picture, and fresh questions a day, so a crowd can't use up the free plan
/** Many at once, but never more than the Sprite's gateway lets through. */
async function crowd(a, wide, f) { const out = []; let i = 0; await Promise.all(Array.from({ length: wide }, async () => { while (i < a.length) { const k = i++; out[k] = await f(a[k]); } })); return out; }
export class Faces {
  constructor({ market, dir = 'data', twins = null, names = () => ({}) }) { Object.assign(this, { market, dir, twins, names, had: new Map(), used: { day: '', n: 0 } }); }
  async on() { this.twins ??= await openTwins().catch(() => null); if (!this.twins) throw new Error('His memory for faces is not plugged in here.'); this.tape ??= JSON.parse(await readFile(`${this.dir}/shapes.json`, 'utf8').catch(() => 'null')); if (!this.tape?.shapes) throw new Error('His memory for faces is still empty.'); return this.twins; }
  once(key, f) { if (this.had.has(key)) return this.had.get(key); if (this.used.day !== utc()) this.used = { day: utc(), n: 0 }; if (++this.used.n > MOST) throw new Error('He has stared at enough faces for one day.'); if (this.had.size > 150) this.had.delete(this.had.keys().next().value); const p = f(); this.had.set(key, p); p.catch(() => this.had.delete(key)); return p; }
  /** Every agent goes through its own slice at the same moment; the pictures come from the price history. */
  seen({ coin, hold = 30 }, asOf = '') {
    const c = String(coin ?? '').trim().toUpperCase().slice(0, 24), h = Math.min(180, Math.max(7, Math.round(+hold) || 30)); return this.once(`S ${c} ${h} ${asOf}`, async () => {
      const t = await this.on(), me = await this.market.call('pose', { coin: c }, 60_000), began = Date.now(), hits = await t.everyone(me.shapes, { before: me.facts.n - Math.max(GAP, h), span: me.facts.span, take: SHOWN + 3 }), ms = Date.now() - began;
      if (!Object.keys(hits).length) throw new Error('He has never seen a face like this one.'); const pics = await this.market.call('lines', { coin: c, hits, hold: h }, 60_000), eyes = [];
      for (const who of Object.keys(LENS)) { const p = pics[who]; if (!p) continue; const twins = p.twins.slice(0, SHOWN), up = twins.filter((x) => x.result > 0).length; if (twins.length) eyes.push({ who, sees: LENS[who].sees, right_pct: TEST[who].right_pct, up, down: twins.length - up, mine: p.mine, twins }); }
      return { coin: c, name: me.facts.name, as_of: me.facts.day, hold: h, shapes: this.tape.shapes, moments: this.tape.moments, from: this.tape.from, searches: Object.keys(hits).length, ms, eyes, test: { right: TEST.together.right_pct, asked: TEST.together.asked, no: TEST.always_said_no_pct, hold: TEST.hold, years: TEST.years } };
    });
  }
  /** Which of today's coins look most like one that later lost nine tenths of its price? One search for each coin the desk follows, all at once, among the dead only. */
  lineup(asOf = '') {
    return this.once(`L ${asOf}`, async () => {
      const t = await this.on(), all = await this.market.call('poses', {}, 60_000), began = Date.now(), r = await crowd(all.filter((x) => x.shapes.technical), 5, (x) => t.like('technical', x.shapes.technical, { before: x.facts.n - GAP, span: x.facts.span, died: true, take: 3, top: 40 }).then((h) => ({ x, h: h.filter((y) => y.coin !== x.facts.coin)[0] }))), ms = Date.now() - began, used = new Set(), out = [];
      for (const { x, h } of r.filter((q) => q.h).sort((a, b) => b.h.close - a.h.close)) { if (used.has(h.coin)) continue; used.add(h.coin); const p = (await this.market.call('lines', { coin: x.facts.coin, hits: { technical: [h] }, hold: 365, open: true }, 60_000)).technical, d = p.twins[0]; if (d) out.push({ coin: x.facts.coin, name: x.facts.name, mine: p.mine, dead: { ...d, fell: Math.round(Math.min(...d.after)) } }); if (out.length === 4) break; }
      return { as_of: all[0]?.facts.day, searched: r.length, ms, moments: this.tape.moments, dead: this.tape.died, pairs: out };
    });
  }
  /** For an agent at work: what its own slice says about this coin, in words and figures it may quote. */
  async tell(who, { coin, hold = 30 }, asOf) {
    const r = await this.seen({ coin, hold }, asOf), e = r.eyes.find((x) => x.who === who) ?? r.eyes[0]; if (!e) throw new Error('Nothing like it on file');
    return { you_compared: `${r.name}, last 90 days: ${e.sees}`, closest_past_moments: e.twins.slice(0, 6).map((x) => ({ coin: x.name, when: month(x.day), alike_pct: x.close, price_after_pct: x.result, days: r.hold })), went_up: e.up, went_down: e.down, other_agents_saw: r.eyes.filter((x) => x !== e).map((x) => ({ looking_at: x.sees, closest: `${x.twins[0].name}, ${month(x.twins[0].day)}`, went_up: x.up, went_down: x.down })), how_much_this_is_worth: `Very little on its own. On ${r.test.asked} old trades, look-alikes called up or down right ${r.test.right} times in 100. Saying no every time was right ${r.test.no} times. Use it for what can happen, not for what will.` };
  }
  /** What the crew said the last times a chart had this shape, or about this coin, with what the price has done since. */
  async heard({ coin, name, talk }) { const t = await this.on(), me = await this.market.call('pose', { coin }, 60_000); if (!me.shapes.technical) return []; const r = await t.heard(me.shapes.technical, `${name} ${coin}`, { not: talk, take: 4 }); return Promise.all(r.map(async (x) => ({ ...x, price_since_pct: await this.market.call('moved', { coin: x.coin, day: x.day }, 30_000).catch(() => null) }))); }
  /** Files an argument on the shared table: what each agent found and how it was ruled, all under the shape the chart had. Public arguments only. */
  async file({ talk, coin, name, day, found, ruling, line }) {
    const t = await this.on(), me = await this.market.call('pose', { coin, day }, 60_000); if (!me.shapes.technical) return 0; const one = (id, who, said, more = {}) => ({ id: `${talk}-${id}`, shape: me.shapes.technical, said: `${name} (${coin}). ${said}`, who, coin, day: me.facts.day, talk, ...more });
    return t.say([...found.filter((x) => x.said).map((x, i) => one(i, x.who, x.said)), one('ruling', 'Mortimer', `${ruling.toUpperCase()}. ${line}`, { ruling })]);
  }
  /** New days of prices become new shapes. Only the days since the last time are sent. */
  async grow() {
    if (this.growing) return; this.growing = true; try { const t = await this.on(), { upto, docs } = await this.market.call('newShapes', { since: this.tape.upto }, 60_000); if (upto <= this.tape.upto) return; for (const [slice, d] of Object.entries(docs)) for (let i = 0; i < d.length; i += 500) await t.put(slice, d.slice(i, i + 500));
      const n = Object.values(docs).reduce((a, d) => a + d.length, 0); this.tape = { ...this.tape, upto, shapes: this.tape.shapes + n, moments: this.tape.moments + (docs.scar?.length ?? 0) }; await writeFile(`${this.dir}/shapes.json.new`, JSON.stringify(this.tape)); await rename(`${this.dir}/shapes.json.new`, `${this.dir}/shapes.json`); } finally { this.growing = false; }
  }
}
