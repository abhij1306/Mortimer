// The front of the house. A neon slot machine deals trades and Mortimer turns them down, one big thing on screen at a time.
// The reels only choose the question. Every number comes from real past prices, and his lines were written by the model earlier; the answer says so.
import { day, esc, num, pct, post } from './dom.js';
import { opening } from './feed.js';
import { read, simple } from './plain.js';
import { forget, remembered, talk } from './talk.js';
import { hint } from './terms.js';
import { brawl, hear, live, mend, offer, rule } from './deeds.js';
import { eyes, watch } from './eyes.js';
import { press, recalls, teaser } from './faces.js';
import { isRule, read as readRule } from './rule.js';

const HOLDS = [[7, '1 week'], [14, '2 weeks'], [30, '1 month'], [60, '2 months'], [90, '3 months'], [180, '6 months']], STOPS = [5, 8, 10, 15, 20, 25, 30, 40].map((x) => [x, `−${x}%`]), calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s, el = document) => el.querySelector(s), wait = (ms) => new Promise((ok) => setTimeout(ok, calm.matches ? Math.min(ms, 60) : ms)), any = (a) => a[Math.floor(Math.random() * a.length)];
const tubes = (t) => [...t].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join(''), bulbs = (n) => `<span class="bulbs" aria-hidden="true">${Array.from({ length: n }, (_, i) => { const q = (i / n) * 4, s = Math.floor(q), f = (q - s) * 100, [x, y] = [[f, 0], [100, f], [100 - f, 100], [0, 100 - f]][s]; return `<b style="left:${x}%;top:${y}%;--k:${i % 3}"></b>`; }).join('')}</span>`;

// ---- noise ----
let loud = false, box = null;
function tone(f, long, kind = 'square', much = 0.05, slide = 0) { if (!loud) return; box ??= new AudioContext(); const o = box.createOscillator(), g = box.createGain(), t = box.currentTime; o.type = kind; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + long); g.gain.setValueAtTime(much, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(box.destination); o.start(t); o.stop(t + long); }
const clunk = () => tone(140, 0.09, 'square', 0.08, 60), tick = () => tone(900, 0.02, 'square', 0.02), honk = () => { tone(155, 0.9, 'sawtooth', 0.12, 88); tone(149, 0.9, 'sawtooth', 0.12, 82); }, ding = () => [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.1), i * 110));

