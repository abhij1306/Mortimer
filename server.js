// The desk on a Sprite. The owner talks to Mortimer, watches the crew work, answers calls and changes settings.
// Visitors can watch the shared shifts and dig up past trades and test a rule on past prices. The only AI they can cause is one short argument over their own trade, out of a daily pot the owner sets.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { openClaude } from './src/agent/claude.js';
import { CREW, ROSTER } from './src/agent/crew.js';
import { left, pocket } from './src/agent/door.js';
import { describe as methodOf, method, study, undo } from './src/agent/student.js';
import { TALK, TALK_MOST, answer } from './src/agent/expert.js';
import { openDesk } from './src/agent/open.js';
import { next, setAlarm } from './src/alarm.js';
import { Awake } from './src/awake.js';
import { ask, docket } from './src/hearings.js';
import { MEASURES, readRule } from './src/lab.js';
import { fromOwner, scrubber } from './src/privacy.js';
import { FIELDS } from './src/settings.js';
import { METHOD } from './src/strategies.js';
import { Faces } from './src/faces.js';
import { offers } from './src/offer.js';
import { Visitors } from './src/visitors.js';
import { Climb } from './src/game/climb.js';
import { Table } from './src/world/table.js';
import { openTwins } from './src/twins.js';
import { why } from './src/why.js';

const DATA = process.env.DATA || 'data', PORT = +(process.env.PORT || 8080), bad = (m, code = 400) => Object.assign(new Error(m), { http: code }), today = () => new Date().toISOString().slice(0, 10), sha = (s) => createHash('sha256').update(String(s)).digest();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };
const FILES = new Set(['index.html', 'style.css', 'app.js', 'feed.js', 'views.js', 'charts.js', 'grave.js', 'plain.js', 'rule.js', 'terms.js', 'today.js', 'stage.js', 'show.js', 'deeds.js', 'talk.js', 'eyes.js', 'faces.js', 'school.js', 'eye.js', 'dom.js', 'fonts/shoulders.woff2', 'fonts/martian.woff2', 'fonts/archivo.woff2']);
const GAME_FILES = new Set(['index.html', 'style.css', 'main.js', 'kit.js', 'track.js', 'stage.js', 'rooms.js', 'sound.js', 'lib/three.js'].map((f) => `game/${f}`));
const CITY_FILES = new Set(['index.html', 'shift.css', 'shift.js', 'street.js', 'rooms.js', 'kit.js', 'make.js', 'eyes.js', 'sound.js', 'mumbai.json'].map((f) => `city/${f}`).concat('game/lib/three.js')), CITY_ART = /^city\/img\/[a-z]+\d*\.webp$/;
await mkdir(DATA, { recursive: true });
/** The owner's code is made once and kept in a file only this machine's user can read. */
let CODE = process.env.OWNER_CODE || (await readFile(`${DATA}/owner-code`, 'utf8').then((s) => s.trim(), async () => { const c = randomBytes(12).toString('hex'); await writeFile(`${DATA}/owner-code`, c, { mode: 0o600 }); return c; }));
let PASS = createHmac('sha256', CODE).update('desk').digest('hex');
/** A new code for the owner. The old one, and every browser that was let in with it, stops working at once. */
async function renewCode() { const c = randomBytes(12).toString('hex'); await writeFile(`${DATA}/owner-code.new`, c, { mode: 0o600 }); await rename(`${DATA}/owner-code.new`, `${DATA}/owner-code`); CODE = c; PASS = createHmac('sha256', c).update('desk').digest('hex'); for (const end of tabs) end(); return c; }
/** Live views the owner has open. */
const tabs = new Set();
// The code is 96 random bits, so trying cannot find it. Wrong tries are capped, but never lock the owner out: a stranger could use that against them.
let misses = 0, missDay = '';
function enter(code) { if (missDay !== today()) { misses = 0; missDay = today(); } if (timingSafeEqual(sha(code), sha(CODE))) return true; if (++misses > 50) throw bad('Too many wrong codes today', 429); return false; }
const isOwner = (req) => { const c = /(?:^|;\s*)desk=([0-9a-f]{64})/.exec(req.headers.cookie ?? '')?.[1]; return c ? timingSafeEqual(sha(c), sha(PASS)) : req.headers['x-owner'] ? enter(req.headers['x-owner']) : false; };

const { desk, feed, purse, market } = await openDesk(DATA);
const awake = new Awake();
feed.watchers.add((m) => { if (m.status) awake.set(m.status.busy); });
/** The alarm follows the owner's settings, whoever changed them. */
const alarm = { for: null, fault: null, line: Promise.resolve() }, SHIFT = new URL('scripts/shift.js', import.meta.url).pathname;
function wind() { const { shift_on, shift_at } = desk.st, want = `${shift_on} ${shift_at}`; if (alarm.for === want) return; alarm.for = want; alarm.line = alarm.line.then(() => setAlarm({ shift_on, shift_at }, SHIFT)).then(() => { alarm.fault = null; }, (e) => { alarm.fault = shift_on ? e.message : null; if (shift_on) console.error('Alarm:', e.message); }).then(() => feed.tell({ refresh: true })); }
wind(); feed.watchers.add((m) => { if (m.refresh) wind(); });

