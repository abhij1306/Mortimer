// Inside, seen through his eyes: the poker bus, the coin market, the wheel, and the chapel where the House deals blackjack.
import * as T from '/lib/three.js';
import { at, ball, box, canvas, card, cyl, group, light, lit, mat, mesh, neon, pile, puff, range, reseed, ring, rival, small, spot, tex } from '/city/make.js';

const ease = (t) => 1 - (1 - t) ** 3, V = (x, y, z) => new T.Vector3(x, y, z);
/** His own two hands, held up in front of him. */
function hands() {
  const chrome = mat('#d9dde3', { rough: 0.22, metal: 1, map: tex.metal }), coat = mat('#fff', { map: tex.leopard, rough: 0.9, bump: 1.2 }), g = group();
  for (const sd of [-1, 1]) g.add(at(group(...[0, 1, 2, 3].map((i) => mesh(new T.CapsuleGeometry(0.0135, 0.075, 5, 10), chrome, [sd * 0.012, 0.012 - i * 0.03, 0.012], [0, 0, sd * 1.15])), mesh(new T.CapsuleGeometry(0.015, 0.075, 5, 10), chrome, [sd * -0.012, 0.03, 0.055], [0.25, 0, sd * 0.75]), mesh(box(0.06, 0.12, 0.07, 0.025), chrome, [sd * 0.055, -0.045, 0.045]), mesh(ring(0.019, 0.006, 16), mat('#ffb52e', { metal: 1, rough: 0.25 }), [sd * 0.012, -0.018, 0.012], [0, Math.PI / 2, 0])), [sd * 0.135, 1.06, 0], 0, 1.05), mesh(cyl(0.055, 0.085, 0.42), coat, [sd * 0.235, 0.86, 0.2], [-0.75, 0, sd * 0.42]), mesh(ring(0.055, 0.03, 26), mat('#fff2f8', { rough: 1, bump: 3 }), [sd * 0.19, 0.98, 0.075], [0.8, 0, sd * 0.4]));
  return g;
}
/** The House itself: an eye in a rusted box. */
function house() { const eye = group(mesh(ball(0.36, 32, 24), mat('#f0dcc8', { rough: 0.35, glow: '#ff9a60', power: 0.25 })), mesh(ball(0.2, 24, 18), lit('#ff5a1c', 1.4), [0, 0, 0.21]), mesh(ball(0.095, 18, 14), mat('#120808', { rough: 0.2 }), [0, 0, 0.35])), g = group(mesh(box(1.05, 0.95, 0.5, 0.08), mat('#6a6058', { map: tex.rust, metal: 0.7 }), [0, 1.52, 0]), at(eye, [0, 1.52, 0.16]), mesh(cyl(0.12, 0.3, 1.1), mat('#4a4038', { map: tex.rust, metal: 0.7 }), [0, 0.5, 0])); g.userData.eye = eye; return g; }

/** What every room shares: rusted walls, his head that turns, and things that slide to where they belong. */
class Room {
  constructor(tall, seed, fog) {
    reseed(seed); this.tall = tall; const s = (this.scene = new T.Scene()), wall = mat('#8fae9c', { map: tex.wall, rough: 1, bump: 3, rep: 2 }), iron = (this.iron = mat('#9a948c', { map: tex.rust, metal: 0.8, rough: 0.7, bump: 1.5 })); s.background = new T.Color('#050708'); s.fog = new T.FogExp2(fog, 0.09);
    s.add(mesh(new T.PlaneGeometry(14, 6), wall, [0, 2.4, -3.6]), mesh(new T.PlaneGeometry(9, 6), wall, [-4.2, 2.4, -1], [0, Math.PI / 2, 0]), mesh(new T.PlaneGeometry(9, 6), wall, [4.2, 2.4, -1], [0, -Math.PI / 2, 0]), mesh(new T.PlaneGeometry(14, 9), mat('#4a3a34', { map: tex.rust, rough: 1 }), [0, 0, -1], [-Math.PI / 2, 0, 0])); for (let i = 0; i < 7; i++) s.add(mesh(cyl(0.07, 0.07, 9), iron, [0, 2.5 + i * 0.19, -3.4], [0, 0, Math.PI / 2]));
    this.moves = new Set(); this.gaze = V(0, 1.18, -2); this.want = this.gaze.clone(); this.eye([0, 1.56, 0.68], [0, 1.18, -2], tall ? 74 : 54);
  }
  eye(p, l, fov) { this.cam ??= new T.PerspectiveCamera(fov, 1, 0.05, 60); this.cam.fov = fov; this.cam.position.set(...p); this.from = V(...p); this.rest = V(...l); this.want.copy(this.rest); this.gaze.copy(this.rest); }
  /** Slides a thing in from somewhere. */
  slide(o, from, wait = 0, long = 0.45, up = 0.12) { const to = o.position.clone(); o.position.copy(from); const m = { o, from: from.clone(), to, t: -wait, long, up }; this.moves.add(m); return o; }
  smoke(n, color, z = -1.7) { for (let i = 0; i < n; i++) this.scene.add(puff(color, range(0.8, 2), [range(-2.6, 2.6), range(1.4, 2.4), range(z - 0.5, z + 0.5)], 0.05)); }
  update(dt, now) {
    for (const m of this.moves) { m.t += dt; const k = Math.min(1, Math.max(0, m.t / m.long)), e = ease(k); m.o.position.lerpVectors(m.from, m.to, e); m.o.position.y += Math.sin(Math.PI * e) * m.up; if (k === 1) this.moves.delete(m); }
    this.gaze.lerp(this.want, 1 - Math.exp(-dt * 2.4)); this.cam.position.set(this.from.x + Math.sin(now * 0.5) * 0.02, this.from.y + Math.sin(now * 0.9) * 0.01, this.from.z); this.cam.lookAt(this.gaze);
  }
}

