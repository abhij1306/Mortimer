// The street: one long picture of a drowned city in layers, and a man with a suitcase who runs through it. Everything here is metres until the last moment.
import { sfx } from '/city/sound.js'
import { fight, MAN } from '/city/fight.js'

const W0 = -16, W1 = 162, Z0 = -1, Z1 = 17, RUN = 6.8, JUMP = 10.2, FALL = 25, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3, hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src })

/** Each city keeps its own light: the sky from top to bottom, the haze between the layers, and what lies under the street. */
const AIR = {
  mumbai: { art: '', night: ['#060a10', '#141d29', '#33303a'], haze: ['#222a37', '#1c2532'], rain: 1, below: 'sea' },
  delhi: { art: 'd', night: ['#0c0906', '#2a1d12', '#6b4526'], haze: ['#4a3420', '#38281a'], rain: 0, below: 'smog' },
}
export async function street(canvas, city = 'mumbai', onload = () => {}) {
  const air = AIR[city]
  const lv = await (await fetch(`/city/${city}.json`)).json(), names = { street: 8, front: 4, mid: 4, far: 2 }, pics = {}, list = [...Object.entries(names).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => [k, i, `${air.art}${k}${i}`])), ...['mono', 'man', 'thug', 'guard', 'rival', 'broker', 'coin', 'shard', 'drone', 'crate', 'power', 'box'].map((k) => [k, null, k])]; let got = 0
  await Promise.all(list.map(async ([k, i, f]) => { const p = await picture(`/city/img/${f}.webp?3`); if (i == null) pics[k] = p; else (pics[k] ??= [])[i] = p; onload(++got / list.length) }))
  const g = canvas.getContext('2d', { alpha: false }), all = [...lv.ground.map(([a, b, z, k]) => ({ a, b, z, k, thin: k === 'awning' || k === 'scaffold' })), ...lv.sky.map(([a, b]) => ({ a, b, z: lv.deck, k: 'deck', thin: true }))]
  let w = 0, h = 0, k = 60, dpr = 1, base = 0, tall = false
  function fit() { w = innerWidth; h = innerHeight; tall = h > w * 1.05; dpr = Math.min(devicePixelRatio || 1, tall ? 2 : 1.5); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); k = tall ? w / 8.8 : h / (h < 480 ? 8.8 : 9.5); base = h - (tall ? Math.max(6.2 * k, 250) : (h < 480 ? 1.8 : 2.15) * k) } // `base` is where z = 0 lies on the screen
  addEventListener('resize', fit); fit()

  // ---- what lies on the street
  const coins = [], shards = lv.kala.map(([x, z], i) => ({ x, z, i: 500 + i })), put = (x, z, deck = false) => coins.push({ x, z, i: coins.length, deck })
  const row = (x, z, n, d) => { for (let i = 0; i < n; i++) put(x + i * 0.95, z, d) }, arc = (a, b, z, n = 5) => { for (let i = 0; i < n; i++) { const t = i / (n - 1); put(a + (b - a) * t, z + 1.35 * Math.sin(t * Math.PI)) } }
  if (lv.coins) for (const [how, ...q] of lv.coins) (how === 'arc' ? arc : row)(...q)
  else { arc(15.3, 17.9, 1.7); row(18.7, 1.8, 2); arc(21.2, 23.8, 2.0); row(24.6, 2.5, 2); row(26.7, 4.4, 3); row(30.2, 2.5, 1); arc(31.2, 33.6, 2.2); arc(36.4, 39, 1.8); row(42.5, 1.4, 4)
  arc(63.8, 66.4, 1.9); row(67.4, 2.6, 3); arc(70.4, 72.8, 3.2, 4); arc(75.2, 77.4, 3.0, 4); row(78.2, 2.2, 3); row(81.4, 2.2, 3); arc(85.4, 88, 2.1); arc(90.6, 93, 1.7, 5); row(95.2, 1.4, 4)
  arc(117.8, 120.4, 1.8); row(121.2, 1.7, 2); arc(127.2, 129.6, 2.3); arc(132.2, 134.6, 2.2); row(136.4, 1.4, 4)
    row(5.4, 1.4, 4); row(48.6, 1.4, 3); row(58.2, 1.4, 3); row(105.2, 1.4, 3); row(111.6, 1.4, 3); row(142.4, 1.4, 3) }
  for (const [a, b] of lv.sky) for (let x = a + 1.6; x < b - 1; x += b - a > 30 ? 1.72 : 1.9) put(x, lv.deck + 0.9 + (Math.floor((x - a) / 7) % 2 ? 0.55 : 0), true)
  for (const c of coins) { c.span = lv.lifts.findIndex(([x], i) => i % 2 === 0 && c.x > x && c.x < lv.lifts[i + 1][0]) / 2; c.v = c.deck || c.span < 0 ? 5 : 4 }
  const gone = new Set(), crossing = []

  const me = { x: lv.home, z: 0.5, vx: 0, vz: 0, on: true, face: 1, step: 0, coyote: 0, want: 0, hurt: 0, safe: [lv.home, 0.5], lift: null, hid: false, roll: 0, tired: 0, duck: false, swing: 0, shot: 0, cool: 0, tilt: 0 }, keys = {}, bits = []
  const st = { me, lv, gone, held: true, risen: 0, sink: 0, heat: 0, greed: 0, rich: false, bounty: false, dark: null, ammo: 0, rival: null, on: {}, tall: () => tall, get near() { return near() },
    fit, press(key, on) { if (on && key === 'jump' && !keys.jump) me.want = 0.13; if (on && key === 'roll') roll(); if (on && key === 'hit') war.attack(); keys[key] = on }, let() { for (const q in keys) keys[q] = false },
    place(x, z) { me.x = x; me.z = z + 0.02; me.vx = me.vz = 0; me.safe = [x, z]; cam = aim() }, reset(night = 1) { gone.clear(); crossing.length = 0; war.reset(night); me.hurt = me.roll = me.swing = 0; me.lift = null },
    up(i) { const [x] = lv.lifts[i]; me.lift = { x, t: 0, way: x < (lv.sky[lv.lifts[i][1]][0] + 1) ? 1 : -1, from: me.z }; sfx('door') }, at: (x, z) => [sx(x), sy(z)] }

  // ---- the man
  const floorAt = (x, z0, z1) => { let best = null; for (const p of all) if (x > p.a - 0.22 && x < p.b + 0.22 && p.z <= z0 + 0.02 && p.z >= z1 && (!best || p.z > best.z)) best = p; return best }
  let stop = 0, shake = 0; const jolt = (a, b) => { shake = Math.max(shake, a); stop = Math.max(stop, b) }
  function roll() { if (st.held || me.lift || me.stun > 0 || me.tired > 0 || me.swing > 0) return; const go = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); if (go) me.face = go; me.roll = 0.42; me.tired = 0.85; if (!me.on) me.vz = Math.max(me.vz, 1.5); sfx('roll'); st.on.roll?.() }
  function caught(how, away = 0) { if (me.hurt > 0 || me.lift) return; me.roll = me.swing = me.shot = 0; jolt(0.3, 0.1); me.hurt = 2.4; me.stun = 0.75; me.vx = away * 5; me.vz = 4.5; me.on = false; me.seen = 0; sfx('hit'); for (let i = 0; i < 7; i++) bits.push({ x: me.x, z: me.z + 1.1, vx: (hash(i + me.step) - 0.5) * 7, vz: 3 + hash(i * 3 + me.step) * 4, t: 0, coin: true }); st.on.caught?.(how) }
  const war = fight(st, lv, { floorAt, gone, bits, caught, jolt }); st.war = war
  function move(dt, now) {
    for (const q of ['roll', 'tired', 'swing', 'shot', 'cool']) me[q] = Math.max(0, me[q] - dt)
    if (me.lift) { const l = me.lift; l.t += dt / 1.5; me.x += (l.x - me.x) * Math.min(1, dt * 14); me.z = l.from + (lv.deck - l.from) * ease(l.t); me.face = l.way; if (l.t >= 1) { me.x = l.x + l.way * 1.45; me.z = lv.deck + 0.01; me.vz = 0; me.on = true; me.safe = [me.x, lv.deck]; me.lift = null } return }
    me.stun = Math.max(0, (me.stun || 0) - dt); me.hurt = Math.max(0, me.hurt - dt); me.want -= dt; me.coyote -= dt; me.duck = !!keys.down && me.on && !me.stun && !st.held && !me.roll; const go = me.stun || st.held || me.duck ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0), fast = RUN * (1 - 0.05 * st.greed); if (go && !(me.shot > 0.1)) me.face = go; if (me.roll) me.vx = me.face * 11.2 * (0.55 + me.roll)
    else me.vx += clamp(go * fast * (me.swing ? 0.5 : 1) - me.vx, -dt * (me.on ? 52 : 30), dt * (me.on ? 52 : 30)); if (me.want > 0 && (me.on || me.coyote > 0) && !me.stun && me.roll < 0.2 && !st.held) { me.vz = JUMP; me.on = false; me.want = me.coyote = 0; sfx('jump') } if (!keys.jump && me.vz > 4 && !me.stun) me.vz -= dt * 34
    let nx = clamp(me.x + me.vx * dt, lv.x0, lv.x1 - 1); for (const p of all) if (!p.thin && me.z < p.z - 0.4 && nx > p.a - 0.25 && nx < p.b + 0.25 && !(me.x > p.a - 0.25 && me.x < p.b + 0.25)) { nx = me.x; me.vx = 0 } me.x = nx
    const was = me.on; me.vz -= FALL * (Math.abs(me.vz) < 1.6 && keys.jump && !me.on ? 0.85 : 1) * dt; const nz = me.z + me.vz * dt; if (me.vz <= 0) { let p = floorAt(me.x, me.z + (me.on ? 0.05 : 0.3), nz); if (p?.thin && keys.down && !st.held && p.z > 1) { me.z = p.z - 0.12; p = null } if (p) { if (!was && me.vz < -6) { sfx('land'); st.on.land?.(); for (let i = 0; i < 5; i++) bits.push({ x: me.x + hash(i) - 0.5, z: p.z + 0.05, vx: (hash(i * 7) - 0.5) * 5, vz: 1 + hash(i * 5) * 1.6, t: 0.8 }) } me.z = p.z; me.vz = 0; me.on = true; if (!me.hurt && me.x > p.a && me.x < p.b) me.safe = [clamp(me.x, Math.min(p.a + 1.3, (p.a + p.b) / 2), Math.max(p.b - 1.3, (p.a + p.b) / 2)), p.z] } else { me.z = nz; me.on = false } } else { me.z = nz; me.on = false }
    if (was && !me.on && me.vz <= 0) me.coyote = 0.1; if (me.on && Math.abs(me.vx) > 0.6) { const s = me.step; me.step += Math.abs(me.vx) * dt * 0.38; if (Math.floor(s * 2) !== Math.floor(me.step * 2)) sfx('step') }
    if (me.z < lv.sea - 0.9) { for (let i = 0; i < 16; i++) bits.push({ x: me.x + hash(i) - 0.5, z: lv.sea, vx: (hash(i * 7) - 0.5) * 5, vz: 2 + hash(i * 5) * 6, t: 0 }); sfx('splash'); me.hurt = 0; caught('sea'); [me.x, me.z] = me.safe; me.vx = 0; me.vz = 0; me.on = true; me.hurt = 2.4 }
    me.hid = me.on && Math.abs(me.vx) < 1.2 && !me.shot && !me.swing && (lv.cover.some(([a, b]) => me.x > a && me.x < b) || (me.duck && (lv.crates ?? []).some(([x]) => Math.abs(x - me.x) < 1))) && me.z < 3 || (me.z < 3 && me.x > lv.cover[0][0] && me.x < lv.cover[0][1])
  }
  function world(dt, now) {
    const t = now / 1000, live = !st.held && !me.lift, black = st.black
    for (const c of coins) if (live && !gone.has(c.i) && Math.abs(c.x - me.x) < 0.75 && Math.abs(c.z - me.z - 0.9) < 1.15) { gone.add(c.i); sfx('coin'); st.on.coin?.(c) }
    // one way or the other: while he takes the skywalk somebody else empties the alley, and the other way round
    for (let i = 0; i * 2 < lv.lifts.length; i++) { const a = lv.lifts[i * 2][0], b = lv.lifts[i * 2 + 1][0]; if (me.x > a && me.x < b) crossing[i] ??= { from: me.x < (a + b) / 2 ? 0 : 1 }; else if (crossing[i]) { if (crossing[i].from === (me.x >= b ? 0 : 1) && live) for (const c of coins) if (c.span === i && !!c.deck !== me.high) gone.add(c.i); crossing[i] = null } else continue; if (me.on && me.x > a + 2 && me.x < b - 2) me.high = me.z > 4.5 }
    for (const c of shards) if (live && !gone.has(c.i) && Math.abs(c.x - me.x) < 0.7 && Math.abs(c.z - me.z - 0.9) < 1.2) { gone.add(c.i); sfx('shard'); st.on.kala?.(c) }
    war.update(dt, t)
    for (const [x, every] of lv.gates ?? []) if (live && !black && !me.hurt && gate(t, every) > 1 && Math.abs(me.x - x) < 0.45 && me.z < 3.2) caught('gate', me.vx < 0 ? 1 : -1)
    for (const b of bits) { b.t += dt; b.vz -= 16 * dt; b.x += b.vx * dt; b.z += b.vz * dt } for (let i = bits.length - 1; i >= 0; i--) if (bits[i].t > 1.4 || bits[i].z < lv.sea - 0.3) bits.splice(i, 1)
  }
  /** A checkpoint: over 1 the beam is on, between 0 and 1 it is about to be. */
  const gate = (t, every) => { const f = (t / every) % 1; return f > 0.58 ? 2 : f > 0.42 ? (f - 0.42) / 0.16 : 0 }
  /** What he could do where he stands. */
  function near() {
    if (me.lift || !me.on || me.stun || me.roll) return null; const is = (x, r = 1.25) => Math.abs(me.x - x) < r
    const w = war.near(); if (w?.k === 'rival' && is(w.x, 1.7)) return w; if (me.z < 1) { for (const [i, [x]] of lv.lifts.entries()) if (is(x, 1)) return { k: 'lift', i, x }; for (const [d, x] of Object.entries(lv.doors)) if (is(x, 1.75)) return { k: d, x }; if (is(lv.terminal, 1.5)) return { k: 'terminal', x: lv.terminal }; if (is(lv.train, 1.6)) return { k: 'train', x: lv.train }; if (is(lv.home, 1.2)) return { k: 'home', x: lv.home }; if (is(lv.broker, 1.6)) return { k: 'broker', x: lv.broker } } return w
  }

  // ---- the camera and the picture
  let cam = 0, lift = 0; const aim = () => { const half = w / k / 2; return clamp(me.x + (tall ? 0.9 : 1.8) * me.face * 0.6, W0 + half + 0.2, W1 - half - 0.2) }; cam = aim()
  const sx = (x, p = 1) => w / 2 + (x - cam) * k * (p === 1 ? 1 : p), sy = (z) => base - z * k, HAZE = {}
  /** One layer of the city: pictures side by side, `m` metres of street wide in all, moving `p` as fast as the street. */
  function layer(list, x0, m, z0, z1, p, off) { const each = m / list.length, left = w / 2 + (x0 - cam * p) * k, y = sy(z1) + off, hh = (z1 - z0) * k; list.forEach((im, i) => { const x = left + i * each * k; if (x < w && x + each * k > 0) g.drawImage(im, x, y, each * k + 0.7, hh) }) }
  function haze(a, z, color) { const y = sy(z); g.globalAlpha = a; const f = (HAZE[color + z + h] ??= (() => { const q = g.createLinearGradient(0, y - 11 * k, 0, y); q.addColorStop(0, color + '00'); q.addColorStop(1, color); return q })()); g.fillStyle = f; g.fillRect(0, y - 11 * k, w, 11 * k + h); g.globalAlpha = 1 }
  function glow(x, y, r, color, a = 1) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1 }
  function actor(im, n, x, z, face, alpha = 1, lie = 0) { const fw = 2.6 * k, fh = 2.4 * k, X = sx(x), Y = sy(z), C = im.width > 338 * 8 ? 99 : 8; g.globalAlpha = alpha; g.save(); g.translate(X, Y); g.scale(face, 1); if (lie) { g.translate(0, -0.22 * k * lie); g.rotate(-lie * 1.5) } g.drawImage(im, (n % C) * 338, Math.floor(n / C) * 312, 338, 312, -fw / 2, -2.28 * k, fw, fh); g.restore(); g.globalAlpha = 1 }
  function tuck(x, z, face, turn, a) { const n = MAN.tuck, s = k * 2.6; g.globalAlpha = a; g.save(); g.translate(sx(x), sy(z + 0.52)); g.scale(face, 1); g.rotate(turn); g.drawImage(pics.man, (n % 8) * 338, Math.floor(n / 8) * 312, 338, 312, -s / 2, -2.28 * k + 0.52 * k, s, 2.4 * k); g.restore(); g.globalAlpha = 1 }
  /** The last local goes by behind the houses, full of light and nobody. */
  function train(t, off) { const T = 26, f = (t % T) / 7; if (f > 1 || off > 1 || st.black || !air.rain) return; const p = 0.8, long = 46, x0 = (W1 * p - W0) * 1.12 * (1 - f) - long * 0.6, L = w / 2 + (x0 + 10 - cam * p) * k, Y = sy(7.7); g.fillStyle = '#0a0f15'; g.fillRect(L, Y, long * k, 2.5 * k); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 30; i++) { const X = L + (0.5 + i * 1.5) * k; if (X > w || X < -k * 2) continue; const c = hash(i + Math.floor(t / T) * 31); if (c < 0.15) continue; g.fillStyle = `rgba(255,${200 + c * 30 | 0},${140 + c * 70 | 0},${0.42 + c * 0.25})`; g.fillRect(X, Y + 0.55 * k, 1.05 * k, 0.8 * k) } g.globalCompositeOperation = 'source-over' }
  const rain = Array.from({ length: 150 }, (_, i) => [hash(i), hash(i + 500), 0.5 + hash(i + 900)]); let flash = 0

  function paint(now) {
    const t = now / 1000, up = st.risen, gap = (n) => (1 - ease((up * 1.6 - n) / 1)) * 24 * k, black = st.black, water = sy(lv.sea)
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high'
    // the sky, and the tower that watches
    const day = st.sink, sky = g.createLinearGradient(0, 0, 0, water); sky.addColorStop(0, day > 0.3 ? '#1a2430' : air.night[0]); sky.addColorStop(0.65, day > 0.3 ? '#3a4854' : air.night[1]); sky.addColorStop(1, day > 0.3 ? '#8a7466' : air.night[2]); g.fillStyle = sky; g.fillRect(0, 0, w, h)
    const mh = Math.min(tall ? 15.5 : 10.6, (water / k) * 0.92), mw = mh * 40 / 68, mx = w * (tall ? 0.64 : st.risen < 0.02 ? 0.33 : 0.72) - cam * k * 0.03, my = water - mh * k + mh * k * 0.09, top = my + mh * k * 0.09
    if (!black) { g.globalCompositeOperation = 'lighter'; for (const [s, a0, q] of [[0.13, 0, 0.2], [0.09, 2.6, 0.12]]) { const a = Math.PI / 2 + 1.25 * Math.sin(t * s + a0) + (st.heat === 3 ? 0 : 0), L = 30 * k, dx = Math.cos(a + Math.PI), dy = -Math.abs(Math.sin(a)) * 0.55 + 0.18, n = 4.4 * k, f = g.createLinearGradient(mx, top, mx + dx * L, top + dy * L); f.addColorStop(0, `rgba(${st.heat > 1 ? '255,120,90' : '190,215,235'},${q})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(mx, top); g.lineTo(mx + dx * L - dy * n, top + dy * L + dx * n); g.lineTo(mx + dx * L + dy * n, top + dy * L - dx * n); g.fill() } g.globalCompositeOperation = 'source-over' }
    g.globalAlpha = black ? 0.5 : 0.92; g.drawImage(pics.mono, mx - (mw * k) / 2, my, mw * k, mh * k); g.globalAlpha = 1
    layer(pics.far, -18, 83.6, -1.32, 20.7, 0.22, gap(0.2)); haze(0.85, 0, air.haze[0]); layer(pics.mid, -20, 120, -2, 20, 0.5, gap(0.35)); haze(0.62, -0.4, air.haze[1])
    train(t, gap(0.5)); layer(pics.street, W0, W1 - W0, Z0, Z1, 1, gap(0.6))
    const y = gap(0.6), seen = (x, m = 2) => Math.abs(x - cam) < w / k / 2 + m
    if (y < 1) {
      // the wet edge of everything he can stand on
      g.lineWidth = Math.max(1, k * 0.022); for (const p of all) if (p.b > cam - w / k && p.a < cam + w / k) { g.strokeStyle = p.thin ? 'rgba(214,226,236,.42)' : 'rgba(180,205,222,.34)'; g.beginPath(); g.moveTo(sx(p.a), sy(p.z)); g.lineTo(sx(p.b), sy(p.z)); g.stroke() }
      g.globalCompositeOperation = 'lighter'
      for (const [x, every] of lv.sparks) if (seen(x) && !war.dim(x)) { const f = (t / every) % 1, p = floorAt(x, 3.2, 0), X = sx(x), Y = sy(p.z); if (f > 0.42 && f < 0.62) glow(X, Y, k * 0.35, 'rgba(120,190,255,.6)', (f - 0.42) * 4); if (f > 0.62) { glow(X, Y - k * 0.2, k * 1.3, 'rgba(120,190,255,.55)'); g.strokeStyle = '#d8ecff'; g.lineWidth = k * 0.03; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(X + (hash(i + Math.floor(t * 24)) - 0.5) * k * 0.9, Y); for (let j = 1; j < 5; j++) g.lineTo(X + (hash(i * 9 + j + Math.floor(t * 24)) - 0.5) * k * 0.9, Y - j * k * 0.16); g.stroke() } } }
      g.globalCompositeOperation = 'source-over'
      for (const [x, every] of lv.gates ?? []) if (seen(x)) { const v = black ? 0 : gate(t, every), X = sx(x), a = sy(3.4), b = sy(0.5); if (v) { g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(X - k * 0.5, 0, X + k * 0.5, 0), c = v > 1 ? 0.5 + 0.12 * Math.sin(t * 40) : v * 0.12; q.addColorStop(0, 'rgba(255,40,20,0)'); q.addColorStop(0.5, `rgba(255,46,24,${c})`); q.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = q; g.fillRect(X - k * 0.5, a, k, b - a); if (v > 1) { g.fillStyle = 'rgba(255,190,170,.85)'; for (let i = -2; i < 3; i++) g.fillRect(X + i * k * 0.17 - 0.75, a, 1.5, b - a) } g.globalCompositeOperation = 'source-over' } }
      const bob = Math.sin(t * 2.4) * 0.05, cs = 0.44 * k, f = Math.floor(t * 9) % 8
      for (const c of coins) if (!gone.has(c.i) && seen(c.x, 1)) { const n = (f + (c.i % 3)) % 8, X = sx(c.x), Y = sy(c.z + bob), cn = c.v < 5 ? cs * 0.84 : cs; g.drawImage(pics.coin, n * 75, 0, 75, 75, X - cn * 0.6, Y - cn * 0.6, cn * 1.2, cn * 1.2) }
      for (const c of shards) if (!gone.has(c.i) && seen(c.x, 1)) { const X = sx(c.x), Y = sy(c.z + bob * 1.6); g.globalCompositeOperation = 'lighter'; glow(X, Y, k * 1.1, 'rgba(130,90,255,.55)', 0.8 + 0.2 * Math.sin(t * 5)); g.globalCompositeOperation = 'source-over'; g.drawImage(pics.shard, Math.floor(t * 7) % 8 * 105, 0, 105, 135, X - k * 0.32, Y - k * 0.42, k * 0.64, k * 0.82) }
      if (seen(lv.broker)) actor(pics.broker, Math.floor(t * 3) % 6, lv.broker, 0.8, me.x < lv.broker ? -1 : 1)
      const P = { g, k, sx, sy, seen, actor, glow, pics, black }; war.paint(P, t, false)
      // him
      if (!st.hide) { const moving = Math.abs(me.vx) > 0.6, idle = Math.floor(t * 4) % 6, stride = Math.floor(me.step * 12) % 12, up = me.tilt > 0.3 || (me.shot > 0.13 && me.shot < 0.23), n = me.stun ? MAN.hurt : me.lift ? MAN.idle : me.swing ? MAN.swing + (me.swing > 0.25 ? 0 : me.swing > 0.17 ? 1 : 2) : me.shot ? (me.duck ? MAN.duckaim : !me.on ? MAN.airaim : moving && !up ? MAN.gun + stride : up ? MAN.kick : MAN.aim) : !me.on ? (me.vz > 0 ? MAN.jump : MAN.fall) : me.duck ? MAN.duck : me.hid && me.z < 3 && !moving ? MAN.hide : moving ? stride : MAN.idle + idle; if (me.on && !black) { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(sx(me.x), sy(me.z) + 1, k * 0.5, k * 0.07, 0, 0, 7); g.fill() } g.globalCompositeOperation = 'lighter'; glow(sx(me.x), sy(me.z + 1), k * 1.7, 'rgba(150,175,200,.16)'); g.globalCompositeOperation = 'source-over'; if (me.roll) { const f = 1 - me.roll / 0.42; for (const [a, d] of [[0.16, 0.9], [0.3, 0.45], [1, 0]]) tuck(me.x - me.face * d, me.z, me.face, f * 6.28 - d, a) } else actor(pics.man, n, me.x, me.z, me.face, me.hurt && Math.floor(t * 14) % 2 ? 0.45 : me.hid ? 0.72 : 1); if (me.lift) { g.fillStyle = 'rgba(214,168,60,.9)'; g.fillRect(sx(me.lift.x) - k * 0.66, sy(me.z) , k * 1.32, k * 0.09); g.fillRect(sx(me.lift.x) - k * 0.66, sy(me.z + 2.35), k * 1.32, k * 0.05) } }
      war.paint(P, t, true)
      for (const b of bits) if (b.coin) g.drawImage(pics.coin, Math.floor(b.t * 16) % 8 * 75, 0, 75, 75, sx(b.x) - k * 0.16, sy(b.z) - k * 0.16, k * 0.32, k * 0.32); else if (b.hot || b.shell) { g.fillStyle = b.shell ? '#c9963c' : `rgba(255,${200 - b.t * 90 | 0},${120 - b.t * 90 | 0},${1 - b.t / 1.4})`; g.fillRect(sx(b.x), sy(b.z), k * (b.shell ? 0.07 : 0.045), k * 0.045) } else { g.fillStyle = 'rgba(190,215,230,.7)'; g.fillRect(sx(b.x), sy(b.z), k * 0.05, k * 0.09) }
    }
    layer(pics.front, W0, W1 - W0, Z0, Z1, 1, y)
    if (air.below === 'smog') smog(t, water); else {
    // the sea gives it all back, upside down and torn
    const deep = h - water, S = canvas; g.fillStyle = '#04080c'; g.fillRect(0, water, w, deep); const n = tall ? 34 : 24, sh = deep / n; g.globalAlpha = 0.6
    for (let i = 0; i < n; i++) { const f = i / n, src = water - (i + 1) * sh * 1.25, amp = (0.4 + f * 2.6) * Math.sin(t * 1.7 + i * 0.9) + Math.sin(t * 2.9 + i * 2.3) * (0.4 + f * 1.8); if (src < 0) break; g.globalAlpha = 0.58 * (1 - f * 0.75); g.drawImage(S, 0, src * dpr, canvas.width, sh * 1.25 * dpr, amp * k * 0.03, water + i * sh, w, sh + 0.6) } g.globalAlpha = 1
    const lip = g.createLinearGradient(0, water, 0, h); lip.addColorStop(0, 'rgba(6,12,18,.1)'); lip.addColorStop(1, 'rgba(2,5,8,.86)'); g.fillStyle = lip; g.fillRect(0, water, w, deep); g.strokeStyle = 'rgba(170,200,220,.16)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { const X = ((hash(i) * w * 2 - cam * k + t * 6) % (w * 1.4) + w * 1.4) % (w * 1.4) - w * 0.2, Y = water + 3 + hash(i + 40) * deep * 0.5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + k * (0.5 + hash(i + 9)), Y); g.stroke() }
    }
    if (y < 1) close(t)
    if (up > 0.02 && up < 0.98) { g.fillStyle = 'rgba(200,220,232,.5)'; for (let i = 0; i < 90; i++) { const X = hash(i + Math.floor(t * 12)) * w, s = hash(i * 3 + Math.floor(t * 12)); g.fillRect(X, water - s * k * 1.6 * Math.sin(up * Math.PI), 1.5, 2 + s * 5) } }
    if (!air.rain) { g.fillStyle = 'rgba(255,196,130,.34)'; for (const [a, b, v] of rain.slice(0, 70)) { const X = (((a * w * 1.3 - cam * k * 0.6 * v + t * 14 * v + Math.sin(t + a * 20) * 12) % (w * 1.1)) + w * 1.1) % (w * 1.1), Y = (((b - t * 0.02 * v) % 1) + 1) % 1 * h; g.fillRect(X, Y, 1 + v, 1 + v) } } // ash
    else { g.strokeStyle = 'rgba(190,212,230,.30)'; g.lineWidth = 1; g.beginPath(); for (const [a, b, v] of rain) { const X = (((a * w * 1.3 - cam * k * 0.5 * v - t * 40) % (w * 1.2)) + w * 1.2) % (w * 1.2), Y = ((b + t * (1.1 + v * 0.7)) % 1) * (h + 60) - 60, L = 12 + v * 22; g.moveTo(X, Y); g.lineTo(X - L * 0.1, Y + L) } g.stroke() }
    if (st.dim > 0 && !black) { const X = sx(me.x), Y = sy(me.z + 1.1), q = g.createRadialGradient(X, Y, k, X, Y, k * 7); q.addColorStop(0, 'rgba(2,4,8,.1)'); q.addColorStop(1, 'rgba(2,4,8,.72)'); g.globalAlpha = st.dim; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalAlpha = 1 }
    if (black) { const X = sx(me.x), Y = sy(me.z + 1.1), q = g.createRadialGradient(X, Y, k * 0.6, X, Y, k * 4.6); const fog = air.below === 'smog'; q.addColorStop(0, fog ? 'rgba(120,84,50,.35)' : 'rgba(1,2,4,.25)'); q.addColorStop(1, fog ? 'rgba(74,50,30,.985)' : 'rgba(1,2,4,.93)'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (const c of [...coins, ...shards]) if (!gone.has(c.i) && seen(c.x, 1) && y < 1) { g.globalCompositeOperation = 'lighter'; glow(sx(c.x), sy(c.z), k * 0.4, c.i >= 500 ? 'rgba(140,100,255,.8)' : 'rgba(255,170,60,.7)', 0.6); g.globalCompositeOperation = 'source-over' } }
    if (st.flicker && air.below === 'smog') { g.fillStyle = `rgba(90,62,36,${0.25 + 0.2 * Math.sin(t * 3)})`; g.fillRect(0, 0, w, h) } else if (st.flicker && Math.sin(t * 31) * Math.sin(t * 17) > 0.1) { g.fillStyle = 'rgba(1,2,4,.6)'; g.fillRect(0, 0, w, h) }
    if (air.rain && hash(Math.floor(t * 3)) > 0.993) flash = 1; if (flash > 0.02) { g.fillStyle = `rgba(170,195,225,${flash * 0.16})`; g.fillRect(0, 0, w, h); flash *= 0.86 }
    const v = g.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.45, w / 2, h * 0.5, Math.max(w, h) * 0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, st.heat === 3 ? 'rgba(70,4,0,.72)' : 'rgba(0,0,0,.62)'); g.fillStyle = v; g.fillRect(0, 0, w, h)
  }
  // steam from under the street, and what hangs so near that it is only a shadow
  const mist = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const q = c.getContext('2d'), f = q.createRadialGradient(48, 48, 2, 48, 48, 48); f.addColorStop(0, 'rgba(176,196,214,.34)'); f.addColorStop(1, 'rgba(150,170,190,0)'); q.fillStyle = f; q.fillRect(0, 0, 96, 96); return c })()
  const near2 = (() => { const c = document.createElement('canvas'); c.width = 180; c.height = 512; const q = c.getContext('2d'); q.filter = 'blur(9px)'; q.fillStyle = '#020407'; q.fillRect(62, -20, 44, 560); q.fillRect(38, 96, 92, 20); q.fillRect(48, 330, 26, 70); return c })()
  function close(t) {
    for (const x of lv.steam ?? []) if (Math.abs(x - cam) < w / k / 2 + 3) for (let i = 0; i < 6; i++) { const f = (t * 0.32 + i / 6 + hash(x)) % 1, r = k * (0.35 + f * 1.25); g.globalAlpha = Math.sin(f * Math.PI) * 0.42; g.drawImage(mist, sx(x + f * 0.8 + Math.sin(t + i * 2) * 0.12) - r, sy(0.5 + f * 2.7) - r, r * 2, r * 2) } g.globalAlpha = 1
    const p = 1.75; for (let i = 0; i < 9; i++) { const X = w / 2 + (i * 37 - 40 - cam * p) * k, W = k * 1.5; if (X > -W && X < w + W) g.drawImage(near2, X, 0, W, h) }
  }
  // a bank of smog lies where the road used to be, and breathes
  const puff = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), f = q.createRadialGradient(64, 64, 4, 64, 64, 64); f.addColorStop(0, 'rgba(150,104,62,.55)'); f.addColorStop(0.5, 'rgba(120,82,48,.24)'); f.addColorStop(1, 'rgba(90,60,34,0)'); q.fillStyle = f; q.fillRect(0, 0, 128, 128); return c })()
  function smog(t, y0) {
    const f = g.createLinearGradient(0, y0 - k * 0.7, 0, h); f.addColorStop(0, 'rgba(84,56,32,0)'); f.addColorStop(0.22, 'rgba(84,56,32,.86)'); f.addColorStop(0.6, '#2c1d11'); f.addColorStop(1, '#0c0805'); g.fillStyle = f; g.fillRect(0, y0 - k * 0.7, w, h)
    for (let i = 0; i < 26; i++) { const r = k * (2 + hash(i + 7) * 2.6), W = w + r * 2, X = (((hash(i) * W * 1.7 - cam * k * (0.7 + hash(i + 3) * 0.6) + t * k * (0.12 + hash(i + 9) * 0.25)) % W) + W) % W - r, Y = y0 + (hash(i + 5) * 1.5 - 0.35) * k + Math.sin(t * 0.5 + i) * k * 0.1; g.globalAlpha = 0.5 + 0.3 * Math.sin(t * 0.4 + i * 2); g.drawImage(puff, X - r, Y - r * 0.42, r * 2, r * 0.95) } g.globalAlpha = 1
  }
  let last = performance.now(), slow = 0; st.asleep = false
  function frame(now) {
    requestAnimationFrame(frame); let dt = Math.min(0.05, (now - last) / 1000); if (now - last > 34 && now - last < 200 && ++slow > 70 && dpr > 1) { dpr = Math.max(1, dpr * 0.75); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); slow = 0 } last = now; if (document.hidden || st.asleep) return
    if (st.dark) { const a = st.dark.at - (now - st.dark.set) / 1000; st.black = a <= 0 && a > -st.dark.long; st.flicker = a > 0 && a < 5 } else st.black = st.flicker = false
    shake *= Math.exp(-dt * 9); if (stop > 0) { stop -= dt; dt = 0 }
    if (dt) for (let n = dt > 0.02 ? 2 : 1, i = 0; i < n; i++) { move(dt / n, now); world(dt / n, now) } st.on.frame?.(dt); cam += (aim() - cam) * Math.min(1, dt * 4.2); lift += ((tall ? 0 : Math.max(0, me.z - 2.6) * 0.72) - lift) * Math.min(1, dt * 3.4); const was = cam, b0 = base; base += lift * k; if (shake > 0.01) { cam += (Math.random() - 0.5) * shake; base += (Math.random() - 0.5) * shake * k } paint(now); cam = was; base = b0
  }
  requestAnimationFrame(frame)
  /** The whole city comes up out of the sea, or goes back into it. */
  st.rise = (to, ms = 4200) => new Promise((ok) => { const from = st.risen, t0 = performance.now(), go = () => { const f = clamp((performance.now() - t0) / ms, 0, 1); st.risen = from + (to - from) * f; if (!to) st.sink = f; else st.sink = 0; if (f < 1) setTimeout(go, 16); else ok() }; go() })
  return st
}
