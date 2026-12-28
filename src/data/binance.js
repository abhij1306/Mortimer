// Daily candles, futures funding, open interest and trader positioning from Binance's open archive:
// https://data.binance.vision, CC BY-NC-SA 4.0. No key. Files appear a day or more after the day they describe.
import { inflateRawSync } from 'node:zlib';

const FILES = 'https://data.binance.vision/data', LIST = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
const DAY = 86_400_000;
export const CREDIT = { name: 'Binance Vision', url: 'https://data.binance.vision', licence: 'CC BY-NC-SA 4.0', licence_url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' };
export const dayOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const numOf = (d) => Math.round(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / DAY);
const dayOfTime = (t) => Math.floor((t > 1e14 ? t / 1000 : t) / DAY); // newer files count in microseconds

/** The text of the only file inside a zip. */
export function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('not a zip file');
  const dir = buf.readUInt32LE(end + 16), method = buf.readUInt16LE(dir + 10), size = buf.readUInt32LE(dir + 20), at = buf.readUInt32LE(dir + 42);
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), body = buf.subarray(start, start + size);
  return (method ? inflateRawSync(body) : body).toString('utf8');
}

/** Rows of one archive file, or null if that file doesn't exist (yet). */
export async function rows(path, { get = fetch, tries = 4 } = {}) {
  for (let n = 1; ; n++) {
    try {
      const res = await get(`${FILES}/${path}`, { signal: AbortSignal.timeout(30_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`the archive answered ${res.status}`);
      return unzip(Buffer.from(await res.arrayBuffer())).trim().split('\n').map((l) => l.trim().split(',')).filter((r) => /^\d/.test(r[0]));
    } catch (e) {
      if (n >= tries) throw new Error(`Binance's archive didn't answer for ${path}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1000 * n));
    }
  }
}

/** Every folder or file name under a prefix. */
export async function list(prefix, get = fetch) {
  const out = [];
  for (let marker = ''; ;) {
    const res = await get(`${LIST}?delimiter=/&prefix=${prefix}${marker ? `&marker=${encodeURIComponent(marker)}` : ''}`, { signal: AbortSignal.timeout(30_000) }), t = await res.text();
    const found = [...t.matchAll(/<CommonPrefixes><Prefix>([^<]+)|<Key>([^<]+)/g)].map((m) => m[1] ?? m[2]);
    out.push(...found);
    if (!t.includes('<IsTruncated>true') || !found.length) return out.filter((x) => !x.endsWith('.CHECKSUM'));
    marker = /<NextMarker>([^<]+)/.exec(t)?.[1] ?? found.at(-1);
  }
}

/** Runs `job` over `items`, a few at a time. */
export async function pool(items, size, job) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) await job(items[next++]); }));
}

const num = (x, d = 7) => +(+x).toPrecision(d);
/** A series is { from: day number, <column>: [value per day or null] }. */
export function put(series, day, values) {
  series.from ??= day;
  if (day < series.from) { const gap = series.from - day; for (const k in series) if (k !== 'from') series[k].unshift(...Array(gap).fill(null)); series.from = day; }
  for (const [k, v] of Object.entries(values)) { const a = (series[k] ??= []); while (a.length < day - series.from) a.push(null); a[day - series.from] = v; }
}
export const candle = (r) => [dayOfTime(+r[0]), { o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: Math.round(+r[7]), t: +(+r[10] / (+r[7] || 1)).toFixed(3) }];

/** One day's futures positioning: open interest in dollars, longs per short among all accounts and among large traders, and market buying per selling. */
export function positioning(rs) {
  const mean = (k) => { const a = rs.map((r) => parseFloat(r[k])).filter(Number.isFinite); return a.length ? num(a.reduce((x, y) => x + y, 0) / a.length, 5) : null; };
  const last = rs.reduce((a, b) => (b[0] > a[0] ? b : a));
  return { oi: Math.round(+last[3]), ls: mean(6), big: mean(5), tk: mean(7) };
}