// ---- what each kind of reader sees ----
/** What a step returned can be large, so it is only sent when somebody opens that step. */
const thin = (x) => (x.steps ? { ...x, steps: x.steps.map(({ data, ...q }) => q) } : x);
const bare = ({ note, heard, examined, ...c }) => c;
async function view(owner) {
  const s = desk.state, st = s.settings, last = market_as_of(), money = await purse.read();
  const crew = [...ROSTER, ...st.custom.map(({ id, name, job, does }) => ({ id, name, job, does, custom: true }))].map((c) => ({ ...c, off: st.crew_off.includes(c.id) || (c.id === 'options' && !st.options), can_switch: !!CREW[c.id] || !!c.custom }));
  const common = { owner, next_shift: alarm.fault ? null : next(st), alarm_fault: owner ? alarm.fault : null, status: desk.status(), docket: docket(s), as_of: last, crew, fields: FIELDS, measures: Object.fromEntries(Object.entries(MEASURES).map(([k, v]) => [k, v[0]])), strategies: desk.book.all, tools: desk.book.tools, coins: s.coins ?? [], tries: desk.book.tries, book: bookNow(), record: s.record ?? null, past: s.past?.value ?? null, option_board: s.option_board?.value ?? null, door: st.visitor_budget ? left(money, st) : null, lines: s.lines ?? null, faces: faces.tape?.shapes ? { shapes: faces.tape.shapes } : null, shows: s.shows ?? {}, learned: { exams: s.learned?.exams ?? 0, method: methodOf(method(s)), marks: s.learned?.marks ?? null, entries: (s.learned?.entries ?? []).slice(-8), busy: !!studying }, pulls: s.pulls ?? { no: 0, nah: 0, maybe: 0 } };
  if (owner) return { ...common, items: feed.items.map(thin), ready: !!desk.client, settings: st, calls: s.calls, hearings: s.hearings ?? [], guidance: s.guidance.filter((g) => !g.off), lessons: s.lessons.filter((l) => !l.off), pending: s.pending, spend: { day: money.day, all: money.usd, total: money.total } };
  const clean = scrubber(s), { account, mandate, day_budget, crew_orders, custom, ...limits } = st, { account: f1, mandate: f2, day_budget: f3, ...fields } = FIELDS;
  return { ...common, fields, crew: clean(crew), strategies: clean(common.strategies), tools: clean(common.tools), settings: { ...limits, crew_orders: {}, custom: [] }, calls: clean(s.calls.map(bare)), hearings: clean(s.hearings ?? []), guidance: [], lessons: clean(s.lessons.filter((l) => !l.off && !fromOwner(l, s))), pending: [], items: clean(feed.items.filter((x) => x.public).map(thin)) };
}
const market_as_of = () => desk.market_status?.as_of ?? desk.book.asOf ?? null;
/** The state of the whole book is worked out by the market process, which may take seconds to wake. The page gets the last answer at once and hears when a new one is in. */
let counting = null;
function bookNow() {
  const s = desk.state, key = JSON.stringify([s.calls.map((c) => [c.id, c.answer, c.status, c.now_pct]), s.settings, market_as_of()]);
  if (s.calls.length && s.book?.key !== key && !counting && !desk.busy) counting = Promise.all([market.call('book', { calls: s.calls, settings: s.settings }, 60_000), market.call('record', { calls: s.calls }, 60_000).then(async (r) => ({ ...r, refused: s.passed?.length ? (await market.call('record', { calls: s.passed }, 60_000)).not_approved : null }))]).then(async ([value, record]) => { s.record = record; s.book = { key, value }; await desk.keep(); feed.tell({ refresh: true }); }, (e) => console.error('Book:', e.message)).finally(() => { counting = null; });
  return s.book?.value ?? null;
}

if (!desk.state.coins && desk.book.asOf) market.call('status', {}, 60_000).then((s) => { desk.state.coins = s.coins; return desk.keep(); }).then(() => feed.tell({ refresh: true }), (e) => console.error('Coins:', e.message));

let open = 0;
/** Live view. It closes itself once the crew has been quiet for a while, so an open tab does not keep the machine awake. */
function live(req, res, owner, head) {
  if (open >= 300) { res.writeHead(503, head); return res.end(); } open++;
  res.writeHead(200, { ...head, 'content-type': 'text/event-stream', 'x-accel-buffering': 'no' }); const send = (x) => res.write(`data: ${JSON.stringify(x)}\n\n`); let quiet; const clean = owner ? null : scrubber(desk.state);
  const rest = () => { clearTimeout(quiet); if (!desk.busy) quiet = setTimeout(() => { send({ closed: true }); res.end(); }, 20_000); };
  const watch = (all, about) => { const m = all.item ? { item: thin(all.item) } : all; if (owner) send(m); else if (m.status || m.refresh) send(m); else if (about?.public && (m.item || m.gone)) send(clean(m)); else return; rest(); }, beat = setInterval(() => res.write(': \n\n'), 15_000);
  const kick = () => { send({ closed: true }); res.end(); }; if (owner) tabs.add(kick); feed.watchers.add(watch); send({ status: desk.status() }); rest(); res.on('close', () => { open--; tabs.delete(kick); feed.watchers.delete(watch); clearTimeout(quiet); clearInterval(beat); });
}

