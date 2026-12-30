// Everything on the street that wants something from him: muggers, guards, drones, wires, and what he can do about them.
// Money is the only health there is. A hit costs money, a bullet costs money, and noise costs him his peace.
import { sfx } from '/city/sound.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
const REACH = 1.75, RANGE = 13, FLOOR = 0.5
/** Places in the picture sheets, eight to a row. */
export const MAN = { run: 0, idle: 12, jump: 18, fall: 19, hurt: 20, hide: 21, gun: 22, aim: 34, kick: 35, airaim: 36, tuck: 37, duck: 38, duckaim: 39, swing: 40 }
export const THUG = { run: 0, idle: 12, hurt: 18, wind: 19, slash: 20 }, GUARD = { run: 0, idle: 12, hurt: 18, aim: 19, kick: 20 }, RIVAL = { run: 0, idle: 12, hurt: 18, aim: 19, kick: 20 }

export function fight(st, lv, { floorAt, gone, bits, caught, jolt }) {
  const me = st.me, high = (x) => floorAt(x, 4, -1)?.z ?? FLOOR
  const drones = lv.drones.map(([a, b, z, v], i) => ({ a, b, z, v, i })), hunter = { hunt: true, i: 9 }, thugs = lv.thugs.map(([a, b, night = 1, kind]) => ({ a, b, night, plant: kind === 'plant' })), guards = (lv.guards ?? []).map(([a, b, night = 1]) => ({ a, b, night })), crates = (lv.crates ?? []).map(([x], i) => ({ x, i })), boxes = (lv.boxes ?? []).map((x) => ({ x }))
  const shots = [], loot = [], rival = { x: 0 }
  let noise = 0, night = 1
  function reset(n = 1) {
    night = n; noise = 0; shots.length = loot.length = 0; for (const d of drones) Object.assign(d, { x: d.a + d.i * 2, way: 1, seen: 0, gone: 0, dead: 0, y: d.z }); Object.assign(hunter, { x: 0, z: 6, y: 6, seen: 0, gone: 0, dead: 0 })
    for (const q of thugs) Object.assign(q, { x: q.b - 0.6, z: high(q.b - 0.6), state: 'wait', t: 0, face: -1, box: false, off: q.night > n, done: false }); for (const q of guards) Object.assign(q, { x: (q.a + q.b) / 2, z: high((q.a + q.b) / 2), state: 'walk', t: 0, face: 1, angry: 0, off: q.night > n }); for (const c of crates) c.open = false; for (const b of boxes) b.cut = 0
  }
  const alive = () => [...drones, ...(st.heat === 3 ? [hunter] : [])], up = (q) => !q.off && !['down', 'gone'].includes(q.state)
  const drop = (x, z, n, kind = 'coin') => { for (let i = 0; i < n; i++) loot.push({ x, z: z + 0.9, vx: (hash(i + x) - 0.5) * 5, vz: 3 + hash(i * 3 + x) * 3, t: 0, kind }) }
  const spark = (x, z, n = 8, k = 1) => { for (let i = 0; i < n; i++) bits.push({ x, z, vx: (Math.random() - 0.5) * 9 * k, vz: (Math.random() - 0.2) * 7 * k, t: 0, hot: true }) }

  // ---- what he does
  function fell(q, way, hard) { q.state = 'down'; q.t = 0; q.way = way; q.hard = hard; jolt(hard ? 0.16 : 0.12, 0.07); sfx('thud'); if (q.box) { q.box = false; loot.push({ x: q.x, z: q.z + 0.9, vx: -way * 2, vz: 4, t: 0, kind: 'box' }) } if (!q.paid) { q.paid = true; drop(q.x, q.z, 3) } }
  /** One button. Close by it is the suitcase, further off it is the gun. */
  function attack() {
    if (st.held || me.lift || me.stun > 0 || me.roll > 0 || me.cool > 0) return; const front = (q, r) => { const d = (q.x - me.x) * me.face; return d > -0.5 && d < r }
    const close = [...thugs, ...guards].some((q) => up(q) && front(q, REACH + 0.5) && Math.abs(q.z - me.z) < 1.4)
    if (close || !st.ammo) { me.swing = 0.34; me.cool = 0.46; me.struck = false; sfx('swing'); return }
    // the gun finds the nearest thing in front of him
    const y = me.z + (me.duck ? 1.02 : 1.44), x0 = me.x + me.face * 0.75, aim = [...thugs, ...guards].filter((q) => up(q) && front(q, RANGE) && Math.abs(q.z - me.z) < 1.3).map((q) => ({ q, x: q.x, z: q.z + 1.25 })).concat(alive().filter((d) => !d.dead && front(d, RANGE) && Math.abs(d.y - me.z) < 5.5).map((q) => ({ q, x: q.x, z: q.y }))).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] ?? boxes.filter((b) => b.cut <= 0 && front(b, 7) && me.z < 3).map((q) => ({ q, x: q.x, z: 1.4 }))[0], a = aim ? Math.atan2(aim.z - y, Math.abs(aim.x - x0)) : 0
    me.shot = 0.3; me.cool = 0.3; me.tilt = a; st.ammo--; noise = 5; shots.push({ x: x0, z: y, vx: Math.cos(a) * me.face * 46, vz: Math.sin(a) * 46, t: 0, mine: true, far: aim ? Math.abs(aim.x - x0) + 1 : RANGE, box: boxes.includes(aim?.q) }); me.vx -= me.face * 1.6; jolt(0.09, 0); sfx('shot'); st.on.shot?.()
    bits.push({ x: me.x + me.face * 0.5, z: y, vx: -me.face * 2, vz: 4, t: 0, shell: true })
  }
  function strike() { // the suitcase lands
    for (const q of [...thugs, ...guards]) { const d = (q.x - me.x) * me.face; if (!up(q) || d < -0.4 || d > REACH || Math.abs(q.z - me.z) > 1.4) continue; me.struck = true; const behind = q.face === me.face; if (guards.includes(q) && !behind && q.stagger == null) { q.stagger = 0.9; q.state = 'stagger'; q.t = 0; q.x += me.face * 0.5; q.angry = 12; jolt(0.12, 0.06); sfx('thud'); spark(q.x, q.z + 1.3, 5, 0.5) } else { fell(q, me.face, false); if (guards.includes(q)) st.on.down?.('guard') } return }
  }
  /** Something of his crosses something of theirs. */
  function land(s) {
    for (const q of [...thugs, ...guards]) if (up(q) && Math.abs(q.x - s.x) < 0.5 && s.z > q.z && s.z < q.z + 1.95) { fell(q, Math.sign(s.vx), true); st.on.down?.(guards.includes(q) ? 'guard' : 'mugger'); return true }
    for (const d of alive()) if (!d.dead && Math.abs(d.x - s.x) < 0.7 && Math.abs(d.y - s.z) < 0.45) { d.dead = 0.001; d.vz = 2; d.seen = 0; spark(d.x, d.y, 14); jolt(0.14, 0.06); sfx('crash'); st.on.down?.('drone'); drop(d.x, d.y - 1, 2); return true }
    if (s.box) for (const b of boxes) if (b.cut <= 0 && Math.abs(b.x - s.x) < 0.5 && s.z > 0.6 && s.z < 3) { cut(b); return true }
    return false
  }
  function cut(b) { b.cut = 12; b.done = true; spark(b.x, 1.6, 18); jolt(0.2, 0.08); sfx('plug'); st.on.cut?.() }
  const dim = (x) => st.black || boxes.some((b) => b.cut > 0 && Math.abs(b.x - x) < 17)

  // ---- what they do
  function update(dt, t) {
    const live = !st.held && !me.lift, safe = me.hurt > 0 || me.roll > 0; noise = Math.max(0, noise - dt); st.dim = Math.max(...boxes.map((b) => (b.cut > 0 && Math.abs(b.x - me.x) < 20 ? Math.min(1, b.cut * 2, (12.4 - b.cut) * 6) : 0)), 0); for (const b of boxes) b.cut = Math.max(0, b.cut - dt)
    if (me.swing > 0 && me.swing < 0.24 && !me.struck) strike()
    for (const q of thugs) {
      if (q.off) continue; q.t += dt; const near = me.x - q.x, d = Math.abs(near), level = Math.abs(me.z - q.z) < 2.4, v = (4.6 + 0.3 * st.greed + (st.bounty ? 0.7 : 0)) * dt, go = (f, k = 1) => { const x = clamp(q.x + f * v * k, q.a - 2, q.b + 2); if (Math.abs((floorAt(x, q.z + 0.6, q.z - 0.6)?.z ?? -9) - q.z) < 0.6) q.x = x }
      if (q.state === 'wait') { q.face = near < 0 ? -1 : 1; if (live && level && !(q.plant && (q.done || st.planted)) && d < 7 && !me.hid && me.x > q.a - 5 && me.x < q.b + 5) { q.state = 'run'; q.t = 0; sfx('steps') } }
      else if (q.state === 'run') { if (d > 0.4) q.face = Math.sign(near); go(q.face, q.t < 0.3 ? 0.4 : 1); const soon = Math.abs(near + (me.vx - q.face * 4.6) * 0.36); if ((d < 1.45 || (d < 4.4 && soon < 1)) && me.z - q.z < 1.6 && live) { q.state = 'wind'; q.t = 0; sfx('blade') } else if (q.t > 5 && d > 5) { q.state = 'wait'; q.t = 0 } }
      else if (q.state === 'wind') { if (q.t > 0.36) { q.state = 'slash'; q.t = 0; q.hit = false; sfx('swing') } }
      else if (q.state === 'slash') { if (q.t < 0.16) { go(q.face, 1.7); if (!q.hit && live && !safe && (me.x - q.x) * q.face > -0.4 && (me.x - q.x) * q.face < 1.25 && me.z - q.z < 1.25 && me.z - q.z > -1) { q.hit = true; if (q.plant) { q.done = true; me.vx = q.face * 4; me.stun = 0.3; jolt(0.12, 0.05); sfx('hit'); st.on.plant?.() } else { q.box = true; caught('mugger', q.face) } } } else if (q.t > (q.hit ? 0.3 : 0.75)) { q.state = q.box || (q.plant && q.hit) ? 'flee' : 'run'; q.t = 0; if (q.state === 'flee') q.face = me.x > q.x ? -1 : 1 } }
      else if (q.state === 'flee') { const x = q.x; go(q.face, 1.12); if (q.x === x) { q.jump = (q.jump ?? 0) + dt; if (q.jump > 0.25) { q.state = 'gone'; if (q.box) st.on.lost?.() } } else q.jump = 0; if (q.t > 7 || d > 13) { q.state = 'gone'; if (q.box) st.on.lost?.() } }
      else if (q.state === 'down' && !q.hard && q.t > 6 && d > 3) { q.state = 'wait'; q.t = 0 }
    }
    for (const q of guards) {
      if (q.off) continue; q.t += dt; q.angry = Math.max(0, q.angry - dt); const near = me.x - q.x, d = Math.abs(near), level = me.z - q.z > -1.2 && me.z - q.z < 2.6, blind = dim(q.x) || me.hid, sees = live && level && !blind && d < 9.5 && (near * q.face > 0 || d < 1.3), cross = st.heat > 0 || q.angry > 0
      if (noise > 4.5 && d < 15 && !blind) { q.angry = 9; if (d > 0.5) q.face = Math.sign(near) }
      if (q.state === 'walk') { if (sees && cross && !me.hurt) { q.state = 'aim'; q.t = 0; sfx('lock') } else if (sees && d < 5) q.face = Math.sign(near) || 1; else { const slow = dim(q.x) ? 0.3 : 1; q.x += q.face * 1.5 * slow * dt; if (q.x > q.b) q.face = -1; if (q.x < q.a) q.face = 1 } }
      else if (q.state === 'aim') { if (!live) { q.state = 'walk' } else if (dim(q.x) || (me.hid && q.t < 0.6) || !level) { q.state = 'walk'; q.t = 0 } else { if (q.t < 0.6 && d > 0.3) q.face = Math.sign(near); if (q.t > 0.95) { q.state = 'kick'; q.t = 0; shots.push({ x: q.x + q.face * 1.2, z: q.z + 1.42, vx: q.face * 40, vz: 0, t: 0, far: 12 }); jolt(0.07, 0); sfx('rifle') } } }
      else if (q.state === 'kick') { if (q.t > 0.8) { q.state = 'walk'; q.t = 0 } }
      else if (q.state === 'stagger') { if (q.t > 1.1) { q.state = 'aim'; q.t = 0.2; q.stagger = null } }
    }
    for (const d of alive()) {
      if (d.dead) { d.dead += dt; d.vz -= 20 * dt; d.y += d.vz * dt; d.x += (d.way || 1) * 2 * dt; if (d.y < (floorAt(d.x, d.y + 1, d.y)?.z ?? -9) + 0.2 && !d.flat && d.dead > 0.2) { d.flat = true; spark(d.x, d.y, 10); sfx('crash') } if (d.dead > 16) { d.dead = 0; d.flat = false; d.y = d.z; d.gone = 1 } continue }
      const blind = dim(d.x); d.gone = Math.max(0, d.gone - dt); if (d.hunt) { d.x += clamp(me.x - d.x, -4.9, 4.9) * dt * (Math.abs(me.x - d.x) > 14 ? 3 : 1); d.z += (me.z + 3.9 - d.z) * dt * 1.5 } else { d.x += d.way * d.v * dt * (blind ? 0.1 : 1); if (d.x > d.b) d.way = -1; if (d.x < d.a) d.way = 1 } d.y = d.z + Math.sin(t * 2.2 + d.x * 0.1) * 0.08
      const under = me.z < d.z - 0.8 && (d.hunt || me.z < 4), wide = 0.22 + (d.z - me.z) * 0.2, sees = live && !blind && !d.gone && !me.hurt && under && Math.abs(me.x - d.x) < wide && !me.hid; d.seen = clamp(d.seen + (sees ? dt / (d.hunt ? 0.75 : 0.5) : -dt * 1.4), 0, 1); if (sees && d.seen > 0.05 && !d.beep) { d.beep = true; sfx('alarm') } if (!d.seen) d.beep = false; if (d.seen >= 1 && !(me.roll > 0)) { d.seen = 0; d.gone = 5; caught('drone', me.x < d.x ? -1 : 1) }
    }
    for (const s of shots) { const n = 3; for (let i = 0; i < n && !s.dead; i++) { s.x += (s.vx * dt) / n; s.z += (s.vz * dt) / n; s.t += (Math.hypot(s.vx, s.vz) * dt) / n; if (s.mine) { if (land(s)) s.dead = true } else if (live && Math.abs(s.x - me.x) < 0.35 && s.z > me.z && s.z < me.z + (me.duck || me.hid ? 1.1 : 1.85)) { if (!safe) { caught('guard', Math.sign(s.vx)); s.dead = true } } if (s.t > s.far) s.dead = true } if (s.dead) spark(s.x, s.z, 3, 0.4) } for (let i = shots.length - 1; i >= 0; i--) if (shots[i].dead) shots.splice(i, 1)
    for (const [x, every] of lv.sparks) if (live && !dim(x) && (t / every) % 1 > 0.62 && Math.abs(me.x - x) < 0.5) { const p = floorAt(x, 3.2, 0); if (p && me.z < p.z + 0.55 && !(me.roll > 0)) caught('wire', me.vx < 0 ? 1 : -1) }
    for (const l of loot) { l.t += dt; if (!l.flat) { l.vz -= 20 * dt; l.x += l.vx * dt; const z = l.z + l.vz * dt, p = l.vz < 0 && floorAt(l.x, l.z, z - 0.25); if (p) { l.z = p.z + 0.25; l.vz *= -0.35; l.vx *= 0.5; if (l.vz < 1) l.flat = true } else l.z = z; if (l.z < lv.sea) l.sunk = true } if (l.t > 0.35 && live && Math.abs(l.x - me.x) < 0.8 && Math.abs(l.z - me.z - 0.8) < 1.2) { l.got = true; if (l.kind === 'box') { sfx('win'); st.on.back?.() } else { sfx('coin'); st.on.coin?.({ v: 8 }) } } else if (l.sunk && l.kind === 'box') st.on.lost?.() }
    for (let i = loot.length - 1; i >= 0; i--) if (loot[i].got || loot[i].sunk || loot[i].t > 25) loot.splice(i, 1)
  }
  function near() { for (const c of crates) if (!c.open && Math.abs(c.x - me.x) < 1.1 && me.z < 3.4) return { k: 'crate', i: c.i, x: c.x }; for (const b of boxes) if (!b.done && Math.abs(b.x - me.x) < 0.8 && me.z < 1.2) return { k: 'power', b, x: b.x }; if (st.rival && !st.rival.met && Math.abs(st.rival.x - me.x) < 2.2 && me.z < 1) return { k: 'rival', x: st.rival.x }; return null }

  // ---- how it all looks
  function paint(P, t, front) {
    const { g, k, sx, sy, seen, actor, glow, pics, black } = P, add = (f) => { g.globalCompositeOperation = 'lighter'; f(); g.globalCompositeOperation = 'source-over' }
    if (!front) {
      for (const c of crates) if (seen(c.x)) { const z = high(c.x), w = 1.35, h = w * pics.crate.height / pics.crate.width; g.globalAlpha = c.open ? 0.55 : 1; g.drawImage(pics.crate, sx(c.x) - w * k / 2, sy(z) - h * k + 0.03 * k, w * k, h * k); g.globalAlpha = 1; if (!c.open) add(() => glow(sx(c.x), sy(z + 0.5), k * 0.9, 'rgba(255,170,80,.22)', 0.6 + 0.3 * Math.sin(t * 3))) }
      for (const b of boxes) if (seen(b.x)) { const h = 1.55, w = h * pics.power.width / pics.power.height; g.drawImage(pics.power, sx(b.x) - w * k / 2, sy(FLOOR + h), w * k, h * k); add(() => { if (!b.done) glow(sx(b.x) - k * 0.2, sy(1.72), k * 0.26, 'rgba(90,255,150,.8)', 0.6 + 0.4 * Math.sin(t * 6)); else if (hash(Math.floor(t * 9)) > 0.7) glow(sx(b.x), sy(1.6), k * 0.9, 'rgba(120,190,255,.7)') }) }
      if (st.rival && !st.rival.met && seen(st.rival.x)) actor(pics.rival, RIVAL.idle + (Math.floor(t * 4) % 6), st.rival.x, FLOOR, me.x < st.rival.x ? -1 : 1); else if (st.rival?.run && st.rival.run < 4) { const r = st.rival; r.run += 1 / 60; r.x += r.way * 0.1; actor(pics.rival, RIVAL.run + (Math.floor(r.run * 13) % 12), r.x, FLOOR, r.way, clamp(3 - r.run, 0, 1)) }
      for (const q of thugs) if (!q.off && q.state !== 'gone' && seen(q.x)) { const n = { wait: THUG.idle + (Math.floor(t * 4) % 6), run: Math.floor(q.t * 13) % 12, flee: Math.floor(q.t * 15) % 12, wind: THUG.wind, slash: q.t < 0.3 ? THUG.slash : THUG.idle, down: THUG.hurt }[q.state], a = q.state === 'down' && q.hard ? clamp(9 - q.t, 0, 1) : q.state === 'wait' ? 0.8 : 1; if (a) actor(pics.thug, n, q.x, q.z, q.state === 'down' ? -q.way : q.face, a, q.state === 'down' ? Math.min(1, q.t * 3.4) : 0); if (q.plant && !q.done && up(q)) add(() => { glow(sx(q.x + q.face * 0.45), sy(q.z + 1.05), k * 0.5, 'rgba(255,60,190,.75)', 0.7 + 0.3 * Math.sin(t * 8)); g.fillStyle = '#ffb3e6'; g.fillRect(sx(q.x + q.face * 0.45) - k * 0.08, sy(q.z + 1.1), k * 0.16, k * 0.11) }); if (q.box) g.drawImage(pics.box, sx(q.x + q.face * 0.42) - k * 0.24, sy(q.z + 1.15), k * 0.48, k * 0.34) }
      for (const q of guards) if (!q.off && seen(q.x, 12)) {
        const n = { walk: Math.floor(t * 9) % 12, aim: GUARD.aim, kick: q.t < 0.14 ? GUARD.kick : GUARD.aim, stagger: GUARD.hurt, down: GUARD.hurt }[q.state], a = q.state === 'down' ? clamp((q.hard ? 9 : 14) - q.t, 0, 1) : 1; if (!a) continue
        const still = q.state === 'walk' && (st.heat === 0 && Math.abs(me.x - q.x) < 5 && !me.hid) && !st.held; actor(pics.guard, still ? GUARD.idle + (Math.floor(t * 4) % 6) : n, q.x, q.z, q.state === 'down' ? -q.way : q.face, a, q.state === 'down' ? Math.min(1, q.t * 3.4) : 0); if (!up(q)) continue
        add(() => { const X = sx(q.x + q.face * 0.12), Y = sy(q.z + 1.83); glow(X, Y, k * 0.34, 'rgba(255,40,20,.8)'); const aim = q.state === 'aim', L = (aim ? 12 : 6.5) * k * q.face, on = !dim(q.x)
          if (aim) { const hard = q.t > 0.6; g.strokeStyle = `rgba(255,50,30,${hard ? 0.95 : 0.35 + 0.3 * Math.sin(t * 50)})`; g.lineWidth = hard ? 2.4 : 1.1; g.beginPath(); g.moveTo(sx(q.x + q.face * 1.15), sy(q.z + 1.42)); g.lineTo(sx(q.x) + L, sy(q.z + 1.42)); g.stroke() } else if (on && q.state === 'walk') { const f = g.createLinearGradient(X, 0, X + L, 0); f.addColorStop(0, `rgba(255,${st.heat ? '70,40' : '214,170'},.26)`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + L, Y - k * 0.5); g.lineTo(X + L, Y + k * 1.75); g.fill() } })
      }
      for (const l of loot) if (seen(l.x)) { if (l.kind === 'box') { add(() => glow(sx(l.x), sy(l.z), k * 0.9, 'rgba(255,190,90,.6)', 0.7 + 0.3 * Math.sin(t * 9))); g.drawImage(pics.box, sx(l.x) - k * 0.27, sy(l.z + 0.2), k * 0.54, k * 0.38) } else g.drawImage(pics.coin, (Math.floor(l.t * 12) % 8) * 75, 0, 75, 75, sx(l.x) - k * 0.19, sy(l.z) - k * 0.19, k * 0.38, k * 0.38) }
      return
    }
    for (const d of alive()) if (seen(d.x, 3)) { const X = sx(d.x), Y = sy(d.y), L = d.hunt ? d.z - me.z + 0.2 : d.y - 0.4, r = (0.3 + L * 0.2) * k; if (!d.dead && !dim(d.x) && !d.gone) add(() => { const q = g.createLinearGradient(0, Y, 0, Y + L * k), a = 0.2 + d.seen * 0.5; q.addColorStop(0, `rgba(255,${60 - d.seen * 40},40,${a})`); q.addColorStop(1, `rgba(255,40,20,${a * 0.22})`); g.fillStyle = q; g.beginPath(); g.moveTo(X - k * 0.05, Y + k * 0.1); g.lineTo(X + k * 0.05, Y + k * 0.1); g.lineTo(X + r, Y + L * k); g.lineTo(X - r, Y + L * k); g.fill(); glow(X, Y + k * 0.09, k * 0.5, 'rgba(255,60,30,.8)', 0.6 + 0.4 * Math.sin(t * 9)) }); if (d.flat) continue; g.save(); g.translate(X, Y); if (d.dead) g.rotate(d.dead * 5); g.drawImage(pics.drone, -k * 0.8, -k * 0.42, k * 1.6, k * 0.8); g.restore() }
    add(() => { for (const s of shots) { const L = Math.min(1.5, s.t), a = Math.atan2(s.vz, s.vx), X = sx(s.x), Y = sy(s.z), q = g.createLinearGradient(X - Math.cos(a) * L * k, Y + Math.sin(a) * L * k, X, Y); q.addColorStop(0, 'rgba(255,170,70,0)'); q.addColorStop(1, s.mine ? 'rgba(255,236,190,1)' : 'rgba(255,90,60,1)'); g.strokeStyle = q; g.lineWidth = k * 0.045; g.beginPath(); g.moveTo(X - Math.cos(a) * L * k, Y + Math.sin(a) * L * k); g.lineTo(X, Y); g.stroke() }
      if (me.shot > 0.23) { const X = sx(me.x + me.face * 0.98), Y = sy(me.z + (me.duck ? 1.02 : 1.44)); glow(X, Y, k * 4.4, 'rgba(255,170,80,.42)'); glow(X, Y, k * 0.62, 'rgba(255,244,210,1)') } for (const q of guards) if (q.state === 'kick' && q.t < 0.07) { const X = sx(q.x + q.face * 1.3), Y = sy(q.z + 1.42); glow(X, Y, k * 4, 'rgba(255,110,60,.45)'); glow(X, Y, k * 0.6, 'rgba(255,230,200,1)') } })
  }
  reset()
  return { update, paint, attack, near, reset, dim, cut, opened: (list) => { for (const c of crates) c.open = list.includes(c.i) }, thugs, guards, drones, shots, loot, get noise() { return noise } }
}
