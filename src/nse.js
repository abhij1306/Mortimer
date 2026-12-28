// Real end-of-day prices from NSE's own free server for AI tools (nseindia.com/nse-mcp). No key.
// NSE offers it for information and learning: research and testing ideas. Its terms bar pretend-money trading and public display,
// so this desk keeps no pretend account, and prices are never committed to this repository.
export const NSE_URL = 'https://mcp.nseindia.in/bhavcopy/cm/mcp';
export const NSE_TOOLS = ['get_stock_history', 'get_corporate_actions', 'get_index_history', 'get_market_mood', 'get_index_movers'];

/** Calls NSE's server directly, for Node. A page uses the viewer's own connector instead, through the same `call(tool, args)` shape. */
export async function direct(tool, args) {
  const res = await fetch(NSE_URL, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } }), signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`NSE's server answered ${res.status}`);
  const r = await res.json(), text = r.result?.content?.find((c) => c.type === 'text')?.text;
  if (r.error || r.result?.isError || !text) throw new Error(`NSE's server refused ${tool}: ${String(r.error?.message ?? text ?? 'empty answer').slice(0, 160)}`);
  return JSON.parse(text);
}

const before = (d) => new Date(Date.parse(d) - 86_400_000).toISOString().slice(0, 10);
/** Daily bars, oldest first. A broken row stops the read; it is never repaired. */
export function readBars(json, sym) {
  if (!Array.isArray(json?.data) || !json.data.length) throw new Error(`NSE sent no history for ${sym}`);
  return json.data.filter((b) => !b.series || b.series === 'EQ').map((b) => {
    const x = { d: b.date, o: +b.open, h: +b.high, l: +b.low, c: +b.close, v: +b.volume };
    if (!/^\d{4}-\d\d-\d\d$/.test(x.d) || ![x.o, x.h, x.l, x.c, x.v].every(Number.isFinite) || x.l <= 0 || x.h < Math.max(x.o, x.c) - 0.011 || x.l > Math.min(x.o, x.c) + 0.011) throw new Error(`NSE's row for ${sym} on ${x.d} is broken`);
    return x;
  });
}

/**
 * NSE sends raw prices. Splits and bonuses are scaled out using NSE's own list, and only when the price really moved that way.
 * A demerger or rights issue can't be scaled safely, so everything before it is dropped and the reason is noted.
 */
export function adjust(raw, actions, sym) {
  let out = raw.map((b) => ({ ...b })); const notes = [], drop = (i, why) => { out = out.slice(i); notes.push(`${sym}: prices before ${out[0].d} left out (${why})`); };
  const byDay = {}; // a split and a bonus can land on the same day, so their factors are multiplied
  for (const a of actions) if (a.actionType !== 'DIVIDEND') { const x = (byDay[a.exDate] ??= { exDate: a.exDate, f: 1, purpose: [] }); x.f *= +a.adjustmentFactor || 1; x.purpose.push(`${a.purpose}`); if (/demerg|rights|arrangement|spin/i.test(`${a.actionType} ${a.purpose}`)) x.odd = true; }
  const todo = Object.values(byDay).map((a) => ({ ...a, purpose: a.purpose.join(' and ') })).sort((a, b) => (a.exDate < b.exDate ? 1 : -1));
  for (const a of todo) {
    const i = out.findIndex((b) => b.d >= a.exDate); if (i <= 0) continue;
    const jump = out[i].o / out[i - 1].c, { f } = a;
    if (f !== 1 && !a.odd && Math.abs(jump / f - 1) < 0.12) { for (const b of out.slice(0, i)) { b.o *= f; b.h *= f; b.l *= f; b.c *= f; b.v /= f; } notes.push(`${sym}: ${a.purpose} on ${a.exDate} adjusted`); }
    else if (f !== 1 || a.odd) drop(i, a.purpose);
  }
  for (let i = out.length - 1; i > 0; i--) if (Math.abs(out[i].o / out[i - 1].c - 1) > 0.25) { drop(i, 'a price jump nobody listed'); break; }
  return { bars: out, notes };
}

/** Loads and keeps prices. `store` is optional ({get, set}) so that a server doesn't ask NSE twice in a day. */
export class Market {
  constructor(call, { store = null, onCall = () => {} } = {}) { Object.assign(this, { store, onCall, mem: new Map(), notes: new Set(), calls: 0 }); this.call = (t, a) => { this.calls++; onCall(this.calls); return call(t, a); }; }
  once(key, make) {
    if (!this.mem.has(key)) this.mem.set(key, (async () => { const had = await this.store?.get(key); if (had) return had; const v = await make(); await this.store?.set(key, v); return v; })().catch((e) => { this.mem.delete(key); throw e; }));
    return this.mem.get(key);
  }
  /** `years` of adjusted daily bars; NSE sends three months at a time. */
  async shares(sym, years = 1) {
    const got = await this.once(`${sym}|${years}`, async () => {
      const parts = []; let end = 'today';
      for (let n = 0; n < years * 4; n++) {
        let j; try { j = await this.call('get_stock_history', { symbol: sym, months: 3, endDate: end }); } catch (e) { if (!n) throw e; j = await this.call('get_stock_history', { symbol: sym, months: 3, endDate: end }); }
        if (!j?.data?.length) break; parts.unshift(readBars(j, sym)); end = j.next_end_date ?? before(j.from_date);
      }
      const raw = [...new Map(parts.flat().map((b) => [b.d, b])).values()].sort((a, b) => (a.d < b.d ? -1 : 1)); if (!raw.length) throw new Error(`NSE sent no history for ${sym}`);
      const ca = await this.call('get_corporate_actions', { symbol: sym, fromDate: raw[0].d, toDate: raw.at(-1).d }); if (!Array.isArray(ca?.actions)) throw new Error(`NSE sent no list of splits for ${sym}`);
      return adjust(raw, ca.actions, sym);
    });
    got.notes.forEach((n) => this.notes.add(n)); return got.bars;
  }
  async index(years = 1, name = 'Nifty 50') {
    return this.once(`#${name}|${years}`, async () => {
      const rows = []; let end = 'today';
      for (let n = 0; n < years; n++) {
        const ask = (indexName) => this.call('get_index_history', { indexName, months: 12, endDate: end });
        let j = await ask(name); if (!j?.data?.length) j = await ask(name.toUpperCase()); // NSE spelled its index names in capitals until October 2024
        if (!j?.data?.length) break; rows.push(...j.data.map((b) => ({ d: b.date, c: +b.close }))); end = j.next_end_date ?? before(j.from_date);
      }
      if (!rows.length || !rows.every((r) => r.c > 0)) throw new Error(`NSE sent no history for ${name}`);
      return [...new Map(rows.map((b) => [b.d, b])).values()].sort((a, b) => (a.d < b.d ? -1 : 1));
    });
  }
  mood() { return this.once('#mood', () => this.call('get_market_mood', { date: 'today' })); }
  sectors(period = '3M') { return this.once(`#sectors${period}`, () => this.call('get_index_movers', { date: 'today', period, n: 8, scope: 'sectoral' })); }
}
/** Runs a few jobs at a time, so NSE's free server isn't flooded. */
export async function pool(items, lanes, job) { const todo = [...items], out = []; await Promise.all(Array.from({ length: lanes }, async () => { while (todo.length) { const x = todo.shift(); out.push(await job(x)); } })); return out; }
