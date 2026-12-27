import { band, portrait } from './people.js';
const $ = (id) => document.getElementById(id), LOCAL = window.LOCAL_DESK;
const NAMES = { trader: 'Bunty', research: 'Dr. Chartwala', news: 'Khabri', risk: 'Risk Aunty', review: 'Munimji' }, JOBS = { trader: 'Trades', research: 'Research', news: 'News', risk: 'Risk', review: 'Reviews' }, BOOKS = { breakout: 'Breakout', pullback: 'Pullback', bounce: 'Bounce' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), rs = (x) => `₹${Math.round(Math.abs(x)).toLocaleString('en-IN')}`, price = (x) => `₹${Number(x).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const signed = (x) => `<span class="${x >= 0 ? 'up' : 'down'}">${x >= 0 ? '+' : '−'}${rs(x)}</span>`, pc = (x) => `<span class="${x >= 0 ? 'up' : 'down'}">${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%</span>`;
let v = null, conn = {}, tab = 'meeting', busy = false, reveal = 1e9, draft = '';

async function call(name, body) {
  if (LOCAL) return LOCAL(name, body);
  const r = await fetch(`/api/${name}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), j = await r.json(); if (r.status === 401 && name !== 'login') return login(j.error); if (!r.ok) throw new Error(j.error); return j;
}
async function settle(out) { while (out?.working) { $('hint').textContent = 'The meeting is still going. They argue a lot.'; await new Promise((ok) => setTimeout(ok, 1500)); out = await call('state'); } return out; }
function take(out) { if (!out?.view) return; v = out.view; conn = out.connectors ?? {}; if (out.broke) toast(out.broke); }
let timer; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 4200); }
async function act(name, body) { if (busy) return false; busy = true; draw(); let ok = true; try { take(await settle(await call(name, body))); } catch (e) { toast(e.message); ok = false; } busy = false; draw(); return ok; }
function login(why) {
  $('panel').innerHTML = `<h2>Private desk</h2><p>${esc(why)}</p><div class="add"><input id="key" type="password" autocomplete="current-password" aria-label="Owner key"><button id="in">Enter</button></div>`;
  $('in').onclick = async () => { try { await call('login', { key: $('key').value }); location.reload(); } catch (e) { toast(e.message); } }; return null;
}