// ---- the machine ----
const ASKS = [['I bought Solana at 180 and I’m down bad. Sell or hold?', 'Where you stand, and one exit'], ['Dogecoin fell 60%, so it has to bounce, right?', 'Your reason, tested on past prices'], ['Buy any coin that falls three days in a row, sell after two weeks', 'Your own rule, tested since 2017'], ['Which coin looks like one that died?', 'Today’s charts next to dead ones', '!']];
const reels = {}; let st = null, ui = null, turn = 0;
export const joint = '<section class="joint" id="joint" data-act="idle"></section>';
const sound = () => `<button type="button" class="plain noise" data-noise>${loud ? 'Sound is on' : 'Turn the sound on'}</button>`, tally = () => { const p = st.pulls, n = p.no + p.nah, all = n + p.maybe; return all < 5 ? '' : `This machine has turned down <b class="odo">${[...String(n).padStart(3, '0')].map((d) => `<i>${d}</i>`).join('')}</b> of ${num(all, 0)} pulls, our own tests included`; };
export function mount(state, u, ask) {
  st = state; ui = u; const el = document.getElementById('joint'); if (!el || el.dataset.up) return; el.dataset.up = 1; const shows = tales();
  el.innerHTML = `<div class="rays" aria-hidden="true"></div>
  <header class="sign">${bulbs(64)}${eyes()}<h1 aria-label="Mortimer">${tubes('Mortimer')}</h1><p>The crypto slot machine that talks you out of it</p></header>
  <div class="screen" id="screen" aria-live="polite"><div class="now idle"><p class="huge">Bring me a crypto trade. I’ll tell you why not.</p></div></div>
  <form class="floor" id="machine"><section class="machine" aria-label="Pick a trade">${bulbs(60)}<div class="reels">${reel('coin', 'Buy this coin')}${reel('hold', 'Hold it')}${reel('stop', 'Sell if it falls')}</div><button type="button" class="pull" data-pull><b>Pull</b><small>Deal me a trade</small></button><p class="notes" id="notes" role="alert" hidden></p></section>
  <section class="asker"><h2>Or ask me anything</h2><div class="askhim"><input name="words" maxlength="400" autocomplete="off" placeholder="Should I buy Dogecoin?" aria-label="Your question, your trade or your rule, in your own words"><button class="yes">Ask</button></div>
  <ul class="samples">${ASKS.filter((a) => a[2] !== '!' || st.faces).map(([say, get, what]) => `<li><button type="button" data-type="${esc(what ?? say)}"><b>${esc(say)}</b><span>${esc(get)}</span></button></li>`).join('')}</ul></section></form>
  <section class="memory" id="memory" hidden></section>
  <p class="tally"><span id="tally">${tally()}</span> ${sound()}</p>
  ${teaser(st)}${shows.length ? `<section class="backroom"><h2>His agents fight before he says yes</h2><p>Eight AI agents read charts, news and futures, then argue it out. These fights really happened.</p><div class="bills">${shows.slice(0, 3).map(poster).join('')}</div></section>` : ''}${proof()}`;
  watch(); remembered(); lists(); for (const k of ['coin', 'hold', 'stop']) place(k, ui.dig[k]);
  if (ask) judge({ ...ui.dig, link: true });
}
/** How good he really is, from his own marked answers. */
function proof() { const m = st.learned?.marks?.exam, x = m?.said_most_would_lose; return x ? `<section class="proof"><h2>Is he any good?</h2><p>We made him answer ${num(m.asked, 0)} old questions from 2023 and 2024, knowing only what was known that day.</p><div><p><b>${x.he_said_lose_pct}</b><span>of 100 of his bad bets would lose, he said</span></p><p><b>${x.lost_pct}</b><span>of 100 really lost. Too gloomy, and he admits it</span></p></div><button type="button" class="no" data-go="strategies">See his whole record</button></section>` : ''; }
const reel = (k, t) => `<div class="reel" data-reel="${k}"><span>${t}</span><div class="glass"><ul></ul></div><select data-pick="${k}" aria-label="${t}"></select></div>`;
function lists() { reels.coin = [...st.coins].sort((a, b) => a[1].localeCompare(b[1])); reels.hold = HOLDS; reels.stop = STOPS; }
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), nice = (k, v, r) => (k === 'coin' ? r?.name ?? v : k === 'hold' ? `${v} days` : `−${v}%`), short = (n) => n.replace(/^OFFICIAL TRUMP$/, 'Trump').replace(' Financial', '').replace(' Protocol', '');
/** Puts a value in the window. With `spin` the strip rolls past the others first. */
function place(k, v, { spin = 0, r } = {}) {
  let a = reels[k]; if (!a.some(([x]) => x === v)) { a = reels[k] = [...a.filter((x) => !x[2]), [v, nice(k, v, r), true]]; if (k !== 'coin') a.sort((x, y) => x[0] - y[0]); }
  const el = $(`[data-reel="${k}"]`), ul = $('ul', el), n = a.length, was = Math.max(0, a.findIndex(([x]) => x === el.now)), at = a.findIndex(([x]) => x === v), loops = Math.max(2, Math.ceil(12 / n)); ul.innerHTML = Array.from({ length: loops + 2 }, () => a).flat().map(([, t]) => `<li class="${short(String(t)).length > 10 ? 'long' : ''}">${esc(short(String(t)))}</li>`).join('');
  const set = (i, ms) => { ul.style.transition = ms ? `transform ${ms}ms cubic-bezier(.12,.7,.18,1.04)` : 'none'; ul.style.transform = `translateY(calc(var(--row) * ${-(i - 1)}))`; }; const pickEl = $('select', el); pickEl.innerHTML = a.map(([x, t]) => `<option value="${esc(x)}">${esc(t)}</option>`).join(''); pickEl.value = v; el.now = v;
  if (!spin || calm.matches) return set(n + at, 0); set(n + was - (was + n > n * 2 - 1 ? n : 0), 0); void ul.offsetWidth; set(n * loops + at, spin); setTimeout(() => { set(n + at, 0); clunk(); el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 260); }, spin + 30);
}

