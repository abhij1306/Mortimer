// The runs between the doors, as plain numbers: what is solid, what moves, what hurts, and how Mortimer jumps. Nothing in here draws, so a test can play every run by itself.
export const WIDE = 0.34, TALL = 1.62, RUN = 6.6, GRAV = 36, LEAP = 13.2, SECOND = 11.4, SPRING = 20.5, STEP = 1 / 120; const DROP = 7.5;
/** A small builder: a pencil that moves right and leaves things behind. */
class Pencil {
  constructor() { Object.assign(this, { x: -6, y: 0, solids: [], foes: [], chips: [], springs: [], signs: [], marks: [] }); }
  land(w, skin = 'sand', y = this.y) { this.y = y; this.solids.push({ x: this.x, y: y - 9, w, h: 9, skin }); this.x += w; return this; }
  gap(w) { this.x += w; return this; }
  /** Something to stand on, measured from the pencil. `one` lets him jump up through it. */
  slab(dx, y, w, skin = 'crate', more = {}) { this.solids.push({ x: this.x + dx, y: y - (more.h ?? 0.5), w, h: more.h ?? 0.5, skin, one: true, ...more }); return this; }
  block(dx, w, h, skin = 'crate') { this.solids.push({ x: this.x + dx, y: this.y, w, h, skin }); return this; }
  row(dx, y, n = 4, step = 0.9) { for (let i = 0; i < n; i++) this.chips.push({ x: this.x + dx + i * step, y, v: 1 }); return this; }
  arc(dx, y, n = 5, w = 4, h = 1.5) { for (let i = 0; i < n; i++) { const k = i / (n - 1); this.chips.push({ x: this.x + dx + k * w, y: y + Math.sin(k * Math.PI) * h, v: 1 }); } return this; }
  stack(dx, y) { this.chips.push({ x: this.x + dx, y, v: 5 }); return this; }
  die(dx, reach = 4, v = 2.2, y = this.y) { const x = this.x + dx; this.foes.push({ kind: 'die', a: x, b: x + reach, y, v, pips: 1 + (this.foes.length * 5 + 3) % 6, s: 0.95 }); return this; }
  bandit(dx, T = 2.6, at = 0, y = this.y) { this.foes.push({ kind: 'bandit', x: this.x + dx, y, top: 4.2, T, at, w: 1.3, h: 1.7 }); return this; }
  jet(dx, h = 3.4, T = 2.6, at = 0, y = this.y, look = 'steam') { this.foes.push({ kind: 'jet', x: this.x + dx, y, h, T, at, look }); return this; }
  balls(dx, reach = 16, v = 5.5, T = 2.4, y = this.y) { this.foes.push({ kind: 'ball', x: this.x + dx, reach, v, T, y }); return this; }
  spring(dx, y = this.y) { this.springs.push({ x: this.x + dx, y, w: 1.5 }); return this; }
  sign(dx, text, y = 3.4, color = 'gold') { this.signs.push({ x: this.x + dx, y: this.y + y, text, color }); return this; }
  door() { this.end = this.x + 7; return this.land(16); }
}
const P = () => new Pencil(), line = (ax, ay, T, at = 0) => ({ move: { kind: 'line', ax, ay, T, at } }), wheel = (r, T, at) => ({ move: { kind: 'circle', r, T, at } });
/** Seven runs. Each one has its own trick, which the first screens teach without words where they can. */
const RUNS = [
  { name: 'THE LAST BUS STOP', hour: 0, make: () => P().land(17).sign(-13, '▶ RUN', 3.2).row(-8, 0.8, 4).sign(-3.5, 'JUMP', 3.2).block(0, 1.5, 1.3).land(8).row(-5, 0.8, 3).sign(-1.5, 'TWICE IS ALLOWED', 4).gap(3).arc(-3.6, 1.8, 5, 4.2).land(12).block(-5, 1.5, 1.4).block(-3.5, 1.5, 2.6).stack(-2.75, 3.6)
      .land(13).sign(-9, 'LAND ON DICE', 3.6).die(-9, 6, 1.7).row(-4, 0.8, 3).gap(3.4).arc(-3.8, 1.9, 5, 4.2).land(4).slab(1, 2.3, 6.5, 'bus', { h: 2.3, one: false }).land(9).row(-7, 3.1, 5).gap(4).arc(-4, 2.4, 5, 4).land(3).slab(0.5, 2.3, 6.5, 'bus', { h: 2.3, one: false }).land(8).row(-6.5, 3.1, 4).slab(-2, 4.4, 3, 'sign').stack(-0.5, 5.2).land(12).die(-9, 5, 2.2).die(-3, 3, 2).gap(3.4).land(3).gap(3.4).arc(-3.6, 1.8, 4, 3.8).door() },
  { name: 'THE VAULT DISTRICT', hour: 0.14, make: () => P().land(14).row(-7, 0.8, 4).land(10).sign(-8, 'BANDITS SLAM. WAIT.', 5.6, 'pink').bandit(-3, 3, 0).row(-1.5, 0.8, 2).land(12).bandit(-7, 2.8, 0.2).bandit(-2.5, 2.8, 0.55).row(-5.5, 0.8, 3).gap(3.6).arc(-3.8, 2, 5, 4).land(5, 'gold').slab(1, 2, 3, 'gold').slab(5, 3.6, 3, 'gold').row(5.4, 4.3, 3).slab(9.4, 2, 3, 'gold').gap(13).land(9).die(-7, 5, 2.4).stack(-4, 3).land(8).bandit(-5, 2.4, 0.3).bandit(-1.6, 2.4, 0.8).gap(3.8).land(4, 'gold').gap(3.8).arc(-4, 2.2, 5, 4.2).land(13).block(-9, 1.5, 1.4, 'gold').block(-7.5, 1.5, 2.8, 'gold').block(-3, 1.5, 1.4, 'gold').die(-5.9, 2.6, 1.6).stack(-6.75, 3.7).bandit(-0.6, 2.6, 0.1).land(4).door() },
  { name: 'TOASTERIUM', hour: 0.3, make: () => P().land(14).sign(-6, 'TOASTERS THROW', 5.4, 'green').spring(-2).arc(-1.5, 4, 5, 5, 2).land(3).slab(1, 4, 4.5, 'toast').row(1.6, 4.8, 4).gap(9).land(8).slab(-5, 2.2, 2.4, 'toast', { crumble: true }).sign(-4, 'BURNT TOAST CRUMBLES', 4.6, 'green').gap(2).slab(0, 1.4, 2, 'toast', { crumble: true }).slab(3.4, 2.4, 2, 'toast', { crumble: true }).slab(6.8, 1.6, 2, 'toast', { crumble: true }).row(0.4, 2.4, 2, 0.8).row(3.8, 3.4, 2, 0.8).row(7.2, 2.6, 2, 0.8).gap(10.4).land(10).die(-8, 5, 2.4).spring(-1.6).gap(6).land(2.5, 'sand', 3).stack(-1.2, 3.9).slab(1.4, 5, 2.4, 'toast', { ...line(0, 1.4, 3.6) }).slab(6, 5.4, 2.4, 'toast', { ...line(0, 1.4, 3.6, 0.5) }).row(1.9, 7.6, 2).row(6.5, 8, 2).gap(10.5).land(9, 'sand', 0).die(-7, 4, 2.6).jet(-1.5, 3.2, 2.6, 0, 0, 'fire').land(8).jet(-4.5, 3.2, 2.6, 0.5, 0, 'fire').spring(-1.5).arc(-1, 4.4, 5, 5, 2.2).gap(7).door() },
  { name: 'THE PUMP', hour: 0.45, make: () => P().land(13).sign(-7, 'PIPES LEAK', 4.8, 'blue').jet(-3, 3.2, 3, 0).row(-6, 0.8, 2).land(9).jet(-6, 3.2, 2.4, 0.3).jet(-3, 3.2, 2.4, 0.8).row(-5, 0.8, 2).gap(1).slab(0.6, 1, 2.4, 'bucket', { ...line(3, 0, 4) }).arc(1, 2.6, 5, 6).gap(9.4).land(6, 'pipe', 1).die(-5, 3.4, 2).gap(1.5).slab(0, 1.6, 2.2, 'bucket', { ...line(0, 2, 4) }).slab(4, 4, 2.2, 'bucket', { ...line(0, 2, 4, 0.5) }).row(0.5, 5.2, 2).stack(5.1, 7.4).gap(7.8).land(10, 'pipe', 2).jet(-7, 2.8, 2.2, 0, 2).jet(-4, 2.8, 2.2, 0.5, 2).row(-6, 2.8, 2).gap(3.6).land(4, 'pipe', 0).gap(1).slab(0.4, 1, 2.2, 'bucket', { ...line(2.4, 1.2, 4.4) }).slab(7, 1.8, 2.2, 'bucket', { ...line(2.2, -1.2, 4.4, 0.3) }).arc(1, 4, 6, 9, 1).gap(13).land(12, 'sand', 0).bandit(-8, 2.6, 0).jet(-4.6, 3.2, 2.6, 0.4).die(-3.4, 2.6, 1.8).door() },
  { name: 'THE BIG WHEEL', hour: 0.6, make: () => { const p = P().land(14).sign(-8, 'DUCK? NO. JUMP.', 4.8, 'pink').balls(13, 17, 5, 3.2).row(-6, 0.8, 4).land(12).row(-9, 2.8, 4).gap(3.4).land(8).stack(-4, 3); p.gap(2); const c = 6; for (let i = 0; i < 6; i++) p.slab(c - 1.2, 2.8, 2.4, 'cabin', wheel(4.4, 13, i / 6)); p.hub = { x: p.x + c, y: 2.8, r: 4.4 }; p.arc(1.6, 6.8, 6, 9, 1.4).gap(12.6).land(9).die(-7, 5, 2.6).balls(12, 21, 6, 2.6).land(12).block(-8, 1.4, 1.5).row(-6, 0.8, 3).block(-2, 1.4, 1.5).gap(3).slab(0, 1.6, 2.2, 'cabin', line(0, 2.2, 3.4)).slab(4, 3.4, 2.2, 'cabin', line(0, 2.2, 3.4, 0.5)).slab(8, 1.6, 2.2, 'cabin', line(0, 2.2, 3.4)).row(4.4, 6.6, 2).stack(9, 5).gap(12).land(8).bandit(-4.5, 2.3, 0).die(-3, 2.4, 2).gap(3.8).arc(-4, 2.2, 5, 4.2); return p.door(); } },
  { name: 'NEON ALLEY', hour: 0.72, make: () => P().land(13).sign(-7, 'SIGNS FLICKER', 4.6, 'blue').row(-6, 0.8, 4).gap(1.4).slab(0, 1.4, 3, 'neon', { blink: { T: 3.4, on: 0.68, at: 0 } }).slab(4.4, 2.6, 3, 'neon', { blink: { T: 3.4, on: 0.68, at: 0.35 } }).slab(8.8, 1.6, 3, 'neon', { blink: { T: 3.4, on: 0.68, at: 0.7 } }).row(0.6, 2.3, 3).row(5, 3.5, 3).row(9.4, 2.5, 3).gap(13).land(8).die(-6, 4, 2.8).bandit(-0.8, 2.2, 0.4).land(8).spring(-2).gap(4).land(3, 'sand', 3.6).stack(-1.5, 4.5).gap(1).slab(0.6, 4.2, 2.4, 'neon', { blink: { T: 2.8, on: 0.66, at: 0.1 } }).slab(4.4, 3.4, 2.4, 'neon', { blink: { T: 2.8, on: 0.66, at: 0.6 } }).gap(8).land(11, 'sand', 0).jet(-8, 3.2, 2.2, 0, 0, 'fire').jet(-5.6, 3.2, 2.2, 0.33, 0, 'fire').jet(-3.2, 3.2, 2.2, 0.66, 0, 'fire').balls(11, 13, 6.5, 2.4).land(9).gap(1.4).slab(0, 1.8, 2, 'neon', { crumble: true }).slab(3.6, 3, 2, 'neon', { crumble: true }).slab(7.2, 4.2, 2, 'neon', { crumble: true }).row(0.5, 2.7, 2).row(4.1, 3.9, 2).stack(8.2, 5.1).gap(11).land(7).die(-6, 4, 3).door() },
  { name: 'THE PYRAMID', hour: 0.86, make: () => { const p = P().land(13).sign(-7, 'IT IS WATCHING', 4.8, 'pink').jet(-3, 6, 2.6, 0, 0, 'beam').row(-6, 0.8, 2); for (let i = 1; i <= 5; i++) { p.land(4.6, 'step', i * 1.5); if (i % 2) p.jet(-1.6, 6, 2.6, i * 0.23, i * 1.5, 'beam'); else p.row(-3.4, i * 1.5 + 0.8, 3); } p.land(7, 'step', 7.5).die(-6, 4, 3).gap(1.4).slab(0, 8.4, 2.2, 'step', line(3, 0, 3.8)).slab(7, 9.4, 2.2, 'step', line(0, 2, 3.4)).arc(1, 10, 6, 7, 1.2).gap(10.4).land(9, 'step', 10.5).bandit(-6.4, 2.1, 0, 10.5).bandit(-3, 2.1, 0.5, 10.5).stack(-4.7, 11.4).gap(3.4); p.land(4, 'step', 10.5).jet(-2, 6, 2, 0.5, 10.5, 'beam').gap(1).slab(0, 11.4, 2, 'step', { crumble: true }).slab(3.6, 12.6, 2, 'step', { crumble: true }).slab(7.2, 13.8, 2, 'step', { crumble: true }).row(0.5, 12.3, 2).row(4.1, 13.5, 2).gap(10.4).land(12, 'step', 13).die(-10, 4, 3).balls(9, 17, 6.5, 2.4, 13).jet(-2, 6, 2.2, 0, 13, 'beam'); return p.door(); } },
];
export const runs = RUNS.map(({ name, hour }) => ({ name, hour }));
export function build(level) { const { x, y, ...p } = RUNS[level].make(); return { ...p, name: RUNS[level].name, hour: RUNS[level].hour, ground: y, total: p.chips.reduce((a, c) => a + c.v, 0) }; }

