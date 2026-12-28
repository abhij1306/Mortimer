// What Mortimer does besides saying no: he looks for something better, tests a rule somebody made up and tries to repair it, and lets his agents fight over a visitor's trade.
// Offers and rules are worked out by code on past prices, so they cost nothing. The fight is real agents at work, shown as it happens.
import { describe } from './feed.js';
import { esc, num, pct, post } from './dom.js';
import { poster, stage as S, tales } from './show.js';
import { ruling, sayRule } from './rule.js';
import { hint } from './terms.js';
const $ = (s, el = document) => el.querySelector(s), start = () => { const m = S.take(); S.busy(true); S.top(); return m; }, fault = (m, head, e) => { if (S.mine(m)) { S.act('fault', `<p class="huge">${head}</p><p class="under">${esc(e.message)}</p>`); S.busy(false); } };
const OWN = '<button type="button" class="no" data-idea>Make up a rule</button>', AGAIN = '<button type="button" class="plain" data-pull>Deal me a trade</button>';

// ---- something better ----
/** Five other things to do with the money, put up one at a time. Most of them are crossed out. */
export async function offer() {
  const m = start(), q = { ...S.ui.dig }, name = S.name(q.coin), el = S.act('offer', `<div class="tell"><p class="huge">Give me a second.</p><p class="under">Better terms, another coin, a later day, a loss with a floor, or nothing. I’ll try all five against ${esc(name)}.</p></div><ol class="bids">${'<li class="shut"><b>?</b></li>'.repeat(5)}</ol>`); if (!el) return;
  let r; try { [r] = await Promise.all([post('offer', q), S.wait(1500)]); } catch (e) { return fault(m, 'Nothing today.', e); } if (!S.mine(m)) return;
  const cards = [...el.querySelectorAll('.bids li')]; cards.slice(r.offers.length).forEach((c) => c.remove());
  for (const [i, o] of r.offers.entries()) {
    const p = o.proof.at(-1), more = o.proof.slice(0, -1).map((x) => `${x.big} ${x.text}.`).join(' '), c = cards[i]; c.className = ''; c.innerHTML = `<small>${esc(o.title)} ${hint(`${o.how} ${more}`)}</small><b>${esc(o.what)}</b><p><strong class="${p.good ? 'good' : ''}">${esc(p.big)}</strong> ${esc(p.text)}</p>`; S.tick(); await S.wait(1100); if (!S.mine(m)) return;
    c.className = o.ok ? 'ok' : 'nope'; c.insertAdjacentHTML('beforeend', `<em>${esc(o.ok ? 'Still standing' : o.no)}</em>`); S.tick(); await S.wait(500); if (!S.mine(m)) return;
  }
  const at = r.offers.findIndex((o) => o.id === r.pick), best = r.offers[at]; cards[at].classList.add('pick'); S.ding(); $('.tell', el).innerHTML = `<blockquote>${esc(r.said)} ${hint('Mortimer’s choice: the first idea that made money and beat Bitcoin after 2025, judged only on trades it was not chosen by. Worked out now from past prices, without AI. It can still lose. Not financial advice.')}</blockquote>`;
  el.insertAdjacentHTML('beforeend', `<div class="next">${best.call ? `<button type="button" class="yes" data-call="${esc(best.call)}">Show me the ${esc(best.what)} idea</button>` : ''}${OWN}${AGAIN}</div>`); S.busy(false);
}