const KIND = (n) => (n.startsWith('House') || n === 'Monolith' ? 'bot' : n.toLowerCase());
export class Poker extends Room {
  constructor(tall) {
    super(tall, 31, '#0a1210'); const s = this.scene, w = tall ? 0.62 : 1; this.eye([0, tall ? 1.7 : 1.62, tall ? 0.78 : 0.74], [0, tall ? 1.1 : 1.34, -2], tall ? 74 : 57);
    s.add(mesh(cyl(1.5, 1.5, 0.05, 64), mat('#d0fff0', { map: tex.felt, rough: 1 }), [0, 0.86, -0.75], [0, 0, 0], [1.35, 1, 0.82]), mesh(ring(1.5, 0.085, 64), mat('#3a1220', { rough: 0.35, map: tex.plaster }), [0, 0.88, -0.75], [Math.PI / 2, 0, 0], [1.35, 0.82, 1]));
    s.add(mesh(new T.ConeGeometry(0.46, 0.26, 36, 1, true), mat('#1c7a4d', { metal: 0.6, rough: 0.4, side: T.DoubleSide }), [0, tall ? 2.72 : 2.5, -1]), mesh(ball(0.085), lit('#ffe0a0', 2), [0, tall ? 2.63 : 2.41, -1]), spot('#ffd9a0', 10, [0, 2.55, -0.9], [0, 0.8, -0.95], 1.15, small ? 1024 : 2048), light('#ff3b2f', 14, 5, [-2.8, 2.2, -2.7]), light('#38ffb0', 11, 6, [2.8, 2.1, -2.6]), light('#ffc890', 4, 4, [0, 1.95, -1.15]), light('#ffd8b0', 1.3, 2, [0, 1.75, 0.5])); this.smoke(small ? 5 : 12, '#ffe2b8');
    s.add(at(neon('NO REFUNDS', { color: '#ff3b2f', size: 0.5, dead: [6] }), [tall ? -0.1 : -2, tall ? 2.62 : 2.42, -3.2])); if (!tall) s.add(at(neon('POKER', { color: '#38ffb0', size: 0.6, power: 0.8 }), [2.35, 2.34, -3.2]));
    this.spots = { 2: [[-1 * w, -2.15, 0.35], [1 * w, -2.15, -0.35]], 3: [[-1.55 * w, -2, 0.6], [0.05, -2.35, 0], [1.6 * w, -2, -0.62]], 4: tall ? [[-1.08, -2.05, 0.5], [-0.4, -2.45, 0.1], [0.4, -2.45, -0.1], [1.08, -2.05, -0.5]] : [[-1.95, -1.75, 0.72], [-0.68, -2.32, 0.2], [0.72, -2.32, -0.2], [2, -1.75, -0.74]] };
    this.body = {}; this.mine = hands(); this.mine.position.set(0, tall ? 0.03 : 0.14, 0.05); this.held = group(); this.mine.add(this.held); this.mine.visible = false; this.things = group(); this.middle = group(); this.rack = group(); s.add(this.mine, this.things, this.middle, this.rack); this.seats = []; this.bets = {}; this.stacks = {}; this.n = 0;
  }
  clear() { this.n = 0; this.things.clear(); this.middle.clear(); this.rack.clear(); this.held.clear(); this.mine.visible = false; this.bets = {}; this.stacks = {}; this.boarded = 0; this.potted = 0; }
  /** Shows one state of the table. `h` is the hand as the server tells it. */
  show(h) {
    if (!h) { if (this.n) this.clear(); return; }
    const n = h.seats.length, them = Array.from({ length: n - 1 }, (_, k) => (h.me + k + 1) % n), names = them.map((i) => h.seats[i].name).join();
    if (names !== this.names) { this.names = names; for (const o of Object.values(this.body)) o.visible = false; this.seats = them.map((i, k) => { const name = h.seats[i].name, [x, z, r] = (this.spots[n - 1] ?? this.spots[4])[k], o = (this.body[name] ??= (() => { const b = rival(KIND(name), { sit: true, hands: [[-0.23, 0.99, 0.5], [0.24, 1, 0.5]], tilt: 0.1 }); this.scene.add(b); return b; })()); at(o, [x, KIND(name) === 'scar' ? 0.05 : 0, z], r, 1.08); o.visible = true; return { name, x, z, o }; }); this.clear(); }
    if (h.n !== this.n) { this.clear(); this.n = h.n; h.seats[h.me].cards?.forEach((c, i) => this.held.add(this.slide(at(card(c, 0.2), i ? [0.075, 1.1, -0.012] : [-0.03, 1.1, -0.02], i ? [-0.32, -0.06, -0.1] : [-0.32, 0.12, 0.13]), V(0.3 * (i ? 1 : -1), 0.95, -0.6), 0.25 + i * 0.18))); this.dealt = true; this.faces = false; }
    this.mine.visible = !!h.seats[h.me].in;
    // the board stands on a brass rail, so he can read it
    const size = this.tall ? 0.2 : 0.235, step = size * 0.76; for (let i = this.boarded || 0; i < h.board.length; i++) this.rack.add(this.slide(at(card(h.board[i], size), [(i - 2) * step, this.tall ? 0.955 : 1.02, this.tall ? -0.86 : -1.28], [this.tall ? -0.78 : -0.5, 0, range(-0.02, 0.02)]), V(0.1, 1.2, -1.9), (i - (this.boarded || 0)) * 0.12)); this.boarded = h.board.length;
    for (const [i, s] of h.seats.entries()) {
      const k = them.indexOf(i), me = k < 0, q = me ? { x: 0.36, z: 0.3 } : this.seats[k], home = V(q.x, 0.95, q.z), mid = (f) => [q.x * (1 - f), 0.888, q.z + (-0.85 - q.z) * f];
      // chips he has, chips he has pushed in
      if (this.stacks[i]?.v !== s.stack) { if (this.stacks[i]) this.things.remove(this.stacks[i].o); const o = at(pile(s.stack), me ? [this.tall ? 0.47 : 0.72, 0.888, -0.22] : (([x, y, z]) => [x + (x > 0.1 ? -0.3 : 0.32) * (this.tall ? 0.62 : 1), y, z])(mid(0.24))); this.things.add(o); this.stacks[i] = { v: s.stack, o }; }
      if (this.bets[i]?.v !== s.bet) { const was = this.bets[i]; if (was) this.things.remove(was.o); if (s.bet) { const o = at(pile(s.bet), me ? [this.tall ? 0.27 : 0.42, 0.888, -0.5] : mid(0.47)); if (s.bet > (was?.v ?? 0)) this.slide(o, home); this.things.add(o); this.bets[i] = { v: s.bet, o }; } else delete this.bets[i]; }
      if (me) continue; const b = (q.cards ??= group()); if (!b.parent) this.scene.add(b); const state = s.in ? (s.cards ? s.cards.join() : 'down') : 'none', key = `${h.n}${state}`; if (q.key === key) continue; q.key = key; b.clear(); if (state === 'none') continue;
      const [x, y, z] = mid(0.27); (s.cards ?? [null, null]).forEach((c, j) => { const o = s.cards ? at(card(c, 0.2), [x + (j - 0.5) * 0.15, y + 0.085, z + 0.08], [-0.6, 0, 0]) : at(card(null, 0.17), [x + (j - 0.5) * 0.1, y + 0.004 + j * 0.003, z], [Math.PI / 2, 0, j * 0.3 - 0.15 + 0]); if (!s.cards) o.rotation.x = Math.PI / 2; this.slide(o, s.cards ? V(x, y, z) : V(0, 1.1, -0.9), s.cards ? 0 : 0.1 * them.indexOf(i)); b.add(o); });
    }
    const pot = Math.max(0, h.pot - h.seats.reduce((a, s) => a + s.bet, 0)), won = h.done ? h.seats.findIndex((s) => s.won) : -1, key = `${pot}:${won}`;
    if (key !== this.potted) { this.potted = key; this.middle.clear(); if (h.pot) { const o = at(pile(won < 0 ? pot : h.pot), [0, 0.888, this.tall ? -1.12 : -1.56]), k = them.indexOf(won); if (won >= 0) { const q = k < 0 ? V(0.2, 0.888, -0.4) : V(this.seats[k].x * 0.72, 0.888, this.seats[k].z * 0.8), from = o.position.clone(); o.position.copy(q); this.slide(o, from, 0.5, 0.8); } this.middle.add(o); } }
    // he looks at whoever has to act, and back at his cards
    const t = h.done ? them.indexOf(won) : them.indexOf(h.turn); this.want.copy(this.rest); if (t >= 0 && this.tall) { this.want.x = this.seats[t].x * 0.5; this.want.y += 0.05; } else if (t >= 0) this.want.x = this.seats[t].x * 0.18; this.turning = t;
  }
  say(name) { const q = this.seats.find((x) => x.name === name); if (q) q.talks = 1.8; }
  /** Where his name hangs: on the chest, so the face stays free. */
  head(name) { const q = this.seats.find((x) => x.name === name); return q && this.names ? V(q.x * 0.97, 1.0, q.z + 0.3) : null; }
  update(dt, now) { this.seats.forEach((q, i) => { const h = q.o.userData.head; if (!h) return; q.talks = Math.max(0, (q.talks ?? 0) - dt); h.rotation.y = Math.sin(now * 0.8 + q.x) * 0.1 - q.x * 0.12; h.rotation.z = Math.sin(now * 1.1 + q.x * 2) * 0.05; h.rotation.x = 0.1 + (this.turning === i ? 0.16 : 0) + (q.talks ? Math.sin(now * 17) * 0.05 : 0); if (h.userData.needle) h.userData.needle.rotation.z = Math.sin(now * 5) * 0.12 + Math.sin(now * 13) * 0.1 + (this.turning === i ? -0.7 : 0.4); }); super.update(dt, now); this.mine.position.x = Math.sin(now * 0.7) * 0.006; }
}

