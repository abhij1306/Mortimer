// The first page: what the desk suggests now, why, what it could cost, and a way to try a trade of your own.
import { callCard } from './feed.js';
import { stage } from './stage.js';
import { esc, num, pct, price } from './dom.js';

/** Under the conversation: the ideas that still wait for the owner, so they are the last thing on screen. */
export function waiting(st) {
  const last = st.items.findLast((x) => x.talk)?.talk, shown = new Set(st.items.filter((x) => x.kind === 'call' && x.talk === last).map((x) => x.call)), due = st.calls.filter((c) => c.answer === null && c.status === 'waiting' && !shown.has(c.id)).reverse(); if (st.status.busy) return ''; if (!st.items.some((x) => x.talk)) return '<section class="boot"><h2>What should I look for?</h2><p>Name a coin, a worry or a risk you can live with. I send the right agents and come back with a trade, or tell you there is none.</p></section>';
  return `${due.slice(0, 2).map((c, i) => `<section class="due"><h2 class="kicker">${i ? 'And this one' : 'Waiting for your answer'}</h2><article class="call">${callCard(c, st, { brief: true })}</article></section>`).join('')}`;
}
/** What a visitor meets first: the agents at work. */
export const today = (st, ui) => stage(st, ui);

/** The ticker. Every line on it is a real figure from the desk, the bad ones included. */
export function ticker(st) {
  const due = st.calls.filter((c) => c.answer === null && c.status === 'waiting' && c.kind !== 'option').slice(-2).reverse(), run = st.calls.filter((c) => c.status === 'open'), strong = st.strategies.filter((q) => (q.grade_now ?? q.grade) === 'strong').length, h = st.hearings?.at(-1), RULE = { bury: 'bury it', wait: 'not now', defend: 'worth a try' };
  const p = st.pulls ?? { no: 0, nah: 0, maybe: 0 }, turned = p.no + p.nah, a = [...(turned > 4 ? [[`${num(turned, 0)} trades turned down at the door. ${num(p.maybe, 0)} got a maybe`, 'down']] : []), ...due.flatMap((c) => [[`${c.name}: buy up to ${price(c.buy_up_to)}`], [`${100 - c.odds}% chance it loses money`, 'down'], ...(c.evidence?.past_trades ? [[`Past trades like it ${pct(c.evidence.average_result_pct, 1)} on average`, c.evidence.average_result_pct > 0 ? 'up' : 'down']] : [])]), ...run.map((c) => [`${c.name} ${pct(c.now_pct, 1)} since the idea`, c.now_pct < 0 ? 'down' : 'up']), ...(h ? [[`${h.name}: the agents say ${RULE[h.ruling]}`]] : []), ...(st.tries ? [[`${num(st.tries, 0)} trading rules tested, ${strong} hold up today`]] : []), ...(st.past ? [[`Replayed from ${st.past.from.slice(0, 4)}: ${pct(st.past.desk_pct, 0)}`, st.past.desk_pct > 0 ? 'up' : 'down'], [`Bitcoin did ${pct(st.past.bitcoin_pct, 0)}`]] : []), ...(st.past?.check?.retired?.average_pct < 0 ? [[`${st.past.check.retired.rules} rules thrown out. Their trades since 2025: ${pct(st.past.check.retired.average_pct, 1)} each`, 'down']] : []), ['No real orders', 'down']];
  return a.map(([t, k]) => `<b class="${k ?? ''}">${esc(t)}</b><i>***</i>`).join('');
}
