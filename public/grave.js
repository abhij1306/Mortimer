// The graveyard: every line is a real past trade that started out like yours, drawn day by day until it ended.
import { day, esc, num, pct } from './dom.js';
import { hint } from './terms.js';
import { hearing } from './views.js';

const HOLDS = [[7, 'a week'], [14, 'two weeks'], [30, 'a month'], [60, 'two months'], [90, 'three months'], [180, 'half a year']], STOPS = [5, 8, 10, 15, 20, 25, 30, 40], pick = (k, v, list) => `<select data-dig="${k}" aria-label="${{ coin: 'Coin', hold: 'Hold for', stop: 'Get out if it falls' }[k]}">${list.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
const also = (list, v, say) => (list.some((x) => x[0] === v) ? list : [...list, [v, say(v)]].sort((a, b) => a[0] - b[0]));
/** A coin outside the forty most traded is added to the list once somebody asks for it. */
const also2 = (list, coin, r) => (list.some(([c]) => c === coin) ? list : [...list, [coin, r?.coin === coin ? r.name : coin]]);
const WORD = { buried: 'No.', doubtful: 'I doubt it.', breathing: 'Maybe.', split: 'Maybe.' };

const verdict = (r) => (r.why?.split ? 'split' : r.verdict);
const LINE = (r) => (r.ref ? (r.average_pct > 0 && r.middle_pct <= 0 ? 'A few big winners pay for everyone else.' : '') : { buried: 'I would not bring this to my owner.', doubtful: r.months < 12 ? 'Too few moments in history to call it anything.' : r.average_pct > 0 && r.middle_pct <= 0 ? 'A few lucky ones carry the rest.' : 'You would have done as well just holding Bitcoin.', breathing: 'Good odds in the past. Not a promise.', split: 'One of his best rules likes it, days like today do not.' }[verdict(r)]);
const stat = (k, v, tone = '', why = '') => `<div class="${tone}"><dt>${k}${why ? hint(why) : ''}</dt><dd>${v}</dd></div>`, sign = (v) => (v > 0 ? 'won' : 'lost');
const corpse = (x) => `<li><b>${esc(x.name)}</b><em class="${sign(x.result_pct)}">${pct(x.result_pct, 0)}</em><span>${day(x.date).replace(/^\d+ /, '')}, ${x.how === 'stop' ? `sold after ${x.days} day${x.days === 1 ? '' : 's'}` : `held ${x.days} days`}${x.fell_pct <= -50 ? `. Fell ${num(Math.abs(x.fell_pct), 0)}% within the year` : ''}</span></li>`;
const list = (t, a, bad) => (a.length ? `<section class="${bad ? 'against' : ''}"><h4>${t}</h4><ul class="points">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '');
/** Why he says so, and what would have to happen first. */
const reasons = (r) => (r.why ? `<div class="case">${list('Why not', r.why.against, true)}${list('In its favour', r.why.good)}${list(r.why.change.length > 1 ? 'He’d look again if any of these came true' : 'He’d look again if', r.why.change)}</div>` : '');
/** The one question a visitor can put without an account, a code or any AI. */
export function form(st, ui) {
  const d = ui.dig, coins = [...st.coins].sort((a, b) => a[1].localeCompare(b[1]));
  return `<form id="dig" class="dig"><div class="askhim"><input name="words" maxlength="160" autocomplete="off" value="${esc(ui.words ?? '')}" placeholder="Should I buy Dogecoin for two months?" aria-label="Your trade, in your own words"><button class="yes" ${ui.digging ? 'disabled' : ''}>${ui.digging ? 'Digging' : 'Ask him'}</button></div><div class="boxes"><span>Buy ${pick('coin', d.coin, also2(coins.length ? coins : [['SOL', 'Solana']], d.coin, ui.dug))}</span><span>hold it ${pick('hold', d.hold, also(HOLDS, d.hold, (v) => `${v} days`))}</span><span>sell if it drops ${pick('stop', d.stop, also(STOPS.map((x) => [x, `${x}%`]), d.stop, (v) => `${v}%`))}</span></div>${ui.notes?.length ? `<p class="notes">${ui.notes.map(esc).join(' ')}</p>` : ''}${ui.no ? `<p class="notes bad" role="alert">${esc(ui.no)}</p>` : ''}</form>`;
}
export function grave(st, ui) {
  const r = ui.dug, call = r?.call && st.calls.find((c) => c.id === r.call), how = r && `${r.ref ? '' : `Alike on day one: ${r.looks_like.join(', ')}. `}Real daily prices, ${num(r.coins, 0)} coins, collapsed ones included, 1% taken off for costs. They fell in only ${r.months} different months, so they prove less than their number suggests.${r.paths.length < r.past ? ` ${r.paths.length} are drawn, all are counted.` : ''} No AI wrote these numbers.`;
  return `<div class="grave"><h1>${r?.ref ? `Before ${esc(call?.name ?? 'this one')}` : 'Test a trade'}</h1>${r?.ref ? `<p class="lead">${num(r.past, 0)} past trades under the same rule. <button class="plain" data-go="today">Back to the idea</button></p>` : form(st, ui)}
  ${r ? `<section class="epitaph v-${esc(verdict(r) ?? 'rule')}">${r.verdict ? `<strong>${WORD[verdict(r)]}</strong>` : ''}<p>${num(r.past - r.won, 0)} of ${num(r.past, 0)} trades like this lost money. ${LINE(r)}</p></section>
  ${reasons(r)}<dl class="stats">${stat('Lost money', `${num(100 - r.won_pct, 0)}%`, r.won_pct < 50 ? 'lost' : '')}${stat('Typical result', pct(r.middle_pct, 1), sign(r.middle_pct), 'The one in the middle: half did better, half did worse.')}${stat('Average result', pct(r.average_pct, 1), sign(r.average_pct), 'All of them added up and shared out. A few big winners can pull it up.')}${r.ref || r.coin === 'BTC' ? '' : stat('Bitcoin, same days', pct(r.bitcoin_same_days_pct, 1), sign(r.bitcoin_same_days_pct))}</dl>
  <p class="key"><span><i class="won"></i>Made money</span><span><i class="lost"></i>Lost money</span><span><i class="exit"></i>Your exit</span>${hint(`Each line is one real past purchase, day by day until it was sold. ${how}`)}</p>` : ''}
  <div class="pit ${ui.digging ? 'digging' : ''}"><canvas id="pit" role="img" aria-label="${r ? `${r.past} past trades, ${r.past - r.won} of them lost money` : 'Past trades'}"></canvas>${ui.hole ? `<p class="bad">${esc(ui.hole)}</p>` : ui.digging ? '<p>Opening nine years of prices</p>' : ''}</div>
  ${r ? `${st.owner && !r.ref ? `<div class="answer"><button class="yes" data-crewask ${st.ready ? '' : 'disabled'}>Put the agents on it</button></div>` : ''}
  <div class="case"><section class="against"><h4>Buried here</h4><ul class="corpses">${r.dead.map(corpse).join('')}</ul></section><section><h4>Got out alive</h4><ul class="corpses">${r.saved.map(corpse).join('') || '<li><span>Nobody worth naming.</span></li>'}</ul></section></div>
  ${r.ref || !r.listed || !HOLDS.some(([h]) => h === r.hold) || !STOPS.includes(r.stop) ? '' : hearing(st, { coin: r.coin, hold: r.hold, stop: r.stop, price: r.price }, ui)}` : ''}</div>`;
}

