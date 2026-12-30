// The night: The Strip and four games you play yourself, on one clock. The server deals, spins and moves the price; this page shows it and sends what you decide.
// `st` is the camera crew. Without it, on a machine that can't draw the city, the same games are played on flat tables.
import { el, svg, num, coins, signed, tone, delta, card, paint, call, chips } from '/city/kit.js'
import { near as nearest } from '/city/spots.js'
import { mumble, sfx } from '/city/sound.js'

const RING = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26], RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

export function night(v, { over, mail, st }) {
  let l = v.live, at = Date.now(), dead = false, floor = st ? 'strip' : 'poker', place = st ? 'strip' : null, armed = true, trip = 0, lost = null, busy = false, fault = '', timer = 0, letters = null
  const send = async (go, x = {}) => { if (busy) return false; busy = true; fault = ''; try { take(await call({ do: 'live', go, ...x })) } catch (e) { fault = e.message } busy = false; draw(); return !fault }
  function take(x) { if (x.gone) { if (!dead) { stop(); over() } return } l = x; at = Date.now(); if (letters !== null && x.letters !== letters) mail(); letters = x.letters }
  async function poll() { if (dead) return; if (!busy) try { take(await call({ do: 'live', go: 'look' })) } catch {} if (dead) return; draw(); timer = setTimeout(poll, document.hidden ? 2500 : 650) }
  const stop = () => { dead = true; trip++; for (const t of hung) st.untag(t); if (st) { st.free = false; st.moved = null } world?.removeEventListener('pointerdown', tap); clearTimeout(timer); clearInterval(hand) }, hand = setInterval(() => tick(), 200)

  // ---- the head: the clock, what you are worth, and the doors
  const out = () => v.others.filter((o) => o.alive && !l.hand?.seats.some((s) => s.name === o.name)).map((o) => o.name)
  const hung = [], hang = (el, where) => { hung.push(st.tag(el, where)); return el }, world = st && document.querySelector('#world')
  const time = el('b', { class: 'time n', role: 'timer' }), left = el('div', { class: 'big' }), right = el('div', { class: 'big end' }), track = el('i'), note = el('p', { class: 'note bad', role: 'alert' })
  const names = [st && ['strip', 'The Strip'], ['poker', 'Poker'], ['market', 'Coin'], ['wheel', 'Roulette'], ['jack', 'Blackjack'], ['mail', 'Letters']].filter(Boolean), doors = Object.fromEntries(names.map(([k, name]) => [k, el('button', { type: 'button', onclick: () => go(k) }, el('span', {}, name), el('small', {}))]))
  const rooms = { strip: st && outside(), poker: poker(), market: market(), wheel: wheel(), jack: jack(), mail: { box: el('div', { class: 'floor letters' }), draw: () => {} } }
  const box = el('div', { class: `night ${st ? '' : 'flat'}` }, el('header', { class: 'hud' }, el('div', {}, el('p', { class: 'live' }, 'Live ', el('span', {}, 'Mortimer’s eyes')), el('p', {}, `Night ${v.day + 1}, `, time), left), el('div', { class: 'end' }, el('p', {}, 'Worth'), right), el('div', { class: 'track' }, track)), el('div', { class: 'stage' }, names.map(([k]) => rooms[k].box)), el('div', { class: 'low' }, note, el('nav', { class: 'doors' }, names.map(([k]) => doors[k]))))

  // ---- getting around: you walk to every game, and the clock does not wait
  async function go(k) {
    fault = ''; if (!st || k === 'mail' || k === place) { if (k === place && lost) st.strip.hurry(); floor = k; return show() }
    const mine = ++trip, from = place; floor = 'strip'; if (place !== 'strip') { place = 'strip'; await st.cut('strip', () => st.strip.night(from, out())); if (mine !== trip) return } show(); if (k === 'strip') { lost = null; armed = false; return }
    lost = k; draw(); if (await st.strip.toPlace(k) && mine === trip) enter(k)
  }
  async function enter(k) { const mine = ++trip; lost = null; sfx('door'); place = k; await st.cut(k, () => { floor = k; show() }); if (mine !== trip) return }
  function tap(e) { if (place !== 'strip') return; if (lost) return st.strip.hurry(); if (floor !== 'strip') return; const p = st.tap(e); if (!p) return; const mine = ++trip; st.strip.walk('Mortimer', ...p, null, 6).then((ok) => { if (ok && mine === trip) atDoor() }) }
  function atDoor() { const a = st.strip.actors.Mortimer, k = nearest(a.x, a.z); if (!k) armed = true; else if (armed && place === 'strip' && !lost) enter(k) }
  function outside() {
    st.strip.night(null, out()); st.moved = atDoor; world.addEventListener('pointerdown', tap)
    const labels = [['poker', 'Poker bus', '#38ffb0'], ['jack', 'Blackjack chapel', '#ff62b2'], ['market', 'Coin market', '#8dff3a'], ['wheel', 'Double or nothing', '#ff2f97'], ['line', 'The window', '#ffd257']].map(([k, name, color]) => { const sub = el('small', {}), x = hang(el(k === 'line' ? 'div' : 'button', { class: 'sign', style: `--c:${color}`, type: k !== 'line' && 'button', onclick: k !== 'line' && (() => go(k)) }, name, sub), () => st.at === 'strip' && floor !== 'mail' ? st.strip.constructor.tag(k) : null); return { k, x, sub } })
    const folk = v.others.map((o) => hang(el('div', { class: 'who3' }, o.name, el('small', {}, o.how)), () => { if (st.at !== 'strip' || floor === 'mail') return null; const a = st.strip.actors[o.name], m = st.strip.actors.Mortimer; return Math.hypot(a.x - m.x, a.z - m.z) < 11 ? st.strip.head(o.name) : null }))
    const heard = v.others.filter((o) => o.alive && o.said), line = el('p', { class: 'line3' }); let n = 0
    return { box: el('div', { class: 'floor strip' }, el('div', { class: 'desk' }, line)), folk, draw() {
      const h = l.hand, at = h ? h.seats.filter((s, i) => i !== h.me).map((s) => s.name) : []; st.strip.crowd(out()); st.strip.hour = l.over ? 0.8 : 0.72 * (1 - l.left / l.night / 1000); st.strip.price(l.market.price.at(-1)); const m = l.market.pos, words = { poker: h?.can ? 'Your turn' : at.length ? `${at.length} waiting for you` : `Blinds ${l.level.blinds.join(' and ')}`, jack: l.jack && !l.jack.done ? 'Your cards are waiting' : 'The House deals', market: m ? `Your trade ${signed(m.gain)}` : `${l.market.price.at(-1).toFixed(2)}`, wheel: l.wheel.length ? `Last: ${l.wheel.at(-1).n}` : `Bets up to ${num(l.level.most)}`, line: 'Opens at closing time' }
      for (const { k, x, sub } of labels) if (sub.textContent !== words[k]) { sub.textContent = words[k]; st.resize(x) }
      const s = heard.length ? heard[Math.floor(n++ / 11) % heard.length] : null; paint(line, [lost, s?.name, l.over], () => (l.over ? 'The floors are closing.' : lost ? '' : s && n > 11 ? [el('b', {}, `${s.name}: `), s.said] : matchMedia('(pointer:fine)').matches ? 'Click a place, or walk with the arrow keys.' : 'Tap a place to go there.'))
    } }
  }
  function show() { if (dead) return; if (st) st.free = floor === 'strip'; for (const [k] of names) { rooms[k].box.hidden = k !== floor; const live = k === floor || (k === lost && floor === 'strip'); doors[k].setAttribute('aria-current', live ? 'page' : 'false') } draw() }
  function tick() { const left = Math.max(0, l.left - (Date.now() - at)); time.textContent = l.over ? 'Closing' : clock(left); time.classList.toggle('late', left < 30000); rooms.poker.tick?.() }
  function draw() {
    if (dead) return; tick(); track.style.width = `${Math.max(0, Math.min(100, (l.worth / v.goal) * 100))}%`
    paint(left, [l.free], () => [num(l.free), el('small', {}, ' coins free')]); paint(right, [l.worth], () => [num(l.worth), el('small', {}, ` of ${num(v.goal)}`)])
    const h = l.hand, turn = h?.can, tags = { strip: ['', ''], poker: turn ? ['Your turn', 'coin'] : l.seat ? [num(l.seat.stack), 'dim'] : ['', ''], market: l.market.pos ? [signed(l.market.pos.gain), tone(l.market.pos.gain)] : ['', ''], wheel: ['', ''], jack: l.jack && !l.jack.done ? ['Your turn', 'coin'] : ['', ''], mail: v.fresh ? [`${v.fresh} new`, 'coin'] : ['', ''] }
    for (const k in doors) { const s = doors[k].lastChild; s.textContent = tags[k][0]; s.className = tags[k][1]; doors[k].classList.toggle('call', tags[k][0] === 'Your turn' && floor !== k) }
    note.textContent = fault; rooms[floor].draw()
  }

  // ---- poker
  function poker() {
    const felt = el('div', { class: 'felt' }), bar = el('div', { class: 'acts' }), talk = el('div', { class: 'talk' }), ring = el('i', { class: 'fuse' }); let to = 0, buy = 0.5, over3 = 0, was = { n: 0, board: 0 }
    const say = el('form', { class: 'say', onsubmit: (e) => { e.preventDefault(); const i = e.target.firstChild, w = i.value.trim(); if (w) { i.value = ''; send('say', { words: w }) } } }, el('input', { maxlength: 120, placeholder: 'Say something to the table', 'aria-label': 'Say something to the table', autocomplete: 'off' }), el('button', { type: 'submit' }, 'Say'))
    const area = el('div', { class: 'floor poker' }, !st && el('div', { class: 'table' }, felt), el('div', { class: 'desk below' }, ring, talk, bar, say))
    const spot = (k, n) => { const a = Math.PI / 2 + (k / n) * 2 * Math.PI; return `left:${50 + (innerWidth < 600 ? 38 : 41) * Math.cos(a)}%;top:${49 + 40 * Math.sin(a)}%` }
    function seats(h) {
      const n = h.seats.length, dealt = was.n !== h.n, old = dealt ? 0 : was.board, fresh = (x, yes) => { if (yes) x.classList.add('new'); return x }, winner = h.done && h.seats.filter((s) => s.won)
      return [el('div', { class: 'mid' }, el('div', { class: 'cards' }, h.board.map((c, i) => fresh(card(c), i >= old)), Array.from({ length: 5 - h.board.length }, () => el('span', { class: 'card gap' }))), el('p', { class: 'pot' }, h.done ? `${winner.map((s) => (s.name === 'Mortimer' ? 'You' : s.name)).join(' and ')} ${winner.length > 1 || winner[0].name === 'Mortimer' ? 'win' : 'wins'} ${num(winner.reduce((a, s) => a + s.won, 0))}` : ['Pot ', el('b', {}, num(h.pot))]), h.done && h.shown && el('p', { class: 'dim' }, `with ${winner[0].has}`)),
        h.seats.map((s, i) => { const k = (i - h.me + n) % n, me = i === h.me; return el('div', { class: `seat ${me ? 'me' : ''} ${s.in ? '' : 'out'} ${h.turn === i ? 'turn' : ''} ${h.done && s.won ? 'won' : ''}`, style: spot(k, n) }, el('div', { class: 'cards' }, me ? s.cards.map((c) => fresh(card(c, true), dealt)) : s.in ? (s.cards ?? [null, null]).map((c) => fresh(card(c), dealt || h.done)) : ''), el('div', { class: 'who' }, el('b', {}, me ? 'You' : s.name, i === h.btn && el('u', { title: 'Dealer' }, 'D')), el('span', { class: 'n' }, s.allin && !h.done ? 'All in' : num(s.stack))), el('p', { class: 'did' }, h.done && h.shown && s.in ? s.has : s.did || (h.turn === i && !me ? 'thinking' : ''))) })]
    }
    // over each rival's head: who it is, what is left in front of them, what they just did or said
    const heads = new Map(); let heard = l.talk.at(-1)?.id ?? 0, shown = 0, boarded = 0
    function above(h) {
      const room = st.room('poker'), them = h ? h.seats.filter((_, i) => i !== h.me) : []; room.show(h); for (const [name, t] of heads) if (!them.some((s) => s.name === name)) { st.untag(t.x); heads.delete(name) }
      for (const t of l.talk) if (t.id > heard) { heard = t.id; const x = heads.get(t.who); if (x) { x.quote = t.words; x.till = Date.now() + 6500; room.say(t.who); mumble(t.who, t.words) } }
      if (h && h.n === shown && h.board.length > boarded) sfx('card'); if (h) { if (h.n !== shown) sfx('card'); shown = h.n; boarded = h.board.length }
      for (const s of them) {
        let t = heads.get(s.name); if (!t) { t = { x: el('div', { class: 'tag3' }) }; hang(t.x, () => (st.at === 'poker' && floor === 'poker' ? room.head(s.name) : null)); heads.set(s.name, t) }
        const quote = t.till > Date.now() ? t.quote : '', turn = !h.done && h.seats[h.turn] === s, did = h.done && h.shown && s.in ? s.has : turn ? 'thinking' : s.allin ? 'all in' : s.did || (s.in ? '' : 'folded')
        if (paint(t.x, [s, quote, turn, h.done], () => [el('b', {}, s.name, h.seats[h.btn] === s && el('u', { title: 'Dealer' }, 'D')), !(h.done && s.cards) && el('span', { class: 'n' }, num(s.stack)), h.done && s.cards && el('span', { class: 'two3' }, s.cards.map((c) => card(c))), quote ? el('q', {}, quote) : did && el('span', { class: 'did3' }, did)])) st.resize(t.x)
        t.x.className = `tag3 ${s.in ? '' : 'out'} ${turn ? 'turn' : ''} ${h.done && s.won ? 'won' : ''} ${quote ? 'talks' : ''}`
      }
    }
    const result = (h) => { const w = h.seats.filter((s) => s.won), me = w.length === 1 && w[0].name === 'Mortimer'; return [`${w.map((s) => (s.name === 'Mortimer' ? 'You' : s.name)).join(' and ')} ${w.length > 1 || me ? 'win' : 'wins'} ${num(w.reduce((a, s) => a + s.won, 0))}`, h.shown && ` with ${w[0].has}`] }
    const head = (h, words) => el('p', { class: 'have' }, el('span', {}, words), el('span', { class: 'pot3' }, 'Pot ', el('b', {}, num(h.pot))), el('span', {}, 'You ', el('b', {}, num(h.seats[h.me].stack))))
    function acts(h) {
      if (!l.seat) { if (l.over) return el('p', { class: 'dim' }, 'The tables are closed.'); const bb = l.level.blinds[1], n = () => Math.floor(l.free * buy), amount = el('b', {}, num(n())); return el('div', { class: 'sit' }, el('p', {}, `No-limit Hold’em, blinds ${l.level.blinds.join(' and ')}. How much do you put on the table? `, amount), el('div', { class: 'row' }, [[0.25, 'A quarter'], [0.5, 'Half'], [1, 'Everything']].map(([x, name]) => el('button', { type: 'button', 'aria-pressed': String(buy === x), onclick: () => { buy = x; bar.key = ''; draw() } }, name))), el('button', { class: 'go', disabled: n() < bb * 2, onclick: () => send('sit', { buy: n() }) }, n() < bb * 2 ? `You need ${num(bb * 2)}` : 'Sit down')) }
      const can = h?.can; if (!can) return [h && st && head(h, h.done ? result(h) : h.seats[h.me].in ? `You have ${h.mine}` : 'You folded'), el('div', { class: 'row idle' }, el('p', { class: 'dim' }, !h ? 'Shuffling' : h.done ? (l.over ? 'Last hand. The floors are closing.' : 'Next hand in a moment') : st ? `${h.seats[h.turn]?.name ?? 'The dealer'} is thinking` : h.seats[h.me].in ? `You have ${h.mine}` : 'You are out of this hand'), el('button', { class: 'plain', onclick: () => send('leave') }, 'Leave the table'))]
      const go = (move, x) => { if (move !== 'fold') sfx('chip'); return send('move', { move, n: h.n, to: x }) }, me = h.seats[h.me], sizes = [[0.5, 'Half pot'], [1, 'Pot']].map(([x, name]) => [Math.round((h.pot + can.owe) * x + Math.max(...h.seats.map((s) => s.bet))), name]).filter(([x]) => x >= can.min && x < can.max)
      to = can.min; const big = el('button', { class: 'go', onclick: () => go('raise', to) }), range = el('input', { type: 'range', min: can.min, max: can.max, step: 10, value: can.min, 'aria-label': 'How much to raise to' }), set = (x) => { to = Math.min(can.max, Math.max(can.min, Math.round(x))); if (can.max - to < 10) to = can.max; range.value = to; big.replaceChildren(to === can.max ? 'All in ' : h.street && !can.owe ? 'Bet ' : 'Raise to ', el('b', {}, num(to))) }; range.oninput = () => set(+range.value); set(to)
      return [st ? head(h, `You have ${h.mine}`) : el('p', { class: 'have' }, `You have ${h.mine}`), can.raise && el('div', { class: 'size' }, range, sizes.map(([x, name]) => el('button', { type: 'button', onclick: () => set(x) }, name)), el('button', { type: 'button', onclick: () => set(can.max) }, 'All in')),
        el('div', { class: 'row' }, !can.check && el('button', { onclick: () => go('fold') }, 'Fold'), el('button', { onclick: () => go('call') }, can.check ? 'Check' : ['Call ', el('b', {}, num(can.owe)), can.owe === me.stack && ' (all in)']), can.raise && big)]
    }
    return { box: area, tick() { const h = l.hand; ring.style.width = h?.can && h.left ? `${Math.max(0, h.left - (Date.now() - at)) / 250}%` : '0' }, draw() {
      const h = l.hand; if (st) above(h); else paint(felt, h ? [h.n, h.board, h.pot, h.turn, h.done, h.seats] : ['empty', l.over], () => (h ? (() => { const x = seats(h); was = { n: h.n, board: h.board.length }; return x })() : el('div', { class: 'mid' }, el('p', { class: 'pot' }, l.over ? 'Closed' : 'An empty chair'), el('p', { class: 'dim' }, l.over ? '' : 'The others are waiting for your money.'))))
      if (h?.done && h.n !== over3) { over3 = h.n; const me = h.seats[h.me]; if (me.won) sfx('win'); else if (h.shown && me.in) sfx('lose') } paint(bar, [h?.n, h?.done, !!h?.can, !h?.can && [h?.turn, h?.pot], h?.can?.owe, h?.can?.min, h?.mine, !!l.seat, l.over, !l.seat && Math.floor(l.free * buy)], () => acts(h)); say.hidden = !l.seat
      const said = st ? l.talk.filter((t) => t.who === 'Mortimer').slice(-1) : l.talk.slice(-3); talk.hidden = st && (!l.seat || !said.length || said[0].id < l.talk.at(-1).id - 6); paint(talk, said, () => said.map((t) => el('p', {}, el('b', {}, t.who === 'Mortimer' ? 'You' : t.who), ` ${t.words}`)))
    } }
  }

  // ---- the market
  function market() {
    const chart = el('div', { class: 'chart' }), now = el('p', { class: 'price' }), news = el('div', { class: 'news' }), desk = el('div', { class: 'acts' }); let part = 0.25
    const graph = () => {
      const p = l.market.price, w = 600, h = 260, pos = l.market.pos, all = pos ? [...p, pos.entry] : p, lo = Math.min(...all) * 0.997, hi = Math.max(...all) * 1.003, x = (i) => (i / 119) * (w - 12), y = (q) => 8 + (1 - (q - lo) / (hi - lo || 1)) * (h - 16), off = 120 - p.length, up = p.at(-1) >= p[Math.max(0, p.length - 12)]
      return svg('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `Coin price ${p.at(-1).toFixed(2)}`, preserveAspectRatio: 'none' }, pos ? svg('line', { x1: 0, x2: w, y1: y(pos.entry), y2: y(pos.entry), stroke: '#e6e2d8', 'stroke-dasharray': '6 6', 'stroke-width': 1.5, opacity: 0.6 }) : [], svg('polyline', { points: p.map((q, i) => `${x(i + off)},${y(q)}`).join(' '), fill: 'none', stroke: up ? '#86b98c' : '#e8604f', 'stroke-width': 3, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }), svg('circle', { cx: x(119), cy: y(p.at(-1)), r: 5, fill: up ? '#86b98c' : '#e8604f' }))
    }
    return { box: el('div', { class: 'floor market' }, !st && now, !st && chart, el('div', { class: 'desk' }, news, desk)), draw() {
      const m = l.market, p = m.price, pos = m.pos, was = p[Math.max(0, p.length - 31)]; if (st) st.room('market').show(m, was)
      paint(now, [p.at(-1)], () => [el('b', { class: 'n' }, p.at(-1).toFixed(2)), el('span', { class: tone(p.at(-1) - was) }, ` ${p.at(-1) >= was ? '+' : '−'}${Math.abs((p.at(-1) / was - 1) * 100).toFixed(1)}% in 30 seconds`)]); paint(chart, [p, pos?.entry], graph)
      paint(news, m.news, () => (m.news.length ? [...m.news].reverse().map((x) => el('p', { class: x.kind }, x.words)) : el('p', { class: 'dim' }, 'No news yet. When some comes, the price needs a few seconds to follow.')))
      paint(desk, [pos && [pos.side, pos.stake, pos.gain], part, !pos && Math.floor(l.free * part), l.over], () => {
        if (pos) return [el('div', { class: 'open' }, el('p', {}, `${num(pos.stake)} on ${pos.side > 0 ? 'up' : 'down'}, from ${pos.entry.toFixed(2)}`), el('p', { class: `gain n ${tone(pos.gain)}` }, signed(pos.gain))), el('button', { class: 'go', onclick: async () => { if (await send('sell')) sfx(l.last?.gain > 0 ? 'win' : 'plug') } }, 'Get out now')]
        if (l.over) return el('p', { class: 'dim' }, 'The market is closed.'); const n = Math.floor(l.free * part)
        return [el('p', { class: 'dim' }, `Every 1% the price moves is ${m.lever}% of your stake, won or lost. Getting in costs 4%.`, l.last?.floor === 'market' ? [' Last trade ', delta(l.last.gain), l.last.wiped ? ', wiped out.' : '.'] : ''), el('div', { class: 'row' }, [[0.1, '10%'], [0.25, '25%'], [0.5, 'Half'], [1, 'All']].map(([x, name]) => el('button', { type: 'button', 'aria-pressed': String(part === x), onclick: () => { part = x; draw() } }, name))),
          el('div', { class: 'row' }, ['up', 'down'].map((s) => el('button', { class: `bet ${s}`, disabled: n < 20, onclick: () => { sfx('chip'); send('order', { side: s, stake: n }) } }, `${num(n)} on ${s}`)))]
      })
    } }
  }

  // ---- roulette
  function wheel() {
    const S = 37, slice = 360 / S, xy = (r, a) => `${200 + r * Math.sin(a * Math.PI / 180)},${200 - r * Math.cos(a * Math.PI / 180)}`
    const disc = svg('g', { class: 'disc' }, RING.map((n, i) => { const a = (i - 0.5) * slice, b = (i + 0.5) * slice; return svg('g', {}, svg('path', { d: `M${xy(168, a)}A168,168 0 0 1 ${xy(168, b)}L${xy(104, b)}A104,104 0 0 0 ${xy(104, a)}Z`, fill: n ? (RED.has(n) ? '#7d1f1a' : '#15171a') : '#1f5a3a', stroke: '#8a744b', 'stroke-width': 1 }), svg('text', { x: 200, y: 48, transform: `rotate(${i * slice} 200 200)`, 'text-anchor': 'middle', fill: '#efe8d8', 'font-size': 15, 'font-weight': 700 }, String(n))) }), svg('circle', { cx: 200, cy: 200, r: 104, fill: 'url(#cone)', stroke: '#8a744b', 'stroke-width': 2 }), [0, 90].map((a) => svg('rect', { x: 196, y: 140, width: 8, height: 120, rx: 4, fill: '#b99a62', transform: `rotate(${a} 200 200)` })), svg('circle', { cx: 200, cy: 200, r: 17, fill: '#d7b878' }))
    const ball = svg('g', { class: 'ball' }, svg('circle', { cx: 200, cy: 86, r: 7.5, fill: '#f6f3ea' }))
    const pic = svg('svg', { viewBox: '0 0 400 400', class: 'wheel', role: 'img', 'aria-label': 'Roulette wheel' }, svg('defs', {}, svg('radialGradient', { id: 'rim', cx: '40%', cy: '32%' }, svg('stop', { offset: '60%', 'stop-color': '#3b2616' }), svg('stop', { offset: '100%', 'stop-color': '#150d07' })), svg('radialGradient', { id: 'cone', cx: '42%', cy: '36%' }, svg('stop', { offset: 0, 'stop-color': '#6b4a2a' }), svg('stop', { offset: '100%', 'stop-color': '#24160c' }))), svg('circle', { cx: 200, cy: 200, r: 197, fill: 'url(#rim)' }), svg('circle', { cx: 200, cy: 200, r: 172, fill: '#0b0a09' }), disc, ball)
    let chip = 50, cloth = {}, before = {}, seen = null, angle = 0, roll = 0, spinning = false; const says = el('p', { class: 'says', role: 'status' }), bar = el('div', { class: 'acts' }), cells = {}
    const all = () => Object.values(cloth).reduce((a, b) => a + b, 0), most = (k) => (/^\d/.test(k) ? Math.floor(l.level.most / 5) : l.level.most)
    const cell = (k, name, cls = '') => (cells[k] = el('button', { type: 'button', class: cls, 'aria-label': `Bet on ${name}`, onclick: () => { if (spinning) return; const x = Math.min(chip, l.free - all(), most(k) - (cloth[k] || 0)); if (x > 0) { cloth[k] = (cloth[k] || 0) + x; sfx('chip') } paintCloth() } }, el('span', {}, name)))
    const grid = el('div', { class: 'cloth' }, cell('0', '0', 'zero'), Array.from({ length: 36 }, (_, i) => cell(String(i + 1), String(i + 1), RED.has(i + 1) ? 'red' : 'black')), cell('d1', '1 to 12', 'wide'), cell('d2', '13 to 24', 'wide'), cell('d3', '25 to 36', 'wide'), [['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['even', 'Even'], ['low', '1 to 18'], ['high', '19 to 36']].map(([k, n]) => cell(k, n, `half ${k}`)))
    function paintCloth() { for (const k in cells) { cells[k].querySelector('em')?.remove(); if (cloth[k]) cells[k].append(el('em', {}, num(cloth[k]))) } bar.key = ''; room.draw() }
    async function spin() {
      before = { ...cloth }; spinning = true; says.textContent = 'No more bets'; room.draw(); const ok = await send('spin', { cloth }), r = l.wheel.at(-1); if (!ok) { spinning = false; says.textContent = ''; room.draw(); return }
      sfx('spin'); seen = r.id; angle -= 720 + Math.random() * 360; const at = RING.indexOf(r.n) * slice; roll = Math.ceil((roll + 1440) / 360) * 360 + ((angle + at) % 360 + 360) % 360; disc.style.transform = `rotate(${angle}deg)`; ball.style.transform = `rotate(${roll}deg)`
      const end = () => { spinning = false; sfx(r.gain > 0 ? 'win' : 'lose'); says.replaceChildren(el('b', { class: r.n ? (r.red ? 'red' : '') : 'up' }, `${r.n} ${r.n ? (r.red ? 'red' : 'black') : ''} `), delta(r.gain)); for (const k in cells) cells[k].classList.toggle('hit', k === String(r.n)); cloth = {}; paintCloth() }, quick = matchMedia('(prefers-reduced-motion: reduce)').matches; if (st) Promise.race([st.room('wheel').roll(r.n, quick ? 0.4 : 4.4), new Promise((ok) => setTimeout(ok, 9000))]).then(end); else setTimeout(end, quick ? 300 : 4300)
    }
    const room = { box: el('div', { class: 'floor roulette' }, !st && el('div', { class: 'spin' }, pic, says), el('div', { class: 'desk side' }, st && says, grid, bar)), draw() {
      paint(bar, [all(), chip, spinning, l.over, l.free >= all(), l.level.most], () => [chips([10, 50, 100, 500].filter((n) => n <= l.level.most), () => chip, (n) => { chip = n }), el('div', { class: 'row' }, el('button', { disabled: spinning || !all(), onclick: () => { cloth = {}; paintCloth() } }, 'Clear'), !all() && Object.keys(before).length > 0 && el('button', { disabled: spinning, onclick: () => { cloth = { ...before }; paintCloth() } }, 'Same again'), el('button', { class: 'go', disabled: spinning || !all() || all() > l.free || l.over, onclick: spin }, l.over ? 'Closed' : all() ? `Spin for ${num(all())}` : 'Place a bet'))])
    } }; return room
  }

  // ---- blackjack
  function jack() {
    const him = el('div', { class: 'side21' }), me = el('div', { class: 'side21' }), says = el('p', { class: 'says', role: 'status' }), bar = el('div', { class: 'acts' }), count = el('span', { class: 'count' }); let bet = 100, heard = 0, held = 0, ended = 0
    return { box: el('div', { class: 'floor jack' }, !st && el('div', { class: 'felt21' }, him, says, me), el('div', { class: 'desk' }, st && el('p', { class: 'have' }, count), st && says, bar)), draw() {
      const j = l.jack; if (st) { st.room('jack').show(j); if (j && (j.id !== heard || j.me.length !== held)) sfx('card'); if (j?.done && ended !== j.id) { ended = j.id; setTimeout(() => sfx(j.gain > 0 ? 'win' : j.gain < 0 ? 'lose' : 'chip'), 500) } heard = j?.id; held = j?.me.length; count.replaceChildren(...(j ? [el('span', {}, 'The House ', el('b', {}, j.done ? j.his : ((r) => (r === 12 ? 11 : Math.min(10, r + 2)))(j.him[0] >> 2))), el('span', {}, ' You ', el('b', {}, j.mine))] : [])) }
      paint(him, j ? [j.him, j.done] : 0, () => [el('div', { class: 'cards' }, (j?.him ?? [null, null]).map((c, i) => { const x = card(c, true); if (j && (i > 0 || !j.done)) x.classList.add('new'); return x })), el('p', { class: 'dim' }, 'The House', j?.done && ` ${j.his}`)]); paint(me, j ? [j.me] : 0, () => [el('div', { class: 'cards' }, (j?.me ?? []).map((c, i) => { const x = card(c, true); if (j.me.length === 2 || i === j.me.length - 1) x.classList.add('new'); return x })), el('p', { class: 'dim' }, 'You', j && ` ${j.mine}`)])
      paint(says, j?.done ? [j.id, j.gain] : j ? 'on' : 'off', () => (j?.done ? [`${j.how}. `, delta(j.gain)] : j ? '' : `Closest to 21 wins. The House stops at 17, and blackjack pays 3 to 2.`))
      paint(bar, [j?.done, j?.id, j?.double, j?.me?.length, bet, l.over, l.free >= bet, l.level.most], () => (j && !j.done ? el('div', { class: 'row' }, el('button', { onclick: () => send('hit') }, 'Hit'), el('button', { onclick: () => send('stand') }, 'Stand'), j.double && el('button', { onclick: () => send('double') }, `Double to ${num(j.bet * 2)}`)) : [chips([50, 100, 200, 500], () => bet, (n) => { bet = n; draw() }, 'Bet'), el('button', { class: 'go', disabled: l.over || l.free < bet, onclick: () => send('deal', { stake: bet }) }, l.over ? 'Closed' : l.free < bet ? 'Not enough free coins' : `Deal for ${num(bet)}`)]))
    } }
  }
  show(); timer = setTimeout(poll, 400)
  return { box, stop, mail: rooms.mail.box, floor: () => floor, leave: () => send('shut') }
}
