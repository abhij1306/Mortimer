// The front of the house. A neon slot machine deals trades and Mortimer turns them down, one big thing on screen at a time.
// The reels only choose the question. Every number comes from real past prices, and his lines were written by the model earlier; the answer says so.
import { day, esc, num, pct, post } from './dom.js';
import { opening } from './feed.js';
import { read } from './plain.js';
import { hint } from './terms.js';

const HOLDS = [[7, '1 week'], [14, '2 weeks'], [30, '1 month'], [60, '2 months'], [90, '3 months'], [180, '6 months']], STOPS = [5, 8, 10, 15, 20, 25, 30, 40].map((x) => [x, `−${x}%`]), calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s, el = document) => el.querySelector(s), wait = (ms) => new Promise((ok) => setTimeout(ok, calm.matches ? Math.min(ms, 60) : ms)), any = (a) => a[Math.floor(Math.random() * a.length)];
const tubes = (t) => [...t].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join(''), bulbs = (n) => `<span class="bulbs" aria-hidden="true">${Array.from({ length: n }, (_, i) => { const q = (i / n) * 4, s = Math.floor(q), f = (q - s) * 100, [x, y] = [[f, 0], [100, f], [100 - f, 100], [0, 100 - f]][s]; return `<b style="left:${x}%;top:${y}%;--k:${i % 3}"></b>`; }).join('')}</span>`;

// ---- noise ----
let loud = false, box = null;
function tone(f, long, kind = 'square', much = 0.05, slide = 0) { if (!loud) return; box ??= new AudioContext(); const o = box.createOscillator(), g = box.createGain(), t = box.currentTime; o.type = kind; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + long); g.gain.setValueAtTime(much, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(box.destination); o.start(t); o.stop(t + long); }
const clunk = () => tone(140, 0.09, 'square', 0.08, 60), tick = () => tone(900, 0.02, 'square', 0.02), honk = () => { tone(155, 0.9, 'sawtooth', 0.12, 88); tone(149, 0.9, 'sawtooth', 0.12, 82); }, ding = () => [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.1), i * 110));

