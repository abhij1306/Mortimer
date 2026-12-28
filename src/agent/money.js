// What the desk may spend on its AI. Every request is priced from the tokens it really used and added up in a file, so a restart can't reset it.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** Dollars per million tokens: read, written to cache, read from cache, answered. */
const PRICES = { 'claude-opus-5-6': [4, 5, 0.2, 20], 'claude-sonnet-5-6': [2, 2.5, 0.1, 10], 'claude-haiku-5-5': [0.1, 0.125, 0.01, 0.5] }, SEARCH = 0.01;
/** All the money this desk may ever use, unless the owner raises it here. */
export const TOTAL = +(process.env.TOTAL_USD || 50);
export function priceOf(u, model) {
  const big = model === 'claude-haiku-5-5' && (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) > 100_000 ? 5 : 1, p = PRICES[model] ?? PRICES['claude-opus-5-6'];
  return (big * ((u.input_tokens ?? 0) * p[0] + (u.cache_creation_input_tokens ?? 0) * p[1] + (u.cache_read_input_tokens ?? 0) * p[2] + (u.output_tokens ?? 0) * p[3])) / 1e6 + (u.server_tool_use?.web_search_requests ?? 0) * SEARCH;
}
const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export class Purse {
  constructor(file, { total = TOTAL } = {}) { Object.assign(this, { file, total, line: Promise.resolve() }); }
  async read() { let s; try { s = JSON.parse(await readFile(this.file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; } s ??= { usd: 0, calls: 0, days: {} }; const d = (s.days[today()] ??= { usd: 0, calls: 0 }); return { ...s, day: d.usd, day_calls: d.calls, door: d.door ?? 0, total: this.total }; }
  /** Stops a request before it is made if the day's or the whole budget is gone. */
  async check(perDay) {
    const s = await this.read(); const stop = (m) => { throw Object.assign(new Error(m), { code: 'budget' }); };
    if (s.usd >= this.total) stop(`The desk has used its whole AI budget of $${this.total}.`); if (s.day >= perDay) stop(`The desk has used today's AI budget of $${perDay}. It opens again at midnight, or you can raise the daily budget in Settings.`);
  }
  /** One change to the file at a time, however many ask at once. */
  change(f) {
    return (this.line = this.line.catch(() => {}).then(async () => { const { day, day_calls, door, total, ...s } = await this.read(), out = f(s, s.days[today()]); await mkdir(dirname(this.file), { recursive: true }); await writeFile(`${this.file}.new`, JSON.stringify(s)); await rename(`${this.file}.new`, this.file); return out; }));
  }
  add(usd) { return this.change((s, d) => { s.usd += usd; s.calls++; d.usd += usd; d.calls++; }); }
  /** Sets money aside for one visitor's fight before it starts, in the file, so neither a crowd nor a crash can go past the visitors' limit. True when there was enough. */
  reserve(usd, { door, day }) { return this.change((s, d) => { const taken = d.door ?? 0; if (taken + usd > door + 1e-9 || d.usd + usd > day || s.usd + usd > this.total) return false; d.door = taken + usd; return true; }); }
  /** Puts back what a finished fight did not use, or adds what it used on top. */
  settle(usd) { return this.change((s, d) => { d.door = Math.max(0, (d.door ?? 0) + usd); }); }
}
