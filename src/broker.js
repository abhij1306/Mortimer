// The paper broker. Orders decided in the evening are filled at the next day's open, with slippage and Indian delivery charges.
// There is no code in this repository that can send an order to a real broker.
const paise = (x) => Math.round(x * 100) / 100;

/** Delivery charges on one order. Brokerage is a typical 0.3% capped at ₹20; the rest are the public rates checked on 28 December 2026. */
export function charges(side, value) {
  const brokerage = Math.min(20, value * 0.003), exchange = value * 0.0000307, sebi = value * 0.000001, stt = value * 0.001;
  return paise(brokerage + exchange + sebi + stt + (brokerage + exchange + sebi) * 0.18 + (side === 'buy' ? value * 0.00015 : 15.34));
}
export const SLIP = 0.0015;
export const MAX_CHASE = 0.03;

export const newBook = (capital) => ({ capital, cash: capital, positions: [], trades: [], costs: 0, curve: [] });
export const worth = (book, view) => paise(book.cash + book.positions.reduce((a, p) => a + p.qty * (view.close(p.sym) ?? p.last), 0));

function close(book, p, price, date, why) {
  const value = p.qty * price, cost = charges('sell', value); book.cash = paise(book.cash + value - cost); book.costs = paise(book.costs + cost);
  const pnl = paise((price - p.entry) * p.qty - p.cost - cost), trade = { ...p, exit: paise(price), closed: date, pnl, r: Math.round((pnl / p.risked) * 100) / 100, why };
  book.positions = book.positions.filter((x) => x !== p); book.trades.push(trade); return trade;
}

/** Plays out one market day. Order matters and is always the pessimistic one: gaps through a stop fill at the open, not at the stop. */
export function tradeDay(book, view, orders) {
  const done = { bought: [], sold: [], missed: [] };
  for (const p of [...book.positions]) {
    const bar = view.today(p.sym); if (!bar) continue;
    const leave = orders.find((o) => o.side === 'sell' && o.sym === p.sym);
    if (leave) done.sold.push(close(book, p, bar.o * (1 - SLIP), view.date, leave.reason));
    else if (bar.o <= p.stop) done.sold.push(close(book, p, bar.o * (1 - SLIP), view.date, 'Opened below the stop'));
  }
  for (const o of orders.filter((x) => x.side === 'buy')) {
    const bar = view.today(o.sym), price = bar ? bar.o * (1 + SLIP) : 0, value = o.qty * price, cost = charges('buy', value);
    const no = !bar ? 'did not trade' : bar.o <= o.stop ? 'opened below its stop' : price > o.ref * (1 + MAX_CHASE) ? 'opened too high to chase' : value + cost > book.cash ? 'not enough cash' : null;
    if (no) { done.missed.push({ sym: o.sym, why: no }); continue; }
    book.cash = paise(book.cash - value - cost); book.costs = paise(book.costs + cost);
    const p = { sym: o.sym, playbook: o.playbook, qty: o.qty, entry: paise(price), stop: o.stop, firstStop: o.stop, opened: view.date, held: 0, top: bar.o, last: bar.c, cost, risked: Math.max(1, (price - o.stop) * o.qty), reason: o.reason, vector: o.vector, setup: o.setup };
    book.positions.push(p); done.bought.push(p);
  }
  for (const p of [...book.positions]) {
    const bar = view.today(p.sym); if (!bar) continue;
    if (bar.l <= p.stop) done.sold.push(close(book, p, p.stop * (1 - SLIP), view.date, p.stop > p.entry ? 'Hit the raised stop' : 'Hit the stop'));
    else { p.held++; p.top = Math.max(p.top, bar.c); p.last = bar.c; p.lastDate = view.date; }
  }
  book.curve.push({ d: view.date, v: worth(book, view) }); return done;
}

/** A split or bonus rewrites a share's past prices. If yesterday's close no longer matches what we saw, scale the position to match. */
export function adjustForSplits(book, view) {
  const changed = [];
  for (const p of book.positions) {
    const seen = p.lastDate && view.bars(p.sym).find((b) => b.d === p.lastDate); if (!seen) continue;
    const k = seen.c / p.last; if (Math.abs(k - 1) < 0.01) continue;
    for (const f of ['entry', 'stop', 'firstStop', 'top', 'last']) p[f] = paise(p[f] * k);
    p.qty = Math.floor(p.qty / k + 1e-6); changed.push({ sym: p.sym, k });
  }
  return changed;
}
