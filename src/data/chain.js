// What happens on the blockchains themselves, from Coin Metrics' community data (CC BY-NC 4.0).
// mv: market value divided by what holders paid for their coins ("MVRV"). ad: addresses active that day.
// nf: coins moved into exchanges minus coins moved out. ex: coins sitting on exchanges. The last two exist for Bitcoin and Ether only.
import { CoinMetrics } from '../coins.js';
import { numOf, dayOf, put } from './binance.js';

export async function refreshChain(chain = { coins: {} }, coins, { source = new CoinMetrics(), from = '2017-06-01', emit = () => {} } = {}) {
  const has = async (m) => new Set((await source.all(`catalog-v2/asset-metrics?metrics=${m}&page_size=10000`)).filter((a) => a.metrics.some((x) => x.frequencies.some((f) => f.frequency === '1d' && f.community))).map((a) => a.asset));
  const known = await has('CapMVRVCur'), ids = coins.map((c) => c.toLowerCase()).filter((id) => known.has(id)), start = chain.last ? dayOf(numOf(chain.last) - 3) : from;
  const add = (rows, f) => { for (const r of rows) put((chain.coins[r.asset.toUpperCase()] ??= {}), numOf(r.time), f(r)); };
  const n = (x, d = 6) => (x === undefined || x === null ? null : +(+x).toPrecision(d));
  for (let i = 0; i < ids.length; i += 12) { add(await source.chain(ids.slice(i, i + 12), ['CapMVRVCur', 'AdrActCnt'], start), (r) => ({ mv: n(r.CapMVRVCur, 5), ad: n(r.AdrActCnt, 7) })); emit({ done: i, of: ids.length }); }
  add(await source.chain(['btc', 'eth'], ['FlowInExNtv', 'FlowOutExNtv', 'SplyExNtv'], start), (r) => ({ nf: r.FlowInExNtv && r.FlowOutExNtv ? n(r.FlowInExNtv - r.FlowOutExNtv, 7) : null, ex: n(r.SplyExNtv, 9) }));
  const b = chain.coins.BTC; chain.last = dayOf(b.from + b.mv.length - 1); return chain;
}
