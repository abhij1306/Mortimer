// Real Bitcoin option volatility.
// Today and since April 2026: daily at-the-money volatility and 25-delta skew per term, published by Derivasys (https://derivasys.com).
// June 2023 to November 2024: Binance's own 30-day Bitcoin volatility index, from its open archive. It has no skew.
// That index is not what an option near the price costs: it also counts the dear far strikes. Checked against Binance's own option prices on 48 days
// of May to October 2023, options near the price stood at 0.88 of it (0.82 to 0.96 on most days), and at 0.86 where the two sources meet in April 2026.
import { dayOf, list, numOf, pool, rows } from './binance.js';

const API = 'https://api.derivasys.com/api/v1/data/BTC', TERMS = { '1W': 7, '2W': 14, '1M': 30, '2M': 61, '3M': 91, '6M': 182, '1Y': 365 };
export const CREDIT = { name: 'Derivasys', url: 'https://derivasys.com/api/data', licence: 'Research Artifact Licence', licence_url: 'https://www.derivasys.com/research-artifact-license/v1' };

const get = async (url) => {
  for (let n = 1; ; n++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(30_000) }); if (!r.ok) throw new Error(`it answered ${r.status}`); return await r.json(); } catch (e) { if (n >= 4) throw new Error(`The volatility source didn't answer: ${e.message}`); await new Promise((r) => setTimeout(r, 1500 * n)); }
  }
};
/** One published day as { terms: { days: [atm, skew, wings] } }, all in volatility points. Terms the source left out stay out. */
export function surface(o) {
  const terms = {};
  for (const t of o.tenors ?? []) { const d = TERMS[t.tenor], a = t.atmIv?.current; if (d && a > 0) terms[d] = [a, t.rr25?.current ?? 0, t.bf25?.current ?? 0]; }
  return Object.keys(terms).length ? { terms } : null;
}
/** Adds the days that are missing. `vol` is { days: { date: { terms, index? } } }. */
export async function refreshVol(vol = { days: {} }, { now = Date.now() } = {}) {
  const today = dayOf(Math.floor(now / 86_400_000)), known = Object.keys(vol.days).filter((d) => d >= '2026').sort();
  for (let from = known.at(-1) ?? '2026-04-22'; from <= today;) {
    const to = dayOf(Math.min(numOf(from) + 30, numOf(today))), r = await get(`${API}/observations?start=${from}&end=${to}&limit=31`);
    for (const o of r.observations) { const s = surface(o); if (s) vol.days[o.reportDate] = s; }
    from = dayOf(numOf(to) + 1);
  }
  return vol;
}
/** An index day turned into the volatility options near the price really had. Skew changed sign over the years, so none is assumed. */
export const fromIndex = (index) => { const atm = Math.round(index * 88) / 100; return { terms: { 30: [atm, 0, Math.round(atm * 3.5) / 100] }, index }; };
export async function oldIndex(vol = { days: {} }) {
  const files = (await list('data/option/daily/BVOLIndex/BTCBVOLUSDT/')).filter((x) => x.endsWith('.zip') && !vol.days[x.slice(-14, -4)]);
  await pool(files, 12, async (k) => { const r = await rows(k.slice(5)); if (r?.length) vol.days[k.slice(-14, -4)] = fromIndex(+(+r.at(-1)[4]).toFixed(2)); });
  return vol;
}
