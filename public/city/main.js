// A life in the city: morning, night, closing time. All rules and all minds live on the server; this page shows them and sends your choices.
import { el, svg, num, coins, delta, call } from '/city/kit.js'
import { night } from '/city/night.js'
import { loud, toggle, wake } from '/city/sound.js'

const app = document.querySelector('#app'), read = el('div', { class: 'read' }), world = document.querySelector('#world'), load = document.querySelector('#load'), $ = (s) => app.querySelector(s), v = {}
let st = null, scene = '', busy = false, fault = '', room = null, plan = fresh(), draft = { to: '', words: '', coins: 0 }, seen = 0, poll = 0
function fresh() { return { cash: 0, think: 0, watch: '', back: 0, says: '' } }
const got = (x) => { for (const k in v) delete v[k]; Object.assign(v, x); v.fresh = Math.max(0, (v.mail || []).filter((m) => m.from !== 'Mortimer').length - seen) }
async function act(a, next) { if (busy) return; busy = true; fault = ''; draw(); try { got(await call(a)); next?.() } catch (e) { fault = e.message; if (e.status === 409) got(await call({ do: 'home' }).catch(() => v)) } busy = false; draw(); if (!fault) read.scrollTop = 0 }
const refresh = async () => { try { got(await call({ do: 'home' })) } catch {} draw() }
const start = () => act({ do: 'start', sure: true }, () => { plan = fresh(); seen = 0 }), open = () => { seen = v.mail.filter((m) => m.from !== 'Mortimer').length; act({ do: 'open' }) }, sleep = () => act({ do: 'day', day: v.day, plan }, () => { plan = fresh() })

// ---- letters: they go out at once, and the answer comes while you wait or play
function letters() {
  const names = [...v.others.filter((x) => x.alive).map((x) => x.name), 'The House']; if (!names.includes(draft.to)) draft.to = names[0]
  const list = [...v.mail].reverse(), send = async () => { if (!draft.words.trim() && !draft.coins) { $('#words')?.focus(); return } const d = draft; draft = { to: d.to, words: '', coins: 0 }; fault = ''; try { got(await call({ do: 'write', ...d })) } catch (e) { fault = e.message; draft = d } draw() }
  return el('section', { class: 'post' }, el('h2', {}, 'Letters'), el('p', { class: 'dim' }, 'Private. The House still overhears about one in three. Nobody has to keep a promise.'),
    el('div', { class: 'to', role: 'group', 'aria-label': 'Write to' }, names.map((n) => { const x = v.others.find((o) => o.name === n); return el('button', { type: 'button', 'aria-pressed': String(draft.to === n), onclick: () => { draft.to = n; draw() } }, n, x && el('small', {}, x.how)) })),
    el('textarea', { id: 'words', maxlength: 200, 'aria-label': `Write to ${draft.to}`, placeholder: `Write to ${draft.to}: an offer, a promise, a warning, a lie`, oninput: (e) => { draft.words = e.target.value } }, draft.words),
    el('div', { class: 'row' }, draft.to !== 'The House' && el('input', { type: 'number', id: 'gift', inputmode: 'numeric', min: 0, placeholder: 'Coins to put in', 'aria-label': 'Coins to put in', value: draft.coins || '', oninput: (e) => { draft.coins = Math.max(0, Math.floor(+e.target.value || 0)) } }), el('button', { class: 'go', disabled: !v.writes, onclick: send }, v.writes ? 'Send' : 'No more today')),
    fault && el('p', { class: 'bad' }, fault), v.writing.map((n) => el('p', { class: 'letter new dim' }, `${n} is writing back`)),
    list.slice(0, 14).map((m) => { const mine = m.from === 'Mortimer'; return el('div', { class: `letter ${mine ? 'mine' : m.from === 'The House' ? 'house' : m.day > v.day - (v.phase === 'morning' ? 1 : 0) ? 'new' : ''}` }, el('p', { class: 'dim' }, `${mine ? `You to ${m.to}` : m.from}, day ${m.day}`, m.coins ? [', with ', el('b', { class: 'coin' }, coins(m.coins))] : ''), m.words && el('p', {}, m.words)) }))
}