// ---- the machine ----
const TEASE = ['Go on. Tempt me.', 'Pick a coin. I’ll wait.', 'Your money. My door.', 'Impress me.'], reels = {}; let st = null, ui = null, turn = 0, tease = null;
export const joint = '<section class="joint" id="joint" data-act="idle"></section>';
const sound = () => `<button type="button" class="plain noise" data-noise>${loud ? 'Sound is on' : 'Turn the sound on'}</button>`, tally = () => { const p = st.pulls, n = p.no + p.nah; return n + p.maybe < 5 ? 'He turns down nearly everything. That is the job.' : `So far he has turned down ${num(n, 0)} of ${num(n + p.maybe, 0)} trades people brought him.`; };
export function mount(state, u, ask) {
  st = state; ui = u; const el = document.getElementById('joint'); if (!el || el.dataset.up) return; el.dataset.up = 1; clearInterval(tease); const shows = tales();
  el.innerHTML = `<div class="rays" aria-hidden="true"></div>
  <header class="sign">${bulbs(64)}<h1 aria-label="Mortimer">${tubes('Mortimer')}</h1><p>The slot machine that talks you out of it</p></header>
  <div class="screen" id="screen" aria-live="polite"><div class="now idle"><p class="huge">${esc(TEASE[0])}</p></div></div>
  <form class="machine" id="machine">${bulbs(72)}<div class="reels">${reel('coin', 'Buy')}${reel('hold', 'Hold it')}${reel('stop', 'Sell if it falls')}</div><button type="button" class="pull" data-pull><b>Pull</b><small>Deal me a trade</small></button>
  <div class="askhim"><input name="words" maxlength="160" autocomplete="off" placeholder="${innerWidth < 760 ? 'Or type any trade' : 'Or say it: should I buy Dogecoin for two months?'}" aria-label="Your trade, in your own words"><button class="yes">Ask him</button></div><p class="notes" id="notes" role="alert" hidden></p></form>
  <p class="tally"><span id="tally">${esc(tally())}</span> ${sound()}</p>
  ${shows.length ? `<section class="backroom"><h2>Behind the door</h2><p>Eight AI agents dig, then fight over every trade he can’t laugh off. Watch a real fight.</p><div class="bills">${shows.slice(0, 3).map(poster).join('')}</div></section>` : ''}`;
  lists(); for (const k of ['coin', 'hold', 'stop']) place(k, ui.dig[k]); let i = 0; tease = setInterval(() => { const p = $('.now.idle .huge', el); if (!p) return clearInterval(tease); if (document.hidden) return; p.textContent = TEASE[++i % TEASE.length]; p.classList.remove('lit'); void p.offsetWidth; p.classList.add('lit'); }, 4200);
  if (ask) judge({ ...ui.dig });
}
const reel = (k, t) => `<div class="reel" data-reel="${k}"><span>${t}</span><div class="glass"><ul></ul></div><select data-pick="${k}" aria-label="${t}"></select></div>`;
function lists() { reels.coin = [...st.coins].sort((a, b) => a[1].localeCompare(b[1])); reels.hold = HOLDS; reels.stop = STOPS; }
const nice = (k, v, r) => (k === 'coin' ? r?.name ?? v : k === 'hold' ? `${v} days` : `−${v}%`), short = (n) => n.replace(/^OFFICIAL TRUMP$/, 'Trump').replace(' Financial', '').replace(' Protocol', '');
/** Puts a value in the window. With `spin` the strip rolls past the others first. */
function place(k, v, { spin = 0, r } = {}) {
  let a = reels[k]; if (!a.some(([x]) => x === v)) { a = reels[k] = [...a.filter((x) => !x[2]), [v, nice(k, v, r), true]]; if (k !== 'coin') a.sort((x, y) => x[0] - y[0]); }
  const el = $(`[data-reel="${k}"]`), ul = $('ul', el), n = a.length, was = Math.max(0, a.findIndex(([x]) => x === el.now)), at = a.findIndex(([x]) => x === v), loops = Math.max(2, Math.ceil(12 / n)); ul.innerHTML = Array.from({ length: loops + 2 }, () => a).flat().map(([, t]) => `<li>${esc(short(String(t)))}</li>`).join('');
  const set = (i, ms) => { ul.style.transition = ms ? `transform ${ms}ms cubic-bezier(.12,.7,.18,1.04)` : 'none'; ul.style.transform = `translateY(calc(var(--row) * ${-(i - 1)}))`; }; const pickEl = $('select', el); pickEl.innerHTML = a.map(([x, t]) => `<option value="${esc(x)}">${esc(t)}</option>`).join(''); pickEl.value = v; el.now = v;
  if (!spin || calm.matches) return set(n + at, 0); set(n + was - (was + n > n * 2 - 1 ? n : 0), 0); void ul.offsetWidth; set(n * loops + at, spin); setTimeout(() => { set(n + at, 0); clunk(); el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 260); }, spin + 30);
}

