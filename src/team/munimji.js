import { SYSTEM, str } from './people.js';
import { PLAYBOOKS } from '../signals.js';
const money = (x) => `₹${Math.abs(Math.round(x)).toLocaleString('en-IN')}`;

export function plainLesson(t) {
  const book = PLAYBOOKS[t.playbook]?.name ?? 'Trade', kept = t.r > -1.3;
  if (t.r >= 1) return `${book} in a ${t.setup.weather} market, held ${t.held} days, made ${t.r}R. Letting it run did the work.`;
  if (t.r >= 0) return `${book} went nowhere much in ${t.held} days. Charges of ${money(t.cost * 2)} matter on trades like this.`;
  if (t.held <= 2) return `${book} failed in ${t.held || 1} day${t.held > 1 ? 's' : ''}${t.setup.breadth < 0.45 ? ` with only ${Math.round(t.setup.breadth * 100)}% of the market healthy` : ''}. ${kept ? 'The stop did its job.' : 'It gapped past the stop, which size has to allow for.'}`;
  return `${book} faded after ${t.held} days and lost ${Math.abs(t.r)}R. ${kept ? 'Planned loss, no drama.' : 'It gapped past the stop, which size has to allow for.'}`;
}
/** One finished trade becomes one lesson and one memory. The numbers in a memory always come from the books, never from a model. */
export async function review(trade, id, ask) {
  let lesson = plainLesson(trade);
  if (ask) try {
    const r = await ask(SYSTEM.review, `Finished trade: ${JSON.stringify({ share: trade.sym, playbook: trade.playbook, why_bought: trade.reason, why_sold: trade.why, days: trade.held, result_in_R: trade.r, market_then: trade.setup })}\n(R is profit divided by the amount at risk; a stop that works costs about -1R.)\nReturn {"lesson": "one lesson the desk can use, max 180 characters"}`);
    lesson = str(r?.lesson, 200) ?? lesson;
  } catch { /* the plain lesson stands */ }
  return { id, sym: trade.sym, playbook: trade.playbook, r: trade.r, held: trade.held, date: trade.closed, lesson, vector: trade.vector };
}
