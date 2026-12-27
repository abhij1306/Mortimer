// Deals between characters are a repeated game: you can cheat today, but you meet again tomorrow.
// Each character has its own way of handling that, taken from well-known repeated-game strategies.
export const TEMPERS = {
  ron: { name: 'tit for tat, with a soft heart', text: 'Never cheats first. If you cheat him he refuses one round, then forgives you.' },
  fortuna: { name: 'win-stay, lose-shift', text: 'Repeats whatever worked last time and flips when it did not. She calls this destiny.' },
  tex: { name: 'grim trigger', text: 'Keeps his word until the last round or until the pot gets silly. Cheat him once and he never deals with you again.' },
};
const at = (s, a, b) => s.trust[`${a}>${b}`] ?? [];
export const lastDid = (s, a, b) => at(s, a, b).at(-1);
export function record(s, a, b, kept) { const list = (s.trust[`${a}>${b}`] ??= []); list.push({ hand: s.hand, kept }); if (list.length > 12) list.shift(); }

export function accepts(s, id, other) {
  const theirs = at(s, other, id), last = theirs.at(-1), mine = lastDid(s, id, other);
  if (id === 'ron') return !last || last.kept || s.hand - last.hand > 3;
  if (id === 'tex') return theirs.every((x) => x.kept);
  return !last || !mine || last.kept === mine.kept;
}
/** `left`: rounds left in the deal, this one included. `prize`: what cheating could win right now. */
export function keeps(s, id, other, { left, prize = 0 }) {
  const last = lastDid(s, other, id), mine = lastDid(s, id, other);
  if (id === 'ron') return !last || last.kept || s.hand - last.hand > 3;
  if (id === 'tex') return left > 1 && prize < 600 && at(s, other, id).every((x) => x.kept); // with no tomorrow, nothing holds him back
  return !last || !mine || last.kept === mine.kept;
}
