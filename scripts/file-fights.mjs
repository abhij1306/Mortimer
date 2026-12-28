// Puts arguments the crew had before the shared slice existed on the table. Public ones only. Safe to run again: the same argument replaces itself.
import { readFile } from 'node:fs/promises';
import { MarketClient } from '../src/market-client.js';
import { Faces } from '../src/faces.js';
const dir = process.argv[2] ?? 'data', s = JSON.parse(await readFile(`${dir}/state.json`, 'utf8')), items = JSON.parse(await readFile(`${dir}/feed.json`, 'utf8')), feed = items.items ?? items, faces = new Faces({ market: new MarketClient({ dir }), dir }); let n = 0;
for (const h of s.hearings ?? []) {
  const found = feed.filter((x) => x.talk === h.talk && x.kind === 'run' && x.status === 'done' && x.public).map((x) => ({ who: x.name, said: `${x.report?.line ?? x.report?.headline ?? ''} ${x.report?.report ?? ''}`.trim() })); if (!found.length || !feed.some((x) => x.id === h.item && x.public)) continue;
  n += await faces.file({ talk: h.talk, coin: h.coin, name: h.name, day: h.on, found, ruling: { bury: 'no', wait: 'not now', defend: 'maybe' }[h.ruling], line: `${h.headline} ${h.against}` }).catch((e) => { console.error(h.coin, e.message); return 0; });
}
console.log(`${n} notes on the table`); process.exit(0);
