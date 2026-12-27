import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Casino, Oops, newState } from './src/casino.js';
import { SAL_SYSTEM, Sal, salMovePrompt, stepPrompt, tidySalMove } from './src/sal.js';
import { REFLECT_SYSTEM, reflectPrompt, tidyReflection } from './src/brain.js';
import { PineconeMemory, askModel, status } from './src/connectors.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VIEWERS = path.join(process.env.DATA_DIR || path.join(ROOT, 'data'), 'viewers');
const MODEL_DAILY = Number(process.env.MODEL_DAILY || 200); // AI model calls a day across all visitors; after that, instinct
const PER_MINUTE = Number(process.env.PER_MINUTE || 120);
await mkdir(VIEWERS, { recursive: true });

let day = '', calls = 0;
async function ask(system, prompt) {
  const today = new Date().toISOString().slice(0, 10);
  if (day !== today) { day = today; calls = 0; }
  if (calls >= MODEL_DAILY) throw new Error('daily model allowance used');
  calls++;
  return askModel(system, prompt);
}
const think = async (ctx, backup) => tidyReflection(await ask(REFLECT_SYSTEM, reflectPrompt(ctx)), backup);
const salMind = { step: (x) => ask(SAL_SYSTEM, stepPrompt(x)), move: async (x) => tidySalMove(await ask(SAL_SYSTEM, salMovePrompt(x))) };

// ---- Sal works whether or not you are watching
const AWAY = Number(process.env.AWAY_MINUTES || 10) * 60_000, running = new Set(), idle = new Map();
async function casinoFor(id) { const conn = await status(); return { conn, c: new Casino(await load(id), { memory: conn.pinecone ? new PineconeMemory(id) : undefined, think: conn.model ? think : undefined }), mind: conn.model ? salMind : undefined }; }
/** Plays a shift to the end, one small locked step at a time, so you can still take your seat back between steps. */
async function runShift(id) {
  if (running.has(id)) return;
  running.add(id);
  try {
    for (let n = 0, on = true; on && n < 500; n++) on = await withLock(id, async () => {
      const { c, mind } = await casinoFor(id); if (!c.s.sal.shift) return false;
      await new Sal(c, { think: mind }).step(); await save(id, c.s); return !!c.s.sal.shift;
    });
  } catch (e) { console.error('shift:', e.message); } finally { running.delete(id); }
}
const watchdog = (id) => { clearTimeout(idle.get(id)); idle.set(id, setTimeout(() => { idle.delete(id); runShift(id); }, 20_000).unref()); }; // you closed the page: he carries on without you
/** Sends Sal in for everyone who has left, at most one shift per absence. */
export async function awayRound({ force = false } = {}) {
  let sent = 0;
  for (const f of await readdir(VIEWERS)) {
    const id = f.slice(0, -5), p = path.join(VIEWERS, f); if (!UUID.test(id) || running.has(id)) continue;
    const quiet = Date.now() - (await stat(p).catch(() => ({ mtimeMs: Date.now() }))).mtimeMs; if (!force && (quiet < AWAY || quiet > 3 * 86_400_000)) continue;
    const go = await withLock(id, async () => {
      const { c } = await casinoFor(id), { sal } = c.s; if (sal.shift) return true;
      if (!sal.auto || c.s.hand < 3 || Date.now() - c.s.seen < AWAY || sal.reports.some((r) => r.at > c.s.seen && r.away)) return false;
      new Sal(c).start({ away: true }); await save(id, c.s); return true;
    });
    if (go) { await runShift(id); if (++sent >= 25) break; }
  }
  return sent;
}
let rounding = false;
setInterval(async () => { if (rounding) return; rounding = true; try { await awayRound(); } catch (e) { console.warn('away round:', e.message); } rounding = false; }, 60_000).unref();
const NIGHT_KEY = randomUUID(); await writeFile(path.join(path.dirname(VIEWERS), 'night.key'), NIGHT_KEY, { mode: 0o600 }); // lets scripts/night-shift.js, on this machine, ask for a round