// ---- your own rule ----
let mine = null; const tries = () => { try { const n = +(localStorage.getItem('tries') ?? 0) + 1; localStorage.setItem('tries', n); return n; } catch { return 1; } };
export async function rule({ rule: given, notes }) {
  const m = start(); mine = given; const guessed = notes.length ? `You didn’t say ${notes.join(' or ')}, so I picked.` : ''; if (!S.act('hear', `<p class="huge">So this is your rule.</p><blockquote>${esc(sayRule(given))}</blockquote><p class="under">${guessed} Testing it on every coin that was ever in the top 40.</p>`)) return;
  let r; try { [r] = await Promise.all([post('test', { rule: given, tries: tries() }), S.wait(3600)]); } catch (e) { return fault(m, 'I can’t test that.', e); } if (!S.mine(m)) return;
  const [word, k, line] = ruling(r); if (r.grade !== 'too few' && !(await S.count(m, 100 - r.won_pct, `of every 100 times your rule bought. It bought ${num(r.trades, 0)} times in ${r.coins} coins since 2017.`))) return; if (!(await S.slam(m, word, k))) return;
  const s = r.trial?.since, now = r.matches_now ?? [], signs = r.grade === 'too few' ? [] : [...[[pct(r.avg_net_pct, 1), `a trade, after costs. Bitcoin on the same days: ${pct(r.bitcoin_pct, 1)}`, r.avg_net_pct > 0 && r.beats_bitcoin_by_pct > 0], [pct(r.ordinary_pct, 1), 'a trade for buying any coin on the same days with your eyes shut', r.edge_pct > 0 && r.avg_net_pct > 0], ...(s?.trades ? [[pct(s.avg_net_pct, 1), `a trade since 2025${s.trades < 30 ? `, but only ${s.trades} trades` : ''}. Bitcoin: ${pct(s.bitcoin_pct, 1)}`, s.avg_net_pct > 0 && s.beats_bitcoin_by_pct > 0]] : []), [r.luck_pct >= 99.5 ? '100%' : `${num(r.luck_pct, r.luck_pct < 1 ? 1 : 0)}%`, `chance that luck alone did this${r.tries > 1 ? `, after your ${r.tries} tries` : ''}`, r.luck_pct < 5]].slice(0, r.grade === 'against' ? -1 : undefined), ...(r.grade === 'against' ? [[pct(r.worst_pct, 0), 'on the worst single trade', false]] : [])];
  S.act(`answer rules v-${k}`, `<div class="ruling"><strong>${word}</strong><blockquote>${esc(line)} ${hint(`His verdict on: ${sayRule(given)} Worked out now on past prices with costs of trading, without AI. Every rule you try makes luck more likely, so he counts your tries.`)}</blockquote></div>${signs.length ? `<ul class="signs">${signs.map(([b, t, good]) => `<li class="${good ? 'good' : ''}"><b>${b}</b><span>${esc(t)}</span></li>`).join('')}</ul>` : ''}<div class="next">${r.trades >= 5 ? `<button type="button" class="yes" data-mend>${k === 'maybe' ? 'Try to make it better' : 'Can you fix it?'}</button>` : ''}<button type="button" class="no" data-idea>Change my rule</button>${AGAIN}<p>${now.length ? `Today it would buy ${esc(now.slice(0, 5).map(S.name).join(', '))}${now.length > 5 ? ` and ${now.length - 5} more` : ''}.` : 'Today it would buy nothing.'}</p></div>`); S.busy(false);
}
const CHANGE = { btc_up: 'only when Bitcoin is above its 200-day average', btc_down: 'only when Bitcoin is below its 200-day average', own_up: 'only coins above their 200-day average', own_down: 'only coins below their 200-day average', calm: 'only calm coins', leader: 'only the strongest coins', volume: 'only on heavy trading', longer: 'hold twice as long', shorter: 'hold half as long', wider: 'a wider exit', tighter: 'a tighter exit', goal: 'sell at +40%' };
/** One change at a time, chosen on the years before 2025, then shown the years after. */
export async function mend() {
  if (!mine) return; const m = start(), el = S.act('mend', `<div class="tell"><p class="huge">Give me the wrench.</p><p class="under">One change at a time. I only look at prices before 2025, so the years after can catch me out.</p></div><div class="bench"></div>`); if (!el) return; const bench = $('.bench', el);
  let r; try { [r] = await Promise.all([post('mend', { rule: mine }), S.wait(2200)]); } catch (e) { return fault(m, 'It fell apart.', e); } if (!S.mine(m)) return; const b0 = r.yours.before, lead = b0?.trades ? b0.average_pct - b0.bitcoin_pct : null, vs = (x) => (x >= 0 ? `beat Bitcoin by ${num(x, 1)}%` : `trailed Bitcoin by ${num(-x, 1)}%`);
  for (const [i, s] of r.steps.entries()) {
    const row = document.createElement('section'); row.innerHTML = `<h3>${i ? 'Then once more' : `Your rule ${vs(lead)} a trade before 2025. ${s.tried.length} repairs, each against Bitcoin:`}</h3><ul>${s.tried.map((x) => `<li data-id="${x.id}">${esc(CHANGE[x.id])}<b></b></li>`).join('')}</ul>`; bench.append(row); const li = [...row.querySelectorAll('li')];
    for (const [j, x] of s.tried.entries()) { li[j].className = 'done'; $('b', li[j]).textContent = x.over_pct === null ? 'too few' : pct(x.over_pct, 1); S.tick(); await S.wait(150); if (!S.mine(m)) return; } row.querySelector(`[data-id="${s.id}"]`).className = 'keep'; S.ding(); await S.wait(1300); if (!S.mine(m)) return;
  }
  const y = r.yours.since, p = r.pick?.since, thin = p && !(p.trades >= 30); if (!r.pick) { $('.tell', el).innerHTML = '<p class="huge">Nothing helped.</p>'; bench.innerHTML = `<p class="under">${r.tried} repairs. None of them beat Bitcoin by more than your own rule did before 2025. ${r.yours.before?.trades >= 60 ? 'Try a different idea.' : 'It traded too seldom to repair.'}</p>`; S.honk(); }
  else { bench.innerHTML = `<h3>He tried ${r.tried} repairs and kept ${r.steps.length === 1 ? 'one' : 'two'}: ${esc(r.steps.map((s) => CHANGE[s.id]).join(', then '))}.</h3>`; $('.tell', el).innerHTML = `<p class="huge">${r.held ? 'Fixed. It held.' : 'Fixed the past.'}</p><p class="under">${r.held ? 'The repair also made money after 2025, and more than Bitcoin. That is rare. It is still no promise.' : thin ? 'Since 2025 the repaired rule has traded too seldom to say anything.' : 'It looked better on old prices. Then I showed it the years it had never seen.'}</p>`; if (r.held) S.ding(); else S.honk();
    el.insertAdjacentHTML('beforeend', `<ul class="signs">${[[y, 'Your rule'], [p, 'Repaired']].map(([x, t]) => `<li class="${x.average_pct > 0 && x.average_pct > x.bitcoin_pct ? 'good' : ''}"><b>${x.trades ? pct(x.average_pct, 1) : 'No trades'}</b><span>${t}, a trade since 2025${x.trades ? `, ${num(x.trades, 0)} trades` : ''}</span></li>`).join('')}<li><b>${p.trades ? pct(p.bitcoin_pct, 1) : 'n/a'}</b><span>Bitcoin, on the days the repaired rule bought</span></li></ul><blockquote class="small">${esc(sayRule(r.pick.rule))}</blockquote>`); }
  el.insertAdjacentHTML('beforeend', `<div class="next"><button type="button" class="yes" data-idea>Try another rule</button>${AGAIN}</div>`); S.busy(false);
}