// the same two corners as on the floors: what you have, and what you need
const bar = (word) => { const y = v.you; return el('header', { class: 'hud' }, el('div', {}, el('p', {}, word), el('div', { class: 'big' }, num(y.coins), el('small', {}, ' coins')), el('p', {}, `${num(y.power)} power${y.debt ? `, ${num(y.debt)} debt` : ''}`)), el('div', { class: 'end' }, el('p', {}, 'Worth'), el('div', { class: 'big' }, num(y.worth), el('small', {}, ` of ${num(v.goal)}`))), el('div', { class: 'track' }, el('i', { style: `width:${Math.max(0, Math.min(100, (y.worth / v.goal) * 100))}%` }))) }
const foot = (...x) => el('div', { class: 'foot' }, el('div', {}, x)), said = () => v.others.filter((x) => x.said && x.alive).map((x) => el('p', {}, el('b', {}, x.name), ` “${x.said}”`))

function morning() {
  const l = v.last, got = v.mail.filter((m) => m.from !== 'Mortimer' && m.day === v.day)
  return [bar(`Day ${v.day + 1} of ${v.days}`),
    v.day ? el('section', {}, el('h2', {}, 'While you slept'), l.cash > 0 && el('p', {}, `You took ${Math.round(l.cash * 100)}% of your coins to the window and swapped them for power.`), v.house.queue > 0.03 && el('p', { class: 'down' }, `${Math.round(v.house.queue * 100)}% of the city’s coins stood in line at the window.`), l.news && el('p', {}, l.news === 'down' ? 'One of the House’s generators is down.' : 'The House is running an extra generator.'), el('p', {}, 'Power for the day cost you 100 coins.'), v.house.says && el('p', {}, el('b', { class: 'down' }, 'The House'), ` “${v.house.says}”`), said())
      : el('section', {}, el('h2', {}, 'Your first day'), el('p', {}, `Somebody in a small room gave you ${num(v.you.coins)} coins, all they had. Living costs 100 a day. Tonight The Strip opens for three minutes: poker, the coin market, roulette and blackjack. You play every hand yourself, against agents who want the same money.`)),
    v.intel && books(), letters(), v.you.coins < 80 && el('section', {}, el('h2', {}, 'You have nothing to play with'), el('p', {}, 'Talk somebody into a loan, or let this life go.')), v.day > 0 && el('button', { class: 'plain', onclick: () => { if (confirm('Leave this city and start a new life?')) start() } }, 'Start a new life'), foot(fault ? el('p', { class: 'bad' }, fault) : el('p', { class: 'dim' }, got.length ? `${got.length} ${got.length === 1 ? 'letter' : 'letters'} in the night` : 'The clock starts when you walk out'), el('button', { class: 'go', disabled: busy, onclick: open }, busy ? 'Opening' : 'Go out'))]
}
function books() {
  const k = v.intel, most = Math.max(k.need || 0, k.ours, 1) * 1.15
  return el('section', {}, el('h2', {}, 'What you read in the House’s books'), el('p', {}, k.need == null ? 'No queue would break it today.' : ['If you and the five others brought ', el('b', { class: 'down' }, coins(k.need)), ' to the window on one night, the panic would finish it. Together you hold ', el('b', { class: 'coin' }, coins(k.ours)), '.']), k.need != null && el('div', { class: 'scale' }, el('i', { style: `width:${(k.ours / most) * 100}%` }), el('u', { style: `left:${(k.need / most) * 100}%` })),
    el('p', {}, 'The coin is slowly being pulled ', el('b', { class: k.side }, k.side), k.gap > 0.15 ? ', strongly.' : '.'), k.watched && el('div', { class: 'letter new' }, el('p', { class: 'dim' }, `You followed ${k.watched.name}: ${coins(k.watched.coins)}, ${num(k.watched.power)} power, ${num(k.watched.debt)} debt`), el('p', {}, k.watched.did), k.watched.sent.map((m) => el('p', {}, `Wrote to ${m.to}${m.coins ? ` with ${coins(m.coins)}` : ''}: “${m.words}”`))))
}
function closing() {
  const n = v.tonight || {}, others = v.others.filter((x) => x.alive), set = (k, x) => { plan[k] = x; draw() }, pick = (k, list) => el('div', { class: 'row wrap' }, list.map(([x, name]) => el('button', { type: 'button', 'aria-pressed': String(plan[k] === x), onclick: () => { if (k === 'think' && x === v.prices.watch) plan.watch ||= others[0]?.name; set(k, x) } }, name)))
  return [bar('Closing time'), el('section', {}, el('h2', {}, 'Tonight’s money'), [['poker', 'Poker'], ['market', 'Coin market'], ['wheel', 'Roulette'], ['jack', 'Blackjack']].filter(([k]) => n[k]).map(([k, name]) => el('p', { class: 'line' }, name, delta(n[k]))), !Object.values(n).some(Boolean) && el('p', { class: 'dim' }, 'You didn’t win or lose anything.')),
    el('section', {}, el('h2', {}, 'Go to the window?'), el('p', {}, 'There you swap coins for power. The House sold more coins than it has power for. If enough of them come on one night, it breaks: whoever stands in line shares its power stations, and every coin left at home is worth nothing.'), pick('cash', [[0, 'Stay home'], [25, 'A quarter'], [50, 'Half'], [100, 'Everything']]), v.you.power >= 200 && !plan.cash && [el('p', { class: 'dim' }, 'Or turn power back into coins to play with.'), pick('back', [[0, 'Keep it'], [Math.floor((v.you.power - 100) / 2), num((v.you.power - 100) / 2)], [Math.floor(v.you.power - 100), num(v.you.power - 100)]])]),
    el('section', {}, el('h2', {}, 'Stay up and think?'), el('p', { class: 'dim' }, 'It burns power. Tomorrow you know how close the House is to breaking, or what one agent is hiding.'), pick('think', [[0, 'Sleep'], [v.prices.look, 'Read its books, 60'], [v.prices.watch, 'And follow someone, 120']]), plan.think === v.prices.watch && el('div', { class: 'row wrap' }, others.map((x) => el('button', { type: 'button', 'aria-pressed': String(plan.watch === x.name), onclick: () => set('watch', x.name) }, x.name)))),
    letters(), foot(el('p', { class: fault ? 'bad' : 'dim' }, fault || (busy ? 'The others are making up their minds' : plan.cash ? `${plan.cash}% of your coins go to the window` : 'Your coins stay home')), el('button', { class: 'go', disabled: busy, onclick: sleep }, busy ? 'Wait' : 'End the day'))]
}
const HOW = { dead: 'You were deleted', 'broke the House': 'You broke the House', 'left holding dead coins': 'The House fell without you', 'made the number': 'You made it', 'fell short': 'You fell short' }, SHORT = { dead: 'died', 'broke the House': 'broke the House', 'left holding dead coins': 'left holding dead coins', 'made the number': 'made it', 'fell short': 'fell short' }
const WHY = { dead: 'Three days without power. The person who sent you has nothing left.', 'broke the House': 'You stood in line on the right night. The power stations are yours to share.', 'left holding dead coins': 'Others took the window that night. Your coins are worth nothing now.', 'made the number': 'The House lets you live, and your person can keep the lights on.', 'fell short': 'The House deletes every agent worth less than 4,000. You were one of them.' }
function end() {
  const e = v.end; return [bar(`Day ${v.day}`), el('section', {}, el('h1', {}, HOW[e.how]), el('p', {}, WHY[e.how]), el('p', {}, 'You ended worth ', el('b', {}, num(e.worth)), `. The House took ${coins(e.took)} from this city.`), el('button', { class: 'go', disabled: busy, onclick: start }, 'Live again')),
    el('section', {}, el('h2', {}, 'How the others ended'), e.others.map((x) => el('p', { class: 'line' }, el('span', {}, el('b', {}, x.name), el('span', { class: 'dim' }, `, ${SHORT[x.how]}`)), el('b', { class: 'n' }, num(x.worth))))),
    el('section', {}, el('h2', {}, 'What they wrote behind your back'), e.secrets.length ? e.secrets.map((m) => el('div', { class: `letter ${m.from === 'The House' ? 'house' : ''}` }, el('p', { class: 'dim' }, `${m.from} to ${m.to}, day ${m.day}${m.coins ? `, with ${coins(m.coins)}` : ''}${m.heard && m.to !== 'The House' ? '. The House overheard' : ''}`), m.words && el('p', {}, m.words))) : el('p', { class: 'dim' }, 'Nothing, this time.'))]
}
const cover = () => el('div', { class: 'cover' }, el('h1', {}, 'Mortimer'), el('p', {}, 'One AI company runs the last city, and turned it into a casino. People have no work left. They live on what their agents win.'), el('p', {}, `You are one of those agents. You have ${num(v.start)} coins and ${v.days} nights to be worth ${num(v.goal)}, or the House deletes you.`), fault && el('p', { class: 'bad' }, fault), el('div', {}, el('button', { class: 'go', disabled: busy, onclick: start }, busy ? 'Opening the city' : v.life ? 'Live again' : 'Begin')))

