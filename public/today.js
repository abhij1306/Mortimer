// The first page: what the desk suggests now, why, what it could cost, and a way to try a trade of your own.
import { callCard } from './feed.js';
import { form } from './grave.js';
import { clock, esc, num, pct, price } from './dom.js';
import { hearings, lastShift } from './views.js';

const when = (t) => { const d = new Date(t), far = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000); return `${far === 0 ? 'today' : far === 1 ? 'tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'long' })} at ${clock(t)}`; };
export const title = (st) => (st.owner ? 'AI agents hunt crypto trades.<br><i>You decide.</i>' : 'AI agents hunt crypto trades.<br><i>A human decides.</i>');
export function today(st, ui) {
  const due = st.calls.filter((c) => c.answer === null && c.status === 'waiting').reverse(), next = st.next_shift && !st.status.shift ? `The agents work again ${when(st.next_shift)}` : '';
  return `<div class="today">${due.length ? due.slice(0, 2).map((c, i) => `<section><h2 class="kicker">${i ? 'And another' : 'Trade idea, waiting for ' + (st.owner ? 'you' : 'its owner')}</h2><article class="call">${callCard(c, st, { brief: true })}</article></section>`).join('') : '<section class="nothing"><h2>No trade today</h2><p>Nothing the agents found was worth the risk.</p></section>'}
  <section class="try"><h2>Test your own trade</h2>${form(st, ui)}</section>
  ${hearings(st)}${lastShift(st)}${st.owner && !st.status.busy ? '<div class="answer"><button class="yes" data-shift>Run the agents now</button></div>' : ''}${next ? `<p class="dim">${next}.</p>` : ''}</div>`;
}

/** The ticker. Every line on it is a real figure from the desk, the bad ones included. */
export function ticker(st) {
  const due = st.calls.filter((c) => c.answer === null && c.status === 'waiting' && c.kind !== 'option').slice(-2).reverse(), run = st.calls.filter((c) => c.status === 'open'), strong = st.strategies.filter((q) => (q.grade_now ?? q.grade) === 'strong').length, h = st.hearings?.at(-1), RULE = { bury: 'bury it', wait: 'not now', defend: 'worth a try' };
  const a = [...due.flatMap((c) => [[`${c.name}: buy up to ${price(c.buy_up_to)}`], [`${100 - c.odds}% chance it loses money`, 'down'], ...(c.evidence?.past_trades ? [[`Past trades like it ${pct(c.evidence.average_result_pct, 1)} on average`, c.evidence.average_result_pct > 0 ? 'up' : 'down']] : [])]), ...run.map((c) => [`${c.name} ${pct(c.now_pct, 1)} since the idea`, c.now_pct < 0 ? 'down' : 'up']), ...(h ? [[`${h.name}: the agents say ${RULE[h.ruling]}`]] : []), ...(st.tries ? [[`${num(st.tries, 0)} trading rules tested, ${strong} hold up today`]] : []), ...(st.past ? [[`Replayed from ${st.past.from.slice(0, 4)}: ${pct(st.past.desk_pct, 0)}`, st.past.desk_pct > 0 ? 'up' : 'down'], [`Bitcoin did ${pct(st.past.bitcoin_pct, 0)}`]] : []), ['No real orders', 'down']];
  return a.map(([t, k]) => `<b class="${k ?? ''}">${esc(t)}</b><i>***</i>`).join('');
}
