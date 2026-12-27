// Prices as the team may see them. A View never hands out a bar later than its own date, so no agent can peek at tomorrow.

/** One bar: { d: date, o, h, l, c, v }. Dates are strings that sort in time order. */
export class Tape {
  constructor({ dates, bars, companies, news = [], name, real = false, headlines = null }) { Object.assign(this, { dates, bars, companies, news, name, real, headlines }); }
  has(date) { return this.dates.includes(date); }
  next(date) { return this.dates.find((d) => d > date) ?? null; }
  view(date) { return new View(this, date); }
}

export class View {
  #tape; #cut = new Map();
  constructor(tape, date) { this.#tape = tape; this.date = date; }
  get symbols() { return Object.keys(this.#tape.companies); }
  company(sym) { return this.#tape.companies[sym] ?? null; }
  bars(sym) {
    if (this.#cut.has(sym)) return this.#cut.get(sym);
    const all = this.#tape.bars[sym] ?? []; let lo = 0, hi = all.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid].d <= this.date) lo = mid + 1; else hi = mid; }
    const out = all.slice(0, lo); this.#cut.set(sym, out); return out;
  }
  /** Today's bar, or null if the share did not trade today. */
  today(sym) { const b = this.bars(sym).at(-1); return b?.d === this.date ? b : null; }
  close(sym) { return this.bars(sym).at(-1)?.c ?? null; }
  /** Headlines from the last few sessions, newest first. Null means there is no news source, which is not the same as no news. */
  async news(sym, sessions = 5) {
    if (this.#tape.real) return this.#tape.headlines ? this.#tape.headlines(this.company(sym).name, this.date) : null;
    const seen = this.#tape.dates.filter((d) => d <= this.date), from = seen[Math.max(0, seen.length - sessions)];
    return this.#tape.news.filter((n) => n.sym === sym && n.d >= from && n.d <= this.date).reverse();
  }
}