// ---- the answer, one act at a time ----
const WORD = { no: 'NO.', nah: 'NAH.', maybe: 'MAYBE.' }, kind = (r) => (!r.listed || r.verdict === 'buried' ? 'no' : r.why.split || r.verdict === 'breathing' ? 'maybe' : 'nah');
const act = (name, html) => { const j = document.getElementById('joint'), s = document.getElementById('screen'); if (!j || !s) return null; j.dataset.act = name; s.innerHTML = `<div class="now ${name}">${html}</div>`; return s.firstChild; };
/** Without a line of his own on file for the coin, code puts one together from the numbers. */
const quip = (r) => st.lines?.by?.[r.coin] ?? (r.listed ? `${100 - r.won_pct} of 100 trades like this lost money. Next.` : `${r.name}? Too small for my door.`);
async function judge(ask, dealt = false) {
  const mine = ++turn; clearInterval(tease); const box = $('#machine'); box.classList.add('busy'); const bad = $('#notes'); bad.hidden = !ui.notes?.length; bad.textContent = (ui.notes ?? []).join(' '); bad.classList.remove('bad');
  act('spin', `<p class="huge">${esc(any(['Hold still.', 'Let me look at you.', 'Oh, this one.', 'Here we go.']))}</p>`); if (innerWidth < 760 || !dealt) document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' });
  for (const [i, k] of ['coin', 'hold', 'stop'].entries()) if (reels[k].some(([x]) => x === ask[k]) && (dealt || $(`[data-reel="${k}"]`).now !== ask[k])) place(k, ask[k], { spin: 900 + i * 420 });
  let r; try { [r] = await Promise.all([post('pull', ask), wait(dealt ? 1950 : 1200)]); } catch (e) { if (mine !== turn) return; box.classList.remove('busy'); bad.hidden = true; act('fault', `<p class="huge">Not that one.</p><p class="under">${esc(e.message)}</p>`); return; }
  if (mine !== turn || !document.getElementById('joint')) return; for (const k of ['coin', 'hold', 'stop']) if ($(`[data-reel="${k}"]`).now !== r[k]) place(k, r[k], { r }); ui.dig = { coin: r.coin, hold: r.hold, stop: r.stop }; st.pulls = r.pulls ?? st.pulls; history.replaceState(null, '', `#${r.coin}-${r.hold}-${r.stop}`);
  // A hundred bulbs, one for each trade in a hundred.
  const lost = 100 - r.won_pct, order = Array.from({ length: 100 }, (_, i) => i).sort((a, b) => ((a * 37 + 11) % 101) - ((b * 37 + 11) % 101)), dead = new Set(order.slice(0, lost)); const el = act('count', `<div class="tell"><p class="huge"><output>0</output> <em>lost money</em></p><p class="under">of every 100 past trades in coins that looked like ${esc(r.name)} does today</p></div><div class="hundred" aria-hidden="true">${Array.from({ length: 100 }, () => '<i></i>').join('')}</div>`); if (!el) return;
  const lamps = [...el.querySelectorAll('.hundred i')], out = $('output', el); for (let i = 0, n = 0; i < 100; i++) { const bust = dead.has(i); lamps[i].className = bust ? 'bust' : 'won'; if (bust) out.textContent = ++n; tick(); if (i % 2 === 0) { await wait(34); if (mine !== turn) return; } } out.textContent = lost; await wait(1300); if (mine !== turn) return;
  await verdict(r, mine);
}
async function verdict(r, mine) {
  const k = kind(r); box: { const s = document.createElement('div'); s.className = `slam v-${k}`; s.innerHTML = `<div aria-hidden="true">${`<span>${`${WORD[k]} `.repeat(14)}</span>`.repeat(9)}</div><strong>${WORD[k]}</strong>`; document.body.append(s); if (k === 'maybe') ding(); else honk(); s.onclick = () => s.remove(); await wait(1500); s.classList.add('gone'); setTimeout(() => s.remove(), 420); } if (mine !== turn) return;
  const mark = st.lines?.by?.[r.coin] ? hint(`Mortimer’s own words, written by the AI on ${day(st.lines.on)} after looking at every coin on his desk. The numbers around them are worked out now, without AI.`) : '';
  const el = act(`answer v-${k}`, `<div class="ruling"><strong>${WORD[k]}</strong><blockquote>${esc(quip(r))} ${mark}</blockquote></div><ul class="signs">${r.why.signs.map((x) => `<li class="${x.good ? 'good' : ''}"><b>${esc(x.big)}</b><span>${esc(x.text)}</span></li>`).join('')}</ul><div class="next"><button type="button" class="yes" data-beg>Talk him into it</button><button type="button" class="no" data-pull>Deal another</button><button type="button" class="plain" data-every>See all ${num(r.past, 0)} past trades</button>${r.why.change?.length && k !== 'maybe' ? `<p>He’d look again if ${esc((r.why.change.find((c) => !c.includes(', and ')) ?? r.why.change[0]).replace(/^(.)/, (c) => c).replace(/\.$/, ''))}.</p>` : ''}</div>`); if (!el) return;
  el.r = r; $('#machine').classList.remove('busy'); $('#tally').textContent = tally();
}
/** Every length and every exit of the same trade, 48 in all. */
async function beg() {
  const mine = ++turn, coin = ui.dig.coin, name = reels.coin.find(([c]) => c === coin)?.[1] ?? coin; $('#machine').classList.add('busy'); const el = act('beg', `<div class="tell"><p class="huge">Fine. I’ll try them all.</p><p class="under">Every way to buy ${esc(name)}: six lengths, eight exits.</p></div><div class="grid48"><i></i>${STOPS.map(([, t]) => `<span>${t}</span>`).join('')}${HOLDS.map(([h, t]) => `<span>${t}</span>${STOPS.map(([s]) => `<button type="button" data-try="${h}-${s}" aria-label="${t}, out at −${s}%"></button>`).join('')}`).join('')}</div>`); if (!el) return;
  const cells = [...el.querySelectorAll('[data-try]')]; let i = 0; const hum = setInterval(() => { cells[i++ % 48].classList.toggle('try'); tick(); }, calm.matches ? 500 : 60); let r; try { [r] = await Promise.all([post('versions', { coin }), wait(2600)]); } catch (e) { clearInterval(hum); if (mine === turn) { act('fault', `<p class="huge">Enough.</p><p class="under">${esc(e.message)}</p>`); $('#machine').classList.remove('busy'); } return; } clearInterval(hum); if (mine !== turn || !el.isConnected) return;
  for (const [j, c] of cells.entries()) { const [h, s] = c.dataset.try.split('-').map(Number), v = r.all.find((x) => x.hold === h && x.stop === s); c.className = v.ok ? 'pass' : 'nope'; c.textContent = v.lost; c.dataset.tip = `${v.lost} of 100 lost. ${pct(v.average_pct, 1)} a trade on average, Bitcoin ${pct(v.bitcoin_pct, 1)}.`; if (j % 4 === 0) { tick(); await wait(45); if (mine !== turn) return; } }
  if (r.ok) ding(); else honk(); const b = r.best, how = `${HOLDS.find(([h]) => h === b.hold)[1]}, out at −${b.stop}%`, why = hint('A version counts only if the typical trade made money, the average beat Bitcoin on the same days, and it happened in at least 12 different months. Try 48 and keep the best, and luck alone will flatter you.');
  $('.tell', el).innerHTML = r.ok ? `<p class="huge">${r.ok} of 48 got past me. ${why}</p><p class="under">The best: ${how}. ${b.lost} of 100 still lost money.</p>` : `<p class="huge">48 tries. Still no. ${why}</p><p class="under">The best average came from ${how}: ${pct(b.average_pct, 1)} a trade. Bitcoin on the same days: ${pct(b.bitcoin_pct, 1)}. And ${b.lost} of 100 lost.</p>`; $('#machine').classList.remove('busy');
  el.insertAdjacentHTML('beforeend', '<p class="key48">Each number is how many in 100 lost money. Press one to see it.</p>');
}

