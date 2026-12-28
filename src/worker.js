// The market library runs here, in its own process: node src/worker.js <data folder>. One JSON request per line in, one answer per line out.
import { createInterface } from 'node:readline';
import { Market } from './market.js';
import { STARTERS } from './strategies.js';
import { walk } from './walk.js';
import { book, follow, planCoin, planOption, record } from './risk.js';

const send = (x) => process.stdout.write(`${JSON.stringify(x)}\n`), m = new Market({ dir: process.argv[2] ?? 'data', emit: (e) => send({ event: e }) });
const ops = {
  load: (a) => m.load(a), status: () => m.status(),
  plan: ({ kind, ...a }) => (kind === 'option' ? planOption : planCoin)({ ...a, m }), book: ({ calls, settings }) => book(calls, m, settings), follow: ({ calls }) => { const news = follow(calls, m); return { calls, news: news.map((c) => c.id) }; }, record: ({ calls }) => record(calls),
};
for (const k of ['regime', 'scan', 'chart', 'futures', 'chain', 'test', 'after', 'volatility', 'structure', 'testOptions', 'optionRecord', 'optionBoard', 'structures', 'candles', 'board', 'ghosts', 'versions', 'better', 'mend', 'howOften', 'sameDates', 'position', 'since', 'mistakes', 'marks', 'rehearse', 'exam', 'build', 'pose', 'poses', 'lines', 'moved', 'newShapes']) ops[k] = (a) => { if (a?.method) m.method = a.method; return m[k](a ?? {}); };
// The walk through the past takes a while. It gives way after every month it works through, so nobody waits behind it.
let line = Promise.resolve();
const aside = { walk: async ({ settings }) => { if (!m.data) { const ready = line.then(() => m.data ?? m.load()); line = ready.catch(() => {}); await ready; } return walk(m, STARTERS, settings); } };
createInterface({ input: process.stdin }).on('line', (l) => { const { id, op, args } = JSON.parse(l); if (Object.hasOwn(aside, op)) { aside[op](args).then((ok) => send({ id, ok }), (e) => send({ id, error: e.message })); return; } line = line.then(async () => { try { if (!Object.hasOwn(ops, op)) throw new Error(`unknown request ${op}`); if (!m.data && op !== 'load') await m.load(); send({ id, ok: await ops[op](args) }); } catch (e) { send({ id, error: e.message }); } }); }).on('close', () => line.then(() => process.exit(0)));
