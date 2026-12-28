import { hem, parade, portrait, skyline } from './people.js';
import { PEOPLE, WAITING } from './team.js';
import { act } from './book.js';
import { record } from './plan.js';
import { connect } from './link.js';
const $ = (id) => document.getElementById(id), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), rs = (x) => `₹${Math.abs(Number(x)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`, whole = (x) => rs(Math.round(x));
const gain = (x) => `<span class="${x >= 0 ? 'up' : 'down'}">${x >= 0 ? '+' : '−'}${whole(x)}</span>`, date = (d) => (/^\d{4}-\d\d-\d\d$/.test(d ?? '') ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'date not given');
const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10), link = (u, t) => (/^https?:\/\//.test(u ?? '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t)), GRADE = { strong: 'Strong proof', some: 'Some proof', weak: 'Weak proof', against: 'Failed', 'too few': 'Too few cases' };
let state = null, meeting = null, tab = 'today', open = null, link_ = null, live = null, answer = '', busy = false;
let timer; const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 4500); };
const tagOf = (g) => `<span class="tag2 ${g === 'too few' ? 'few' : g}">${GRADE[g] ?? esc(g)}</span>`, fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, who = (w, extra = '') => `<div class="who">${portrait(w, 58)}<div><h3>${PEOPLE[w].name}</h3><span class="small">${PEOPLE[w].job}${extra}</span></div></div>`;
const MEASURE = { close_vs_avg: (c) => `price ${c.op === '>' ? 'more than' : 'less than'} ${c.value}% away from its ${c.n}-day average (above is plus)`, return: (c) => `${c.n}-day change ${c.op === '>' ? 'above' : 'below'} ${c.value}%`, from_high: (c) => `${c.op === '>' ? 'within' : 'more than'} ${Math.abs(c.value)}% ${c.op === '>' ? 'of' : 'below'} its ${c.n}-day high`, rsi: (c) => `${c.n}-day RSI ${c.op === '>' ? 'above' : 'below'} ${c.value}`, volume_ratio: (c) => `volume ${c.op === '>' ? 'above' : 'below'} ${c.value} times its ${c.n}-day average`, daily_swing: (c) => `typical daily swing ${c.op === '>' ? 'above' : 'below'} ${c.value}%`, return_rank: (c) => `${c.n}-day change ranked ${c.op === '>' ? 'above' : 'below'} ${c.value} out of 100` };
const ruleText = (r) => `${r.conditions.map((c) => MEASURE[c.measure](c)).join('; ')}. Stop ${r.stop_pct}%, target ${r.target_pct}%, at most ${r.hold_days} trading days.`;

function ladder(p) {
  const lo = p.stop, hi = p.target, x = (v) => 30 + ((v - lo) / (hi - lo)) * 300, e = x(p.last_close);
  return `<svg class="ladder" viewBox="0 0 360 58" role="img" aria-label="Stop ${p.stop}, last price ${p.last_close}, target ${p.target}"><rect x="30" y="22" width="${e - 30}" height="12" fill="#e8476a"/><rect x="${e}" y="22" width="${330 - e}" height="12" fill="#19a765"/><circle cx="${e}" cy="28" r="9" fill="#ffd23f" stroke="#2a1512" stroke-width="3"/><g font-size="13" font-weight="700" fill="#2a1512"><text x="30" y="52" text-anchor="start">Stop</text><text x="${Math.max(80, Math.min(270, e))}" y="14" text-anchor="middle">Last price</text><text x="330" y="52" text-anchor="end">Target</text></g></svg>`;
}
const newsList = (n) => [...(n?.events ?? []), ...(n?.items ?? [])].map((x) => `<li>${esc(x.what)} <span class="small">${date(x.date)}, ${link(x.url, host(x.url))}</span></li>`).join('');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'source'; } };
const test = (t) => `<p><b>${esc(t.idea)}</b> ${tagOf(t.grade)}</p><p class="small">${esc(ruleText(t.rule))}</p>${t.avg_net_pct === undefined ? `<p>${esc(t.why)}</p>` : `<p>${esc(t.why)} ${t.trades} past trades in ${t.shares} shares, ${date(t.from)} to ${date(t.to)}: ${t.won_pct}% won, and the average result after costs was <b>${t.avg_net_pct}%</b>. Buying any of these shares in the same days made ${t.ordinary_pct}%.</p>`}`;