// ---- his agents, on your trade ----
export const live = { talk: null, had: new Set(), beats: [] };
/** Asks for a real argument and opens the ring, where the lines appear as the agents say them. */
export async function brawl(go) {
  const m = start(); if (!S.act('hear', '<p class="huge">Wake them up.</p><p class="under">Three or four of his agents look into your trade with live tools. About a minute.</p>')) return; let r; try { r = await post('fight', S.ui.dig); } catch (e) { fault(m, 'Not now.', e); const t = tales()[0]; if (t && S.mine(m)) document.querySelector('.now.fault')?.insertAdjacentHTML('beforeend', `<p class="under">Here is one they had earlier.</p><div class="bills">${poster(t)}</div>`); return; } S.busy(false); if (!S.mine(m)) return;
  S.ui.watch = r.talk; live.talk = r.again ? null : r.talk; live.had.clear(); live.beats = []; document.getElementById('page').html = ''; go('watch', true);
}
/** Lines said so far, in the order they were finished, and who is at work right now. */
export function hear(st) {
  const all = st.items.filter((x) => x.talk === live.talk), head = all.find((x) => x.kind === 'hearing'), crew = (id) => st.crew.find((c) => c.id === id);
  for (const x of all) { if (live.had.has(x.id) || x.status === 'working') continue; const says = x.kind === 'lead' ? x.text : x.kind === 'run' ? x.report?.line : null; if (says) { live.had.add(x.id); live.beats.push({ who: x.kind === 'lead' ? 'lead' : x.who, says, name: x.kind === 'lead' ? 'Mortimer' : x.name, job: x.kind === 'lead' ? 'Runs the place' : crew(x.who)?.job }); } }
  return { head, beats: live.beats, show: st.shows?.[live.talk], failed: head && !st.status.busy && !st.shows?.[live.talk] && all.some((x) => x.kind === 'notice' || x.status === 'failed'), at: all.filter((x) => x.kind === 'run' && x.status === 'working').map((x) => ({ who: x.who, name: x.name, doing: x.steps?.length ? describe(x.steps.at(-1), st) : 'Listening to the question' })) };
}
