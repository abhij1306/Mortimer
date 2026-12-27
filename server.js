import http from 'node:http';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Desk, Oops, newDesk } from './src/desk.js';
import { firstDate, practiceTape } from './src/market/practice.js';
import { fyersTape } from './src/market/fyers.js';
import { PineconeMemory, askModel, headlines, status } from './src/connectors.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), DATA = process.env.DATA_DIR || path.join(ROOT, 'data'), DESKS = path.join(DATA, 'desks');
const REAL = process.env.MARKET === 'fyers', OWNER_KEY = process.env.OWNER_KEY || '';
if (REAL && OWNER_KEY.length < 16) throw new Error('A desk with real prices is private. Set OWNER_KEY to a secret of at least 16 characters.');
const MODEL_DAILY = Number(process.env.MODEL_DAILY || 200), PER_MINUTE = Number(process.env.PER_MINUTE || 120);
await mkdir(DESKS, { recursive: true });

// ---- the AI model, with a daily allowance shared by everyone
let day = '', calls = 0;
async function ask(system, prompt) {
  const today = new Date().toISOString().slice(0, 10); if (day !== today) { day = today; calls = 0; }
  if (calls >= MODEL_DAILY) throw new Error('daily model allowance used'); calls++; return askModel(system, prompt);
}

// ---- markets
const tapes = new Map(); let real = null;
function practice(seed) { if (!tapes.has(seed)) { if (tapes.size >= 40) tapes.delete(tapes.keys().next().value); tapes.set(seed, practiceTape(seed)); } return tapes.get(seed); }
async function realTape(fresh = false) {
  if (!real || fresh) {
    const list = JSON.parse(await readFile(path.join(DATA, 'watchlist.json'), 'utf8').catch(() => { throw new Oops('Copy watchlist.example.json to data/watchlist.json and put your own shares in it.', 503); }));
    const { exa } = await status(); real = await fyersTape(list, { headlines: exa ? headlines : null });
  }
  return real;
}

