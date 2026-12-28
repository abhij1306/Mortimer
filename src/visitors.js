// What Mortimer remembers about somebody who comes back: the coins they told him about, how they like to trade, and what they asked before. No name, no address, no sign-up.
// Each person has one small file, found only with the random key in their own browser. The key itself is not stored, only its fingerprint. One press erases the file.
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
const DAYS = 60, MOST = 3000, blank = () => ({ since: new Date().toISOString().slice(0, 10), holds: [], style: [], asks: [] }), cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Things that have no place in a trading notebook, whoever wrote them down. */
const PRIVATE = /\b(wife|husband|partner|child|kids?|son|daughter|mother|father|rent|loan|debt|mortgage|savings?|salary|ill|illness|sick|cancer|depress\w*|suicid\w*|divorce\w*|religio\w*|church|gay|pregnan\w*|address|phone|e-?mail|passport)\b|@|\d{6,}/i;

export class Visitors {
  constructor(dir) { this.dir = `${dir}/visitors`; this.lines = new Map(); this.gone = new Set(); }
  static key() { return randomBytes(16).toString('hex'); }
  path(key) { if (!/^[0-9a-f]{32}$/.test(key ?? '')) throw new Error('That is not a key'); return `${this.dir}/${createHash('sha256').update(key).digest('hex').slice(0, 40)}.json`; }
  async read(key) { if (!key) return blank(); try { return { ...blank(), ...JSON.parse(await readFile(this.path(key), 'utf8')) }; } catch { return blank(); } }
  /** One change at a time to one person's file. */
  change(key, f) {
    const p = this.path(key); if (this.gone.has(p)) return Promise.resolve(blank()); const line = (this.lines.get(p) ?? Promise.resolve()).catch(() => {}).then(async () => { if (this.gone.has(p)) return blank(); const v = await this.read(key); f(v); await mkdir(this.dir, { recursive: true }); await writeFile(`${p}.new`, JSON.stringify(v), { mode: 0o600 }); await rename(`${p}.new`, p); return v; });
    this.lines.set(p, line); line.catch(() => {}).finally(() => { if (this.lines.get(p) === line) this.lines.delete(p); }); return line;
  }
  /** Gone for good: an answer still being worked on can't write it back. */
  async erase(key) { const p = this.path(key); this.gone.add(p); await this.lines.get(p)?.catch(() => {}); await rm(p, { force: true }); }
  /** Notes a fact they told him about themselves. */
  note(key, { kind, coin, paid, note }) {
    const c = cut(coin, 12).toUpperCase(); if (kind !== 'style' && !/^[A-Z0-9]{1,12}$/.test(c)) throw new Error('Which coin?'); const t = cut(note, 90); if (kind === 'style' && (!t || PRIVATE.test(t))) throw new Error('That is not something to write down. Only how they like to trade');
    return this.change(key, (v) => { if (kind === 'style') v.style = [...v.style.filter((x) => x !== t), t].slice(-4); else { const old = v.holds.find((h) => h.coin === c); v.holds = v.holds.filter((h) => h.coin !== c); if (kind === 'holds') v.holds = [...v.holds, { coin: c, paid: +paid > 0 ? +paid : old?.paid ?? null, on: new Date().toISOString().slice(0, 10) }].slice(-12); } });
  }
  /** Notes a trade they brought and what he said. The same trade on the same day is one entry. */
  asked(key, { coin, name, hold, stop, price, on, said }) { return this.change(key, (v) => { v.asks = [...v.asks.filter((a) => !(a.coin === coin && a.hold === hold && a.stop === stop && a.on === on)), { coin, name, hold, stop, price, on, said, at: new Date().toISOString().slice(0, 10) }].slice(-30); }); }
  /** Files nobody has come back to are thrown away. */
  async sweep() { const all = await Promise.all((await readdir(this.dir).catch(() => [])).map(async (f) => ({ f, at: (await stat(`${this.dir}/${f}`).catch(() => ({ mtimeMs: 0 }))).mtimeMs }))); all.sort((a, b) => b.at - a.at); for (const [i, x] of all.entries()) if (i >= MOST || Date.now() - x.at > DAYS * 86_400_000) await rm(`${this.dir}/${x.f}`, { force: true }); }
}