// ---- rule tests for visitors: this machine's own processor, no AI, one at a time, remembered, and capped each day ----
const seen = new Map(), tests = { day: '', n: 0, waiting: 0 };
async function tryRule(given, tries) {
  let rule; try { rule = readRule(given); } catch (e) { throw bad(e.message); } const mine = Number.isInteger(tries) && tries > 0 ? Math.min(tries, 500) : null, key = JSON.stringify([rule, market_as_of(), mine]); if (seen.has(key)) return seen.get(key);
  if (tests.day !== today()) Object.assign(tests, { day: today(), n: 0 }); if (tests.n >= 500) throw bad('Today’s 500 tests are used up. Come back tomorrow', 429); if (tests.waiting >= 4) throw bad('Several tests are running. Try again in a minute', 503); tests.n++; tests.waiting++;
  try { const r = await market.call('test', { rule, tries: mine ?? desk.book.tries + 1 }, 90_000); if (seen.size > 300) seen.delete(seen.keys().next().value); seen.set(key, r); return r; } finally { tests.waiting--; }
}
/** The graveyard: past trades that looked like the one given, or every past trade under one of the desk's rules. Prices only, no AI. */
const faces = (desk.faces = new Faces({ market, dir: DATA })), blank = (e) => { const plain = /^(He |His |No prices|.* is too young)/.test(e.message); if (!plain) console.error('Faces:', e.message); return bad(plain ? e.message : 'His memory for faces isn’t answering. Everything else still works.', 503); };
await faces.on().catch((e) => console.error('Faces:', e.message));
let studying = false; const how = () => (market.method = method(desk.state)), pulled = { day: '', by: new Map() }, graves = new Map(), digs = { day: '', n: 0, waiting: 0 }, WHY = 2, graveKey = (ask) => JSON.stringify([ask, market_as_of(), METHOD, WHY, kept().length, how()]);
/** The rules he still trusts. */
const kept = () => desk.book.all.filter((t) => t.trial?.stands && !['retired', 'against'].includes(t.grade_now));
/** Past trades that looked like this one, and what he makes of them. The words are put together by code. */
async function weighed(ask) {
  const mine = kept(), { needs, ...r } = await market.call('ghosts', { ...ask, rules: mine.map(({ id, rule }) => ({ id, conditions: rule.conditions.filter((c) => !/^M\d+$/.test(c.measure)) })) }, 60_000), fits = (t) => !!t.matches_now?.includes(r.coin);
  return { ...r, why: why(r, { kept: mine.map((t) => ({ id: t.id, idea: t.idea, since: t.trial.since, grade: t.grade_now, fits: fits(t), needs: needs.find((x) => x.id === t.id).needs })), out: desk.book.all.filter((t) => !mine.includes(t)).map((t) => ({ idea: t.idea, average_pct: t.avg_net_pct, fits: fits(t) })) }) };
}
async function dig({ coin, stop, hold, ref }) {
  const rule = ref ? desk.book.get(String(ref))?.rule : null; if (ref && !rule) throw bad('That rule is not in the book'); const ask = rule ? { rule, code: desk.book.code(rule) } : { coin: String(coin ?? '').trim().toUpperCase().slice(0, 24), stop: Math.round(+stop), hold: Math.round(+hold) }, key = graveKey(ask); if (graves.has(key)) { const r = graves.get(key); if (r.error) throw bad(r.error); return r; }
  if (digs.day !== today()) Object.assign(digs, { day: today(), n: 0 }); if (digs.n >= 600) throw bad('Enough digging for one day. Come back tomorrow', 429); if (digs.waiting >= 12) throw bad('Too many people are digging. Try again in a moment', 503); digs.n++; digs.waiting++;
  try { const r = await (rule ? market.call('ghosts', ask, 60_000) : weighed(ask)).catch((e) => { throw bad(e.message); }); if (graves.size > 260) graves.delete(graves.keys().next().value); graves.set(key, r); return r; } finally { digs.waiting--; }
}
/** Work that keeps the price process busy for seconds. It counts as several digs, and only a few may wait. */
async function heavy(cost, f) {
  if (digs.waiting >= 6) throw bad('Too many people are at the door. Try again in a moment', 503); if (digs.day !== today()) Object.assign(digs, { day: today(), n: 0 }); if ((digs.n += cost) > 600) throw bad('Enough digging for one day. Come back tomorrow', 429); digs.waiting++;
  try { return await f().catch((e) => { throw e.http ? e : bad(e.message); }); } finally { digs.waiting--; }
}
/** The page's first question for each coin is answered ahead of time and kept on disk, so a visitor who wakes this machine doesn't wait for years of prices to load. */
const READY = `${DATA}/graves.json`; for (const [k, r] of JSON.parse(await readFile(READY, 'utf8').catch(() => '[]'))) graves.set(k, r);
let digging = null;
function digAhead() {
  const missing = (desk.state.coins ?? []).map(([coin]) => ({ coin, stop: 15, hold: 30 })).filter((a) => !graves.has(graveKey(a))); if (!missing.length || digging) return;
  digging = (async () => { for (const a of missing) { while (desk.busy) await new Promise((r) => setTimeout(r, 5000)); graves.set(graveKey(a), await weighed(a).catch((e) => ({ error: e.message }))); } const fresh = [...graves].filter(([k]) => k.endsWith(graveKey(0).slice(2)) && k.includes('"stop":15,"hold":30')); await writeFile(`${READY}.new`, JSON.stringify(fresh)); await rename(`${READY}.new`, READY); })().catch((e) => console.error('Digging ahead:', e.message)).finally(() => { digging = null; });
}
/** Once for each day of prices, every shape of option bet is scored again. */
let betting = false;
function betAhead() {
  const s = desk.state, key = `${market_as_of()} 1`; if (betting || desk.busy || !s.coins || s.option_board?.key === key) return; betting = true;
  market.call('optionBoard', {}).then((value) => value, (e) => { console.error('Options:', e.message); return null; }).then(async (value) => { s.option_board = { key, value }; await desk.keep(); feed.tell({ refresh: true }); }).catch((e) => console.error('Options:', e.message)).finally(() => { betting = false; });
}
/** Once for each day of prices and each set of limits, the desk's code is sent back to 2020 to see what it would have made. */
let walking = false;
function walkAhead() {
  const s = desk.state, { risk_per_call, risk_total, crash_loss, per_coin, invested, open_calls, calls_per_shift, proof, hold_min, hold_max } = s.settings, limits = { risk_per_call, risk_total, crash_loss, per_coin, invested, open_calls, calls_per_shift, proof, hold_min, hold_max }, key = JSON.stringify([market_as_of(), limits, METHOD]); if (walking || desk.busy || !desk.book.asOf || s.past?.key === key) return;
  walking = true; (desk.book.stale ? desk.regrade() : Promise.resolve()).then(() => market.call('walk', { settings: s.settings })).then(async (value) => { s.past = { key, value }; await desk.keep(); feed.tell({ refresh: true }); }, (e) => console.error('Walk:', e.message)).finally(() => { walking = false; });
}
const asked = new Set(), SALT = createHmac('sha256', PASS).update('visitors').digest(); // the same after a restart, so today's counts still hold
/** The address the network saw, which a visitor can't make up. Homes with IPv6 share the first half of it. */
const from = (req) => { const ip = String(req.headers['fly-client-ip'] ?? req.socket.remoteAddress).trim(); return ip.includes(':') && !ip.startsWith('::ffff:') ? ip.split(':').slice(0, 4).join(':') : ip; };
const charts = new Map();
const visitors = new Visitors(DATA), chats = new Map(), talks = { on: 0, news: 0 }, word = (r) => (!r.listed || r.verdict === 'buried' ? 'no' : r.why.split || r.verdict === 'breathing' ? 'maybe' : 'nah'); visitors.sweep().catch(() => {});
/** What became of the things this person asked about before. */
async function looked(v) { const asks = v.asks.length ? await market.call('since', { asks: v.asks }, 60_000).catch(() => v.asks.map((a) => ({ ...a, days: 0 }))) : []; return { ...v, asks }; }
/** Facts about himself, for people who ask how good he is. */
function record() {
  const s = desk.state, w = s.past?.value, best = kept(); return { what_i_am: 'An AI agent with a crew of AI specialists. I propose crypto trades to my owner, who decides. I never place orders and have no exchange account', answers_given_to_all_trades_brought_to_me_so_far: s.pulls, my_calls: s.calls.filter((c) => c.status !== 'withdrawn').slice(-8).map((c) => ({ buy: c.name, on: c.on, status: c.status, result_pct: c.result_pct ?? null })), rules_tested: desk.book.tries, rules_kept: best.map((t) => ({ rule: t.idea.split(':')[0], average_since_2025_pct: t.trial.since?.avg_net_pct, bitcoin_pct: t.trial.since?.bitcoin_pct })), ...(w ? { method_replayed: { from: w.from, made_pct: w.desk_pct, same_money_in_bitcoin_pct: w.fair?.same_money_in_bitcoin_pct, all_in_bitcoin_pct: w.bitcoin_pct, worst_fall_pct: w.desk_worst_fall_pct } } : {}), arguments_my_agents_had: (s.hearings ?? []).slice(-6).map((h) => ({ about: h.name, on: h.on, ruling: { bury: 'no', no: 'no' }[h.ruling] ?? h.ruling })), how_good_my_odds_were_on_old_questions: s.learned?.marks ? { score_meaning: '0 is no better than giving every coin the same odds, 100 is knowing the future', years_2023_and_2024: s.learned.marks.exam, since_2025: s.learned.marks.since } : null, what_i_learned_from_my_old_answers: (s.learned?.entries ?? []).slice(-3).map((e) => ({ on: e.on, title: e.title, wrong: e.wrong, change: e.change, result: e.result, kept: e.kept && !e.undone })), honest_summary: 'No proven edge over Bitcoin. What I do well is refusing bad trades and showing why', memory: 'I remember visitors only on their own device key. They can see and erase it' };
}
// ---- the street ----
let packed = null;
/** Until the owner opens it to everyone, the game is there only for a browser that came in by its own link. */
const TOKEN = await readFile(`${DATA}/game-link`, 'utf8').then((s) => s.trim(), async () => { const c = randomBytes(12).toString('hex'); await writeFile(`${DATA}/game-link`, c, { mode: 0o600 }); return c; }), GAME_OPEN = process.env.GAME !== 'closed' && !(await readFile(`${DATA}/game-closed`, 'utf8').then(() => true, () => false)); // the file brings the old desk back to the front page
const inside = (req) => GAME_OPEN || (/(?:^|;\s*)inside=([0-9a-f]{24})/.exec(req.headers.cookie ?? '')?.[1] ?? '') === TOKEN;
/** The new city is being built: only a browser that came in by the private link can see it. */
const cityOf = (req) => (/(?:^|;\s*)city=([0-9a-f]{24})/.exec(req.headers.cookie ?? '')?.[1] ?? '') === TOKEN, table = new Table({ dir: DATA, purse: desk.purse, client: () => desk.client, limits: () => ({ visitors: desk.st.visitor_budget, day: desk.st.day_budget }), awake: (on) => awake.set(on || !!desk.busy) });
const climb = new Climb({ dir: DATA, purse: desk.purse, client: () => desk.client, limits: () => ({ visitors: desk.st.visitor_budget, day: desk.st.day_budget }), memory: () => faces.twins, awake: (on) => awake.set(on || !!desk.busy) });
const OPEN = {
  async city(a, owner, who, me) { await mind().catch(() => {}); return table.act(me.key(), a, { ours: owner && a.ours === true }); },
  async game(a, owner, who, me) { await mind().catch(() => {}); return climb.act(me.key(), a, { ours: owner && a.ours === true }); },
  /** Anything a visitor says, understood and looked up by Mortimer himself, out of the visitors' money. Without that money the page falls back on plain reading by code. */
  async talk({ text, chat, on }, owner, who, me, emit) {
    const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 600); if (!t) throw bad('Say something first'); await mind(); const d = desk.state.door?.day === today() ? desk.state.door : (desk.state.door = { day: today(), by: {} }), k = `t${who}`, n = d.by[k] ?? 0;
    if (!owner && n >= 40) return { plain: true, why: 'limit' }; if (talks.on >= 4) return { plain: true, why: 'busy' }; d.by[k] = n + 1; talks.on++;
    const key = me.key(); let paid = false; const mine = pocket(desk.purse, TALK_MOST);
    try {
      if (!(paid = await desk.purse.reserve(TALK, { door: desk.st.visitor_budget, day: desk.st.day_budget }))) return { plain: true, why: 'money' };
      for (const [q, c] of chats) if (Date.now() - c.at > 1_800_000) chats.delete(q); let c = chats.get(chat); if (!c || c.key !== key || c.n >= 8) { c = { key, n: 0, messages: [], seen: [] }; chat = randomBytes(9).toString('hex'); if (chats.size >= 200) chats.delete(chats.keys().next().value); chats.set(chat, c); } c.at = Date.now(); if (c.on) throw bad('One question at a time'); c.on = true;
      const v = c.n ? null : await looked(await visitors.read(key)), ask = on?.coin ? { coin: String(on.coin), hold: +on.hold, stop: +on.stop } : null, shown = ask && graves.get(graveKey({ coin: ask.coin.toUpperCase(), stop: ask.stop, hold: ask.hold })), names = Object.fromEntries(desk.state.coins ?? []);
      const note = [c.n ? '' : `Today is ${today()}. Prices are daily closes up to ${market_as_of()}. The coins you follow: ${Object.entries(names).map(([s, x]) => `${s} ${x}`).join(', ')}. Older or smaller coins can be looked up too, but you won't touch them.`, v && (v.holds.length || v.style.length || v.asks.length) ? `This person has been here before. They hold: ${JSON.stringify(v.holds)}. Style: ${JSON.stringify(v.style)}. Asked before, with what happened since: ${JSON.stringify(v.asks.slice(-6).map((a) => ({ coin: a.name, asked_on: a.at ?? a.on, you_said: a.said, days_since: a.days, result_since_pct: a.result_pct, bitcoin_pct: a.bitcoin_pct, exit_hit: a.exit_hit })))}. Bring it up only if it matters to what they ask now.` : '', shown && !shown.error ? `On the screen in front of them now: you said ${word(shown)} to ${shown.name}, ${shown.hold} days, exit ${shown.stop}% lower. ${100 - shown.won_pct} of 100 such trades lost, ${shown.average_pct}% on average, Bitcoin ${shown.bitcoin_same_days_pct}%.` : ''].filter(Boolean).join('\n');
      const use = { past: (a) => OPEN.dig(a), test: (r) => tryRule(r), market: (op, a) => market.call(op, a, 60_000), record, faces: (a) => faces.tell('technical', a, market_as_of()), remember: async (a) => { await visitors.note(key, a); return { noted: true }; }, ...(desk.web && talks.news < 25 ? { news: async ({ query, since }) => { talks.news++; const r = await desk.web.search(query, since); return { found: r.found.slice(0, 6) }; } } : {}) }, [model, effort] = desk.talkModel(), before = c.messages.length;
      try { const { found, spent, ...r } = await answer({ client: desk.client, purse: mine, perDay: desk.st.day_budget, model, effort, use, messages: c.messages, seen: c.seen, text: t, note, emit }); c.n++; const p = found.findLast((f) => f.tool === 'past_trades')?.data.coins.find((x) => !x.error); if (p && r.do === 'say') await visitors.asked(key, { coin: p.coin, name: p.name, hold: p.hold, stop: p.stop, price: p.price, on: market_as_of(), said: r.word.toLowerCase() }); return { ...r, trade: r.do === 'pull' ? r.trade : undefined, rule: r.do === 'rule' ? r.rule : undefined, chat, usd: owner ? spent.usd : undefined }; } catch (e) { c.messages.length = before; console.error('Talk:', e.code ? `${e.code} ${e.message}` : e.stack); return { plain: true, why: 'broke' }; } finally { c.on = false; }
    } finally { talks.on--; if (paid) await desk.purse.settle(mine.spent - TALK); await desk.keep(); }
  },
  /** Everything he remembers about whoever is asking, and nobody else. */
  me: async (a, _, who, me) => (me.known ? looked(await visitors.read(me.key())) : null),
  forgetme: async (a, _, who, me) => { if (me.known) { const k = me.key(); await visitors.erase(k); for (const [q, c] of chats) if (c.key === k) chats.delete(q); me.drop(); } return { gone: true }; },
  view: (_, owner) => { digAhead(); walkAhead(); betAhead(); return view(owner); },
  test: ({ rule, tries }) => tryRule(rule, tries),
  // Whoever tests one trade usually tries another, so the prices are loaded behind the first answer. Someone who only watches doesn't cost that memory.
  async pull(a, owner, who, me) {
    const r = await OPEN.dig({ coin: a.coin, stop: a.stop, hold: a.hold }); if (pulled.day !== today()) Object.assign(pulled, { day: today(), by: new Map() }); const n = (pulled.by.get(who) ?? 0) + 1; pulled.by.set(who, n);
    if (n <= 40) { const p = (desk.state.pulls ??= { no: 0, nah: 0, maybe: 0 }); p[word(r)]++; clearTimeout(pulled.t); pulled.t = setTimeout(() => desk.keep().catch(() => {}), 4000); } if (me && !a.link) { visitors.asked(me.key(), { coin: r.coin, name: r.name, hold: r.hold, stop: r.stop, price: r.price, on: r.as_of, said: word(r) }).catch((e) => console.error('Memory:', e.message)); } return { ...r, paths: undefined, pulls: desk.state.pulls };
  },
  /** Every version of the same trade, worked out once a day for a coin. */
  async versions({ coin }) {
    const c = String(coin ?? '').trim().toUpperCase().slice(0, 24), key = `V ${JSON.stringify(how())} ${c} ${market_as_of()}`; if (graves.has(key)) return graves.get(key);
    return heavy(5, async () => { const r = await market.call('versions', { coin: c }, 60_000); graves.set(key, r); return r; });
  },
  /** His crew argues over a visitor's trade, live. The only thing here that costs AI money, so it has its own small daily pot and a limit for each person. */
  async fight(a, owner, who) {
    const coin = String(a.coin ?? '').toUpperCase(), hold = Math.round(+a.hold), stop = Math.round(+a.stop); if (!(desk.state.coins ?? []).some(([c]) => c === coin)) throw bad('His crew only argues over the 40 most traded coins'); if (!(hold >= 2 && hold <= 180 && stop >= 3 && stop <= 50)) throw bad('Hold it 2 to 180 days, and get out 3 to 50% lower');
    // Counted before anything is awaited, so a burst from one person can't slip past, and kept on disk, so a restart doesn't forget it.
    const d = desk.state.door?.day === today() ? desk.state.door : (desk.state.door = { day: today(), by: {} }), n = d.by[who] ?? 0; if (!owner && n >= 3) throw bad('Three fights a day is enough for anyone. Go outside.', 429); if (!owner) d.by[who] = n + 1; const undo = () => { if (!owner) d.by[who]--; };
    let r; try { await mind(); r = await desk.fight({ coin, hold, stop }, owner); } catch (e) { undo(); throw bad(e.message, 429); } if (r.again) undo(); await desk.keep(); return r;
  },
  /** One change at a time to a rule somebody made up, chosen on the years before 2025 and shown by the time since. */
  async mend({ rule: given }) {
    let rule; try { rule = readRule(given); } catch (e) { throw bad(e.message); } const key = `M ${JSON.stringify(rule)} ${market_as_of()}`; if (graves.has(key)) return graves.get(key);
    return heavy(8, async () => { const r = await market.call('mend', { rule }, 90_000); graves.set(key, r); return r; });
  },
  /** What he would do instead. Everything in it was tested on past prices; it is worked out once a day for each question. */
  async offer(a) {
    const coin = String(a.coin ?? '').trim().toUpperCase().slice(0, 24), hold = Math.round(+a.hold), stop = Math.round(+a.stop), key = `O ${JSON.stringify(how())} ${coin} ${hold} ${stop} ${market_as_of()} ${kept().map((t) => t.id)} ${desk.state.calls.filter((c) => c.status === 'waiting').map((c) => c.id)}`; if (graves.has(key)) return graves.get(key);
    return heavy(5, async () => {
      const mine = kept(), rules = mine.map(({ id, rule }) => ({ id, conditions: rule.conditions.filter((c) => !/^M\d+$/.test(c.measure)) })), r = await market.call('ghosts', { coin, hold, stop, rules }, 60_000), spec = { structure: 'bull_call_spread', days: 30, near_delta: 0.4, far_delta: 0.15 }, bet = await Promise.all([market.call('structure', spec, 60_000), market.call('testOptions', { spec }, 60_000)]).then(([p, test]) => ({ ...p, test }), () => null), b = await market.call('better', { coin: r.coin, hold, stop }, 60_000).catch(() => null);
      const out = offers({ r, b, bet, names: Object.fromEntries(desk.state.coins ?? []), kept: mine.map((t) => ({ id: t.id, idea: t.idea, rule: t.rule, grade: t.grade_now, overall: t.grade, since: t.trial.since, before: t.trial.before, matches: t.matches_now, call: desk.state.calls.find((c) => c.status === 'waiting' && c.ref === t.id)?.coin, call_id: desk.state.calls.find((c) => c.status === 'waiting' && c.ref === t.id)?.id, needs: r.needs.find((x) => x.id === t.id).needs })) }); graves.set(key, out); return out;
    });
  },
  /** The closest moments in all of his price history, found in Pinecone by shape. If that memory doesn't answer, only this one screen is missing. */
  async faces({ coin, hold }) { const r = await faces.seen({ coin, hold }, market_as_of()).catch((e) => { throw blank(e); }); if (faces.tape.upto < market_as_of()) faces.grow().catch((e) => console.error('New faces:', e.message)); return r; },
  lineup: () => faces.lineup(market_as_of()).catch((e) => { throw blank(e); }),
  dig: (a) => { if (!market.p && desk.state.coins) market.call('status', {}, 60_000).catch(() => {}); return dig(a); },
  step({ item, step }, owner) { const x = feed.items.find((q) => q.id === item && (owner || q.public)), s = x?.steps?.find((q) => q.id === step); if (!s) throw bad('That step is gone'); return owner ? s : scrubber(desk.state)(s); },
  async ask(a, _, who) { let n; try { n = ask(desk.state, a, who, asked, today()); } catch (e) { throw bad(e.message); } await desk.keep(); feed.tell({ refresh: true }); return { n }; },
  async candles({ coin }) { const c = String(coin ?? '').toUpperCase(); if (!/^[A-Z0-9_.]{1,12}$/.test(c)) throw bad('Which coin?'); const key = `${c} ${market_as_of()}`; if (!charts.has(key)) { if (charts.size > 60) charts.clear(); charts.set(key, await market.call('candles', { coin: c, days: 180 }, 90_000).catch((e) => { throw bad(e.message); })); } return charts.get(key); },
};
const mind = async () => { desk.client ??= await openClaude(); if (!desk.client) throw bad('This desk has no Claude connector yet'); };
const OWNER = {
  /** An evening of study: he marks his old answers, tries one change on years he hasn't seen, and code decides if it stays. Only when the owner asks. */
  async learn() {
    if (studying) throw bad('He is already at it'); if (!desk.client) throw bad('There is no Claude connector on this machine yet'); studying = true; desk.feed.tell({ refresh: true });
    try { const e = await study({ client: desk.client, purse: desk.purse, perDay: desk.st.day_budget, model: 'claude-sonnet-5-6', effort: 'medium', call: (op, a) => market.call(op, a, 120_000), state: desk.state, on: new Date().toISOString().slice(0, 10) }); how(); await desk.keep(); desk.recall?.save([{ id: `learned-${e.id}`, kind: 'learned', on: e.on, text: `${e.title}. ${e.wrong} ${e.change} ${e.result} ${e.lesson}` }]).catch((x) => console.error('Long memory:', x.message)); return e; } catch (e) { await desk.keep(); throw e.http ? e : bad(e.message); } finally { studying = false; desk.feed.tell({ refresh: true }); }
  },
  async unlearn() { try { const e = undo(desk.state); desk.state.learned.marks = await market.call('marks', { method: how() }, 120_000).catch(() => null); await desk.keep(); desk.feed.tell({ refresh: true }); return { undone: e.id }; } catch (e) { throw bad(e.message); } },
  async say({ text }) { await mind(); return { id: desk.say(text) }; },
  async shift({ scheduled }) { if (scheduled) { const [h, m] = desk.st.shift_at.split(':').map(Number), now = new Date(Date.now() + 5.5 * 3_600_000), mins = now.getUTCHours() * 60 + now.getUTCMinutes(); if (!desk.st.shift_on || desk.state.last_shift === today() || mins < h * 60 + m) return { skipped: true }; } await mind(); desk.state.last_shift = today(); return { id: desk.say('Daily shift', { shift: true }) }; },
  async hear({ coin, hold, stop }) { await mind(); try { return { id: await desk.hear({ coin: String(coin).toUpperCase(), hold: +hold, stop: +stop }) }; } catch (e) { throw bad(e.message); } },
  stop: () => ({ stopped: desk.stop() }),
  answer: ({ id, answer, note }) => desk.answer(id, answer, note),
  async setting({ key, value }) { const r = desk.set(key, value); await desk.keep(); return r; },
  async crew(a) { desk.setCrew(a); await desk.keep(); },
  async hire(a) { const c = desk.hire(a); await desk.keep(); return c; },
  async fire({ id }) { desk.fire(id); await desk.keep(); },
  confirm: ({ id, yes }) => desk.confirm(id, yes === true),
  async guide({ text }) { const g = desk.guide(text); await desk.keep(); return g; },
  forget: ({ id }) => desk.forget(id),
  async newcode() { if (process.env.OWNER_CODE) throw bad('This desk takes its code from its settings'); return { code: await renewCode() }; },
  async rounds({ redo }) { await mind(); return desk.rounds({ redo: Array.isArray(redo) ? redo.map(String) : [] }); },
  async retell({ talk }) { await mind(); return desk.retell(String(talk)); },
  async share({ talk, on }) { desk.share(String(talk), on === true); },
};
const body = async (req) => { let s = ''; for await (const c of req) { s += c; if (s.length > 20_000) throw bad('Too long', 413); } try { return JSON.parse(s || '{}'); } catch { throw bad('Unreadable request'); } };