// ---- the answer, one act at a time ----
const WORD = { no: 'NO.', nah: 'NAH.', maybe: 'MAYBE.' }, kind = (r) => (!r.listed || r.verdict === 'buried' ? 'no' : r.why.split || r.verdict === 'breathing' ? 'maybe' : 'nah');
function act(name, html) { const j = document.getElementById('joint'), s = document.getElementById('screen'); if (!j || !s) return null; j.dataset.act = name; s.innerHTML = `<div class="now ${name}">${html}</div>`; return s.firstChild; }
/** Without a line of his own on file for the coin, code puts one together from the numbers. */
const quip = (r) => st.lines?.by?.[r.coin] ?? (r.listed ? `${100 - r.won_pct} of 100 trades like this lost money. Next.` : `${r.name}? Too small for my door.`);
/** A hundred bulbs, one for each trade in a hundred. False when something else took the screen meanwhile. */
async function count(mine, lost, about) {
  const order = Array.from({ length: 100 }, (_, i) => i).sort((a, b) => ((a * 37 + 11) % 101) - ((b * 37 + 11) % 101)), dead = new Set(order.slice(0, lost)), el = act('count', `<div class="tell"><p class="huge"><output>0</output> <em>lost money</em></p><p class="under">${esc(about)}</p></div><div class="hundred" aria-hidden="true">${Array.from({ length: 100 }, () => '<i></i>').join('')}</div>`); if (!el) return false;
  const lamps = [...el.querySelectorAll('.hundred i')], out = $('output', el); for (let i = 0, n = 0; i < 100; i++) { const bust = dead.has(i); lamps[i].className = bust ? 'bust' : 'won'; if (bust) out.textContent = ++n; tick(); if (i % 2 === 0) { await wait(34); if (mine !== turn) return false; } } out.textContent = lost; await wait(1300); return mine === turn;
}
/** One word across the whole screen. */
async function slam(mine, word, k, about = '') {
  const s = document.createElement('div'); s.className = `slam v-${k} ${word.length > 6 ? 'long' : ''}`; s.innerHTML = `<div aria-hidden="true">${`<span>${`${word} `.repeat(14)}</span>`.repeat(9)}</div>${eyes(k)}<strong>${word}</strong>${about ? `<p>${esc(about)}</p>` : ''}`; document.body.append(s); if (k === 'maybe') ding(); else honk(); s.onclick = () => s.remove(); await wait(about ? 2300 : 1700); s.classList.add('gone'); setTimeout(() => s.remove(), 420); return mine === turn;
}
/** What the other acts need from the machine. */
export const stage = { act, count, slam, wait, tick, ding, honk, take: () => ++turn, mine: (m) => m === turn && !!document.getElementById('joint'), busy: (on) => $('#machine')?.classList.toggle('busy', on), top: () => document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }), get st() { return st; }, get ui() { return ui; }, show: () => { for (const k of ['coin', 'hold', 'stop']) place(k, ui.dig[k]); }, name: (c) => reels.coin?.find(([x]) => x === c)?.[1] ?? c };
async function judge(ask, dealt = false) {
  const mine = ++turn; const box = $('#machine'); box.classList.add('busy'); const bad = $('#notes'); bad.hidden = !ui.notes?.length; bad.textContent = (ui.notes ?? []).join(' '); bad.classList.remove('bad');
  act('spin', `<p class="huge">${esc(any(['Hold still.', 'Let me look at you.', 'Oh, this one.', 'Here we go.']))}</p>`); if (innerWidth < 760 || !dealt) document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' });
  for (const [i, k] of ['coin', 'hold', 'stop'].entries()) if (reels[k].some(([x]) => x === ask[k]) && (dealt || $(`[data-reel="${k}"]`).now !== ask[k])) place(k, ask[k], { spin: 900 + i * 420 });
  let r; try { [r] = await Promise.all([post('pull', ask), wait(dealt ? 1950 : 1200)]); } catch (e) { if (mine !== turn) return; box.classList.remove('busy'); bad.hidden = true; act('fault', `<p class="huge">Not that one.</p><p class="under">${esc(e.message)}</p>`); return; }
  if (mine !== turn || !document.getElementById('joint')) return; for (const k of ['coin', 'hold', 'stop']) if ($(`[data-reel="${k}"]`).now !== r[k]) place(k, r[k], { r }); ui.dig = { coin: r.coin, hold: r.hold, stop: r.stop }; st.pulls = r.pulls ?? st.pulls; history.replaceState(null, '', `#${r.coin}-${r.hold}-${r.stop}`);
  if (!(await count(mine, 100 - r.won_pct, `of every 100 past trades in coins that looked like ${r.name} does today`))) return;
  await verdict(r, mine);
}
async function verdict(r, mine) {
  const k = kind(r); if (!(await slam(mine, WORD[k], k, `${r.name}, ${HOLDS.find(([h]) => h === r.hold)?.[1] ?? `${r.hold} days`}: ${100 - r.won_pct} of 100 lost`))) return;
  const mark = st.lines?.by?.[r.coin] ? hint(`Mortimer’s own words, written by the AI on ${day(st.lines.on)} after looking at every coin on his desk. The numbers around them are worked out now, without AI.`) : '';
  const el = act(`answer v-${k}`, `<div class="ruling"><strong>${WORD[k]}</strong><blockquote>${esc(quip(r))} ${mark}</blockquote></div><ul class="signs">${r.why.signs.map((x) => `<li class="${x.good ? 'good' : ''}"><b>${esc(x.big)}</b><span>${esc(x.text)}</span></li>`).join('')}</ul><div class="next"><button type="button" class="yes" data-better>So what would you do?</button><button type="button" class="no" data-beg>Talk him into it</button>${st.faces ? '<button type="button" class="no" data-faces>Who does it look like?</button>' : ''}${st.door !== null && st.coins.some(([c]) => c === r.coin) ? '<button type="button" class="no" data-brawl>Make his agents fight over it</button>' : ''}<button type="button" class="plain" data-pull>Deal another</button><button type="button" class="plain" data-every>See all ${num(r.past, 0)} past trades</button>${r.why.change?.length && k !== 'maybe' ? `<p class="hope"><b>What would change his mind:</b> ${esc(cap((r.why.change.find((c) => !c.includes(', and ')) ?? r.why.change[0]).replace(/\.$/, '')))}.</p>` : ''}</div>`); if (!el) return;
  el.r = r; ui.judged = true; remembered(); $('#machine').classList.remove('busy'); $('#tally').innerHTML = tally();
}
/** Every length and every exit of the same trade, 48 in all. */
async function beg() {
  const mine = ++turn, coin = ui.dig.coin, name = reels.coin.find(([c]) => c === coin)?.[1] ?? coin; $('#machine').classList.add('busy'); const el = act('beg', `<div class="tell"><p class="huge">Fine. I’ll try them all.</p><p class="under">Every way to buy ${esc(name)}: six lengths, eight exits.</p></div><div class="grid48"><i></i>${STOPS.map(([, t]) => `<span>${t}</span>`).join('')}${HOLDS.map(([h, t]) => `<span>${t}</span>${STOPS.map(([s]) => `<button type="button" data-try="${h}-${s}" aria-label="${t}, out at −${s}%"></button>`).join('')}`).join('')}</div>`); if (!el) return;
  const cells = [...el.querySelectorAll('[data-try]')]; let i = 0; const hum = setInterval(() => { cells[i++ % 48].classList.toggle('try'); tick(); }, calm.matches ? 500 : 60); let r; try { [r] = await Promise.all([post('versions', { coin }), wait(2600)]); } catch (e) { clearInterval(hum); if (mine === turn) { act('fault', `<p class="huge">Enough.</p><p class="under">${esc(e.message)}</p>`); $('#machine').classList.remove('busy'); } return; } clearInterval(hum); if (mine !== turn || !el.isConnected) return;
  for (const [j, c] of cells.entries()) { const [h, s] = c.dataset.try.split('-').map(Number), v = r.all.find((x) => x.hold === h && x.stop === s); c.className = v.ok ? 'pass' : 'nope'; c.textContent = v.lost; c.dataset.tip = `${v.lost} of 100 lost. ${pct(v.average_pct, 1)} a trade on average, Bitcoin ${pct(v.bitcoin_pct, 1)}.`; if (j % 4 === 0) { tick(); await wait(45); if (mine !== turn) return; } }
  if (r.ok) ding(); else honk(); const b = r.best, how = `${HOLDS.find(([h]) => h === b.hold)[1]}, out at −${b.stop}%`, why = hint('A version counts only if the typical trade made money, the average beat Bitcoin on the same days, and it happened in at least 12 different months. Try 48 and keep the best, and luck alone will flatter you.');
  $('.tell', el).innerHTML = r.ok ? `<p class="huge">${r.ok} of 48 got past me. ${why}</p><p class="under">The best: ${how}. ${b.lost} of 100 still lost money.</p>` : `<p class="huge">48 tries. Still no. ${why}</p><p class="under">The best average came from ${how}: ${pct(b.average_pct, 1)} a trade. Bitcoin on the same days: ${pct(b.bitcoin_pct, 1)}. And ${b.lost} of 100 lost.</p>`; $('#machine').classList.remove('busy');
  el.insertAdjacentHTML('beforeend', '<p class="key48">Each number is how many in 100 lost money. Press one to see it.</p><div class="next"><button type="button" class="yes" data-better>So what would you do?</button></div>');
}

