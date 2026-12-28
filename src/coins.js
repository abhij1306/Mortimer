// Real daily crypto prices from Coin Metrics' community data: https://coinmetrics.io, CC BY-NC 4.0 (free to show with credit, not for commercial use). No key.
// Each price is the coin's fixed closing price at 00:00 UTC. Coins that later collapsed or vanished are kept, so past results aren't flattered.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
const API = 'https://community-api.coinmetrics.io/v4', DAY = 86_400_000, START = '2017-06-01';
export const CREDIT = { name: 'Coin Metrics', url: 'https://coinmetrics.io', licence: 'CC BY-NC 4.0', licence_url: 'https://creativecommons.org/licenses/by-nc/4.0/' };
export const MEMBERS = 40, MIN_VOLUME = 5e6, SEASONED = 180; // a coin counts while it is one of the 40 most traded, trades over $5m a day and has half a year of prices
const dayOf = (n) => new Date(n * DAY).toISOString().slice(0, 10), numOf = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY), sig = (x) => +(+x).toPrecision(8);
const GOLD = new Set(['paxg', 'xaut', 'kau']); // gold sold as a token
/** Copies of a coin on another chain, and shares or funds sold as tokens, are not separate coins. */
export const isCopy = (id) => /_(eth|sol|bsc|avaxc|xlm|xrp|trx|omni|evm|native|eos|sepolia|new|[a-z]+\.eth)$/.test(id) || /\.e_/.test(id);

export class CoinMetrics {
  constructor({ get = fetch, pause = 650 } = {}) { Object.assign(this, { get, pause, next: 0 }); }
  /** One request at a time, inside the free limit of 10 every 6 seconds. */
  async call(url) {
    for (let n = 0; ; n++) {
      const wait = this.next - Date.now(); this.next = Math.max(Date.now(), this.next) + this.pause; if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try { const res = await this.get(url, { signal: AbortSignal.timeout(60_000) }); if (!res.ok) throw Object.assign(new Error(`Coin Metrics answered ${res.status}`), { final: res.status < 500 && res.status !== 429 }); return await res.json(); }
      catch (e) { if (e.final || n >= 5) throw new Error(`The price source didn't answer. ${e.message}`); await new Promise((r) => setTimeout(r, 2000 * (n + 1))); }
    }
  }
  async all(path) { const rows = []; for (let u = `${API}/${path}`; u; ) { const r = await this.call(u); rows.push(...r.data); u = r.next_page_url; } return rows; }
  async ids() { return (await this.all('catalog-v2/asset-metrics?metrics=PriceUSD&page_size=10000')).map((x) => x.asset).filter((id) => !isCopy(id)).sort(); }
  names(ids) { return this.all(`reference-data/assets?assets=${ids.join(',')}&page_size=1000`); }
  chain(ids, metrics, from) { return this.all(`timeseries/asset-metrics?assets=${ids.join(',')}&metrics=${metrics.join(',')}&frequency=1d&page_size=10000&paging_from=start&start_time=${from}`); }
  prices(ids, from) { return this.all(`timeseries/asset-metrics?assets=${ids.join(',')}&metrics=PriceUSD,volume_reported_spot_usd_1d&frequency=1d&page_size=10000&paging_from=start&start_time=${from}`); }
}
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** Adds rows from the source to the library. A coin is { from: day number, c: closes, v: dollars traded }, one entry per day. */
export function addRows(lib, rows) {
  for (const r of rows) {
    if (!(+r.PriceUSD > 0)) continue; const d = numOf(r.time.slice(0, 10)), k = (lib.coins[r.asset] ??= { from: d, c: [], v: [] }), i = d - k.from; if (i < 0) continue;
    while (k.c.length < i) { k.c.push(k.c.at(-1)); k.v.push(0); } // a missing day carries the last price and no trading
    k.c[i] = sig(r.PriceUSD); k.v[i] = Math.round(+(r.volume_reported_spot_usd_1d ?? 0));
  }
  return lib;
}
/** Brings the library up to date, or builds it the first time (about 4 minutes). */
export async function refresh(file, { source = new CoinMetrics(), emit = () => {}, now = Date.now() } = {}) {
  let lib = await readFile(file, 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return null; throw e; }); const yesterday = dayOf(Math.floor(now / DAY) - 1); if (lib?.last >= yesterday) return lib;
  lib ??= { coins: {}, names: {} }; const ids = await source.ids(), old = ids.filter((x) => lib.coins[x]), fresh = ids.filter((x) => !lib.coins[x]), jobs = [...chunks(old, 100).map((g) => [g, dayOf(numOf(lib.last ?? START) - 3)]), ...chunks(fresh, 15).map((g) => [g, START])]; let n = 0;
  for (const [g, from] of jobs) { addRows(lib, await source.prices(g, from)); emit({ type: 'loading', done: ++n, of: jobs.length }); }
  for (const g of chunks(ids.filter((x) => !lib.names[x]), 100)) for (const x of await source.names(g)) lib.names[x.asset] = x.full_name;
  const btc = lib.coins.btc; if (!btc) throw new Error('The price source sent no Bitcoin prices'); lib.last = dayOf(btc.from + btc.c.length - 1); lib.built = new Date(now).toISOString();
  const i = file.lastIndexOf('/'); if (i > 0) await mkdir(file.slice(0, i), { recursive: true }); await writeFile(`${file}.new`, JSON.stringify(lib)); await rename(`${file}.new`, file); return lib;
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? NaN; };
/** Correlation of daily moves over the days both have. */
function follows(a, b) {
  const lo = Math.max(a.from, b.from) + 1, hi = Math.min(a.from + a.c.length, b.from + b.c.length), x = [], y = []; for (let d = lo; d < hi; d++) { x.push(Math.log(a.c[d - a.from] / a.c[d - a.from - 1])); y.push(Math.log(b.c[d - b.from] / b.c[d - b.from - 1])); }
  if (x.length < 60) return 0; const m = (q) => q.reduce((s, z) => s + z, 0) / q.length, mx = m(x), my = m(y); let xy = 0, xx = 0, yy = 0; for (let i = 0; i < x.length; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; } return xy / Math.sqrt(xx * yy || 1);
}
/**
 * Turns the library into bars the lab can use: { d, c, v, m }. `m` says whether the coin belonged to the most traded group on that day,
 * judged only from what was known then. Stablecoins, wrapped copies and impossible price jumps are taken out.
 */
