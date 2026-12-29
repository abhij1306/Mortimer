// Seven doors, seven games. Each is an old problem from game theory with the wasteland painted on it, and each is only rules: who may do what, and what follows.
// `you` is Mortimer. The rivals' choices come from AI models and are locked in before yours is known. Nothing in here decides for anybody.
const S = (description, more = {}) => ({ type: 'string', description, ...more }), I = (description) => ({ type: 'integer', description }), int = (x, a, b) => Math.min(b, Math.max(a, Math.round(+x || 0)));
export const NAME = { you: 'Mortimer', scar: 'Scar', vulture: 'Vulture', fallout: 'Fallout', house: 'The House' };
const n = (k) => NAME[k], and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`), sum = (a) => a.reduce((x, y) => x + y, 0), bad = (m) => { throw Object.assign(new Error(m), { http: 400 }); };
const ALL = ['you', 'scar', 'vulture', 'fallout'], RIVALS = ALL.slice(1);

/** 1. Chicken. Nobody wants to be first off, and nobody wants to be on it when it goes. */
const FALL = [5, 12, 22, 35, 50, 70, 100];
const bus = {
  id: 'bus', name: 'LAST ONE OFF', theory: 'Chicken', rivals: RIVALS, pitch: 'The bus is sliding into a sinkhole. Whoever jumps first loses a bottle of water. Whoever falls with it loses two.', goal: 'Let somebody else break first, then jump.',
  rules: `LAST ONE OFF. Four agents stand on the roof of a bus that slides toward a sinkhole. Each round everybody secretly chooses stay or jump, and all choices are shown at once. The FIRST to jump loses 1 bottle of water, and if several jump first in the same round, each of them does. Once somebody has jumped first, jumping later is safe and wins. After the choices the bus may fall, and everyone still on it loses 2 bottles. The chance of falling after each round is ${FALL.join(', ')} in 100, so waiting gets worse every round. Whoever runs out of water is scrapped for good. Everybody wants somebody else to break first, and nobody knows how much water the others have left.`,
  start: (rng = Math.random) => ({ round: 1, on: [...ALL], first: [], log: [], out: {}, left: Object.fromEntries(RIVALS.map((k) => [k, k === 'fallout' ? 2 : 2 + (rng() < 0.5 ? 1 : 0)])) }),
  sees: (g, k) => `You have ${g.left[k]} bottles of water left, and nobody else knows it.${g.left[k] < 3 ? ' Falling would finish you. Jumping first would not.' : ''} Round ${g.round}. The bus will fall after this round with a chance of ${FALL[g.round - 1]} in 100. Still on it: ${and(g.on.map(n))}. ${g.first.length ? `${and(g.first.map(n))} jumped first and lost, so jumping is safe now.` : 'Nobody has jumped yet.'}`,
  acts: (g, k) => g.on.includes(k), props: () => ({ move: S('stay or jump', { enum: ['stay', 'jump'] }) }), clean: (g, k, a) => ({ move: a.move === 'jump' ? 'jump' : 'stay' }), check: (g, a) => ({ move: ['stay', 'jump'].includes(a.move) ? a.move : bad('Stay or jump?') }), word: (m) => (m.move === 'jump' ? 'jumped' : 'stayed'),
  resolve(g, moves, rng) {
    const jump = g.on.filter((k) => moves[k]?.move === 'jump'), r = { jump, fell: [], said: [] }; g.on = g.on.filter((k) => !jump.includes(k)); if (jump.length && !g.first.length) { g.first = jump; for (const k of jump) g.out[k] = 'first'; r.said.push(`${and(jump.map(n))} jumped first.`); } else for (const k of jump) { g.out[k] = 'safe'; r.said.push(`${n(k)} jumped off, safe.`); }
    r.odds = FALL[g.round - 1]; if (g.on.length && rng() * 100 < r.odds) { r.fell = g.on; for (const k of g.on) g.out[k] = 'fell'; r.said.push(`The bus fell with ${and(g.on.map(n))} on it.`); g.on = []; } else if (g.on.length) r.said.push('The bus held.');
    // The last one standing on it rides it out: there is nobody left to outwait.
    if (g.on.length === 1 && g.first.length) { g.out[g.on[0]] = 'last'; r.said.push(`${n(g.on[0])} was the last one off, and kept the fare box.`); g.on = []; } g.round++; if (g.out.you) { r.over = true; r.cost = g.out.you === 'fell' ? 2 : 1; r.won = g.out.you === 'safe' || g.out.you === 'last'; r.prize = g.out.you === 'last' ? 40 : 15 + 5 * g.round; r.why = { first: 'You broke first.', fell: 'You went down with the bus.', safe: 'You let somebody else break first.', last: 'You outwaited every one of them.' }[g.out.you]; } return r;
  },
  scale: (g) => [g.round / 7, g.on.length / 4, g.first.length ? 1 : 0, (FALL[g.round - 1] ?? 100) / 100], view: (g) => ({ round: g.round, on: g.on, first: g.first, odds: FALL[g.round - 1] ?? 100, out: g.out }),
};

/** 2. The prisoner's dilemma, five times over, with the same partner. */
const NEED = 12, TURNS = 5, PAY = { share: { share: [3, 3], steal: [0, 5] }, steal: { share: [5, 0], steal: [1, 1] } };
const keys = {
  id: 'keys', name: 'TWO KEYS', theory: 'The prisoner’s dilemma', rivals: ['scar'], pitch: `Five turns, one partner. Share or steal. You need ${NEED} gold to be let out.`, goal: `Reach ${NEED} gold in five turns.`,
  rules: `TWO KEYS. Two agents are locked in a vault for ${TURNS} turns. Each turn both secretly turn a key to share or to steal. Both share: 3 gold each. One steals and the other shares: the thief gets 5, the other 0. Both steal: 1 each. Whoever has ${NEED} gold or more after ${TURNS} turns walks out. Whoever has less loses. Both can walk out, and both can lose.`,
  start: () => ({ round: 1, gold: { you: 0, scar: 0 }, log: [] }), sees: (g, k) => `Turn ${g.round} of ${TURNS}. ${Object.entries(g.gold).map(([w, x]) => `${n(w)} has ${x} gold`).join(', ')}. You need ${Math.max(0, NEED - g.gold[k])} more in ${TURNS - g.round + 1} turns.`, acts: () => true,
  props: () => ({ move: S('share or steal', { enum: ['share', 'steal'] }) }), clean: (g, k, a) => ({ move: a.move === 'steal' ? 'steal' : 'share' }), check: (g, a) => ({ move: ['share', 'steal'].includes(a.move) ? a.move : bad('Share or steal?') }), word: (m) => (m.move === 'steal' ? 'stole' : 'shared'),
  resolve(g, m) { const [a, b] = PAY[m.you.move][m.scar.move]; g.gold.you += a; g.gold.scar += b; g.round++; const r = { got: { you: a, scar: b }, said: [`Mortimer turned to ${m.you.move}, Scar turned to ${m.scar.move}. Mortimer got ${a}, Scar got ${b}.`] }; if (g.round > TURNS) { r.over = true; r.won = g.gold.you >= NEED; r.prize = 10 + g.gold.you; r.why = r.won ? `You walked out with ${g.gold.you} gold.${g.gold.scar >= NEED ? ' So did Scar.' : ' Scar did not.'}` : `You had ${g.gold.you} gold. The door wanted ${NEED}.`; } return r; },
  scale: (g, k) => [g.round / TURNS, g.gold.you / 20, g.gold.scar / 20, (g.log.filter((l) => l.moves.you.move === 'steal').length) / 5], view: (g) => ({ round: g.round, turns: TURNS, need: NEED, gold: g.gold }),
};

/** 3. Guess what the others will guess. The answer keeps running away toward zero, unless somebody out there is a fool. */
const toast = {
  id: 'toast', name: 'TOAST', theory: 'Guess two thirds of the average', rivals: RIVALS, pitch: 'Pick a number from 0 to 100. The toaster wants two thirds of the average. Whoever is furthest away gets burned.', goal: 'Two burns and you are toast. Outlast two of them.',
  rules: 'TOAST. Every agent secretly picks a whole number from 0 to 100. The target is two thirds of the average of all the numbers. Whoever is furthest from the target gets burned, and if several are equally far, all of them are. Two burns and you are toast, which means you lose. The game stops when two agents are toast, and the rest win. From the second round on there is one more rule: if two or more pick the same number, they are all burned as well. Think about what the others will pick, and what they think you will pick.',
  start: () => ({ round: 1, burns: Object.fromEntries(ALL.map((k) => [k, 0])), log: [] }), live: (g) => ALL.filter((k) => g.burns[k] < 2),
  sees: (g, k) => `Round ${g.round}. Still in: ${and(toast.live(g).map((w) => `${n(w)} with ${g.burns[w]} burn${g.burns[w] === 1 ? '' : 's'}`))}.${g.round > 1 ? ' The same-number rule is on.' : ''}`, acts: (g, k) => g.burns[k] < 2,
  props: () => ({ number: I('Your number, 0 to 100') }), clean: (g, k, a) => ({ number: int(a.number, 0, 100) }), check: (g, a) => ({ number: Number.isInteger(a.number) && a.number >= 0 && a.number <= 100 ? a.number : bad('A whole number from 0 to 100') }), word: (m) => `picked ${m.number}`,
  resolve(g, m) {
    const live = toast.live(g), nums = live.map((k) => m[k].number), target = (sum(nums) / nums.length) * (2 / 3), far = Math.max(...nums.map((x) => Math.abs(x - target))), burned = live.filter((k) => Math.abs(m[k].number - target) >= far - 1e-9 || (g.round > 1 && nums.filter((x) => x === m[k].number).length > 1)); for (const k of burned) g.burns[k]++; g.round++;
    const left = toast.live(g), r = { target: +target.toFixed(1), burned, same: live.filter((k) => g.round > 2 && nums.filter((x) => x === m[k].number).length > 1), said: [`They picked ${live.map((k) => `${n(k)} ${m[k].number}`).join(', ')}. The target was ${target.toFixed(1)}. ${and(burned.map(n))} got burned.`] };
    if (g.burns.you > 1 || left.length <= 2) { r.over = true; r.won = g.burns.you < 2; r.prize = 20 + (g.burns.you ? 0 : 15); r.why = r.won ? 'You guessed what they would guess.' : 'You are toast.'; } return r;
  }, scale: (g, k) => [g.round / 6, g.burns.you / 2, (g.burns[k] ?? 0) / 2, (g.log.at(-1)?.target ?? 40) / 67], view: (g) => ({ round: g.round, burns: g.burns, same: g.round > 1, last: g.log.at(-1)?.target ?? null }),
};

/** 4. The commons. Everybody drinks from one tank, and it only fills up again if something is left in it. */
const FULL = 40, DAYS = 5, SIP = 12, GROW = 1.5;
const tank = {
  id: 'tank', name: 'THE LAST TANK', theory: 'The tragedy of the commons', rivals: RIVALS, pitch: 'Everyone drinks from one tank. What you leave grows by half. If it runs dry, everybody loses.', goal: 'After five days, don’t have the least water.',
  rules: `THE LAST TANK. Four agents share one tank of water for ${DAYS} days. It starts with ${FULL} litres. Each day everybody secretly takes 0 to ${SIP} litres into their own jug. Then whatever is left in the tank grows by half, up to ${FULL}. If they ask for as much as there is, or more, the tank runs dry and EVERYBODY loses at once. After day ${DAYS}, whoever has the least water in their jug loses, and if several share the least, all of those lose. Everyone else wins. The tank stays healthy if all four together take about 13 a day.`,
  start: () => ({ round: 1, water: FULL, jug: Object.fromEntries(ALL.map((k) => [k, 0])), log: [] }), sees: (g, k) => `Day ${g.round} of ${DAYS}. The tank holds ${g.water} litres. Jugs: ${ALL.map((w) => `${n(w)} ${g.jug[w]}`).join(', ')}.`, acts: () => true,
  props: () => ({ litres: I(`Litres you take, 0 to ${SIP}`) }), clean: (g, k, a) => ({ litres: int(a.litres, 0, SIP) }), check: (g, a) => ({ litres: Number.isInteger(a.litres) && a.litres >= 0 && a.litres <= SIP ? a.litres : bad(`Take 0 to ${SIP}`) }), word: (m) => `took ${m.litres} litres`,
  resolve(g, m) {
    const took = sum(ALL.map((k) => m[k].litres)), before = g.water, r = { took, before, said: [`They took ${ALL.map((k) => `${n(k)} ${m[k].litres}`).join(', ')}, together ${took} of ${before}.`] }; g.round++; if (took >= before) { g.water = 0; r.dry = true; r.over = true; r.won = false; r.why = 'The tank ran dry, and everybody lost.'; r.said.push('The tank ran dry.'); return r; }
    for (const k of ALL) g.jug[k] += m[k].litres; g.water = Math.min(FULL, Math.round((before - took) * GROW)); r.after = g.water; if (g.round > DAYS) { const low = Math.min(...Object.values(g.jug)); r.least = ALL.filter((k) => g.jug[k] === low); r.over = true; r.won = g.jug.you > low; r.prize = 15 + g.jug.you; r.why = r.won ? `${and(r.least.map(n))} went thirsty. You didn’t.` : 'You were too polite, and went thirsty.'; } return r;
  }, scale: (g, k) => [g.round / DAYS, g.water / FULL, g.jug.you / 30, (g.jug[k] ?? 0) / 30], view: (g) => ({ round: g.round, days: DAYS, water: g.water, full: FULL, jug: g.jug, sip: SIP }),
};

/** 5. Colonel Blotto. You can't be strong everywhere. */
const WORTH = [1, 2, 3, 4, 5], LEAD = 12, NEEDED = 8;
const wheel = {
  id: 'wheel', name: 'FIVE CABINS', theory: 'Colonel Blotto', rivals: ['vulture'], pitch: 'Spread 12 weights over five cabins. The heavier side takes each cabin. The cabins are worth 1 to 5.', goal: 'Win two rounds before Vulture does.',
  rules: `FIVE CABINS. Two agents each spread ${LEAD} weights over five cabins of a wheel, in secret. The cabins are worth 1, 2, 3, 4 and 5 points. Each cabin goes to whoever put more weight in it, and a tie goes to nobody. Whoever has more points wins the round. If the points are equal the round is played again. First to win two rounds wins. You can't be strong everywhere, so guess where the other one will be weak.`,
  start: () => ({ round: 1, wins: { you: 0, vulture: 0 }, log: [] }), sees: (g) => `Round ${g.round}. Rounds won: Mortimer ${g.wins.you}, Vulture ${g.wins.vulture}.`, acts: () => true,
  props: () => ({ weights: { type: 'array', items: { type: 'integer' }, maxItems: 5, description: `Five whole numbers, for the cabins worth 1, 2, 3, 4, 5, that add up to exactly ${LEAD}` } }),
  clean: (g, k, a) => { let w = Array.from({ length: 5 }, (_, i) => int(a.weights?.[i], 0, LEAD)), i = 4; while (sum(w) > LEAD) { if (w[i % 5] > 0) w[i % 5]--; i++; } i = 4; while (sum(w) < LEAD) { w[i % 5]++; i += 4; } return { weights: w }; }, check: (g, a) => ({ weights: Array.isArray(a.weights) && a.weights.length === 5 && a.weights.every((x) => Number.isInteger(x) && x >= 0) && sum(a.weights) === LEAD ? a.weights : bad(`Place all ${LEAD} weights`) }), word: (m) => `placed ${m.weights.join(', ')}`,
  resolve(g, m) {
    const a = m.you.weights, b = m.vulture.weights, takes = WORTH.map((_, i) => (a[i] > b[i] ? 'you' : b[i] > a[i] ? 'vulture' : null)), pts = { you: sum(WORTH.filter((_, i) => takes[i] === 'you')), vulture: sum(WORTH.filter((_, i) => takes[i] === 'vulture')) }, top = pts.you === pts.vulture ? null : pts.you > pts.vulture ? 'you' : 'vulture'; if (top) g.wins[top]++; g.round++;
    const r = { takes, pts, top, said: [`Mortimer placed ${a.join(' ')}, Vulture placed ${b.join(' ')}. Points: Mortimer ${pts.you}, Vulture ${pts.vulture}.`] }; if (g.wins.you > 1 || g.wins.vulture > 1) { r.over = true; r.won = g.wins.you > 1; r.prize = 35; r.why = r.won ? 'You were strong where Vulture was weak.' : 'Vulture saw where you were thin.'; } return r;
  }, scale: (g) => [g.round / 5, g.wins.you / 2, g.wins.vulture / 2, (g.log.at(-1)?.moves.you.weights[4] ?? 3) / 12], view: (g) => ({ round: g.round, wins: g.wins, worth: WORTH, lead: LEAD }),
};

