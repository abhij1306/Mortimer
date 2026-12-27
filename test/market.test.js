import test from 'node:test';
import assert from 'node:assert/strict';
import { practiceTape } from '../src/market/practice.js';
import { fyersTape, lastFinished, readCandles } from '../src/market/fyers.js';
import { chart, rsi, sma, weather } from '../src/signals.js';
import { charges, newBook, tradeDay, adjustForSplits, worth } from '../src/broker.js';
import { Tape } from '../src/market/tape.js';

const bar = (d, o, h, l, c) => ({ d, o, h, l, c, v: 1e6 });
const tape = (bars) => new Tape({ dates: bars.map((b) => b.d), bars: { X: bars }, companies: { X: { name: 'X', sector: 'S' } }, name: 't' });
const order = { side: 'buy', sym: 'X', qty: 10, stop: 90, ref: 100, playbook: 'breakout' };

test('the practice market is repeatable and its bars make sense', () => {
  const a = practiceTape(5, { sessions: 60 }), b = practiceTape(5, { sessions: 60 }); assert.deepEqual(a.bars, b.bars); assert.notDeepEqual(a.bars, practiceTape(6, { sessions: 60 }).bars);
  for (const list of Object.values(a.bars)) for (const x of list) assert.ok(x.l > 0 && x.l <= Math.min(x.o, x.c) && x.h >= Math.max(x.o, x.c) && x.v > 0);
});
test('nobody can see tomorrow: changing the future changes nothing today', async () => {
  const t = practiceTape(3, { sessions: 80 }), cut = t.dates[250], before = JSON.stringify(weather(t.view(cut)));
  for (const list of Object.values(t.bars)) for (const b of list) if (b.d > cut) Object.assign(b, { o: 1, h: 1, l: 1, c: 1 });
  assert.equal(JSON.stringify(weather(t.view(cut))), before);
  for (const s of t.view(cut).symbols) for (const n of await t.view(cut).news(s, 300)) assert.ok(n.d <= cut);
});
test('indicators match hand-worked numbers', () => {
  assert.equal(sma([1, 2, 3, 4], 2), 3.5); assert.equal(rsi([1, 2, 3, 4], 2), 100); assert.equal(rsi([4, 3, 2, 1], 2), 0); assert.equal(rsi([1, 2, 1], 2), 50);
  assert.equal(chart(tape([bar('1', 1, 1, 1, 1)]).view('1'), 'X'), null);
});
test('charges match a hand-worked delivery trade', () => {
  // ₹1,00,000: brokerage 20, exchange 3.07, SEBI 0.10, STT 100, GST 4.17, stamp 15 on buys, depository 15.34 on sells
  assert.equal(charges('buy', 100000), 142.34); assert.equal(charges('sell', 100000), 142.68);
});
test('a gap through the stop fills at the open, not at the stop', () => {
  const t = tape([bar('1', 100, 101, 99, 100), bar('2', 100, 102, 99, 101), bar('3', 80, 82, 78, 81)]), book = newBook(10000);
  tradeDay(book, t.view('2'), [order]); assert.equal(book.positions[0].entry, 100.15);
  const { sold } = tradeDay(book, t.view('3'), []); assert.equal(sold[0].exit, 79.88); assert.ok(sold[0].r < -1.9); assert.equal(worth(book, t.view('3')), book.cash);
});
test('it does not chase, buy through a stop, or spend money it does not have', () => {
  const day = (o) => tape([bar('1', o, o + 1, o - 1, o)]).view('1');
  assert.match(tradeDay(newBook(10000), day(104), [order]).missed[0].why, /too high/); assert.match(tradeDay(newBook(10000), day(89), [order]).missed[0].why, /below its stop/); assert.match(tradeDay(newBook(500), day(100), [order]).missed[0].why, /cash/);
});
test('a share split is not mistaken for a crash', () => {
  const book = newBook(10000), t = tape([bar('1', 100, 101, 99, 100), bar('2', 100, 102, 99, 100)]); tradeDay(book, t.view('2'), [order]);
  const after = tape([bar('1', 50, 50.5, 49.5, 50), bar('2', 50, 51, 49.5, 50), bar('3', 50, 51, 49, 50)]).view('3');
  adjustForSplits(book, after); const p = book.positions[0]; assert.equal(p.qty, 20); assert.equal(p.stop, 45); assert.equal(tradeDay(book, after, []).sold.length, 0);
});
test('Fyers candles are read strictly and an unfinished day is left out', async () => {
  const at = Date.UTC(2026, 11, 24, 18, 30) / 1000; // midnight on the 25th in India
  assert.equal(readCandles({ s: 'ok', candles: [[at, 1, 3, 1, 2, 10]] }, 'X')[0].d, '2026-12-25');
  assert.throws(() => readCandles({ s: 'ok', candles: [[at, 5, 3, 1, 2, 10]] }, 'X'), /broken/); assert.throws(() => readCandles({ s: 'error', message: 'token' }, 'X'), /token/);
  const noon = Date.UTC(2026, 11, 25, 7); assert.equal(lastFinished(noon), '2026-12-24'); assert.equal(lastFinished(noon + 5 * 3600e3), '2026-12-25');
  const asked = [], get = async (u) => { asked.push(u); return { ok: true, json: async () => ({ s: 'ok', candles: [[at - 86400, 1, 3, 1, 2, 10], [at, 1, 3, 1, 2, 10]] }) }; };
  const t = await fyersTape({ INFY: { name: 'Infosys', sector: 'Software' } }, { base: 'http://gw', get, wait: 0, now: noon }); assert.deepEqual(t.dates, ['2026-12-24']); assert.match(asked[0], /symbol=NSE%3AINFY-EQ/);
});
