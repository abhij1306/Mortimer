// The workspace. It holds one copy of the desk's state, keeps it current while the crew works, and turns clicks into requests.
import { read } from './plain.js';
import { candles, line, watchCharts } from './charts.js';
import { $, clock, day, esc, post, price } from './dom.js';
import { wake } from './eye.js';
import { dead, grave } from './grave.js';
import { callCard, describe, evidence, item } from './feed.js';
import { jobOf, learn, watchHints } from './terms.js';
import { choose, fight, fresh, joint, mount, onStage, ring, said, tales, touch } from './show.js';
import { jump, roll, show, toggle } from './stage.js';
import { ticker, today, waiting } from './today.js';
import { blank, calls, fine, settings, strategies } from './views.js';

let st = null, view = 'today', source = null, seeing = null, sticky = true; const open = new Set(), ui = { rule: blank(), result: null, dig: { coin: 'SOL', hold: 30, stop: 15 }, dug: null }, bars = new Map(), eye = wake($('eye')), BLADES = ['regime', 'technical', 'options', 'news', 'positioning', 'onchain', 'risk', 'review'];
const HOME = { true: [['talk', 'Mortimer', 'Mortimer']], false: [['today', 'Tempt him', 'Tempt him'], ['watch', 'The fights', 'Fights']] }, FILES = { true: [['calls', 'Trade ideas', 'Ideas'], ['grave', 'Test a trade', 'Test'], ['strategies', 'What works', 'Rules'], ['settings', 'Settings', 'Settings']], false: [['calls', 'Trade ideas', 'Ideas'], ['strategies', 'What works', 'Rules'], ['talk', 'Every word', 'Log'], ['settings', 'Settings', 'Settings']] }, SUGGEST = [['Run the agents now', null], ['Bitcoin feels weak. Find me one trade with small risk.'], ['What could lose me the most right now?']];
let played = {}; const light = (busy) => { const k = JSON.stringify(busy); if (light.k === k) return; light.k = k; played = busy; if (st) crew(); };
const toast = (t) => { const x = $('toast'); x.textContent = t; x.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('on'), 5000); };
const attempt = async (f) => { try { return await f(); } catch (e) { toast(e.message); } };

// ---- live ----
function listen() {
  if (source || document.hidden) return; source = new EventSource('/api/live'); let lost = 0;
  source.onmessage = (e) => { lost = 0; const m = JSON.parse(e.data); if (m.closed) { source.close(); source = null; return; } if (m.status) { st.status = m.status; chrome(); } if (m.item) { put(m.item); crew(); } if (m.delta) { const x = st.items.find((q) => q.id === m.id); if (x) { x.text = (x.text ?? '') + m.delta; draw(x); } } if (m.gone) { st.items = st.items.filter((x) => x.id !== m.gone); $(`i-${m.gone}`)?.remove(); } if (m.refresh) later(); };
  source.onerror = () => { source?.close(); source = null; if (++lost < 6 && st.status.busy) setTimeout(() => load().then(listen).catch(() => {}), 3000); };
}
let soon; const later = () => { clearTimeout(soon); soon = setTimeout(() => load().catch(() => {}), 500); };
async function load() { const next = await post('view'); st = next; learn(st.strategies); render(); }
function put(x) { const i = st.items.findIndex((q) => q.id === x.id); if (i < 0) st.items.push(x); else st.items[i] = x; draw(x); if (view === 'watch') fresh(st); if (['watch', 'talk'].includes(view)) { clearTimeout(put.t); put.t = setTimeout(page, 250); } }