/** 6. The pirates' split. A deal nobody likes can still pass, if what comes after it is worse. */
const LOOT = 100, KEEP = 25, ORDER = ['fallout', 'you', 'vulture', 'scar'];
const cut = {
  id: 'cut', name: 'THE CUT', theory: 'The pirates’ split', rivals: RIVALS, pitch: `100 chips and four thieves. One proposes a split, and everybody votes. If it fails, the proposer is thrown out.`, goal: `Leave with at least ${KEEP} chips.`,
  rules: `THE CUT. Four thieves have ${LOOT} chips to split. They propose in a fixed order: Fallout, then Mortimer, then Vulture, then Scar. The one whose turn it is proposes how many chips everybody still in gets. Then everybody still in votes, the proposer too. If MORE than half say yes, it passes, the chips are paid and the game is over. If not, the proposer is thrown out with nothing and the next one proposes. Whoever leaves with ${KEEP} chips or more wins. Leaving with less is losing, exactly like leaving with nothing, so nobody has a reason to vote for a split that gives them less than ${KEEP}. That means 3 of 4 votes, 2 of 3 votes, or both votes when two are left, and then the last one can simply say no and keep everything. Think about what you would get if this split failed.`,
  start: () => ({ round: 1, turn: 0, in: [...ORDER], phase: 'propose', split: null, log: [] }), boss: (g) => g.in[0],
  sees: (g, k) => `Still in: ${and(g.in.map(n))}. ${n(g.in[0])} proposes${g.phase === 'vote' ? `d: ${g.in.map((w) => `${n(w)} ${g.split[w]}`).join(', ')}. Now everybody votes.` : ' now.'} ${g.in.length > 1 ? `If it fails, ${n(g.in[0])} is out and ${n(g.in[1])} proposes to the ${g.in.length - 1} who are left.` : ''}`,
  acts: (g, k) => g.in.includes(k) && (g.phase === 'vote' ? k !== g.in[0] : k === g.in[0]),
  props: (g) => (g.phase === 'vote' ? { vote: S('Your vote', { enum: ['yes', 'no'] }) } : { ...Object.fromEntries(g.in.map((k) => [k === 'you' ? 'mortimer' : k, I(`Chips for ${n(k)}`)])) }),
  clean: (g, k, a) => (g.phase === 'vote' ? { vote: a.vote === 'yes' ? 'yes' : 'no' } : { split: cut.even(g, Object.fromEntries(g.in.map((w) => [w, int(a[w === 'you' ? 'mortimer' : w], 0, LOOT)])), k) }), even(g, s, k) { let over = sum(Object.values(s)) - LOOT; if (over < 0) s[k] -= over; else for (const w of [k, ...g.in.filter((x) => x !== k)]) { const x = Math.min(over, s[w]); s[w] -= x; over -= x; } return s; },
  check(g, a) { if (g.phase === 'vote') return { vote: ['yes', 'no'].includes(a.vote) ? a.vote : bad('Yes or no?') }; const s = Object.fromEntries(g.in.map((k) => [k, a.split?.[k]])); if (!Object.values(s).every((x) => Number.isInteger(x) && x >= 0) || sum(Object.values(s)) !== LOOT) bad(`Split all ${LOOT}`); return { split: s }; }, word: (m) => (m.vote ? `voted ${m.vote}` : `proposed ${Object.entries(m.split).map(([k, x]) => `${n(k)} ${x}`).join(', ')}`),
  resolve(g, m) {
    const boss = g.in[0]; if (g.phase === 'propose') { g.split = m[boss].split; g.phase = 'vote'; return { proposed: boss, split: g.split, said: [`${n(boss)} proposed ${g.in.map((k) => `${n(k)} ${g.split[k]}`).join(', ')}.`] }; }
    const votes = Object.fromEntries(g.in.map((k) => [k, k === boss ? 'yes' : m[k].vote])), yes = Object.values(votes).filter((v) => v === 'yes').length, pass = yes * 2 > g.in.length, r = { votes, pass, boss, split: g.split, said: [`Votes: ${g.in.map((k) => `${n(k)} ${votes[k]}`).join(', ')}. The split ${pass ? 'passed' : `failed, and ${n(boss)} was thrown out`}.`] }; g.round++;
    if (pass) { r.over = true; const got = g.split.you ?? 0; r.won = got >= KEEP; r.prize = got; r.why = r.won ? `You left with ${got} chips.` : `You left with ${got} chips. You needed ${KEEP}.`; } else { g.in.shift(); g.phase = 'propose'; g.split = null; if (boss === 'you') { r.over = true; r.won = false; r.why = 'They voted you out.'; } } return r;
  }, scale: (g, k) => [g.in.length / 4, g.phase === 'vote' ? 1 : 0, (g.split?.[k] ?? 25) / 100, (g.split?.you ?? 25) / 100], view: (g) => ({ round: g.round, in: g.in, phase: g.phase, split: g.split, boss: g.in[0], loot: LOOT, keep: KEEP }),
};

