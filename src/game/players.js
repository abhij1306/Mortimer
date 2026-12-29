// Each player's bunker: the stash, the lessons, and what the agents remember of him. One small file, found only with the random key in the player's own browser.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { START } from './cast.js';

const A = 'Rusty Lonely Damp Radioactive Velvet Sunken Greasy Holy Crooked Humming Forgotten Golden Leaky Haunted Polite Feral'.split(' '), B = 'Pickle Toaster Flamingo Casket Lawnmower Biscuit Trombone Moose Doorbell Piano Lobster Umbrella Cactus Teapot Accordion Pigeon'.split(' ');
export const MOST_LESSONS = 5, LONGEST = 120;
const hash = (key) => createHash('sha256').update(key).digest('hex').slice(0, 40), fresh = (id) => ({ id, name: `${A[parseInt(id.slice(0, 2), 16) % A.length]} ${B[parseInt(id.slice(2, 4), 16) % B.length]} ${parseInt(id.slice(4, 6), 16) % 90 + 10}`, stash: START, night: 1, run: 1, lessons: [], own: [], asks: '', past: {}, mine: [], nights: [], best: 0, evicted: false, day: '', today: 0 });
export class Players {
  constructor(dir) { this.dir = `${dir}/bunkers`; this.boardFile = `${dir}/board.json`; this.lines = new Map(); this.boardLine = Promise.resolve(); }
  path(id) { return `${this.dir}/${id}.json`; }
  async read(key) { if (!/^[0-9a-f]{32}$/.test(key ?? '')) return fresh('0'.repeat(40)); const id = hash(key); try { return { ...fresh(id), ...JSON.parse(await readFile(this.path(id), 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') throw e; return fresh(id); } }
  change(key, f) { const id = hash(key), line = (this.lines.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => { const p = await this.read(key), out = await f(p); await mkdir(this.dir, { recursive: true }); await writeFile(`${this.path(id)}.new`, JSON.stringify(p), { mode: 0o600 }); await rename(`${this.path(id)}.new`, this.path(id)); return out ?? p; }); this.lines.set(id, line); line.catch(() => {}).finally(() => { if (this.lines.get(id) === line) this.lines.delete(id); }); return line; }
  teach(key, text) { const t = String(text ?? '').replace(/\s+/g, ' ').trim(); if (t.length < 3) throw new Error('Teach him something'); if (t.length > LONGEST) throw new Error(`Keep it under ${LONGEST} letters. He has a small head`); return this.change(key, (p) => { if (p.lessons.includes(t)) return; if (p.lessons.length >= MOST_LESSONS) throw new Error(`He can hold ${MOST_LESSONS} lessons. Make him forget one first`); p.lessons.push(t); }); }
  unteach(key, i) { return this.change(key, (p) => { p.lessons.splice(Math.max(0, +i || 0), 1); }); }
  /** Dawn: the chips come home, the rent goes out. The bunker's place on the board counts nights survived in this run. */
  dawn(key, { buyin, back, rent, report, moments, past, summary, ours }) {
    return this.change(key, (p) => { p.stash += back - buyin; const paid = p.stash >= rent, before = p.stash; if (paid) { p.stash -= rent; } else p.evicted = true; if (paid) p.best = Math.max(p.best, p.night); p.past = past; p.mine = [...p.mine, ...moments].slice(-160); p.asks = report?.asks ?? ''; if (report?.learned) p.own = [...p.own.filter((x) => x !== report.learned), report.learned].slice(-4);
      const n = { ...summary, night: p.night, run: p.run, buyin, back, rent, paid, before, after: p.stash, tale: report?.tale ?? '', learned: report?.learned ?? '' }; p.nights = [...p.nights, n].slice(-20); if (paid) p.night++; return { player: p, night: n }; }).then(async (r) => { await this.post({ id: r.player.id, run: r.player.run, name: r.player.name, nights: r.night.paid ? r.night.night : r.night.night - 1, stash: r.night.after, alive: r.night.paid, ours, on: new Date().toISOString().slice(0, 10) }); return r; });
  }
  again(key) { return this.change(key, (p) => { if (!p.evicted) throw new Error('He still has a home'); Object.assign(p, { stash: START, night: 1, run: p.run + 1, evicted: false, asks: '' }); }); }
  board() { return readFile(this.boardFile, 'utf8').then(JSON.parse, () => []); }
  post(row) { return (this.boardLine = this.boardLine.catch(() => {}).then(async () => { const b = (await this.board()).filter((x) => !(x.id === row.id && x.run === row.run)); if (row.nights > 0) b.push(row); b.sort((x, y) => y.nights - x.nights || y.stash - x.stash); await writeFile(`${this.boardFile}.new`, JSON.stringify(b.slice(0, 200))); await rename(`${this.boardFile}.new`, this.boardFile); })); }
}
/** Real nights, kept whole, so anybody can watch one when the day's money for new ones is gone. */
export class Tapes {
  constructor(dir) { this.dir = `${dir}/tapes`; }
  async keep(tape) { await mkdir(this.dir, { recursive: true }); await writeFile(`${this.dir}/${tape.id}.json`, JSON.stringify(tape)); }
  async list() { const out = []; for (const f of (await readdir(this.dir).catch(() => [])).filter((x) => x.endsWith('.json'))) { const { events, ...t } = JSON.parse(await readFile(`${this.dir}/${f}`, 'utf8')); out.push(t); } return out; }
  read(id) { if (!/^[\w-]{1,60}$/.test(id ?? '')) throw new Error('Which night?'); return readFile(`${this.dir}/${id}.json`, 'utf8').then(JSON.parse, () => { throw new Error('That tape is gone'); }); }
}
