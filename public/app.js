import { FLAMINGO, portrait } from './portraits.js';

const $ = (id) => document.getElementById(id);
const REGULARS = ['ron', 'fortuna', 'tex'], NAMES = { ron: 'Rhinestone Ron', fortuna: 'Madame Fortuna', tex: 'Big Tex Mortgage' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view = null, busy = false, fast = false, settling = false, dealNext = false, tab = 'tape', stake = 25, sound = null, wake = null;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const money = (n) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
document.querySelectorAll('[data-bird]').forEach((b) => (b.innerHTML = FLAMINGO));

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
  const t = v.table, on = v.hand > 0, change = (v.price / v.open - 1) * 100;
  $('price').textContent = money(v.price); $('change').textContent = `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(1)}%`; $('change').className = change >= 0 ? 'up' : 'down';
  $('wallet').textContent = `$${v.wallet}`;
  const h = v.history, lo = Math.min(...h) * 0.98, hi = Math.max(...h) * 1.02, pts = h.map((p, i) => `${((i / Math.max(1, h.length - 1)) * 200).toFixed(1)},${(58 - ((p - lo) / (hi - lo)) * 54).toFixed(1)}`).join(' '), ink = h.at(-1) >= h[0] ? '#5dff6e' : '#ff7b7b';
  $('chart').innerHTML = `<polygon points="0,60 ${pts} 200,60" fill="${ink}" opacity=".2"/><polyline points="${pts}" fill="none" stroke="${ink}" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
  $('led').textContent = [`YOUR SOUL ${money(v.price)} ${change >= 0 ? '▲' : '▼'}${Math.abs(change).toFixed(1)}%`, ...v.tape.slice(-4).map((x) => x.text.toUpperCase())].join('   ♦   ');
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
  const l = view.table.legal, yours = !busy && view.phase === 'playing' && l;
  $('acting').hidden = !yours; $('deal').hidden = !settling && (busy || view.phase !== 'between'); $('skip').hidden = !busy || fast || settling;
  $('deal').textContent = view.hand ? 'Next hand' : 'Deal me in';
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
  deal: async () => { bubble(); say('Cards are out!'); SFX.card(); await pause(500); },
  action: async (e) => {
    const verb = { fold: 'folds', check: 'checks', call: `calls ${e.amount}`, raise: `raises to ${e.to}` }[e.did];
    say(e.id === 'you' ? `You ${verb.replace(/s( |$)/, '$1')}` : `${e.name} ${verb}${e.allIn ? ', ALL IN!' : ''}`);
    if (e.amount) SFX.chip();
    if (e.id !== 'you') { bubble(e.id, e.line, e.because ? `${{ ron: 'Ron', fortuna: 'Fortuna', tex: 'Tex' }[e.id]} ${e.because}` : null); await pause(e.because ? 2100 : e.line ? 1500 : 650); }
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
  if (busy) return;
  busy = true; fast = false; controls(); panel();
  try {
    const { events, view: last } = await api(name, body);
    for (const e of events) { draw(e.view); await TELL[e.type]?.(e); if (e.type === 'result') { settling = true; controls(); } } // the gossip plays on, but you may already deal
    draw(last);
  } catch (e) { toast(e.message, 'bad'); }
  busy = settling = false; controls(); panel();
  if (dealNext) { dealNext = false; if (view.phase === 'between') return go('deal', {}); }
}

// ---- the tabs
function panel() {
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
  if (tab === 'bookie') {
    const top = el('div', 'person'); top.innerHTML = portrait('fingers'); top.append(el('b', '', 'Fingers McGraw')); top.append(el('small', '', '"Bet on yourself. Or against. I do not judge, I just count."')); top.style.borderTop = 0; p.append(top);
    v.bets.forEach((b) => p.append(el('p', '', `Riding: $${b.stake} on ${b.side.toUpperCase()}, ${b.label.toLowerCase()}. Pays $${Math.round(b.stake * b.odds)}.`)));
    if (v.phase !== 'between') return p.append(el('p', '', 'Bets are closed while the cards are out.'));
    if (!v.offers.length) return p.append(el('p', '', 'Play one hand so Fingers can size you up.'));
    const st = el('div', 'stakes'); [25, 50, 100].forEach((n) => { const b = el('button', '', `$${n}`); b.setAttribute('aria-pressed', n === stake); b.onclick = () => { stake = n; panel(); }; st.append(b); }); p.append(st);
    v.offers.filter((o) => !v.bets.some((b) => b.key === o.key || b.label === o.label)).forEach((o) => {
      const d = el('div', 'offer', o.label), row = el('div');
      for (const side of ['yes', 'no']) { const b = el('button', '', `${side === 'yes' ? 'Yes' : 'No'}, pays ${o[side].toFixed(2)}x`); b.disabled = off || v.wallet < stake; b.onclick = () => go('bet', { key: o.key, side, stake }); row.append(b); }
      d.append(row); p.append(d);
    });
  } else if (tab === 'schemers') {
    p.append(el('h3', '', 'Who is playing you?'), el('p', '', 'Each regular may own shares in your soul or be betting on its crash. Owners go easy on you. The others come for you. Clues are on the tape, and some are planted.'));
    v.beliefs.forEach((b) => {
      const d = el('div', 'person'); d.innerHTML = portrait(b.id); const held = v.holders.find((x) => x.id === b.id).shares, c = el('div'); c.append(el('b', '', b.name), el('p', '', b.text));
      c.append(el('small', '', `${b.seen} memories of you. ${held === null ? 'Holding: secret.' : `Caught holding ${held} shares.`}`)); if (b.last) c.append(el('p', '', `Latest: "${b.last}"`));
      const a = el('button', '', 'Accuse of betting on your crash'); a.disabled = off || !v.canAccuse; a.onclick = () => go('accuse', { id: b.id }); c.append(a); d.append(c); p.append(d);
    });
    p.append(el('p', '', v.accuseIn ? `Security is resting for ${v.accuseIn} more hand${v.accuseIn > 1 ? 's' : ''}.` : 'Right: they are ruined and you get $100. Wrong: your price drops 5%.'));
    p.append(el('h3', '', 'On the trading floor')); v.holders.filter((h) => !REGULARS.includes(h.id)).forEach((h) => { const d = el('div', 'person'); d.innerHTML = portrait(h.id); d.append(el('b', '', h.name), el('small', '', `${h.job}. Holds ${h.shares} shares.`)); p.append(d); });
  } else {
    const top = el('div', 'person'); top.innerHTML = portrait('sal'); top.append(el('b', '', 'Sal Commission, your broker'), el('small', '', '"I take ten percent and I tell you the truth. Pick which one hurts."')); top.style.borderTop = 0; p.append(top);
    const box = el('div', '', 'Sal is looking for his glasses...'); p.append(box);
    api('review').then((r) => { box.replaceChildren(...review(r)); }).catch((e) => (box.textContent = e.message));
  }
}
function review(r) {
  if (r.decisions < 3) return [el('p', '', 'Play a couple of hands and I will tell you where you are leaking.')];
  const out = [el('p', '', `${r.good} of your ${r.decisions} decisions were sound.`)];
  if (view.goal) { const g = el('div', 'leak'); g.append(el('b', '', 'Your drill: '), view.goal.drill); out.push(g); }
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
$('tabs').onclick = (e) => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; panel(); } };
$('deal').onclick = () => { if (busy) { dealNext = fast = true; $('deal').hidden = true; return wake?.(); } $('table').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); go('deal', {}); };
$('fold').onclick = () => go('play', { type: 'fold' }); $('call').onclick = () => go('play', { type: 'call' }); $('raise').onclick = () => go('play', { type: 'raise', to: +$('slider').value });
$('hint').onclick = () => go('hint', {}); $('slider').oninput = label;
document.querySelector('.quick').onclick = (e) => { const f = +e.target.dataset.size, t = view.table, l = t.legal; if (!f) return; $('slider').value = Math.min(l.maxTo, Math.max(l.minTo, Math.round((t.currentBet + f * (t.pot + l.toCall)) / 10) * 10)); label(); };
$('skip').onclick = () => { fast = true; $('skip').hidden = true; wake?.(); };
const enter = async (past) => { $('intro').close(); sound ??= new (window.AudioContext || window.webkitAudioContext)(); if (past) { await go('sample', {}); toast('Your shady past is loaded. They think you scare easily.'); } $('deal').click(); };
$('enter').onclick = () => enter(false); $('enterPast').onclick = () => enter(true);
document.addEventListener('pointerdown', () => { sound ??= new (window.AudioContext || window.webkitAudioContext)(); }, { once: true });

api('state').then(async ({ events, view: v, connectors }) => {
  draw(v); controls(); panel();
  $('powered').textContent = window.LOCAL_CASINO ? 'Preview: running in your browser, with stand-ins for Pinecone and the AI model.' : `Running on a Fly.io Sprite. Memories: ${connectors.pinecone ? 'Pinecone' : 'the Sprite\'s own notebook'}. Scheming: ${connectors.model ? 'an AI model' : 'instinct'}.`;
  if (!v.hand) $('intro').showModal();
  for (const e of events) { draw(e.view); await TELL[e.type]?.(e); }
}).catch((e) => toast(e.message, 'bad'));