const recent = new Map();
function throttle(id) {
  const cutoff = Date.now() - 60_000;
  if (recent.size > 5000) for (const [k, v] of recent) if (v.at(-1) < cutoff) recent.delete(k);
  const hits = (recent.get(id) ?? []).filter((t) => t > cutoff);
  if (hits.length >= PER_MINUTE) throw new Oops('Slow down, high roller. The dealer is 74.', 429);
  recent.set(id, [...hits, Date.now()]);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
const fileOf = (id) => path.join(VIEWERS, `${id}.json`);
async function load(id) { try { return JSON.parse(await readFile(fileOf(id), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return newState(); throw e; } }
async function save(id, state) { const tmp = `${fileOf(id)}.${randomUUID()}.tmp`; await writeFile(tmp, JSON.stringify(state)); await rename(tmp, fileOf(id)); }
const locks = new Map(); // one move at a time per visitor
function withLock(id, fn) {
  const run = (locks.get(id) ?? Promise.resolve()).then(fn, fn), settled = run.catch(() => {}).finally(() => { if (locks.get(id) === settled) locks.delete(id); });
  locks.set(id, settled);
  return run;
}
(async () => { for (const f of await readdir(VIEWERS)) { const p = path.join(VIEWERS, f); if (Date.now() - (await stat(p)).mtimeMs > 21 * 86_400_000) await unlink(p); } })().catch((e) => console.warn('sweep:', e.message));

const MOVES = {
  deal: (c) => c.deal(), play: (c, b) => c.play(b), hint: (c) => c.hint(), bet: (c, b) => c.bet(b), accuse: (c, b) => c.accuse(b.id), sample: (c) => c.loadSample(), create: (c, b) => c.create(b), teach: (c, b) => c.teach(b),
  salIn: (c) => new Sal(c).start(), salOut: (c) => new Sal(c).takeOver(),
  salStep: async (c, b, mind) => { const sal = new Sal(c, { think: mind }), until = Date.now() + (b.hurry ? 8000 : 0); do await sal.step(); while (c.s.sal.shift && Date.now() < until); },
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const FILES = { '/': 'index.html', '/app.js': 'app.js', '/portraits.js': 'portraits.js', '/style.css': 'style.css' };

async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 2000) throw new Oops('Too much talking.', 413); chunks.push(c); }
  try { const b = JSON.parse(Buffer.concat(chunks).toString() || '{}'); return b && typeof b === 'object' ? b : {}; } catch { throw new Oops('The dealer did not catch that.'); }
}

export const server = http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json', extra = {}) => {
    res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...extra });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (req.method === 'GET' && Object.hasOwn(FILES, pathname)) {
      return send(200, await readFile(path.join(ROOT, 'public', FILES[pathname])), TYPES[path.extname(FILES[pathname])], {
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:",
      });
    }
    if (req.method === 'GET' && pathname === '/healthz') return send(200, { ok: true });
    if (req.method === 'POST' && pathname === '/night') { if (req.headers['x-night-key'] !== NIGHT_KEY) throw new Oops('That door goes to the kitchen.', 404); return send(200, { shifts: await awayRound({ force: true }) }); }
    const name = pathname.match(/^\/api\/(\w+)$/)?.[1];
    if (!name) throw new Oops('That door goes to the kitchen.', 404);

    let id = req.headers.cookie?.match(/(?:^|;\s*)soul=([^;]+)/)?.[1];
    const extra = {};
    if (!UUID.test(id ?? '')) {
      id = randomUUID();
      extra['set-cookie'] = `soul=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1814400${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
    }
    throttle(id);
    const conn = await status(), open = async () => (await casinoFor(id)).c;
    if (req.method === 'GET' && name === 'state') {
      const out = await withLock(id, async () => {
        const c = await open(), known = c.s.hand > 0 || c.s.sal.made;
        await c.overnight();
        if (known) await save(id, c.s);
        return { events: c.drain(), view: c.shown(), connectors: conn };
      });
      return send(200, out, undefined, extra);
    }
    if (req.method === 'GET' && name === 'review') return send(200, await withLock(id, async () => (await open()).review()), undefined, extra);
    if (req.method !== 'POST' || !Object.hasOwn(MOVES, name)) throw new Oops('That door goes to the kitchen.', 404);
    // JSON only, so other websites cannot play with a visitor's cookie
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Oops('Send JSON, sugar.', 415);
    const body = await readBody(req);
    const out = await withLock(id, async () => {
      const { c, mind } = await casinoFor(id);
      await MOVES[name](c, body, mind);
      c.s.seen = Date.now();
      await save(id, c.s);
      if (c.s.sal.shift) watchdog(id);
      return { events: c.drain(), view: c.shown() };
    });
    send(200, out, undefined, extra);
  } catch (e) {
    const known = e instanceof Oops;
    if (!known) console.error(e);
    if (!res.headersSent) send(known ? e.code : 500, { error: known ? e.message : 'A slot machine fell on the server. Try again.' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(Number(process.env.PORT || 8080), '0.0.0.0', () => console.log(`The casino is open on port ${server.address().port}`));
