// Rough value of each option from one player's own view. Used two ways: agents choose with it, and the auditor grades you with it.
import { equity } from './cards.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const RANGE = [1, 0.5, 0.28, 0.18];

/** opts.loose[id] widens what we think someone raises with; opts.foldiness[id] scales how often they fold to a raise. */
export function options(view, rng, { loose = {}, foldiness = {}, extraTo = [], trials = 200 } = {}) {
  const me = view.seats[view.me], l = view.legal, opp = view.seats.filter((s, i) => i !== view.me && !s.folded);
  const range = (s, k = 1) => clamp(RANGE[Math.min(3, s.raises)] * (loose[s.id] ?? 1) * k, 0.08, 1);
  // Players who still owe chips may not come along: count about half of them as opponents, and half their chips in the pot.
  const owing = opp.filter((s) => !s.allIn && s.bet < view.currentBet), settled = opp.filter((s) => !owing.includes(s));
  const joining = owing.slice(0, settled.length ? Math.floor(owing.length / 2) : Math.ceil(owing.length / 2));
  const against = [...settled, ...joining], extra = joining.reduce((n, s) => n + Math.min(view.currentBet - s.bet, s.stack), 0);
  const win = equity(me.cards, view.board, against.map((s) => range(s)), rng, trials);
  const stake = me.total + l.toCall;
  const reachable = view.seats.reduce((sum, s) => sum + Math.min(s.total, stake), 0) - me.total + extra; // chips this call can win, before adding ours
  const out = [];
  if (l.toCall > 0) out.push({ type: 'fold', ev: 0 });
  const late = view.street === 3 || me.stack <= l.toCall || opp.every((s) => s.allIn);
  const potNow = reachable + me.total;
  out.push({ type: 'call', ev: win * (late || !l.toCall ? 1 : [0.82, 0.9, 0.95][view.street]) * (potNow + l.toCall) - l.toCall });
  if (l.canRaise) {
    const useful = Math.min(l.maxTo, Math.max(...opp.map((s) => s.stack + s.bet)));
    const size = (f) => clamp(Math.round((view.currentBet + f * (view.pot + l.toCall)) / 10) * 10, l.minTo, Math.max(l.minTo, useful));
    const targets = [...new Set([l.minTo, size(0.6), size(1), ...extraTo, ...(me.stack < view.pot * 3 ? [size(99)] : [])])];
    for (const to of targets) {
      const keep = late || to === l.maxTo ? 1 : [0.86, 0.92, 0.96][view.street], cost = to - me.bet, added = to - view.currentBet, x = added / Math.max(view.pot, 30);
      const gives = (s) => (view.street === 0 && !s.raises ? 0.3 + 0.35 * (x / (x + 1)) : 0.8 * (x / (x + 1)));
      const folds = opp.map((s) => (s.allIn ? 0 : clamp(gives(s) * (foldiness[s.id] ?? 1), 0.02, 0.9))), foldAll = folds.reduce((p, f) => p * f, 1);
      const callers = Math.max(1, Math.round(folds.reduce((n, f) => n + 1 - f, 0)));
      const called = equity(me.cards, view.board, [...opp].sort((a, b) => b.raises - a.raises).slice(0, callers).map((s) => range(s, clamp(0.6 / (1 + x), 0.12, 0.55))), rng, Math.round(trials * 0.6));
      out.push({ type: 'raise', to, foldAll, ev: foldAll * view.pot + (1 - foldAll) * (called * keep * (view.pot + cost + added * callers) - cost) });
    }
  }
  return { win, need: l.toCall ? l.toCall / (potNow + l.toCall) : 0, options: out };
}

/** How far a decision was from the best one, using only what the player could see. */
export function grade(view, action, rng) {
  const extraTo = action.type === 'raise' ? [action.to] : [];
  const o = options(view, rng, { extraTo, trials: 500 });
  const chosen = o.options.find((x) => x.type === action.type && (x.type !== 'raise' || x.to === action.to));
  const best = o.options.reduce((a, b) => (b.ev > a.ev ? b : a));
  const cost = action.type === 'raise' ? action.to - view.seats[view.me].bet : action.type === 'call' ? view.legal.toCall : 0;
  const regret = Math.max(0, best.ev - chosen.ev) / Math.max(view.pot, 60);
  const score = regret < 0.08 ? 1 : 1 - Math.min(2, (regret - 0.08) * 4);
  let mistake = null;
  if (score < 0.4) {
    if (action.type === 'fold') mistake = 'panic';
    else if (action.type === 'raise') mistake = best.type === 'raise' ? 'sizing' : 'overcooked';
    else if (best.type === 'fold') mistake = 'hope';
    else mistake = 'timid';
  }
  return { score, regret, mistake, best: { type: best.type, to: best.to }, win: o.win, need: o.need, weight: Math.min(1, (view.pot + cost) / 300), lost: Math.round(Math.max(0, best.ev - chosen.ev)) };
}
