import { FLAMINGO, SKYLINE, portrait } from './portraits.js';

const $ = (id) => document.getElementById(id);
const REGULARS = ['ron', 'fortuna', 'tex'], NAMES = { ron: 'Rhinestone Ron', fortuna: 'Madame Fortuna', tex: 'Big Tex Mortgage' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view = null, busy = false, fast = false, settling = false, dealNext = false, tab = 'sal', salGoing = false, hurry = false, thought = '', lesson = '', stake = 25, sound = null, wake = null;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const money = (n) => `🦞${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
document.querySelectorAll('[data-bird]').forEach((b) => (b.innerHTML = FLAMINGO)); $('skyline').innerHTML = SKYLINE;

async function api(name, body) {
  if (window.LOCAL_CASINO) return window.LOCAL_CASINO(name, body);
  const res = await fetch(`/api/${name}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'The lights went out. Try again.');
  return out;
}

// ---- noises, made on the spot
function beep(notes, type = 'triangle', vol = 0.07) {
  if (!sound) return;
  notes.forEach(([f, at, len]) => { const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + len); });
}
const SFX = {
  chip: () => beep([[1900, 0, 0.05], [2500, 0.05, 0.06]], 'square', 0.02), card: () => beep([[320, 0, 0.05]], 'sawtooth', 0.03),
  win: () => beep([523, 659, 784, 1047, 1319, 1568].map((f, i) => [f, i * 0.08, 0.3]), 'square', 0.04), lose: () => beep([[330, 0, 0.3], [311, 0.28, 0.3], [294, 0.56, 0.6]], 'sawtooth', 0.03), gossip: () => beep([[700, 0, 0.08], [560, 0.1, 0.12]]),
};
function coins() { if (calm) return; for (let i = 0; i < 16; i++) { const c = el('span', 'coin', ['🪙', '💎', '🦩', '💰'][i % 4]); c.style.left = `${Math.random() * 94}%`; c.style.animationDelay = `${Math.random() * 0.6}s`; document.body.append(c); setTimeout(() => c.remove(), 2600); } }