// ---- the fight ----
const title = (h) => (h.kind === 'hearing' ? `Should anyone buy ${h.name}?` : h.kind === 'shift' ? 'Find me a trade worth the risk.' : opening(h.text, 90));
/** The runs he has retold, newest first, those that ended in a trade before the others. */
export function tales(s = st) { const by = new Map(); for (const x of s.items) if (x.talk && s.shows?.[x.talk] && !by.has(x.talk)) by.set(x.talk, { talk: x.talk, head: x, show: s.shows[x.talk], items: s.items.filter((q) => q.talk === x.talk) }); return [...by.values()].reverse().sort((a, b) => (b.show.verdict === 'MAYBE') - (a.show.verdict === 'MAYBE')); }
const poster = (t) => `<button type="button" class="bill ${t.show.verdict === 'MAYBE' ? 'v-maybe' : 'v-no'}" data-fight="${esc(t.talk)}"><small>${day(t.head.at)}</small><b>${esc(title(t.head))}</b><span>Watch the fight</span></button>`;
export const ring = '<section class="ring" id="ring"></section>'; let bout = null;
export function fight(state, u) {
  st = state; ui = u; const el = document.getElementById('ring'); if (!el || el.dataset.up) return; el.dataset.up = 1; const all = tales(), t = all.find((x) => x.talk === ui.watch) ?? all[0]; if (!t) return; const who = (id) => st.crew.find((c) => c.id === id), call = t.items.find((x) => x.kind === 'call'), step = t.items.find((x) => x.during);
  const beats = [{ who: 'owner', name: t.head.kind === 'hearing' ? 'A visitor asks' : 'The owner asks', says: title(t.head) }, ...t.show.beats.map((b) => ({ ...b, name: who(b.who)?.name ?? 'Mortimer', job: b.who === 'lead' ? 'Runs the place' : who(b.who)?.job }))];
  el.innerHTML = `<header><span class="rec">A real run, ${day(t.head.at)}</span>${hint(`His crew really did this work with live tools${step ? ', and the owner broke in halfway' : ''}. Mortimer then cut it down to these lines from the full record. "Every word" shows the whole thing.`)}</header><div class="mic" id="mic"></div><ol class="pips">${[...beats, 0].map((_, i) => `<li><button type="button" data-beat="${i}" aria-label="Part ${i + 1}"></button></li>`).join('')}</ol>
  <div class="next"><button type="button" class="yes" data-hold>Pause</button><button type="button" class="plain" data-read="${esc(t.talk)}">Every word they said</button>${call ? `<button type="button" class="plain" data-call="${esc(call.call)}">The trade in full</button>` : ''}</div>${all.length > 1 ? `<section class="backroom"><h2>Other fights</h2><div class="bills">${all.filter((x) => x !== t).slice(0, 3).map(poster).join('')}</div></section>` : ''}`;
  clearTimeout(bout?.t); bout = { beats, show: t.show, i: 0, on: !calm.matches, el }; speak();
}
function speak() {
  const { beats, show, i, el } = bout; if (!el.isConnected) return; clearTimeout(bout.t); const mic = $('#mic', el), b = beats[i], end = i >= beats.length; el.querySelectorAll('[data-beat]').forEach((x, j) => { x.className = j < i ? 'past' : j === i ? 'on' : ''; }); $('[data-hold]', el).textContent = end ? 'Watch it again' : bout.on ? 'Pause' : 'Play';
  const words = (t) => t.split(' ').map((w, j) => `<span style="--i:${j}">${esc(w)}</span>`).join(' '); if (end) { mic.className = `mic end ${show.verdict === 'MAYBE' ? 'v-maybe' : 'v-no'}`; mic.innerHTML = `<strong>${show.verdict}.</strong><p>${words(show.closing)}</p>`; if (show.verdict === 'MAYBE') ding(); else honk(); return; }
  mic.className = `mic w-${esc(b.who)} ${i % 2 ? 'right' : ''}`; mic.innerHTML = `<h2>${esc(b.name)}</h2>${b.job ? `<small>${esc(b.job)}</small>` : ''}<p>${words(b.says)}</p>`; clunk(); if (bout.on) bout.t = setTimeout(() => { if (document.hidden) return speak(); bout.i++; speak(); }, 1900 + b.says.length * 52);
}

