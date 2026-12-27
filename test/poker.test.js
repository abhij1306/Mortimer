import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, equity } from '../src/cards.js';
import { C, seeded } from './helpers.js';
import { newTable, startHand, act, legal, viewFor, BUY_IN } from '../src/table.js';
import { options, grade } from '../src/odds.js';


test('hands rank in the right order', () => {
  const order = ['As Kd 9h 7c 5s 3d 2h', 'As Ad 9h 7c 5s 3d 2h', 'As Ad 9h 9c 5s 3d 2h', 'As Ad Ah 9c 5s 3d 2h', 'As 2d 3h 4c 5s 9d Jh', '6s 2d 3h 4c 5s Kd Kh', 'As 9s 7s 5s 2s Kd Kh', '2s 2d 2h 3c 3s 9d Jh', '9s 9d 9h 3c 3s 3d Jh', '2s 2d 2h 2c 3s 9d Jh', '5s 6s 7s 8s 9s 9d 9h'].map((h) => evaluate(C(h)));
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `case ${i}`);
  assert.equal(evaluate(C('As Kd Qh Jc Ts 2d 3h')), evaluate(C('Ad Ks Qc Jh Th 4d 5h')));
});
test('known odds come out right', () => {
  assert.ok(Math.abs(equity(C('As Ad'), [], [1], seeded(1), 6000) - 0.852) < 0.02);
  assert.ok(Math.abs(equity(C('7s 2d'), [], [1], seeded(2), 6000) - 0.346) < 0.02);
});
test('3000 random hands never create or lose a chip', () => {
  const rng = seeded(7); let t = newTable(['a', 'b', 'c', 'd']);
  for (let h = 0; h < 3000; h++) {
    if (t.seats.some((s) => s.stack < 1)) t = newTable(['a', 'b', 'c', 'd']);
    const total = t.seats.reduce((n, s) => n + s.stack, 0);
    startHand(t, rng);
    for (let n = 0; !t.over; n++) {
      assert.ok(n < 200, 'betting never ends');
      const l = legal(t), r = rng();
      act(t, r < 0.2 && l.toCall ? { type: 'fold' } : r < 0.5 && l.canRaise ? { type: 'raise', to: Math.round(l.minTo + (l.maxTo - l.minTo) * rng() ** 3) } : { type: 'call' });
    }
    assert.equal(t.seats.reduce((n, s) => n + s.stack, 0), total);
    assert.equal(Object.values(t.result.net).reduce((a, b) => a + b, 0), 0);
  }
});
test('side pots pay the right people', () => {
  const t = newTable(['a', 'b', 'c']); t.seats[0].stack = 100; t.seats[1].stack = 300; t.seats[2].stack = 1000;
  startHand(t, seeded(3));
  t.seats[0].cards = C('As Ad'); t.seats[1].cards = C('Ks Kd'); t.seats[2].cards = C('7s 2d');
  t.deck = C('3c 4d 9h Jc Qh').reverse();
  while (!t.over) { const l = legal(t); act(t, l.canRaise ? { type: 'raise', to: l.maxTo } : { type: 'call' }); }
  assert.deepEqual(t.seats.map((s) => s.stack), [300, 400, 700]);
});
test('a view never holds another player\'s cards during a hand', () => {
  const rng = seeded(9), t = newTable(['a', 'b', 'c', 'd']); startHand(t, rng);
  for (let i = 0; i < 4; i++) { const v = viewFor(t, i); v.seats.forEach((s, j) => assert.equal(s.cards !== null, i === j)); assert.equal('deck' in v, false); }
  while (!t.over) act(t, legal(t).toCall ? { type: 'fold' } : { type: 'call' });
  assert.equal(viewFor(t, 0).seats.filter((s) => s.cards).length, 1, 'no showdown, no reveal');
});
test('the auditor likes good decisions and dislikes bad ones', () => {
  const t = newTable(['you', 'b']); startHand(t, seeded(4));
  const v = viewFor(t, t.toAct); v.seats[v.me].cards = C('As Ad');
  assert.equal(grade(v, { type: 'fold' }, seeded(5)).mistake, 'panic');
  assert.ok(grade(v, { type: 'raise', to: 60 }, seeded(5)).score > 0.5);
  v.seats[v.me].cards = C('7s 2d');
  assert.ok(grade(v, { type: 'raise', to: BUY_IN }, seeded(5)).score < 0);
  assert.ok(options(v, seeded(6)).options.length >= 3);
});
