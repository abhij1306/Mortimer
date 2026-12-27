// Everywhere to make money except the poker table: the exchange, where the regulars' souls and a few silly made-up coins trade, and
// Fingers' board of side bets on hands you are not playing. Nothing here is real: no blockchain, no real coin, no real price.
// Every price has a cause you can find in the casino, and every market has a weakness your agent has to find and size sensibly:
// - souls follow how the regulars do at the table, slowly
// - Toasterium follows how much is being wagered, slowly
// - Tinned Beans follow how many Lobsterlings the house has printed, slowly
// - Prawnzi is pumped until somebody pulls the rug, and the longer it runs the likelier that is
// - Fingers overreacts to the last few hands
import { CAST, PLAYERS } from './characters.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const FEE = 0.01;
export const COINS = {
  toast: { name: 'Toasterium', icon: '🍞', about: 'Powers the casino. Worth more when the pots are big.' },
  beans: { name: 'Tinned Beans', icon: '🥫', about: 'Not even a coin. The only thing the house cannot print, so it rises when they print Lobsterlings.' },
  prawn: { name: 'Prawnzi', icon: '🦐', about: 'Only goes up. Until someone pulls the rug.' },
};
export const MARKETS = [...PLAYERS, ...Object.keys(COINS)];
const START = 4500; // Lobsterlings around at the start
const newCoins = () => ({ ...Object.fromEntries(Object.keys(COINS).map((id) => [id, { price: 100, history: [100] }])), supply: START, age: 0, rugs: [4, 7, 5] });
export const newFloor = () => ({ coins: newCoins(), souls: Object.fromEntries(PLAYERS.map((id) => [id, { price: 100, form: 0, history: [100] }])), rounds: [] });
const EVENTS = {
  ron: { label: 'Rhinestone Ron wins the next pot', base: 0.33, hit: (r) => r.won.includes('ron') }, fortuna: { label: 'Madame Fortuna wins the next pot', base: 0.33, hit: (r) => r.won.includes('fortuna') }, tex: { label: 'Big Tex wins the next pot', base: 0.33, hit: (r) => r.won.includes('tex') },
  showdown: { label: 'The next hand goes to a showdown', base: 0.45, hit: (r) => r.showdown }, big: { label: 'The next pot is over 300', base: 0.35, hit: (r) => r.pot > 300 },
};
const share = (rounds, hit, base, weight) => (rounds.filter(hit).length + base * weight) / (rounds.length + weight);

