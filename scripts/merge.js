// node scripts/merge.js latest.json after.json out.json: adds what a meeting learned to the owner's latest saved desk.
import { readFile, writeFile } from 'node:fs/promises'; import { mergeLearning } from '../src/book.js';
const [a, b, out] = process.argv.slice(2), j = async (f) => JSON.parse(await readFile(f, 'utf8')); await writeFile(out, JSON.stringify(mergeLearning(await j(a), await j(b))));