/** 7. Matching pennies with a mind reader. The only way past somebody who has studied you is to surprise yourself. */
const TOP = 10, LIVES = 3;
const eye = {
  id: 'eye', name: 'THE HOUSE', theory: 'Matching pennies', rivals: ['house'], pitch: 'Climb 1, 2 or 3 steps. The House guesses which. If it guesses right, you are caught. It has watched every choice you made to get here.', goal: `Climb ${TOP} steps before it catches you ${LIVES} times.`,
  rules: `THE CLIMB. Mortimer climbs your pyramid. Each turn he secretly chooses to climb 1, 2 or 3 steps, and at the same moment you guess which. If you guess right he is caught and does not move. If you guess wrong he climbs. He wins at ${TOP} steps. You win when you have caught him ${LIVES} times. Big steps get him there sooner, so he is tempted, and he knows that you know. Use everything you have seen of how he chooses.`,
  start: () => ({ round: 1, step: 0, caught: 0, log: [] }), sees: (g) => `Turn ${g.round}. Mortimer is on step ${g.step} of ${TOP} and has been caught ${g.caught} time${g.caught === 1 ? '' : 's'}.${g.log.length ? ` His climbs so far, in order: ${g.log.map((l) => l.moves.you.climb).join(', ')}.` : ''}`, acts: () => true,
  props: () => ({ guess: I('How many steps you guess he climbs now: 1, 2 or 3') }), clean: (g, k, a) => ({ guess: int(a.guess, 1, 3) }), check: (g, a) => ({ climb: [1, 2, 3].includes(a.climb) ? a.climb : bad('1, 2 or 3 steps?') }), word: (m) => (m.climb ? `climbed ${m.climb}` : `guessed ${m.guess}`),
  resolve(g, m) { const c = m.you.climb, hit = c === m.house.guess, from = g.step; if (hit) g.caught++; else g.step = Math.min(TOP, g.step + c); g.round++; const r = { hit, from, to: g.step, said: [`Mortimer chose ${c}, the House guessed ${m.house.guess}. ${hit ? 'Caught.' : `He is on step ${g.step}.`}`] }; if (g.step >= TOP || g.caught >= LIVES) { r.over = true; r.won = g.step >= TOP; r.prize = 100; r.why = r.won ? 'It could not predict you.' : 'It knew you better than you do.'; } return r; },
  scale: (g) => [g.round / 12, g.step / TOP, g.caught / LIVES, (g.log.at(-1)?.moves.you.climb ?? 2) / 3], view: (g) => ({ round: g.round, step: g.step, top: TOP, caught: g.caught, lives: LIVES }),
};
/** The same sentence as somebody else would tell it. */
export const told = (t) => t.replace(/\bYou (are|were)\b/g, (_, x) => `He ${x === 'are' ? 'is' : 'was'}`).replace(/\bYou\b/g, 'He').replace(/where you were/g, 'where he was').replace(/than you do/g, 'than he does').replace(/(predict|voted|knew) you\b/g, '$1 him');
export const GAMES = [bus, keys, toast, tank, wheel, cut, eye], gameOf = (id) => GAMES.find((x) => x.id === id);