// ---- conversation ----
const near = () => { const s = $('scroll'); return s.scrollHeight - s.scrollTop - s.clientHeight < 140; };
function draw(x) {
  let el = $(`i-${x.id}`); const html = item(x, st, open.has(x.id)); if (!html) { el?.remove(); return; } if (x.kind === 'lead' && x.status === 'done' && !x.text && !x.steps?.length) { el?.remove(); return; }
  if (!el) { el = document.createElement('article'); el.id = `i-${x.id}`; $('feed').append(el); } el.className = `it k-${x.kind} s-${x.status ?? 'done'} ${x.tone ? `t-${x.tone}` : ''} ${x.kind === 'call' ? 'call' : ''}`; const stay = view === 'talk' && sticky;
  if (el.html !== html) { const typed = el.querySelector('input[data-why]')?.value; el.html = html; el.innerHTML = html; if (typed) el.querySelector('input[data-why]').value = typed; plots(el); } if (stay) $('scroll').scrollTop = $('scroll').scrollHeight;
}
/** Price charts arrive after the card, because the market library may need a few seconds to wake. */
async function getBars(c) { const k = `${c} ${st.as_of}`; if (!bars.has(k)) bars.set(k, post('candles', { coin: c }).catch((e) => { bars.delete(k); throw e; })); return bars.get(k); }
function plots(root) {
  for (const el of root.querySelectorAll('[data-plot]')) { const c = st.calls.find((q) => q.id === el.dataset.plot); if (!c || c.kind === 'option' || el.done) continue; el.done = true; getBars(c.coin).then((b) => { const near = [[c.stop, `Out ${price(c.stop)}`, 'stop'], [c.entry ?? c.price, `${c.entry ? 'Entry' : 'Price at the call'} ${price(c.entry ?? c.price)}`, '']], top = Math.max(...b.bars.slice(-90).map((q) => q[2])); el.innerHTML = candles(b.bars, { h: 210, levels: c.target < top * 1.25 ? [[c.target, `Target ${price(c.target)}`, 'goal'], ...near] : near, label: `${b.name}, daily candles, last 90 days${c.target < top * 1.25 ? '' : `. The target, ${price(c.target)}, is above this picture`}` }); }).catch((e) => { el.textContent = e.message; }); }
  for (const el of root.querySelectorAll('[data-candles]')) if (!el.done) { el.done = true; getBars(el.dataset.candles).then((b) => { el.innerHTML = candles(b.bars, { h: 210, label: `${b.name}, daily candles, last 90 days` }); }).catch((e) => { el.textContent = e.message; }); }
}

