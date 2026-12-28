// Tests one rule from a visitor on the real price history, in its own process. No AI is involved.
import { readFile } from 'node:fs/promises'; import { toBars } from '../src/coins.js'; import { testRule } from '../src/lab.js';
let s = ''; for await (const c of process.stdin) s += c; const { data, asOf, names } = toBars(JSON.parse(await readFile(process.env.PRICES || 'data/prices.json', 'utf8'))), r = testRule(data, JSON.parse(s), 1);
console.log(JSON.stringify({ ...r, as_of: asOf, matches_now: r.matches_now.map((x) => names[x]).slice(0, 40) }));
