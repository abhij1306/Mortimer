// Where the crew builds its own measuring tools. An agent writes a small function, and this machine runs it over every day of every coin in a sealed box.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIELDS = ['o', 'h', 'l', 'c', 'v', 'm', 't', 'f', 'oi', 'ls', 'big', 'mv', 'ad', 'nf', 'ex'], BENCH = fileURLToPath(new URL('bench.js', import.meta.url)), num = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
export const ABOUT = 'b is the list of days of one coin up to and including today, oldest first; i is today\'s place in it (b.length - 1); btc is the same for Bitcoin. A day has: d date, o h l c prices, v dollars traded, m true if among the 40 most traded, and where known: t share of volume bought at market (0 to 1), f daily funding %, oi open interest $, ls accounts long per short, big the same for the largest traders, mv market value over what holders paid, ad active addresses, nf net coins sent to exchanges, ex coins on exchanges. Unknown values are missing (undefined). Return NaN when there is too little history. It runs about 600,000 times: loop only over the days you need.';
/** One day in one column per fact, so the box can read it without years of text to parse. */
export async function lay(data) {
  const dir = await mkdtemp(join(tmpdir(), 'bench-')), n = Object.values(data).reduce((a, b) => a + b.length, 0), all = new Float64Array(n * FIELDS.length).fill(NaN), coins = {}; let at = 0;
  for (const [s, b] of Object.entries(data)) { coins[s] = { at, n: b.length, from: num(b[0].d) }; b.forEach((x, k) => FIELDS.forEach((f, j) => { const v = f === 'm' ? (x.m === false ? 0 : 1) : x[f]; if (v != null) all[(at + k) * FIELDS.length + j] = v; })); at += b.length; }
  await writeFile(join(dir, 'bars.bin'), Buffer.from(all.buffer)); await writeFile(join(dir, 'index.json'), JSON.stringify({ fields: FIELDS, coins })); return { dir, coins };
}
let sealed; /** Can this machine cut a program off from the network? Without that, nothing an agent wrote is run. */
const seal = () => (sealed ??= new Promise((ok) => { const p = spawn('unshare', ['-rnpf', '--kill-child', 'true'], { stdio: 'ignore' }); p.on('error', () => ok(false)); p.on('close', (c) => ok(c === 0)); }));
/** Runs the code and returns { COIN: value for each day }. */
export async function forge(table, code, { ms = 60_000 } = {}) {
  if (typeof code !== 'string' || code.length < 10 || code.length > 4000) throw new Error('The code is one function of 10 to 4000 characters'); if (!(await seal())) throw new Error('This machine cannot seal a program off from the network, so tools written by an agent are not run here');
  const dir = join(table.dir, `t${createHash('sha256').update(code).digest('hex').slice(0, 16)}`), file = join(dir, 'tool.txt'); await mkdir(dir, { recursive: true }); await writeFile(file, code);
  const buf = await new Promise((ok, no) => {
    const p = spawn('unshare', ['-rnpf', '--kill-child', process.execPath, '--permission', `--allow-fs-read=${table.dir}/*`, `--allow-fs-read=${BENCH}`, '--max-old-space-size=350', BENCH, table.dir, file], { stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH }, detached: true }), parts = []; let size = 0, err = '';
    const t = setTimeout(() => { late = true; try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone already */ } }, ms); let late = false; p.stdout.on('data', (d) => { size += d.length; if (size < 20e6) parts.push(d); }); p.stderr.on('data', (d) => { if (err.length < 4000) err += d; });
    p.on('error', no); p.on('close', (c) => { clearTimeout(t); if (late) return no(new Error(`It took longer than ${ms / 1000} seconds. Do less work per day`)); if (c !== 0) return no(new Error(`It did not run: ${/^(?:Uncaught )?\w*Error(?: \[\w+\])?: ([^\n]*)/m.exec(err)?.[1] ?? 'unknown fault'}`)); ok(Buffer.concat(parts)); });
  });
  const values = new Float64Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)); return Object.fromEntries(Object.entries(table.coins).map(([s, { at, n }]) => [s, values.subarray(at, at + n)]));
}
