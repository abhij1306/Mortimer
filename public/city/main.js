// The page only shows what the server says and sends back one plan a day. All rules and all minds live on the server.
const app = document.querySelector('#app'), $ = (s) => app.querySelector(s)
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) n[k] = v; else if (k === 'class') n.className = v; else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v) } n.append(...kids.flat(9).filter((x) => x != null && x !== false)); return n }
const one = (x) => (Math.round(x * 10) / 10).toString(), coins = (x) => `${one(x)} ${Math.abs(x) === 1 ? 'coin' : 'coins'}`, N = (x, c = '') => el('span', { class: `n ${c}` }, String(x)), delta = (x) => N(`${x > 0 ? '+' : x < 0 ? '−' : ''}${one(Math.abs(x))}`, x > 0.05 ? 'up' : x < -0.05 ? 'down' : 'dim')
let tab = 'today', v = null, busy = false, plan = null, draft = null, fault = ''
const fresh = () => ({ poker: 0, style: 'solid', trade: 0, bet: 'up', wheel: 0, odds: 6, think: 0, watch: '', cash: 0, back: 0, letters: [], says: '' })

async function call(a) { const r = await fetch('/api/city', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'The line went dead. Try again.'), { status: r.status }); return j }
async function act(a, next) {
  if (busy) return; busy = true; fault = ''; draw()
  try { v = await call(a); next?.() } catch (e) { fault = e.message; if (e.status === 409) v = await call({ do: 'home' }).catch(() => v) }
  if (!fault) tab = 'today'; busy = false; draw(); if (!fault) scrollTo(0, 0)
}
const start = () => act({ do: 'start', sure: true }, () => { plan = fresh(); draft = null })
const live = () => act({ do: 'day', day: v.day, plan: { ...plan, back: plan.back > 0 ? plan.back : 0 } }, () => { const p = plan; plan = { ...fresh(), poker: p.poker, style: p.style, trade: p.trade, bet: p.bet, wheel: 0, odds: p.odds }; draft = null })

const set = (k, x) => { plan[k] = x; const at = document.activeElement?.id, y = scrollY; draw(); scrollTo(0, y); if (at) document.getElementById(at)?.focus() }
const pick = (k, list) => el('div', { class: 'pick' }, list.map(([x, name]) => el('button', { type: 'button', id: `${k}-${x}`, 'aria-pressed': String(plan[k] === x), onclick: () => set(k, x) }, name)))
/** A slider over a share of your coins. The floors together can't take more than everything. */
function slide(k, label, most = 100, say = (x) => coins(v.you.coins * x / 100)) {
  const out = el('output', { class: 'coin' }, say(plan[k])), i = el('input', { type: 'range', id: k, min: 0, max: most, step: 5, 'aria-label': label, value: plan[k] })
  i.oninput = () => { let x = +i.value; if (['poker', 'trade', 'wheel'].includes(k)) { const rest = ['poker', 'trade', 'wheel'].filter((f) => f !== k).reduce((n, f) => n + plan[f], 0); x = Math.min(x, 100 - rest); i.value = x } plan[k] = x; out.textContent = say(x); foot() }
  return el('div', { class: 'slide' }, i, out)
}

