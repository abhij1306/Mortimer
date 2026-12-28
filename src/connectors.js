// Finds this Sprite's connectors and calls them through the Sprites gateway.
// No API key is ever read, stored or needed here: the gateway adds it.
const GATEWAYS = process.env.GATEWAY_URL ? [process.env.GATEWAY_URL] : ['http://sprite.internal/v1/gateway', 'https://api.sprites.dev/v1/gateway'];
let cache = { at: 0, map: {} };

/** { provider: base address } for every connector this Sprite may use. */
export async function discover() {
  if (Date.now() - cache.at < (Object.keys(cache.map).length ? 60_000 : 10_000)) return cache.map;
  const map = {};
  for (const gateway of GATEWAYS) {
    try {
      const res = await fetch(`${gateway}/list`, { signal: AbortSignal.timeout(4000) }); if (!res.ok) continue;
      for (const c of (await res.json()).connections ?? []) if (c.provider && c.gateway_base_url) map[c.provider] ??= c.gateway_base_url.replace(/\/$/, '');
      break;
    } catch { /* not on a Sprite, or the other Sprites version */ }
  }
  cache = { at: Date.now(), map }; return map;
}
/** Posts JSON to a connector. A brief 502 or 503 from the gateway is tried once more. */
export async function post(url, body, { ms = 180_000, get = fetch, again = false } = {}) {
  const res = await get(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  if (res.ok) return res.json(); const text = (await res.text()).slice(0, 300);
  if ([502, 503].includes(res.status) && !again) { await new Promise((r) => setTimeout(r, 4000)); return post(url, body, { ms, get, again: true }); }
  throw Object.assign(new Error(`The connector answered ${res.status}: ${text}`), { status: res.status });
}
