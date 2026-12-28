// Loads the memory of shapes: every coin, every few days since 2017, once for each agent's eyes. Run it once: node scripts/fill-shapes.mjs [data folder] [how many moments, to try it]
import { readFile, writeFile } from 'node:fs/promises';
import { Market } from '../src/market.js';
import { LENS, moments } from '../src/shapes.js';
import { leaf, openTwins } from '../src/twins.js';
const [dir = 'data', most = 1e9] = process.argv.slice(2), t = await openTwins({ slow: 60_000 }), m = new Market({ dir }); if (!t) throw new Error('No Pinecone here'); await m.load(); console.log(await t.open(true) && 'index ready');
const all = [...moments(m)].slice(0, +most), READY = `${dir}/shapes.json`, done = JSON.parse(await readFile(READY, 'utf8').catch(() => '{}')); let bytes = 0;
for (const who of Object.keys(LENS)) { const docs = all.filter((x) => x.shapes[who]).map((x) => leaf(x, who)), lots = []; for (let i = done[who] ?? 0; i < docs.length; i += 800) lots.push([i, docs.slice(i, i + 800)]);
  for (const [i, lot] of lots) { bytes += JSON.stringify(lot).length; await t.put(LENS[who].slice, lot); done[who] = i + lot.length; await writeFile(READY, JSON.stringify(done)); } console.log(who, docs.length, `${Math.round(bytes / 1e6)} MB sent`); }
await writeFile(READY, JSON.stringify({ ...done, moments: all.length, died: all.filter((x) => x.facts.died).length, shapes: Object.keys(LENS).reduce((a, k) => a + done[k], 0), upto: m.asOf, from: all.reduce((a, x) => (x.facts.day < a ? x.facts.day : a), '9') })); console.log('done', bytes);