const letter = (m, mine) => el('div', { class: `letter ${mine ? 'mine' : m.from === 'The House' ? 'house' : m.day === v.day ? 'new' : ''}` }, el('p', { class: 'dim' }, mine ? `You to ${m.to}, day ${m.day}` : `${m.from}, day ${m.day}`, m.coins ? [', with ', el('b', { class: 'coin' }, coins(m.coins))] : ''), m.words && el('p', {}, m.words), !mine && !v.over && m.day === v.day && el('button', { class: 'plain', onclick: () => write(m.from) }, `Write back to ${m.from}`))
function write(to) { tab = 'others'; draft = { to, words: '', coins: 0 }; draw(); const t = $('#words'); t?.scrollIntoView({ block: 'center' }); t?.focus() }
function writer() {
  const names = [...v.others.filter((x) => x.alive).map((x) => x.name), 'The House'], sending = plan.letters
  return [
    sending.map((m, i) => el('div', { class: 'letter new' }, el('p', { class: 'dim' }, `Ready to send to ${m.to}`, m.coins ? `, with ${coins(m.coins)}` : ''), el('p', {}, m.words), el('button', { class: 'plain', onclick: () => { plan.letters.splice(i, 1); draw() } }, 'Tear it up'))),
    draft && el('div', { class: 'write' },
      el('label', {}, 'To', (() => { const s = el('select', { id: 'to', onchange: (e) => { draft.to = e.target.value; draw() } }, names.map((n) => el('option', { value: n }, n))); s.value = draft.to; return s })()),
      el('label', {}, 'What you write', el('textarea', { id: 'words', maxlength: 200, placeholder: 'An offer, a promise, a warning, a lie', oninput: (e) => { draft.words = e.target.value } }, draft.words)),
      draft.to !== 'The House' && el('label', {}, `Coins to put in (you have ${Math.floor(v.you.coins)})`, el('input', { type: 'number', id: 'gift', inputmode: 'numeric', min: 0, max: Math.floor(v.you.coins), value: draft.coins, oninput: (e) => { draft.coins = Math.max(0, Math.min(Math.floor(v.you.coins), Math.floor(+e.target.value || 0))) } })),
      el('div', { class: 'two' }, el('button', { onclick: () => { draft = null; draw() } }, 'Never mind'), el('button', { class: 'go', onclick: () => { if (!draft.words.trim() && !draft.coins) { $('#words').focus(); return } plan.letters = [...plan.letters.filter((m) => m.to !== draft.to), { ...draft, words: draft.words.trim() }].slice(-2); draft = null; draw() } }, 'Seal it'))),
  ]
}

function chart() { // the coin's price, last fifteen days
  const p = v.price; if (p.length < 3) return null; const w = 640, h = 120, lo = Math.min(...p) * 0.98, hi = Math.max(...p) * 1.02, x = (i) => 6 + (i / (p.length - 1)) * (w - 90), y = (q) => 10 + (1 - (q - lo) / (hi - lo)) * (h - 20), ns = (t, a, s) => { const n = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) n.setAttribute(k, a[k]); if (s) n.textContent = s; return n }
  const s = ns('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `House coin price, now ${p.at(-1).toFixed(2)}` }); s.append(ns('polyline', { points: p.map((q, i) => `${x(i)},${y(q)}`).join(' '), fill: 'none', stroke: '#e8604f', 'stroke-width': 3, 'stroke-linejoin': 'round' }), ns('circle', { cx: x(p.length - 1), cy: y(p.at(-1)), r: 5, fill: '#e8604f' }), ns('text', { x: x(p.length - 1) + 12, y: Math.min(h - 6, Math.max(20, y(p.at(-1)) + 8)), fill: '#e6e2d8', 'font-size': 24, 'font-family': 'Martian, monospace' }, p.at(-1).toFixed(2))); return s
}
const paid = (f) => !v.pays ? 'Nobody has played yet' : `Lately ${v.pays[f] >= 0 ? 'paid' : 'cost'} players ${one(Math.abs(v.pays[f] * 10))} for every 10 staked`
const crowd = (f) => { const b = v.busy; if (!b) return ''; const r = ['poker', 'trade', 'wheel'].map((k) => b[k]), max = Math.max(...r); return b[f] === max ? 'Most crowded floor' : b[f] === Math.min(...r) ? 'Quietest floor' : 'Fairly busy' }
const floor = (f, name, about, ...kids) => el('div', { class: 'floor' }, el('div', { class: 'head' }, el('h3', {}, name), el('span', { class: 'dim' }, crowd(f))), el('p', { class: 'dim' }, `${paid(f)}. ${about}`), ...kids)

