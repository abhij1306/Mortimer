// Runs one measuring tool written by an agent. This file is started in a box: no network, no other programs, no writing, and only two folders it may read.
// The tool is called once per day of each coin with the days up to that one and nothing after, so it cannot look ahead even by mistake.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const [dir, codeFile] = process.argv.slice(2), { fields, coins } = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8')), raw = readFileSync(`${dir}/bars.bin`), all = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), F = fields.length;
const measure = vm.runInNewContext(`(${readFileSync(codeFile, 'utf8')})`, Object.create(null), { timeout: 1000 }); if (typeof measure !== 'function') throw new Error('The code must be one function (b, i, btc) => number');
const bars = ({ at, n, from }) => Array.from({ length: n }, (_, k) => { const x = { d: new Date((from + k) * 86_400_000).toISOString().slice(0, 10) }; for (let f = 0; f < F; f++) { const v = all[(at + k) * F + f]; if (!Number.isNaN(v)) x[fields[f]] = v; } return x; });
const btcAll = bars(coins.BTC), btcDay = new Map(btcAll.map((x, i) => [x.d, i])), total = Object.values(coins).reduce((a, c) => a + c.n, 0), out = new Float64Array(total).fill(NaN); let faults = 0, first = '';
for (const c of Object.values(coins)) {
  const b = [], btc = []; for (const x of bars(c)) { b.push(x); const j = btcDay.get(x.d); while (j !== undefined && btc.length <= j) btc.push(btcAll[btc.length]); try { const v = measure(b, b.length - 1, btc); if (typeof v === 'number' && Number.isFinite(v)) out[c.at + b.length - 1] = v; } catch (e) { faults++; first ||= `${e.message}`; } }
}
if (faults > total / 2) throw new Error(`It failed on most days. First fault: ${first}`);
process.stdout.write(Buffer.from(out.buffer));