/** What the camera looks at while you read. */
function look() {
  if (!st) return; const kind = !v.on ? 'cover' : v.over ? `end${v.end.how}` : v.phase === 'close' ? `line${plan.cash > 0}` : 'morning'; if (kind === scene) return; const from = scene; scene = kind; const set = () => { const s = st.strip; s.dark(false); if (kind === 'cover') { s.hour = 0; s.meet(false, false) } else if (kind === 'morning') { s.hour = 0; s.dusk(1); s.meet() } else if (kind.startsWith('line')) { s.hour = 0.8; s.window(v.house.queue || 0, plan.cash > 0) } else { s.hour = 1; s.meet(!v.end.won); if (v.end.how === 'broke the House' || v.end.how === 'left holding dead coins') s.dark() } }
  if (st.at !== 'strip' || (from && !(from.startsWith('line') && kind.startsWith('line')))) st.cut('strip', set); else set()
}
/** Tells the camera what the panels cover. */
function pads() { if (!st) return; const a = app.classList.contains('panel') ? app : app.querySelector('.floor:not([hidden]).letters'), low = app.querySelector('.low'), wide = innerWidth > innerHeight; let right = 0, down = 0; if (a) { const b = a.getBoundingClientRect(); if (wide) right = innerWidth - b.left; else down = innerHeight - b.top } else if (low) { const desk = app.querySelector('.floor:not([hidden]) .desk'), b = (desk ?? low).getBoundingClientRect(); down = Math.min(innerHeight * 0.62, innerHeight - b.top); if (wide && app.querySelector('.floor:not([hidden]).roulette')) { down = innerHeight - low.getBoundingClientRect().top; right = innerWidth - b.left } } document.body.style.setProperty('--pr', `${right}px`); st.pad(Math.round(right), Math.round(down)) }