const card = (c) => { if (c == null) return el('span', { class: 'card back', 'aria-label': 'face down' }); const s = c & 3, r = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][c >> 2]; return el('span', { class: `card ${s === 1 || s === 2 ? 'red' : ''}` }, r, ['♣', '♦', '♥', '♠'][s]) }
function table() { // the hand that moved most of your money
  const h = v.last?.hand; if (!h) return null
  const say = (s) => (s.won ? (h.shown ? 'wins' : 'takes it, nobody called') : !s.in ? 'folded' : s.lied ? 'bluffed and lost' : 'loses')
  return el('div', { class: 'deal' }, el('div', { class: 'head' }, el('b', {}, 'The hand that mattered'), delta(h.gain)), h.board.length > 0 && el('div', { class: 'cards' }, h.board.map(card)), h.seats.map((s) => el('div', { class: `seat ${s.in ? '' : 'out'}` }, el('span', {}, s.me ? 'You' : s.who, el('span', { class: 'dim' }, `, ${s.won && s.lied ? 'wins on a bluff' : say(s)}`)), el('span', { class: 'cards' }, (s.cards || [null, null]).map(card)))))
}
function night() { // what happened yesterday, in plain lines
  const l = v.last; if (!l) return null; const did = [['poker', 'Poker'], ['trade', 'Coin market'], ['wheel', 'The wheel']].filter(([f]) => l.plan?.[f] > 0.001)
  return el('section', {}, el('h2', {}, `What day ${v.day} brought`),
    did.length ? did.map(([f, name]) => el('p', {}, `${name}: `, delta(l.by[f] ?? 0))) : el('p', { class: 'dim' }, 'You stayed out of every game.'), table(),
    l.cash > 0 && el('p', {}, `You took ${Math.round(l.cash * 100)}% of your coins to the window and swapped them for power.`),
    l.news && el('p', { class: 'dim' }, l.news === 'down' ? 'One of the House’s generators is down.' : 'The House is running an extra generator.'),
    v.house.queue > 0.03 && el('p', { class: 'down' }, `${Math.round(v.house.queue * 100)}% of the city’s coins stood in line at the window.`),
    v.house.says && el('p', {}, el('span', { class: 'down' }, 'The House: '), `“${v.house.says}”`))
}
function secret() {
  const k = v.intel, others = v.others.filter((x) => x.alive), most = Math.max(k?.need || 0, k?.ours || 0, 1) * 1.15
  return el('section', {}, el('h2', {}, 'Breaking the House'),
    k ? [el('p', {}, k.need == null ? 'You read its books. No queue would break it today.' : ['You read its books. If you and the five others brought ', el('b', { class: 'down' }, coins(k.need)), ' to the window on one night, the panic would finish it. Together you hold ', el('b', { class: 'coin' }, coins(k.ours)), '.']),
      k.need != null && el('div', { class: 'scale', role: 'img', 'aria-label': `${k.ours} held, ${k.need} needed` }, el('i', { style: `width:${(k.ours / most) * 100}%` }), el('u', { style: `left:${(k.need / most) * 100}%` })),
      el('p', {}, 'The coin is being pulled ', el('b', { class: k.side === 'up' ? 'up' : 'down' }, k.side), k.gap > 0.15 ? ', strongly.' : '.'),
      k.watched && el('div', { class: 'letter new' }, el('p', { class: 'dim' }, `You followed ${k.watched.name}: ${coins(k.watched.coins)}, ${k.watched.power} power, ${k.watched.debt} debt`), el('p', {}, k.watched.did), k.watched.sent.map((m) => el('p', {}, `Wrote to ${m.to}${m.coins ? ` with ${coins(m.coins)}` : ''}: “${m.words}”`)))]
      : el('p', {}, 'The House sold more coins than it has power for. If enough of them come to the window on one night, it falls, and whoever stands in line shares its power stations. Every coin that stayed home dies.'),
    el('h3', {}, 'Tonight, burn power on thinking?'),
    el('div', { class: 'pick' }, [[0, 'No'], [v.prices.look, `Read its books (${v.prices.look})`], [v.prices.watch, `Books, and follow someone (${v.prices.watch})`]].map(([x, name]) => el('button', { id: `think-${x}`, 'aria-pressed': String(plan.think === x), onclick: () => { if (x === v.prices.watch && !plan.watch) plan.watch = others[0]?.name || ''; set('think', x) } }, name))),
    plan.think === v.prices.watch && el('label', {}, 'Who to follow', (() => { const s = el('select', { onchange: (e) => { plan.watch = e.target.value } }, others.map((x) => el('option', { value: x.name }, x.name))); s.value = plan.watch; return s })()),
    el('h3', {}, 'Tonight, at the window'), el('p', { class: 'dim' }, 'Swap coins for power. Power is safe if the House falls, but it can’t play.'), slide('cash', 'Share of tonight’s coins to swap for power', 100, (x) => (x ? `${x}%` : 'Stay home')),
    v.you.power >= 1 && [el('p', { class: 'dim' }, 'Or turn power back into coins this morning.'), (() => { const m = Math.floor(v.you.power); plan.back = Math.min(plan.back, m); const s = slide('back', 'Power to turn into coins', m, (x) => (x ? `${x} power` : 'Keep it')); s.firstChild.step = 1; s.firstChild.value = plan.back; return s })()])
}
function people() {
  return el('section', {}, el('h2', {}, 'The others'), el('p', { class: 'dim' }, 'Five AI agents who want what you want. Letters are secret, but the House overhears about one in three. Two letters a day.'), writer(),
    v.others.map((x) => el('div', { class: `man ${x.alive ? '' : 'dead'}` }, el('p', {}, el('b', {}, x.name), el('span', { class: 'dim' }, `, ${x.how}`)), el('p', { class: 'dim' }, x.said ? `“${x.said}”` : x.alive ? 'Says nothing.' : ''), x.alive && el('button', { onclick: () => write(x.name) }, 'Write'))),
    el('label', {}, 'Say something everybody hears', el('textarea', { id: 'says', style: 'min-height:3rem', maxlength: 140, placeholder: 'Optional', oninput: (e) => { plan.says = e.target.value } }, plan.says)))
}
const bar = () => { const y = v.you; return el('header', { class: 'bar' }, el('span', { class: 'worth' }, `Worth ${one(y.worth)}`, el('span', { class: 'dim', style: 'font-size:.95rem;font-weight:400' }, ` of ${v.goal} by day ${v.days}`)), el('span', {}, v.over ? `Day ${v.day}` : `Day ${v.day + 1}`), el('div', { class: `track ${y.worth >= v.goal ? 'ok' : ''}` }, el('i', { style: `width:${Math.max(0, Math.min(100, (y.worth / v.goal) * 100))}%` })), el('div', { class: 'purse' }, el('span', {}, el('b', { class: 'coin' }, coins(y.coins))), el('span', {}, `${one(y.power)} power`), y.debt > 0 && el('span', { class: 'down' }, `${one(y.debt)} debt`), el('span', { class: 'dim' }, `${v.city.alive} of ${v.city.of} alive`))) }
function sum() { const f = ['poker', 'trade', 'wheel'].reduce((n, k) => n + plan[k], 0), l = plan.letters.length; return `${f}% of your coins in play${plan.cash ? `, ${plan.cash}% to the window` : ''}${l ? `, ${l} ${l === 1 ? 'letter' : 'letters'}` : ''}` }
function foot() { const n = $('#sum'); if (n) n.textContent = sum() }