// ---- the fight ----
const title = (h) => (h.kind === 'hearing' ? `Should anyone buy ${h.name}?` : h.kind === 'shift' ? 'Find me a trade worth the risk.' : opening(h.text, 90));
/** The runs he has retold, newest first, those that ended in a trade before the others. */
export function tales(s = st) { const by = new Map(); for (const x of s.items) if (x.talk && s.shows?.[x.talk] && !by.has(x.talk)) by.set(x.talk, { talk: x.talk, head: x, show: s.shows[x.talk], items: s.items.filter((q) => q.talk === x.talk) }); return [...by.values()].reverse().sort((a, b) => (b.show.verdict === 'MAYBE') - (a.show.verdict === 'MAYBE')); }
/** Fights before the entry was finished were the makers' own test trades, and the page says so. */
const OPENED = Date.parse('2026-12-28T12:00:00Z'), tested = (h) => h.own || new Date(h.at).getTime() < OPENED, asks = (h) => (h.kind !== 'hearing' ? 'The owner asked' : tested(h) ? 'Our own test trade' : 'A visitor asked');
export const poster = (t) => { const v = t.show.verdict === 'MAYBE' ? 'MAYBE' : 'NO', who = [...new Set(t.show.beats.map((b) => b.who))].filter((w) => w !== 'lead' && w !== 'owner').map((w) => st.crew.find((c) => c.id === w)).filter(Boolean); return `<button type="button" class="bill v-${v.toLowerCase()}" data-fight="${esc(t.talk)}"><small>${asks(t.head)}</small><b>${esc(title(t.head))}</b><ul>${who.map((c) => `<li class="w-${esc(c.id)}">${esc(c.name)}<i>${esc(c.job)}</i></li>`).join('')}</ul><strong>${v}.</strong><q>${esc(t.show.closing)}</q><span>Watch the fight</span></button>`; };
export const ring = '<section class="ring" id="ring"></section>'; let bout = null;
export function fight(state, u) {
  st = state; ui = u; const el = document.getElementById('ring'); if (!el || el.dataset.up) return; el.dataset.up = 1; const all = tales(); if (live.talk && ui.watch === live.talk) return onAir(el); const t = all.find((x) => x.talk === ui.watch) ?? all[0]; if (!t) return; const who = (id) => st.crew.find((c) => c.id === id), call = t.items.find((x) => x.kind === 'call'), step = t.items.find((x) => x.during);
  const beats = [{ who: 'owner', name: t.head.kind !== 'hearing' ? 'The owner asks' : tested(t.head) ? 'A test trade' : 'A visitor asks', says: title(t.head) }, ...t.show.beats.map((b) => ({ ...b, name: who(b.who)?.name ?? 'Mortimer', job: b.who === 'lead' ? 'Runs the place' : who(b.who)?.job }))];
  el.innerHTML = `<header><span class="rec">A real run, ${day(t.head.at)}</span>${hint(`His crew really did this work with live tools${step ? ', and the owner broke in halfway' : ''}. Mortimer then cut it down to these lines from the full record. "Every word" shows the whole thing.`)}</header><div class="mic" id="mic"></div><ol class="pips">${[...beats, 0].map((_, i) => `<li><button type="button" data-beat="${i}" aria-label="Part ${i + 1}"></button></li>`).join('')}</ol>
  <div class="next"><button type="button" class="yes" data-hold>Pause</button><button type="button" class="plain" data-read="${esc(t.talk)}">Every word they said</button>${call ? `<button type="button" class="plain" data-call="${esc(call.call)}">The trade in full</button>` : ''}</div>${recalls(t.show.notes)}${all.length > 1 ? `<section class="backroom"><h2>More fights</h2><div class="bills">${all.filter((x) => x !== t).slice(0, 3).map(poster).join('')}</div></section>` : ''}`;
  clearTimeout(bout?.t); bout = { beats, show: t.show, i: 0, on: !calm.matches, el }; speak();
}
/** The same ring while the agents are still at it. Lines appear when they are said, and between them you see who is doing what. */
function onAir(el) {
  el.innerHTML = '<header><span class="rec">Live, on your trade</span></header><div class="mic" id="mic"></div><ul class="corner" id="corner"></ul><ol class="pips"></ol><div class="next"><button type="button" class="yes" data-hold>Pause</button></div>'; clearTimeout(bout?.t); bout = { beats: [], show: null, i: 0, on: true, el, live: true }; heard(); speak();
}
function heard() {
  if (!bout?.live || !bout.el.isConnected) return; const h = hear(st), first = { who: 'owner', name: 'You', says: `Should I buy ${h.head?.name ?? S0(ui.dig.coin)}?` }; bout.show = h.show ?? null; bout.failed = h.failed; const said = [...h.beats]; if (h.show && said.at(-1)?.says === h.show.closing) said.pop(); bout.beats = [first, ...said];
  const pips = $('.pips', bout.el), want = bout.beats.length + (h.show ? 1 : 0); if (pips.children.length !== want) pips.innerHTML = Array.from({ length: want }, (_, i) => `<li><button type="button" data-beat="${i}" aria-label="Part ${i + 1}" class="${i < bout.i ? 'past' : i === bout.i ? 'on' : ''}"></button></li>`).join('');
  const line = h.show ? '' : h.at.map((x) => `<li class="w-${esc(x.who)}"><b>${esc(x.name)}</b><span>${esc(x.doing)}</span></li>`).join(''), c = $('#corner', bout.el); if (c.html !== line) { c.html = line; c.innerHTML = line; } if (bout.idle && (bout.i < bout.beats.length || bout.show || bout.failed)) speak();
}
const S0 = (c) => st.coins.find(([x]) => x === c)?.[1] ?? c;
function speak() {
  const { beats, show, i, el } = bout; if (!el.isConnected) return; clearTimeout(bout.t); const mic = $('#mic', el), b = beats[i], end = i >= beats.length; bout.idle = false;
  if (end && !show) { bout.idle = true; if (bout.failed) { bout.live = false; mic.className = 'mic w-lead'; mic.innerHTML = '<h2>They gave up</h2><p>Something broke. No ruling is better than a made up one.</p>'; $('[data-hold]', el).hidden = true; } else if (!i || mic.dataset.wait !== String(i)) { mic.dataset.wait = i; mic.className = 'mic w-lead waiting'; const other = st.status.talk && st.status.talk !== live.talk; mic.innerHTML = `<h2>${other ? 'Wait your turn' : i > 1 ? 'Hold on' : 'Quiet'}</h2><p>${other ? 'Somebody else’s trade is in the ring. Yours is next.' : 'They are looking things up.'}</p>`; } return; } el.querySelectorAll('[data-beat]').forEach((x, j) => { x.className = j < i ? 'past' : j === i ? 'on' : ''; }); $('[data-hold]', el).textContent = end ? 'Watch it again' : bout.on ? 'Pause' : 'Play';
  const words = (t) => t.split(' ').map((w, j) => `<span style="--i:${j}">${esc(w)}</span>`).join(' '); if (end) { mic.className = `mic end ${show.verdict === 'MAYBE' ? 'v-maybe' : 'v-no'}`; mic.innerHTML = `${eyes(show.verdict === 'MAYBE' ? 'maybe' : 'no')}<strong>${show.verdict}.</strong><p>${words(show.closing)}</p>`; if (bout.live) $('.rec', el).textContent = 'That was live, on your trade'; if (bout.live && !$('[data-read]', el)) $('.next', el).insertAdjacentHTML('beforeend', `<button type="button" class="no" data-go="today">Bring another trade</button><button type="button" class="plain" data-read="${esc(live.talk)}">Every word they said</button>`); if (bout.live) $('.next', el).insertAdjacentHTML('afterend', el.querySelector('.recalls') ? '' : recalls(show.notes)); if (show.verdict === 'MAYBE') ding(); else honk(); return; }
  mic.className = `mic w-${esc(b.who)} ${i % 2 ? 'right' : ''}`; mic.innerHTML = `${b.who === 'lead' ? eyes() : ''}<h2>${esc(b.name)}</h2>${b.job ? `<small>${esc(b.job)}</small>` : ''}<p>${words(b.says)}</p>`; clunk(); if (bout.on) bout.t = setTimeout(() => { if (document.hidden) return speak(); bout.i++; if (bout.live) heard(); if (!bout.idle) speak(); }, 1900 + b.says.length * 52);
}