// ---- drawing
function card(c) {
  if (c === null) return el('div', 'card back', '?');
  const s = c & 3, d = el('div', `card${s === 1 || s === 2 ? ' red' : ''}`, '23456789TJQKA'[c >> 2].replace('T', '10'));
  d.append(el('i', '', ['♠', '♥', '♦', '♣'][s])); return d;
}
for (const id of REGULARS) { const s = el('div', 'seat'); s.id = `seat-${id}`; s.innerHTML = portrait(id); s.append(el('span', 'who', NAMES[id]), el('span', 'chips')); $('regulars').append(s); }
let drawnBoard = '', drawnHand = '';
function draw(v) {
  view = v;
  const t = v.table, on = v.hand > 0, x = v.sal;
  $('price').textContent = `🦞${x.bankroll}`; $('change').textContent = sign(x.profit); $('change').className = x.profit >= 0 ? 'up' : 'down';
  const h = x.history, lo = Math.min(...h) * 0.98, hi = Math.max(...h) * 1.02, pts = h.map((p, i) => `${((i / Math.max(1, h.length - 1)) * 200).toFixed(1)},${(58 - ((p - lo) / (hi - lo)) * 54).toFixed(1)}`).join(' '), ink = h.at(-1) >= h[0] ? '#5dff6e' : '#ff7b7b';
  $('chart').innerHTML = h.length < 2 ? '' : `<polygon points="0,60 ${pts} 200,60" fill="${ink}" opacity=".2"/><polyline points="${pts}" fill="none" stroke="${ink}" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
  $('led').textContent = [...x.coins.map((c) => `${c.name.toUpperCase()} 🦞${c.price.toFixed(2)} ${c.price >= (c.history.at(-2) ?? c.price) ? '▲' : '▼'}`), `YOUR SOUL ${money(v.price)}`, ...v.tape.slice(-3).map((q) => q.text.toUpperCase())].join('   ♦   ');
  document.querySelector('.mine b').textContent = x.on ? x.name : 'You';
  REGULARS.forEach((id, k) => {
    const s = t.seats[k + 1], box = $(`seat-${id}`);
    box.className = `seat${on && s.folded ? ' out' : ''}${t.toAct === k + 1 ? ' turn' : ''}`;
    box.querySelector('.chips').textContent = s.allIn && !t.over ? 'ALL IN!' : s.stack;
    box.querySelectorAll('.bet,.held,.dealer').forEach((x) => x.remove());
    if (t.button === k + 1 && on) box.append(el('span', 'dealer', 'D'));
    if (s.bet && !t.over) box.append(el('span', 'bet', s.bet));
    if (on && !s.folded) { const held = el('div', 'held'); (s.cards ?? (t.over ? [] : [null, null])).forEach((c) => held.append(card(c))); box.append(held); }
  });
  const you = t.seats[0], key = t.board.join();
  if (key !== drawnBoard || !$('board').children.length) { drawnBoard = key; $('board').replaceChildren(...[0, 1, 2, 3, 4].map((i) => (t.board[i] === undefined ? el('div', 'card slot') : card(t.board[i])))); }
  const mine = (you.cards ?? []).join();
  if (mine !== drawnHand || !$('hand').children.length) { drawnHand = mine; $('hand').replaceChildren(...(you.cards ? you.cards.map(card) : [el('div', 'card slot'), el('div', 'card slot')])); }
  $('you').className = `you${on && you.folded ? ' out' : ''}${t.toAct === 0 ? ' turn' : ''}`;
  $('stack').textContent = you.stack; $('mybet').textContent = you.folded && on ? 'Folded' : you.allIn && !t.over ? 'All in!' : you.bet && !t.over ? `${you.bet} in` : '';
  $('pot').textContent = t.pot;
}
function controls() {
  agent();
  const l = view.table.legal, on = view.sal.on, yours = !busy && !on && view.phase === 'playing' && l;
  $('acting').hidden = !yours; $('deal').hidden = on || (!settling && (busy || view.phase !== 'between')); $('skip').hidden = on || !busy || fast || settling;
  $('deal').textContent = view.hand ? 'Play the next hand yourself' : 'Play a hand yourself';
  if (!yours) return;
  $('fold').disabled = !l.toCall; $('call').textContent = l.toCall ? `Call ${l.toCall}` : 'Check';
  $('raiseRow').hidden = $('raise').hidden = !l.canRaise;
  if (l.canRaise) { Object.assign($('slider'), { min: l.minTo, max: l.maxTo, step: 1 }); $('slider').value = l.minTo; label(); }
}
function label() { const v = +$('slider').value; $('raise').textContent = v >= view.table.legal.maxTo ? `All in ${v}` : `${view.table.currentBet ? 'Raise to' : 'Bet'} ${v}`; }

// ---- telling the story, one beat at a time
const pause = (ms) => new Promise((r) => { if (fast) return r(); const id = setTimeout(r, view.table.seats[0].folded && !view.table.over ? ms * 0.45 : ms); // no lingering once you have folded
  wake = () => { clearTimeout(id); r(); }; });
function bubble(id, text, small) {
  document.querySelectorAll('.bubble').forEach((b) => b.remove());
  if (!text && !small) return;
  const b = el('div', 'bubble', text ?? ''); if (small) b.append(el('small', '', small));
  b.style.setProperty('--tail', `${13 + REGULARS.indexOf(id) * 33}%`); $('regulars').append(b);
}
let toastTimer;
function toast(text, mood = '') { $('toast').className = `toast ${mood}`; $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => ($('toast').hidden = true), 5200); }
const say = (t) => ($('callout').textContent = t);
const TELL = {
  salIn: async (e) => { SFX.gossip(); toast(e.text); thought = 'Counting your money. Twice.'; await pause(900); }, salOut: async (e) => { (e.net >= 0 ? SFX.win : SFX.lose)(); if (e.net > 0) coins(); },
  salStep: async (e) => { think(e.why, e.text); SFX.gossip(); await pause(2300); },
  deal: async (e) => { bubble(); say(e.out ? 'Your agent sits this one out' : 'Cards are out!'); SFX.card(); await pause(500); },
  action: async (e) => {
    const verb = { fold: 'folds', check: 'checks', call: `calls ${e.amount}`, raise: `raises to ${e.to}` }[e.did];
    say(e.id === 'you' && !e.bySal ? `You ${verb.replace(/s( |$)/, '$1')}` : `${e.name} ${verb}${e.allIn ? ', ALL IN!' : ''}`);
    if (e.bySal) think(e.why);
    if (e.amount) SFX.chip();
    if (e.id !== 'you') { bubble(e.id, e.line, e.because ? `${{ ron: 'Ron', fortuna: 'Fortuna', tex: 'Tex' }[e.id]} ${e.because}` : null); await pause(view.sal.on ? 550 : e.because ? 2100 : e.line ? 1500 : 650); } else if (e.bySal) await pause(1500);
  },
  street: async (e) => { bubble(); say(['', 'The flop!', 'The turn!', 'The river!'][e.street]); SFX.card(); await pause(700); },
  result: async (e) => {
    const won = e.winners.includes('you'), who = e.winners.map((id) => (id === 'you' ? 'You' : NAMES[id])).join(' and ');
    say(`${who} ${won && e.winners.length === 1 ? 'win' : e.winners.length > 1 ? 'split' : 'wins'} ${e.pot}${e.hand ? ` with ${e.hand}` : ''}!`);
    if (won) { SFX.win(); coins(); } else if (e.net < -200) SFX.lose();
    bubble(e.line?.who, e.line?.text); await pause(e.showdown ? 2800 : 1700); bubble();
  },
  audit: async (e) => { toast(e.text, e.score >= 0 ? 'good' : 'bad'); await pause(1500); },
  trade: async () => { await pause(320); },
  rumour: async (e) => { SFX.gossip(); toast(`Rumour: "${e.text}"`); await pause(1700); }, gossip: async (e) => { SFX.gossip(); toast(e.text); await pause(1400); },
  whisper: async (e) => { SFX.gossip(); toast(e.text); await pause(1500); }, pact: async (e) => { toast(e.text); await pause(1900); },
  accuse: async (e) => { (e.right ? SFX.win : SFX.lose)(); if (e.right) coins(); toast(e.text, e.right ? 'good' : 'bad'); await pause(900); },
  betResult: async (e) => { (e.won ? SFX.win : SFX.lose)(); toast(e.text, e.won ? 'good' : 'bad'); await pause(1500); }, bet: async (e) => { SFX.chip(); toast(e.text); },
  bust: async (e) => { toast(e.text, 'bad'); await pause(1700); }, sal: async (e) => { toast(`Sal: ${e.text}`); clearTimeout(toastTimer); toastTimer = setTimeout(() => ($('toast').hidden = true), 9000); await pause(900); },
};
async function go(name, body) {
  if (busy) return false;
  let ok = true; busy = true; fast = hurry; controls(); panel();
  try {
    const { events, view: last } = await api(name, body);
    for (const e of events) { draw(e.view); await TELL[e.type]?.(e); if (e.type === 'result' && !view.sal.on) { settling = true; controls(); } } // the gossip plays on, but you may already deal
    draw(last);
  } catch (e) { ok = false; toast(e.message, 'bad'); }
  busy = settling = false; controls(); panel();
  if (view.sal.reports.some((r) => !r.seen)) report();
  if (dealNext) { dealNext = false; if (view.phase === 'between') return go('deal', {}); }
  return ok;
}

// ---- your agent
const sign = (n) => `${n >= 0 ? '+' : '-'}🦞${Math.abs(n)}`;
function think(why, text) { thought = why || thought; const t = document.querySelector('.thought'); if (t) { t.textContent = `"${thought}"`; const r = document.querySelector('.result'); if (text !== undefined && r) r.textContent = text; } }
const face = (hue) => portrait('sal').replace('<svg ', `<svg style="filter:hue-rotate(${hue * 90}deg)" `);
function agent() {
  const a = $('agent'), x = view.sal, k = x.shift; a.className = `agent${x.on ? ' on' : ''}`; a.innerHTML = face(x.hue); const box = el('div'); a.append(box);
  if (!x.on) {
    box.append(el('b', '', x.name), el('p', '', x.lessons.length ? `Latest lesson: "${x.lessons.at(-1).text}"` : 'Untrained. Will do whatever it thinks pays.'));
    const b = el('button', 'send', view.phase === 'between' ? 'Send it to work' : 'Let it finish this hand'); b.disabled = busy && !settling; b.onclick = async () => { await idle(); runSal(true); }; a.append(b); return;
  }
  const head = el('p', 'tally', `${x.name} is at work. This shift `); head.append(el('b', k.net >= 0 ? 'up' : 'down', sign(k.net))); box.append(head, el('p', 'thought', `"${thought || k.steps.at(-1)?.why || 'Let me see...'}"`), el('p', 'result', k.steps.at(-1)?.text ?? ''));
  const row = el('div', 'pair'), back = el('button', 'back', 'Give me my seat back'), quick = el('button', '', hurry ? 'Hurrying...' : 'Skip to the end'); back.onclick = () => { salGoing = false; fast = true; back.disabled = true; wake?.(); }; quick.disabled = hurry; quick.onclick = () => { hurry = fast = true; quick.textContent = 'Hurrying...'; quick.disabled = true; wake?.(); }; row.append(back, quick); a.append(row);
}
/** Watches a shift step by step. Close the page and the casino carries on without you. */
async function runSal(begin) {
  if (salGoing) return;
  salGoing = true; hurry = false; thought = ''; tab = 'sal';
  if (begin) await go('salIn', {});
  document.querySelector('.exchange').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  let slips = 0;
  while (salGoing && view.sal.on) { const ok = await go('salStep', { hurry }); if (!ok && ++slips > 2) break; if (!ok) await new Promise((r) => setTimeout(r, 1500)); if (!hurry) await new Promise((r) => setTimeout(r, 250)); }
  if (view.sal.on && !salGoing) await go('salOut', {});
  salGoing = hurry = false; controls(); panel();
}
const PLACES = [['poker', 'Poker', '🃏'], ['stocks', 'Stocks', '📈'], ['crypto', 'Crypto', '🥫'], ['casino', 'Side bets', '🎲']];
function venues(v) { const row = el('div', 'venues'); for (const [k, title] of PLACES) { const d = el('div', '', title); d.append(el('b', v[k] >= 0 ? 'up' : 'down', v[k] ? sign(v[k]) : '0')); row.append(d); } return row; }
/** Tap to go round: yes, favourite, never. */
function mixer(mix, change) { const row = el('div', 'mix'); for (const [k, title, icon] of PLACES) { const b = el('button', `m${mix[k]}`, `${icon} ${title}`); b.type = 'button'; b.append(el('small', '', ['Never', 'Allowed', 'Favourite'][mix[k]])); b.onclick = () => change({ ...mix, [k]: (mix[k] + 1) % 3 }); row.append(b); } return row; }
const HOW = { model: 'An AI model chose every step.', rules: 'Stand-in: no AI model is connected here, so plain rules chose the steps. The results are really worked out, not scripted.', both: 'An AI model chose some steps, and plain rules filled in.' };
function report() {
  const x = view.sal, r = x.reports.at(-1), d = $('report'); d.replaceChildren(); d.innerHTML = `<div class="bird">${face(x.hue)}</div>`;
  d.append(el('h2', '', r.away ? 'While you were out...' : `${x.name} reports back`), el('p', `big ${r.net >= 0 ? 'up' : 'down'}`, sign(r.net)), venues(r.venues), el('p', '', `"${r.message}"`));
  if (r.moments.length) d.append(el('h3', '', 'Teach it something'));
  r.moments.forEach((m, i) => { const q = el('div', 'moment', m.text), row = el('div', 'pair'); for (const [v, t] of [['more', '👍 More of that'], ['never', '👎 Never again']]) { const b = el('button', '', t); b.setAttribute('aria-pressed', false); b.onclick = async () => { await go('teach', { moment: i, verdict: v }); for (const y of row.children) y.setAttribute('aria-pressed', y === b); }; row.append(b); } q.append(row); d.append(q); });
  if (r.changes.length) d.append(el('p', '', `Changed its mind: ${r.changes.join(' ')}`)); if (r.next) d.append(el('p', '', `Next time: ${r.next}`));
  const b = el('button', 'deal', 'Lesson over'); b.onclick = () => { d.close(); go('teach', { seen: true }); }; d.append(b, el('small', '', HOW[r.by])); if (!d.open) d.showModal(); d.scrollTop = 0;
}
function steps(list) { const ol = el('ol', 'steps'); list.forEach((x) => { const li = el('li', x.ok ? '' : 'oops'); li.append(el('b', '', x.why || STEP[x.tool] || x.tool), el('span', '', x.text)); ol.append(li); }); return ol; }
const STEP = { play_poker: 'Played poker', sit_out: 'Sat out' };
const LEAN = { steal: 'Bluff them more. They fold too much.', value: 'Never bluff them. Bet big when it is good. They call too much.', call_down: 'Call them. They bluff too much.', give_up: 'Get out of the way when they bet. They only bet the goods.' };
function office(p) {
  const x = view.sal, off = x.on;
  p.append(el('h3', '', 'What it may touch'), mixer(x.mix, (mix) => teach({ mix })));
  const sty = el('div', 'stakes'); [['safe', 'Careful'], ['normal', 'Balanced'], ['wild', 'Reckless']].forEach(([k, t]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', (x.plan.style ?? x.style) === k); b.onclick = () => teach({ style: k }); sty.append(b); });
  const lim = el('div', 'stakes'); [250, 500, 1000].forEach((n) => { const b = el('button', '', `🦞${n}`); b.setAttribute('aria-pressed', n === x.limit); b.disabled = off; b.onclick = () => teach({ limit: n }); lim.append(b); }); p.append(el('h3', '', 'Temperament'), sty, el('h3', '', 'Most it may lose in a shift'), lim);
  p.append(el('h3', '', 'Lessons'));
  const f = el('div', 'order'), i = el('input'); i.maxLength = 140; i.value = lesson; i.oninput = () => { lesson = i.value; }; i.placeholder = 'e.g. go after Tex, no crypto'; i.setAttribute('aria-label', 'A lesson for your agent'); const ok = el('button', '', 'Teach'); ok.disabled = off; f.append(i, ok); ok.type = 'button'; i.onkeydown = (e) => { if (e.key === 'Enter') ok.click(); }; ok.onclick = () => { const text = i.value; if (!text.trim()) return; lesson = ''; i.blur(); teach({ text }); }; p.append(f);
  x.lessons.forEach((l) => { const d = el('div', 'lesson'), c = el('div', '', l.text), b = el('button', '', '✕'); c.append(el('small', '', l.heard ? `Enforced: ${l.heard}.` : window.LOCAL_CASINO ? 'Too subtle for the stand-in. An AI model would read it. Try "play safe", "go after Tex", "no poker" or "never lose more than 200".' : 'No hard rule in this one. The AI model reads it, the plain rules cannot.')); b.setAttribute('aria-label', `Forget: ${l.text}`); b.disabled = off; b.onclick = () => teach({ forget: l.id }); d.append(c, b); p.append(d); });
  if (!x.lessons.length) p.append(el('p', '', 'None yet. It learned everything it knows from a motel television.'));
  const lab = el('label', 'auto'), c = el('input'); c.type = 'checkbox'; c.checked = x.auto; c.onchange = () => teach({ auto: c.checked }); lab.append(c, 'It may work while I am away'); p.append(lab);
  p.append(el('h3', '', 'Its plan at the poker table')); const leans = Object.entries(x.plan.leans); if (!leans.length) p.append(el('p', '', 'Balanced: a mix of bets, calls and bluffs that is hard to take advantage of. It leaves this plan when someone shows a weakness, and comes back when they fix it.'));
  leans.forEach(([id, l]) => { const d = el('div', 'leak'); d.append(el('b', '', `${NAMES[id]}: `), LEAN[l.lean]); p.append(d); });
  if (x.deal) p.append(el('p', '', `Truce with ${NAMES[x.deal.who]}: ${x.deal.left} hands left.`));
  const k = x.shift, last = x.reports.at(-1);
  if (k) { p.append(el('h3', '', 'This shift'), venues(k.venues)); [...k.positions.map((q) => `${q.side === 'long' ? 'Holding' : 'Betting against'} ${name(q.who)}: 🦞${q.stake}`), ...k.bets.map((q) => `With Fingers: 🦞${q.stake} on "${q.label}"`)].forEach((t) => p.append(el('p', '', t))); if (k.steps.length) p.append(steps([...k.steps].reverse())); } else if (last) {
    p.append(el('h3', '', `Last shift: ${sign(last.net)}`), venues(last.venues), steps(last.steps), el('small', '', HOW[last.by]));
    if (x.reports.length > 1) p.append(el('h3', '', 'Shifts before that')); x.reports.slice(0, -1).reverse().forEach((r) => p.append(el('p', '', `${sign(r.net)}. "${r.message}"`)));
  }
  if (x.notes.length) { p.append(el('h3', '', 'Notes to itself')); x.notes.forEach((n) => p.append(el('p', '', `"${n}"`))); }
}
/** The gossip after a hand should never make you wait: rush it, then carry on. */
async function idle() { while (busy) { fast = true; wake?.(); await new Promise((r) => setTimeout(r, 40)); } }
async function teach(b) { if (view.sal.on) return toast('It is mid-hustle. Take your seat back first.'); await idle(); if (await go('teach', b) && b.text) toast('Understood, boss. Writing it on my hand.', 'good'); }
const name = (id) => NAMES[id] ? `${NAMES[id]}'s soul` : view.sal.coins.find((c) => c.id === id).name;
function market(p) {
  p.append(el('h3', '', 'The exchange'), el('p', '', 'Your agent trades here. Every price moves for a reason. All of it is made up, down to the beans.'));
  const held = view.sal.shift?.positions ?? [], row = (id, title, about, price, h, icon) => {
    const d = el('div', 'person'); d.innerHTML = icon ? `<div class="coinface">${icon}</div>` : portrait(id); const c = el('div'), up = h.at(-1) >= h[0], lo = Math.min(...h), hi = Math.max(...h), pts = h.map((x, i) => `${(i / Math.max(1, h.length - 1)) * 100},${26 - ((x - lo) / (hi - lo || 1)) * 24}`).join(' ');
    const line = el('p', 'quote'); line.append(el('b', '', title), el('span', up ? 'rise' : 'fall', `🦞${price.toFixed(2)}`)); c.append(line, el('small', '', about)); c.insertAdjacentHTML('beforeend', `<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? '#0a7d3e' : '#c4001d'}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`);
    const q = held.find((x) => x.who === id); if (q) c.append(el('p', '', `Your agent ${q.side === 'long' ? 'holds' : 'bet against'} this: 🦞${q.stake}`)); d.append(c); p.append(d);
  };
  p.append(el('h3', '', 'Coins')); view.sal.coins.forEach((c) => row(c.id, c.name, c.about, c.price, c.history, c.icon));
  p.append(el('h3', '', 'Stocks: the souls of the House bots')); view.sal.souls.forEach((c) => row(c.id, c.name, 'Follows how well they do at the table.', c.price, c.history));
}

// ---- the tabs
function panel() {
  if (document.activeElement?.closest?.('.order') && document.activeElement.tagName === 'INPUT') return; // never redraw under someone's typing
  const p = $('panel'), v = view, off = busy || v.phase !== 'between';
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  p.replaceChildren();
  if (tab === 'tape') {
    p.className = 'panel tape'; p.append(el('h3', '', 'What the floor is saying'));
    const ul = el('ul'); [...v.tape].reverse().forEach((x) => ul.append(el('li', x.kind === 'whisper' ? 'whisper-line' : x.kind, x.text)));
    p.append(v.tape.length ? ul : el('p', '', 'Quiet so far. Play a hand and your soul starts trading.'));
    return;
  }
  p.className = 'panel';
  if (tab === 'market') market(p);
  else if (tab === 'bookie') {
    const top = el('div', 'person'); top.innerHTML = portrait('fingers'); top.append(el('b', '', 'Fingers McGraw')); top.append(el('small', '', '"Bet on yourself. Or against. I do not judge, I just count."')); top.style.borderTop = 0; p.append(top);
    v.bets.forEach((b) => p.append(el('p', '', `Riding: 🦞${b.stake} on ${b.side.toUpperCase()}, ${b.label.toLowerCase()}. Pays 🦞${Math.round(b.stake * b.odds)}.`)));
    if (v.phase !== 'between') return p.append(el('p', '', 'Bets are closed while the cards are out.'));
    if (!v.offers.length) return p.append(el('p', '', 'Play one hand so Fingers can size you up.'));
    const st = el('div', 'stakes'); [25, 50, 100].forEach((n) => { const b = el('button', '', `🦞${n}`); b.setAttribute('aria-pressed', n === stake); b.onclick = () => { stake = n; panel(); }; st.append(b); }); p.append(st);
    v.offers.filter((o) => !v.bets.some((b) => b.key === o.key || b.label === o.label)).forEach((o) => {
      const d = el('div', 'offer', o.label), row = el('div');
      for (const side of ['yes', 'no']) { const b = el('button', '', `${side === 'yes' ? 'Yes' : 'No'}, pays ${o[side].toFixed(2)}x`); b.disabled = off || v.wallet < stake; b.onclick = () => go('bet', { key: o.key, side, stake }); row.append(b); }
      d.append(row); p.append(d);
    });
  } else if (tab === 'schemers') {
    p.append(el('h3', '', 'The House bots'), el('p', '', 'The House owns them, and takes 4% of the pots, 1% of every trade and a slice of the odds. They also trade shares in your soul, ' + money(view.price) + ' today, which follows how well you play your own hands. Everyone here is a machine. Each one may own shares in your soul or be betting on its crash. Owners go easy on you. The others come for you. Clues are on the tape, and some are planted.'));
    v.beliefs.forEach((b) => {
      const d = el('div', 'person'); d.innerHTML = portrait(b.id); const held = v.holders.find((x) => x.id === b.id).shares, c = el('div'); c.append(el('b', '', b.name), el('p', '', b.text));
      c.append(el('small', '', `${b.seen} memories of you. ${held === null ? 'Holding: secret.' : `Caught holding ${held} shares.`}`)); if (b.last) c.append(el('p', '', `Latest: "${b.last}"`));
      const a = el('button', '', 'Accuse of betting on your crash'); a.disabled = off || !v.canAccuse; a.onclick = () => go('accuse', { id: b.id }); c.append(a); d.append(c); p.append(d);
    });
    p.append(el('p', '', v.accuseIn ? `Security is resting for ${v.accuseIn} more hand${v.accuseIn > 1 ? 's' : ''}.` : 'Right: they are ruined and you get 🦞100. Wrong: your price drops 5%.'));
    p.append(el('h3', '', 'On the trading floor')); v.holders.filter((h) => !REGULARS.includes(h.id)).forEach((h) => { const d = el('div', 'person'); d.innerHTML = portrait(h.id); d.append(el('b', '', h.name), el('small', '', `${h.job}. Holds ${h.shares} shares.`)); p.append(d); });
  } else {
    office(p); p.append(el('h3', '', 'What it learned from watching you play'));
    const box = el('div', '', 'Looking for its glasses...'); p.append(box);
    api('review').then((r) => { box.replaceChildren(...review(r)); }).catch((e) => (box.textContent = e.message));
  }
}
function review(r) {
  if (r.decisions < 3) return [el('p', '', 'Play a hand or two yourself. It watches, takes notes and tells you where you are leaking.')];
  const out = [el('p', '', `${r.good} of your ${r.decisions} decisions were sound.`)];
  if (r.tilt) { const d = el('div', 'leak'); d.append(el('b', '', 'You tilt. '), 'After a big loss your decisions get clearly worse. When it stings, sit out a hand. Traders call that stepping away from the screen.'); out.push(d); }
  if (r.leaks.length) out.push(el('h3', '', 'Your leaks'));
  r.leaks.slice(0, 3).forEach((l) => { const d = el('div', 'leak'); d.append(el('b', '', `${l.name}: ${l.count} time${l.count > 1 ? 's' : ''}, about ${l.lost} chips. `), `${l.poker} ${l.trade}`); out.push(d); });
  if (r.worst.length) out.push(el('h3', '', 'Moments to frame and hang in the toilet'));
  r.worst.forEach((w) => { const d = el('div', 'blunder'); d.append(el('b', '', `Hand ${w.hand}, ${w.street}: `), `You held ${pretty(w.cards)}${w.board ? ` on ${pretty(w.board)}` : ''} and chose to ${w.did}. Better: ${w.better}. You would win about ${Math.round(w.win * 100)}% of the time${w.need ? `, and calling needed ${Math.round(w.need * 100)}%` : ''}.`); out.push(d); });
  out.push(el('small', '', 'Estimates, based only on what you could see at the time.'));
  return out;
}
const pretty = (s) => s.split(' ').map((c) => c[0].replace('T', '10') + { s: '♠', h: '♥', d: '♦', c: '♣' }[c[1]]).join(' ');

// ---- buttons
$('tabs').onclick = (e) => { if (e.target.dataset.tab) { document.activeElement?.blur(); tab = e.target.dataset.tab; panel(); } };
$('deal').onclick = () => { if (busy) { dealNext = fast = true; $('deal').hidden = true; return wake?.(); } $('table').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); go('deal', {}); };
$('fold').onclick = () => go('play', { type: 'fold' }); $('call').onclick = () => go('play', { type: 'call' }); $('raise').onclick = () => go('play', { type: 'raise', to: +$('slider').value });
$('hint').onclick = () => go('hint', {}); $('slider').oninput = label;
document.querySelector('.quick').onclick = (e) => { const f = +e.target.dataset.size, t = view.table, l = t.legal; if (!f) return; $('slider').value = Math.min(l.maxTo, Math.max(l.minTo, Math.round((t.currentBet + f * (t.pot + l.toCall)) / 10) * 10)); label(); };
$('skip').onclick = () => { fast = true; $('skip').hidden = true; wake?.(); };
const draft = { hue: 0, mix: { poker: 1, stocks: 1, crypto: 1, casino: 1 } };
function drawDraft() {
  $('aFaces').replaceChildren(...[0, 1, 2, 3].map((h) => { const b = el('button'); b.type = 'button'; b.innerHTML = face(h); b.setAttribute('aria-pressed', h === draft.hue); b.setAttribute('aria-label', `Face ${h + 1}`); b.onclick = () => { draft.hue = h; drawDraft(); }; return b; }));
  $('aMix').replaceChildren(...mixer(draft.mix, (m) => { draft.mix = m; drawDraft(); }).children); $('aBuyin').textContent = `🦞${$('aSlider').value}`;
}
drawDraft(); $('aSlider').oninput = drawDraft;
$('enter').onclick = async () => { sound ??= new (window.AudioContext || window.webkitAudioContext)(); if (await go('create', { name: $('aName').value, hue: draft.hue, mix: draft.mix, buyin: +$('aSlider').value })) { $('intro').close(); runSal(true); } };
document.addEventListener('pointerdown', () => { sound ??= new (window.AudioContext || window.webkitAudioContext)(); }, { once: true });

api('state').then(async ({ events, view: v, connectors }) => {
  draw(v); controls(); panel();
  $('powered').textContent = window.LOCAL_CASINO ? 'Preview: runs in your browser. Stand-ins: plain rules instead of the AI model, a local list instead of Pinecone. Here your agent can only work an away shift when you open the page again.' : `Running on a Fly.io Sprite. Memories: ${connectors.pinecone ? 'Pinecone' : 'the Sprite\'s own notebook'}. Scheming: ${connectors.model ? 'an AI model' : 'instinct'}.`;
  if (!v.sal.made) $('intro').showModal();
  for (const e of events) { draw(e.view); await TELL[e.type]?.(e); }
  if (v.sal.reports.some((r) => !r.seen)) report(); else if (v.sal.on) runSal(false);
}).catch((e) => toast(e.message, 'bad'));