// ---- one file per desk
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/, fileOf = (id) => path.join(DESKS, `${id}.json`);
async function load(id) {
  try { return JSON.parse(await readFile(fileOf(id), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return REAL ? newDesk(0, (await realTape()).dates.at(-1)) : newDesk(randomInt(1, 1e6), firstDate());
}
async function save(id, s) { const tmp = `${fileOf(id)}.${randomUUID()}.tmp`; await writeFile(tmp, JSON.stringify(s)); await rename(tmp, fileOf(id)); }
const locks = new Map();
function withLock(id, fn) { const run = (locks.get(id) ?? Promise.resolve()).then(fn, fn), end = run.catch(() => {}).finally(() => { if (locks.get(id) === end) locks.delete(id); }); locks.set(id, end); return run; }
async function open(id, fresh) {
  const conn = await status(), s = await load(id), tape = REAL ? await realTape(fresh) : practice(s.seed);
  return new Desk(s, tape, { ask: conn.model ? ask : undefined, memory: conn.pinecone ? new PineconeMemory(REAL ? 'owner' : id) : undefined });
}
const working = new Set(), broke = new Map();
/** The market day and the evening meeting. Runs in the background, because a model may need a minute to think. */
function evening(id) {
  if (working.has(id)) return null; working.add(id); broke.delete(id);
  return withLock(id, async () => { const d = await open(id, REAL); do { await d.nextDay(); await save(id, d.s); } while (REAL && d.tape.next(d.s.date)); })
    .catch((e) => { broke.set(id, e instanceof Oops ? e.message : 'The meeting broke down. Nothing was traded. Try again.'); if (!(e instanceof Oops)) console.error('evening:', e.message); throw e; }).finally(() => working.delete(id));
}
/** One evening for every desk that asked to be run without its owner watching. */
export async function eveningRound() {
  let ran = 0;
  if (REAL) { await evening('owner'); return 1; }
  for (const f of await readdir(DESKS)) {
    const id = f.slice(0, -5); if (!UUID.test(id) || Date.now() - (await stat(fileOf(id))).mtimeMs > 3 * 86_400_000) continue;
    const s = await load(id); if (s.mode !== 'auto' || !practice(s.seed).next(s.date) || Date.now() - s.seen > 3 * 86_400_000) continue;
    await evening(id)?.catch(() => {}); if (++ran >= 25) break;
  }
  return ran;
}
const EVENING_KEY = randomUUID(); await writeFile(path.join(DATA, 'evening.key'), EVENING_KEY, { mode: 0o600 }); // lets scripts/evening.js, on this machine, start a round
if (!REAL) (async () => { for (const f of await readdir(DESKS)) { const p = path.join(DESKS, f); if (Date.now() - (await stat(p)).mtimeMs > 21 * 86_400_000) await unlink(p); } })().catch((e) => console.warn('sweep:', e.message));

const recent = new Map();
function throttle(id) {
  const cut = Date.now() - 60_000; if (recent.size > 5000) for (const [k, v] of recent) if (v.at(-1) < cut) recent.delete(k);
  const hits = (recent.get(id) ?? []).filter((t) => t > cut); if (hits.length >= PER_MINUTE) throw new Oops('Slow down. The knitting machine is smoking.', 429); recent.set(id, [...hits, Date.now()]);
}
const hash = (x) => createHash('sha256').update(String(x)).digest(), same = (a, b) => timingSafeEqual(hash(a), hash(b));
const FILES = { '/': 'index.html', '/app.js': 'app.js', '/people.js': 'people.js', '/style.css': 'style.css' }, TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
async function readBody(req) {
  const chunks = []; let size = 0; for await (const c of req) { size += c.length; if (size > 2000) throw new Oops('Too much wool.', 413); chunks.push(c); }
  try { const b = JSON.parse(Buffer.concat(chunks).toString() || '{}'); return b && typeof b === 'object' ? b : {}; } catch { throw new Oops('Nobody understood that.'); }
}

export const server = http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json', extra = {}) => { res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...extra }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (req.method === 'GET' && Object.hasOwn(FILES, pathname)) return send(200, await readFile(path.join(ROOT, 'public', FILES[pathname])), TYPES[path.extname(FILES[pathname])], { 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" });
    if (req.method === 'GET' && pathname === '/healthz') return send(200, { ok: true });
    if (req.method === 'POST' && pathname === '/evening') { if (!same(req.headers['x-evening-key'], EVENING_KEY)) throw new Oops('Wrong door.', 404); return send(200, { ran: await eveningRound() }); }
    const name = pathname.match(/^\/api\/(\w+)$/)?.[1]; if (!name) throw new Oops('Wrong door.', 404);
    const cookie = (k) => req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${k}=([^;]+)`))?.[1], secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    // JSON only, so another website cannot press buttons with a visitor's cookie
    if (req.method === 'POST' && !/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Oops('Send JSON, please.', 415);
    const extra = {}; let id;
    if (REAL) {
      throttle(req.socket.remoteAddress);
      if (name === 'login' && req.method === 'POST') { if (!same((await readBody(req)).key, OWNER_KEY)) throw new Oops('Wrong key.', 401); return send(200, { ok: true }, undefined, { 'set-cookie': `owner=${hash(OWNER_KEY).toString('hex')}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}` }); }
      if (!same(cookie('owner'), hash(OWNER_KEY).toString('hex'))) throw new Oops('This desk is private.', 401); id = 'owner';
    } else {
      id = cookie('desk'); if (!UUID.test(id ?? '')) { id = randomUUID(); extra['set-cookie'] = `desk=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1814400${secure}`; } throttle(id);
    }
    const out = async () => { const d = await open(id); return { view: d.shown(), connectors: await status(), working: working.has(id), broke: broke.get(id) ?? null }; };
    if (req.method === 'GET' && name === 'state') return send(200, working.has(id) ? { working: true } : await withLock(id, async () => { const d = await open(id); if (d.s.index.length === 0) await save(id, d.s); return out(); }), undefined, extra);
    if (req.method !== 'POST' || !['next', 'answer', 'settings', 'restart'].includes(name)) throw new Oops('Wrong door.', 404);
    const body = await readBody(req); if (working.has(id)) throw new Oops('They are still in the meeting. Give them a moment.', 409);
    if (name === 'next') { const run = evening(id); run.catch(() => {}); await Promise.race([run.catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]); return send(200, working.has(id) ? { working: true } : await out(), undefined, extra); }
    send(200, await withLock(id, async () => {
      if (name === 'restart') { if (REAL) throw new Oops('Not on the real-price desk.'); await save(id, newDesk(randomInt(1, 1e6), firstDate())); return out(); }
      const d = await open(id); d[name](body); d.s.seen = Date.now(); await save(id, d.s); return out();
    }), undefined, extra);
  } catch (e) { const known = e instanceof Oops; if (!known) console.error(e); if (!res.headersSent) send(known ? e.code : 500, { error: known ? e.message : 'Someone spilled chai on the server. Try again.' }); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(Number(process.env.PORT || 8080), '0.0.0.0', () => console.log(`Woolly Street is open on port ${server.address().port}`));
