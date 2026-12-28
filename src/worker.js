// The market library runs here, in its own process: node src/worker.js <data folder>. One JSON request per line in, one answer per line out.
import { createInterface } from 'node:readline';
import { Market } from './market.js';
import { book, follow, planCoin, planOption, record } from './risk.js';

const send = (x) => process.stdout.write(`${JSON.stringify(x)}\n`), m = new Market({ dir: process.argv[2] ?? 'data', emit: (e) => send({ event: e }) });
const ops = {
  load: (a) => m.load(a), status: () => m.status(),
  plan: ({ kind, ...a }) => (kind === 'option' ? planOption : planCoin)({ ...a, m }), book: ({ calls, settings }) => book(calls, m, settings), follow: ({ calls }) => { const news = follow(calls, m); return { calls, news: news.map((c) => c.id) }; }, record: ({ calls }) => record(calls),
};
for (const k of ['regime', 'scan', 'chart', 'futures', 'chain', 'test', 'after', 'volatility', 'structure', 'testOptions', 'structures', 'candles', 'board', 'ghosts', 'build']) ops[k] = (a) => m[k](a ?? {});
let line = Promise.resolve();
createInterface({ input: process.stdin }).on('line', (l) => { const { id, op, args } = JSON.parse(l); line = line.then(async () => { try { if (!Object.hasOwn(ops, op)) throw new Error(`unknown request ${op}`); if (!m.data && op !== 'load') await m.load(); send({ id, ok: await ops[op](args) }); } catch (e) { send({ id, error: e.message }); } }); }).on('close', () => line.then(() => process.exit(0)));
