// The team's long memory, in Pinecone: ideas they tested, trades they argued about, lessons they learned. Searched by meaning.
// Words only. No prices, no account details, no holdings.
import { discover } from './connectors.js';
const API = 'https://api.pinecone.io', VERSION = '2025-10', MODEL = 'llama-text-embed-v2', DIM = 1024;
/** `base` is api.pinecone.io with a key, or a Sprites connector's address, where no key is needed here. */
export class Recall {
  constructor({ key = null, base = API, index = 'dalal-wasteland', space = 'desk', get = fetch } = {}) { Object.assign(this, { key, base: base.replace(/\/$/, ''), index, space, get, host: null }); }
  async send(url, body, method = 'POST', again = false) {
    const res = await this.get(url, { method, headers: { 'content-type': 'application/json', 'x-pinecone-api-version': VERSION, ...(this.key ? { 'api-key': this.key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
    if (res.status === 502 && !again) { await new Promise((r) => setTimeout(r, 3000)); return this.send(url, body, method, true); }
    if (res.status === 404 && method === 'GET') return null; if (!res.ok) throw new Error(`Pinecone answered ${res.status}: ${(await res.text()).slice(0, 160)}`); return res.json();
  }
  /** Finds the index, or makes one of the free kind, and waits until it is ready. */
  async open() {
    if (this.host) return this.host; let ix = await this.send(`${this.base}/indexes/${this.index}`, null, 'GET');
    if (!ix) { await this.send(`${this.base}/indexes`, { name: this.index, dimension: DIM, metric: 'cosine', spec: { serverless: { cloud: 'aws', region: 'us-east-1' } } }); }
    for (let n = 0; n < 30 && !ix?.status?.ready; n++) { await new Promise((r) => setTimeout(r, 1000)); ix = await this.send(`${this.base}/indexes/${this.index}`, null, 'GET'); }
    if (!ix?.status?.ready) throw new Error('Pinecone did not get the index ready in time');
    return (this.host = this.base === API ? `https://${ix.host}` : `${this.base}/indexes/${this.index}`);
  }
  async embed(texts, kind) { const r = await this.send(`${this.base}/embed`, { model: MODEL, parameters: { input_type: kind, truncate: 'END', dimension: DIM }, inputs: texts.map((text) => ({ text })) }); return r.data.map((x) => x.values); }
  /** items: [{ id, text, kind, on }] */
  async save(items) { if (!items.length) return; const host = await this.open(), v = await this.embed(items.map((x) => x.text), 'passage'); await this.send(`${host}/vectors/upsert`, { namespace: this.space, vectors: items.map((x, i) => ({ id: x.id, values: v[i], metadata: { text: x.text.slice(0, 1500), kind: x.kind, on: x.on } })) }); }
  async find(question, k = 6) { const host = await this.open(), [vector] = await this.embed([question], 'query'); const r = await this.send(`${host}/query`, { namespace: this.space, vector, topK: k, includeMetadata: true }); return (r.matches ?? []).filter((m) => m.score > 0.2).map((m) => ({ ...m.metadata, closeness: Math.round(m.score * 100) / 100 })); }
}
/** On a Sprite, through its Pinecone connector, with no key here. Elsewhere, with PINECONE_API_KEY. Otherwise there is no long memory. */
export async function openRecall(more = {}) { const base = (await discover()).pinecone; return base ? new Recall({ base, ...more }) : process.env.PINECONE_API_KEY ? new Recall({ key: process.env.PINECONE_API_KEY, ...more }) : null; }
/** What a meeting leaves behind, in words. */
export function memories(r) {
  const on = r.date, tests = r.tests.map((t) => ({ id: `${on}-${t.id}`, kind: 'idea tested', on, text: `Idea: ${t.idea} Rule: ${t.rule.conditions.map((c) => `${c.measure}(${c.n}) ${c.op} ${c.value}`).join(', ')}, stop ${t.rule.stop_pct}%, held up to ${t.rule.hold_days} days. Verdict: ${t.grade}. ${t.why}` }));
  const plans = r.plans.map((p) => ({ id: `${on}-${p.id}`, kind: 'trade proposed', on, text: `Proposed ${p.name} (${p.sector}). Why: ${p.why} Wrong if: ${p.wrong_if} The risk manager said: ${p.objection}` })), no = r.refused.map((x, i) => ({ id: `${on}-no${i}`, kind: 'trade refused', on, text: `Refused ${x.sym}, by ${x.by}. ${x.why}` }));
  const words = (x) => ({ ...x, text: x.text.replace(/₹\s?[\d,.]+\d/g, 'a price') });
  return [...tests, ...plans, ...no, { id: `${on}-sum`, kind: 'meeting', on, text: r.reports.market?.report ? `Market that day: ${r.reports.market.view}. ${r.plans.length} trades proposed.` : `${r.plans.length} trades proposed.` }].map(words);
}
