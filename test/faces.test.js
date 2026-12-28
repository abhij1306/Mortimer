import assert from 'node:assert/strict'; import { writeFile } from 'node:fs/promises'; import { test } from 'node:test';
import { Faces } from '../src/faces.js'; import { DAYS, LENS, lines, moments, pose, poses, shapes } from '../src/shapes.js'; import { Twins, leaf } from '../src/twins.js'; import { market, temp } from './kit.js';

/** Stands in for Pinecone: keeps documents, applies the same filters and ranks by the same likeness. */
function pinecone(log = []) {
  const kept = {}; const ok = (x, s = 200) => ({ ok: s < 400, status: s, json: async () => x, text: async () => JSON.stringify(x) }), fits = (d, f) => (f?.$and ?? []).every((c) => Object.entries(c).every(([k, v]) => Object.entries(v).every(([op, x]) => ({ $lte: d[k] <= x, $gte: d[k] >= x, $eq: d[k] === x })[op])));
  return { kept, log, get: async (url, o) => {
    const body = o.body ? JSON.parse(o.body) : null, [, slice, what] = /namespaces\/(\w+)\/documents\/(\w+)/.exec(url) ?? []; log.push({ slice, what, body }); if (!slice) return ok({ host: 'x', status: { ready: true } }); const box = (kept[slice] ??= new Map());
    if (what === 'upsert') { for (const d of body.documents) box.set(d._id, d); return ok({ upserted_count: body.documents.length }); } const q = body.score_by.find((s) => s.type === 'dense_vector').values;
    return ok({ matches: [...box.values()].filter((d) => fits(d, body.filter)).map((d) => ({ ...d, _score: d.shape.reduce((a, x, i) => a + x * q[i], 0) })).sort((a, b) => b._score - a._score).slice(0, body.top_k) }); } };
}
async function desk(pc = pinecone()) {
  const m = market(), dir = await temp(), twins = new Twins({ base: 'https://pc.test', get: pc.get }), all = [...moments(m)]; for (const [who, l] of Object.entries(LENS)) await twins.put(l.slice, all.filter((x) => x.shapes[who]).map((x) => leaf(x, who)));
  await writeFile(`${dir}/shapes.json`, JSON.stringify({ shapes: all.length * 4, moments: all.length, from: '2024-04-01', upto: m.asOf })); let calls = 0; const ops = { pose: (a) => pose(m, a), poses: () => poses(m), lines: (a) => lines(m, a), moved: () => 1.5, newShapes: () => ({ upto: '2099-01-01', docs: { scar: [] } }) }; pc.log.length = 0;
  return { m, pc, twins, dir, count: () => calls, faces: new Faces({ dir, twins, market: { call: async (op, a) => { calls++; return ops[op](a); } } }) };
}
test('a shape knows nothing about the days after it', () => { const m = market(300), b = m.data.ETH, btc = Object.fromEntries(m.data.BTC.map((x) => [x.d, x.c])), whole = shapes(b, 150, btc), cut = shapes(b.slice(0, 151), 150, btc); assert.deepEqual(whole, cut); assert.equal(whole.technical.length, DAYS); });
test('four agents search their own slices, and only moments that are long over', async () => {
  const { faces, pc, m, count } = await desk(), r = await faces.seen({ coin: 'eth', hold: 120 }, 'd'); assert.equal(r.coin, 'ETH'); const asked = pc.log.filter((x) => x.what === 'search'); assert.deepEqual(asked.map((x) => x.slice).sort(), ['fallout', 'leech', 'scar', 'warden'].filter((s) => pc.kept[s]?.size).sort());
  const last = Date.parse(m.asOf) / 864e5; for (const x of asked) assert.equal(x.body.filter.$and[0].n.$lte, last - 120); for (const e of r.eyes) for (const t of e.twins) { assert.ok(Date.parse(t.day) / 864e5 <= last - 120); assert.equal(t.after.length, 121); assert.equal(t.after[0], 0); assert.equal(typeof t.result, 'number'); assert.equal(new Set(e.twins.map((x) => x.coin)).size, e.twins.length); }
  const n = count(); await faces.seen({ coin: 'ETH', hold: 120 }, 'd'); assert.equal(count(), n);
});
test('an argument is filed under the shape of its day, and found again for the next one', async () => {
  const { faces, pc, m } = await desk(); assert.equal(await faces.file({ talk: 'X1', coin: 'ETH', name: 'Ether', day: m.asOf, found: [{ who: 'Scar', said: 'It keeps falling.' }], ruling: 'no', line: 'No.' }), 2);
  const got = await faces.heard({ coin: 'ETH', name: 'Ether', talk: 'X2' }); assert.deepEqual(got.map((x) => x.who).sort(), ['Mortimer', 'Scar']); assert.equal(got.find((x) => x.ruling).ruling, 'no'); assert.equal(got[0].price_since_pct, 1.5); assert.ok(pc.log.at(-1).body.fusion); assert.deepEqual(await faces.heard({ coin: 'ETH', name: 'Ether', talk: 'X1' }), []);
});
test('what an agent hears from its memory says how little it is worth', async () => { const { faces } = await desk(), r = await faces.tell('technical', { coin: 'ETH', hold: 30 }, 'd'); assert.match(r.you_compared, /the price/); assert.match(r.how_much_this_is_worth, /Very little/); });
test('when Pinecone is gone it fails plainly, and works again once it is back', async () => { const { faces, twins } = await desk(), was = twins.get; twins.get = async () => ({ ok: false, status: 500, text: async () => 'down' }); await assert.rejects(faces.seen({ coin: 'ETH', hold: 30 }, 'd'), /Pinecone answered 500/); twins.get = was; assert.ok((await faces.seen({ coin: 'ETH', hold: 30 }, 'd')).eyes.length); });
test('without a memory nothing is searched', async () => { const f = new Faces({ market: { call: () => assert.fail() }, dir: await temp(), twins: {} }); await assert.rejects(f.seen({ coin: 'ETH' }), /still empty/); });
test('new days are added once', async () => { const { faces } = await desk(); await faces.seen({ coin: 'ETH', hold: 30 }, 'd'); await faces.grow(); assert.equal(faces.tape.upto, '2099-01-01'); });
