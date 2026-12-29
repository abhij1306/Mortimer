// One player's way up the street: seven runs, seven doors, three bottles of water. The runs happen in the browser. The games behind the doors happen here, because that is where the rivals think.
import { createHash, randomBytes } from 'node:crypto';
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { pocket } from '../agent/door.js';
import { GAMES, NAME, gameOf, told } from './games.js';
import { Minds, RIVALS, tidy } from './rivals.js';

const SHARE = 0.002, MOST = 0.01, A_DAY = 1500, LONGEST = 200, KEEPS = 140, SLOW = 14_000; export const WATER = 3, WORDS = 3, PEEK = 15, BOTTLE = 40, FOUND = 60;
const A = 'Rusty Lonely Damp Radioactive Velvet Sunken Greasy Holy Crooked Humming Forgotten Golden Leaky Haunted Polite Feral'.split(' '), B = 'Pickle Toaster Flamingo Casket Lawnmower Biscuit Trombone Moose Doorbell Piano Lobster Umbrella Cactus Teapot Accordion Pigeon'.split(' ');
const bad = (m, http = 400, more = {}) => Object.assign(new Error(m), { http, ...more }), today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const idOf = (key) => createHash('sha256').update(`climb ${key}`).digest('hex').slice(0, 40), nameOf = (id) => `${A[parseInt(id.slice(0, 2), 16) % A.length]} ${B[parseInt(id.slice(2, 4), 16) % B.length]} ${parseInt(id.slice(4, 6), 16) % 90 + 10}`;
/** A random number nobody can guess, from 0 up to 1. */
const fair = () => randomBytes(6).readUIntBE(0, 6) / 2 ** 48;
const cosine = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / Math.sqrt(x * y || 1); };

/** The shape of a moment: which game, who is looking, and how things stand, each on its own small hill. Pinecone finds the moments that felt most like this one. */
export function shapeOf(play, who) {
  const G = gameOf(play.id), hills = (v) => Array.from({ length: 7 }, (_, i) => Math.exp(-(((clamp(v, 0, 1) - i / 6) / 0.17) ** 2))), v = [...GAMES.map((x) => (x === G ? 1.5 : 0)), ...Object.keys(RIVALS).map((k) => (k === who ? 1.2 : 0))]; for (const x of G.scale(play.g, who)) v.push(...hills(x)); while (v.length < 90) v.push(0); return v.map((x) => +x.toFixed(4));
}
/** What the House saw behind the other doors. */
export const elsewhere = (p) => { const all = [...new Set(p.mem.filter((m) => m.who !== 'house').map((m) => m.said))].slice(-8); return all.length ? `What you watched him do behind the other doors:\n${all.map((s) => `- ${s.replace(/told you/g, 'told a rival')}`).join('\n')}` : ''; };
/** What the House has counted: not what he says about himself, only what he did. */
export function habits(p) {
  const all = p.steps ?? []; if (!all.length) return ''; const after = (f) => { const c = [0, 0, 0]; let n = 0; for (let i = 1; i < all.length; i++) if (f(all[i - 1])) { c[all[i].climb - 1]++; n++; } return n ? c.map((x, i) => `${i + 1} step${i ? 's' : ''} ${x} times`).join(', ') : ''; }, last = all.at(-1), c = [0, 0, 0]; for (const s of all) c[s.climb - 1]++;
  const same = after((s) => s.climb === last.climb && s.hit === last.hit); return [`In all ${all.length} climbs he ever made on your pyramid: ${c.map((x, i) => `${i + 1} step${i ? 's' : ''} ${x} times`).join(', ')}.`, `The last one was ${last.climb}, and you ${last.hit ? 'caught him' : 'missed him'}.${same ? ` The other times that happened, he chose next: ${same}.` : ''}`, `His last climbs in order: ${all.slice(-12).map((s) => `${s.climb}${s.hit ? ' (caught)' : ''}`).join(', ')}.`].join('\n');
}

