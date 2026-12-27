// Finds this Sprite's connectors and calls them through the Sprites gateway.
// No API key is ever read, stored or needed here: the gateway adds it.
import { DIMS } from './memory.js';

const GATEWAYS = process.env.GATEWAY_URL
  ? [process.env.GATEWAY_URL]
  : ['http://sprite.internal/v1/gateway', 'https://api.sprites.dev/v1/gateway'];
const MODEL_PROVIDERS = ['anthropic', 'claude', 'openrouter', 'gemini'];
const DEFAULT_MODEL = {
  anthropic: 'claude-haiku-5-5',
  claude: 'claude-haiku-5-5',
  openrouter: 'openrouter/auto',
  gemini: 'gemini-flash-latest',
};
let cache = { at: 0, map: {} };

export async function discover() {
  const ttl = Object.keys(cache.map).length ? 300_000 : 30_000;
  if (Date.now() - cache.at < ttl) return cache.map;
  const map = {};
  for (const gateway of GATEWAYS) {
    try {
      const res = await fetch(`${gateway}/list`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) continue;
      const { connections = [] } = await res.json();
      for (const c of connections) {
        if (c.provider && c.gateway_base_url) map[c.provider] ??= c.gateway_base_url.replace(/\/$/, '');
      }
      break;
    } catch { /* not on a Sprite, or the other Sprites version */ }
  }
  cache = { at: Date.now(), map };
  return map;
}

export async function status() {
  const map = await discover();
  return { pinecone: !!map.pinecone, model: MODEL_PROVIDERS.find((p) => map[p]) ?? null, exa: !!map.exa };
}

async function post(url, body, headers = { 'content-type': 'application/json' }, ms = 12_000) {
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok) throw new Error(`connector answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

/** Asks whichever model connector is available for a JSON object. */
export async function askModel(system, user) {
  const map = await discover();
  const provider = MODEL_PROVIDERS.find((p) => map[p]);
  if (!provider) throw new Error('no model connector');
  const base = map[provider];
  const model = process.env.MODEL || DEFAULT_MODEL[provider];
  let text;
  if (provider === 'gemini') {
    const r = await (await post(`${base}/v1beta/models/${model}:generateContent`, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json' },
    })).json();
    text = r.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  } else if (provider === 'openrouter') {
    const r = await (await post(`${base}/chat/completions`, {
      model, max_tokens: 1500,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    })).json();
    text = r.choices?.[0]?.message?.content;
  } else {
    const r = await (await post(`${base}/v1/messages`, {
      model, max_tokens: 1500, system, messages: [{ role: 'user', content: user }],
    }, { 'content-type': 'application/json', 'anthropic-version': '2023-06-01' })).json();
    text = r.content?.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }
  const json = String(text ?? '').match(/\{[\s\S]*\}/);
  if (!json) throw new Error('model did not answer with JSON');
  return JSON.parse(json[0]);
}

/** The team's memory in Pinecone. One index, one namespace; every record carries the desk it belongs to. */
export class PineconeMemory {
  static ready = null;
  constructor(desk, index = process.env.PINECONE_INDEX || 'woolly-street') { Object.assign(this, { desk, index }); }
  async base() {
    const { pinecone } = await discover();
    if (!pinecone) throw new Error('no Pinecone connector');
    PineconeMemory.ready ??= this.ensureIndex(pinecone).catch((e) => { PineconeMemory.ready = null; throw e; });
    await PineconeMemory.ready;
    return `${pinecone}/indexes/${this.index}`;
  }
  async ensureIndex(pinecone) {
    const res = await fetch(`${pinecone}/indexes/${this.index}`, { signal: AbortSignal.timeout(8000) });
    if (res.ok) return;
    if (res.status !== 404) throw new Error(`Pinecone answered ${res.status}`);
    await post(`${pinecone}/indexes`, { name: this.index, dimension: DIMS, metric: 'cosine', spec: { serverless: { cloud: 'aws', region: 'us-east-1' } } });
  }
  async save({ id, vector, ...m }) {
    await post(`${await this.base()}/vectors/upsert`, { vectors: [{ id: `${this.desk}:${id}`, values: vector, metadata: { ...m, desk: this.desk } }], namespace: 'trades' }, undefined, 8000);
  }
  async recall(vector, k = 8) {
    const r = await (await post(`${await this.base()}/query`, { vector, topK: k, filter: { desk: { $eq: this.desk } }, includeMetadata: true, namespace: 'trades' }, undefined, 5000)).json();
    return (r.matches ?? []).filter((m) => m.score > 0.6).map((m) => ({ id: m.id, score: m.score, ...m.metadata }));
  }
}

/** Real headlines for the private desk, through the Exa connector. */
export async function headlines(name, date, now = Date.now()) {
  const { exa } = await discover(); if (!exa) throw new Error('no news connector');
  const r = await (await post(`${exa}/search`, { query: `${name} NSE share news`, type: 'auto', category: 'news', numResults: 6, startPublishedDate: new Date(now - 7 * 86_400_000).toISOString() })).json();
  return (r.results ?? []).filter((x) => x.title).map((x) => ({ d: (x.publishedDate ?? date).slice(0, 10), source: 'Newspaper', text: String(x.title).slice(0, 200) }));
}