function path(vals, w, h, lo, hi) { return vals.map((y, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, vals.length - 1)) * w).toFixed(1)} ${(h - 5 - ((y - lo) / (hi - lo || 1)) * (h - 10)).toFixed(1)}`).join(''); }
function curve() {
  const a = [1, ...v.curve.map((x) => x / v.capital)].slice(-250), b = [1, ...v.index].slice(-250), all = [...a, ...b], lo = Math.min(...all) - 0.005, hi = Math.max(...all) + 0.005;
  return `<svg class="chart" viewBox="0 0 600 110" preserveAspectRatio="none" role="img" aria-label="The team is at ${((a.at(-1) - 1) * 100).toFixed(1)} percent, every share equally is at ${((b.at(-1) - 1) * 100).toFixed(1)} percent"><path d="${path(b, 600, 110, lo, hi)}" fill="none" stroke="#7a6a5c" stroke-width="3" vector-effect="non-scaling-stroke"/><path d="${path(a, 600, 110, lo, hi)}" fill="none" stroke="#fff" stroke-width="8" vector-effect="non-scaling-stroke"/><path d="${path(a, 600, 110, lo, hi)}" fill="none" stroke="#d3126a" stroke-width="5" stroke-dasharray="9 3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><div class="key"><span><b style="background:#d3126a"></b>The team</span><span><b style="background:#7a6a5c"></b>Every share equally</span></div>`;
}
function spark(line, stop, entry) {
  const all = [...line, stop, entry].filter(Number.isFinite), lo = Math.min(...all), hi = Math.max(...all), y = (x) => 54 - 5 - ((x - lo) / (hi - lo || 1)) * 44;
  return `<svg class="spark" viewBox="0 0 300 54" preserveAspectRatio="none" role="img" aria-label="Recent closing prices, with the stop as a dashed line"><path d="M0 ${y(stop)}H300" stroke="#b3122a" stroke-width="2" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/><path d="${path(line, 300, 54, lo, hi)}" fill="none" stroke="#0b6b43" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`;
}
const lineHtml = (l, fresh) => `<div class="line ${l.who} ${l.no ? 'nope' : ''} ${l.lesson ? 'lesson' : ''} ${fresh ? 'new' : ''}">${portrait(l.who, 46)}<div class="bubble"><b>${NAMES[l.who]}</b>${esc(l.text)}</div></div>`;
function orderHtml(o) {
  if (o.side === 'sell') return `<div class="order"><h3>Sell ${esc(o.sym)}</h3><p class="small">${esc(o.name)}</p><p>${esc(o.reason)}</p><p class="small">Sales go ahead by themselves, because getting out must never wait for an answer.</p></div>`;
  return `<div class="order"><h3>Buy ${esc(o.sym)}</h3><p class="small">${esc(o.name)}, ${esc(o.sector)}. ${BOOKS[o.playbook]}.</p>${spark(o.line, o.stop, o.ref)}<dl class="facts"><div><dt>Costs</dt><dd>${rs(o.value)}</dd></div><div><dt>Price now</dt><dd>${price(o.ref)}</dd></div><div><dt>Sell if it falls to</dt><dd>${price(o.stop)}</dd></div></dl><p><b>Bunty:</b> ${esc(o.reason)}</p><p><b>Risk Aunty:</b> ${esc(o.aunty)} You lose about ${rs(o.risk)} if it goes wrong, more if it opens far lower.</p>
  ${v.mode === 'auto' ? '<p class="small">Going ahead by itself, because you let the team decide.</p>' : `<div class="pick"><button class="yes ${o.ok === true ? 'chosen' : ''}" data-ok="${esc(o.id)}" aria-pressed="${o.ok === true}">${o.ok === true ? 'Taken' : 'Take it'}</button><button class="no ${o.ok === false ? 'chosen' : ''}" data-skip="${esc(o.id)}" aria-pressed="${o.ok === false}">${o.ok === false ? 'Skipped' : 'Skip it'}</button></div>`}</div>`;
}
const PANELS = {
  meeting() {
    const m = v.meetings.at(-1), team = `<div class="team">${Object.keys(NAMES).map((k) => `<div>${portrait(k, 84)}<br>${JOBS[k]}</div>`).join('')}</div>`;
    if (!m) return `<h2>Meet the team</h2>${team}<p>Every evening after the market closes, <b>Bunty</b> decides what to buy, keep and sell. First he has to ask the others: <b>Dr. Chartwala</b> studies the prices, <b>Khabri</b> reads the news, <b>Munimji</b> remembers how old trades went, and <b>Risk Aunty</b> can say no.</p><p>You get the last word on every purchase. Tap <b>Open the market</b> to live through one trading day.</p>`;
    const lines = m.lines.slice(0, reveal), all = lines.length >= m.lines.length, buys = v.orders;
    return `${all && buys.length ? `<h2>For tomorrow morning</h2>${buys.map(orderHtml).join('')}` : ''}<h2>The meeting, day ${v.day}</h2><p class="small">${m.mind === 'model' ? 'Thought through by an AI model. The limits are fixed code.' : 'Decided by plain rules: no AI model is connected here.'}</p><div id="talk">${lines.map((l, i) => lineHtml(l, i === lines.length - 1 && !all)).join('')}</div>${all ? '' : '<button id="skip">Show it all</button>'}
    ${all && v.meetings.length > 1 ? `<h2>Earlier</h2>${v.meetings.slice(-6, -1).reverse().map((x, i) => `<details><summary>${i + 1} day${i ? 's' : ''} ago, ${rs(x.value)}</summary><div>${x.lines.map((l) => lineHtml(l)).join('')}</div></details>`).join('')}` : ''}`;
  },
  own() {
    const room = v.positions.reduce((a, p) => a + p.qty * Math.max(0, p.now - p.stop), 0);
    return `<h2>What we own</h2>${v.positions.length ? `<p>${rs(v.value - v.cash)} in shares and ${rs(v.cash)} in cash. If every stop were hit tomorrow, we would lose about ${rs(room)}.</p>` : `<p>Nothing right now. ${rs(v.cash)} is waiting in cash. Cash is allowed.</p>`}${v.positions.map((p) => `<div class="own"><div class="top"><h3>${esc(p.sym)}</h3>${signed(p.pnl)}</div><p class="small">${esc(p.name)}. ${p.qty} shares, ${p.held} day${p.held === 1 ? '' : 's'}. ${BOOKS[p.playbook]}.</p>${spark(p.line, p.stop, p.entry)}<dl class="facts"><div><dt>Bought at</dt><dd>${price(p.entry)}</dd></div><div><dt>Now</dt><dd>${price(p.now)}</dd></div><div><dt>Sell if it falls to</dt><dd>${price(p.stop)}</dd></div></dl></div>`).join('')}`;
  },
  books() {
    const plays = Object.entries(v.plays);
    return `<h2>Munimji's books</h2>${v.done ? `<p>${v.done} finished trade${v.done === 1 ? '' : 's'}, ${v.wins} made money. Charges and taxes so far: ${rs(v.costs)}.</p>` : '<p>No finished trades yet. Munimji is sharpening his pencil.</p>'}${plays.map(([k, p]) => `<div class="trade"><div class="top"><span>${BOOKS[k]}</span><span class="${p.r >= 0 ? 'up' : 'down'}">${(p.r / p.n).toFixed(2)}R average</span></div><span class="small">${p.n} trade${p.n === 1 ? '' : 's'}, ${p.wins} won</span></div>`).join('')}${plays.length ? '<p class="small">1R is the amount a trade could lose at its stop. So 2R means it made twice what it risked.</p>' : ''}
    ${v.skipped.length ? `<h2>The ones you turned down</h2>${v.skipped.slice().reverse().map((k) => `<div class="trade"><div class="top"><span>${esc(k.sym)}</span><span class="${k.r >= 0 ? 'up' : 'down'}">${k.r}R</span></div><span class="small">${k.r >= 0 ? 'Would have made money.' : 'Good call.'}</span></div>`).join('')}` : ''}
    ${v.trades.length ? `<h2>Lessons</h2>${v.trades.slice(0, 15).map((t) => `<div class="trade"><div class="top"><span>${esc(t.sym)}</span>${signed(t.pnl)}</div><span class="small">${esc(t.lesson)}</span></div>`).join('')}` : ''}`;
  },
  rules() {
    const pick = (key, opts) => `<div class="choices">${opts.map(([k, t]) => `<button data-set="${key}:${k}" aria-pressed="${v[key] === k}">${t}</button>`).join('')}</div>`, p = (x) => `${+(x * 100).toFixed(2)}%`, l = v.limits;
    return `<h2>Who decides?</h2>${pick('mode', [['ask', 'Ask me first'], ['auto', 'Team decides']])}<p class="small">${v.mode === 'ask' ? 'Nothing is bought until you tap Take it.' : 'Purchases go ahead by themselves, inside the limits below.'}</p>
    <h2>How brave?</h2>${pick('risk', [['careful', 'Careful'], ['normal', 'Normal'], ['bold', 'Bold']])}<p class="small">One trade may lose about ${p(l.perTrade)} of the account at its stop, which is ${rs(v.value * l.perTrade)} today.</p>
    <h2>Your instructions</h2>${v.rules.map((r, i) => `<div class="rule"><span>${esc(r)}</span><button data-forget="${i}" aria-label="Remove this instruction">Remove</button></div>`).join('')}<div class="add"><input id="rule" maxlength="140" placeholder="No cement companies, please" aria-label="New instruction" value="${esc(draft)}"><button id="add">Add</button></div><p class="small">${conn.model ? 'Bunty reads these every evening.' : 'Bunty can only follow these when an AI model is connected. None is connected here, so they are saved for later.'}</p>
    <h2>Risk Aunty's limits</h2><ul class="limits"><li>No purchase without a stop.</li><li>At most ${l.positions} shares, ${l.perSector} from one industry, ${l.perDay} new ones a day.</li><li>At most ${p(l.position)} of the account in one share, and ${p(l.openRisk)} at risk in total.</li><li>After losing ${p(l.dayLoss)} in a day, nothing is bought that evening.</li><li>${p(l.probation)} below our best: half-size trades. ${p(l.suspend)} below: no new trades until you say so.</li></ul><p class="small">These are fixed code. The AI cannot argue with them.</p>
    <h2>Stop button</h2><button id="stop" class="${v.state.stopped ? '' : 'danger'}">${v.state.stopped ? 'Let them buy again' : 'Stop all new purchases'}</button><p class="small">They will still look after what you own.</p>${v.real ? '' : '<h2>Start over</h2><button id="restart">New practice market</button><p class="small">The same companies with new fortunes, ₹5,00,000, and a team that has forgotten everything.</p>'}`;
  },
};
function draw() {
  if (!v) return; const gain = v.value / v.capital - 1, lazy = (v.index.at(-1) ?? 1) - 1, open = v.orders.filter((o) => o.side === 'buy' && o.ok === null).length;
  $('badge').textContent = v.real ? 'Real NSE closing prices. Pretend money. Private desk.' : 'Practice market: invented companies, invented prices, pretend money.';
  $('score').innerHTML = `<div class="value">${rs(v.value)}</div><div class="row"><span>${pc(gain)} since we opened</span><span>Lazy way: ${pc(lazy)}</span><span>Day ${v.day}</span></div>${curve()}`;
  $('alarm').innerHTML = v.state.word === 'suspended' ? `<div class="card alarm"><h2>The desk is suspended</h2><p>We are ${(v.state.fall * 100).toFixed(1)}% below our best, so nobody buys anything.</p><button id="resume">Give them another chance</button></div>` : v.state.stopped ? '<div class="card alarm">You pressed the stop button. No new purchases.</div>' : '';
  $('next').disabled = $('week').disabled = busy || !v.more || !!reveal && reveal < 1e8; $('next').textContent = !v.more ? 'No more days' : v.day ? 'Next day' : 'Open the market'; $('week').hidden = v.mode !== 'auto';
  $('hint').textContent = busy ? 'The market is open...' : reveal < 1e8 ? '' : open && tab !== 'meeting' ? `${open} trade${open > 1 ? 's' : ''} waiting for your answer.` : open ? 'No answer means no.' : '';
  $('tabs').innerHTML = [['meeting', open ? `Tonight (${open})` : 'Tonight'], ['own', `We own (${v.positions.length})`], ['books', 'Books'], ['rules', 'Rules']].map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${t}</button>`).join('');
  if (document.activeElement?.id === 'rule') draft = $('rule').value; const typing = document.activeElement?.id === 'rule';
  $('panel').innerHTML = PANELS[tab](); if (typing && $('rule')) { $('rule').focus(); $('rule').setSelectionRange(draft.length, draft.length); }
  $('foot').innerHTML = `<p>${v.real ? '' : 'Every company and price here is made up, and this market is simpler than the real one. Good results here do not mean good results with real money. '}Nothing here is investment advice, and this program cannot place a real order.</p><p>Mind: ${conn.model ? 'AI model' : 'plain rules'}. Memory: ${conn.pinecone ? 'Pinecone' : 'local notebook'}.</p>`;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
async function play() { // the meeting, one bubble at a time
  const m = v.meetings.at(-1); if (!m || calm) return; reveal = 1; draw();
  while (reveal < m.lines.length) { await new Promise((ok) => setTimeout(ok, 480)); if (reveal > 1e8) break; reveal++; if (tab === 'meeting') { const t = $('talk'); if (t) t.insertAdjacentHTML('beforeend', lineHtml(m.lines[reveal - 1], true)); } }
  reveal = 1e9; draw();
}
async function next(days) { if (busy) return; tab = 'meeting'; for (let i = 0; i < days; i++) { if (!await act('next', {})) return; if (!v.more) break; } if (days === 1) await play(); }
$('next').onclick = () => next(1); $('week').onclick = () => next(5);
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; draw(); } else if (d.ok) act('answer', { id: d.ok, ok: true }); else if (d.skip) act('answer', { id: d.skip, ok: false }); else if (d.set) { const [k, x] = d.set.split(':'); act('settings', { [k]: x }); } else if (d.forget) act('settings', { forget: +d.forget });
  else if (b.id === 'skip') reveal = 1e9; else if (b.id === 'stop') act('settings', { stopped: !v.state.stopped }); else if (b.id === 'resume') act('settings', { resume: true });
  else if (b.id === 'add') { const rule = $('rule').value; draft = rule; if (await act('settings', { rule })) { draft = ''; draw(); } }
  else if (b.id === 'restart') { if (b.dataset.sure) { tab = 'meeting'; act('restart', {}); } else { b.dataset.sure = 1; b.textContent = 'Tap again to throw it all away'; } }
});
document.addEventListener('input', (e) => { if (e.target.id === 'rule') draft = e.target.value; });
$('lights').innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="--c:${['#ff4f6d', '#ffd23f', '#5dff9b', '#5bc8ff'][i % 4]};--d:${(i % 5) * 0.4}s"></i>`).join(''); $('band').innerHTML = band();
try { take(await settle(await call('state'))); draw(); } catch (e) { $('panel').textContent = e.message; }
