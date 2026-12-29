import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Sim, runs, build } from '../public/game/track.js';
const copy = (s) => { const c = Object.create(Sim.prototype); Object.assign(c, s); c.safe = { ...s.safe }; c.taken = new Set(s.taken); c.dead = new Map(s.dead); c.broken = new Map(s.broken); c.events = []; return c; };
const score = (s) => s.x + (s.floor != null ? 3 : 0) + Math.min(0, s.vy) * 0.2;
/** Plays a run by looking ahead: it tries short plans, keeps the few that got furthest without a scratch, and goes on from there. */
function play(level, keep = 40) {
  let beam = [new Sim(level)], best = -9; for (let n = 0; n < 600; n++) {
    const next = []; for (const s of beam) for (const go of [1, 0, -1]) for (const jump of [false, true]) { const c = copy(s); for (let i = 0; i < 12 && !c.done; i++) c.step(go, jump); if (c.hits > s.hits) continue; if (c.done) return c; next.push(c); }
    if (!next.length) return { stuck: best }; const seen = new Set(); beam = next.sort((a, b) => score(b) - score(a)).filter((c) => { const k = `${Math.round(c.x * 1.5)}:${Math.round(c.y)}:${Math.round(c.vy / 6)}:${c.jumps}:${c.held}`; return !seen.has(k) && seen.add(k); }).slice(0, keep); best = Math.max(best, beam[0].x);
  } return { stuck: best };
}
for (const [i, r] of runs.entries()) test(`run ${i + 1}, ${r.name}, can be finished without a scratch`, () => { const m = build(i), s = play(i), end = s.done ? s : play(i, 200); console.log(i + 1, r.name, 'length', m.end.toFixed(0), 'chips', m.total, end.done ? `clean in ${end.t.toFixed(1)}s` : `stuck at ${end.stuck.toFixed(1)}`); assert.ok(end.done, `stuck at ${end.stuck}`); assert.ok(m.total <= 60); });
test('standing still is safe at the start, and falling never ends the run', () => { for (let i = 0; i < runs.length; i++) { const s = new Sim(i); for (let k = 0; k < 1200; k++) s.step(0, false); assert.equal(s.hits, 0, `run ${i + 1}`); for (let k = 0; k < 6000 && !s.done; k++) s.step(1, false); assert.ok(s.y > s.safe.y - 8); } });