const frac = (v) => v - Math.floor(v);
/** Where a moving thing is at time `t`, as a shift from where it was drawn. */
export function shift(s, t) { const m = s.move; if (!m) return [0, 0]; const a = (t / m.T + m.at) * Math.PI * 2; return m.kind === 'circle' ? [Math.cos(a) * m.r, Math.sin(a) * m.r] : [Math.sin(a) * m.ax, Math.sin(a) * m.ay]; }
/** How far a bandit has come down: 1 is hanging, 0 is on the floor. It shakes just before it drops. */
export function hang(f, t) { const k = frac(t / f.T + f.at); return k < 0.5 ? 1 : k < 0.58 ? 1 - ((k - 0.5) / 0.08) ** 2 : k < 0.72 ? 0 : (k - 0.72) / 0.28; }
export const shaking = (f, t) => { const k = frac(t / f.T + f.at); return k > 0.36 && k < 0.5; };
/** A jet hisses first, then blows. */
export function blow(f, t) { const k = frac(t / f.T + f.at); return k < 0.42 ? 0 : k < 0.58 ? 0.1 : 1; }
export const shines = (s, t) => { if (!s.blink) return 1; const k = frac(t / s.blink.T + s.blink.at); return k < s.blink.on ? (k > s.blink.on - 0.16 ? 0.5 : 1) : 0; };
/** The roulette balls in the air right now. */
export function ballsAt(f, t) { const out = [], n = Math.ceil(f.reach / f.v / f.T); for (let i = 0; i <= n; i++) { const age = frac(t / f.T) * f.T + i * f.T, d = age * f.v; if (d < f.reach) out.push({ x: f.x - d, y: f.y + 0.42 + Math.abs(Math.sin(d * 0.62)) * 1.15 }); } return out; }
export const dieAt = (f, t) => { const w = f.b - f.a, k = frac((t * f.v) / (2 * w)) * 2; return { x: k < 1 ? f.b - k * w : f.a + (k - 1) * w, dir: k < 1 ? -1 : 1 }; };