createServer(async (req, res) => {
  const { pathname: p } = new URL(req.url, 'http://x'), head = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:" }, send = (code, j, more = {}) => { res.writeHead(code, { ...head, ...more, 'content-type': 'application/json' }); res.end(JSON.stringify(j ?? {})); };
  try {
    if (p === '/health') return send(200, { ok: true }); const name = /^\/api\/(\w+)$/.exec(p)?.[1];
    if (name === 'live') return live(req, res, isOwner(req), head);
    if (name) {
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(405, { error: 'Not allowed' }); const site = req.headers['sec-fetch-site']; if (site && site !== 'same-origin') return send(403, { error: 'Not allowed from another site' }); const b = await body(req);
      if (name === 'enter') { if (!enter(b.code)) return send(401, { error: 'That is not the code' }); return send(200, { ok: true }, { 'set-cookie': `desk=${PASS}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${req.headers['x-forwarded-proto'] === 'https' || process.env.SECURE ? '; Secure' : ''}` }); }
      if (name === 'leave') return send(200, {}, { 'set-cookie': 'desk=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });
      const mine = Object.hasOwn(OWNER, name); if (!mine && !Object.hasOwn(OPEN, name)) return send(404, { error: 'Not found' }); const owner = isOwner(req); if (mine && !owner) return send(401, { error: 'Only the owner can do that' });
      const own = /(?:^|;\s*)me=([0-9a-f]{32})/.exec(req.headers.cookie ?? '')?.[1], more = {}, crumb = (v, age) => { more['set-cookie'] = `me=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${req.headers['x-forwarded-proto'] === 'https' || process.env.SECURE ? '; Secure' : ''}`; }, me = { known: !!own, key: () => (me.now ??= own ?? Visitors.key(), crumb(me.now, 5_184_000), me.now), drop: () => crumb('', 0) }, who = createHmac('sha256', SALT).update(from(req)).digest('hex').slice(0, 16);
      if (name === 'city' && !cityOf(req)) return send(404, { error: 'Not found' });
      if (name === 'game' && !inside(req)) return send(404, { error: 'Not found' });
      // An answer that takes a few seconds is sent in lines, so the page can show what he is looking up.
      if (name === 'talk') { me.key(); res.writeHead(200, { ...head, ...more, 'content-type': 'application/x-ndjson', 'x-accel-buffering': 'no' }); const line = (x) => res.write(`${JSON.stringify(x)}\n`); try { line({ done: await OPEN.talk(b, owner, who, me, (step) => line({ step })) }); } catch (e) { if (!e.http) console.error(e); line({ error: e.http ? e.message : 'Something went wrong on the desk' }); } return res.end(); }
      try { const r = await (mine ? OWNER : OPEN)[name](b, owner, who, me); return send(200, r, more); } catch (e) { if (e instanceof TypeError || e instanceof RangeError) throw e; return send(e.http ?? 400, { error: e.message }); }
    }
    // One click on the private link lets this browser in. `out` shows the page as everybody else sees it.
    if (p === `/in/${TOKEN}` || p === '/out') { res.writeHead(302, { ...head, location: '/', 'set-cookie': `inside=${p === '/out' ? '' : TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${p === '/out' ? 0 : 2592000}${req.headers['x-forwarded-proto'] === 'https' || process.env.SECURE ? '; Secure' : ''}` }); return res.end(); }
    if (p === `/city/${TOKEN}`) { res.writeHead(302, { ...head, location: '/city', 'set-cookie': `city=${TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${req.headers['x-forwarded-proto'] === 'https' || process.env.SECURE ? '; Secure' : ''}` }); return res.end(); }
    if (p === '/robots.txt') { res.writeHead(200, { ...head, 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /api/\n'); }
    const game = inside(req), f = p === '/' ? (game ? 'game/index.html' : 'index.html') : p === '/old' ? 'index.html' : p === '/city' ? 'city/index.html' : p.slice(1); if (!FILES.has(f) && !(game && GAME_FILES.has(f)) && !((CITY_FILES.has(f) || CITY_ART.test(f)) && cityOf(req))) return send(404, { error: 'Not found' }); const zip = f === 'game/lib/three.js' && /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''), b = zip ? (packed ??= gzipSync(await readFile(new URL(`public/${f}`, import.meta.url)))) : await readFile(new URL(`public/${f}`, import.meta.url)); res.writeHead(200, { ...head, ...(zip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}), 'content-type': TYPES[extname(f)], ...(/^(fonts|game\/lib)\//.test(f) || CITY_ART.test(f) ? { 'cache-control': 'public, max-age=31536000, immutable' } : {}) }); res.end(b);
  } catch (e) { if (!e.http) console.error(e); if (res.headersSent) return res.end(); send(e.http ?? 500, { error: e.http ? e.message : 'Something went wrong on the desk' }); }
}).listen(PORT, '0.0.0.0', () => console.log(`The desk is open on ${PORT}`));
