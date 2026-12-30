// One night: the safehouse, the street, the tables, the way out, and the bill. The server keeps the money; this page shows it and sends what you do.
import { el, svg, num, signed, tone, paint, call, chips } from '/city/kit.js'
import { street } from '/city/street.js'
import { sfx, wake, rainfall } from '/city/sound.js'

const $ = (q) => document.querySelector(q), app = $('#app'), body = document.body, rs = (n) => `₹${num(n)}`, clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`, wait = (ms) => new Promise((r) => setTimeout(r, ms)), pct = (x) => `${Math.round(x * 100)}%`
const MOD = { delay: 'Feed delay', visor: 'Card visor', mask: 'Second face', magnet: 'Magnet' }, HEAT = ['Unseen', 'Watched', 'Flagged', 'Hunted']
let v = null, at = 0, st = null, eyes = null, busy = null, panel = null, sent = { coins: 0, kala: 0, taken: [] }, lastPost = 0, told = 0, spoke = ''
if (matchMedia('(pointer:coarse)').matches) body.classList.add('touch')

// ---- talking to the server, one thing at a time
async function ask(go, more = {}) {
  while (busy) await busy; const x = { ...sent, taken: sent.taken }; let ok; busy = new Promise((r) => (ok = r))
  try { const outside = v?.where === 'street' && go !== 'look'; if (outside && go !== 'street' && (sent.coins || sent.kala)) { sent = { coins: 0, kala: 0, taken: [] }; take(await call({ do: 'shift', go: 'street', ...x, x: st.me.x, z: st.me.z })) } const r = await call({ do: 'shift', go, ...more }); take(r); return r } catch (e) { say(e.message, 'bad'); return null } finally { busy = null; ok() }
}
function take(r) {
  const was = v; v = r; at = Date.now(); if (!r.on) return; Object.assign(st, { heat: r.alarm, greed: Math.min(3, r.tables), rich: r.chips > 0, bounty: r.bounty, dark: r.dark && { ...r.dark, set: performance.now() } })
  if (r.mono && r.mono.says !== spoke && r.where === 'street') { spoke = r.mono.says; say([el('b', {}, 'MONOLITH'), r.mono.says], 'mono', 6500); sfx('eye') } if (was?.on && r.alarm > was.alarm) sfx('alarm'); if (r.where === 'over' && was?.where !== 'over' && was?.on) ending(r); hud()
}
const report = (caught) => { const x = sent; sent = { coins: 0, kala: 0, taken: [] }; lastPost = Date.now(); return ask('street', { ...x, x: +st.me.x.toFixed(2), z: +st.me.z.toFixed(2), ...(caught ? { caught } : {}) }) }

// ---- what hangs over the street
const cash = el('div', { class: 'cash n' }), under = el('p'), time = el('div', { class: 'time n', role: 'timer' }), due = el('p'), head = el('header', { class: 'hud', hidden: true }, el('div', {}, cash, under), el('div', {}, time, due)), said = el('div', { class: 'says', role: 'status' }), side = el('div', { class: 'side' }), act = el('button', { class: 'act', type: 'button', hidden: true, onclick: () => use() })
const pad = (key, d, name) => { const b = el('button', { type: 'button', 'aria-label': name }, svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d }))); const on = (e) => { e.preventDefault(); wake(); b.setPointerCapture?.(e.pointerId); b.classList.add('on'); st.press(key, true) }, off = () => { b.classList.remove('on'); st.press(key, false) }; b.onpointerdown = on; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = (e) => e.preventDefault(); return b }
const pads = el('div', { class: 'pads', hidden: true }, el('div', {}, pad('left', 'M15 4 7 12l8 8', 'Left'), pad('right', 'M9 4l8 8-8 8', 'Right')), el('div', {}, pad('jump', 'M4 15l8-8 8 8', 'Jump')))
let sayTimer = 0; function say(words, kind = '', ms = 3200) { said.replaceChildren(el('p', { class: kind }, words)); clearTimeout(sayTimer); sayTimer = setTimeout(() => said.replaceChildren(), ms) }
const heat = (n) => { const e = [25, 55, 85, 100]; return el('span', { class: 'heat', 'aria-label': `Heat ${n} of 100` }, [0, 25, 55].map((a, i) => el('i', {}, el('u', { style: `width:${Math.max(0, Math.min(1, (n - a) / (e[i] - a))) * 100}%` })))) }
function hud() {
  const out = v?.on && (v.where === 'street' || v.where === 'table'); head.hidden = !out; if (!out) return; const f = v.floor, rc = v.rc + (v.where === 'street' ? sent.coins : 0)
  paint(cash, [f ? f.stack : rc, !!f], () => (f ? [el('span', { style: 'color:var(--bone)' }, num(f.stack)), el('small', {}, 'chips')] : [rs(rc)]))
  paint(under, [v.chips, v.kala + sent.kala, v.greed, v.debt, !!f, f?.had, f?.stack], () => [f ? el('span', { class: tone(f.stack - f.had) }, `${signed(f.stack - f.had)} at this table`) : v.chips ? el('span', {}, `${num(v.chips)} chips `) : '', !f && v.kala + sent.kala ? el('span', { class: 'kala' }, ` ${v.kala + sent.kala} Kala `) : '', v.greed > 1 ? el('span', { class: 'times' }, `×${v.greed}`) : ''])
  paint(due, [v.tax, v.heat, v.alarm], () => [`Tax ${rs(v.tax)} `, el('br'), `${HEAT[v.alarm]} `, heat(v.heat)])
}
const left = () => Math.max(0, v.left - (Date.now() - at))
setInterval(() => { if (!v?.on || head.hidden) return; const ms = left(); time.textContent = clock(ms); time.classList.toggle('late', ms < 60000); if (ms < 60000 && told !== v.shift) { told = v.shift; say('One minute to dawn. The city is going down.', 'bad', 4500); sfx('bell') } if (ms <= 0 && !busy) ask('look') }, 200)

// ---- the street
function prices() {
  const q = v?.where === 'street' && !panel ? st.near : null; if (!q) { act.hidden = true; return } const rc = v.rc + sent.coins, W = { lift: () => ['Skywalk', rs(v.toll), rc < v.toll], market: () => ['Exchange', v.tables >= v.seats ? 'No seat for you tonight' : 'Trade live, up or down', v.tables >= v.seats], jack: () => ['Blackjack', v.tables >= v.seats ? 'No seat for you tonight' : 'Against the House', v.tables >= v.seats], terminal: () => ['Cash out', v.chips ? `Monolith keeps ${pct(v.cut)} of winnings` : 'You have no chips', !v.chips], broker: () => ['The broker', v.chips ? 'Keeps 5%. Sometimes runs' : 'You have no chips', !v.chips], train: () => ['Last local home', rs(v.fare), rc < v.fare], home: () => ['Go in', v.chips ? 'Chips don’t open this door' : `Tax tonight ${rs(v.tax)}`, false] }[q.k]
  act.hidden = false; act.q = q; paint(act, [q.k, W()], () => { const [a, b, off] = W(); act.disabled = !!off; return [a, el('small', {}, b)] })
}
async function use() {
  const q = act.q; if (!q || act.disabled || act.hidden || panel) return; wake(); const n = st.me
  if (q.k === 'lift') { const r = await ask('toll'); if (r?.where === 'street') { st.up(q.i); if (r.note?.scan) say(`The gate scanned you and took ${r.note.scan} Kala Data.`, 'bad') } }
  if (q.k === 'market' || q.k === 'jack') buyin(q.k)
  if (q.k === 'terminal') { const hot = v.alarm === 3; sheet(el('h2', {}, 'Clearing terminal'), facts([['Chips', num(v.chips)], ['Your own money in them', num(v.stake)], [`Monolith keeps ${pct(v.cut)} of the rest`, `−${num(Math.max(0, v.chips - v.stake) * v.cut)}`], v.debt && ['Then 40% for your debt', `up to −${num(v.debt)}`]]), hot && el('p', { class: 'bad' }, 'You are hunted. The terminal will know your face and keep everything.'), foot(() => swap('terminal'), ['Cash out', `about ${rs(quote(v.cut))}`])) }
  if (q.k === 'broker') sheet(el('h2', {}, 'The broker'), el('p', { class: 'lead' }, 'He takes 5%, asks nothing and tells nobody. About one time in ten he takes half and is gone.'), facts([['Chips', num(v.chips)], ['His 5% of winnings', v.chips - v.stake > 10 ? `−${num((v.chips - v.stake) * 0.05)}` : 'Nothing, you won nothing']]), foot(() => swap('broker'), ['Hand him the case', `about ${rs(v.stake > v.chips ? v.chips : v.stake + (v.chips - v.stake) * 0.95)}`]))
  if (q.k === 'train' || q.k === 'home') { const go = () => { shut(); ask(q.k === 'train' ? 'ride' : 'home') }; if (v.chips) sheet(el('h2', {}, 'You still hold chips'), el('p', { class: 'lead' }, `${num(v.chips)} chips are worth nothing at home. Monolith will take them at the door.`), foot(go, ['Go home anyway'])); else go() }
}
const quote = (cut) => { const out = Math.min(v.chips, v.stake) + Math.max(0, v.chips - v.stake) * (1 - cut); return out - Math.min(v.debt, out * 0.4) }
async function swap(where) { shut(); const r = await ask('cash', { where }), c = r?.note?.cash; if (!c) return; if (c.robbed) { sfx('lose'); say(where === 'broker' ? `He ran with ${rs(c.robbed)}. You keep ${rs(c.out)}.` : `The terminal knew your face. ${rs(c.robbed)} seized.`, 'bad', 5000) } else { sfx('win'); say(`${rs(c.out)} in your pocket.${c.kept ? ` ${rs(c.kept)} went to your debt.` : ''}`, 'rc', 4000) } }

// ---- panels
function sheet(...kids) { shut(); st.held = true; st.let(); said.replaceChildren(); panel = el('section', { class: 'sheet' }, kids); app.append(panel); act.hidden = true; pads.hidden = true; panel.querySelector('.go')?.focus({ preventScroll: true }); return panel }
function shut() { panel?.remove(); panel = null; if (v?.where === 'street') { st.held = false; pads.hidden = false } }
const facts = (list) => el('div', { class: 'facts' }, list.filter(Boolean).map(([a, b, c]) => el('div', {}, el('span', {}, a), el('span', { class: `n ${c || ''}` }, b)))), foot = (go, [a, b], back = 'Not now') => el('div', { class: 'foot row' }, back && el('button', { type: 'button', onclick: shut }, back), el('button', { class: 'go', type: 'button', onclick: go }, a, b && el('small', {}, b)))
function buyin(game) {
  let part = 0.5; const most = v.rc + sent.coins, n = () => Math.floor(most * part), box = sheet(el('h2', {}, game === 'market' ? 'The Exchange' : 'Blackjack'), el('p', { class: 'lead' }, game === 'market' ? 'News moves the price a few seconds late. Bet on up or down, and get out before it turns.' : 'Closest to 21 wins. The House stops at 17. Blackjack pays 3 to 2.'), v.greed > 1 && el('p', {}, el('span', { class: 'times' }, `×${v.greed}`), ' on whatever you win here, for staying out.'), v.alarm > 0 && el('p', { class: 'bad' }, ['', 'You are watched. The odds lean a little.', 'You are flagged. The odds lean, and leaving costs ₹60.', 'You are hunted. This table is against you.'][v.alarm]))
  const row = el('div', { class: 'row' }), deal = el('div', { class: 'foot row' }); box.append(row, deal); const draw = () => { row.replaceChildren(...[[0.25, 'A quarter'], [0.5, 'Half'], [1, 'Everything']].map(([x, t]) => el('button', { type: 'button', 'aria-pressed': String(part === x), onclick: () => { part = x; draw() } }, t))); deal.replaceChildren(el('button', { type: 'button', onclick: shut }, 'Not now'), el('button', { class: 'go', type: 'button', disabled: n() < 50, onclick: () => enter(game, n()) }, n() < 50 ? 'You need ₹50' : `Buy ${num(n())} chips`)) }; draw()
}
/** A short dark, and then somewhere else. */
async function through(f) { $('#black').classList.add('on'); await wait(300); try { await f() } finally { $('#black').classList.remove('on') } }
async function enter(game, buy) { shut(); sfx('door'); await through(async () => { const r = await ask('sit', { game, buy }); if (r?.where === 'table') await table() }) }

// ---- the tables, through his eyes
let poll = 0
async function table() {
  const kind = v.floor.kind; st.held = true; st.let(); pads.hidden = act.hidden = true; if (eyes === null) { try { const m = await import('/city/rooms.js'); eyes = await m.rooms($('#room')) } catch (e) { console.error(e); eyes = false } }
  const desk = kind === 'market' ? trading() : cards(); app.append(desk.box); if (eyes) { eyes.enter(kind); body.classList.add('inside'); st.asleep = true; const fit = () => eyes.pad(0, desk.box.offsetHeight * 0.8); desk.fit = fit; requestAnimationFrame(fit) }
  const draw = () => { if (v.where !== 'table' || !v.floor) return; desk.draw(v.floor); desk.fit?.(); hud() }, look = async () => { if (v.where !== 'table') return leave(); if (!busy) await ask('look'); if (v.where !== 'table') return leave(); draw(); poll = setTimeout(look, 600) }
  desk.send = async (go, x) => { const r = await ask(go, x); draw(); return r }
  desk.up = async () => { clearTimeout(poll); const r = await ask('rise'); if (r) { await leave(); const n = r.note?.rose; if (n && r.where === 'street') { sfx(n.won > 0 ? 'win' : 'door'); say(n.won > 0 ? [`You won ${num(n.won)}.`, n.paid > n.won ? ` Greed made it ${num(n.paid)}.` : '', n.fee ? ` The door cost ${rs(n.fee)}.` : ''] : n.won < 0 ? `You lost ${num(-n.won)}.` : 'Nothing won, nothing lost.', n.won < 0 ? 'bad' : '', 4200) } } }
  let gone = false; async function leave() { if (gone) return; gone = true; clearTimeout(poll); const back = () => { desk.box.remove(); body.classList.remove('inside'); st.asleep = false; eyes?.enter(null); if (v.where === 'street') { st.held = false; pads.hidden = false } hud() }; if (v.where === 'street') await through(back); else back() }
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

// ---- before and after
function cover() { st.risen = 1; st.place(34.6, 0.9); st.on.idle = true; const p = sheet(el('h1', { class: 'big' }, 'Mortimer'), el('p', { class: 'lead' }, 'Mumbai lies under the sea by day. At night Monolith, the last AI company, lifts it out, lights the tables and waits. It prints the money. What it wants is to watch you want it.'), el('p', { class: 'lead' }, 'Air, trains and sleep all have a price. Pay your living tax by dawn.'), el('div', { class: 'foot' }, el('button', { class: 'go', type: 'button', onclick: async () => { wake(); const r = await ask('begin'); if (r) through(home) } }, 'Start your first night'))); p.classList.add('cover') }
function home() {
  st.hide = false; st.held = true; st.risen = 0; st.sink = 0; st.reset(); st.place(st.lv.home, 0.5); st.me.face = 1; const f = v.forecast; let carry = v.rc, mods = []; const keep = el('span'), row = el('div', { class: 'mods' }), range = el('input', { type: 'range', min: 0, max: v.rc, step: 10, value: v.rc, 'aria-label': 'How much to carry', oninput: (e) => { carry = +e.target.value >= v.rc - 9 ? v.rc : +e.target.value; draw() } })
  const draw = () => { keep.replaceChildren('Carry ', el('b', { class: 'rc' }, rs(carry)), `, leave ${rs(v.rc - carry)} in the vault`); row.replaceChildren(...Object.entries(v.shop).map(([k, m]) => { const on = mods.includes(k), spent = mods.reduce((n, x) => n + v.shop[x].kala, 0); return el('button', { type: 'button', class: 'mod', 'aria-pressed': String(on), disabled: !on && (mods.length >= 2 || spent + m.kala > v.kala), onclick: () => { mods = on ? mods.filter((x) => x !== k) : [...mods, k]; draw() } }, el('b', {}, MOD[k]), el('span', { class: 'kala' }, `${m.kala} Kala`), el('small', {}, `${m.says} ${m.heat > 0 ? `Heat +${m.heat}.` : `Heat ${m.heat}.`}`)) })) }
  sheet(el('div', { class: 'line' }, el('h2', {}, `Night ${v.shift}`), el('span', { class: 'dim' }, `${v.rank} tier`)), el('div', { class: 'line' }, el('div', {}, el('p', { class: 'dim' }, 'You have'), el('p', { class: 'tax rc n' }, rs(v.rc))), el('div', { style: 'text-align:right' }, el('p', { class: 'dim' }, 'Living tax by dawn'), el('p', { class: 'tax n' }, rs(v.tax)))),
    facts([['Skywalk and trains', f.surge > 1 ? 'Surge, double price' : v.debt ? 'Double, you are in debt' : 'Normal price', f.surge > 1 || v.debt ? 'bad' : ''], ['Weather', f.trouble ? 'Monsoon. The power will fail' : 'Rain', f.trouble ? 'bad' : ''], ['Terminals keep', `${pct(v.cut)} of winnings`], v.debt && ['You owe Monolith', rs(v.debt), 'bad'], v.bounty && ['There is a price on your head', 'Muggers know you', 'bad']]),
    el('div', {}, el('p', {}, keep), range), el('div', { class: 'line' }, el('p', {}, 'Black market'), el('p', { class: 'kala' }, v.kala ? `${v.kala} Kala Data` : 'You have no Kala Data. The alleys do.')), row,
    el('div', { class: 'foot' }, el('button', { class: 'go', type: 'button', onclick: () => out(carry, mods) }, 'Go out'))); draw()
}
async function out(carry, mods) {
  wake(); panel?.remove(); panel = null; st.held = true; st.place(st.lv.home, 0.5); sfx('rise'); const up = st.rise(1); await wait(2600); const r = await ask('leave', { carry, mods }); await up; if (!r || r.where !== 'street') return home(); begin(true)
}
function begin(fresh) {
  st.hide = st.held = false; pads.hidden = false; rainfall(true); told = 0; spoke = v.mono?.says ?? ''; st.gone.clear(); for (const i of v.taken) st.gone.add(i); hud(); if (fresh && v.shift === 1) say(body.classList.contains('touch') ? 'The tables are to the right. The skywalk is safe and costs money. The alley is free, and is not.' : 'Arrow keys run and jump, Enter acts. The skywalk is safe and costs money. The alley is free, and is not.', '', 9000)
}
async function ending(r) {
  st.held = true; st.let(); pads.hidden = act.hidden = true; panel?.remove(); panel = null; rainfall(false); const e = r.end; body.classList.remove('inside'); st.asleep = false; sfx('sink'); await Promise.all([st.rise(0, 3600), wait(1600)]); if (!e) return next()
  sheet(el('h2', { class: 'big', style: 'font-size:3.2rem' }, e.short ? 'Not enough' : 'Paid'), el('p', { class: 'lead' }, e.late ? 'The sun came up and you were still outside. Somebody went through your pockets.' : e.short ? 'Monolith has lent you the rest. It never lets anybody go.' : 'The door opens. The city goes back under the sea.'),
    facts([['You came home with', rs(e.had.rc), 'rc'], e.late && ['Taken at dawn', `−${num(e.late)}`, 'down'], e.lost && ['Chips lost at the door', num(e.lost), 'down'], ['Living tax', `−${num(e.due)}`], e.short && ['Lent to you, plus a quarter', `${num(e.short)}`, 'bad'], ['You keep', rs(e.left), 'rc'], e.debt && ['You owe Monolith', rs(e.debt), 'bad'], ['Tier', e.rank]]), e.debt ? el('p', {}, 'Until you pay: 40% of every cash-out goes to Monolith, and skywalks and trains cost double.', e.bounty ? ' You missed two in a row. The whole city knows where you are.' : '') : null, el('div', { class: 'foot' }, el('button', { class: 'go', type: 'button', onclick: next }, 'Next night')))
}
async function next() { const r = await ask('next'); if (r) home() }

// ---- small things at the side: a face to change, a loan to regret
const extras = () => paint(side, [v?.where, !!panel, v?.mods, v?.mono?.lend, v?.debt], () => (v?.where !== 'street' || panel ? [] : [v.mono?.lend ? el('button', { class: 'offer', type: 'button', onclick: async () => { sfx('eye'); const n = v.mono.lend, r = await ask('borrow', { n }); if (r?.note?.lent) say(`₹${num(r.note.lent)} lent. You owe ₹${num(r.debt)}.`, 'bad') } }, `Borrow ${rs(v.mono.lend)} now`) : '', v.mods.includes('mask') ? el('button', { class: 'kala', type: 'button', onclick: () => { sfx('shard'); ask('cheat', { mod: 'mask' }) } }, 'Put on the second face') : '']))
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', ArrowDown: 'down', s: 'down', S: 'down' }
addEventListener('keydown', (e) => { if (e.target.closest?.('input')) return; wake(); const q = KEYS[e.key]; if (q && !panel && v?.where === 'street') { e.preventDefault(); if (!e.repeat) st.press(q, true) } if ((e.key === 'Enter' || e.key === 'e' || e.key === 'E') && !panel && !e.repeat && v?.where === 'street') { e.preventDefault(); use() } if (e.key === 'Escape' && panel && v?.where === 'street') shut() }); addEventListener('keyup', (e) => { const q = KEYS[e.key]; if (q) st?.press(q, false) }); addEventListener('blur', () => st?.let())

// ---- begin
app.append(head, said, side, act, pads)
const bar = $('#load u'); st = await street($('#street'), (f) => { bar.style.width = `${f * 100}%` }); await document.fonts.load('800 20px Shoulders')
st.on.coin = (c) => { sent.coins += c.v; hud() }; st.on.kala = (c) => { sent.kala++; sent.taken.push(c.i); hud(); say('Kala Data. The black market takes nothing else.', 'kala') }
const LOST = { drone: 'The drone had you.', mugger: 'Mugged.', sea: 'The sea took its share.', wire: 'Live wire.' }
st.on.caught = async (how) => { const r = await report(how); if (r?.note) say(`${LOST[how]} ${r.note.lost ? `${num(r.note.lost)} gone.` : ''}`, 'bad') }
st.on.frame = () => { if (v?.where !== 'street') { extras(); return } prices(); extras(); if (Date.now() - lastPost > (sent.coins ? 3000 : 6000) && !busy) report() }
const s0 = await call({ do: 'shift' }); v = null; take(s0); $('#load').classList.add('gone')
if (!s0.on) cover(); else if (s0.where === 'home') home(); else if (s0.where === 'over') { v = s0; next() } else { st.risen = 1; st.place(s0.x ?? st.lv.home, s0.z ?? 0.5); begin(); if (s0.where === 'table') table() }
if (location.hostname === 'localhost') window.dev = { st, get v() { return v }, ask, table }
