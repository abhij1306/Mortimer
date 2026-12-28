// The first page: what the desk suggests now, why, what it could cost, and a way to try a trade of your own.
import { callCard } from './feed.js';
import { form } from './grave.js';
import { clock } from './dom.js';
import { hearings, lastShift } from './views.js';

const when = (t) => { const d = new Date(t), far = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000); return `${far === 0 ? 'today' : far === 1 ? 'tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'long' })} at ${clock(t)}`; };
export const title = (st) => (st.owner ? 'AI agents hunt crypto trades.<br><i>You decide.</i>' : 'AI agents hunt crypto trades.<br><i>A human decides.</i>');
export function today(st, ui) {
  const due = st.calls.filter((c) => c.answer === null && c.status === 'waiting').reverse(), next = st.next_shift && !st.status.shift ? `The agents work again ${when(st.next_shift)}` : '';
  return `<div class="today">${due.length ? due.slice(0, 2).map((c, i) => `<section><h2 class="kicker">${i ? 'And another' : 'Trade idea, waiting for ' + (st.owner ? 'you' : 'its owner')}</h2><article class="call">${callCard(c, st, { brief: true })}</article></section>`).join('') : '<section class="nothing"><h2>No trade today</h2><p>Nothing the agents found was worth the risk.</p></section>'}
  <section class="try"><h2>Test your own trade</h2>${form(st, ui)}</section>
  ${hearings(st)}${lastShift(st)}${next ? `<p class="dim">${next}.</p>` : ''}</div>`;
}
