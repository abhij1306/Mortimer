// One night: the safehouse, the street, the tables, the way out, and the bill. The server keeps the money; this page shows it and sends what you do.
import { el, svg, num, signed, tone, paint, call, chips, card } from '/city/kit.js'
import { street } from '/city/street.js'
import { sfx, wake, rainfall, mumble } from '/city/sound.js'

const $ = (q) => document.querySelector(q), app = $('#app'), body = document.body, rs = (n) => `₹${num(n)}`, clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`, wait = (ms) => new Promise((r) => setTimeout(r, ms)), pct = (x) => `${Math.round(x * 100)}%`
const MOD = { delay: 'Feed delay', visor: 'Card visor', mask: 'Second face', lens: 'Hidden lens', magnet: 'Magnet' }, HEAT = ['Unseen', 'Watched', 'Flagged', 'Hunted']
let v = null, at = 0, st = null, eyes = null, busy = null, panel = null, fresh = () => ({ coins: 0, kala: 0, taken: [], shots: 0, puffs: 0, guards: 0, drones: 0, cut: false, back: false, lost: false }), sent = fresh(), lastPost = 0, told = 0, spoke = ''
if (matchMedia('(pointer:coarse)').matches) body.classList.add('touch')

// ---- talking to the server, one thing at a time
const news = () => sent.coins || sent.kala || sent.shots || sent.puffs || sent.guards || sent.drones || sent.cut || sent.back || sent.lost
async function ask(go, more = {}) {
  while (busy) await busy; const x = { ...sent, taken: sent.taken }; let ok; busy = new Promise((r) => (ok = r))
  try { const outside = v?.where === 'street' && go !== 'look'; if (outside && go !== 'street' && news()) { sent = fresh(); take(await call({ do: 'shift', go: 'street', ...x, x: st.me.x, z: st.me.z })) } const r = await call({ do: 'shift', go, ...more }); take(r); return r } catch (e) { say(e.message, 'bad'); return null } finally { busy = null; ok() }
}
function take(r) {
  const was = v; v = r; at = Date.now(); if (!r.on) return; Object.assign(st, { heat: r.alarm, greed: Math.min(3, r.tables), rich: r.chips > 0, bounty: r.bounty, dark: r.dark && { ...r.dark, set: performance.now() }, ammo: Math.max(0, r.ammo - sent.shots) }); if (r.where === 'street') { st.war.opened(r.opened); const q = r.rival, x = q && st.lv.meet?.[q.at]; if (q && x != null) st.rival = { ...(st.rival?.x0 === x ? st.rival : { x, x0: x }), met: q.met || (st.rival?.x0 === x && st.rival.met), says: q.says } }
  if (r.mono && r.mono.says !== spoke && r.where === 'street') { spoke = r.mono.says; say([el('b', {}, 'MONOLITH'), r.mono.says], 'mono', 6500); sfx('eye') } if (was?.on && r.alarm > was.alarm) sfx('alarm'); if (r.where === 'over' && was?.where !== 'over' && was?.on) ending(r); hud()
}
const report = (caught) => { const x = sent; sent = fresh(); lastPost = Date.now(); return ask('street', { ...x, x: +st.me.x.toFixed(2), z: +st.me.z.toFixed(2), ...(caught ? { caught } : {}) }) }

// ---- what hangs over the street
const cash = el('div', { class: 'cash n' }), under = el('p'), time = el('div', { class: 'time n', role: 'timer' }), due = el('p'), head = el('header', { class: 'hud', hidden: true }, el('div', {}, cash, under), el('div', {}, time, due)), said = el('div', { class: 'says', role: 'status' }), side = el('div', { class: 'side' }), act = el('button', { class: 'act', type: 'button', hidden: true, onclick: () => use() })
const pad = (key, d, name) => { const b = el('button', { type: 'button', 'aria-label': name }, svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d }))); const on = (e) => { e.preventDefault(); wake(); b.setPointerCapture?.(e.pointerId); b.classList.add('on'); st.press(key, true) }, off = () => { b.classList.remove('on'); st.press(key, false) }; b.onpointerdown = on; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = (e) => e.preventDefault(); return b }
const pads = el('div', { class: 'pads', hidden: true }, el('div', {}, pad('left', 'M15 4 7 12l8 8', 'Left'), pad('down', 'M4 9l8 8 8-8', 'Duck'), pad('right', 'M9 4l8 8-8 8', 'Right')), el('div', { class: 'moves' }, pad('roll', 'M19 12a7 7 0 1 1-3-5.7M16 2v5h-5', 'Roll'), pad('hit', 'M12 3v5M12 16v5M3 12h5M16 12h5M12 11.9v.2', 'Shoot or swing'), pad('jump', 'M4 15l8-8 8 8', 'Jump')))
let sayTimer = 0; function say(words, kind = '', ms = 3200) { said.replaceChildren(el('p', { class: kind }, words)); clearTimeout(sayTimer); sayTimer = setTimeout(() => said.replaceChildren(), ms) }
const heat = (n) => { const e = [25, 55, 85, 100]; return el('span', { class: 'heat', 'aria-label': `Heat ${n} of 100` }, [0, 25, 55].map((a, i) => el('i', {}, el('u', { style: `width:${Math.max(0, Math.min(1, (n - a) / (e[i] - a))) * 100}%` })))) }
function hud() {
  const out = v?.on && (v.where === 'street' || v.where === 'table'); head.hidden = !out; if (!out) return; const f = v.floor, rc = v.rc + (v.where === 'street' ? sent.coins : 0)
  paint(cash, [f ? f.stack : rc, !!f], () => (f ? [el('span', { style: 'color:var(--bone)' }, num(f.stack)), el('small', {}, 'chips')] : [rs(rc)]))
  paint(under, [v.chips, v.kala + sent.kala, v.greed, v.debt, !!f, f?.had, f?.stack, v.gun, st.ammo], () => [f ? el('span', { class: tone(f.stack - f.had) }, `${signed(f.stack - f.had)} at this table`) : v.chips ? el('span', {}, `${num(v.chips)} chips `) : '', !f && v.kala + sent.kala ? el('span', { class: 'kala' }, ` ${v.kala + sent.kala} Kala `) : '', v.greed > 1 ? el('span', { class: 'times' }, `×${v.greed}`) : '', !f && v.gun ? el('span', { class: 'ammo', 'aria-label': `${st.ammo} bullets` }, st.ammo ? Array.from({ length: Math.min(18, st.ammo) }, () => el('i')) : 'No bullets') : ''])
  paint(due, [v.tax, v.heat, v.alarm], () => [`Tax ${rs(v.tax)} `, el('br'), `${HEAT[v.alarm]} `, heat(v.heat)])
}
const left = () => Math.max(0, v.left - (Date.now() - at))
setInterval(() => { if (!v?.on || head.hidden) return; const ms = left(); time.textContent = clock(ms); time.classList.toggle('late', ms < 60000); if (ms < 60000 && told !== v.shift) { told = v.shift; say('One minute to dawn. The city is going down.', 'bad', 4500); sfx('bell') } if (ms <= 0 && !busy) ask('look') }, 200)

// ---- the street
function prices() {
  const q = v?.where === 'street' && !panel ? st.near : null; if (!q) { act.hidden = true; return } const rc = v.rc + sent.coins, W = { crate: () => ['Break it open', 'Makes noise'], power: () => ['Cut the power', '12 seconds of dark, more heat'], rival: () => ['Vulture', v.rival?.last ? 'You have met' : 'Another agent'], lift: () => [DELHI ? 'VIP line' : 'Skywalk', `${rs(v.toll)}${v.gun ? `, gun check ${pct(v.scan)}` : ''}`, rc < v.toll], market: () => ['Exchange', v.tables >= v.seats ? 'No seat for you tonight' : 'Trade live, up or down', v.tables >= v.seats], poker: () => ['Poker', v.tables >= v.seats ? 'No seat for you tonight' : 'Three rivals who think', v.tables >= v.seats], high: () => ['High table', v.tables >= v.seats ? 'No seat for you tonight' : rc < 400 ? 'From ₹400' : 'Monolith plays here itself', v.tables >= v.seats || rc < 400], jack: () => ['Blackjack', v.tables >= v.seats ? 'No seat for you tonight' : 'Against the House', v.tables >= v.seats], terminal: () => ['Cash out', v.chips ? `Monolith keeps ${pct(v.cut)} of winnings` : 'You have no chips', !v.chips], broker: () => ['The broker', v.chips ? 'Keeps 5%. Sometimes runs' : 'You have no chips', !v.chips], train: () => [DELHI ? 'Last metro home' : 'Last local home', rs(v.fare), rc < v.fare], home: () => ['Go in', v.chips ? 'Chips don’t open this door' : `Tax tonight ${rs(v.tax)}`, false] }[q.k]
  act.hidden = false; act.q = q; paint(act, [q.k, W()], () => { const [a, b, off] = W(); act.disabled = !!off; return [a, el('small', {}, b)] })
}
async function use() {
  const q = act.q; if (!q || act.disabled || act.hidden || panel) return; wake(); const n = st.me
  if (q.k === 'lift') { const r = await ask('toll'); if (r?.where === 'street') { st.up(q.i); if (r.note) say(`The gate scanned you. It took ${[r.note.gun && 'your gun', r.note.scan && `${r.note.scan} Kala Data`].filter(Boolean).join(' and ')}.`, 'bad') } }
  if (q.k === 'crate') crack(q); if (q.k === 'power') st.war.cut(q.b); if (q.k === 'rival') meeting()
  if (['market', 'jack', 'poker', 'high'].includes(q.k)) buyin(q.k)
  if (q.k === 'terminal') { const hot = v.alarm === 3; sheet(el('h2', {}, 'Clearing terminal'), facts([['Chips', num(v.chips)], ['Your own money in them', num(v.stake)], [`Monolith keeps ${pct(v.cut)} of the rest`, `−${num(Math.max(0, v.chips - v.stake) * v.cut)}`], v.debt && ['Then 40% for your debt', `up to −${num(v.debt)}`]]), hot && el('p', { class: 'bad' }, 'You are hunted. The terminal will know your face and keep everything.'), foot(() => swap('terminal'), ['Cash out', `about ${rs(quote(v.cut))}`])) }
  if (q.k === 'broker') sheet(el('h2', {}, 'The broker'), el('p', { class: 'lead' }, 'He takes 5%, asks nothing and tells nobody. About one time in ten he takes half and is gone.'), facts([['Chips', num(v.chips)], ['His 5% of winnings', v.chips - v.stake > 10 ? `−${num((v.chips - v.stake) * 0.05)}` : 'Nothing, you won nothing']]), foot(() => swap('broker'), ['Hand him the case', `about ${rs(v.stake > v.chips ? v.chips : v.stake + (v.chips - v.stake) * 0.95)}`]))
  if (q.k === 'train' || q.k === 'home') { const go = () => { shut(); ask(q.k === 'train' ? 'ride' : 'home') }; if (v.chips) sheet(el('h2', {}, 'You still hold chips'), el('p', { class: 'lead' }, `${num(v.chips)} chips are worth nothing at home. Monolith will take them at the door.`), foot(go, ['Go home anyway'])); else go() }
}
const quote = (cut) => { const out = Math.min(v.chips, v.stake) + Math.max(0, v.chips - v.stake) * (1 - cut); return out - Math.min(v.debt, out * 0.4) }
async function swap(where) { shut(); const r = await ask('cash', { where }), c = r?.note?.cash; if (!c) return; if (c.robbed) { sfx('lose'); say(where === 'broker' ? `He ran with ${rs(c.robbed)}. You keep ${rs(c.out)}.` : `The terminal knew your face. ${rs(c.robbed)} seized.`, 'bad', 5000) } else { sfx('win'); say(`${rs(c.out)} in your pocket.${c.kept ? ` ${rs(c.kept)} went to your debt.` : ''}`, 'rc', 4000) } }

/** A lock takes a moment, and everybody hears it. */
async function crack(q) {
  if (st.held) return; st.held = true; st.let(); sfx('crash'); await wait(260); sfx('crash'); await wait(420); const r = await ask('crack', { i: q.i }); st.held = !!panel || v?.where !== 'street'; const c = r?.note?.crate; if (!c) return
  sfx(c.alarm ? 'alarm' : c.kala ? 'shard' : 'coin'); say(c.rc ? `${rs(c.rc)} in small notes.` : c.ammo ? `${c.ammo} bullets.` : c.kala ? 'Kala Data, sewn into the lining.' : 'Empty, and wired to an alarm.', c.alarm ? 'bad' : c.kala ? 'kala' : 'rc')
}
/** Vulture has already chosen. Now it is his turn, and neither can take it back. */
function meeting() {
  const l = v.rival?.last, was = l && `Last time ${l.you === 'rob' ? 'you robbed him' : 'you shared'}${l.him === 'rob' ? (l.you === 'rob' ? ', and he drew too' : ' and he robbed you') : l.you === 'rob' ? '' : ' and so did he'}.`, go = async (how) => {
    shut(); st.held = true; const r = await ask('meet', { how }), m = r?.note?.met; st.held = v?.where !== 'street'; if (!m) return; Object.assign(st.rival, { met: true, run: 0.01, way: st.me.x < st.rival.x ? 1 : -1 }); const bad = m.lost > 0; sfx(m.you === 'rob' && m.him === 'rob' ? 'shot' : bad ? 'hit' : m.you === 'walk' ? 'step' : 'win')
    say({ walk: 'You walk on. He lets you.', shareshare: `You both opened your cases. ${rs(m.rc)} and one Kala Data.`, robshare: `He was holding out his hand. You took ${rs(m.rc)}. He will remember.`, sharerob: `He was never going to share. ${num(m.lost)} gone.`, robrob: `You both drew. It cost you ${num(m.lost)}${m.shots ? ' and a bullet' : ''}, and got nobody anything.` }[m.you === 'walk' ? 'walk' : m.you + m.him], bad ? 'bad' : 'rc', 5200)
  }
  sheet(el('h2', {}, 'Vulture'), el('p', { class: 'lead quote' }, `“${v.rival?.says ?? ''}”`), el('p', {}, `Another agent, working the same streets.${was ? ` ${was}` : ''} You both choose at the same moment, and he has already made up his mind.`), facts([['You both share', '+₹90 and Kala Data'], ['You rob, he shares', '+₹200'], ['You share, he robs', 'You lose a fifth', 'bad'], ['You both rob', 'You both bleed', 'bad']]),
    el('div', { class: 'foot' }, el('div', { class: 'row' }, el('button', { class: 'go', type: 'button', onclick: () => go('share') }, 'Share'), el('button', { class: 'go rob', type: 'button', onclick: () => go('rob') }, 'Rob him')), el('button', { type: 'button', onclick: () => go('walk') }, 'Walk on')))
}

// ---- panels
function sheet(...kids) { shut(); st.held = true; st.let(); said.replaceChildren(); panel = el('section', { class: 'sheet' }, kids); app.append(panel); act.hidden = true; pads.hidden = true; panel.querySelector('.go')?.focus({ preventScroll: true }); return panel }
function shut() { panel?.remove(); panel = null; if (v?.where === 'street') { st.held = false; pads.hidden = false } }
const facts = (list) => el('div', { class: 'facts' }, list.filter(Boolean).map(([a, b, c]) => el('div', {}, el('span', {}, a), el('span', { class: `n ${c || ''}` }, b)))), foot = (go, [a, b], back = 'Not now') => el('div', { class: 'foot row' }, back && el('button', { type: 'button', onclick: shut }, back), el('button', { class: 'go', type: 'button', onclick: go }, a, b && el('small', {}, b)))
function buyin(game) {
  const [title, words] = { market: ['The Exchange', 'News moves the price a few seconds late. Bet on up or down, and get out before it turns.'], jack: ['Blackjack', 'Closest to 21 wins. The House stops at 17. Blackjack pays 3 to 2.'], poker: ['Poker', 'No-limit Hold’em against three agents who think, bluff and remember. Get up between hands, or lose what is in the pot.'], high: ['The high table', 'Monolith sits here itself, and it can afford anything. Blinds are double. You need ₹400 or more.'] }[game], least = game === 'high' ? 400 : 50
  let part = 0.5; const most = v.rc + sent.coins, n = () => Math.floor(most * part), box = sheet(el('h2', {}, title), el('p', { class: 'lead' }, words), v.greed > 1 && el('p', {}, el('span', { class: 'times' }, `×${v.greed}`), ' on whatever you win here, for staying out.'), v.alarm > 0 && el('p', { class: 'bad' }, ['', 'You are watched. The odds lean a little.', 'You are flagged. The odds lean, and leaving costs ₹60.', 'You are hunted. This table is against you.'][v.alarm]))
  const row = el('div', { class: 'row' }), deal = el('div', { class: 'foot row' }); box.append(row, deal); const draw = () => { row.replaceChildren(...[[0.25, 'A quarter'], [0.5, 'Half'], [1, 'Everything']].map(([x, t]) => el('button', { type: 'button', 'aria-pressed': String(part === x), onclick: () => { part = x; draw() } }, t))); deal.replaceChildren(el('button', { type: 'button', onclick: shut }, 'Not now'), el('button', { class: 'go', type: 'button', disabled: n() < least, onclick: () => enter(game, n()) }, n() < least ? `You need ₹${least}` : `Buy ${num(n())} chips`)) }; draw()
}
/** A short dark, and then somewhere else. */
async function through(f) { $('#black').classList.add('on'); await wait(300); try { await f() } finally { $('#black').classList.remove('on') } }
async function enter(game, buy) { shut(); sfx('door'); await through(async () => { const r = await ask('sit', { game: game === 'high' ? 'poker' : game, buy, high: game === 'high' }); if (r?.where === 'table') await table() }) }

// ---- the tables, through his eyes
let poll = 0
async function table() {
  const kind = v.floor.kind; st.held = true; st.let(); pads.hidden = act.hidden = true; if (eyes === null) { try { const m = await import('/city/rooms.js'); eyes = await m.rooms($('#room')) } catch (e) { console.error(e); eyes = false } }
  const desk = kind === 'market' ? trading() : kind === 'poker' ? poker() : cards(); app.append(desk.box); if (eyes) { eyes.enter(kind); body.classList.add('inside'); st.asleep = true; const fit = () => eyes.pad(0, desk.box.offsetHeight * 0.8); desk.fit = fit; requestAnimationFrame(fit) }
  const draw = () => { if (v.where !== 'table' || !v.floor) return; desk.draw(v.floor); desk.fit?.(); hud() }, look = async () => { if (v.where !== 'table') return leave(); if (!busy) await ask('look'); if (v.where !== 'table') return leave(); draw(); poll = setTimeout(look, 600) }
  desk.send = async (go, x) => { const r = await ask(go, x); draw(); return r }
  desk.up = async () => { clearTimeout(poll); const r = await ask('rise'); if (r) { await leave(); const n = r.note?.rose; if (n && r.where === 'street') { sfx(n.won > 0 ? 'win' : 'door'); say(n.won > 0 ? [`You won ${num(n.won)}.`, n.paid > n.won ? ` Greed made it ${num(n.paid)}.` : '', n.fee ? ` The door cost ${rs(n.fee)}.` : ''] : n.won < 0 ? `You lost ${num(-n.won)}.` : 'Nothing won, nothing lost.', n.won < 0 ? 'bad' : '', 4200) } } }
  let gone = false; async function leave() { if (gone) return; gone = true; clearTimeout(poll); const back = () => { desk.box.remove(); desk.gone?.(); body.classList.remove('inside'); st.asleep = false; eyes?.enter(null); if (v.where === 'street') { st.held = false; pads.hidden = false; st.me.hurt = 1.6 } hud() }; if (v.where === 'street') await through(back); else back() }
  draw(); poll = setTimeout(look, 500)
}
const flat = (x) => (eyes ? null : x), power = (f) => { if (eyes) eyes.power = f.dark ? 0.03 : f.soon && Date.now() % 700 < 330 ? 0.35 : 1 }
const outage = (f) => (f.dark ? el('p', { class: 'alarm' }, f.last?.dark ? `The power is gone, and your ${num(-f.last.gain)} with it` : 'The power is out') : f.soon ? el('p', { class: 'alarm' }, 'The lights are failing. Get out of your trade') : null)
function trading() {
  const warn = el('div'), news = el('div', { class: 'news' }), acts = el('div', { style: 'display:grid;gap:.5rem' }), me = { box: el('div', { class: 'desk' }, warn, news, acts) }; let part = 0.25, last = null; const gain = el('p', { class: 'gain n' }), ahead = el('p', { class: 'kala word' }); me.box.insertBefore(ahead, acts)
  me.draw = (f) => {
    const m = f.market, p = m.price, pos = m.pos; if (eyes) eyes.room('market').show(m, p[Math.max(0, p.length - 31)]); power(f); if (f.dark && last !== 'dark') sfx('plug'); last = f.dark ? 'dark' : ''
    ahead.hidden = !f.ahead; ahead.textContent = `You see 3 seconds ahead. ${f.ahead} left`; if (pos) { gain.textContent = signed(pos.gain); gain.className = `gain n ${tone(pos.gain)}` }
    paint(warn, [f.dark, f.soon, f.last?.dark], () => outage(f)); paint(news, [m.news, !eyes && p.at(-1)], () => [flat(el('p', {}, el('b', {}, p.at(-1).toFixed(2)))), ...(m.news.length ? [...m.news].reverse().map((x) => el('p', { class: x.kind }, x.words)) : [el('p', { class: 'dim' }, 'No news yet.')])])
    paint(acts, [pos && [pos.side, pos.stake, pos.entry], part, !pos && f.free, f.dark, v.mods.includes('delay'), f.last], () => {
      const cheat = v.mods.includes('delay') ? el('button', { type: 'button', class: 'kala', onclick: () => { sfx('shard'); me.send('cheat', { mod: 'delay' }) } }, 'Use the feed delay') : null, out = el('button', { type: 'button', class: 'plain', onclick: () => me.up() }, 'Get up')
      if (pos) return [el('div', { class: 'open' }, el('p', {}, `${num(pos.stake)} on ${pos.side > 0 ? 'up' : 'down'}, from ${pos.entry.toFixed(2)}`), gain), el('button', { class: 'go', type: 'button', onclick: async () => { const r = await me.send('sell'); if (r) sfx(r.floor?.last?.gain > 0 ? 'win' : 'chip') } }, 'Get out now')]
      const n = Math.floor(f.free * part); return [el('div', { class: 'line' }, el('p', { class: 'dim' }, f.last && !f.last.dark ? [`Last trade `, el('b', { class: tone(f.last.gain) }, signed(f.last.gain))] : `A 1% move is ${m.lever}% of your stake. Getting in costs ${m.gap}%.`), out), cheat, el('div', { class: 'row' }, [[0.1, '10%'], [0.25, '25%'], [0.5, 'Half'], [1, 'All']].map(([x, t]) => el('button', { type: 'button', 'aria-pressed': String(part === x), onclick: () => { part = x; acts.key = ''; me.draw(v.floor) } }, t))), el('div', { class: 'row' }, ['up', 'down'].map((s) => el('button', { type: 'button', class: `bet ${s}`, disabled: n < 20 || f.dark, onclick: () => { sfx('chip'); me.send('order', { side: s, stake: n }) } }, `${num(n)} on ${s}`)))]
    })
  }
  return me
}
function cards() {
  const count = el('div', { class: 'count' }), word = el('p', { class: 'word', role: 'status' }), acts = el('div', { style: 'display:grid;gap:.6rem' }), me = { box: el('div', { class: 'desk' }, count, word, acts) }; let bet = 50, seen = '', ended = 0
  me.draw = (f) => {
    const j = f.jack; if (eyes) { eyes.power = 1; eyes.room('jack').show(j) } const k = j && `${j.id}:${j.me.length}`; if (k && k !== seen) { seen = k; sfx('card') } if (j?.done && ended !== j.id) { ended = j.id; setTimeout(() => sfx(j.gain > 0 ? 'win' : j.gain < 0 ? 'lose' : 'chip'), 450) }
    const face = (c) => (c == null ? '?' : ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][c >> 2] + '♣♦♥♠'[c & 3]); paint(count, [j?.him, j?.me, j?.his, f.see], () => (j ? [el('span', {}, 'House ', el('b', {}, j.his ?? j.him.map(face).join(' '))), el('span', {}, 'You ', el('b', {}, j.mine), !eyes && ` ${j.me.map(face).join(' ')}`)] : []))
    paint(word, [j?.done && j.id, j?.done && j.gain], () => (j?.done ? [`${j.how} `, el('b', { class: tone(j.gain) }, signed(j.gain))] : []))
    paint(acts, [j?.done, j?.id, j?.double, bet, f.free, v.mods.includes('visor'), f.see], () => {
      const cheat = v.mods.includes('visor') ? el('button', { type: 'button', class: 'kala', onclick: () => { sfx('shard'); me.send('cheat', { mod: 'visor' }) } }, 'Use the card visor') : f.see ? el('p', { class: 'kala word' }, `You see the House’s hidden card. ${f.see} ${f.see === 1 ? 'hand' : 'hands'} left`) : null
      if (j && !j.done) return [cheat, el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => me.send('hit') }, 'Hit'), el('button', { type: 'button', onclick: () => me.send('stand') }, 'Stand'), j.double && el('button', { type: 'button', onclick: () => me.send('double') }, `Double to ${num(j.bet * 2)}`))]
      return [cheat, chips([20, 50, 100, 200], () => bet, (n) => { bet = n; acts.key = ''; me.draw(v.floor) }, 'Bet'), el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => me.up() }, 'Get up'), el('button', { class: 'go', type: 'button', disabled: f.free < bet, onclick: () => me.send('deal', { stake: bet }) }, f.free < bet ? 'Not enough chips' : `Deal for ${num(bet)}`))]
    })
  }
  return me
}

function poker() {
  const fuse = el('i', { class: 'fuse' }), acts = el('div', { style: 'display:grid;gap:.45rem' }), felt = el('div', { class: 'felt', hidden: !!eyes }), tags = el('div', { class: 'tags' }), state = el('p', { class: 'dim' }), up = el('button', { type: 'button', class: 'plain', onclick: () => me.up() }, 'Get up'), box = el('div', { class: 'desk cards' }, fuse, felt, el('div', { class: 'line' }, state, up), acts), heads = new Map(), me = { box }; let heard = 0, shown = 0, boarded = 0, over = 0, f = null, got = 0, live = true; app.append(tags); if (eyes) eyes.power = 1
  const nameOf = (s) => (s.name === 'Mortimer' ? 'You' : s.name), D = (h, s) => h.seats[h.btn] === s && el('u', { title: 'Dealer' }, 'D')
  const result = (h) => { const w = h.seats.filter((s) => s.won), one = w.length === 1 && w[0].name === 'Mortimer'; return `${w.map(nameOf).join(' and ')} ${w.length > 1 || one ? 'win' : 'wins'} ${num(w.reduce((a, s) => a + s.won, 0))}${h.shown ? ` with ${w[0].has}` : ''}` }
  const head = (h, words) => el('p', { class: 'have' }, el('span', {}, words), el('span', {}, 'Pot ', el('b', {}, num(h.pot))))
  function place() { if (!live) return; requestAnimationFrame(place); if (f?.hand?.can && f.hand.left) fuse.style.width = `${Math.max(0, f.hand.left - (performance.now() - got)) / 250}%`; else fuse.style.width = 0; if (!eyes) return; for (const [name, t] of heads) { const p = eyes.see(eyes.room('poker').head(name)); t.x.style.visibility = p ? 'visible' : 'hidden'; if (p) { const w = t.x.offsetWidth / 2; t.x.style.transform = `translate(${Math.min(innerWidth - w * 2 - 6, Math.max(6, p[0] - w))}px, ${p[1]}px)` } } }
  requestAnimationFrame(place); me.gone = () => { live = false; tags.remove() }
  me.draw = (now) => {
    f = now; got = performance.now(); const h = f.hand, room = eyes && eyes.room('poker'), them = h ? h.seats.filter((_, i) => i !== h.me) : []; if (f.closed) return void me.up()
    if (room) { room.show(h); for (const [name, t] of heads) if (!them.some((s) => s.name === name)) { t.x.remove(); heads.delete(name) } }
    if (h) { if (h.n !== shown || h.board.length > boarded) sfx('card'); shown = h.n; boarded = h.board.length; if (h.done && h.n !== over) { over = h.n; const m = h.seats[h.me]; if (m.won) sfx('win'); else if (h.shown && m.in) sfx('lose') } }
    for (const s of them) { let t = heads.get(s.name); if (!t) { t = { x: el('div', { class: 'tag3' }), till: 0 }; tags.append(t.x); heads.set(s.name, t) } }
    for (const t of f.talk) if (t.id > heard) { heard = t.id; const x = heads.get(t.who); if (x) { x.quote = t.words; x.till = Date.now() + 6500; room?.say?.(t.who); mumble(t.who, t.words) } }
    for (const s of them) { const t = heads.get(s.name), quote = t.till > Date.now() ? t.quote : '', turn = !h.done && h.seats[h.turn] === s, did = h.done && h.shown && s.in ? s.has : turn ? 'thinking' : s.allin ? 'all in' : s.did || (s.in ? '' : 'folded'); paint(t.x, [s, quote, turn, h.done, h.btn], () => [el('b', {}, s.name, D(h, s)), !(h.done && s.cards) && el('span', { class: 'n' }, num(s.stack)), s.cards && el('span', { class: 'two3' }, s.cards.map((c) => card(c))), quote ? el('q', {}, quote) : did && el('span', { class: 'did3' }, did)]); t.x.className = `tag3 ${s.in ? '' : 'out'} ${turn ? 'turn' : ''} ${h.done && s.won ? 'won' : ''}` }
    if (!eyes && h) paint(felt, [h.board, h.seats[h.me].cards, h.pot], () => [el('div', {}, h.board.length ? h.board.map((c) => card(c)) : el('span', { class: 'dim' }, 'No cards on the table yet')), el('div', {}, h.seats[h.me].cards.map((c) => card(c)))])
    const can = h?.can; state.textContent = can ? 'Your turn' : !h ? 'Shuffling' : h.done ? 'Next hand in a moment' : `${h.seats[h.turn]?.name ?? 'The dealer'} is thinking`
    paint(acts, [h?.n, h?.done, !!can, !can && [h?.turn, h?.pot], can?.owe, can?.min, h?.mine, v.mods.includes('lens'), f.see], () => {
      const cheat = v.mods.includes('lens') ? el('button', { type: 'button', class: 'kala', onclick: () => { sfx('shard'); me.send('cheat', { mod: 'lens' }) } }, 'Use the hidden lens') : f.see ? el('p', { class: 'kala word' }, `You see one rival’s cards. ${f.see} ${f.see === 1 ? 'hand' : 'hands'} left`) : null
      if (!can) return [cheat, h && head(h, h.done ? result(h) : h.seats[h.me].in ? `You have ${h.mine}` : 'You folded')]
      let to = can.min; const go = (move, x) => { if (move !== 'fold') sfx('chip'); return me.send('move', { move, n: h.n, to: x }) }, mine = h.seats[h.me], sizes = [[0.5, 'Half pot'], [1, 'Pot']].map(([x, t]) => [Math.round((h.pot + can.owe) * x + Math.max(...h.seats.map((s) => s.bet))), t]).filter(([x]) => x >= can.min && x < can.max)
      const big = el('button', { class: 'go', type: 'button', onclick: () => go('raise', to) }), range = el('input', { type: 'range', min: can.min, max: can.max, step: 5, value: can.min, 'aria-label': 'How much to raise to' }), set = (x) => { to = Math.min(can.max, Math.max(can.min, Math.round(x))); if (can.max - to < 5) to = can.max; range.value = to; big.replaceChildren(to === can.max ? 'All in ' : h.street && !can.owe ? 'Bet ' : 'Raise to ', num(to)) }; range.oninput = () => set(+range.value); set(to)
      return [cheat, head(h, `You have ${h.mine}`), can.raise && el('div', { class: 'size' }, range, sizes.map(([x, t]) => el('button', { type: 'button', onclick: () => set(x) }, t)), el('button', { type: 'button', onclick: () => set(can.max) }, 'All in')), el('div', { class: 'row' }, !can.check && el('button', { type: 'button', onclick: () => go('fold') }, 'Fold'), el('button', { type: 'button', onclick: () => go('call') }, can.check ? 'Check' : `Call ${num(can.owe)}${can.owe === mine.stack ? ' (all in)' : ''}`), can.raise && big)]
    })
  }
  return me
}

// ---- before and after
function cover() { st.risen = 1; st.place(34.6, 0.9); st.on.idle = true; const p = sheet(el('h1', { class: 'big' }, 'Mortimer'), el('p', { class: 'lead' }, 'Mumbai lies under the sea by day. At night Monolith, the last AI company, lifts it out, lights the tables and waits. It prints the money. What it wants is to watch you want it.'), el('p', { class: 'lead' }, 'Air, trains and sleep all have a price. Pay your living tax by dawn.'), el('div', { class: 'foot' }, el('button', { class: 'go', type: 'button', onclick: async () => { wake(); const r = await ask('begin'); if (r) through(home) } }, 'Start your first night')), el('p', { class: 'dim links' }, 'Free, play money only. ', el('a', { href: 'https://github.com/abhij1306/Mortimer' }, 'The code'), el('a', { href: '/old' }, 'His old desk'))); p.classList.add('cover') }
function home() {
  st.hide = false; st.held = true; st.risen = 0; st.sink = 0; st.rival = null; st.reset(v.shift); st.place(st.lv.home, 0.5); st.me.face = 1; const f = v.forecast, WHAT = { mumbai: 'Trading, blackjack', delhi: 'Poker' }; let carry = v.rc, mods = []; const keep = el('span'), row = el('div', { class: 'mods' }), range = el('input', { type: 'range', min: 0, max: v.rc, step: 10, value: v.rc, 'aria-label': 'How much to carry', oninput: (e) => { carry = +e.target.value >= v.rc - 9 ? v.rc : +e.target.value; draw() } })
  const draw = () => { keep.replaceChildren('Carry ', el('b', { class: 'rc' }, rs(carry)), `, leave ${rs(v.rc - carry)} in the vault`); row.replaceChildren(...Object.entries(v.shop).map(([k, m]) => { const on = mods.includes(k), spent = mods.reduce((n, x) => n + v.shop[x].kala, 0); return el('button', { type: 'button', class: 'mod', 'aria-pressed': String(on), disabled: !on && (mods.length >= 2 || spent + m.kala > v.kala), onclick: () => { mods = on ? mods.filter((x) => x !== k) : [...mods, k]; draw() } }, el('b', {}, MOD[k]), el('span', { class: 'kala' }, `${m.kala} Kala`), el('small', {}, `${m.says} ${m.heat > 0 ? `Heat +${m.heat}.` : `Heat ${m.heat}.`}`)) })) }
  sheet(el('div', { class: 'line' }, el('h2', {}, `Night ${v.shift}`), el('span', { class: 'dim' }, `${v.rank} tier`)), el('div', { class: 'line' }, el('div', {}, el('p', { class: 'dim' }, 'You have'), el('p', { class: 'tax rc n' }, rs(v.rc))), el('div', { style: 'text-align:right' }, el('p', { class: 'dim' }, 'Living tax by dawn'), el('p', { class: 'tax n' }, rs(v.tax)))),
    v.cities.length > 1 && el('div', { class: 'row' }, v.cities.map((c) => el('button', { type: 'button', 'aria-pressed': String(c.id === v.city), onclick: () => c.id !== v.city && move(c.id) }, el('b', {}, c.name), el('small', {}, WHAT[c.id])))),
    facts([[DELHI ? 'VIP line and trains' : 'Skywalk and trains', f.surge > 1 ? 'Surge, double price' : v.debt ? 'Double, you are in debt' : 'Normal price', f.surge > 1 || v.debt ? 'bad' : ''], ['Weather', DELHI ? (f.trouble ? 'Smog. You will see nothing' : 'Bad air') : f.trouble ? 'Monsoon. The power will fail' : 'Rain', f.trouble ? 'bad' : ''], ['Terminals keep', `${pct(v.cut)} of winnings`], v.debt && ['You owe Monolith', rs(v.debt), 'bad'], v.bounty && ['There is a price on your head', 'Muggers know you', 'bad']]),
    el('div', { class: 'iron' }, el('p', {}, v.gun ? [`Pistol, `, el('b', {}, `${v.ammo} ${v.ammo === 1 ? 'bullet' : 'bullets'}`)] : 'You have no gun'), el('button', { type: 'button', disabled: v.gun ? v.rc < v.arms.box || v.ammo >= 18 : v.rc < v.arms.gun, onclick: async () => { sfx('chip'); if (await ask('arm', { what: v.gun ? 'ammo' : 'gun' })) home() } }, v.gun ? `${v.arms.n} bullets, ${rs(v.arms.box)}` : `A pistol, ${rs(v.arms.gun)}`)),
    el('div', {}, el('p', {}, keep), range), el('div', { class: 'line' }, el('p', {}, 'Black market'), el('p', { class: 'kala' }, v.kala ? `${v.kala} Kala Data` : 'You have no Kala Data. The alleys do.')), row,
    el('div', { class: 'foot' }, el('button', { class: 'go', type: 'button', onclick: () => out(carry, mods) }, 'Go out'))); draw()
}
/** The night train: another city, and everything that is drawn for it. */
async function move(city) { const r = await ask('city', { city }); if (r) { $('#black').classList.add('on'); setTimeout(() => location.reload(), 280) } }
async function out(carry, mods) {
  wake(); panel?.remove(); panel = null; st.held = true; st.place(st.lv.home, 0.5); sfx('rise'); const up = st.rise(1); await wait(2600); const r = await ask('leave', { carry, mods }); await up; if (!r || r.where !== 'street') return home(); begin(true)
}
function begin(fresh) {
  st.hide = st.held = false; pads.hidden = false; rainfall(!DELHI); told = 0; spoke = v.mono?.says ?? ''; st.gone.clear(); for (const i of v.taken) st.gone.add(i); hud(); if (fresh && v.shift === 1) say(body.classList.contains('touch') ? `Run right to the tables. The cross shoots, or swings the case up close.` : `Arrows run, jump and duck. X shoots, or swings the case up close. Shift rolls. Enter acts.`, '', 9000)
}
async function ending(r) {
  st.held = true; st.let(); pads.hidden = act.hidden = true; panel?.remove(); panel = null; rainfall(false); const e = r.end; body.classList.remove('inside'); st.asleep = false; sfx('sink'); await Promise.all([st.rise(0, 3600), wait(1600)]); if (!e) return next()
  sheet(el('h2', { class: 'big', style: 'font-size:3.2rem' }, e.short ? 'Not enough' : 'Paid'), el('p', { class: 'lead' }, e.late ? 'The sun came up and you were still outside. Somebody went through your pockets.' : e.short ? 'Monolith has lent you the rest. It never lets anybody go.' : DELHI ? 'The door opens. The smog closes over the city.' : 'The door opens. The city goes back under the sea.'),
    facts([['You came home with', rs(e.had.rc), 'rc'], e.late && ['Taken at dawn', `−${num(e.late)}`, 'down'], e.lost && ['Chips lost at the door', num(e.lost), 'down'], ['Living tax', `−${num(e.due)}`], e.short && ['Lent to you, plus a quarter', `${num(e.short)}`, 'bad'], ['You keep', rs(e.left), 'rc'], e.debt && ['You owe Monolith', rs(e.debt), 'bad'], ['Tier', e.rank]]), e.debt ? el('p', {}, 'Until you pay: 40% of every cash-out goes to Monolith, and skywalks and trains cost double.', e.bounty ? ' You missed two in a row. The whole city knows where you are.' : '') : null, el('div', { class: 'foot' }, el('button', { class: 'go', type: 'button', onclick: next }, 'Next night')))
}
async function next() { const r = await ask('next'); if (r) home() }

// ---- small things at the side: a face to change, a loan to regret
const extras = () => paint(side, [v?.where, !!panel, v?.mods, v?.mono?.lend, v?.debt], () => (v?.where !== 'street' || panel ? [] : [v.mono?.lend ? el('button', { class: 'offer', type: 'button', onclick: async () => { sfx('eye'); const n = v.mono.lend, r = await ask('borrow', { n }); if (r?.note?.lent) say(`₹${num(r.note.lent)} lent. You owe ₹${num(r.debt)}.`, 'bad') } }, `Borrow ${rs(v.mono.lend)} now`) : '', v.mods.includes('mask') ? el('button', { class: 'kala', type: 'button', onclick: () => { sfx('shard'); ask('cheat', { mod: 'mask' }) } }, 'Put on the second face') : '']))
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', ArrowDown: 'down', s: 'down', S: 'down', x: 'hit', X: 'hit', f: 'hit', F: 'hit', Shift: 'roll', c: 'roll', C: 'roll' }
addEventListener('keydown', (e) => { if (e.target.closest?.('input')) return; wake(); const q = KEYS[e.key]; if (q && !panel && v?.where === 'street') { e.preventDefault(); if (!e.repeat) st.press(q, true) } if ((e.key === 'Enter' || e.key === 'e' || e.key === 'E') && !panel && !e.repeat && v?.where === 'street') { e.preventDefault(); use() } if (e.key === 'Escape' && panel && v?.where === 'street') shut() }); addEventListener('keyup', (e) => { const q = KEYS[e.key]; if (q) st?.press(q, false) }); addEventListener('blur', () => st?.let()); $('#street').addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && v?.where === 'street' && !panel) { wake(); st.press('hit', true); st.press('hit', false) } })

// ---- begin
app.append(head, said, side, act, pads)
const bar = $('#load u'); const s0 = await call({ do: 'shift' }), DELHI = s0.city === 'delhi', PAID = DELHI ? 'The VIP line is safe and costs money. The road below is free, and has checkpoints.' : 'The skywalk is safe and costs money. The alley is free, and is not.'; st = await street($('#street'), s0.city ?? 'mumbai', (f) => { bar.style.width = `${f * 100}%` }); await document.fonts.load('800 20px Shoulders')
st.on.coin = (c) => { sent.coins += c.v; hud() }; st.on.shot = () => { sent.shots++; hud() }; st.on.roll = () => { sent.puffs++ }; st.on.down = (k) => { if (k !== 'mugger') sent[`${k}s`]++ }; st.on.cut = () => { sent.cut = true; say('Twelve seconds of dark.', '') }
st.on.back = async () => { sent.back = true; const r = await report(); if (r?.note?.back) say(`You got it back. ${num(r.note.back)}.`, 'rc') }; st.on.lost = () => { sent.lost = true }
st.on.kala = (c) => { sent.kala++; sent.taken.push(c.i); hud(); say('Kala Data. The black market takes nothing else.', 'kala') }
const LOST = { drone: 'The drone had you.', mugger: 'He has your cashbox.', guard: 'Shot.', sea: DELHI ? 'You breathed the smog.' : 'The sea took its share.', wire: 'Live wire.', gate: 'Checkpoint. They emptied your pockets.' }
st.on.caught = async (how) => { const r = await report(how); if (r?.note) say(`${LOST[how]} ${r.note.lost ? `${num(r.note.lost)} gone${r.note.ammo ? ', and your bullets' : ''}.` : ''}${how === 'mugger' && r.note.lost ? ' Stop him.' : ''}`, 'bad') }
st.on.frame = () => { if (v?.where !== 'street') { extras(); return } prices(); extras(); if (Date.now() - lastPost > (sent.coins ? 3000 : 6000) && !busy) report() }
v = null; take(s0); $('#load').classList.add('gone')
if (!s0.on) cover(); else if (s0.where === 'home') home(); else if (s0.where === 'over') { v = s0; next() } else { st.risen = 1; st.place(s0.x ?? st.lv.home, s0.z ?? 0.5); begin(); if (s0.where === 'table') table() }
if (location.hostname === 'localhost') window.dev = { st, get v() { return v }, ask, table }