// ---- hands ----
/** Clicks on the machine and in the ring. Returns true when the click was for them. */
export function touch(b, go) {
  const d = b.dataset; if (d.noise !== undefined) { loud = !loud; b.textContent = loud ? 'Sound is on' : 'Turn the sound on'; if (loud) ding(); return true; }
  if (d.pull !== undefined) { const c = st.coins.filter(([x]) => x !== ui.dig.coin); ui.notes = []; $('#machine input').value = ''; ui.dig = { coin: any(c)[0], hold: any(HOLDS)[0], stop: any(STOPS.slice(1, 7))[0] }; judge({ ...ui.dig }, true); document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }); return true; }
  if (d.beg !== undefined) { beg(); return true; } if (d.try) { const [hold, stop] = d.try.split('-').map(Number); if (!b.className || b.className === 'try') return true; ui.notes = []; ui.dig = { ...ui.dig, hold, stop }; judge({ ...ui.dig }); return true; }
  if (d.fight) { ui.watch = d.fight; document.getElementById('page').html = ''; go('watch', true); return true; } if (d.beat !== undefined) { bout.i = +d.beat; bout.on = false; speak(); return true; } if (d.hold !== undefined) { if (bout.i >= bout.beats.length) { bout.i = 0; bout.on = true; } else { bout.on = !bout.on; if (bout.on) bout.i++; } speak(); return true; } return false;
}
export function choose(k, v) { ui.notes = []; $('#machine input').value = ''; ui.dig = { ...ui.dig, [k]: k === 'coin' ? v : +v }; judge({ ...ui.dig }); }
export function said(text) {
  if (!text) return choose('coin', ui.dig.coin); const r = read(text, st.coins, ui.dig), n = $('#notes'); if (r.no) { turn++; document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }); $('#machine').classList.remove('busy'); act('fault', `<p class="huge">${esc(any(['Come again?', 'Wrong door.']))}</p><p class="under">${esc(r.no)}</p>`); n.hidden = true; return; } ui.notes = r.notes; ui.dig = { coin: r.coin, hold: r.hold, stop: r.stop }; document.activeElement.blur(); judge({ ...ui.dig });
}
/** Keeps the figures fresh without touching what is on screen. */
export const fresh = (state) => { st = state; };
