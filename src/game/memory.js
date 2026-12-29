// How the agents remember. Nothing is looked up by words: a moment is filed under the shape of the situation (the hour, the purse, the coin, who is across the table, what they did before),
// and when a night feels like that again, Pinecone brings back what happened the last time. Each agent has a slice of its own. One more slice is the toilet wall, which all of them read.
import { HOURS, RIVALS } from './cast.js';

const DIM = 90, STEPS = 6, KINDS = ['hour', 'vault', 'poker'], WHO = ['mortimer', ...RIVALS], near = (v) => Array.from({ length: STEPS }, (_, i) => Math.exp(-(((v - i / (STEPS - 1)) / 0.2) ** 2)));
const part = (v) => Math.max(0, Math.min(1, v ?? 0));
/** The shape of a moment: each fact becomes a small hill on its own scale, so close situations overlap and far ones do not. */
export function feel({ kind, hour = 0, chips = 0, start = 200, price = null, coins = 0, partner = null, crossed = 0, kept = 0, strength = 0, owe = 0, pot = 0, met = 0 }) {
  const v = [...KINDS.map((k) => (k === kind ? 2.2 : 0)), ...WHO.map((w) => (w === partner ? 1.5 : 0))];
  for (const x of [hour / (HOURS.length - 1), chips / (2 * Math.max(50, start)), price == null ? 0 : Math.log2(1 + price) / 3, (coins * (price ?? 0)) / Math.max(50, chips + coins * (price ?? 0)), crossed / 3, kept / 3, strength, pot ? owe / (pot + owe) : 0, pot / 400, met / 4]) v.push(...near(part(x)));
  while (v.length < DIM) v.push(0); return v;
}
const cosine = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / Math.sqrt(x * y || 1); };

export class Memory {
  /** `store` is the Pinecone index already used by the page. Without it, or while it doesn't answer, the player's own file is searched the same way. */
  constructor({ store = null, slices = 'night' } = {}) { Object.assign(this, { store, slices }); }
  slice(who) { return `${this.slices}-${who}`; }
  /** The moments most like this one that `who` has lived through with this player. */
  async recall(who, shape, { bunker, mine = [], take = 3 }) {
    if (this.store && bunker) try { const r = await this.store.search(this.slice(who), { score_by: [{ type: 'dense_vector', fields: ['shape'], values: shape }], filter: { bunker: { $eq: bunker } }, top_k: take, include_fields: ['said', 'night', 'hour', 'net'] }); if (r.length) return r.map(({ said, night, hour, net, close }) => ({ said, night, hour, net, close: +(+close).toFixed(3), from: 'pinecone' })); } catch (e) { console.error('Night memory:', e.message); }
    return mine.filter((m) => m.who === who).map((m) => ({ said: m.said, night: m.night, hour: m.hour, net: m.net, close: +cosine(m.shape, shape).toFixed(3), from: 'file' })).sort((a, b) => b.close - a.close).slice(0, take);
  }
  /** Files what happened. The words are written by code from the facts, never by a player. */
  async file(bunker, moments) {
    if (!this.store || !moments.length) return; const by = Map.groupBy(moments, (m) => m.who);
    for (const [who, list] of by) await this.store.put(this.slice(who), list.map(({ id, shape, said, night, hour, net }) => ({ _id: id, shape, said, bunker, night, hour, net }))).catch((e) => console.error('Night memory:', e.message));
  }
  /** Rumours that other agents left on the wall in moments like this. */
  async wall(shape, take = 3) { if (!this.store) return []; try { const r = await this.store.search(this.slice('wall'), { score_by: [{ type: 'dense_vector', fields: ['shape'], values: shape }], top_k: 12, include_fields: ['said'] }); return [...new Set(r.map((x) => x.said))].slice(0, take); } catch (e) { console.error('The wall:', e.message); return []; } }
  async scrawl(id, shape, said) { if (this.store) await this.store.put(this.slice('wall'), [{ _id: id, shape, said }]).catch((e) => console.error('The wall:', e.message)); }
}