/** After every hand: souls move towards what the regulars have been doing at the table, with some hype on top. */
export function settleFloor(s, { result, allIn, out }, rng, note) {
  const f = s.floor;
  f.rounds.push({ hand: s.hand, won: Object.keys(result.won), net: { ...result.net }, showdown: result.showdown, pot: result.pot, allIn, out }); if (f.rounds.length > 60) f.rounds.shift();
  for (const id of PLAYERS) {
    const x = f.souls[id], before = x.history.at(-2) ?? x.price;
    x.form = x.form * 0.85 + 0.2 * clamp(result.net[id] / 250, -1.3, 1.3);
    const worth = 100 * Math.exp(x.form), drift = 0.3 * Math.log(worth / x.price) + 0.2 * clamp(Math.log(x.price / before), -0.1, 0.1) + (rng() - 0.5) * 0.03;
    x.price = clamp(Math.round(x.price * Math.exp(drift) * 100) / 100, 5, 2000); x.history.push(x.price); if (x.history.length > 60) x.history.shift();
  }
  const who = PLAYERS[Math.floor(rng() * 3)], others = PLAYERS.filter((x) => x !== who), by = (sign) => others.sort((a, b) => sign * (f.souls[b].form - f.souls[a].form))[0]; // one regular trades another's soul, each by its own bad habit
  const [on, side] = who === 'ron' ? [by(1), 1] : who === 'tex' ? [by(-1), -1] : [by(1), -1];
  if (rng() < 0.5) { f.souls[on].price = Math.round(f.souls[on].price * Math.exp(side * 0.02) * 100) / 100; note(`${CAST[who].name} ${side > 0 ? 'bought' : 'sold'} a slice of ${CAST[on].name}'s soul. ${{ ron: 'He buys whoever is winning.', tex: 'He kicks whoever is down.', fortuna: 'She bets against whoever is lucky.' }[who]}`, side > 0 ? 'buy' : 'sell'); }
}
/** Coins move after the souls. `printed`: Lobsterlings the house made this hand to bail somebody out. */
export function settleCoins(s, printed, rng, note) {
  const f = s.floor, c = f.coins ??= newCoins(), move = (id, drift) => { const x = c[id]; x.price = clamp(Math.round(x.price * Math.exp(drift) * 100) / 100, 2, 5000); x.history.push(x.price); if (x.history.length > 60) x.history.shift(); };
  c.supply += printed;
  if (printed) note(`The house printed ${printed.toLocaleString('en-US')} fresh Lobsterlings. The old ones feel lighter.`, 'news');
  move('toast', 0.3 * Math.log(worthOf(s, 'toast') / c.toast.price) + (rng() - 0.5) * 0.03);
  move('beans', 0.3 * Math.log(worthOf(s, 'beans') / c.beans.price) + (rng() - 0.5) * 0.02);
  c.age++;
  if (rng() < 0.02 + 0.03 * c.age) { c.rugs = [...c.rugs, c.age].slice(-10); move('prawn', Math.log(0.35)); note(`RUG PULL! Prawnzi ran for ${c.age} hands before somebody left through the kitchen with the money.`, 'rumour'); c.age = 0; } else {
    move('prawn', 0.05 + rng() * 0.05 - 0.12 * clamp(Math.log(c.prawn.price / 180), 0, 0.6)); if (c.age === 1) note('Tex is telling everyone about Prawnzi. It has a white paper. It is a napkin.', 'rumour'); else if (c.age === 5) note('Ron wrote a song about his Prawnzi gains. That is usually a sign.', 'rumour');
  }
}
/** The chance the rug goes next hand, judged only from how long past runs lasted. */
export function rugRisk(s) { const c = s.floor.coins, ran = c.rugs.filter((x) => x >= c.age), next = c.rugs.filter((x) => x === c.age + 1).length + 0.6; return clamp(next / (ran.length + 3), 0.05, 0.6); }
export const priceOf = (s, id) => (s.floor.souls[id] ?? s.floor.coins[id]).price;
export const historyOf = (s, id) => (s.floor.souls[id] ?? s.floor.coins[id]).history;
/** What a careful observer would say each soul is worth, from results anyone at the table could have written down. */
export function worthOf(s, id) {
  if (id === 'toast') { const pots = s.floor.rounds.map((r) => r.pot), mean = (l) => l.reduce((n, x) => n + x, 0) / l.length; return pots.length ? 100 * Math.sqrt(clamp((mean(pots.slice(-6)) + 100) / (mean([...pots, 300, 300, 300, 300]) + 100), 0.4, 2.5)) : 100; }
  if (id === 'beans') return 100 * (s.floor.coins.supply / START) ** 0.8;
  if (id === 'prawn') { const risk = rugRisk(s), { price } = s.floor.coins.prawn, up = price > 180 ? 0.03 : 0.075; return price * (1 + ((1 - risk) * up - risk * 0.65)); } // one hand ahead: keep riding, or not?
  let form = 0; for (const r of s.floor.rounds.slice(-14)) form = form * 0.85 + 0.2 * clamp(r.net[id] / 250, -1.3, 1.3); return 100 * Math.exp(form); }

/** Fingers prices the board from the last five hands, mostly. `chance` is what the longer record says. */
export function board(s) {
  const all = s.floor.rounds, long = all.slice(-60);
  return Object.entries(EVENTS).map(([key, e]) => {
    const his = clamp(0.35 * share(long, e.hit, e.base, 10) + 0.65 * share(all.slice(-5), e.hit, e.base, 2), 0.05, 0.93), chance = share(long, e.hit, e.base, 10), odds = Math.round((0.95 / his) * 100) / 100;
    return { key, label: e.label, odds, chance, edge: chance * odds - 1, seen: long.length };
  });
}
export const hits = (key, round) => EVENTS[key].hit(round);
/** Half the Kelly stake: the share of the bankroll that grows it fastest if the edge is real, halved because the edge is a guess. */
export const kelly = (chance, odds) => clamp((chance * odds - 1) / (odds - 1) / 2, 0, 0.25);
export const positionValue = (p, price) => Math.max(0, Math.round(p.stake * (p.side === 'long' ? price / p.entry : 2 - price / p.entry)));
