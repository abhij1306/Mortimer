// One short hand of hold'em: ante, three cards, bets, the last two cards, bets, show. Every choice at the table is made by `act`.
import { ANTE, CUT } from './cast.js';
import { equity, evaluate, handName, shuffledDeck } from './cards.js';

/** Splits what everyone put in. Whoever ran out of chips can only win what they could match. */
export function payout(paid, score) {
  const won = Object.fromEntries(Object.keys(paid).map((k) => [k, 0])), rest = { ...paid };
  while (true) {
    const inn = Object.keys(rest).filter((k) => rest[k] > 0); if (!inn.length) return won; const live = inn.filter((k) => score[k] != null), level = Math.min(...(live.length ? live : inn).map((k) => rest[k])); let pot = 0;
    for (const k of inn) { const x = Math.min(level, rest[k]); rest[k] -= x; pot += x; }
    // Chips nobody left in the hand can claim go back to the ones who put them in, or to the best of the rest.
    const best = live.length ? Math.max(...live.map((k) => score[k])) : null, win = live.length ? live.filter((k) => score[k] === best) : inn; win.forEach((k, i) => { won[k] += Math.floor(pot / win.length) + (i < pot % win.length ? 1 : 0); });
  }
}
export async function playHand({ seed = 0, seats, purse, act, emit = () => {}, rng }) {
  const deck = shuffledDeck(rng), hole = Object.fromEntries(seats.map((k) => [k, [deck.pop(), deck.pop()]])), board = [], paid = Object.fromEntries(seats.map((k) => [k, 0])), out = new Set(), log = [], can = (k) => purse(k) - paid[k], pot = () => Object.values(paid).reduce((a, b) => a + b, seed), live = () => seats.filter((k) => !out.has(k));
  for (const k of seats) paid[k] = Math.min(ANTE, purse(k)); emit({ type: 'deal', seats, hole, ante: ANTE, pot: pot() });
  for (const [street, n] of [['flop', 3], ['river', 2]]) {
    for (let i = 0; i < n; i++) board.push(deck.pop()); emit({ type: 'board', street, board: [...board], pot: pot() }); if (live().filter((k) => can(k) > 0).length < 2) continue;
    const put = Object.fromEntries(seats.map((k) => [k, 0])); let high = 0, raises = 0, queue = live().filter((k) => can(k) > 0);
    while (queue.length) {
      const k = queue.shift(); if (out.has(k) || live().length < 2) continue; const owe = high - put[k], left = can(k), most = Math.min(left - owe, Math.max(...live().filter((q) => q !== k).map((q) => can(q) + put[q] - high), 0)), may = raises < 2 && most > 0;
      const a = await act(k, { street, hole: hole[k], board: [...board], pot: pot(), owe: Math.min(owe, left), may_raise: may, most, others: live().filter((q) => q !== k), log: [...log], hand: handName(evaluate([...hole[k], ...board])), strength: equity(hole[k], board, live().slice(1).map(() => 1), rng, 300) });
      let move = a.move; if (move === 'fold' && !owe) move = 'call'; if (move === 'raise' && !may) move = 'call';
      if (move === 'fold') { out.add(k); log.push({ who: k, move, says: a.says }); emit({ type: 'act', who: k, move, pot: pot(), ...words(a) }); continue; }
      const extra = move === 'raise' ? Math.max(1, Math.min(most, Math.round(a.chips) || ANTE)) : 0, pay = Math.min(left, owe + extra); paid[k] += pay; put[k] += pay; if (put[k] > high) { high = put[k]; raises++; queue = seats.slice(seats.indexOf(k) + 1).concat(seats.slice(0, seats.indexOf(k))).filter((q) => !out.has(q) && can(q) > 0); }
      const name = extra ? 'raise' : owe ? 'call' : 'check'; log.push({ who: k, move: name, chips: extra || pay, says: a.says }); emit({ type: 'act', who: k, move: name, chips: extra || pay, all_in: can(k) === 0, pot: pot(), ...words(a) });
    }
    if (live().length < 2) break;
  }
  const show = live().length > 1, score = Object.fromEntries(seats.map((k) => [k, out.has(k) ? null : show ? evaluate([...hole[k], ...board]) : 1])), got = payout(paid, score), best = Math.max(...Object.values(score).filter((x) => x != null)), top = seats.filter((k) => score[k] === best), net = {}, fee = {};
  top.forEach((k, i) => { got[k] += Math.floor(seed / top.length) + (i < seed % top.length ? 1 : 0); });
  for (const k of seats) { const gain = got[k] - paid[k]; fee[k] = gain > 0 ? Math.round(gain * CUT) : 0; net[k] = gain - fee[k]; }
  const winners = seats.filter((k) => net[k] > 0 || (got[k] > 0 && score[k] != null && got[k] >= paid[k])); emit({ type: 'showdown', show, board, hands: show ? Object.fromEntries(live().map((k) => [k, { hole: hole[k], name: handName(score[k]) }])) : {}, winners, net, pot: pot() });
  return { net, fee, show, winners, hands: show ? Object.fromEntries(live().map((k) => [k, handName(score[k])])) : {}, log, folded: [...out], board, hole };
}
const words = ({ says, thinks, lesson, obeyed }) => ({ says, thinks, lesson, obeyed });
