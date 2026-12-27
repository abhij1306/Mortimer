// Runs the whole team, on plain rules, through many practice markets. Tells you whether the machinery works, not whether it makes money.
import { Desk, newDesk } from '../src/desk.js';
import { firstDate, practiceTape } from '../src/market/practice.js';
const markets = Number(process.env.MARKETS || 12), days = Number(process.env.DAYS || 250), out = [];
for (let seed = 1; seed <= markets; seed++) {
  const desk = new Desk({ ...newDesk(seed, firstDate()), mode: 'auto' }, practiceTape(seed, { sessions: days }));
  let worst = 0; for (let d = 0; d < days; d++) { await desk.nextDay(); worst = Math.max(worst, desk.state().fall); }
  const v = desk.shown();
  out.push({ market: seed, team: `${((v.value / v.capital - 1) * 100).toFixed(1)}%`, everyone: `${((v.index.at(-1) - 1) * 100).toFixed(1)}%`, worstFall: `${(worst * 100).toFixed(1)}%`, trades: v.done, winRate: `${Math.round((v.wins / Math.max(1, v.done)) * 100)}%`, avgR: (desk.s.book.trades.reduce((a, t) => a + t.r, 0) / Math.max(1, v.done)).toFixed(2), worstR: Math.min(0, ...desk.s.book.trades.map((t) => t.r)), costs: Math.round(v.costs), state: v.state.word });
}
console.table(out);
