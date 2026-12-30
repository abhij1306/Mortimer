// The street: one long picture of a drowned city in layers, and a man with a suitcase who runs through it. Everything here is metres until the last moment.
import { sfx } from '/city/sound.js'
import { fight, MAN } from '/city/fight.js'

const Z0 = -1, ZM = 8, Z1 = 17, RUN = 6.8, JUMP = 10.2, FALL = 25, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3, hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src })

/** Each city keeps its own light: the sky from top to bottom, the haze between the layers, and what lies under the street. */
const AIR = {
  mumbai: { art: '', night: ['#060a10', '#141d29', '#33303a'], haze: ['#222a37', '#1c2532'], rain: 1, below: 'sea', ghost: ['#ff2fa8', '#22d8ff'], news: 'YOU ARE ALMOST EVEN     SLEEP IS ₹40 A NIGHT     MONOLITH LENDS IN ONE TAP     NOBODY LEAVES A WINNER TOO EARLY     ' },
  delhi: { art: 'd', night: ['#0c0906', '#2a1d12', '#6b4526'], haze: ['#4a3420', '#38281a'], rain: 0, below: 'smog', holo: 'dholo', ghost: ['#ffb02a', '#2affa0'], news: 'THE MINISTER IS IN     BREATHE NOW, PAY LATER     YOUR FILE IS THICKER THAN YOU THINK     MONOLITH LENDS IN ONE TAP     ' },
}
export async function street(canvas, city = 'mumbai', onload = () => {}) {
  const air = AIR[city]
  const lv = await (await fetch(`/city/${city}.json`)).json(), W0 = lv.w0 ?? -16, W1 = lv.w1 ?? 162, names = { lo: 10, hi: 10, front: 5, mid: 4, far: 2 }, pics = {}, list = [...Object.entries(names).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => [k, i, `${air.art}${k}${i}`])), ...['mono', 'man', 'thug', 'guard', 'rival', 'broker', 'coin', 'shard', 'drone', 'crate', 'power', 'box', ...(lv.holo ? ['holo'] : [])].map((k) => [k, null, air[k] ?? k])]; let got = 0
  await Promise.all(list.map(async ([k, i, f]) => { const p = await picture(`/city/img/${f}.webp?4`); if (i == null) pics[k] = p; else (pics[k] ??= [])[i] = p; onload(++got / list.length) }))
  const g = canvas.getContext('2d', { alpha: false }), all = [...lv.ground.map(([a, b, z, k]) => ({ a, b, z, k, thin: k === 'awning' || k === 'scaffold' })), ...lv.sky.map(([a, b]) => ({ a, b, z: lv.deck, k: 'deck', thin: true }))]
  let w = 0, h = 0, k = 60, dpr = 1, base = 0, tall = false
  function fit() { w = innerWidth; h = innerHeight; tall = h > w * 1.05; dpr = Math.min(devicePixelRatio || 1, tall ? 2 : 1.5); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); k = tall ? w / 8.8 : h / (h < 480 ? 8.8 : 9.5); base = h - (tall ? Math.max(6.2 * k, 250) : (h < 480 ? 1.8 : 2.15) * k) } // `base` is where z = 0 lies on the screen
  addEventListener('resize', fit); fit()

  // ---- what lies on the street
  const coins = [], shards = lv.kala.map(([x, z], i) => ({ x, z, i: 500 + i })), put = (x, z, deck = false) => coins.push({ x, z, i: coins.length, deck })
  const row = (x, z, n, d) => { for (let i = 0; i < n; i++) put(x + i * 0.95, z, d) }, arc = (a, b, z, n = 5) => { for (let i = 0; i < n; i++) { const t = i / (n - 1); put(a + (b - a) * t, z + 1.35 * Math.sin(t * Math.PI)) } }
  for (const [how, ...q] of lv.coins) (how === 'arc' ? arc : row)(...q)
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
    for (const [x, every] of lv.gates ?? []) if (live && !black && !me.hurt && !(st.vip && !st.planted) && gate(t, every) > 1 && Math.abs(me.x - x) < 0.45 && me.z < 3.2) caught('gate', me.vx < 0 ? 1 : -1)
    for (const b of bits) { b.t += dt; b.vz -= 16 * dt; b.x += b.vx * dt; b.z += b.vz * dt } for (let i = bits.length - 1; i >= 0; i--) if (bits[i].t > 1.4 || bits[i].z < lv.sea - 0.3) bits.splice(i, 1)
  }
  /** A checkpoint: over 1 the beam is on, between 0 and 1 it is about to be. */
  const gate = (t, every) => { if (st.planted) return 2; const f = (t / every) % 1; return f > 0.58 ? 2 : f > 0.42 ? (f - 0.42) / 0.16 : 0 }
  /** What he could do where he stands. */
  function near() {
    if (me.lift || !me.on || me.stun || me.roll) return null; const is = (x, r = 1.25) => Math.abs(me.x - x) < r
    const w = war.near(); if (w?.k === 'rival' && is(w.x, 1.7)) return w; if (me.z < 1) { for (const [i, [x]] of lv.lifts.entries()) if (is(x, 1)) return { k: 'lift', i, x }; for (const [d, x] of Object.entries(lv.doors)) if (is(x, 1.75)) return { k: d, x }; for (const [d, x] of Object.entries(lv.shops ?? {})) if (is(x, 1.6)) return { k: d, x }; if (is(lv.terminal, 1.5)) return { k: 'terminal', x: lv.terminal }; if (is(lv.train, 1.6)) return { k: 'train', x: lv.train }; if (is(lv.home, 1.2)) return { k: 'home', x: lv.home }; if (is(lv.broker, 1.6)) return { k: 'broker', x: lv.broker } } return w
  }

  // ---- every stretch of the city has a light of its own
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), moods = (lv.mood ?? [[0, air.haze[0], 0]]).map(([x, c, a]) => [x, rgb(c), a]), LAMP = lv.lamp ?? {}, lamp = Object.fromEntries(Object.entries(LAMP).map(([k, c]) => [k, rgb(c).join(',')])), spots = [...Object.entries(lv.doors), ...Object.entries(lv.shops ?? {}), ['terminal', lv.terminal], ['broker', lv.broker], ['train', lv.train]].filter(([k]) => lamp[k])
  let tint = [40, 60, 80], thick = 0.5; function feel(x) { let i = moods.findIndex(([a]) => a > x); if (i < 0) i = moods.length; const a = moods[Math.max(0, i - 1)], b = moods[Math.min(moods.length - 1, i)], f = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]); tint = a[1].map((q, n) => q + (b[1][n] - q) * f); thick = a[2] + (b[2] - a[2]) * f }
  const mix = (c, f) => `rgb(${rgb(c).map((q, i) => Math.round(q + (tint[i] - q) * f)).join(',')})`, wash = (a) => `rgba(${tint.map(Math.round).join(',')},${a})`

  // ---- the camera and the picture
  let cam = 0, lift = 0; const aim = () => { const half = w / k / 2; return clamp(me.x + (tall ? 0.9 : 1.8) * me.face * 0.6, W0 + half + 0.2, W1 - half - 0.2) }; cam = aim()
  const sx = (x, p = 1) => w / 2 + (x - cam) * k * (p === 1 ? 1 : p), sy = (z) => base - z * k
  /** One layer of the city: pictures side by side, `m` metres of street wide in all, moving `p` as fast as the street. */
  function layer(list, x0, m, z0, z1, p, off) { const each = m / list.length, left = w / 2 + (x0 - cam * p) * k, y = sy(z1) + off, hh = (z1 - z0) * k; list.forEach((im, i) => { const x = left + i * each * k; if (x < w && x + each * k > 0) g.drawImage(im, x, y, each * k + 0.7, hh) }) }
  function haze(a, z, color, f) { const y = sy(z), q = g.createLinearGradient(0, y - 11 * k, 0, y), c = mix(color, f * thick); g.globalAlpha = a; q.addColorStop(0, c.replace('rgb', 'rgba').replace(')', ',0)')); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, y - 11 * k, w, 11 * k + h); g.globalAlpha = 1 }
  function glow(x, y, r, color, a = 1) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1 }
  function actor(im, n, x, z, face, alpha = 1, lie = 0) { const fw = 2.6 * k, fh = 2.4 * k, X = sx(x), Y = sy(z), C = im.width > 338 * 8 ? 99 : 8; g.globalAlpha = alpha; g.save(); g.translate(X, Y); g.scale(face, 1); if (lie) { g.translate(0, -0.22 * k * lie); g.rotate(-lie * 1.5) } g.drawImage(im, (n % C) * 338, Math.floor(n / C) * 312, 338, 312, -fw / 2, -2.28 * k, fw, fh); g.restore(); g.globalAlpha = 1 }
  function tuck(x, z, face, turn, a) { const n = MAN.tuck, s = k * 2.6; g.globalAlpha = a; g.save(); g.translate(sx(x), sy(z + 0.52)); g.scale(face, 1); g.rotate(turn); g.drawImage(pics.man, (n % 8) * 338, Math.floor(n / 8) * 312, 338, 312, -s / 2, -2.28 * k + 0.52 * k, s, 2.4 * k); g.restore(); g.globalAlpha = 1 }
  /** The last local goes by behind the houses, full of light and nobody. */
  function train(t, off) { const T = 26, f = (t % T) / 7; if (f > 1 || off > 1 || st.black || !air.rain) return; const p = 0.8, long = 46, x0 = (W1 * p - W0) * 1.12 * (1 - f) - long * 0.6, L = w / 2 + (x0 + 10 - cam * p) * k, Y = sy(7.7); g.fillStyle = '#0a0f15'; g.fillRect(L, Y, long * k, 2.5 * k); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 30; i++) { const X = L + (0.5 + i * 1.5) * k; if (X > w || X < -k * 2) continue; const c = hash(i + Math.floor(t / T) * 31); if (c < 0.15) continue; g.fillStyle = `rgba(255,${200 + c * 30 | 0},${140 + c * 70 | 0},${0.42 + c * 0.25})`; g.fillRect(X, Y + 0.55 * k, 1.05 * k, 0.8 * k) } g.globalCompositeOperation = 'source-over' }
  const rain = Array.from({ length: 150 }, (_, i) => [hash(i), hash(i + 500), 0.5 + hash(i + 900)]); let flash = 0

  function paint(now) {
    const t = now / 1000, up = st.risen, gap = (n) => (1 - ease((up * 1.6 - n) / 1)) * 24 * k, black = st.black, water = sy(lv.sea)
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high'; feel(cam)
    // the sky, and the tower that watches
    const day = st.sink, sky = g.createLinearGradient(0, 0, 0, water); sky.addColorStop(0, day > 0.3 ? '#1a2430' : air.night[0]); sky.addColorStop(0.65, day > 0.3 ? '#3a4854' : mix(air.night[1], 0.28 * thick)); sky.addColorStop(1, day > 0.3 ? '#8a7466' : mix(air.night[2], 0.85 * thick)); g.fillStyle = sky; g.fillRect(0, 0, w, h)
    const mh = Math.min(tall ? 15.5 : 10.6, (water / k) * 0.92), mw = mh * 40 / 68, mx = w * (tall ? 0.64 : st.risen < 0.02 ? 0.33 : 0.72) - cam * k * 0.03, my = water - mh * k + mh * k * 0.09, top = my + mh * k * 0.09
    if (!black) { g.globalCompositeOperation = 'lighter'; for (const [s, a0, q] of [[0.13, 0, 0.2], [0.09, 2.6, 0.12]]) { const a = Math.PI / 2 + 1.25 * Math.sin(t * s + a0) + (st.heat === 3 ? 0 : 0), L = 30 * k, dx = Math.cos(a + Math.PI), dy = -Math.abs(Math.sin(a)) * 0.55 + 0.18, n = 4.4 * k, f = g.createLinearGradient(mx, top, mx + dx * L, top + dy * L); f.addColorStop(0, `rgba(${st.heat > 1 ? '255,120,90' : '190,215,235'},${q})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(mx, top); g.lineTo(mx + dx * L - dy * n, top + dy * L + dx * n); g.lineTo(mx + dx * L + dy * n, top + dy * L - dx * n); g.fill() } g.globalCompositeOperation = 'source-over' }
    g.globalAlpha = black ? 0.5 : 0.92; g.drawImage(pics.mono, mx - (mw * k) / 2, my, mw * k, mh * k); g.globalAlpha = 1
    layer(pics.far, -18, 83.6, -1.32, 20.7, 0.22, gap(0.2)); haze(0.85, 0, air.haze[0], 0.6); if (!black) blimp(t, gap(0.3)); layer(pics.mid, -20, 120, -2, 20, 0.5, gap(0.35)); haze(0.62, -0.4, air.haze[1], 0.8); if (!black) giants(t, gap(0.45))
    train(t, gap(0.5)); layer(pics.lo, W0, W1 - W0, Z0, ZM, 1, gap(0.6)); layer(pics.hi, W0, W1 - W0, ZM, Z1, 1, gap(0.6))
    const y = gap(0.6), seen = (x, m = 2) => Math.abs(x - cam) < w / k / 2 + m
    if (y < 1) {
      // the wet edge of everything he can stand on
      g.lineWidth = Math.max(1, k * 0.022); for (const p of all) if (p.b > cam - w / k && p.a < cam + w / k) { g.strokeStyle = p.thin ? 'rgba(214,226,236,.42)' : 'rgba(180,205,222,.34)'; g.beginPath(); g.moveTo(sx(p.a), sy(p.z)); g.lineTo(sx(p.b), sy(p.z)); g.stroke() }
      g.globalCompositeOperation = 'lighter'
      for (const [x, every] of lv.sparks) if (seen(x) && !war.dim(x)) { const f = (t / every) % 1, p = floorAt(x, 3.2, 0), X = sx(x), Y = sy(p.z); if (f > 0.42 && f < 0.62) glow(X, Y, k * 0.35, 'rgba(120,190,255,.6)', (f - 0.42) * 4); if (f > 0.62) { glow(X, Y - k * 0.2, k * 1.3, 'rgba(120,190,255,.55)'); g.strokeStyle = '#d8ecff'; g.lineWidth = k * 0.03; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(X + (hash(i + Math.floor(t * 24)) - 0.5) * k * 0.9, Y); for (let j = 1; j < 5; j++) g.lineTo(X + (hash(i * 9 + j + Math.floor(t * 24)) - 0.5) * k * 0.9, Y - j * k * 0.16); g.stroke() } } }
      g.globalCompositeOperation = 'source-over'
      for (const [x, every] of lv.gates ?? []) if (seen(x)) { const v = black ? 0 : st.vip && !st.planted ? 0 : gate(t, every), X = sx(x), a = sy(3.4), b = sy(0.5); if (v) { g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(X - k * 0.5, 0, X + k * 0.5, 0), c = v > 1 ? 0.5 + 0.12 * Math.sin(t * 40) : v * 0.12; q.addColorStop(0, 'rgba(255,40,20,0)'); q.addColorStop(0.5, `rgba(255,46,24,${c})`); q.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = q; g.fillRect(X - k * 0.5, a, k, b - a); if (v > 1) { g.fillStyle = 'rgba(255,190,170,.85)'; for (let i = -2; i < 3; i++) g.fillRect(X + i * k * 0.17 - 0.75, a, 1.5, b - a) } g.globalCompositeOperation = 'source-over' } }
      if (!black) dress(t, seen)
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
    if (y < 1) { if (!black) drift(t); close(t) }
    if (up > 0.02 && up < 0.98) { g.fillStyle = 'rgba(200,220,232,.5)'; for (let i = 0; i < 90; i++) { const X = hash(i + Math.floor(t * 12)) * w, s = hash(i * 3 + Math.floor(t * 12)); g.fillRect(X, water - s * k * 1.6 * Math.sin(up * Math.PI), 1.5, 2 + s * 5) } }
    if (!air.rain) { g.fillStyle = 'rgba(255,196,130,.34)'; for (const [a, b, v] of rain.slice(0, 70)) { const X = (((a * w * 1.3 - cam * k * 0.6 * v + t * 14 * v + Math.sin(t + a * 20) * 12) % (w * 1.1)) + w * 1.1) % (w * 1.1), Y = (((b - t * 0.02 * v) % 1) + 1) % 1 * h; g.fillRect(X, Y, 1 + v, 1 + v) } } // ash
    else { g.strokeStyle = 'rgba(190,212,230,.30)'; g.lineWidth = 1; g.beginPath(); for (const [a, b, v] of rain) { const X = (((a * w * 1.3 - cam * k * 0.5 * v - t * 40) % (w * 1.2)) + w * 1.2) % (w * 1.2), Y = ((b + t * (1.1 + v * 0.7)) % 1) * (h + 60) - 60, L = 12 + v * 22; g.moveTo(X, Y); g.lineTo(X - L * 0.1, Y + L) } g.stroke() }
    if (st.dim > 0 && !black) { const X = sx(me.x), Y = sy(me.z + 1.1), q = g.createRadialGradient(X, Y, k, X, Y, k * 7); q.addColorStop(0, 'rgba(2,4,8,.1)'); q.addColorStop(1, 'rgba(2,4,8,.72)'); g.globalAlpha = st.dim; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalAlpha = 1 }
    if (black) { const X = sx(me.x), Y = sy(me.z + 1.1), q = g.createRadialGradient(X, Y, k * 0.6, X, Y, k * 4.6); const fog = air.below === 'smog'; q.addColorStop(0, fog ? 'rgba(120,84,50,.35)' : 'rgba(1,2,4,.25)'); q.addColorStop(1, fog ? 'rgba(74,50,30,.985)' : 'rgba(1,2,4,.93)'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (const c of [...coins, ...shards]) if (!gone.has(c.i) && seen(c.x, 1) && y < 1) { g.globalCompositeOperation = 'lighter'; glow(sx(c.x), sy(c.z), k * 0.4, c.i >= 500 ? 'rgba(140,100,255,.8)' : 'rgba(255,170,60,.7)', 0.6); g.globalCompositeOperation = 'source-over' } }
    if (st.flicker && air.below === 'smog') { g.fillStyle = `rgba(90,62,36,${0.25 + 0.2 * Math.sin(t * 3)})`; g.fillRect(0, 0, w, h) } else if (st.flicker && Math.sin(t * 31) * Math.sin(t * 17) > 0.1) { g.fillStyle = 'rgba(1,2,4,.6)'; g.fillRect(0, 0, w, h) }
    if (air.rain && hash(Math.floor(t * 3)) > 0.993) flash = 1; if (flash > 0.02) { g.fillStyle = `rgba(170,195,225,${flash * 0.16})`; g.fillRect(0, 0, w, h); flash *= 0.86 }
    const v = g.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.45, w / 2, h * 0.5, Math.max(w, h) * 0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, st.heat === 3 ? 'rgba(70,4,0,.72)' : 'rgba(0,0,0,.62)'); g.fillStyle = v; g.fillRect(0, 0, w, h)
  }
  /** What each door does to be seen: its own colour on the wet ground, lights that run towards it, and a beam over the roofs. */
  function dress(t, seen) {
    const here = st.near?.k; g.globalCompositeOperation = 'lighter'
    for (const [key, x] of spots) { if (!seen(x, 6)) continue; const c = lamp[key], big = key in lv.doors || key === 'terminal', on = here === key, X = sx(x), Y = sy(key === 'broker' ? 0.8 : 0.5), beat = 0.5 + 0.5 * Math.sin(t * 2.2 + x), a = (big ? 0.34 : 0.2) + beat * 0.1 + (on ? 0.22 : 0), r = (big ? 3.1 : 1.8) * k
      g.save(); g.translate(X, Y); g.scale(1, 0.17); glow(0, 0, r, `rgba(${c},${a})`); g.restore()
      if (big) { const q = g.createLinearGradient(0, sy(2.5), 0, sy(15)); q.addColorStop(0, `rgba(${c},0)`); q.addColorStop(0.25, `rgba(${c},.13)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(X - k * 0.5, sy(2.5)); g.lineTo(X - k * 1.9, sy(15)); g.lineTo(X + k * 1.9, sy(15)); g.lineTo(X + k * 0.5, sy(2.5)); g.fill()
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const f = (t * 1.1 + i / 4) % 1, d = 4.3 - f * 2.6, b = Math.sin(f * Math.PI) * 0.75, u = X + s * d * k; g.strokeStyle = `rgba(${c},${b})`; g.lineWidth = Math.max(1.5, k * 0.045); g.beginPath(); g.moveTo(u + s * k * 0.14, Y - k * 0.02); g.lineTo(u, Y + k * 0.075); g.lineTo(u + s * k * 0.14, Y + k * 0.17); g.stroke() } } }
    if (lv.mood && seen(lv.terminal)) { // its eye follows him, and its door says what it wants
      const X = sx(lv.terminal), Y = sy(6.2), dx = clamp((me.x - lv.terminal) * 0.05, -0.2, 0.2) * k, dy = clamp((6.2 - me.z - 1) * 0.045, -0.1, 0.22) * k; g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(70,4,0,.75)'; g.beginPath(); g.arc(X, Y, k * 0.62, 0, 7); g.fill(); g.globalCompositeOperation = 'lighter'; g.lineWidth = Math.max(1, k * 0.025); for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(255,${60 + i * 30},40,${0.9 - i * 0.2})`; g.beginPath(); g.arc(X + dx * i * 0.4, Y + dy * i * 0.4, k * (0.58 - i * 0.13), 0, 7); g.stroke() } glow(X + dx, Y + dy, k * 0.42, 'rgba(255,90,60,1)'); glow(X, Y, k * 1.9, 'rgba(255,50,30,.35)'); g.fillStyle = '#fff'; g.beginPath(); g.arc(X + dx, Y + dy, k * 0.07, 0, 7); g.fill()
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#060809'; g.fillRect(X - k * 0.95, sy(3.3), k * 1.9, k * 1.3); g.strokeStyle = '#ffb045'; g.strokeRect(X - k * 0.95, sy(3.3), k * 1.9, k * 1.3); g.textAlign = 'center'; g.fillStyle = '#ffb045'; g.font = `800 ${k * 0.52}px Shoulders, Impact, sans-serif`; g.fillText('CASH', X, sy(2.77)); g.fillText('OUT', X, sy(2.22)); g.globalCompositeOperation = 'lighter'; glow(X, sy(2.65), k * 1.5, 'rgba(255,176,69,.22)')
    }
    if (lv.disc && seen(lv.disc[0])) { const [x, z, m] = lv.disc, X = sx(x), Y = sy(z), R = m * k, turn = t * 0.7, n = 18; for (let i = 0; i < n; i++) { const a = turn + (i / n) * 6.283; g.beginPath(); g.arc(X, Y, R * 0.97, a, a + 0.32); g.arc(X, Y, R * 0.66, a + 0.32, a, true); g.fillStyle = i % 2 ? 'rgba(255,40,70,.75)' : 'rgba(70,16,60,.7)'; g.fill() } g.strokeStyle = 'rgba(255,200,90,.95)'; g.lineWidth = k * 0.05; for (const q of [1, 0.63]) { g.beginPath(); g.arc(X, Y, R * q, 0, 7); g.stroke() } for (let i = 0; i < 4; i++) { const a = turn + i * 1.571; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * R * 0.6, Y + Math.sin(a) * R * 0.6); g.stroke() } const b = -t * 2.1; glow(X + Math.cos(b) * R * 0.82, Y + Math.sin(b) * R * 0.82, k * 0.3, 'rgba(255,255,255,.95)'); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; glow(X + Math.cos(a) * R * 1.12, Y + Math.sin(a) * R * 1.12, k * 0.13, 'rgba(255,214,120,1)', (i + Math.floor(t * 6)) % 3 ? 0.35 : 1) } }
    g.globalCompositeOperation = 'source-over'
  }
  /** The House, eight floors tall and made of light, over the water. */
  const ghost = pics.holo && air.ghost.map((c) => { const m = pics.holo, q = document.createElement('canvas'); q.width = m.width; q.height = m.height; const f = q.getContext('2d'); f.drawImage(m, 0, 0); f.globalCompositeOperation = 'multiply'; f.fillStyle = c; f.fillRect(0, 0, q.width, q.height); f.globalCompositeOperation = 'destination-in'; f.drawImage(m, 0, 0); f.globalCompositeOperation = 'destination-out'; for (let y = 0; y < q.height; y += 6) { f.fillStyle = 'rgba(0,0,0,.5)'; f.fillRect(0, y, q.width, 2.4) } const e = f.createLinearGradient(0, q.height * 0.6, 0, q.height); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, '#000'); f.fillStyle = e; f.fillRect(0, 0, q.width, q.height); return q })
  function giants(t, off) {
    if (!ghost || off > 1) return; const p = 0.72, H = (tall ? 12.5 : 11) * k, W = (H * ghost[0].width) / ghost[0].height; g.globalCompositeOperation = 'lighter'
    for (const [i, x] of lv.holo.entries()) { const X = w / 2 + (x - cam) * k * p; if (X < -W || X > w + W) continue; const Y = sy(-0.3) - H, n = Math.floor(t * 11), out = hash(n + i * 9) > 0.955 ? 0.25 : 1, sway = Math.sin(t * 0.7 + i) * k * 0.12; g.globalAlpha = 0.5 * out; const slip = hash(n * 3 + i) > 0.9 ? (hash(n) - 0.5) * k : 0, y0 = hash(n * 7) * 0.8; const draw = (im, dx) => { if (slip) { const h1 = im.height; g.drawImage(im, 0, 0, im.width, h1 * y0, X - W / 2 + dx, Y, W, H * y0); g.drawImage(im, 0, h1 * y0, im.width, h1 * 0.1, X - W / 2 + dx + slip, Y + H * y0, W, H * 0.1); g.drawImage(im, 0, h1 * (y0 + 0.1), im.width, h1 * (0.9 - y0), X - W / 2 + dx, Y + H * (y0 + 0.1), W, H * (0.9 - y0)) } else g.drawImage(im, X - W / 2 + dx, Y, W, H) }; draw(ghost[i % 2], sway); g.globalAlpha = 0.26 * out; draw(ghost[(i + 1) % 2], sway + k * 0.09); g.globalAlpha = 1; glow(X, Y + H * 0.45, H * 0.55, `rgba(${rgb(air.ghost[i % 2]).join(',')},.16)`, out) }
    g.globalCompositeOperation = 'source-over'
  }
  /** An airship that has one thing to say. */
  const news = air.news, tape = (() => { const c = document.createElement('canvas'), q = c.getContext('2d'); q.font = '800 54px Shoulders, Impact, sans-serif'; c.width = Math.ceil(q.measureText(news).width); c.height = 64; q.font = '800 54px Shoulders, Impact, sans-serif'; q.fillStyle = '#ffcf5a'; q.fillText(news, 0, 52); q.globalCompositeOperation = 'destination-out'; for (let x = 0; x < c.width; x += 4) q.fillRect(x, 0, 1.2, 64); for (let y = 0; y < 64; y += 4) q.fillRect(0, y, c.width, 1.2); return c })()
  function blimp(t, off) {
    if (off > 1) return; const span = w + 16 * k, X = (((t * k * 0.35 - cam * k * 0.3 + span * 0.6) % span) + span) % span - 8 * k, Y = sy(tall ? 10.6 : 6.6) + Math.sin(t * 0.4) * k * 0.15, L = 3.6 * k, B = 0.95 * k; g.fillStyle = mix('#10161f', 0.25 * thick); g.beginPath(); g.ellipse(X, Y, L, B, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(X - L * 0.8, Y); g.lineTo(X - L * 1.14, Y - B * 1.05); g.lineTo(X - L * 1.06, Y + B * 1.05); g.fill(); g.fillRect(X - k * 0.7, Y + B * 0.9, k * 1.4, k * 0.3); g.strokeStyle = wash(0.6); g.lineWidth = 1; g.beginPath(); g.ellipse(X, Y, L, B, 0, 3.4, 6); g.stroke()
    const S = 5 * k, hh = 0.78 * k, sw = (S / hh) * 64, s0 = (t * 90) % tape.width; g.fillStyle = '#050608'; g.fillRect(X - S / 2, Y - hh / 2, S, hh); g.globalCompositeOperation = 'lighter'; const a = Math.min(sw, tape.width - s0); g.drawImage(tape, s0, 0, a, 64, X - S / 2, Y - hh / 2, (a / sw) * S, hh); if (a < sw) g.drawImage(tape, 0, 0, sw - a, 64, X - S / 2 + (a / sw) * S, Y - hh / 2, ((sw - a) / sw) * S, hh); if (t % 1.6 < 0.2) glow(X, Y + B * 1.5, k * 0.7, 'rgba(255,60,40,.9)'); g.globalCompositeOperation = 'source-over'
  }
  /** Low coloured fog, and sparks in the air where people burn what they have. */
  function drift(t) {
    const y0 = sy(3.2), y1 = sy(-0.6), q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, wash(0)); q.addColorStop(1, wash(0.24 * thick)); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(0, y0, w, y1 - y0)
    const warm = clamp((tint[0] - tint[2] - 60) / 80, 0, 1); if (warm > 0) for (let i = 0; i < 34; i++) { const f = (t * (0.05 + hash(i) * 0.07) + hash(i + 60)) % 1, X = (((hash(i + 7) * w * 1.6 - cam * k + Math.sin(t * 0.8 + i) * k * 0.6 + t * k * 0.3) % (w * 1.1)) + w * 1.1) % (w * 1.1), Y = sy(0.4) - f * k * 7; g.fillStyle = `rgba(255,${150 + hash(i) * 70 | 0},70,${warm * Math.sin(f * Math.PI) * (0.5 + 0.4 * Math.sin(t * 9 + i))})`; g.fillRect(X, Y, 1 + hash(i + 3) * 2, 1 + hash(i + 3) * 2) }
    g.globalCompositeOperation = 'source-over'
  }
  // steam from under the street
  const mist = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const q = c.getContext('2d'), f = q.createRadialGradient(48, 48, 2, 48, 48, 48); f.addColorStop(0, 'rgba(176,196,214,.34)'); f.addColorStop(1, 'rgba(150,170,190,0)'); q.fillStyle = f; q.fillRect(0, 0, 96, 96); return c })()
  function close(t) {
    for (const x of lv.steam ?? []) if (Math.abs(x - cam) < w / k / 2 + 3) for (let i = 0; i < 6; i++) { const f = (t * 0.32 + i / 6 + hash(x)) % 1, r = k * (0.35 + f * 1.25); g.globalAlpha = Math.sin(f * Math.PI) * 0.42; g.drawImage(mist, sx(x + f * 0.8 + Math.sin(t + i * 2) * 0.12) - r, sy(0.5 + f * 2.7) - r, r * 2, r * 2) } g.globalAlpha = 1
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
