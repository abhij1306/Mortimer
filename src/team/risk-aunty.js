import { check } from '../risk.js';
import { SYSTEM, str } from './people.js';
const pct = (x) => `${Math.round(x * 100)}%`;

/** Her own judgement once the hard limits pass. It can only shrink a trade. */
export function worry({ breadth, news, past, chart, playbook }) {
  const doubts = [];
  if (news < -0.3) doubts.push([0, 'the company has just had bad news']);
  if (past.n >= 5 && past.expect < -0.25) doubts.push([0, `${past.n} trades like this gave us ${past.expect}R on average`]);
  if (breadth < 0.35) doubts.push([playbook === 'bounce' ? 0 : 0.5, `only ${pct(breadth)} of the market is above its 50-day average`]);
  if (chart.atrPct > 0.035) doubts.push([0.6, 'it jumps about like a cricket ball on a bad pitch']);
  if (chart.close / chart.sma50 > 1.25) doubts.push([0.5, 'it has already run a long way without a rest']);
  if (past.n >= 3 && past.expect < 0) doubts.push([0.7, 'the last few like this did not pay']);
  const trim = doubts.reduce((a, [t]) => a * t, 1);
  return { trim: trim < 0.25 ? 0 : trim, doubts: doubts.map((d) => d[1]) };
}
export async function askAunty(proposal, facts, limits, ask) {
  const hard = check({ ...limits, sym: proposal.sym, stop: proposal.stop, chart: facts.chart });
  if (!hard.ok) return { ok: false, say: `No. ${hard.why}.`, hard: true };
  let { trim, doubts } = worry({ ...facts, playbook: proposal.playbook }), say = null;
  if (ask && trim > 0) try {
    const r = await ask(SYSTEM.risk, `Proposal: ${JSON.stringify({ share: proposal.sym, playbook: proposal.playbook, reason: proposal.reason, price: facts.chart.close, stop: proposal.stop, loses_if_wrong: Math.round(hard.risk), costs: Math.round(hard.value) })}
What you know: ${JSON.stringify({ market_breadth: facts.breadth, news_mood: facts.news, similar_past_trades: facts.past, month: facts.chart.month, usual_daily_move: facts.chart.atrPct, strength_rank_0_to_100: facts.chart.strength, doubts_so_far: doubts })}
Return {"size": 1, 0.5 or 0, "say": "your verdict to Bunty with the main worry, max 180 characters"}`);
    if (![0, 0.5, 1].includes(r?.size)) throw new Error('no size');
    trim = Math.min(trim, r.size); say = str(r.say, 200);
  } catch { /* her own judgement stands */ }
  if (trim === 0) return { ok: false, say: say ?? `No. ${doubts[0][0].toUpperCase()}${doubts[0].slice(1)}.` };
  const sized = check({ ...limits, sym: proposal.sym, stop: proposal.stop, chart: facts.chart, trim });
  if (!sized.ok) return { ok: false, say: `No. ${sized.why}.`, hard: true };
  return { ...sized, trim, doubts, say: say ?? (trim < 1 ? `Fine, but smaller, because ${doubts.join(' and ')}.` : 'Fine. Wear something warm and keep the stop where it is.') };
}