// ---- frame ----
const working = () => st.items.filter((x) => x.status === 'working' && (x.kind === 'run' || x.kind === 'lead'));
function crew() {
  const w = working(), by = Object.fromEntries(w.filter((x) => x.kind === 'run').map((x) => [x.who, x])), lead = w.some((x) => x.kind === 'lead');
  $('crew').innerHTML = st.crew.map((c) => { const x = by[c.id] ?? (played[c.id] ? { said: played[c.id] } : null), on = c.id === 'lead' ? lead || st.status.busy || Object.keys(played).length > 0 : !!x; return `<li class="${on ? 'on' : ''} ${c.off ? 'off' : ''}" title="${esc(c.does)}"><i class="lamp"></i><b>${esc(c.name)}</b><span>${c.off ? 'Off' : x ? 'Working' : esc(jobOf(c.id, c.job))}</span></li>`; }).join('');
  const own = Object.keys(by).filter((k) => !BLADES.includes(k)).length; eye.set({ seg: BLADES.map((k, i) => (by[k] || played[k] ? 1 : i === 7 && own ? 0.6 : 0)), open: st.status.busy || Object.keys(played).length ? 1 : 0, heat: st.status.busy || Object.keys(played).length ? 1 : 0, big: 0 });
}
/** Two copies side by side, so the second is on screen by the time the first has left. */
function led() { const el = $('led'), t = ticker(st); if (el.html === t) return; el.html = t; el.innerHTML = `<p><span>${t}</span><span>${t}</span></p>`; el.style.setProperty('--long', `${Math.max(30, el.firstChild.scrollWidth / 2 / 60)}s`); }
function chrome() {
  led();
  const due = st.calls.filter((c) => c.answer === null && c.status === 'waiting').length, tab = (k, t) => `<button data-go="${k}" class="${view === k ? 'on' : ''}" ${view === k ? 'aria-current="page"' : ''}>${t}${k === (st.owner ? 'talk' : 'calls') && due ? `<em aria-label="${due} waiting">${due}</em>` : ''}</button>`;
  $('nav').innerHTML = HOME[st.owner].map(([k, t]) => tab(k, t)).join(''); $('files').innerHTML = FILES[st.owner].map(([k, t]) => tab(k, t)).join(''); $('tabs').innerHTML = [...HOME[st.owner], ...FILES[st.owner]].map(([k, , t]) => tab(k, t)).join(''); $('desk').dataset.view = view; $('desk').classList.toggle('owner', st.owner); $('desk').classList.toggle('guest', !st.owner); $('desk').classList.toggle('busy', st.status.busy);
  $('say').innerHTML = view === 'today' ? '' : `<b>${st.owner ? 'Mortimer' : 'Every word they said'}</b><span>${st.status.shift ? 'Hunting for trades' : st.status.hearing ? `Arguing over a trade: ${esc(st.status.hearing)}` : st.status.busy ? 'Working' : st.owner ? (due ? `${due === 1 ? 'One idea waits' : `${due} ideas wait`} for you` : 'Ready') : 'Resting'}</span>`;
  $('foot').innerHTML = `${st.owner ? `<p>AI today $${st.spend.day.toFixed(2)} of $${st.settings.day_budget}</p>` : ''}${fine(st)}`; $('fine').innerHTML = fine(st);
  const box = $('ask'), was = $('words')?.value ?? '', focus = document.activeElement?.id === 'words';
  const html = st.owner ? `${!st.status.busy ? `<div class="suggest">${SUGGEST.map(([t, v], i) => `<button type="button" ${i === 0 ? 'data-shift' : `data-say="${esc(t)}"`}>${esc(t)}</button>`).join('')}</div>` : ''}<div class="box"><textarea id="words" rows="1" maxlength="4000" placeholder="${st.ready ? (st.status.busy ? 'Step in. He hears you while he works.' : 'Tell Mortimer what you want') : 'There is no Claude connector on this machine yet.'}" aria-label="Message Mortimer" ${st.ready ? '' : 'disabled'}></textarea>${st.status.busy ? '<button type="button" class="stop" data-do="stop">Stop</button>' : ''}<button class="send">Send</button></div>` : '<p class="watching"><button type="button" class="plain" data-go="watch">Watch a fight instead</button></p>';
  if (box.html !== html) { box.html = html; box.innerHTML = html; if ($('words')) { $('words').value = was; if (focus) $('words').focus(); grow(); } } crew();
}
const grow = () => { const t = $('words'); if (!t || !t.scrollHeight) return; t.style.height = 'auto'; t.style.height = `${Math.min(180, t.scrollHeight)}px`; };
function pane() {
  const el = $('side'); $('desk').classList.toggle('peek', !!seeing); $('side').inert = !seeing; if (!seeing) { el.html = ''; el.innerHTML = ''; return; } let html = '', name = '';
  if (seeing.call) { const c = st.calls.find((q) => q.id === seeing.call); if (!c) { seeing = null; return pane(); }  html = `<article class="call">${callCard(c, st, { full: true })}</article>`; } else { const x = st.items.find((q) => q.id === seeing.item), s = x?.steps?.find((q) => q.id === seeing.step); if (!s) { seeing = null; return pane(); } name = describe(s, st); if (s.data === undefined && !s.error && s.state !== 'working' && !s.asked) { s.asked = true; post('step', { item: x.id, step: s.id }).then((r) => { s.data = r.data ?? {}; }, (e) => { s.error = e.message; }).then(pane); } html = s.data === undefined && !s.error ? '<p class="think">Fetching what it saw</p>' : `<p class="mono">${esc(x.name ?? 'Mortimer')}, ${clock(x.at)}</p>${evidence(s, st)}`; }
  const full = `<button class="plain back" data-close>Close</button>${seeing.call ? '' : `<h2>${esc(name)}</h2>`}${html}`; if (el.html !== full || !el.querySelector('.back')) { el.html = full; el.innerHTML = full; plots(el); }
}
function page() { const f = { today: () => joint, watch: () => (onStage(st, ui) || (tales(st).length && !st.status.busy) ? ring : today(st, ui)), talk: () => (st.owner ? waiting(st) : ''), calls: () => calls(st), strategies: () => strategies(st, ui), settings: () => settings(st, ui), grave: () => grave(st, ui) }[view]; const el = $('page'); if (!f) { el.innerHTML = ''; el.html = ''; return; } const h = f(); if (el.html === h) return fresh(st); if (el.contains(document.activeElement) && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName) && !['strategies', 'grave', 'today', 'watch'].includes(view)) { el.stale = true; return; } el.html = h; el.innerHTML = h; plots(el); if (view === 'today') { mount(st, ui, ui.asking); ui.asking = false; light({}); } else if (h === ring) { fight(st, ui); light({}); } else if (view === 'watch') show(light); else light({}); if (view === 'talk' && sticky) $('scroll').scrollTop = $('scroll').scrollHeight; if (view === 'grave') { const old = ui.played === ui.dug; dead($('pit'), ui.dug, old); if (!old && ui.dug) el.firstChild.classList.add('fresh'); ui.played = ui.dug; } }
/** Digs up past trades. The address keeps the question, so a result can be passed on. */
async function digUp(ask) {
  const mine = (ui.asked = JSON.stringify(ask)); Object.assign(ui, { digging: true, hole: null, dug: null }); if (view !== 'grave') go('grave', true); else page(); try { const r = await post('dig', ask); if (ui.asked !== mine) return; ui.dug = { ...r, ref: ask.ref ?? null, call: ask.call ?? null }; if (!ask.ref) ui.dig.coin = r.coin; if (!ask.ref) history.replaceState(null, '', `#${r.coin}-${r.hold}-${r.stop}`); } catch (x) { if (ui.asked !== mine) return; ui.hole = x.message; } ui.digging = false; page();
}
function render() { chrome(); const ids = new Set(st.items.map((x) => `i-${x.id}`)); for (const el of [...$('feed').children]) if (!ids.has(el.id)) el.remove(); for (const x of st.items) draw(x); pane(); page(); }
/** Brings the idea that waits for an answer into view, as the first thing the owner sees. */
const land = () => { const due = view === 'talk' && document.querySelector('.due'); if (due && !st.status.busy) { sticky = false; due.scrollIntoView(); } };
function go(v, quiet) { ui.code = null; if (st.owner && v === 'today') v = 'talk'; view = v; $('desk').classList.remove('down'); seeing = null; $('desk').classList.remove('peek'); chrome(); page(); pane(); $('scroll').scrollTop = v === 'talk' && st.owner ? $('scroll').scrollHeight : 0; sticky = true; grow(); land(); document.fonts.ready.then(() => requestAnimationFrame(land)); if (v === 'grave' && !quiet && !ui.dug && !ui.digging) digUp({ ...ui.dig }); }
const see = (x) => { seeing = x; pane(); $('side').scrollTop = 0; $('desk').classList.add('peek'); };