export function toBars(lib) {
  const nice = (id) => { const s = id.replace(/_.*$/, ''); return (s !== id && lib.coins[s] ? id : s).toUpperCase(); }, main = ['btc', 'eth', 'sol', 'bnb'].filter((x) => lib.coins[x]), data = {}, wrapped = [], cut = [], rank = {}, names = {};
  for (const [id, k] of Object.entries(lib.coins)) {
    if (k.c.length < SEASONED + 20 || GOLD.has(id)) continue; const twin = main.find((x) => x !== id && !main.includes(id) && follows(k, lib.coins[x]) > 0.95); if (twin) { wrapped.push(id); continue; }
    let start = 0; for (let i = 1; i < k.c.length; i++) if (k.c[i] / k.c[i - 1] > 20) start = i; // up 20 times in a day is a new coin or a data fault, so its history starts there. A fall is kept: some were real.
    if (start) cut.push(id); const n = k.c.length, bars = [], vol = [], calm = [];
    for (let i = start; i < n; i++) {
      vol.push(k.v[i]); if (vol.length > 30) vol.shift(); calm.push(i > start ? Math.abs(k.c[i] / k.c[i - 1] - 1) : 1); if (calm.length > 60) calm.shift(); const bar = { d: dayOf(k.from + i), c: k.c[i], v: k.v[i], m: false }; bars.push(bar);
      if (i - start < SEASONED) continue; const typical = (bar.typical = bars[bars.length - 2].typical && i % 5 ? bars[bars.length - 2].typical : { v: median(vol), peg: median(calm) < 0.005 });
      if (!typical.peg && typical.v >= MIN_VOLUME) (rank[bar.d] ??= []).push([typical.v, bar]);
    }
    data[nice(id)] = bars; names[nice(id)] = lib.names[id] ?? nice(id);
  }
  for (const rows of Object.values(rank)) rows.sort((a, b) => b[0] - a[0]).slice(0, MEMBERS).forEach(([, bar]) => { bar.m = true; });
  for (const [s, b] of Object.entries(data)) { if (!b.some((x) => x.m)) delete data[s]; else for (const x of b) delete x.typical; }
  return { data, asOf: lib.last, wrapped, cut, names: Object.fromEntries(Object.keys(data).map((s) => [s, names[s]])) };
}
/** The coins the team may buy today: members of the most traded group with a price for the latest day. */
export const today = (data, asOf) => Object.keys(data).filter((s) => data[s].at(-1).d === asOf && data[s].at(-1).m);
