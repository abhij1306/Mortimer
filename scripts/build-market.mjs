// Builds the first copy of the candle and futures library. Run once: node scripts/build-market.mjs data
// After that the desk only fetches the newest days.
import { readFile, writeFile } from 'node:fs/promises';
import { candle, list, numOf, pool, positioning, put, rows } from '../src/data/binance.js';
import { toBars } from '../src/coins.js';

const dir = process.argv[2] ?? 'data', only = process.argv[3], { data } = toBars(JSON.parse(await readFile(`${dir}/prices.json`, 'utf8'))), coins = Object.keys(data);
const names = async (p) => new Set((await list(p)).map((x) => x.split('/').at(-2)));
const save = (f, x) => writeFile(`${dir}/${f}`, JSON.stringify(x)), MAJORS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'LTC'];

if (!only || only === 'candles') {
  const spot = await names('data/spot/monthly/klines/'), out = {}, jobs = [];
  await pool(coins.filter((s) => spot.has(`${s}USDT`)), 20, async (s) => { for (const k of await list(`data/spot/monthly/klines/${s}USDT/1d/`)) jobs.push([s, k.slice(5)]); });
  console.log('candles', jobs.length, 'files'); let n = 0;
  await pool(jobs, 40, async ([s, p]) => { for (const r of (await rows(p)) ?? []) put((out[s] ??= {}), ...candle(r)); if (++n % 1000 === 0) console.log(n); });
  await save('candles.json', { coins: out });
}
if (!only || only === 'funding') {
  const perp = await names('data/futures/um/monthly/fundingRate/'), out = {}, jobs = [];
  await pool(coins.filter((s) => perp.has(`${s}USDT`)), 20, async (s) => { for (const k of await list(`data/futures/um/monthly/fundingRate/${s}USDT/`)) jobs.push([s, k.slice(5)]); });
  console.log('funding', jobs.length, 'files');
  await pool(jobs, 40, async ([s, p]) => { const sum = {}; for (const r of (await rows(p)) ?? []) { const d = Math.floor(+r[0] / 86_400_000); sum[d] = (sum[d] ?? 0) + +r[2]; } for (const [d, x] of Object.entries(sum)) put((out[s] ??= {}), +d, { f: +(x * 100).toFixed(5) }); });
  await save('funding.json', { coins: out });
}
if (!only || only === 'positions') {
  const out = {}, jobs = [];
  for (const s of MAJORS) for (const k of await list(`data/futures/um/daily/metrics/${s}USDT/`)) if (k.endsWith('.zip') && k.slice(-14, -4) >= '2021-12-01') jobs.push([s, k.slice(5)]);
  console.log('positions', jobs.length, 'files'); let n = 0;
  await pool(jobs, 60, async ([s, p]) => { const r = await rows(p); if (r?.length) put((out[s] ??= {}), numOf(p.slice(-14, -4)), positioning(r)); if (++n % 2000 === 0) console.log(n); });
  await save('positions.json', { coins: out });
}