// ---- clicks ----
const send = async (f) => { sticky = true; if (view !== 'talk') go('talk'); listen(); await attempt(f); if (!source) listen(); };
const DO = {
  approve: (id) => post('answer', { id, answer: 'approved' }), reject: (id, el) => post('answer', { id, answer: 'rejected', note: el.parentElement.querySelector('input')?.value }), undo: (id) => post('answer', { id, answer: null }),
  confirm: (id) => post('confirm', { id, yes: true }), decline: (id) => post('confirm', { id, yes: false }), forget: (id) => post('forget', { id }), fire: (id) => post('fire', { id }), stop: () => post('stop'), learn: async () => { await post('learn'); await load(); }, unlearn: async () => { await post('unlearn'); await load(); }, leave: () => post('leave'), newcode: async () => { if (!confirm('Make a new owner code? The old one stops working at once, on every device.')) return; const { code } = await post('newcode'); await post('enter', { code }); ui.code = code; page(); },
};
document.addEventListener('click', async (e) => {
  if (seeing && !e.target.closest('#side, [data-tip]')) { seeing = null; pane(); } const b = e.target.closest('button'); if (!b || b.dataset.tip) return; const d = b.dataset; if (touch(b, go)) return; if (d.every !== undefined) { ui.dug = null; return go('grave'); }
  if (d.go) return go(d.go); if (d.ghosts) return digUp({ ref: d.ghosts, call: d.of }); if (d.crewask !== undefined) { const r = ui.dug; return send(() => post('say', { text: `I am thinking of buying ${r.name} (${r.coin}), holding it up to ${r.hold} days and getting out ${r.stop}% below. The graveyard shows ${r.won_pct}% of ${r.past} similar trades made money. Put the crew on it. Should I?` })); } if (d.close !== undefined) { seeing = null; $('desk').classList.remove('peek'); return pane(); } if (d.see) { const [i, s] = d.see.split('/'); return see({ item: i, step: s }); } if (d.call) return see({ call: d.call });
  if (d.open) { open.has(d.open) ? open.delete(d.open) : open.add(d.open); const was = sticky; sticky = false; draw(st.items.find((x) => x.id === d.open)); sticky = was && !open.has(d.open); return; }
  if (d.petition !== undefined) { const { coin, hold, stop } = ui.dug, k = `${coin}-${hold}-${stop}`; b.disabled = true; try { await post('ask', { coin, hold, stop }); (ui.wanted ??= new Set()).add(k); try { localStorage.setItem('asked', JSON.stringify([...ui.wanted].slice(-60))); } catch { /* fine */ } await load(); toast(`${ui.dug.name} is on the list.`); } catch (x) { b.disabled = false; toast(x.message); } return; }
  if (d.dug) { const [coin, hold, stop] = d.dug.split('-'); ui.dig = { coin, hold: +hold, stop: +stop }; ui.words = ''; ui.notes = ui.no = null; $('scroll').scrollTop = 0; return digUp({ ...ui.dig }); }
  if (d.hearing) { go('talk'); sticky = false; return $(`i-${d.hearing}`)?.scrollIntoView(); }
  if (d.act !== undefined) { jump(+d.act); return show(light); } if (d.play !== undefined) { toggle(); return show(light); } if (d.read) { const id = st.items.find((x) => x.talk === d.read)?.id; go('talk'); sticky = false; return $(`i-${id}`)?.scrollIntoView(); }
  if (d.share) { await attempt(() => post('share', { talk: d.share, on: !!d.on })); toast(d.on ? 'Visitors can watch this now.' : 'Hidden from visitors.'); return attempt(load); }
  if (d.argue) { const c = st.calls.find((q) => q.id === d.argue), t = b.parentElement.querySelector('input').value.trim(); if (!t) { b.parentElement.querySelector('input').focus(); return toast('Write your argument first.'); } b.parentElement.querySelector('input').value = ''; return send(() => post('say', { text: `About ${c.id}, ${c.kind === 'option' ? c.name : `buying ${c.name}`}: ${t}` })); }
  if (d.shift !== undefined) return send(() => post('shift')); if (d.say) return send(() => post('say', { text: d.say }));
  if (d.add !== undefined) { ui.rule.conditions.push({ measure: 'close_vs_avg', n: 200, op: '>', value: 0 }); return page(); } if (d.drop) { ui.rule.conditions.splice(+d.drop, 1); return page(); }
  if (d.do) { b.disabled = true; await attempt(() => DO[d.do](d.id, b)); if (d.do !== 'stop') await attempt(load); b.disabled = false; }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'ask') { const t = $('words')?.value.trim(); if (!t) return; $('words').value = ''; grow(); return send(() => post('say', { text: t })); }
  if (f.id === 'tester') { Object.assign(ui, { testing: true, fault: null, result: null }); page(); try { ui.result = await post('test', { rule: ui.rule }); } catch (x) { ui.fault = x.message; } ui.testing = false; return page(); }
  if (f.id === 'machine') return said(new FormData(f).get('words').trim());
  if (f.id === 'dig') { const said = new FormData(f).get('words').trim(); ui.no = null; if (said && said !== ui.words) { const r = read(said, st.coins, ui.dig); ui.words = said; ui.notes = r.notes; if (r.no) { ui.no = r.no; ui.notes = []; document.activeElement.blur(); page(); return document.querySelector('#dig input')?.focus(); } ui.dig = { coin: r.coin, hold: r.hold, stop: r.stop }; } return digUp({ ...ui.dig }); }
  if (f.id === 'hire') { const d = new FormData(f), tools = d.getAll('tools'); return attempt(async () => { await post('hire', { name: d.get('name'), job: d.get('job'), orders: d.get('orders'), tools: tools.filter((t) => t !== 'web_search'), search: tools.includes('web_search') }); toast('Hired. Available from your next message.'); document.activeElement.blur(); await load(); }); }
  if (f.id === 'enter') return attempt(async () => { await post('enter', { code: decodeURIComponent(new FormData(f).get('code').trim().replace(/^.*#owner=/, '')) }); document.activeElement.blur(); await load(); go('settings'); });
});
document.addEventListener('change', (e) => { if (e.target.dataset.watch !== undefined) { ui.watch = e.target.value; page(); } if (e.target.dataset.pick) choose(e.target.dataset.pick, e.target.value); });
document.addEventListener('input', (e) => { const d = e.target.dataset; if (e.target.id === 'words') return grow(); if (e.target.type === 'range') { const f = st.fields[d.set]; e.target.nextElementSibling.textContent = `${f.unit === '$' ? '$' : ''}${e.target.value}${f.unit === '%' ? '%' : f.unit && f.unit !== '$' ? ` ${f.unit}` : ''}`; } if (d.dig) { ui.dig[d.dig] = d.dig === 'coin' ? e.target.value : +e.target.value; ui.notes = ui.no = null; ui.words = ''; digUp({ ...ui.dig }); } if (d.k) { const v = ['measure', 'op'].includes(d.k) ? e.target.value : +e.target.value; if (d.c !== undefined) ui.rule.conditions[+d.c][d.k] = v; else ui.rule[d.k] = v; if (d.k === 'measure') page(); } });
document.addEventListener('change', async (e) => {
  const t = e.target, d = t.dataset; if (!st?.owner) return; const save = async (f) => { try { await f(); toast('Saved'); } catch (x) { toast(x.message); } t.blur?.(); await attempt(load); };
  if (d.set) return save(() => post('setting', { key: d.set, value: t.type === 'checkbox' ? t.checked : t.value })); if (d.crew) return save(() => (d.crew === 'options' && t.checked && !st.settings.options ? post('setting', { key: 'options', value: true }) : post('crew', { id: d.crew, on: t.checked }))); if (d.orders) return save(() => post('crew', { id: d.orders, orders: t.value }));
});
document.addEventListener('keydown', (e) => { if (e.target.id === 'words' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); $('ask').requestSubmit(); } if (e.key === 'Escape' && seeing) { seeing = null; $('desk').classList.remove('peek'); pane(); } });
$('scroll').addEventListener('scroll', () => { sticky = near(); const y = $('scroll').scrollTop; if (view === 'today' && (y > 120 || y < 8)) $('desk').classList.toggle('down', y > 120); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) attempt(async () => { await load(); listen(); }); });

try { ui.wanted = new Set(JSON.parse(localStorage.getItem('asked') ?? '[]')); } catch { /* fine */ }
watchCharts(); watchHints(); roll(light);
await attempt(async () => {
  const old = (() => { try { return localStorage.getItem('owner-code'); } catch { return null; } })(), given = /^#owner=(.+)$/.exec(location.hash)?.[1] ?? old; if (given) { history.replaceState(null, '', '/'); try { await post('enter', { code: decodeURIComponent(given) }); } catch { /* an old code just means a visitor's view */ } try { localStorage.removeItem('owner-code'); } catch { /* fine */ } }
  const link = /^#([A-Za-z0-9]{1,12})-(\d{1,3})-(\d{1,2})$/.exec(location.hash); if (link) ui.dig = { coin: link[1].toUpperCase(), hold: +link[2], stop: +link[3] }; ui.asking = !!link; await load(); go('today'); listen();
});
if (!st) { $('page').innerHTML = '<section class="boot"><h2>Mortimer doesn’t answer</h2><p>His desk can’t be reached right now.</p><button class="yes" id="again">Try again</button></section>'; $('again').onclick = (e) => { e.stopPropagation(); location.reload(); }; }
void line; window.desk = { eye };
