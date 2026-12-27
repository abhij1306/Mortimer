import test from 'node:test';
import assert from 'node:assert/strict';
import { Casino, newState } from '../src/casino.js';
import { PLAYERS } from '../src/characters.js';
import { seeded } from './helpers.js';

const bots = {
  sensible: null,
  coward: (l) => (l.toCall ? { type: 'fold' } : { type: 'call' }),
  hopeful: () => ({ type: 'call' }),
  maniac: (l) => (l.canRaise ? { type: 'raise', to: l.maxTo } : { type: 'call' }),
};
async function session(seed, hands, bot) {
  const c = new Casino(newState(), { rng: seeded(seed) });
  const { options } = await import('../src/odds.js');
  const seen = [];
  for (let h = 0; h < hands; h++) {
    await c.deal();
    for (let n = 0; c.s.phase === 'playing'; n++) {
      assert.ok(n < 60);
      const v = c.view().table; let a;
      if (bot) a = bot(v.legal);
      else { const b = options(v, c.rng).options.reduce((x, y) => (y.ev > x.ev ? y : x)); a = { type: b.type, to: b.to }; }
      await c.play(a);
    }
    seen.push(...c.drain());
    c.s = JSON.parse(JSON.stringify(c.s)); c.local.list = c.s.memories; // must survive being saved
  }
  return { c, seen };
}

test('events sent to the browser never carry a live opponent card', async () => {
  const { seen } = await session(1, 25);
  for (const e of seen) {
    const t = e.view.table;
    t.seats.forEach((s, i) => { if (i && s.cards) assert.ok(t.over && t.result.showdown && !s.folded); });
    assert.ok(!JSON.stringify(e.view).includes('"deck"'));
    for (const h of e.view.holders) if (PLAYERS.includes(h.id) && h.shares !== null) assert.fail('secret stake leaked');
  }
});
test('the price follows decisions: sensible play beats bad play', async () => {
  const mean = async (bot) => { let t = 0; for (let k = 0; k < 6; k++) t += Math.log((await session(100 + k, 25, bot)).c.s.market.price); return Math.exp(t / 6); };
  const p = {}; for (const [k, b] of Object.entries(bots)) p[k] = await mean(b);
  console.log('average final price', p);
  assert.ok(p.sensible > 130); assert.ok(p.sensible > p.coward * 1.15); assert.ok(p.maniac < 60); assert.ok(p.hopeful < p.sensible);
});
test('regulars learn from what they saw, and only that', async () => {
  const { c } = await session(5, 40, bots.coward);
  const beliefs = c.view().beliefs;
  assert.ok(beliefs.some((b) => /scare easily/.test(b.text)), JSON.stringify(beliefs));
  const { c: d } = await session(5, 40, bots.hopeful);
  assert.ok(!d.view().beliefs.some((b) => /scare easily/.test(b.text)));
  assert.ok(new Set(PLAYERS.map((id) => d.local.all(id).length)).size > 1, 'memories differ');
});
test('a remembered coward gets raised more', async () => {
  const raises = async (sample) => {
    let n = 0;
    for (let k = 0; k < 40; k++) { const c = new Casino(newState(), { rng: seeded(k) }); if (sample) await c.loadSample(); c.drain(); await c.deal(); let g = 0; while (c.s.phase === 'playing' && g++ < 30) await c.play({ type: 'call' }); n += c.drain().filter((e) => e.type === 'action' && e.name !== 'You' && e.did === 'raise').length; }
    return n;
  };
  const [cold, warm] = [await raises(false), await raises(true)];
  console.log('raises without and with memories', cold, warm);
  assert.ok(warm > cold);
});
test('accusations pay when right and cost when wrong', async () => {
  const { c } = await session(2, 1);
  c.s.market.holders.tex.shares = -80; const p = c.s.market.price;
  c.accuse('tex'); assert.ok(c.s.market.price > p); assert.equal(c.s.wallet, 600); assert.equal(c.s.market.holders.tex.shares, 0);
  assert.throws(() => c.accuse('ron'));
  c.s.nextAccuse = 0; c.s.market.holders.ron.shares = 50; const q = c.s.market.price;
  c.accuse('ron'); assert.ok(c.s.market.price < q);
});
test('bets settle once, and cheating the bookie is refused', async () => {
  const { c } = await session(3, 1);
  c.s.offers = [{ key: 'foldPre', hands: 1, label: 'You fold', yes: 2, no: 2 }]; c.s.wallet = 500; c.s.bets = [];
  assert.throws(() => c.bet({ key: 'foldPre', side: 'yes', stake: -50 })); assert.throws(() => c.bet({ key: 'nope', side: 'yes', stake: 25 }));
  c.bet({ key: 'foldPre', side: 'yes', stake: 50 }); assert.equal(c.s.wallet, 450);
  assert.throws(() => c.bet({ key: 'foldPre', side: 'no', stake: 50 }));
  c.settleBets({ foldPre: true }); assert.equal(c.s.wallet, 550); assert.equal(c.s.bets.length, 0);
});
test('the broker finds the leak, and the night shift reports', async () => {
  const { c } = await session(4, 30, bots.coward);
  const r = c.review(); assert.equal(r.leaks[0].key, 'panic', JSON.stringify(r.leaks)); assert.ok(r.worst.length);
  c.s.seen = Date.now() - 9 * 3_600_000; await c.overnight();
  assert.ok(c.drain().some((e) => e.type === 'sal' && /Morning/.test(e.text)));
});
test('a broken memory or model never stops the game', async () => {
  const boom = async () => { throw new Error('down'); }, warn = console.warn; console.warn = () => {};
  const c = new Casino(newState(), { rng: seeded(8), memory: { save: boom, recall: boom }, think: boom });
  for (let h = 0; h < 5; h++) { await c.deal(); while (c.s.phase === 'playing') await c.play({ type: 'call' }); }
  console.warn = warn; assert.equal(c.s.stats.hands, 5);
});