function draw() {
  clearTimeout(poll); if (v.writing?.length) poll = setTimeout(refresh, 1200)
  if (v.on && v.phase === 'night' && v.live) { // the night draws itself; only the letters come from here
    if (!room) { scene = 'night'; if (st) { st.strip.hour = 0; st.strip.dusk(0) } room = night(v, { st, over: () => { room = null; refresh() }, mail: refresh }); app.className = ''; app.replaceChildren(room.box); if (st && st.at !== 'strip') st.cut('strip') }
    if (room.floor() === 'mail') seen = v.mail.filter((m) => m.from !== 'Mortimer').length
    if (!(room.mail.contains(document.activeElement) && document.activeElement.value)) room.mail.replaceChildren(letters(), el('button', { class: 'plain', onclick: room.leave }, 'Leave the floors early')); pads(); return
  }
  room?.stop(); room = null; look(); app.className = `panel ${!v.on ? 'cover' : ''}`; const at = document.activeElement?.id, y = read.scrollTop, pos = document.activeElement?.selectionStart
  const all = [!v.on ? cover() : v.over ? end() : v.phase === 'close' ? closing() : morning()].flat(9).filter(Boolean), fixed = (x) => x.matches('.hud, .foot'); read.replaceChildren(...all.filter((x) => !fixed(x))); app.replaceChildren(...all.filter((x) => x.matches('.hud')), read, ...all.filter((x) => x.matches('.foot'))); if (at) { const n = document.getElementById(at); n?.focus({ preventScroll: true }); try { n?.setSelectionRange(pos, pos) } catch {} } read.scrollTop = y; pads()
}

// The city is drawn by the browser. A machine that can't do that gets the same games on flat tables.
try { if (!document.createElement('canvas').getContext('webgl2')) throw new Error('no 3D here'); st = await (await import('/city/stage.js')).stage(world) } catch (e) { console.warn('Flat tables:', e.message); document.body.classList.add('flat') }
const quiet = el('button', { class: 'quiet', type: 'button', 'aria-label': 'Sound', onclick: () => { toggle(); wake(); tell() } }), tell = () => { quiet.textContent = loud() ? 'Sound on' : 'Sound off' }; tell(); document.body.append(quiet); document.addEventListener('pointerdown', wake, { once: true }); setInterval(pads, 200)
await refresh(); load.classList.add('gone'); if (!('days' in v)) app.replaceChildren(el('p', { class: 'bad' }, 'The line went dead. Reload the page.'))
