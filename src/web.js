// Web search through this Sprite's own connectors: Exa first, Tavily when Exa is out of credit or not answering. The free credits are shared with others, so both are counted and capped here.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { discover, post } from './connectors.js';
const utc = () => new Date().toISOString().slice(0, 10), flat = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n), date = (s) => (Number.isFinite(Date.parse(s)) ? new Date(s).toISOString().slice(0, 10) : null);
const ENGINES = {
  exa: { label: 'Exa', path: 'search', body: (query, since) => ({ query, type: 'auto', numResults: 8, contents: { highlights: { maxCharacters: 700 } }, ...(since ? { startPublishedDate: `${since}T00:00:00.000Z` } : {}) }), read: (j) => j.results.map((r) => ({ title: r.title, url: r.url, date: date(r.publishedDate), says: flat((r.highlights ?? []).join(' '), 700) })), usd: (j) => j.costDollars?.total ?? 0.01 },
  tavily: { label: 'Tavily', path: 'search', body: (query, since) => ({ query, topic: 'news', search_depth: 'basic', max_results: 8, ...(since ? { start_date: since } : {}) }), read: (j) => j.results.map((r) => ({ title: r.title, url: r.url, date: date(r.published_date), says: flat(r.content, 700) })), usd: () => 0 },
};
export class Web {
  /** `total` and `perDay` are dollars of Exa credit. `tavily` is searches a day. */
  constructor(file, { find = discover, call = post, total = 3, perDay = 0.35, tavily = 40 } = {}) { Object.assign(this, { file, find, call, total, perDay, tavily, line: Promise.resolve() }); }
  async ready() { const c = await this.find(); return !!(c.exa || c.tavily); }
  async used() { const s = await readFile(this.file, 'utf8').then(JSON.parse, () => ({ usd: 0, days: {} })), d = (s.days[utc()] ??= { usd: 0, exa: 0, tavily: 0, off: [] }); return [s, d]; }
  note(f) { return (this.line = this.line.catch(() => {}).then(async () => { const [s, d] = await this.used(); f(s, d); await writeFile(`${this.file}.new`, JSON.stringify(s)); await rename(`${this.file}.new`, this.file); })); }
  async search(query, since) {
    const at = await this.find(), [s, d] = await this.used(), q = flat(query, 300), from = /^\d{4}-\d\d-\d\d$/.test(since ?? '') ? since : null, open = { exa: s.usd < this.total && d.usd < this.perDay, tavily: d.tavily < this.tavily }; if (!q) throw new Error('Say what to search for');
    for (const k of ['exa', 'tavily']) {
      if (!at[k] || !open[k] || d.off.includes(k)) continue; const e = ENGINES[k];
      try { const j = await this.call(`${at[k]}/${e.path}`, e.body(q, from), { ms: 25_000 }), found = e.read(j).filter((r) => /^https?:\/\//.test(r.url)); await this.note((a, b) => { const usd = e.usd(j); a.usd += usd; b.usd += usd; b[k]++; }); return { by: e.label, found }; }
      catch (x) { console.error(`${e.label}: ${x.message}`); if ([401, 402, 403, 429, 432, 433].includes(x.status)) await this.note((a, b) => { b.off.push(k); }); } // out of credit or refused: not asked again today
    }
    throw new Error('No search engine can answer now: today\'s share of the free searches is used up, or the service is down. Report that the news could not be checked');
  }
}
