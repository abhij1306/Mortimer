// No-limit hold'em rules. Plain data in, plain data out, so a game can be saved as JSON.
import { evaluate, handName, shuffledDeck } from './cards.js';

export const SMALL = 10, BIG = 20, BUY_IN = 1000;
export const STREETS = ['preflop', 'flop', 'turn', 'river'];

export function newTable(ids) {
  return { ids, button: ids.length - 1, seats: ids.map((id) => ({ id, stack: BUY_IN })), over: true };
}
const nextSeat = (t, i, ok) => { for (let k = 1; k <= t.seats.length; k++) { const j = (i + k) % t.seats.length; if (ok(t.seats[j])) return j; } return -1; };
export const pot = (t) => t.seats.reduce((s, x) => s + x.total, 0);
export const live = (t) => t.seats.filter((s) => !s.folded);

function pay(s, amount) { const a = Math.min(amount, s.stack); s.stack -= a; s.bet += a; s.total += a; if (s.stack === 0) s.allIn = true; return a; }

/** `out`: seats that sit this hand out. */
export function startHand(t, rng, out = []) {
  if (t.seats.some((s) => s.stack <= 0)) throw new Error('a player has no chips');
  t.button = (t.button + 1) % t.seats.length;
  t.deck = shuffledDeck(rng);
  for (const s of t.seats) Object.assign(s, { bet: 0, total: 0, folded: false, allIn: false, acted: false, raises: 0, cards: [t.deck.pop(), t.deck.pop()] });
  Object.assign(t, { board: [], street: 0, currentBet: BIG, minRaise: BIG, over: false, result: null });
  for (const i of out) Object.assign(t.seats[i], { folded: true, cards: null });
  const any = (s) => !s.folded, sb = nextSeat(t, t.button, any), bb = nextSeat(t, sb, any);
  pay(t.seats[sb], SMALL); pay(t.seats[bb], BIG);
  t.toAct = nextSeat(t, bb, needsToAct(t));
  settleIfDone(t);
  return t;
}
const needsToAct = (t) => (s) => !s.folded && !s.allIn && (!s.acted || s.bet < t.currentBet);

export function legal(t, i = t.toAct) {
  const s = t.seats[i], toCall = Math.min(t.currentBet - s.bet, s.stack), max = s.stack + s.bet;
  const canRaise = !s.acted && max > t.currentBet && t.seats.some((o, j) => j !== i && !o.folded && !o.allIn);
  return { toCall, canRaise, maxTo: max, minTo: Math.min(max, t.currentBet + t.minRaise) };
}

/** action: {type: 'fold' | 'call' | 'raise', to?} where 'call' for nothing is a check. Returns what happened. */
export function act(t, action) {
  if (t.over) throw new Error('the hand is over');
  const i = t.toAct, s = t.seats[i], l = legal(t, i), done = { seat: i, id: s.id, type: action.type, amount: 0, street: t.street };
  if (action.type === 'fold') { if (l.toCall === 0) throw new Error('no need to fold, checking is free'); s.folded = true; }
  else if (action.type === 'call') { done.amount = pay(s, l.toCall); if (!done.amount) done.type = 'check'; }
  else if (action.type === 'raise') {
    const to = Math.round(action.to);
    if (!l.canRaise || !(to >= l.minTo && to <= l.maxTo)) throw new Error('that raise is not allowed');
    const by = to - t.currentBet;
    done.amount = pay(s, to - s.bet); done.to = to; s.raises++;
    if (by >= t.minRaise) { t.minRaise = by; for (const o of t.seats) if (o !== s) o.acted = false; } // a short all-in does not reopen the betting
    t.currentBet = to;
  } else throw new Error('unknown action');
  s.acted = true; done.allIn = s.allIn;
  t.toAct = nextSeat(t, i, needsToAct(t));
  settleIfDone(t);
  return done;
}

function settleIfDone(t) {
  if (live(t).length === 1) return finish(t);
  while (t.toAct < 0) {
    if (t.street === 3) return finish(t);
    t.street++; t.currentBet = 0; t.minRaise = BIG;
    for (const s of t.seats) { s.bet = 0; s.acted = false; }
    for (let n = t.street === 1 ? 3 : 1; n; n--) t.board.push(t.deck.pop());
    if (live(t).filter((s) => !s.allIn).length > 1) t.toAct = nextSeat(t, t.button, needsToAct(t));
  }
}

function finish(t) {
  const contenders = live(t), showdown = contenders.length > 1, won = {}, refund = {};
  const scores = new Map(contenders.map((s) => [s, showdown ? evaluate([...s.cards, ...t.board]) : 0]));
  const levels = [...new Set(t.seats.map((s) => s.total).filter(Boolean))].sort((a, b) => a - b);
  let below = 0;
  for (const level of levels) {
    const inFor = t.seats.filter((s) => s.total >= level), side = (level - below) * inFor.length;
    below = level;
    if (inFor.length === 1) { refund[inFor[0].id] = (refund[inFor[0].id] ?? 0) + side; inFor[0].stack += side; continue; }
    let able = inFor.filter((s) => !s.folded);
    if (!able.length) able = contenders;
    const best = Math.max(...able.map((s) => scores.get(s))), winners = able.filter((s) => scores.get(s) === best);
    winners.sort((a, b) => (t.seats.indexOf(a) - t.button - 1 + 99 * t.seats.length) % t.seats.length - (t.seats.indexOf(b) - t.button - 1 + 99 * t.seats.length) % t.seats.length);
    const share = Math.floor(side / winners.length);
    winners.forEach((w, k) => { const a = share + (k < side - share * winners.length ? 1 : 0); w.stack += a; won[w.id] = (won[w.id] ?? 0) + a; });
  }
  t.over = true; t.toAct = -1;
  t.result = {
    showdown, won, pot: Object.values(won).reduce((a, b) => a + b, 0),
    net: Object.fromEntries(t.seats.map((s) => [s.id, (won[s.id] ?? 0) + (refund[s.id] ?? 0) - s.total])),
    hands: Object.fromEntries(showdown ? contenders.map((s) => [s.id, handName(scores.get(s))]) : []),
  };
}

/** Everything the player in seat `i` may know, and nothing else. Agents only ever receive this. */
export function viewFor(t, i) {
  const shown = (s) => t.over && t.result?.showdown && !s.folded;
  return {
    me: i, button: t.button, street: t.street ?? 0, board: [...(t.board ?? [])], over: t.over, toAct: t.over ? -1 : t.toAct,
    currentBet: t.currentBet ?? 0, pot: t.over ? t.result?.pot ?? 0 : pot(t), result: t.result ?? null,
    seats: t.seats.map((s, j) => ({
      id: s.id, stack: s.stack, bet: s.bet ?? 0, total: s.total ?? 0, folded: !!s.folded, allIn: !!s.allIn, raises: s.raises ?? 0,
      cards: s.cards && (j === i || shown(s)) ? [...s.cards] : null,
    })),
    legal: !t.over && t.toAct === i ? legal(t, i) : null,
  };
}
