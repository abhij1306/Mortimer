// Made-up prices and a stand-in for Claude, used only by these tests.
import { mkdtemp } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
export const temp = () => mkdtemp(join(tmpdir(), 'desk-'));
export const dayN = (n) => new Date(Date.UTC(2024, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);
/** Bars that wander by a fixed rule, so every run is the same. */
export function bars(n, { start = 100, wave = 0.02, seed = 1 } = {}) { let c = start; return Array.from({ length: n }, (_, i) => { const o = c; c *= 1 + wave * Math.sin(i * 1.7 * seed) + 0.0004; return { d: dayN(i), o, c, h: Math.max(o, c) * 1.004, l: Math.min(o, c) * 0.996, v: 1e8 }; }); }
export const SURFACE = { terms: { 7: [55, -3, 1.4], 30: [58, -6, 1.8], 90: [57, -6, 1.7] } };
export function market(n = 900) { const data = { BTC: bars(n, { start: 50_000 }), ETH: bars(n, { start: 2000, seed: 1.1, wave: 0.03 }), TRX: bars(n, { start: 0.3, seed: 2.3 }) }, asOf = data.BTC.at(-1).d; return { data, asOf, now: Object.keys(data), names: { BTC: 'Bitcoin', ETH: 'Ether', TRX: 'TRON' }, vol: { days: Object.fromEntries(data.BTC.map((b) => [b.d, SURFACE])) }, surface() { return [asOf, SURFACE]; } }; }
/** Plays back a list of replies. Each is { text } or { calls: [[tool, input]] }, or a function of the request. */
export function claude(script) {
  const asked = []; let n = 0;
  return { asked, beta: { messages: { stream(body) { asked.push(structuredClone({ ...body, messages: body.messages })); const step = script.shift(); if (!step) throw new Error('The test gave no more replies'); const r = typeof step === 'function' ? step(body) : step; if (r.fail) throw new Error(r.fail); const content = [...(r.text ? [{ type: 'text', text: r.text }] : []), ...(r.calls ?? []).map(([name, input]) => ({ type: 'tool_use', id: `u${++n}`, name, input }))]; return { on(k, f) { if (k === 'text' && r.text) f(r.text); return this; }, finalMessage: async () => ({ content, stop_reason: r.calls ? 'tool_use' : 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 } }) }; } } } };
}
/** Stands in for Pinecone: the same questions, answered from a list by the nearest numbers. */
export class Shelf {
  constructor() { this.all = []; }
  async put(slice, docs) { this.all.push(...docs.map((d) => ({ slice, ...d }))); return docs.length; }
  async drop(slice, { who }) { this.all = this.all.filter((d) => d.who !== who.$eq); }
  async search(slice, { score_by, filter, top_k }) { const q = score_by.find((x) => x.values).values, dot = (a) => a.reduce((n, x, i) => n + x * q[i], 0); return this.all.filter((d) => d.slice === slice && d.kind === filter.kind.$eq).map((d) => ({ ...d, close: dot(d.shape) })).sort((a, b) => b.close - a.close).slice(0, top_k); }
}