function planHtml(p) {
  const mine = state.trades.find((t) => t.id === p.id), form = open?.id === p.id ? open.kind : null;
  return `<article class="plan"><div class="top"><h3>${esc(p.name)}</h3>${tagOf(p.grade)}</div><p class="small">${esc(p.kind)}. ${esc(p.sector)}. Last price ${rs(p.last_close)} on ${date(p.priced_on)}.</p>${ladder(p)}
  <dl class="facts">${fact('Buy up to', rs(p.buy_up_to))}${fact('Stop', rs(p.stop))}${fact('Target', rs(p.target))}${fact('Quantity', `${p.qty} (${whole(p.value)})`)}${fact('Loss at the stop', whole(p.max_loss))}${fact('Gain at the target', whole(p.gain_at_target))}${fact('Reward to risk', `${p.reward_to_risk} to 1`)}${fact('Sell by', `${p.hold_days} trading days`)}${fact('Sarpanch Zero’s odds', `${p.odds}% <span class="small">needs ${p.wins_needed_pct}%</span>`)}</dl>
  <p><b>Why:</b> ${esc(p.why)}</p><p><b>What would prove it wrong:</b> ${esc(p.wrong_if)}</p>
  <div class="say">${portrait('risk', 52)}<div class="bubble">${p.shrunk ? '<b>I made this smaller.</b> ' : ''}${esc(p.objection)}</div></div>
  <p class="small" style="margin-top:10px">If the share repeats its worst overnight fall of the past year, this loses about ${whole(p.gap_loss)}. A stop can’t prevent that.${p.used.length ? ` Shaped by ${p.used.map(esc).join(', ')}.` : ''}</p>
  <details><summary>The proof and the news</summary><div>${test(p.test)}<p>When this won, it usually made ${p.test.usual_win_pct ?? '?'}%. When it lost, it usually lost ${Math.abs(p.test.usual_loss_pct ?? 0)}%.</p><p>At this order size the average past result was ${p.average_past_result_pct}% per trade.</p><ul>${newsList(p.news) || '<li>No recent news was found on this share.</li>'}</ul></div></details>
  ${mine ? `<p class="warn" style="margin-top:12px">${mine.status === 'rejected' ? 'You rejected this.' : mine.status === 'approved' ? 'You approved this. Place it in your broker’s app, then record the price under My trades.' : 'This trade is under My trades.'} ${['approved', 'rejected'].includes(mine.status) && !mine.learned ? `<button data-do="undo" data-id="${esc(p.id)}">Undo</button>` : ''}</p>`
    : form ? `<label style="margin-top:12px">${form === 'reject' ? 'Why not? The team learns from this (optional)' : 'Your guidance to the team'}<textarea id="note"></textarea></label><div class="pick"><button data-send="${form}" data-id="${esc(p.id)}" class="yes">${form === 'reject' ? 'Reject it' : 'Send guidance'}</button><button data-close>Cancel</button></div>`
    : `<div class="pick"><button class="yes" data-approve="${esc(p.id)}">Approve</button><button data-form="reject" data-id="${esc(p.id)}">Reject</button><button data-form="guide" data-id="${esc(p.id)}">Guide</button></div>`}</article>`;
}
function reportHtml(k, r) {
  if (!r) return ''; if (r.failed) return `<div class="report quiet">${hem(k)}<div class="in">${who(k)}<p>No report today: ${esc(r.failed)}</p></div></div>`;
  const more = k === 'market' ? `<p class="small"><b>Leading:</b> ${r.leaders.map(esc).join(', ')}. <b>Lagging:</b> ${r.laggards.map(esc).join(', ')}.</p>${r.watch ? `<p class="small">${esc(r.watch)}</p>` : ''}` : k === 'research' ? `<details><summary>All ${meeting.tests.length} tests, including the failures</summary><div>${meeting.about ? `<p class="small">Shares tested: ${esc(meeting.about)}.</p>` : ''}${meeting.tests.map((t) => `<div class="row">${test(t)}</div>`).join('')}</div></details>` : `<details><summary>${r.items.length + r.events.length} items with links</summary><div><ul>${newsList(r)}</ul>${r.dropped ? `<p class="small">${r.dropped} more were thrown away because their link could not be matched to the search.</p>` : ''}</div></details>`;
  return `<div class="report">${hem(k)}<div class="in">${who(k, k === 'market' ? `. View: ${esc(r.view)}` : '')}<p>${esc(r.report)}</p>${more}</div></div>`;
}
const askBox = () => (link_.ask ? `<h2>Ask the team</h2><label>A question about today’s meeting<textarea id="q"></textarea></label><button data-ask ${busy ? 'disabled' : ''}>${busy ? 'Thinking…' : 'Ask Sarpanch Zero'}</button>${link_.askNote ? `<p class="small" style="margin-top:8px">${esc(link_.askNote)}</p>` : ''}${answer ? `<div class="say" style="margin-top:12px">${portrait('trader', 58)}<div class="bubble answer">${esc(answer)}</div></div>` : ''}` : '');
const guideBox = () => `<h2>Guide the team</h2><p>Anything you write here is read before every meeting, until you remove it.</p><label>Your guidance<textarea id="general"></textarea></label><button data-guide>Save guidance</button>`;
const PANELS = {
  today() {
    if (live) return `<h2>The meeting is on</h2><p>${esc(live.stage)}</p><ul>${live.lines.slice(-12).map((l) => `<li><b>${PEOPLE[l.who]?.name ?? ''}</b> ${esc(l.text)}</li>`).join('')}</ul>`;
    if (!meeting) return '<h2>No meeting yet</h2><p>The team hasn’t met yet. Their first report will appear here.</p>';
    const m = meeting, old = m.date !== today();
    return `<h2>Meeting of ${date(m.date)}</h2>${old ? `<p class="warn">This is not today’s meeting. Don’t act on it.</p>` : ''}<div class="say">${portrait('trader', 74)}<div class="bubble">${esc(m.summary)}</div></div>
    ${m.plans.length ? `<h2>${m.plans.length} trade${m.plans.length === 1 ? '' : 's'} for you to decide</h2>${m.plans.map(planHtml).join('')}` : ''}
    ${m.open_trades.length ? `<h2>Trades you hold</h2><ul>${m.open_trades.map((x) => { const t = state.trades.find((y) => y.id === x.id); return `<li><b>${esc(t?.name ?? x.id)}: ${esc(x.action.replace('_', ' '))}.</b> ${esc(x.why)}</li>`; }).join('')}</ul>` : ''}
    ${m.refused.length || m.passed.length ? `<details><summary>What they turned down (${m.refused.length + m.passed.length})</summary><div><ul>${m.refused.map((x) => `<li><b>${esc(x.sym)}</b>, stopped by ${x.by === 'limits' ? 'the fixed limits' : esc(x.by)}: ${esc(x.why)}</li>`).join('')}${m.passed.map((x) => `<li><b>${esc(x.symbol)}</b>: ${esc(x.why)}</li>`).join('')}</ul></div></details>` : ''}
    <h2>The reports</h2>${['market', 'research', 'news'].map((k) => reportHtml(k, m.reports[k])).join('')}${WAITING.map((w) => `<div class="report quiet">${hem(w.id)}<div class="in"><div class="who">${portrait(w.id, 58)}<div><h3>${w.name}</h3><span class="small">${w.job}</span></div></div><p><b>Can’t report yet.</b> ${esc(w.needs)}</p></div></div>`).join('')}${askBox()}${guideBox()}`;
  },
  trades() {
    const by = (s) => state.trades.filter((t) => t.status === s), form = (t, kind) => open?.id === t.id && open.kind === kind;
    const wait = by('approved').map((t) => `<div class="row"><h3>${esc(t.name)}</h3><p>Buy ${t.qty} at ${rs(t.buy_up_to)} or less. As soon as it is bought, set a stop-loss sell at ${rs(t.stop)}.</p>${form(t, 'bought') ? `<div class="two"><label>Price you paid<input id="price" inputmode="decimal"></label><label>Shares bought<input id="qty" inputmode="numeric" value="${t.qty}"></label></div><div class="pick"><button class="yes" data-save="bought" data-id="${esc(t.id)}">Save</button><button data-close>Cancel</button></div>` : `<div class="pick"><button class="yes" data-form="bought" data-id="${esc(t.id)}">I bought it</button><button data-do="undo" data-id="${esc(t.id)}">I didn’t buy it</button></div>`}</div>`).join('');
    const held = by('open').map((t) => `<div class="row"><h3>${esc(t.name)}</h3><p>${t.qty} bought at ${rs(t.entry)} on ${date(t.opened)}. Stop ${rs(t.stop)}, target ${rs(t.target)}.</p>${form(t, 'sold') || form(t, 'stop') ? `<label>${open.kind === 'sold' ? 'Price you sold at' : 'New, higher stop'}<input id="price" inputmode="decimal"></label><div class="pick"><button class="yes" data-save="${open.kind}" data-id="${esc(t.id)}">Save</button><button data-close>Cancel</button></div>` : `<div class="pick"><button data-form="sold" data-id="${esc(t.id)}">I sold it</button><button data-form="stop" data-id="${esc(t.id)}">Raise the stop</button></div>`}</div>`).join('');
    const done = by('closed').reverse().map((t) => `<div class="row"><div class="top"><h3>${esc(t.name)}</h3>${gain(t.pnl)}</div><p class="small">${t.qty} bought at ${rs(t.entry)}, sold at ${rs(t.exit)} on ${date(t.closed)}. Charges about ${rs(t.costs)}.</p></div>`).join('');
    return `<h2>Approved, waiting for you to buy</h2>${wait || '<p>Nothing is waiting.</p>'}<h2>Open</h2>${held || '<p>No open trades.</p>'}<h2>Finished</h2>${done || '<p>No finished trades yet. The team’s record starts with your first real one.</p>'}`;
  },
  learning() {
    const r = record(state.trades), src = (id) => { const t = state.trades.find((x) => x.id === id), g = state.guidance.find((x) => x.id === id); return t ? `your ${t.name} trade` : g ? `your guidance: “${g.text}”` : id; };
    return `<h2>Lessons</h2>${state.lessons.filter((l) => !l.off).map((l) => `<div class="row"><p><b>${esc(l.id)}.</b> ${esc(l.text)}</p><p class="small">From ${l.from.map((x) => esc(src(x))).join(' and ')}. How sure: ${esc(l.sure)}. ${meeting?.used?.includes(l.id) ? '<b>It shaped the latest meeting.</b>' : ''}</p><button data-do="forget" data-id="${esc(l.id)}">Remove</button></div>`).join('') || '<p>None yet. Munim-9000 writes lessons only from your finished trades, your rejections and your guidance.</p>'}
    <h2>Your guidance</h2>${state.guidance.filter((g) => !g.off).map((g) => `<div class="row"><p><b>${esc(g.id)}.</b> ${esc(g.text)}</p><p class="small">${date(g.on)}. ${meeting?.used?.includes(g.id) ? '<b>It shaped the latest meeting.</b>' : g.learned ? 'The team has read it.' : 'The team will read it at the next meeting.'}</p><button data-do="forget" data-id="${esc(g.id)}">Remove</button></div>`).join('') || '<p>None yet.</p>'}${guideBox()}
    <h2>Record</h2>${r.closed ? `<dl class="facts">${fact('Finished', r.closed)}${fact('Made money', r.won)}${fact('Result', gain(r.pnl))}${fact('Odds they gave', `${r.average_odds_given}%`)}${fact('Really won', `${Math.round((r.won / r.closed) * 100)}%`)}</dl>${r.closed < 30 ? '<p class="small">Fewer than 30 trades says little about skill.</p>' : ''}` : '<p>Empty until you finish a real trade.</p>'}`;
  },
  rules() {
    const s = state.settings;
    return `<h2>Your account</h2><label>Money you want the team to plan with, in rupees<input id="capital" inputmode="numeric" value="${s.capital}"></label><button data-capital>Save</button><h2>Most one trade may lose</h2><div class="choices">${[[0.005, 'Half a percent'], [0.01, 'One percent'], [0.02, 'Two percent']].map(([v, t]) => `<button data-risk="${v}" aria-pressed="${s.perTrade === v}">${t}</button>`).join('')}</div><p>That is ${whole(s.capital * s.perTrade)} on a trade with strong proof, and less on weaker proof.</p>
    <h2>Limits nobody on the team can change</h2><ul><li>No trade without a test on real past prices. A failed test means no trade.</li><li>At most 20% of the account in one share, and 35% in shares that move together.</li><li>All stops together may lose at most 3%.</li><li>If the market falls 5% in a day, the plans may lose at most about 3.5% of the account.</li><li>At most 3 plans a morning and 6 open trades.</li><li>The gain at the target must be at least 1.3 times the loss at the stop, after costs.</li></ul>`;
  },
};
function draw() {
  if (!link_) return;
  $('tabs').innerHTML = [['today', 'Today'], ['trades', 'My trades'], ['learning', 'Learning'], ['rules', 'Limits']].map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${t}</button>`).join('');
  $('badge').textContent = meeting ? `SIGNAL OK. NSE CLOSING PRICES OF ${date(meeting.as_of).toUpperCase()}` : 'Real prices. Real news. No meeting yet.'; $('go').innerHTML = link_?.meet ? `<button class="big" data-meet ${live ? 'disabled' : ''}>${live ? 'The team is meeting…' : 'Hold a meeting now'}</button>` : '';
  if (state) $('panel').innerHTML = PANELS[tab]();
}
async function save(name, body) { if (busy) return false; busy = true; try { state = await link_.change((s) => act(s, name, { ...body, today: today() }), name, body); open = null; draw(); return true; } catch (e) { toast(e.message); return false; } finally { busy = false; } }
const val = (id) => $(id)?.value ?? '', planOf = (id) => meeting.plans.find((p) => p.id === id);
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; open = null; draw(); $('panel').focus({ preventScroll: true }); } else if (d.form) { open = { id: d.id, kind: d.form }; draw(); ($('note') ?? $('price'))?.focus(); } else if ('close' in d) { open = null; draw(); }
  else if (d.approve) { if (await save('approve', { plan: planOf(d.approve) })) toast('Approved. Now place it in your broker’s app.'); }
  else if (d.send === 'reject') { if (await save('reject', { plan: planOf(d.id), note: val('note') })) toast('Rejected.'); } else if (d.send === 'guide') { if (await save('guide', { note: val('note'), about: d.id })) toast('Saved. The team reads it before the next meeting.'); }
  else if ('guide' in d) { if (await save('guide', { note: val('general') })) toast('Saved. The team reads it before the next meeting.'); } else if (d.save) { if (await save(d.save, { id: d.id, price: val('price').replace(/[₹,\s]/g, ''), qty: val('qty') })) toast('Saved.'); }
  else if (d.do) save(d.do, { id: d.id }); else if ('capital' in d) { if (await save('settings', { capital: val('capital').replace(/[₹,\s]/g, '') })) toast('Saved. It counts from the next meeting.'); } else if (d.risk) save('settings', { perTrade: +d.risk });
  else if ('ask' in d) { const q = val('q').trim(); if (!q) return toast('Please write a question first'); busy = true; answer = ''; draw(); try { answer = await link_.ask(q, { meeting, state }); } catch (e) { toast(e.message); } busy = false; draw(); if ($('q')) $('q').value = q; }
  else if ('meet' in d) { try { await link_.meet(); } catch (e) { toast(e.message); } }
});
const typing = () => ['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName) && document.activeElement.value;
$('skyline').innerHTML = skyline(); $('parade').innerHTML = parade();
$('panel').innerHTML = '<p>Opening the desk…</p>';
try { link_ = await connect({ onState: (s) => { state = s; if (!typing()) draw(); }, onMeeting: (m) => { meeting = m; live = null; draw(); }, onLive: (l) => { live = l; if (tab === 'today') draw(); else draw(); }, onProblem: toast }); draw(); } catch (e) { $('panel').innerHTML = `<h2>The desk is closed</h2><p>${esc(e.message)}</p>`; }
