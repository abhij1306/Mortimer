// The way in from the page: who is playing, what it may cost, and the line that carries a night to the browser as it happens.
import { randomBytes } from 'node:crypto';
import { left, pocket } from '../agent/door.js';
import { BUYINS, CAST, COIN, HOURS, rentFor } from './cast.js';
import { secureRandom } from './cards.js';
import { Minds, tidy } from './mind.js';
import { Night } from './night.js';
import { LONGEST, MOST_LESSONS, Players, Tapes } from './players.js';

/** Dollars set aside before a night, and the most one night may use before it is stopped. */
export const SHARE = 0.03, MOST = 0.08; const WAIT = 90_000, WHISPERS = 2, A_DAY = 12, AT_ONCE = 4, WORDS = 140;
const bad = (m, code = 400) => Object.assign(new Error(m), { http: code }), today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export class Door {
  constructor({ dir, purse, client, limits, memory, rng = secureRandom, wait = WAIT, awake = () => {} }) { Object.assign(this, { purse, client, limits, memory, rng, wait, awake, players: new Players(dir), tapes: new Tapes(dir), on: new Map() }); }
  async money() { const m = await this.purse.read(), { visitors, day } = this.limits(); return Math.max(0, Math.floor((Math.min(visitors - m.door, day - m.day, m.total - m.usd)) / SHARE + 1e-9)); }
  /** What the page needs to draw the bunker. */
  async home(key) {
    const p = await this.players.read(key), board = await this.players.board(), money = await this.money(), { mine, past, id, day, today: n, ...show } = p; return { ...show, rent: rentFor(p.night), next_rent: rentFor(p.night + 1), buyins: BUYINS.filter((b) => b <= p.stash).concat(p.stash > 0 && p.stash < BUYINS[0] ? [p.stash] : []), most_lessons: MOST_LESSONS, longest: LONGEST, open: money, busy: this.on.size >= AT_ONCE, playing: this.on.has(id), tired: day === today() && n >= A_DAY, remembers: mine.filter((m) => m.who === 'mortimer').length,
      board: board.slice(0, 10).map(({ id: who, ...b }) => ({ ...b, me: who === id })), tapes: (await this.tapes.list()).sort((a, b) => b.at.localeCompare(a.at)), names: Object.fromEntries(Object.entries(CAST).map(([k, c]) => [k, c.name])), coin: COIN, hours: HOURS };
  }
  /** Plays a night and sends every event to `emit`. If the page goes away the night plays on, and the page can pick it up again. */
  async play(key, { buyin, ours = false, tape = false }, emit) {
    const p = await this.players.read(key); if (this.on.has(p.id)) return this.follow(p.id, emit); if (p.evicted) throw bad('You were evicted. Start again first'); const chips = Math.round(+buyin); if (!(chips >= 1 && chips <= Math.min(p.stash, BUYINS.at(-1)))) throw bad('You don’t have that many chips');
    if (!ours && p.day === today() && p.today >= A_DAY) throw bad('He needs to sleep. Twelve nights a day is enough', 429); if (this.on.size >= AT_ONCE) throw bad('The casino is full. Try again in a minute', 503); if (!this.client()) throw bad('The agents can’t think here: there is no Claude connector', 503);
    const id = `${p.id.slice(0, 12)}-${p.run}-${p.night}-${randomBytes(3).toString('hex')}`, run = { events: [], ears: new Set([emit]), whispers: WHISPERS, stop: new AbortController(), open: null }; this.on.set(p.id, run); this.awake(true);
    const tell = (e) => { if (run.over) return; run.events.push(e); for (const f of run.ears) f(e); }; let paid = false; const mine = pocket(this.purse, MOST), { visitors, day } = this.limits();
    try {
      if (!ours && !(paid = await this.purse.reserve(SHARE, { door: visitors, day }))) throw bad('Today’s money for new nights is gone. Watch one that was played, or come back after midnight, India time', 429); await this.players.change(key, (q) => { if (q.day !== today()) Object.assign(q, { day: today(), today: 0 }); q.today++; });
      const minds = new Minds({ client: this.client(), purse: mine, perDay: day, signal: run.stop.signal }), night = new Night({ minds, memory: this.memory(), rng: this.rng, emit: tell, buyin: chips, night: p.night, rent: rentFor(p.night), stash: p.stash - chips, lessons: p.lessons, own: p.own, past: structuredClone(p.past), mine: p.mine, bunker: p.id.slice(0, 16), id, gate: (h) => (h ? this.gate(run, tell, h) : null) });
      await night.play(); const report = await night.report().catch(() => null), won = night.who.mortimer.chips, r = await this.players.dawn(key, { buyin: chips, back: won, rent: rentFor(p.night), report, moments: night.moments, past: night.past, ours, summary: { id, choices: minds.asked, on: today() } }); this.memory().file(p.id.slice(0, 16), night.moments); tell({ type: 'end', ...r.night, asks: report?.asks ?? '', evicted: !r.night.paid, choices: minds.asked });
      if (tape && ours) await this.tapes.keep({ id, name: p.name, night: p.night, start: chips, back: won, paid: r.night.paid, tale: r.night.tale, lessons: p.lessons, choices: minds.asked, at: new Date().toISOString(), events: run.events }); return r.night;
    } catch (e) { const known = e.http || ['budget', 'cap'].includes(e.code); if (!known) console.error('Night:', e); run.stop.abort(); tell({ type: 'broke', error: e.http ? e.message : e.code === 'cap' ? e.message : 'The lights went out. Your chips are back in the bunker and nothing was lost.' }); } finally { run.over = true; this.on.delete(p.id); run.open?.(null); this.awake(this.on.size > 0); if (paid) await this.purse.settle(mine.spent - SHARE); }
  }
  follow(id, emit) { const run = this.on.get(id); for (const e of run.events) emit(e); run.ears.add(emit); return new Promise((done) => { const t = setInterval(() => { if (this.on.get(id) !== run) { clearInterval(t); done(); } }, 300); }); }
  leave(id, emit) { this.on.get(id)?.ears.delete(emit); if (!this.on.get(id)?.ears.size) this.on.get(id)?.open?.(null); }
  /** Between hours he waits for you: a whisper, a nod, or silence. If nobody is watching he goes on alone. */
  gate(run, tell, hour) { if (!run.ears.size) return null; tell({ type: 'gate', hour, whispers: run.whispers }); return new Promise((go) => { const t = setTimeout(() => run.open?.(null), this.wait); run.open = (w) => { clearTimeout(t); run.open = null; go(w); }; }); }
  async nod(key, text) { const { id } = await this.players.read(key), run = this.on.get(id); if (!run?.open) return { late: true }; const t = tidy(String(text ?? '').slice(0, WORDS), 40); if (t && run.whispers > 0) { run.whispers--; run.open(t); return { heard: true, whispers: run.whispers }; } run.open(null); return { heard: false, whispers: run.whispers }; }
}
