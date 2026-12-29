// The memory of shapes, in Pinecone. Not words: every vector here is ninety days of a real market, as one agent sees it.
// Each agent has a slice of its own. One more slice, the table, is shared: whatever the crew finds or rules in an argument is filed there under the shape the chart had that day,
// so the next time a chart like it turns up, they remember what they said about the last one and how it went.
import { discover } from './connectors.js';
import { LENS } from './shapes.js';

const API = 'https://api.pinecone.io', VERSION = '2026-10', DIM = 90, TABLE = 'table';
export class Twins {
  constructor({ key = null, base = API, index = 'mortimer-shapes', get = fetch, slow = 12_000 } = {}) { Object.assign(this, { key, base: base.replace(/\/$/, ''), index, get, slow, host: null }); }
  async send(url, body, { method = 'POST', ms = this.slow, tries = 2 } = {}) {
    const res = await this.get(url, { method, headers: { 'content-type': 'application/json', 'x-pinecone-api-version': VERSION, ...(this.key ? { 'api-key': this.key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(ms) });
    if ([429, 502, 503].includes(res.status) && tries > 1) { await new Promise((r) => setTimeout(r, 1500)); return this.send(url, body, { method, ms, tries: tries - 1 }); }
    if (res.status === 404 && method === 'GET') return null; if (!res.ok) throw new Error(`Pinecone answered ${res.status}: ${(await res.text()).slice(0, 200)}`); return res.json();
  }
  /** Finds the index. Only the loader may make one: a document index with one dense field for the shape and one text field for what was said. */
  async open(make = false) {
    if (this.host) return this.host; const at = `${this.base}/indexes/${this.index}`; let ix = await this.send(at, null, { method: 'GET' }); if (!ix && !make) throw new Error('There is no memory of shapes yet');
    if (!ix) await this.send(`${this.base}/indexes`, { name: this.index, schema: { fields: { shape: { type: 'dense_vector', dimension: DIM, metric: 'cosine' }, said: { type: 'string', full_text_search: { language: 'en' } } } } });
    for (let n = 0; make && n < 40 && !ix?.status?.ready; n++) { await new Promise((r) => setTimeout(r, 1500)); ix = await this.send(at, null, { method: 'GET' }); } if (!ix?.status?.ready) throw new Error('The memory of shapes is not ready');
    return (this.host = this.base === API ? `https://${ix.host}` : at);
  }
  async put(slice, documents) { if (!documents.length) return 0; const host = await this.open(); return (await this.send(`${host}/namespaces/${slice}/documents/upsert`, { documents }, { ms: 60_000, tries: 4 })).upserted_count; }
  /** Takes documents out of a slice for good. */
  async drop(slice, filter) { const host = await this.open(); return this.send(`${host}/namespaces/${slice}/documents/delete`, { filter }, { tries: 3 }).catch((e) => { if (/answered 404/.test(e.message)) return { matched_records: 0 }; throw e; }); } // a slice nobody has written to yet does not exist
  async search(slice, body) { const host = await this.open(), r = await this.send(`${host}/namespaces/${slice}/documents/search`, body); return (r.matches ?? r.result?.matches ?? []).map((m) => ({ id: m._id, close: m._score, ...m })); }

  /** The closest moments to one shape in one agent's slice. The filter runs before the ranking: nothing too recent, nothing far wilder or sleepier, and if asked, only coins that went on to die. */
  async like(who, shape, { before, span, died = false, take = 12, top = 150 }) {
    const f = [{ n: { $lte: before } }, ...(span ? [{ span: { $gte: span * 0.6 } }, { span: { $lte: span * 1.7 } }] : []), ...(died ? [{ died: { $eq: true } }] : [])];
    const all = await this.search(LENS[who].slice, { score_by: [{ type: 'dense_vector', fields: ['shape'], values: shape }], filter: { $and: f }, top_k: top, include_fields: ['coin', 'n', 'moved'] }), out = [];
    // One face for each coin, and two at most from the same few weeks: when everything falls together, ten coins are one witness.
    for (const x of all) { if (out.some((y) => y.coin === x.coin) || out.filter((y) => Math.abs(y.n - x.n) < 15).length > 1) continue; out.push({ id: x.id, coin: x.coin, n: x.n, close: x.close }); if (out.length === take) break; } return out;
  }
  /** All agents at once, each in its own slice. One that fails or has no shape is left out. */
  async everyone(shapes, opts) { const ask = Object.entries(shapes), r = await Promise.allSettled(ask.map(([who, v]) => this.like(who, v, { ...opts, span: who === 'technical' ? opts.span : null }))); if (r.length && r.every((x) => x.status === 'rejected')) throw r[0].reason; return Object.fromEntries(ask.map(([who], i) => [who, r[i].value]).filter(([, v]) => v?.length)); }

  /** Files what was said, under the shape of that day. */
  say(items) { return this.put(TABLE, items.map(({ id, shape, said, ...x }) => ({ _id: id, shape, said: said.slice(0, 1200), ...x }))); }
  /** What the crew said before, about a chart shaped like this one or about these words. Two rankings, fused by Pinecone in one request. */
  async heard(shape, words, { take = 5, not = null } = {}) {
    const r = await this.search(TABLE, { score_by: [{ alias: 'looks', type: 'dense_vector', fields: ['shape'], values: shape }, { alias: 'words', type: 'text', fields: ['said'], query: words }], fusion: { type: 'rrf', clauses: { looks: { weight: 2 }, words: { weight: 1 } } }, top_k: 30, include_fields: ['said', 'who', 'coin', 'day', 'ruling', 'talk'] });
    const pick = r.filter((x) => x.talk !== not), some = pick.filter((x, i) => x.ruling || pick.slice(0, i).filter((y) => y.talk === x.talk && !y.ruling).length < 2); // two voices and the ruling from one argument, so one fight can't fill the table
    return some.slice(0, take).map(({ said, who, coin, day, ruling }) => ({ who, coin, day, ruling, said }));
  }
}
/** On a Sprite, through its Pinecone connector, with no key here. Elsewhere, with PINECONE_API_KEY. */
export async function openTwins(more = {}) { const base = (await discover()).pinecone; return base ? new Twins({ base, ...more }) : process.env.PINECONE_API_KEY ? new Twins({ key: process.env.PINECONE_API_KEY, ...more }) : null; }
/** One document of the tape, as an agent's slice holds it. */
export const leaf = (x, who) => ({ _id: x.id, shape: x.shapes[who], coin: x.facts.coin, n: x.facts.n, span: x.facts.span, moved: x.facts.moved, ...(x.facts.died ? { died: true } : {}) });
