// What the owner does: approve, reject, guide, and record the real trades they placed themselves. Nothing here can reach a broker.
import { settle } from './plan.js';
const num = (v, what, min = 0) => { const x = Number(v); if (!Number.isFinite(x) || x <= min) throw new Error(`Please enter ${what}`); return x; }, text = (v, n = 500) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const find = (s, id, ...status) => { const t = s.trades.find((x) => x.id === id && status.includes(x.status)); if (!t) throw new Error('That trade has already changed. Please reload the page'); return t; };
export const ACTIONS = {
  approve(s, { plan, today }) { if (s.trades.some((t) => t.id === plan.id)) throw new Error('You already answered this one'); const { facts, test, news, ...p } = plan; s.trades.push({ ...p, idea: test.idea, stop0: p.stop, status: 'approved', answered: today }); },
  reject(s, { plan, note, today }) { if (s.trades.some((t) => t.id === plan.id)) throw new Error('You already answered this one'); const { facts, test, news, ...p } = plan; s.trades.push({ ...p, idea: test.idea, status: 'rejected', note: text(note), answered: today }); },
  undo(s, { id }) { const i = s.trades.findIndex((x) => x.id === id && ['approved', 'rejected'].includes(x.status) && !x.learned); if (i < 0) throw new Error('That can no longer be undone'); s.trades.splice(i, 1); },
  bought(s, { id, price, qty, today }) { const t = find(s, id, 'approved'); t.entry = num(price, 'the price you paid'); t.qty = Math.round(num(qty, 'how many shares you bought')); if (t.stop >= t.entry) throw new Error(`That price is below the stop of ₹${t.stop}, so the plan no longer holds`); t.stop0 = t.stop; t.status = 'open'; t.opened = today; },
  sold(s, { id, price, today }) { const t = find(s, id, 'open'); t.exit = num(price, 'the price you sold at'); t.closed = today; Object.assign(t, settle(t)); },
  stop(s, { id, price }) { const t = find(s, id, 'open'), p = num(price, 'the new stop'); if (p < t.stop) throw new Error('A stop can only be raised'); t.stop = p; },
  guide(s, { note, about, today }) { const n = text(note); if (!n) throw new Error('Please write your guidance first'); s.guidance.push({ id: `G${s.next++}`, text: n, about: text(about, 30) || null, on: today }); },
  forget(s, { id }) { const g = [...s.guidance, ...s.lessons].find((x) => x.id === id); if (g) g.off = true; },
  settings(s, { capital, perTrade }) { if (capital !== undefined) s.settings.capital = Math.round(num(capital, 'your account size', 4999)); if (perTrade !== undefined) { if (![0.005, 0.01, 0.02].includes(+perTrade)) throw new Error('Pick one of the three'); s.settings.perTrade = +perTrade; } },
};
/** Applies one action to a copy, so a refused action changes nothing. */
export function act(state, name, body) { if (!Object.hasOwn(ACTIONS, name)) throw new Error('Unknown action'); const s = structuredClone(state); ACTIONS[name](s, body); return s; }
/** The owner may answer or guide while a meeting runs. Only what the meeting learned is added to their latest version. */
export function mergeLearning(latest, after) {
  const s = structuredClone(latest), seen = (l) => new Set(l.filter((x) => x.learned).map((x) => x.id)), t = seen(after.trades), g = seen(after.guidance); for (const x of s.trades) if (t.has(x.id)) x.learned = true; for (const x of s.guidance) if (g.has(x.id)) x.learned = true;
  for (const l of after.lessons) { const had = s.lessons.find((x) => x.id === l.id); if (!had) s.lessons.push(l); else if (l.off) had.off = true; } s.next = Math.max(s.next, after.next); return s;
}