let frame = 0;
/** Draws the trades. `done` shows the end at once, as does a reader who asked for less motion. */
export function dead(canvas, r, done) {
  cancelAnimationFrame(frame); if (!canvas) return; const g = canvas.getContext('2d'), W = canvas.clientWidth, H = canvas.clientHeight, k = Math.min(2, devicePixelRatio || 1); canvas.width = W * k; canvas.height = H * k; g.scale(k, k); dead.last = r; if (!r) return;
  const small = W < 560, right = small ? 12 : 26, left = 46, base = H - 48, top = 58, high = Math.min(300, Math.max(40, ...r.paths.map((p) => Math.max(...p.p)).sort((a, b) => a - b).slice(0, Math.ceil(r.paths.length * 0.985)))), low = -Math.max(r.stop * 1.55, 12), days = r.hold, X = (d) => left + (d / days) * (W - left - right), squash = (v) => Math.asinh(v / 14), Y = (v) => top + ((squash(high) - squash(Math.max(low, Math.min(high, v)))) / (squash(high) - squash(low))) * (base - top);
  const named = new Map([...r.dead, ...r.saved].map((x) => [`${x.coin}${x.date}`, x])), paths = r.paths.map((p) => ({ ...p, end: p.p.length - 1, lost: p.n <= 0, name: named.get(`${p.c}${p.d}`) })), stops = r.stops_by_day, most = Math.max(1, ...Object.values(stops)), total = r.past - r.won, font = (n, f = 'Martian') => (g.font = `${n}px ${f}, monospace`);
  const lineTo = (p, upto) => { g.beginPath(); g.moveTo(X(0), Y(0)); const whole = Math.min(p.end, Math.floor(upto)); for (let i = 1; i <= whole; i++) g.lineTo(X(i), Y(p.p[i])); if (whole < p.end && upto > whole) { const f = upto - whole, v = p.p[whole] + (p.p[whole + 1] - p.p[whole]) * f; g.lineTo(X(upto), Y(v)); return [X(upto), Y(v)]; } return [X(whole), Y(p.p[whole])]; };
  const paint = (now, settle) => {
    g.clearRect(0, 0, W, H); g.lineWidth = 1; g.textAlign = 'left';
    for (const v of [0, 25, 100].filter((x) => x < high * 0.95)) { g.strokeStyle = v ? '#2b1644' : '#7d52ab'; g.beginPath(); g.moveTo(left, Y(v)); g.lineTo(W - right, Y(v)); g.stroke(); font(10); g.fillStyle = '#bda9d6'; g.textAlign = 'right'; g.fillText(v ? `+${v}%` : '0', left - 7, Y(v) + 3); }
    g.setLineDash([7, 5]); g.strokeStyle = '#ff4a3a'; g.beginPath(); g.moveTo(left, Y(-r.stop)); g.lineTo(W - right, Y(-r.stop)); g.stroke(); g.setLineDash([]); g.fillStyle = '#ff8f7a'; g.fillText(`−${r.stop}%`, left - 7, Y(-r.stop) + 3); g.textAlign = 'left';
    for (const p of paths) {
      const over = now >= p.end, age = now - p.end, stopped = p.h === 'stop'; if (over && (stopped || (p.lost && settle > 0))) { const a = stopped ? Math.max(0.27, 0.75 - age * 0.05) : 0.27; g.strokeStyle = `rgba(255,64,48,${p.name ? 0.95 : a})`; } else g.strokeStyle = p.lost ? `rgba(214,190,255,${p.name ? 0.85 : 0.2})` : settle > 0 ? `rgba(109,255,148,${p.name ? 1 : 0.17 + 0.05 * settle})` : `rgba(214,190,255,${p.name ? 0.85 : 0.2})`;
      g.lineWidth = p.name ? 1.8 : 1; const [x, y] = lineTo(p, now); g.stroke(); if (!over) { g.fillStyle = '#ffffff'; g.fillRect(x - 1, y - 1, 2, 2); } else if (stopped && age < days * 0.12 && !done && !settle) { const f = age / (days * 0.12); g.fillStyle = `rgba(255,${120 - 60 * f},50,${1 - f})`; g.fillRect(x - 1.5, y + (base - y) * f * f, 3, 3 + 5 * f); }
    }
    let gone = 0; for (const [d, n] of Object.entries(stops)) if (+d <= now) { gone += n; g.fillStyle = '#b3123c'; const h = 3 + 25 * (n / most); g.fillRect(X(+d) - Math.max(1, ((W - left - right) / days) * 0.35), H - 17 - h, Math.max(1.5, ((W - left - right) / days) * 0.7), h); } gone = Math.round(gone + (total - gone) * settle);
    font(small ? 30 : 42, 'Shoulders'); g.fillStyle = '#ff4a3a'; const a = `${num(gone, 0)} ${small ? 'lost' : 'lost money'}`; g.fillText(a, left, 38); const w = g.measureText(a).width; g.fillStyle = settle > 0.99 ? '#6dff94' : '#f4ecff'; g.fillText(`${num(r.past - gone, 0)} ${settle > 0.99 ? (small ? 'won' : 'made money') : 'to go'}`, left + w + 22, 38);
    font(10); g.fillStyle = '#bda9d6'; g.fillText('bought', left, H - 5); g.textAlign = 'right'; g.fillText(`day ${Math.min(days, Math.floor(now))}`, W - right, H - 5); g.textAlign = 'left'; if (!small) g.fillText('sold at a loss that day', left + 70, H - 5);
    const used = []; font(small ? 9 : 10.5); for (const p of paths) if (p.name && now >= p.end) { const text = `${p.c}, ${day(p.d).replace(/^\d+ /, '')}`, w2 = g.measureText(text).width; let x = Math.min(W - right - w2, X(p.end) + 5), y = Y(p.p.at(-1)) + (p.lost ? 15 : -6); if (y < top + 4) y = top + 8; while (used.some(([a1, b1, c1]) => Math.abs(b1 - y) < 13 && x < a1 + c1 && a1 < x + w2)) y += p.lost ? 13 : 13; used.push([x, y, w2 + 6]); g.lineWidth = 4; g.strokeStyle = '#07020d'; g.strokeText(text, x, y); g.fillStyle = p.lost ? '#ff8f7a' : '#ffe94a'; g.fillText(text, x, y); }
  };
  if (done || matchMedia('(prefers-reduced-motion: reduce)').matches) return document.fonts.ready.then(() => paint(days + 1, 1)); const run = 5200, began = performance.now();
  const tick = (t) => { if (!canvas.isConnected) return; const x = Math.min(1, (t - began) / run), now = x * days, settle = Math.max(0, Math.min(1, (t - began - run) / 700)); paint(settle ? days + 1 : now, settle); if (settle < 1) frame = requestAnimationFrame(tick); }; frame = requestAnimationFrame(tick);
}
addEventListener('resize', () => { const c = document.getElementById('pit'); if (c?.isConnected && dead.last) dead(c, dead.last, true); });