export class Climb {
  constructor({ dir, purse, client, limits, memory = () => null, rng = fair, minds = null, awake = () => {} }) { Object.assign(this, { root: dir, dir: `${dir}/climbs`, purse, client, limits, memory, rng, minds, awake, lines: new Map(), locks: new Map(), past: null, boardLine: Promise.resolve() }); }
  // ---- keeping ----
  fresh(id) { return { id, name: nameOf(id), life: 1, level: 0, water: WATER, chips: 0, wins: [], play: null, mem: [], steps: [], tries: {}, n: 0, day: '', today: 0, best: null, freed: false }; }
  async read(id) { try { return JSON.parse(await readFile(`${this.dir}/${id}.json`, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; return this.fresh(id); } }
  /** One change at a time for each player. */
  change(id, f) { const line = (this.lines.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => { const p = await this.read(id), out = await f(p); await mkdir(this.dir, { recursive: true }); await writeFile(`${this.dir}/${id}.new`, JSON.stringify(p), { mode: 0o600 }); await rename(`${this.dir}/${id}.new`, `${this.dir}/${id}.json`); return out; }); this.lines.set(id, line); line.catch(() => {}).finally(() => { if (this.lines.get(id) === line) this.lines.delete(id); }); return line; }
  async open() { const m = await this.purse.read(), { visitors, day } = this.limits(); return !!(this.minds || this.client()) && Math.min(visitors - m.door, day - m.day, m.total - m.usd) >= SHARE; }
  /** Pays for one thought out of the visitors' money, and gives back what it didn't use. */
  async thought(ours, f) {
    const { visitors, day } = this.limits(); if (!this.minds && !this.client()) throw bad('no mind', 503); if (!ours && !(await this.purse.reserve(SHARE, { door: visitors, day }))) throw bad('no money', 429); const mine = pocket(this.purse, MOST); this.busy = (this.busy ?? 0) + 1; this.awake(true);
    try { return await f(this.minds ?? new Minds({ client: this.client(), purse: mine, perDay: day })); } finally { if (!ours) await this.purse.settle(mine.spent - SHARE); if (!--this.busy) this.awake(false); }
  }
  // ---- choices made before ----
  async choices() { return (this.past ??= await readFile(`${this.root}/minds.jsonl`, 'utf8').then((s) => s.trim().split('\n').filter(Boolean).slice(-6000).map((l) => JSON.parse(l)), () => [])); }
  /** Keeps a choice an AI really made, by the shape of the moment, so that it can be played again when nobody can think. */
  async keep(play, who, a) {
    const G = gameOf(play.id), r = { id: `${who}-${randomBytes(8).toString('hex')}`, who, game: play.id, phase: play.g.phase ?? '', with: play.g.in?.length ?? 0, shape: shapeOf(play, who), a }; (await this.choices()).push(r); await mkdir(this.root, { recursive: true }); await appendFile(`${this.root}/minds.jsonl`, `${JSON.stringify(r)}\n`); const m = this.memory(); if (m) m.put(`minds-${who}`, [{ _id: r.id, shape: r.shape, said: JSON.stringify(a), game: `${r.game}${r.phase}${r.with}` }]).catch((e) => console.error('Minds:', e.message));
  }
  async remembered(play, who) {
    const shape = shapeOf(play, who), key = `${play.id}${play.g.phase ?? ''}${play.g.in?.length ?? 0}`, m = this.memory(); let near = []; if (m) near = await m.search(`minds-${who}`, { score_by: [{ type: 'dense_vector', fields: ['shape'], values: shape }], filter: { game: { $eq: key } }, top_k: 5, include_fields: ['said'] }).then((r) => r.map((x) => JSON.parse(x.said)), (e) => { console.error('Minds:', e.message); return []; });
    if (!near.length) { const all = (await this.choices()).filter((c) => c.game === play.id && c.phase === (play.g.phase ?? '')), own = all.filter((c) => c.who === who), same = own.filter((c) => c.with === (play.g.in?.length ?? 0)); near = (same.length ? same : own.length ? own : all).map((c) => ({ c, close: cosine(c.shape, shape) })).sort((a, b) => b.close - a.close).slice(0, 5).map((x) => x.c.a); } return near.length ? { ...near[Math.floor(this.rng() * near.length)], old: true } : null;
  }
  // ---- thinking ----
  /** What `who` remembers: the last things between them, and the moments most like this one that Pinecone brings back. */
  async know(p, who) {
    const mine = p.mem.filter((m) => m.who === who), last = mine.slice(-4).map((m) => m.said), m = this.memory(); let alike = []; if (m && mine.length > 4) alike = await m.search(`rival-${who}`, { score_by: [{ type: 'dense_vector', fields: ['shape'], values: shapeOf(p.play, who) }], filter: { bunker: { $eq: p.id.slice(0, 16) } }, top_k: 4, include_fields: ['said'] }).then((r) => r.map((x) => x.said), (e) => { console.error('Rival memory:', e.message); return []; });
    return { memories: [...new Set([...alike, ...last])].slice(-7), habits: who === 'house' ? [habits(p), elsewhere(p)].filter(Boolean).join('\n') : '' };
  }
  tag(p, who) { return `${p.id}:${p.play.no}:${p.play.beat}:${who}:${p.play.chat.filter((c) => c.who === who && c.by === 'you').length}`; }
  /** Starts every rival who has to choose now, unless they already have. Each one locks a choice in before Mortimer's is known, and thinks again if he talks to them. */
  start(p, ours) { const G = gameOf(p.play.id); return G.rivals.filter((k) => G.acts(p.play.g, k)).map((k) => this.lock(p, k, ours)); }
  lock(p, who, ours) {
    const tag = this.tag(p, who); if (p.play.locked[who]?.tag === tag) return Promise.resolve(p.play.locked[who]); if (this.locks.has(tag)) return this.locks.get(tag); const play = structuredClone(p.play), talked = play.chat.some((c) => c.who === who);
    const job = (async () => {
      let a; try { const know = await this.know(p, who); const job = this.thought(ours, (m) => m.choose(who, play, know)); job.catch(() => {}); a = await Promise.race([job, new Promise((r) => setTimeout(r, SLOW).unref())]) ?? await this.remembered(play, who) ?? await job; if (!talked && !a.old && !know.memories.some((s) => s.includes('told you'))) this.keep(play, who, a).catch((e) => console.error('Keeping a choice:', e.message)); } catch (e) { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error('Rival:', e.message); a = await this.remembered(play, who); } if (a?.old) a.move = gameOf(play.id).clean(play.g, who, a.move.split ? Object.fromEntries(Object.entries(a.move.split).map(([k, x]) => [k === 'you' ? 'mortimer' : k, x])) : a.move);
      if (!a) throw bad(`${NAME[who]} can’t think right now. Try again in a moment.`, 503, { closed: true });
      return this.change(p.id, (q) => { if (q.play && this.tag(q, who) === tag) q.play.locked[who] = { ...a, tag }; return { ...a, tag }; });
    })(); this.locks.set(tag, job); job.catch(() => {}).finally(() => { this.locks.delete(tag); this.ring(p.id); }); return job;
  }
  ring(id) { const w = this.ears?.get(id); if (w) { this.ears.delete(id); for (const f of w) f(); } }
  // ---- what the page sees ----
  async view(p) {
    const base = { name: p.name, life: p.life, level: p.level, water: p.water, chips: p.chips, wins: p.wins, freed: p.freed, best: p.best, tries: p.tries, met: p.mem.length > 0, open: await this.open(), prices: { peek: PEEK, bottle: BOTTLE }, most: { water: WATER, words: WORDS, found: FOUND, long: LONGEST }, levels: GAMES.map(({ id, name, theory, pitch, goal, rivals }) => ({ id, name, theory, pitch, goal, rivals })), rivals: Object.fromEntries(Object.entries(RIVALS).map(([k, r]) => [k, { name: r.name, tell: r.tell }])) }; if (!p.play) return base; const G = gameOf(p.play.id), g = p.play.g, must = G.rivals.filter((k) => G.acts(g, k));
    return { ...base, play: { id: p.play.id, no: p.play.no, beat: p.play.beat, over: p.play.over, state: G.view(g), yours: G.acts(g, 'you'), words: p.play.words, chat: p.play.chat, replies: p.play.replies ?? {}, peeks: p.play.peeks, log: g.log.map(({ moves, says, ...r }) => ({ ...r, moves, says })), minds: Object.fromEntries(must.map((k) => { const l = p.play.locked[k], on = l?.tag === this.tag(p, k); return [k, on ? { locked: true, says: l.says, mood: l.mood, old: !!l.old } : { locked: false }]; })) } };
  }
  async act(key, a, { ours = false } = {}) {
    const id = idOf(key), f = ACTS[a.do]; if (!Object.hasOwn(ACTS, a.do)) throw bad('Not found', 404); return f(this, id, a, ours);
  }
  // ---- the board ----
  board() { return readFile(`${this.root}/climbers.json`, 'utf8').then(JSON.parse, () => []); }
  /** Takes one climber off the board. */
  strike(id) { return (this.boardLine = this.boardLine.catch(() => {}).then(async () => { const b = await this.board(); if (b.some((x) => x.id === id)) { await writeFile(`${this.root}/climbers.json.new`, JSON.stringify(b.filter((x) => x.id !== id))); await rename(`${this.root}/climbers.json.new`, `${this.root}/climbers.json`); } })); }
  post(p, ours) { if (ours) return; const row = { id: p.id, name: p.name, doors: p.wins.length, lives: p.life, chips: p.chips, freed: p.freed, on: today() }; return (this.boardLine = this.boardLine.catch(() => {}).then(async () => { const b = await this.board(), old = b.find((x) => x.id === p.id), better = !old || row.doors > old.doors || (row.doors === old.doors && (row.lives < old.lives || (row.lives === old.lives && row.chips > old.chips))); if (!better) return; const all = [...b.filter((x) => x.id !== p.id), row].sort((x, y) => y.doors - x.doors || x.lives - y.lives || y.chips - x.chips); await writeFile(`${this.root}/climbers.json.new`, JSON.stringify(all.slice(0, 300))); await rename(`${this.root}/climbers.json.new`, `${this.root}/climbers.json`); })); }
}
/** What each rival will remember of this game: facts put into words by code, and the words he really said to them. */
function lessons(p, r) {
  const { play } = p, G = gameOf(play.id), g = play.g, runs = [], out = []; g.log.forEach((l, i) => { if (!l.moves.you) return; const w = G.word(l.moves.you), last = runs.at(-1); if (last?.w === w) last.to = i + 1; else runs.push({ w, from: i + 1, to: i + 1 }); });
  const did = runs.slice(-6).map((x) => `${x.w} in round${x.to > x.from ? `s ${x.from} to ${x.to}` : ` ${x.from}`}`).join(', ');
  for (const who of G.rivals) { const words = play.chat.filter((c) => c.who === who && c.by === 'you').slice(-2).map((c) => `"${tidy(c.text, 16)}"${c.chips ? ` with ${c.chips} chips` : ''}`).join(' and '); out.push({ who, id: `${p.id.slice(0, 16)}-${play.no}-${who}`, shape: shapeOf(play, who), said: `${G.name}${p.tries[play.id] > 1 ? `, his try number ${p.tries[play.id]}` : ''}: ${did ? `he ${did}. ` : ''}${words ? `He told you ${words}. ` : ''}${r.won ? 'He won.' : 'He lost.'} ${told(r.why)}`.replace(/\s+/g, ' ') }); }
  return out;
}
const start = (c, p, id, ours) => { p.tries[id] = (p.tries[id] ?? 0) + 1; p.play = { id, no: ++p.n, beat: 1, g: gameOf(id).start(c.rng), locked: {}, chat: [], words: WORDS, peeks: {}, over: null }; };
const need = (p) => { if (!p.play) throw bad('There is no game on'); return p.play; }, need_live = (p) => { const y = need(p); if (y.over) throw bad('That game is over'); return y; };
const quota = (p, ours) => { if (p.day !== today()) Object.assign(p, { day: today(), today: 0 }); if (!ours && ++p.today > A_DAY) throw bad('Even slot machines need rest. Come back tomorrow.', 429); };
const wake = async (c, id, ours) => { const p = await c.read(id); if (p.play && !p.play.over) c.start(p, ours).forEach((x) => x.catch(() => {})); return p; };
const ACTS = {
  async home(c, id, a, ours) { return c.view(await wake(c, id, ours)); },
  async board(c, id) { return { rows: (await c.board()).slice(0, 12).map(({ id: who, ...r }) => ({ ...r, me: who === id })) }; },
  /** He reached the door. The run happens in the browser, so what he found on the way is believed only up to what lies there. */
  async arrive(c, id, a, ours) {
    await c.change(id, (p) => { quota(p, ours); if (p.play && !p.play.over) return; if (p.freed) throw bad('You already shut the House down'); if (a.level !== p.level) throw bad('That is not the next door', 409); if (!p.play?.over || p.play.id !== GAMES[p.level].id) p.chips += clamp(Math.floor(+a.chips || 0), 0, FOUND); start(c, p, GAMES[p.level].id, ours); }); return c.view(await wake(c, id, ours));
  },
  /** Holds the line until a rival makes up their mind, so the lamps change by themselves. */
  async wait(c, id, a) { const p = await c.read(id), y = p.play; if (y && !y.over && [...c.locks.keys()].some((t) => t.startsWith(`${id}:`))) await new Promise((ok) => { const t = setTimeout(ok, 15_000); (c.ears ??= new Map()).set(id, [...(c.ears.get(id) ?? []), () => { clearTimeout(t); ok(); }]); }); return c.view(await wake(c, id)); },
  async say(c, id, a, ours) {
    const text = String(a.text ?? '').replace(/\s+/g, ' ').trim().slice(0, LONGEST), chips = clamp(Math.floor(+a.chips || 0), 0, 1000); if (!text) throw bad('Say something');
    const p = await c.change(id, (q) => { quota(q, ours); const y = need_live(q); if (!gameOf(y.id).rivals.includes(a.to)) throw bad('Nobody by that name is here'); if (y.g.in && !y.g.in.includes(a.to)) throw bad(`${NAME[a.to]} has been thrown out`); if (y.words < 1) throw bad('No more talking until the next round'); if (chips > q.chips) throw bad('You don’t have that many chips'); y.words--; q.chips -= chips; y.chat.push({ who: a.to, by: 'you', text, chips, round: y.g.round }); return structuredClone(q); }); const beat = `${p.play.no}:${p.play.beat}`;
    let r; try { const know = await c.know(p, a.to); r = await c.thought(ours, (m) => m.answer(a.to, p.play, know)); } catch (e) { if (!e.http && !['cap', 'budget'].includes(e.code)) console.error('Answer:', e.message); await c.change(id, (q) => { if (!q.play) return; const i = q.play.chat.findLastIndex((x) => x.who === a.to && x.by === 'you' && x.text === text); if (i >= 0) { q.play.chat.splice(i, 1); q.play.words++; q.chips += chips; } }); throw bad(`${NAME[a.to]} can’t hear you right now.`, 503, { deaf: true }); }
    await c.change(id, (q) => { if (q.play && `${q.play.no}:${q.play.beat}` === beat) { q.play.chat.push({ who: a.to, by: a.to, text: r.says, mood: r.mood, round: q.play.g.round }); q.play.replies = { ...q.play.replies, [a.to]: r.replies }; } }); return c.view(await wake(c, id, ours));
  },
  /** Chips buy an ear to one collar: what the rival mutters about the choice that is already locked in. */
  async peek(c, id, a, ours) {
    let p = await c.read(id); const y = need_live(p), G = gameOf(y.id); if (!G.rivals.includes(a.who) || !G.acts(y.g, a.who)) throw bad('There is nothing to hear there'); const spot = `${y.beat}:${a.who}`; if (p.chips < PEEK) throw bad(`Listening in costs ${PEEK} chips`); const l = await c.lock(p, a.who, ours);
    p = await c.change(id, (q) => { const z = need_live(q); if (z.beat !== y.beat || z.peeks[spot]) return q; if (q.chips < PEEK) throw bad(`Listening in costs ${PEEK} chips`); q.chips -= PEEK; z.peeks[spot] = l.mutters || 'Static.'; return q; }); return c.view(p);
  },
  async move(c, id, a, ours) {
    const p = await c.read(id), y = need_live(p), G = gameOf(y.id); if (a.beat !== y.beat) throw bad('That round is over', 409); const mine = G.acts(y.g, 'you') ? G.check(y.g, a) : null, theirs = await Promise.all(c.start(p, ours)), must = G.rivals.filter((k) => G.acts(y.g, k)); let files = null;
    const q = await c.change(id, (q) => {
      quota(q, ours); const z = need_live(q); if (z.no !== y.no || z.beat !== y.beat) throw bad('That round is over', 409); const g = z.g, moves = { ...(mine ? { you: mine } : {}), ...Object.fromEntries(must.map((k, i) => [k, theirs[i].move])) }, says = Object.fromEntries(must.map((k, i) => [k, theirs[i].says])), why = Object.fromEntries(must.map((k, i) => [k, theirs[i].mutters])), r = G.resolve(g, moves, c.rng);
      g.log.push({ ...r, moves, says, why }); if (z.id === 'eye') { q.steps.push({ climb: mine.climb, hit: r.hit }); q.steps = q.steps.slice(-200); } z.beat++; z.locked = {}; z.words = WORDS; z.replies = {};
      if (r.over) { files = lessons(q, r); q.mem = [...q.mem, ...files.map(({ who, said }) => ({ who, said }))].slice(-KEEPS); z.over = { won: r.won, why: r.why, prize: 0, kept: files.map(({ who, said }) => ({ who, said })) }; if (r.won) { z.over.prize = r.prize ?? 0; q.chips += z.over.prize; q.wins.push(z.id); q.level++; if (q.level >= GAMES.length) { q.freed = true; const b = { life: q.life, chips: q.chips }; if (!q.best || b.life < q.best.life || (b.life === q.best.life && b.chips > q.best.chips)) q.best = b; } } else { q.water -= r.cost ?? 1; z.over.cost = r.cost ?? 1; if (q.water < 1) { z.over.scrapped = true; q.life++; q.water = WATER; q.chips = Math.floor(q.chips / 2); } } } return q;
    });
    if (files) { const m = c.memory(); if (m) for (const f of files) m.put(`rival-${f.who}`, [{ _id: f.id, shape: f.shape, said: f.said, bunker: id.slice(0, 16) }]).catch((e) => console.error('Rival memory:', e.message)); if (q.play.over.won) c.post(q, ours)?.catch?.((e) => console.error('Board:', e.message)); } return c.view(await wake(c, id, ours));
  },
  /** Back out to the street after a game. */
  async leave(c, id) { return c.view(await c.change(id, (p) => { if (p.play && !p.play.over) throw bad('The door is locked until the game ends'); p.play = null; return p; })); },
  async drink(c, id) { return c.view(await c.change(id, (p) => { if (p.water >= WATER) throw bad('You can’t carry more water'); if (p.chips < BOTTLE) throw bad(`A bottle costs ${BOTTLE} chips`); p.chips -= BOTTLE; p.water++; return p; })); },
  /** Down the hatch and up again. The rivals keep their memories. */
  async again(c, id) { return c.view(await c.change(id, (p) => { Object.assign(p, { life: 1, level: 0, water: WATER, chips: 0, wins: [], play: null, freed: false, tries: {} }); return p; })); },
  async forget(c, id) { const m = c.memory(); if (m?.drop) await Promise.all(Object.keys(RIVALS).map((who) => m.drop(`rival-${who}`, { bunker: { $eq: id.slice(0, 16) } }))).catch((e) => { console.error('Forgetting:', e.message); throw bad('They won’t let go of it yet. Try again in a minute.', 503); }); await c.strike(id); return c.view(await c.change(id, (p) => { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, c.fresh(id)); return p; })); },
};