export class Sim {
  constructor(level) { this.map = build(level); this.t = 0; Object.assign(this, { x: -1, y: 0, vx: 0, vy: 0, face: 1, floor: null, air: 0, buffer: 0, jumps: 0, safe: { x: -1, y: 0 }, found: 0, hits: 0, blink: 0, done: false, held: false, idle: 0 }); this.taken = new Set(); this.dead = new Map(); this.broken = new Map(); this.events = []; }
  tell(kind, more = {}) { this.events.push({ kind, x: this.x, y: this.y, ...more }); }
  solid(s, i) { const b = this.broken.get(i); if (b && this.t - b > 0.45 && this.t - b < 3) return false; if (b && this.t - b >= 3) this.broken.delete(i); return shines(s, this.t) > 0; }
  /** One step of `STEP` seconds. `go` is -1, 0 or 1, `jump` is whether the button is down. */
  step(go, jump) {
    if (this.done) return; const { map } = this, before = this.t; this.t += STEP; this.blink = Math.max(0, this.blink - STEP); const press = jump && !this.held; this.held = jump; this.buffer = press ? 0.13 : Math.max(0, this.buffer - STEP); this.air = this.floor == null ? this.air + STEP : 0;
    // what he stands on carries him along
    if (this.floor != null) { const s = map.solids[this.floor], [ax, ay] = shift(s, before), [bx, by] = shift(s, this.t); this.x += bx - ax; this.y += by - ay; }
    const pull = this.floor != null ? 62 : 38, want = go * RUN; this.vx += Math.max(-pull * STEP, Math.min(pull * STEP, want - this.vx)); if (go) this.face = go;
    if (this.buffer > 0 && (this.floor != null || this.air < 0.11) && this.jumps === 0) { this.vy = LEAP; this.jumps = 1; this.buffer = 0; this.floor = null; this.air = 1; this.cut = true; this.tell('jump'); } else if (this.buffer > 0 && this.floor == null && this.air >= 0.11 && this.jumps < 2) { this.vy = SECOND; this.jumps = 2; this.buffer = 0; this.cut = true; this.tell('double'); }
    if (this.cut && !jump && this.vy > 4.5) { this.vy = 4.5; this.cut = false; } if (this.vy <= 0) this.cut = false; this.vy = Math.max(-19, this.vy - GRAV * STEP);
    // sideways, then up and down
    let nx = this.x + this.vx * STEP; map.solids.forEach((s, i) => { if (s.one || !this.solid(s, i)) return; const [dx, dy] = shift(s, this.t), l = s.x + dx, r = l + s.w, b = s.y + dy, top = b + s.h; if (this.y < top - 0.12 && this.y + TALL > b + 0.02 && nx + WIDE > l && nx - WIDE < r) { if (this.x + WIDE <= l + 0.08) { nx = l - WIDE; this.vx = Math.min(0, this.vx); } else if (this.x - WIDE >= r - 0.08) { nx = r + WIDE; this.vx = Math.max(0, this.vx); } } }); this.x = Math.max(-5.4, nx);
    const was = this.floor, y0 = this.y; let ny = this.y + this.vy * STEP; this.floor = null; map.solids.forEach((s, i) => { if (!this.solid(s, i)) return; const [dx, dy] = shift(s, this.t), l = s.x + dx, r = l + s.w, b = s.y + dy, top = b + s.h; if (this.x + WIDE <= l || this.x - WIDE >= r) return; const slack = i === was ? 0.2 : 0.06; if (this.vy <= 0 && y0 >= top - slack && ny <= top) { ny = top; if (this.floor == null) { this.floor = i; } } else if (!s.one && this.vy > 0 && y0 + TALL <= b + 0.05 && ny + TALL > b) { ny = b - TALL; this.vy = 0; } }); this.y = ny;
    if (this.floor != null) { if (was == null && this.vy < -7) this.tell('land'); this.vy = 0; this.jumps = 0; this.air = 0; const s = map.solids[this.floor]; if (!s.move && !s.blink && !s.crumble && this.blink <= 0 && this.x - WIDE > s.x + 0.5 && this.x + WIDE < s.x + s.w - 0.5 && !this.near()) this.safe = { x: this.x, y: this.y }; if (s.crumble && !this.broken.has(this.floor)) { this.broken.set(this.floor, this.t); this.tell('crumble', { i: this.floor }); } }
    for (const [i, s] of map.springs.entries()) if (this.vy <= 0 && Math.abs(this.x - s.x) < s.w / 2 + 0.15 && this.y < s.y + 0.62 && this.y > s.y - 0.1) { this.vy = SPRING; this.floor = null; this.jumps = 1; this.air = 1; this.cut = false; this.tell('spring', { i }); }
    map.chips.forEach((c, i) => { if (!this.taken.has(i) && Math.abs(c.x - this.x) < 0.75 && c.y > this.y - 0.5 && c.y < this.y + TALL + 0.5) { this.taken.add(i); this.found += c.v; this.tell('chip', { i, v: c.v }); } });
    if (this.blink <= 0) this.foes(); if (this.y < this.safe.y - DROP) this.hurt(true); if (this.x > map.end && this.floor != null) { this.done = true; this.tell('door'); }
  }
  near() { return this.map.foes.some((f) => (f.kind === 'die' ? this.x > f.a - 1 && this.x < f.b + 1 && Math.abs(f.y - this.y) < 2 && !this.dead.has(f) : f.kind !== 'ball' && Math.abs(f.x - this.x) < 1.4)); }
  foes() {
    const hit = (x, y, w, h) => Math.abs(this.x - x) < WIDE + w / 2 - 0.08 && this.y < y + h - 0.06 && this.y + TALL > y + 0.06; for (const f of this.map.foes) {
      if (f.kind === 'die') { if (this.dead.has(f)) continue; const { x } = dieAt(f, this.t); if (!hit(x, f.y, f.s, f.s)) continue; if (this.vy < 1 && this.y > f.y + f.s * 0.42) { this.dead.set(f, this.t); this.vy = this.held ? LEAP * 0.98 : 9; this.jumps = 1; this.air = 1; this.floor = null; this.found += f.pips; this.tell('stomp', { f, v: f.pips, at: x }); } else return this.hurt(false); }
      if (f.kind === 'bandit' && hit(f.x, f.y + hang(f, this.t) * f.top, f.w, f.h) && hang(f, this.t) < 0.98) return this.hurt(false);
      if (f.kind === 'jet' && blow(f, this.t) === 1 && hit(f.x, f.y, 0.55, f.h)) return this.hurt(false);
      if (f.kind === 'ball' && ballsAt(f, this.t).some((b) => Math.hypot(b.x - this.x, b.y - clampTo(b.y, this.y + 0.15, this.y + TALL - 0.15)) < 0.52)) return this.hurt(false);
    }
  }
  /** He never dies out here. He drops half of what he picked up, and that hurts enough. */
  hurt(fell) { const lost = Math.ceil(this.found / 2); this.found -= lost; this.hits++; this.blink = 1.6; this.tell('hurt', { lost, fell }); if (fell) Object.assign(this, { x: this.safe.x, y: this.safe.y + 0.05, vx: 0, vy: 0, jumps: 0, floor: null }); else { this.vy = 8; this.vx = -this.face * 6; this.floor = null; this.jumps = 1; } }
}
const clampTo = (v, a, b) => Math.min(b, Math.max(a, v));