const RING = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26], RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]), SLICE = (Math.PI * 2) / 37;
export class Wheel extends Room {
  constructor(tall) {
    super(tall, 53, '#160a10'); const s = this.scene, brass = mat('#e0a040', { metal: 1, rough: 0.35 }), wood = mat('#4a2214', { map: tex.plaster, rough: 0.35, bump: 0.8 }); this.eye([0, tall ? 1.95 : 1.9, tall ? 0.95 : 0.62], [0, tall ? 0.95 : 1.04, -1.05], tall ? 62 : 50);
    const face = canvas(1024, 1024, (g) => { g.fillStyle = '#1a0d08'; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512); RING.forEach((n, i) => { const a = i * SLICE - Math.PI / 2; g.save(); g.rotate(a); g.fillStyle = n ? (RED.has(n) ? '#b01020' : '#120f14') : '#0f8a4a'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 500, -SLICE / 2, SLICE / 2); g.fill(); g.strokeStyle = '#e0a040'; g.lineWidth = 5; g.beginPath(); g.moveTo(290 * Math.cos(SLICE / 2), 290 * Math.sin(SLICE / 2)); g.lineTo(500 * Math.cos(SLICE / 2), 500 * Math.sin(SLICE / 2)); g.stroke(); g.translate(448, 0); g.rotate(Math.PI / 2); g.fillStyle = '#fff3d8'; g.font = '800 58px Shoulders'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, 2); g.restore(); }); g.fillStyle = '#0006'; g.beginPath(); g.arc(0, 0, 392, 0, 7); g.arc(0, 0, 300, 0, 7, true); g.fill(); g.strokeStyle = '#e0a040'; g.lineWidth = 7; for (const r of [496, 392, 296]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } });
    this.disc = group(mesh(new T.CircleGeometry(0.7, 74), new T.MeshStandardMaterial({ map: face, roughness: 0.45, metalness: 0.15 }), [0, 0, 0], [-Math.PI / 2, 0, 0]), mesh(new T.ConeGeometry(0.4, 0.13, 40), mat('#8a4a24', { map: tex.plaster, rough: 0.3, metal: 0.3 }), [0, 0.065, 0]), mesh(cyl(0.03, 0.05, 0.2), brass, [0, 0.16, 0]), mesh(ball(0.05), brass, [0, 0.27, 0]), ...[0, 1].map((i) => mesh(cyl(0.014, 0.014, 0.42), brass, [0, 0.21, 0], [Math.PI / 2, 0, (i * Math.PI) / 2]))); this.ball = mesh(ball(0.03, 18, 14), mat('#fffaf0', { rough: 0.15, glow: '#fff', power: 0.25 }), [0, 0.04, -0.6]);
    this.bowl = group(this.disc, this.ball, mesh(ring(0.83, 0.055, 74), wood, [0, 0.055, 0], [Math.PI / 2, 0, 0]), mesh(new T.RingGeometry(0.69, 0.84, 74), wood, [0, 0.012, 0], [-Math.PI / 2, 0, 0]), mesh(ring(0.71, 0.01, 74), brass, [0, 0.02, 0], [Math.PI / 2, 0, 0]), ...Array.from({ length: 8 }, (_, i) => mesh(box(0.06, 0.02, 0.02, 0.006), brass, [Math.cos(i * 0.785) * 0.765, 0.03, Math.sin(i * 0.785) * 0.765], [0, -i * 0.785, 0]))); this.bowl.scale.setScalar(tall ? 0.8 : 1); s.add(at(this.bowl, [0, 0.98, -0.95], [0.2, 0, 0], tall ? 0.8 : 1), mesh(cyl(1.1, 0.9, 0.2, 60), wood, [0, 0.83, -0.95], [0.16, 0, 0]), mesh(box(5, 0.1, 2.4, 0.04), mat('#d0fff0', { map: tex.felt, rough: 1 }), [0, 0.74, -0.7]));
    this.boss = house(); s.add(at(this.boss, [0, 0.12, -2.4], 0, 1.1), at(neon('DOUBLE OR NOTHING', { color: '#ff2f97', size: 0.46, power: 1.1 }), [0, tall ? 2.95 : 2.62, -3.1]), spot('#ffe0b0', 14, [0.4, 3.2, -0.2], [0, 0.9, -1], 0.62, small ? 1024 : 2048), light('#ff2f97', 14, 6, [-2.4, 2.2, -2.5]), light('#ffb040', 10, 6, [2.6, 2, -2.2]), light('#ffd8b0', 1.6, 3, [0, 1.9, 0.6])); this.smoke(small ? 4 : 9, '#ff9ac8'); this.angle = 0; this.rolling = null; this.stuck = 0;
  }
  /** Rolls the ball until it lies on `n`. */
  roll(n, long = 4.2) { return new Promise((done) => { const end = this.angle - Math.PI * 2 * (1.2 + (Math.random() * 0.6)), goal = -RING.indexOf(n) * SLICE + end; this.rolling = { t: 0, began: performance.now(), long, from: this.angle, end, ball: goal + Math.PI * 2 * 5 + 0, goal, done }; }); }
  update(dt, now) {
    const r = this.rolling; if (r) { r.t = Math.min(1, (performance.now() - r.began) / 1000 / r.long); const e = 1 - (1 - r.t) ** 2.2; this.angle = r.from + (r.end - r.from) * e; const a = r.ball + (r.goal - r.ball) * (1 - (1 - r.t) ** 2.6), fall = Math.min(1, Math.max(0, (r.t - 0.55) / 0.33)), hop = r.t > 0.6 && r.t < 0.97 ? Math.abs(Math.sin(r.t * 46)) * 0.07 * (0.97 - r.t) * 2.6 : 0; this.lay(a, 0.755 - 0.28 * fall, 0.045 + hop); if (r.t === 1) { this.stuck = r.goal - this.angle; this.rolling = null; r.done(); } } else { this.angle -= dt * 0.12; this.lay(this.stuck + this.angle, 0.475, 0.035); }
    this.disc.rotation.y = this.angle; this.boss.userData.eye.rotation.set(0.35 + Math.sin(now * 0.7) * 0.05, Math.sin(now * 0.5) * 0.18, 0); super.update(dt, now);
  }
  lay(a, r, y) { this.ball.position.set(-Math.sin(a) * r, y, -Math.cos(a) * r); }
}
export class Jack extends Room {
  constructor(tall) {
    super(tall, 61, '#160a0c'); const s = this.scene; this.eye([0, tall ? 1.72 : 1.7, tall ? 0.72 : 0.62], [0, tall ? 1.12 : 1.16, -1.7], tall ? 62 : 52);
    s.add(mesh(cyl(1.75, 1.75, 0.06, 64), mat('#ffb0b8', { map: tex.felt, rough: 1 }), [0, 0.85, -0.35], [0, 0, 0], [1.2, 1, 0.85]), mesh(ring(1.75, 0.08, 64), mat('#5a1828', { rough: 0.35, map: tex.plaster }), [0, 0.88, -0.35], [Math.PI / 2, 0, 0], [1.2, 0.85, 1])); this.boss = house(); s.add(at(this.boss, [0, tall ? 0.02 : 0.1, -2.15], 0, 1.05));
    s.add(at(neon('21', { color: '#ff2f97', size: 0.85, power: 1.1 }), [tall ? -0.85 : -2, 2.45, -3.1]), at(neon('TILL DEBT', { color: '#ffd257', size: 0.42, power: 0.9 }), [tall ? 0.72 : 2.1, 2.5, -3.1])); for (const x of [-1, 1]) for (let i = 0; i < 4; i++) { const h = 0.16 + ((i * 7) % 4) * 0.05; s.add(mesh(cyl(0.035, 0.04, h), mat('#efe2c8', { rough: 0.7 }), [x * (1.15 + i * 0.17), 0.88 + h / 2, -1.45 + i * 0.22]), mesh(new T.ConeGeometry(0.014, 0.06, 8), lit('#ffb040', 3), [x * (1.15 + i * 0.17), 0.92 + h, -1.45 + i * 0.22])); }
    s.add(mesh(box(0.34, 0.2, 0.42, 0.04), mat('#17131c', { rough: 0.4 }), [tall ? 0.75 : 1.02, 0.97, -1.25], [0, -0.5, 0]), spot('#ffd9b0', 11, [0, 2.9, -0.5], [0, 0.8, -0.9], 1, small ? 1024 : 2048), light('#ff2f6a', 14, 6, [-2.6, 2.2, -2.4]), light('#ffb040', 12, 6, [2.6, 2.1, -2.4]), light('#ffd8b0', 1.6, 2.5, [0, 1.8, 0.5])); this.smoke(small ? 4 : 9, '#ffb0a0'); this.rows = { him: group(), me: group() }; this.bet = group(); s.add(this.rows.him, this.rows.me, this.bet); this.key = {};
  }
  show(j) {
    if (!j) { for (const r of Object.values(this.rows)) r.clear(); this.bet.clear(); this.key = {}; return; } const again = this.key.id !== j.id; if (again) { this.key = { id: j.id, him: [], me: [] }; for (const r of Object.values(this.rows)) r.clear(); }
    const shoe = V(this.tall ? 0.7 : 0.95, 1.05, -1.2), row = (who, list, size, y, z, tilt) => { const g = this.rows[who], old = this.key[who]; if (JSON.stringify(old) === JSON.stringify(list)) return; const step = Math.min(size * 0.77, (this.tall ? 0.86 : 1.5) / list.length); g.clear(); list.forEach((c, i) => { const o = at(card(c, size), [(i - (list.length - 1) / 2) * step, y + i * 0.002, z + i * 0.003], [tilt, 0, range(-0.02, 0.02)]); if (i >= old.length || old[i] !== c) this.slide(o, old[i] === null ? o.position.clone().add(V(0, 0.05, 0)) : shoe, old.length ? 0 : (i * 2 + (who === 'him')) * 0.16); if (c === null) o.rotation.y = Math.PI; if (c === null) o.rotation.x = -tilt; g.add(o); }); this.key[who] = [...list]; };
    row('him', j.him, this.tall ? 0.24 : 0.27, 0.98, this.tall ? -1.2 : -1.32, -0.62); row('me', j.me, this.tall ? 0.25 : 0.28, 0.98, this.tall ? -0.52 : -0.78, -0.8); const paid = j.done ? Math.max(0, j.bet + j.gain) : j.bet; if (this.key.bet !== paid) { this.key.bet = paid; this.bet.clear(); if (paid) this.bet.add(this.slide(at(pile(paid), [this.tall ? -0.36 : -0.62, 0.885, -0.78]), j.done ? V(0, 1, -2) : V(-0.4, 0.95, 0.3))); }
  }
  update(dt, now) { this.boss.userData.eye.rotation.set(0.42 + Math.sin(now * 0.6) * 0.06, Math.sin(now * 0.45) * 0.16, 0); super.update(dt, now); }
}
export class Market extends Room {
  constructor(tall) {
    super(tall, 71, '#0a1408'); const s = this.scene; this.eye([0, 1.6, tall ? 0.95 : 0.72], [0, tall ? 1.52 : 1.7, -2], tall ? 66 : 50); const c = (this.c = document.createElement('canvas')); c.width = tall ? 760 : 1200; c.height = tall ? 640 : 640; this.map = new T.CanvasTexture(c); this.map.colorSpace = T.SRGBColorSpace; const w = tall ? 1.5 : 2.55, h = (w * c.height) / c.width, y = tall ? 1.72 : 1.72;
    s.add(mesh(box(w + 0.28, h + 0.26, 0.5, 0.09), mat('#5a5a50', { map: tex.metal, metal: 0.6, rough: 0.6 }), [0, y, -1.88]), mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: this.map, color: new T.Color(1.12, 1.12, 1.12) }), [0, y, -1.62]));
    for (const x of [-1, 1]) for (let i = 0; i < 6; i++) s.add(mesh(cyl(0.03, 0.03, 3.4, 10), lit('#ff5a1c', 1.5 - i * 0.12), [x * (tall ? 1.32 : 2.05) + x * i * 0.12, 1.7, -2.4 + i * 0.32])); // still a toaster, and still hot
    this.tapes = [-1, 1].map((x) => { const t = document.createElement('canvas'); t.width = 420; t.height = 300; const m = new T.CanvasTexture(t); m.colorSpace = T.SRGBColorSpace; s.add(at(group(mesh(box(0.86, 0.66, 0.4, 0.07), mat('#4a463c', { map: tex.rust, metal: 0.6 })), mesh(new T.PlaneGeometry(0.74, 0.53), new T.MeshBasicMaterial({ map: m }), [0, 0, 0.21])), [x * 1.95, 1.32, -1.1], x * -0.75)); return { t, m }; }); if (tall) this.tapes.forEach((_, i) => (s.children.at(-1 - i).visible = false));
    s.add(mesh(box(4.4, 0.1, 0.9, 0.03), mat('#4a3a30', { map: tex.rust, metal: 0.5 }), [0, 0.94, -0.75])); this.levers = [['#8dff3a', -1], ['#ff5a4a', 1]].map(([color, x]) => { const l = group(mesh(cyl(0.018, 0.022, 0.32), mat('#d9dde3', { metal: 1, rough: 0.25 }), [0, 0.16, 0]), mesh(ball(0.055), lit(color, 1.2), [0, 0.34, 0])); s.add(mesh(box(0.2, 0.07, 0.3, 0.02), mat('#17131c'), [x * (tall ? 0.33 : 0.52), 1.01, -0.62]), at(l, [x * (tall ? 0.33 : 0.52), 1.02, -0.62])); return l; });
    this.crowd = [['vulture', -1], ['geiger', 1]].slice(0, tall ? 0 : 2); this.heads = this.crowd.map(([k, x]) => { const o = rival(k, { hands: [[-0.26, 1.1, 0.4], [0.26, 1.1, 0.4]] }); s.add(at(o, [x * 2.75, 0, -2.2], x * -0.7)); return o; });
    s.add(spot('#d8ffb0', 7, [0, 3, 0], [0, 1, -1.2], 0.9, 1024), light('#8dff3a', 9, 5, [0, 1.7, -0.9]), light('#ff6a1c', 16, 6, [-2.2, 1.9, -1.7]), light('#ff6a1c', 16, 6, [2.2, 1.9, -1.7])); this.smoke(small ? 4 : 8, '#ffc080'); this.lean = 0;
  }
  /** Draws the price on the big screen. */
  show(m, was) {
    const key = JSON.stringify([m.price.at(-1), m.price.length, m.pos, m.next]); if (key === this.key) return; this.key = key; const g = this.c.getContext('2d'), W = this.c.width, H = this.c.height, p = m.price, pos = m.pos, now = p.at(-1), all = pos ? [...p, pos.entry] : p, lo = Math.min(...all) * 0.997, hi = Math.max(...all) * 1.003, top = 170, x = (i) => 20 + (i / 119) * (W - 170), y = (q) => top + (1 - (q - lo) / (hi - lo || 1)) * (H - top - 30), up = now >= was, ink = up ? '#8dff3a' : '#ff5a4a', off = 120 - p.length; this.lean = pos ? pos.side : 0;
    g.fillStyle = '#041008'; g.fillRect(0, 0, W, H); g.strokeStyle = '#0f3a1c'; g.lineWidth = 1.5; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, top + (i * (H - top)) / 8); g.lineTo(W, top + (i * (H - top)) / 8); g.stroke(); } for (let i = 0; i <= 12; i++) { g.beginPath(); g.moveTo((i * W) / 12, top); g.lineTo((i * W) / 12, H); g.stroke(); }
    g.textAlign = 'left'; g.fillStyle = ink; g.font = '800 150px Shoulders'; g.fillText(now.toFixed(2), 26, 140); g.textAlign = 'right'; g.font = '800 54px Shoulders'; g.fillText(`${up ? '+' : '−'}${Math.abs((now / was - 1) * 100).toFixed(1)}%`, W - 26, 74); g.fillStyle = '#7fae86'; g.font = '30px Martian'; g.fillText('30 seconds', W - 26, 124);
    if (pos) { const e = y(pos.entry); g.fillStyle = pos.gain >= 0 ? '#8dff3a22' : '#ff5a4a2a'; g.fillRect(0, Math.min(e, y(now)), W, Math.abs(e - y(now))); g.setLineDash([14, 12]); g.strokeStyle = '#ffe3bf'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, e); g.lineTo(W, e); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffe3bf'; g.font = '26px Martian'; g.textAlign = 'left'; g.fillText(`you, ${pos.side > 0 ? 'up' : 'down'}`, 16, e + (e > H - 60 ? -14 : 34)); }
    g.strokeStyle = ink; g.lineWidth = 7; g.lineJoin = 'round'; g.shadowColor = ink; g.shadowBlur = 22; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(x(i + off), y(q)) : g.moveTo(x(i + off), y(q)))); g.stroke(); if (m.next) { g.strokeStyle = '#b39bff'; g.shadowColor = '#b39bff'; g.setLineDash([10, 10]); g.beginPath(); g.moveTo(x(119), y(now)); m.next.forEach((q, i) => g.lineTo(x(119) + (i + 1) * 42, Math.max(150, Math.min(H - 8, y(q))))); g.stroke(); g.setLineDash([]); g.shadowColor = ink; } g.beginPath(); g.arc(x(119), y(now), 11, 0, 7); g.fillStyle = '#fff'; g.fill(); g.shadowBlur = 0; this.map.needsUpdate = true;
    this.tapes.forEach(({ t, m: map }, k) => { const c = t.getContext('2d'); c.fillStyle = '#041008'; c.fillRect(0, 0, 420, 300); c.fillStyle = k ? '#ff5a4a' : '#8dff3a'; c.font = '26px Martian'; const from = p.length - 8; for (let i = 0; i < 8; i++) { const q = p[Math.max(1, from + i)], w = p[Math.max(0, from + i - 1)]; if (q === undefined) continue; c.fillStyle = q >= w ? '#8dff3a' : '#ff5a4a'; c.fillText(`${q >= w ? 'BUY ' : 'SELL'}  ${q.toFixed(2)}`, 24, 44 + i * 33); } map.needsUpdate = true; });
  }
  update(dt, now) { this.levers.forEach((l, i) => { const want = this.lean === (i ? -1 : 1) ? 0.75 : -0.35; l.rotation.x += (want - l.rotation.x) * Math.min(1, dt * 9); }); this.heads.forEach((o, i) => { o.userData.head.rotation.y = Math.sin(now * 0.9 + i * 2) * 0.25; }); super.update(dt, now); }
}
/** The blind auction: a lot under glass, three who want it too, and the eye that holds the hammer. */
const WHO = { Begum: 'leech', Clerk: 'geiger', Colonel: 'scar' };
function goods(name) {
  const brass = mat('#e0a040', { metal: 1, rough: 0.3 }), dark = mat('#17131c', { rough: 0.35 }), bone = mat('#efe6d8', { map: tex.plaster, rough: 0.8 }), has = (...w) => w.some((x) => name.toLowerCase().includes(x));
  if (has('window')) return group(...[-1, 1].flatMap((s) => [mesh(box(0.03, 0.36, 0.03), bone, [s * 0.14, 0.18, 0]), mesh(box(0.31, 0.03, 0.03), bone, [0, 0.18 + s * 0.165, 0])]), mesh(new T.PlaneGeometry(0.26, 0.32), lit('#9fd8ff', 1.1), [0, 0.18, -0.005]), mesh(box(0.012, 0.32, 0.02), bone, [0, 0.18, 0]));
  if (has('phone')) return group(mesh(box(0.15, 0.3, 0.02, 0.012), dark, [0, 0.17, 0], [-0.12, 0, 0]), mesh(new T.PlaneGeometry(0.13, 0.26), lit('#4dffb0', 1.3), [0, 0.171, 0.012], [-0.12, 0, 0]));
  if (has('tree')) return group(mesh(cyl(0.09, 0.07, 0.11), mat('#8a3a1c', { rough: 0.8 }), [0, 0.055, 0]), mesh(cyl(0.012, 0.018, 0.2), mat('#4a3018'), [0, 0.2, 0]), ...Array.from({ length: 12 }, (_, i) => mesh(ball(0.05, 10, 8), mat(i % 4 ? '#2f6a2c' : '#ffb02a', { rough: 0.6 }), [Math.sin(i * 2.4) * 0.09, 0.3 + (i % 5) * 0.028, Math.cos(i * 2.4) * 0.09], [0, 0, 0], i % 4 ? 1 : 0.55)));
  if (has('votes', 'queue', 'adverts')) return group(mesh(box(0.28, 0.24, 0.2, 0.015), bone, [0, 0.12, 0]), mesh(box(0.13, 0.012, 0.03, 0.004), dark, [0, 0.243, 0]), mesh(box(0.1, 0.16, 0.004, 0.002), lit('#ffe9c0', 0.9), [0, 0.3, 0], [0.15, 0, 0.1]));
  if (has('wedding', 'mood', 'seat')) return group(mesh(ring(0.09, 0.022, 48), brass, [-0.05, 0.13, 0], [0, 0.5, 0]), mesh(ring(0.09, 0.022, 48), brass, [0.07, 0.13, 0.02], [0, -0.5, 0]), mesh(box(0.34, 0.03, 0.2, 0.01), mat('#7a1230', { rough: 0.95 }), [0, 0.012, 0]));
  return group(mesh(ring(0.065, 0.02, 40), brass, [0, 0.3, 0]), mesh(cyl(0.017, 0.017, 0.22), brass, [0, 0.13, 0]), mesh(box(0.07, 0.03, 0.02, 0.004), brass, [0.045, 0.045, 0]), mesh(box(0.05, 0.03, 0.02, 0.004), brass, [0.035, 0.1, 0]));
}
export class Auction extends Room {
  constructor(tall) {
    super(tall, 83, '#0d0a18'); const s = this.scene, brass = mat('#e0a040', { metal: 1, rough: 0.35 }), velvet = mat('#3a1450', { map: tex.plaster, rough: 0.95 }); this.eye([0, tall ? 1.72 : 1.66, tall ? 1.15 : 0.95], [0, tall ? 1.14 : 1.32, -1.9], tall ? 70 : 52);
    this.boss = house(); s.add(at(this.boss, [0, tall ? 0.95 : 0.72, -3], 0, tall ? 0.9 : 0.95), mesh(box(1.7, tall ? 1.35 : 1.05, 0.7, 0.05), mat('#5a2a18', { map: tex.plaster, rough: 0.4 }), [0, tall ? 0.6 : 0.5, -2.85]));
    for (const x of [-1, 1]) for (let i = 0; i < 5; i++) s.add(mesh(cyl(0.02, 0.02, 3.2, 8), lit('#8f5bff', 1.5 - i * 0.2), [x * ((tall ? 1.05 : 1.75) + i * 0.16), 1.7, -3.3 + i * 0.05]));
    s.add(mesh(cyl(0.3, 0.34, 0.9, 40), velvet, [0, 0.45, -1.15]), mesh(ring(0.31, 0.02, 48), brass, [0, 0.9, -1.15], [Math.PI / 2, 0, 0]), mesh(cyl(0.27, 0.27, 0.5, 40, true), new T.MeshPhysicalMaterial({ color: '#cfe2ff', roughness: 0.05, transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false }), [0, 1.16, -1.15]), mesh(ring(0.27, 0.008, 48), brass, [0, 1.41, -1.15], [Math.PI / 2, 0, 0]));
    this.lot = at(group(), [0, 0.92, -1.15]); s.add(this.lot, spot('#fff0d8', 16, [0, 3.2, -0.5], [0, 1, -1.15], 0.3, small ? 1024 : 2048), spot('#d8b8ff', 7, [0, 3, 0.6], [0, 0.9, -1.9], 1.05, 1024), light('#a070ff', 12, 6, [-2.6, 2.3, -2.4]), light('#ffb040', 11, 6, [2.6, 2, -2.2]), light('#ffd8b0', 1.4, 3, [0, 1.8, 0.8]));
    this.who = Object.entries(WHO).map(([name, kind], i) => { const [x, z, r] = (tall ? [[-0.86, -1.9, 0.45], [0.5, -2.5, -0.1], [1.02, -1.75, -0.5]] : [[-1.6, -1.85, 0.6], [1.22, -2.15, -0.35], [2.12, -1.72, -0.75]])[i], o = at(rival(kind, { hands: [[-0.23, 0.99, 0.34], [0.26, 1.12, 0.36]] }), [x, tall ? -0.12 : -0.08, z], r, 1), note = mesh(box(0.2, 0.13, 0.008, 0.003), mat('#f4ead2', { rough: 0.9 }), [0.24, 1.2, 0.44], [-0.35, 0, 0.08]), seal = mesh(cyl(0.026, 0.026, 0.012, 18), lit('#ff3b5f', 1.1), [0.24, 1.2, 0.452], [Math.PI / 2 - 0.35, 0, 0]); o.add(note, seal); s.add(o); return { name, o, x, z, note, seal }; });
    this.smoke(small ? 4 : 9, '#c8a8ff'); this.n = 0; this.turn = 0; this.look = -1; this.bang = 0;
  }
  show(l) {
    if (l.n !== this.n) { this.n = l.n; this.lot.clear(); this.lot.add(goods(l.name)); this.up = 0; this.sold = false; } for (const [i, p] of l.them.entries()) { const w = this.who[i]; w.note.visible = w.seal.visible = p.ready; }
    if (l.done && !this.sold) { this.sold = true; this.bang = 1; this.look = this.who.findIndex((w) => w.name === l.won); this.want.copy(this.rest); if (this.look >= 0) this.want.x = this.who[this.look].x * (this.tall ? 0.4 : 0.22); } else if (!l.done) { this.look = -1; this.want.copy(this.rest); }
  }
  say(name) { const w = this.who.find((x) => x.name === name); if (w) w.talks = 1.8; }
  head(name) { const w = this.who.find((x) => x.name === name); return w ? V(w.x * 0.97, this.tall ? 0.98 : 1.02, w.z + 0.35) : null; }
  update(dt, now) {
    this.turn += dt * 0.5; this.up = Math.min(1, (this.up ?? 1) + dt * 1.3); this.lot.rotation.y = Math.sin(this.turn) * 0.7; this.lot.position.y = 0.92 - (1 - ease(this.up)) * 0.4; this.bang = Math.max(0, this.bang - dt * 1.6); this.boss.userData.eye.rotation.set(0.42 + this.bang * 0.5 * Math.abs(Math.sin(this.bang * 9)), this.look >= 0 ? Math.sign(this.who[this.look].x) * 0.5 : Math.sin(now * 0.45) * 0.3, 0);
    this.who.forEach((w, i) => { const h = w.o.userData.head; w.talks = Math.max(0, (w.talks ?? 0) - dt); h.rotation.y = Math.sin(now * 0.8 + i * 2) * 0.16 + (this.look === i ? 0.25 : 0); h.rotation.x = 0.06 + (w.talks ? Math.sin(now * 17) * 0.05 : 0); if (h.userData.needle) h.userData.needle.rotation.z = Math.sin(now * 5) * 0.12 + 0.2; }); super.update(dt, now);
  }
}