// ---- hands ----
/** Clicks on the machine and in the ring. Returns true when the click was for them. */
export function touch(b, go) {
  const d = b.dataset; if (d.noise !== undefined) { loud = !loud; b.textContent = loud ? 'Sound is on' : 'Turn the sound on'; if (loud) ding(); return true; }
  if (d.pull !== undefined) { const c = st.coins.filter(([x]) => x !== ui.dig.coin); ui.notes = []; $('#machine input').value = ''; ui.dig = { coin: any(c)[0], hold: any(HOLDS)[0], stop: any(STOPS.slice(1, 7))[0] }; judge({ ...ui.dig }, true); document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }); return true; }
  if (press(d)) return true; if (d.same !== undefined) { judge({ ...ui.dig }); return true; } if (d.forget !== undefined) { forget(); return true; } if (d.better !== undefined) { offer(); return true; } if (d.mend !== undefined) { mend(); return true; } if (d.brawl !== undefined) { brawl(go); return true; }
  if (d.type) { if (d.type === '!') return press({ lineup: '' }); $('#machine input').value = d.type; said(d.type); return true; } if (d.idea !== undefined) { const i = $('#machine input'); i.value = ''; i.focus(); i.scrollIntoView({ block: 'center', behavior: 'smooth' }); return true; }
  if (d.beg !== undefined) { beg(); return true; } if (d.try) { const [hold, stop] = d.try.split('-').map(Number); if (!b.className || b.className === 'try') return true; ui.notes = []; ui.dig = { ...ui.dig, hold, stop }; judge({ ...ui.dig }); return true; }
  if (d.fight) { ui.watch = d.fight; document.getElementById('page').html = ''; go('watch', true); return true; } if (d.beat !== undefined) { bout.i = +d.beat; bout.on = false; speak(); return true; } if (d.hold !== undefined) { if (bout.i >= bout.beats.length) { bout.i = 0; bout.on = true; } else { bout.on = !bout.on; if (bout.on) bout.i++; } speak(); return true; } return false;
}
export function choose(k, v) { ui.notes = []; $('#machine input').value = ''; ui.dig = { ...ui.dig, [k]: k === 'coin' ? v : +v }; judge({ ...ui.dig }); }
export function said(text) {
  if (!text) return choose('coin', ui.dig.coin); document.activeElement.blur(); $('#notes').hidden = true; ui.notes = [];
  // A trade in plain words with nothing else in it needs no thinking about.
  const own = isRule(text) ? readRule(text) : null; if (simple(text, st.coins, ui.dig) || (own?.rule && !own.notes.length)) return plainly(text); talk(text, { plainly, pull: (t) => { ui.dig = { coin: t.coin.toUpperCase(), hold: Math.min(180, Math.max(2, Math.round(t.hold))), stop: Math.min(50, Math.max(3, Math.round(t.stop))) }; judge({ ...ui.dig }); } });
}
/** Reads the words by code alone. */
function plainly(text, why) {
  if (isRule(text)) { document.activeElement.blur(); $('#notes').hidden = true; return rule(readRule(text)); } const own = readRule(text); if (own.rule && read(text, st.coins, ui.dig).no) { document.activeElement.blur(); $('#notes').hidden = true; return rule(own); }
  const r = read(text, st.coins, ui.dig), n = $('#notes'); if (r.no) { turn++; const try2 = /\b(rule|when|every)\b/i.test(text) && own.no; document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }); $('#machine').classList.remove('busy'); const spent = ['money', 'limit', 'busy'].includes(why); act('fault', `<p class="huge">${spent ? 'My head hurts.' : esc(any(['Come again?', 'Say that in crypto.']))}</p><p class="under">${spent ? (why === 'busy' ? 'Too many people are asking at once. Try again in a moment, or pull the lever.' : 'I have done all the thinking I can afford today. I can still test any trade or any rule. That part is free.') : esc(try2 || r.no)}</p><div class="tries back">${['Should I buy Dogecoin for two months?', ASKS[2][0]].map((t) => `<button type="button" data-type="${esc(t)}">${esc(t)}</button>`).join('')}</div>`); n.hidden = true; return; } ui.notes = r.notes; ui.dig = { coin: r.coin, hold: r.hold, stop: r.stop }; document.activeElement.blur(); judge({ ...ui.dig });
}
/** Keeps the figures fresh without touching what is on screen. */
/** Is a visitor's own fight in the ring? */
export const onStage = (s, u) => !!live.talk && u.watch === live.talk;
export const fresh = (state) => { st = state; heard(); };
