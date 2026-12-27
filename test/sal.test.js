import test from 'node:test';
import assert from 'node:assert/strict';
import { Casino, newState } from '../src/casino.js';
import { MAX_STEPS, Sal, readOrder } from '../src/sal.js';
import { blueprint, match, testPlan, tilt } from '../src/theory.js';
import { accepts, keeps, record } from '../src/trust.js';
import { seeded } from './helpers.js';
const rest = async () => {}, make = (seed) => new Casino(newState(), { rng: seeded(seed) });
const shift = async (c, extra = {}) => { const s = new Sal(c, { rest, ...extra }); s.start(); let n = 0; while (c.s.sal.shift) { await s.step(); assert.ok(++n < 500); } return c.s.sal.reports.at(-1); };
const money = (c) => c.s.wallet + c.s.table.seats[0].stack;

test('money adds up and the loss limit always holds', async () => {
  let venues = new Set();
  for (let g = 1; g <= 14; g++) {
    const c = make(g * 31); c.teach({ limit: [250, 500, 1000][g % 3] });
    for (let k = 0; k < 4; k++) { const had = money(c), r = await shift(c), diff = money(c) - had - r.net; assert.ok(diff === 0 || (diff > 970 && diff <= 1000), `off by ${diff}`); assert.ok(r.net >= -c.s.sal.limit - 20, `${r.net}`); if (/^We are (up|down) (\d+)/.test(r.message)) assert.equal(Number(r.message.match(/\d+/)[0]), Math.abs(r.net), r.message); assert.equal(r.net, Object.values(r.venues).reduce((a, b) => a + b)); for (const v in r.venues) if (r.venues[v]) venues.add(v); c.s = JSON.parse(JSON.stringify(c.s)); c.local.list = c.s.memories; }
    assert.equal(c.s.decisions.length, 0, 'his play is never counted as yours'); assert.equal(c.s.market.price, 100);
  }
  assert.equal(venues.size, 4, 'he uses every place');
});
test('you can take your seat back in the middle of a hand', async () => {
  const c = make(8), s = new Sal(c, { rest }); s.start(); while (c.s.phase !== 'playing') await s.step();
  await assert.rejects(() => c.play({ type: 'call' })); await assert.rejects(() => c.deal());
  s.takeOver(); assert.equal(c.s.sal.shift, null); assert.equal(c.s.table.toAct, 0); while (c.s.phase === 'playing') await c.play({ type: 'call' });
  assert.ok(c.s.decisions.length > 0); assert.equal(c.s.sal.pocket, 0);
  await c.deal(); assert.equal(c.s.phase === 'playing' || c.s.hand > 1, true); if (c.s.phase === 'playing') { const t = new Sal(c, { rest }); t.start(); while (c.s.phase === 'playing') await t.step(); assert.equal(c.s.sal.shift.hands, 1); }
});
test('orders are understood and enforced', async () => {
  assert.equal(readOrder('Play safe tonight').style, 'safe'); assert.equal(readOrder('go after Tex').target, 'tex'); assert.equal(readOrder('stay away from Fortuna').avoid, 'fortuna'); assert.equal(readOrder("don't lose more than 200").cap, 200);
  assert.equal(readOrder('go wild').style, 'wild'); assert.equal(readOrder('no crazy bluffs').style, 'safe'); assert.deepEqual(readOrder('no poker').ban, ['poker']); assert.deepEqual(readOrder('only trade crypto').ban, ['poker', 'casino']); assert.equal(readOrder('make me proud').heard, null);
  const c = make(3); c.teach({ text: 'no poker, never lose more than 100' }); const r = await shift(c); assert.equal(r.hands, 0); assert.equal(r.venues.poker, 0); assert.ok(r.net >= -100);
});
test('a model drives in its own order, sees its errors, and cannot break the rules', async () => {
  const c = make(5), saw = []; c.teach({ text: 'no gambling' });
  const script = [{ tool: 'place_bet', args: { key: 'ron', stake: 50 } }, { tool: 'trade', args: { who: 'beans', side: 'long', stake: 99999 } }, { tool: 'trade', args: { who: 'beans', side: 'long', stake: 100 } }, { tool: 'hack_the_bank' }, { tool: 'play_poker', args: { hands: 1 } }, { tool: 'close_trade', args: { who: 'beans' } }, { tool: 'leave_table', args: { message: 'Done.' } }];
  let k = 0; const r = await shift(c, { think: { step: async (x) => { saw.push(x.steps.at(-1)?.result); return { why: 'because', ...script[k++] }; } } });
  assert.match(saw[1].error, /no side bets/); assert.match(saw[2].error, /wallet only has/); assert.match(saw[4].error, /no tool called/); assert.equal(r.by, 'model'); assert.ok(r.steps.every((x) => x.by === 'model'));
  const d = make(6), loop = await shift(d, { think: { step: async () => ({ tool: 'study_boss' }) } }); assert.ok(loop.steps.length < MAX_STEPS);
  const seen = []; await shift(make(7), { think: { step: async () => { throw new Error('429'); }, move: async (x) => { seen.push(x); throw new Error('429'); } } });
  for (const x of seen) x.view.seats.forEach((s, i) => i && assert.equal(s.cards, null));
});
test('he finds a real weakness, leans on it, and goes back to balanced when it is gone', async () => {
  const c = make(9), { spotVector } = await import('../src/memory.js'), v = spotVector({ street: 1, facing: true, ratio: 0.5, pot: 160, opponents: 1, raises: 0, position: 0.5, stack: 1000, steaming: false, board: [3, 18, 33] });
  const mem = (n, hand, did) => c.store(Array.from({ length: n }, (_, i) => ({ id: `${hand + i}-x-sal-ron`, agent: 'sal', kind: 'r-ron', hand: hand + i, did, price: 0.33, shown: null, vector: v, text: 'x' })));
  await mem(20, 1, 'fold'); const s = new Sal(c, { rest }); s.start(); let r = await s.use('study_rival', { who: 'ron' }); assert.equal(r.suggestedLean, 'steal');
  await s.use('set_plan', { who: 'ron', lean: 'steal', strength: 0.8 }); assert.equal(c.s.sal.plan.leans.ron.lean, 'steal');
  await mem(8, 40, 'call'); r = await s.use('study_rival', { who: 'ron' }); assert.equal(r.changedLately, true); assert.notEqual(r.suggestedLean, 'steal');
});
test('leaning on a rival who folds too much pays, and costs something if they adapt', async () => {
  const t = await testPlan({ exploit: 'steal', strength: 0.9, fold: 0.75, bluff: null }, { hands: 4000, rest }); console.log('steal', t); assert.ok(t.gain > 0); assert.ok(t.risk < t.gain);
  const { MOVES } = await import('../src/theory.js'); assert.equal(MOVES.length, 2);
  const mix = tilt([0.6, 0.3, 0.1], { bucket: 2, facing: 0 }, 'steal', 1); assert.ok(Math.abs(mix.reduce((a, b) => a + b) - 1) < 1e-9);
  const even = await match((m) => m, (m) => m, { hands: 3000, rest }); assert.ok(Math.abs(even) < 1500); assert.ok(blueprint(9999));
});
test('deals are remembered the way each character remembers', () => {
  const s = newState(); s.hand = 10; assert.ok(['ron', 'fortuna', 'tex'].every((id) => accepts(s, id, 'sal')));
  for (const id of ['ron', 'tex']) { record(s, 'sal', id, false); assert.equal(accepts(s, id, 'sal'), false); }
  s.hand = 15; assert.equal(accepts(s, 'ron', 'sal'), true, 'Ron forgives'); assert.equal(accepts(s, 'tex', 'sal'), false, 'Tex does not');
  assert.equal(keeps(newState(), 'tex', 'sal', { left: 1 }), false); assert.equal(keeps(newState(), 'tex', 'sal', { left: 3 }), true);
});
test('you create it, teach it, and lessons change what it is able to do', async () => {
  const c = make(12); c.create({ name: '  Greasy <b>Lou</b> "x" ', hue: 2, buyin: 2000, mix: { poker: 0 } }); const { sal } = c.s; assert.equal(sal.name, 'Greasy bLoub x'); assert.throws(() => c.create({}));
  assert.equal(c.bankroll(), 2000); let r = await shift(c); assert.equal(r.venues.poker, 0); assert.ok(!JSON.stringify(c.shown()).includes('Sal '));
  c.teach({ mix: { poker: 1 } }); for (let k = 0; k < 3; k++) r = await shift(c); assert.equal(c.shown().sal.profit, c.bankroll() - 2000 - sal.borrowed);
  const i = r.moments.findIndex((m) => m.tag); assert.ok(i >= 0); c.teach({ moment: i, verdict: 'never' }); const [venue, who, side] = r.moments[i].tag.split(':'); assert.deepEqual(sal.order.never, [r.moments[i].tag]);
  if (side) { const s = new Sal(c, { rest }); s.start(); await assert.rejects(() => s.use('trade', { who, side, stake: 20 }), /never again/); s.takeOver(); } else assert.ok(venue);
  const id = sal.lessons[0].id; c.teach({ forget: id }); assert.equal(sal.order.never.length, 0); for (let k = 0; k < 12; k++) c.teach({ text: `lesson ${k}` }); assert.equal(sal.lessons.length, 8);
});
test('the House takes its commission, and only from pots that saw a flop', async () => {
  const c = make(2); let raked = 0; for (let h = 0; h < 25; h++) { const had = c.s.table.seats.reduce((n, s) => n + s.stack, 0); await c.deal(); while (c.s.phase === 'playing') await c.play({ type: 'call' }); const r = c.s.table.result, cut = Object.values(r.rake).reduce((a, b) => a + b, 0); assert.ok(cut <= 40 && (cut === 0 || c.s.table.board.length)); assert.equal(Object.values(r.net).reduce((a, b) => a + b, 0), -cut); raked += cut; assert.ok(had > 0); } assert.ok(raked > 0);
});
