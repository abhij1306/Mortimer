// A private price library: every company that was in the Nifty 500 on each past day, including the ones that later failed or left.
// It lives outside this repository. Layout: own.json {days, shares:[{sym, name, sector, member:[[from,to]], off, n}]} and own.bin,
// rows of six 32-bit floats (day number, open, high, low, close, volume), already adjusted for splits and bonuses.
import { readFile } from 'node:fs/promises';
import { adjust, pool, readBars } from './nse.js';
import { COMPANIES } from './universe.js';

export async function openLibrary(dir) {
  const j = JSON.parse(await readFile(`${dir}/own.json`, 'utf8')), b = await readFile(`${dir}/own.bin`), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), pool = {}, companies = {}, last = j.days.at(-1), r2 = (x) => Math.round(x * 100) / 100;
  j.shares.forEach((s, k) => {
    const inside = (d) => s.member.some(([a, z]) => d >= a && d < z), bars = Array.from({ length: s.n }, (_, i) => { const p = (s.off + i) * 6, d = j.days[f[p]], o = r2(f[p + 1]), c = r2(f[p + 4]); return { d, o, h: Math.max(r2(f[p + 2]), o, c), l: Math.min(r2(f[p + 3]), o, c), c, v: f[p + 5], m: inside(d) }; }).filter((x) => x.l > 0);
    if (!bars.length) return; const now = bars.at(-1).d === last && bars.at(-1).m, key = now ? s.sym : `${s.sym}~${k}`; pool[key] = bars; if (now) companies[key] = { name: s.name && s.name !== s.sym ? s.name : COMPANIES[s.sym]?.name ?? s.sym, sector: s.sector ?? 'Other' };
  });
  return { pool, companies, last, from: j.days[0] };
}
/** Adds the days since the library was made, from NSE's server. A split in between is found by comparing a day both sides know. */
export function splice(bars, fresh) {
  const at = new Map(bars.slice(-90).map((b) => [b.d, b.c])), shared = fresh.filter((b) => at.has(b.d)), end = bars.at(-1).d, add = fresh.filter((b) => b.d > end); if (!add.length) return bars; if (!shared.length) throw new Error('no day in common');
  const k = shared.at(-1).c / at.get(shared.at(-1).d), old = Math.abs(k - 1) < 0.005 ? bars : bars.map((b) => ({ ...b, o: b.o * k, h: b.h * k, l: b.l * k, c: b.c * k, v: b.v / k }));
  return [...old, ...add.map((b) => ({ ...b, m: true }))];
}
export async function loadLibrary(dir, market, emit = () => {}) {
  const lib = await openLibrary(dir), index = await market.index(2), asOf = index.at(-1).d, missing = [], syms = Object.keys(lib.companies), notes = []; let n = 0;
  if (asOf > lib.last) await pool(syms, 5, async (s) => {
    try { const raw = await market.once(`${s}|recent`, async () => { const j = await market.call('get_stock_history', { symbol: s, months: 1, endDate: 'today' }), b = readBars(j, s), ca = await (b[0].d < asOf ? market.call('get_corporate_actions', { symbol: s, fromDate: lib.last, toDate: asOf }) : { actions: [] }); return adjust(b, ca.actions ?? [], s); }); notes.push(...raw.notes); lib.pool[s] = splice(lib.pool[s], raw.bars); if (lib.pool[s].at(-1).d !== asOf) missing.push(s); } catch { missing.push(s); }
    emit({ type: 'loading', done: ++n, of: syms.length });
  });
  if (missing.length > syms.length * 0.2) throw Object.assign(new Error('NSE’s server didn’t send enough of the latest prices'), { code: 'prices' });
  const data = Object.fromEntries(syms.filter((s) => !missing.includes(s) && lib.pool[s].length > 260).map((s) => [s, lib.pool[s]]));
  return { data, pool: lib.pool, companies: lib.companies, index, asOf, missing, notes, from: lib.from, about: `every company that was in the Nifty 500 at the time, from ${lib.from}, including those that later failed or left` };
}