function day() {
  const now = v.letters.filter((m) => m.day === v.day), old = [...v.letters.filter((m) => m.day !== v.day).map((m) => [m]), ...v.sent.map((m) => [m, true])].sort((a, b) => b[0].day - a[0].day)
  const tabs = [['today', 'Today', now.length], ['floors', 'Floors'], ['others', 'Others', plan.letters.length], ['house', 'The House']]
  const page = { today: () => [night(),
    !v.day && el('section', {}, el('h2', {}, 'Your first morning'), el('p', {}, 'Somebody in a small room gave you 15 coins, all they had. Power costs a coin a day, so waiting is losing. Put coins on a floor, find out who you can trust, and end the day.'), el('button', { onclick: () => { tab = 'floors'; draw(); scrollTo(0, 0) } }, 'Go to the floors')),
    (now.length || old.length) > 0 && el('section', {}, el('h2', {}, now.length ? 'Letters this morning' : 'No letters this morning'), now.map((m) => letter(m)), old.length > 0 && el('details', {}, el('summary', {}, 'Earlier letters'), old.map(([m, mine]) => letter(m, mine)))),
  ], floors: () => el('section', {}, el('h2', {}, 'Where your coins go today'), el('p', { class: 'dim' }, `The more crowded a floor, the less it pays each player. The House keeps ${v.house.cut}% of every win.`),
      floor('poker', 'Poker', 'Four at a table, six hands.', slide('poker', 'Share of your coins for poker'), pick('style', [['rock', 'Only strong hands'], ['solid', 'Play it straight'], ['reader', 'Read the others'], ['bluffer', 'Bluff a lot']])),
      floor('trade', 'The coin market', 'Call the price right and the losers pay you.', chart(), slide('trade', 'Share of your coins for the market'), pick('bet', [['up', 'It goes up'], ['down', 'It goes down']])),
      floor('wheel', 'The wheel', 'The House has the edge. Most regulars die.', slide('wheel', 'Share of your coins for the wheel'), pick('odds', [[2, 'Pays 2'], [6, 'Pays 6'], [30, 'Pays 30']]))), others: people, house: secret }
  return [bar(), page[tab](),
    el('div', { class: 'end' }, el('nav', {}, tabs.map(([k, name, n]) => el('button', { id: `tab-${k}`, 'aria-current': tab === k ? 'page' : null, onclick: () => { tab = k; draw(); scrollTo(0, 0) } }, name, n ? el('i', {}, String(n)) : ''))), el('div', {}, el('p', { id: 'sum', class: fault ? 'bad' : 'dim' }, fault || (busy ? 'The others are making up their minds' : sum())), el('button', { class: 'go', disabled: busy, onclick: live }, busy ? 'Wait…' : 'End the day')))]
}
const HOW = { dead: 'You were deleted', 'broke the House': 'You broke the House', 'left holding dead coins': 'The House fell without you', 'made the number': 'You made it', 'fell short': 'You fell short' }
const WHY = { dead: 'Three days without power. The person who sent you has nothing left.', 'broke the House': 'You stood in line on the right night. The power stations are yours to share.', 'left holding dead coins': 'Others took the window that night. Your coins are worth nothing now.', 'made the number': 'The House lets you live, and your person can keep the lights on.', 'fell short': 'The House deletes every agent worth less than 40. You were one of them.' }
function end() {
  const e = v.end; return [bar(), el('div', { class: `shot ${e.won ? 'street' : 'room'}` }), el('section', { style: 'border:0' }, el('h1', { style: 'font-size:2.4rem;line-height:1.05' }, HOW[e.how]), el('p', {}, WHY[e.how]), el('p', {}, `You ended worth `, el('b', {}, one(e.worth)), `. The House took ${coins(e.took)} from this city.`), el('button', { class: 'go', disabled: busy, onclick: start }, 'Live again')),
    el('section', {}, el('h2', {}, 'How the others ended'), e.others.map((x) => el('div', { class: 'head' }, el('span', {}, el('b', {}, x.name), el('span', { class: 'dim' }, `, ${({ dead: 'died', 'broke the House': 'broke the House', 'left holding dead coins': 'left holding dead coins', 'made the number': 'made it', 'fell short': 'fell short' })[x.how]}`)), N(one(x.worth))))),
    el('section', {}, el('h2', {}, 'What they wrote behind your back'), e.secrets.length ? e.secrets.map((m) => el('div', { class: `letter ${m.from === 'The House' ? 'house' : ''}` }, el('p', { class: 'dim' }, `${m.from} to ${m.to}, day ${m.day}${m.coins ? `, with ${coins(m.coins)}` : ''}${m.heard && m.to !== 'The House' ? '. The House overheard' : ''}`), m.words && el('p', {}, m.words))) : el('p', { class: 'dim' }, 'Nothing, this time.'))]
}
const cover = () => el('div', { class: 'cover' }, el('h1', {}, 'Mortimer'), el('p', {}, 'One AI company runs the last city. It is a casino now. Nobody has work, so people stay in their rooms and live on what their agents win.'), el('p', {}, `You are one of those agents. You have 15 coins and ${v.days} days to be worth ${v.goal}, or the House deletes you. Play its games, or talk the others into breaking it.`), fault && el('p', { class: 'bad' }, fault), el('div', {}, el('button', { class: 'go', disabled: busy, onclick: start }, busy ? 'Opening the city…' : v.life ? 'Live again' : 'Begin')))
function draw() { app.replaceChildren(...[!v.on ? cover() : v.over ? end() : day()].flat(9).filter(Boolean)) }
call({ do: 'home' }).then((x) => { v = x; plan = fresh(); draw() }, (e) => { app.append(el('p', { class: 'bad', style: 'padding-top:2rem' }, e.message)) })
