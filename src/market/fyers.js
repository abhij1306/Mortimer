// Real daily prices for the owner's private desk, from the owner's own Fyers login. Read only: nothing here can place an order.
// Set FYERS_BASE to a Sprites "Custom API" connector for https://api-t1.fyers.in/data, so the login token stays off the Sprite.
// Fyers logs everyone out daily, so the token in that connector has to be renewed each trading day.
import { Tape } from './tape.js';

const DAY = 86_400_000, iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export const istDate = (ms) => iso(ms + 5.5 * 3_600_000);

/** Fyers candles are [epoch seconds, open, high, low, close, volume]. Anything odd is refused, not repaired. */
export function readCandles(json, sym) {
  if (json?.s === 'no_data') return [];
  if (json?.s !== 'ok' || !Array.isArray(json.candles)) throw new Error(`${sym}: ${json?.message || 'no candles'}`);
  const byDate = new Map();
  for (const row of json.candles) {
    const [t, o, h, l, c, v] = row.map(Number);
    if (![t, o, h, l, c, v].every(Number.isFinite) || l <= 0 || h < Math.max(o, c, l) || l > Math.min(o, c) || v < 0) throw new Error(`${sym}: a broken candle`);
    byDate.set(istDate(t * 1000), { d: istDate(t * 1000), o, h, l, c, v });
  }
  return [...byDate.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
}

/** The last session that is certainly over: today only counts from 16:00 India time. */
export const lastFinished = (now) => { const day = istDate(now), hour = new Date(now + 5.5 * 3_600_000).getUTCHours(); return hour >= 16 ? day : istDate(now - DAY); };

export async function fyersTape(watchlist, { base = process.env.FYERS_BASE, days = 420, now = Date.now(), get = fetch, wait = 1250, headlines = null } = {}) {
  if (!base) throw new Error('FYERS_BASE is not set');
  const bars = {}, until = lastFinished(now);
  for (const sym of Object.keys(watchlist)) {
    bars[sym] = [];
    for (let to = now, left = days; left > 0; left -= 360, to -= 360 * DAY) {
      const q = new URLSearchParams({ symbol: `NSE:${sym}-EQ`, resolution: '1D', date_format: '1', range_from: istDate(to - (Math.min(left, 360) - 1) * DAY), range_to: istDate(to), cont_flag: '1' });
      const res = await get(`${base.replace(/\/$/, '')}/history?${q}`, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`Fyers answered ${res.status} for ${sym}${res.status === 401 ? '. The daily login has probably expired' : ''}`);
      bars[sym].unshift(...readCandles(await res.json(), sym).filter((b) => b.d <= until));
      await new Promise((ok) => setTimeout(ok, wait)); // Standard plan: 5 requests a second, 50 a minute
    }
  }
  const dates = [...new Set(Object.values(bars).flat().map((b) => b.d))].sort();
  if (!dates.length) throw new Error('Fyers sent no prices');
  return new Tape({ dates, bars, companies: watchlist, name: 'NSE prices from your Fyers login', real: true, headlines });
}
