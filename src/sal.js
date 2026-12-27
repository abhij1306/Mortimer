// Your agent. (Sal is its working name in the code; players name their own.) You are away, he is loose in the last casino on Earth with your money, and his goal is to come back with more.
// There are four ways to do that: poker at your seat, stocks (the regulars' souls), made-up coins, and side bets with Fingers.
// He chooses where the money goes, how much, and when to stop. You choose what he may touch and what he has learned.
// Between hands he works in a loop: a driver (an AI model, or plain rules when there is none) sees the goal, your orders, what has
// happened and the results of its last steps, and picks the next tool. During a hand he mixes his moves from a balanced plan
// (theory.js) and leans away from it on purpose where a rival has shown a weakness.
// A shift is plain JSON that moves one small step at a time, so you can take your seat back in the middle of a hand.
import { cardName, equity } from './cards.js';
import { CAST, PLAYERS } from './characters.js';
import { viewFor } from './table.js';
import { grade } from './odds.js';
import { EXPLOITS, blueprint, bucketOf, choose, facingOf, spotKey, testPlan, tilt } from './theory.js';
import { spotVector } from './memory.js';
import { COINS, FEE, MARKETS, board, hits, kelly, historyOf, positionValue, priceOf, rugRisk, worthOf } from './floor.js';
import { TEMPERS, accepts, lastDid, record } from './trust.js';

export const MAX_STEPS = 18, MAX_HANDS = 14, MAX_MODEL_MOVES = 4, LIMITS = [250, 500, 1000];
const STYLES = { safe: 0.4, normal: 0, wild: -0.4 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pct = (x) => `${Math.round(x * 100)}%`;
const clean = (v, n) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const short = { ron: 'Ron', fortuna: 'Fortuna', tex: 'Tex', toast: 'Toasterium', beans: 'Beans', prawn: 'Prawnzi' }, thing = (id) => (COINS[id] ? COINS[id].name : `${short[id]}'s soul`);
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
export const VENUES = ['poker', 'stocks', 'crypto', 'casino'];
const zero = () => ({ poker: 0, stocks: 0, crypto: 0, casino: 0 }), venueOf = (id) => (COINS[id] ? 'crypto' : 'stocks');
export const newSal = () => ({ name: 'Sal Commission', hue: 0, made: false, buyin: 1500, borrowed: 0, taken: 0, mix: { poker: 1, stocks: 1, crypto: 1, casino: 1 }, style: 'normal', lessons: [], lessonId: 0, history: [1500], order: null, limit: 500, auto: true, plan: { style: 'normal', leans: {}, why: 'No reads yet, so I play the balanced plan.' }, notes: [], reports: [], record: [], deal: null, shift: null, last: null, pocket: 0, totals: zero() });

const NO = { poker: 'no poker', stocks: 'no stocks', crypto: 'no crypto', casino: 'no side bets' };
/** The parts of an order that code can enforce. The AI model reads the full text as well. */
export function readOrder(text) {
  const t = ` ${text.toLowerCase()} `, who = PLAYERS.find((id) => t.includes(short[id].toLowerCase())) ?? null;
  const against = /avoid|stay away|leave .*alone|keep away|don'?t (play|mess|fight|go after)/.test(t);
  const style = /\b(safe|careful|tight|easy|slow|protect|cautious|don'?t lose)\b/.test(t) ? 'safe' : /\b(wild|crazy|aggressive|bluff|big|risky|loose|yolo)\b/.test(t) && !/(no|not|don'?t|stop|never|less) (\w+ )?(bluff|crazy|wild)/.test(t) ? 'wild' : /(no|not|don'?t|stop|never|less) (\w+ )?(bluff|crazy|wild)/.test(t) ? 'safe' : null;
  const places = { poker: 'poker|cards', stocks: 'stocks?|souls?|shares?|trad\\w*|markets?|exchange', crypto: 'crypto|coins?|toasterium|prawnzi|beans|trad\\w*|markets?|exchange', casino: 'bet|bets|betting|gambl\\w*|side bets?|bookie|fingers' };
  const only = Object.keys(places).filter((v) => new RegExp(`\\b(only|just|stick to) (\\w+ )?(${places[v]})\\b|\\b(${places[v]}) only\\b`).test(t));
  const ban = Object.keys(places).filter((v) => (only.length ? !only.includes(v) : new RegExp(`\\b(no|not|don'?t|stop|avoid|never|skip|off|away from) (\\w+ ){0,2}?(${places[v]})\\b`).test(t)));
  const cap = t.match(/(?:lose|risk|spend|stop at|limit|max\w*|than)\D{0,20}(\d{2,4})/)?.[1];
  const out = { style, target: who && !against ? who : null, avoid: who && against ? who : null, cap: cap ? clamp(Number(cap), 50, 1000) : null, ban };
  const parts = [style && { safe: 'play safe', wild: 'play wild' }[style], out.target && `go after ${short[out.target]}`, out.avoid && `keep away from ${short[out.avoid]}`, out.cap && `never lose more than ${out.cap}`, ...ban.map((v) => NO[v])].filter(Boolean);
  return { ...out, heard: parts.length ? parts.join(', ') : null };
}

/** Everything you have taught him, boiled down to what code enforces plus the words themselves for the AI model. */
export function lessonsToOrder(sal) {
  const L = sal.lessons, last = (k) => L.map((x) => x[k]).filter(Boolean).at(-1) ?? null, caps = L.map((x) => x.cap).filter(Boolean);
  const style = last('style') ?? (sal.style === 'normal' ? null : sal.style), ban = VENUES.filter((v) => !sal.mix[v] || L.some((x) => x.ban?.includes(v))), never = L.map((x) => x.never).filter(Boolean), more = L.map((x) => x.more).filter(Boolean);
  return { text: L.map((x) => x.text).join(' '), style, target: last('target'), avoid: last('avoid') ?? never.find((x) => x.startsWith('poker:'))?.slice(6) ?? null, cap: caps.length ? Math.min(...caps) : null, ban, never, more };
}

export const TOOLS = {
  play_poker: { does: 'Sit in the boss\'s seat and play the next hands with the current plan. Uses the chips on the table. Returns every result.', args: { hands: '1 to 5' } },
  trade: { does: 'Buy or short a rival\'s soul or a made-up coin with wallet money. Pays off as the price moves after later hands. 1% fee to close. You may trade on people you are also playing against.', args: { who: MARKETS.join(', '), side: 'long or short', stake: 'wallet money, 10 or more' } },
  close_trade: { does: 'Close a position.', args: { who: 'required' } },
  place_bet: { does: 'Bet with Fingers on the next hand you sit out. See the board in your situation.', args: { key: 'from the board', stake: 'wallet money, 10 or more' } },
  sit_out: { does: 'Let the rivals play without you. Settles your side bets, moves soul prices, and shows you how they play. Costs nothing.', args: { hands: '1 to 3' } },
  move_money: { does: 'Move money between the wallet (trades and bets) and the poker stack. Keep at least 200 on the table.', args: { to: 'wallet or table', amount: 'number' } },
  study_rival: { does: 'Search your memory of one rival: how often they fold to a bet compared with the break-even point, how often their shown bets were bluffs, and whether they changed lately.', args: { who: PLAYERS.join(', ') } },
  test_plan: { does: 'Try a lean against a stand-in for that rival in thousands of simplified two-player hands: what it earns if you are right, what it costs if they notice and answer back.', args: { who: 'required', lean: Object.keys(EXPLOITS).join(', '), strength: '0.1 to 1' } },
  set_plan: { does: 'Change how you play. A lean applies only against that rival. Use lean none to go back to balanced.', args: { style: Object.keys(STYLES).join(', '), who: 'optional rival', lean: 'optional', strength: 'optional 0.1 to 1', why: 'one plain sentence' } },
  review_myself: { does: 'Your own costliest mistakes at the table lately, and how each lean has paid.', args: {} },
  study_boss: { does: 'The habits of the person you work for, from the hands they played themselves.', args: {} },
  offer_deal: { does: 'Offer one rival a quiet truce for 5 hands: neither bets at the other once everyone else has folded. They can refuse, and they can cheat.', args: { who: 'required' } },
  break_deal: { does: 'Cheat on the current truce. It is remembered.', args: {} },
  write_note: { does: 'Leave yourself a note for the next shift.', args: { text: 'max 160 chars' } },
  leave_table: { does: 'End the shift and report. Close your trades first to the boss.', args: { message: 'max 260 chars, in character: what happened, what you changed, one useful tip', next: 'what you will try next time, max 120 chars' } },
};

export class Sal {
  constructor(casino, { think, rest } = {}) { Object.assign(this, { c: casino, s: casino.s, me: casino.s.sal, think, rest }); }
  get shift() { return this.me.shift; }
  start({ away = false } = {}) {
    const { s, me } = this;
    if (me.shift) return;
    me.shift = { at: this.c.now(), away, by: this.think?.step ? 'model' : 'rules', steps: [], hands: 0, watched: 0, toPlay: s.phase === 'playing' ? 1 : 0, sit: 0, net: 0, venues: zero(), fees: 0, positions: [], bets: [], against: {}, moments: [], modelMoves: 0, stumbles: 0, changes: [], from: s.hand };
    if (s.current) s.current.byYou = s.current.byYou || s.current.log.length > 0;
    this.c.emit('salIn', { text: away ? 'Sal has taken your seat while you are out.' : 'Sal slides into your seat. It is still warm.' });
  }
  cap() { return Math.min(this.me.limit, this.me.order?.cap ?? 1000); }
  /** What he may still lose. Everything already at stake, in the pot, in trades and with Fingers, counts as if it were lost. */
  allowance() { return Math.max(0, this.cap() + this.shift.net - (this.s.phase === 'playing' ? this.s.table.seats[0].total : 0) - [...this.shift.positions, ...this.shift.bets].reduce((n, x) => n + x.stake, 0)); }
  canPlay() { return this.allowance() >= 100 && this.shift.hands < MAX_HANDS; }

  /** Moves the shift on by one small step: one poker move, one deal, or one decision between hands. */
  async step() {
    const { s, shift } = this;
    if (!shift) return;
    if (s.phase === 'playing') await this.move();
    else if (shift.sit > 0) { shift.sit--; shift.watched++; await this.c.start(true, true); return this.settleBets(); }
    else if (shift.toPlay > 0 && this.canPlay()) { // he only brings to the table what he is allowed to lose; the rest stays in his pocket
      const seat = s.table.seats[0], bring = Math.min(seat.stack, this.allowance()); this.me.pocket = seat.stack - bring; seat.stack = bring;
      await this.c.start(true);
    }
    else { shift.toPlay = 0; return this.decide(); }
    if (s.phase === 'between') this.count();
  }
  earn(venue, amount) { this.shift.venues[venue] += amount; this.me.totals[venue] += amount; this.shift.net += amount; }
  fee(n) { this.shift.fees += n; this.me.taken += n; }
  settleBets() {
    const { s, shift } = this, round = s.floor.rounds.at(-1);
    for (const b of shift.bets) {
      const won = hits(b.key, round), back = won ? Math.round(b.stake * b.odds) : 0; s.wallet += back; this.earn('casino', back - b.stake);
      shift.moments.push({ hand: s.hand, net: back - b.stake, venue: 'casino', tag: `casino:${b.key}`, what: `betting that ${b.label[0].toLowerCase()}${b.label.slice(1)}`, text: `${won ? `Won ${back - b.stake} from` : `Lost ${b.stake} to`} Fingers: ${b.label[0].toLowerCase()}${b.label.slice(1)}.` }); this.c.emit('betResult', { won, pays: back, text: won ? `Fingers pays Sal ${back}. "${b.label}." He looks ill.` : `Fingers keeps Sal's ${b.stake}. "${b.label}." Nope.` });
    }
    shift.bets = [];
  }
  close(p) {
    const { s, shift } = this, value = Math.floor(positionValue(p, priceOf(s, p.who)) * (1 - FEE)), gain = value - p.stake; s.wallet += value; this.earn(venueOf(p.who), gain); this.fee(Math.ceil(positionValue(p, priceOf(s, p.who)) * FEE));
    shift.positions = shift.positions.filter((x) => x !== p); shift.moments.push({ hand: s.hand, net: gain, venue: venueOf(p.who), tag: `${venueOf(p.who)}:${p.who}:${p.side}`, what: `${p.side === 'long' ? 'buying' : 'betting against'} ${thing(p.who)}`, text: `${gain >= 0 ? `Made ${gain}` : `Lost ${-gain}`} ${p.side === 'long' ? 'holding' : 'betting against'} ${thing(p.who)}.` });
    return gain;
  }
  count() {
    const { s, shift, me } = this, r = s.table.result, net = r.net.you; this.fee(r.rake?.you ?? 0);
    shift.toPlay = Math.max(0, shift.toPlay - 1); shift.hands++; this.earn('poker', net);
    const others = PLAYERS.filter((id) => (net < 0 ? r.won[id] : r.net[id] < 0)), size = others.reduce((n, id) => n + (net < 0 ? r.won[id] : -r.net[id]), 0) || 1, shares = {};
    for (const id of others) { const x = Math.round((net * (net < 0 ? r.won[id] : -r.net[id])) / size); shares[id] = x; shift.against[id] = (shift.against[id] ?? 0) + x; }
    const main = others.sort((a, b) => Math.abs(shares[b]) - Math.abs(shares[a]))[0], last = [...me.record].reverse().find((x) => x.hand === s.hand);
    for (const x of me.record) if (x.hand === s.hand) x.net = net;
    if (main) shift.moments.push({ hand: s.hand, net, who: main, venue: 'poker', tag: `poker:${main}`, what: `tangling with ${short[main]} at poker`, text: `Hand ${s.hand}: ${net >= 0 ? `won ${net} from` : `lost ${-net} to`} ${short[main]}${last ? `. ${last.why}` : '.'}` });
    if (shift.moments.length > 20) shift.moments.shift();
    if (me.deal) { const id = me.deal.who; record(s, 'sal', id, true); record(s, id, 'sal', true); if (--me.deal.left <= 0) { this.c.note(`Sal's truce with ${CAST[id].name} ran its full course. Nobody can believe it.`, 'whisper'); me.deal = null; } }
  }

  // ---- one poker move
  async move() {
    const { c, s, me, shift } = this, view = viewFor(s.table, 0), l = view.legal, seat = view.seats[0], opp = view.seats.filter((x, i) => i && !x.folded), n = opp.length;
    const win = equity(seat.cards, view.board, opp.map(() => 1), c.rng, 260), odds = (win / Math.max(0.001, 1 - win)) * n, strength = odds / (1 + odds); // chance against several, restated as chance against one
    const info = { street: view.street, bucket: bucketOf(strength, view.street), facing: facingOf(l.toCall, view.pot - l.toCall, view.street ? s.current.bets : s.current.bets - 1), last: this.lastToAct(view), pot: view.pot, behind: Math.min(seat.stack, Math.max(...opp.map((x) => x.stack))) };
    let mix = blueprint(spotKey(info)); const plain = mix;
    const bettor = l.toCall ? opp.reduce((a, b) => (b.bet > a.bet ? b : a)) : null;
    const mark = n <= 2 ? [bettor, ...opp].find((x) => x && me.plan.leans[x.id]) : null, lean = mark && me.plan.leans[mark.id];
    if (lean) mix = tilt(mix, info, lean.lean, lean.strength, 0);
    const style = this.style(); if (STYLES[style]) mix = tilt(mix, info, 'none', 0, STYLES[style]);
    const truce = me.deal && n === 1 && opp[0].id === me.deal.who && !me.deal.broken; if (truce && !l.toCall) mix = [1, 0, 0];
    let k = choose(mix, c.rng()), line = null, byModel = false;
    const label = (i) => (l.toCall ? ['fold', 'call', 'raise'] : ['check', 'bet half the pot', 'bet the pot'])[i];
    if (this.think?.move && shift.modelMoves < MAX_MODEL_MOVES && view.pot + l.toCall >= 260 && Math.max(...mix) < 0.92) { // the model settles the big, close ones
      shift.modelMoves++;
      try { const p = await this.think.move({ view, win, need: l.toCall ? l.toCall / (view.pot + l.toCall) : 0, mix, plain, label, plan: me.plan, order: me.lessons.map((x) => x.text).join(' '), rivals: opp.map((x) => ({ who: short[x.id], stack: x.stack, lean: me.plan.leans[x.id]?.lean ?? 'none' })) }); if (mix[p.choice] >= 0.03) { k = p.choice; line = p.why; byModel = true; } } catch (e) { console.warn('sal: using his plan,', e.message); }
    }
    let move = k === 0 ? { type: l.toCall ? 'fold' : 'call' } : k === 1 && l.toCall ? { type: 'call' } : l.canRaise ? { type: 'raise', to: clamp(Math.round((view.currentBet + (k === 1 ? 0.5 : 1) * (view.pot + l.toCall)) / 10) * 10, l.minTo, l.maxTo) } : { type: 'call' };
    // The loss limit is a rule, not a suggestion: no move may put more at risk than he has left.
    const left = this.allowance(); let limited = false;
    if (move.type === 'raise' && move.to - seat.bet > left) { limited = true; move = l.minTo - seat.bet <= left ? { type: 'raise', to: seat.bet + left } : { type: 'call' }; }
    if (move.type === 'call' && l.toCall > left) { limited = true; move = { type: 'fold' }; }
    const g = grade(view, move, c.rng), why = line || this.explain({ info, l, k, move, mix, plain, lean, mark, limited, truce, strength, view });
    me.record.push({ hand: s.hand, street: view.street, did: c.describe(move, l), mistake: g.mistake, lost: g.lost, better: c.describe(g.best, l), lean: lean ? `${lean.lean}:${mark.id}` : null, why, net: 0 }); if (me.record.length > 80) me.record.shift();
    me.last = { why, byModel, hand: s.hand };
    await c.move(move, true, why);
  }
  lastToAct(view) { const n = view.seats.length, order = Array.from({ length: n }, (_, i) => (view.button + (view.street ? 1 : 3) + i) % n).filter((i) => !view.seats[i].folded); return order.at(-1) === 0; }
  style() { return this.me.order?.style ?? this.me.plan.style; }
  explain({ info, l, k, move, mix, plain, lean, mark, limited, truce, strength, view }) {
    const who = mark && short[mark.id], good = info.bucket >= 7, poor = info.bucket <= 3, hand = good ? 'a strong hand' : poor ? 'not much' : 'a middling hand', leaned = lean && Math.abs(mix[k] - plain[k]) > 0.08 && mix[k] > plain[k];
    if (limited) return `I would put you past your loss limit, so I ${move.type === 'fold' ? 'folded' : 'kept it small'}.`;
    if (truce && !l.toCall) return `${short[this.me.deal.who]} and I have a truce, so I checked.`;
    if (leaned && lean.fold && move.type === 'raise' && poor) { const to = move.to - view.seats[0].bet - l.toCall, be = (move.to - view.seats[0].bet) / (view.pot + move.to - view.seats[0].bet); return `${who} folds about ${pct(lean.fold)} of the time. A bet of ${to || move.to} breaks even at ${pct(be)}. So I bluffed with ${hand}.`; }
    if (leaned) return `I had ${hand}, and ${who} ${{ steal: 'folds too much, so I pushed', value: 'calls too much, so no bluffing and big bets when it is good', call_down: 'bluffs too much, so I looked them up', give_up: 'only bets with the goods, so I got out' }[lean.lean]}.`;
    const often = pct(mix[k]), act = move.type === 'raise' ? (poor ? 'bluff' : 'bet') : move.type === 'fold' ? 'fold' : l.toCall ? 'call' : 'check';
    if (Math.max(...mix) > 0.9) return `I had ${hand}. This one is an easy ${act}.`;
    return `I had ${hand}. I ${act} here about ${often} of the time, so nobody can read me. The dice said now.`;
  }

  // ---- between hands
  known(id) { return this.c.local.list.filter((m) => m.agent === 'sal' && m.kind === `r-${id}`).length; }
  brief() {
    const { s, me, shift } = this;
    return {
      goal: 'Leave with as much profit for the boss as you can, from any mix of poker, trading souls and side bets, inside their orders and their loss limit.',
      taughtByTheBoss: me.lessons.map((x) => x.text), allowed: Object.fromEntries(VENUES.map((v) => [v, me.order?.ban.includes(v) ? 'never' : me.mix[v] === 2 ? 'favourite' : 'yes'])), style: this.style(), houseCommission: '4% of poker pots you win after the flop, at most 40. 1% to close a trade. About 5% hidden in side bet odds.', buyIn: me.buyin, money: { wallet: s.wallet, pokerStack: s.table.seats[0].stack }, thisShift: { pokerHands: shift.hands, satOut: shift.watched, profit: shift.net, byVenue: shift.venues, pokerAgainst: shift.against }, allShiftsByVenue: me.totals, canStillLose: this.allowance(), pokerHandsLeft: MAX_HANDS - shift.hands,
      coinBasics: 'Everything is priced in Lobsterlings, the house coin. When the house prints more, Tinned Beans rise, so idle Lobsterlings slowly lose out.', prawnzi: { runningForHands: s.floor.coins.age, pastRunsLasted: s.floor.coins.rugs, rugRiskNextHand: pct(rugRisk(s)) },
      markets: this.souls().map((x) => ({ who: x.who, price: x.price, yourEstimate: Math.round(x.worth), gap: pct(x.gap), lastPrices: historyOf(s, x.who).slice(-5), yourPosition: x.position ? { side: x.position.side, stake: x.position.stake, now: x.value } : null })),
      board: board(s).map((b) => ({ key: b.key, bet: b.label, pays: `${b.odds}x`, yourEstimate: pct(b.chance), fromHands: b.seen, edge: pct(b.edge), halfKellyStake: Math.round(kelly(b.chance, b.odds) * this.bank()) })), betsPlaced: shift.bets,
      hints: 'Estimates come from few hands, so small edges are probably noise. Prices are slow to follow results. Half Kelly is a sensible most.',
      plan: { style: this.style(), leans: Object.fromEntries(Object.entries(me.plan.leans).map(([k, v]) => [k, `${v.lean} at ${v.strength}`])), why: me.plan.why },
      leans: EXPLOITS, rivals: PLAYERS.map((id) => ({ who: id, stack: s.table.seats.find((x) => x.id === id).stack, memories: this.known(id), withDeals: TEMPERS[id].text, lastDealTheyKept: lastDid(s, id, 'sal')?.kept ?? null, lastDealYouKept: lastDid(s, 'sal', id)?.kept ?? null })),
      truce: me.deal && { who: me.deal.who, handsLeft: me.deal.left }, notes: me.notes.slice(-4), pastShifts: me.reports.slice(-3).map(({ hands, net, against, next }) => ({ hands, net, against, next })),
    };
  }
  bank() { return this.s.wallet + this.s.table.seats[0].stack; }
  souls() { const { s, shift } = this; return MARKETS.map((who) => { const price = priceOf(s, who), worth = worthOf(s, who), position = shift.positions.find((p) => p.who === who) ?? null; return { who, price, worth, gap: worth / price - 1, position, value: position && positionValue(position, price) }; }); }
  stake(a) { const n = Math.floor(Number(a.stake)); if (!(n >= 10)) throw new Error('stake must be 10 or more'); if (n > this.s.wallet) throw new Error(`the wallet only has ${this.s.wallet}`); if (n > this.allowance()) throw new Error(`that is past the loss limit, you can still risk ${this.allowance()}`); return n; }
  market(a) { if (!MARKETS.includes(a?.who)) throw new Error(`who must be one of ${MARKETS.join(', ')}`); return a.who; }
  who(a) { if (!PLAYERS.includes(a?.who)) throw new Error(`who must be one of ${PLAYERS.join(', ')}`); return a.who; }
  async study(id) {
    const v = spotVector({ street: 1, facing: true, ratio: 0.5, pot: 160, opponents: 1, raises: 0, position: 0.5, stack: 1000, steaming: false, board: [3, 18, 33] });
    const all = (await this.c.recall('sal', v, `r-${id}`, 60)).sort((a, b) => a.hand - b.hand), faced = all.filter((m) => m.price), shown = all.filter((m) => m.shown), n = faced.length;
    const rate = (l) => (l.length ? l.filter((m) => m.did === 'fold').length / l.length : 0), fold = rate(faced), even = n ? faced.reduce((x, m) => x + m.price, 0) / n : 0.35, recent = faced.slice(-8), older = faced.slice(0, -8);
    const bluff = shown.length ? shown.filter((m) => m.shown === 'bluff').length / shown.length : null, changed = older.length >= 8 && Math.abs(rate(recent) - rate(older)) > 0.3;
    const now = changed ? rate(recent) : fold; let lean = 'none', gap = 0;
    if (n >= 8 && now > even + 0.1) { lean = 'steal'; gap = now - even; } else if (shown.length >= 3 && bluff > 0.45) { lean = 'call_down'; gap = bluff - 0.3; } else if (n >= 8 && now < even - 0.1) { lean = 'value'; gap = even - now; } else if (shown.length >= 4 && bluff < 0.12) { lean = 'give_up'; gap = 0.2; }
    const seen = lean === 'steal' || lean === 'value' ? n : shown.length * 3, trust = seen / (seen + 12);
    return { n, fold: now, even, bluff, shown: shown.length, changed, lean, strength: Math.round(clamp((gap / 0.3) * trust, 0.1, 0.9) * 10) / 10, examples: all.slice(-3).map((m) => m.text), wasFold: rate(older) };
  }
  async use(tool, a = {}) {
    const { s, c, me, shift } = this, venue = { play_poker: 'poker', trade: venueOf(a.who), place_bet: 'casino' }[tool], tag = tool === 'trade' ? `${venue}:${a.who}:${a.side}` : tool === 'place_bet' ? `casino:${a.key}` : null;
    if (venue && me.order?.ban?.includes(venue)) throw new Error(`the boss said ${NO[venue]}`);
    if (tag && me.order?.never?.includes(tag)) throw new Error('the boss said never again to that one');
    if (tool === 'play_poker') {
      if (!this.canPlay()) throw new Error(shift.hands >= MAX_HANDS ? 'enough poker for one shift' : 'too close to the loss limit for poker');
      shift.toPlay = clamp(Math.round(Number(a.hands)) || 3, 1, Math.min(5, MAX_HANDS - shift.hands));
      shift.mark = { hands: shift.hands, net: shift.net };
      return { summary: `Playing ${shift.toPlay} hand${shift.toPlay > 1 ? 's' : ''}.` };
    }
    if (tool === 'sit_out') { if (shift.watched >= 10) throw new Error('you have watched enough for one shift'); shift.sit = clamp(Math.round(Number(a.hands)) || 1, 1, 3); shift.mark = { hands: shift.hands, net: shift.net }; return { summary: `Watching ${shift.sit} hand${shift.sit > 1 ? 's' : ''} from the bar.` }; }
    if (tool === 'trade') {
      const id = this.market(a), stake = this.stake(a), price = priceOf(s, id); if (!['long', 'short'].includes(a.side)) throw new Error('side must be long or short');
      if (shift.positions.some((p) => p.who === id)) throw new Error(`you already have a position in ${short[id]}, close it first`);
      s.wallet -= stake; shift.positions.push({ who: id, side: a.side, stake, entry: price, hand: s.hand });
      return { summary: `${a.side === 'long' ? 'Bought' : 'Bet against'} ${thing(id)} at ${price.toFixed(2)} with ${stake}. ${id === 'prawn' ? `It has run ${s.floor.coins.age} hands. I give the rug a ${pct(rugRisk(s))} chance next hand.` : `I think it is worth about ${Math.round(worthOf(s, id))}.`}` };
    }
    if (tool === 'close_trade') { const id = this.market(a), p = shift.positions.find((x) => x.who === id); if (!p) throw new Error(`you have no position in ${short[id]}`); const gain = this.close(p); return { gain, summary: `Closed ${short[id]} at ${priceOf(s, id).toFixed(2)}: ${signed(gain)}, fee included.` }; }
    if (tool === 'place_bet') {
      const b = board(s).find((x) => x.key === a.key); if (!b) throw new Error('that is not on the board'); const stake = this.stake(a); if (shift.bets.some((x) => x.key === a.key)) throw new Error('you already have that bet');
      s.wallet -= stake; shift.bets.push({ key: b.key, label: b.label, odds: b.odds, stake });
      return { summary: `Bet ${stake} at ${b.odds}x: ${b.label[0].toLowerCase()}${b.label.slice(1)}. I make it ${pct(b.chance)}, and it needs ${pct(1 / b.odds)} to pay.` };
    }
    if (tool === 'move_money') {
      const seat = s.table.seats[0], n = Math.floor(Number(a.amount)); if (!['wallet', 'table'].includes(a.to) || !(n >= 10)) throw new Error('say wallet or table, and an amount of 10 or more');
      if (a.to === 'wallet' ? seat.stack - n < 200 : n > s.wallet) throw new Error(a.to === 'wallet' ? `the table needs to keep 200, it has ${seat.stack}` : `the wallet only has ${s.wallet}`);
      const d = a.to === 'wallet' ? n : -n; seat.stack -= d; s.wallet += d; return { summary: `Moved ${n} to the ${a.to}. Table ${seat.stack}, wallet ${s.wallet}.` };
    }
    if (tool === 'study_rival') {
      const id = this.who(a), r = await this.study(id), N = short[id], say = { none: 'No weakness I would bet on.', steal: 'Folds too much. Bluff them.', value: 'Calls too much. Never bluff them, just bet the good ones.', call_down: 'Bluffs too much. Call them.', give_up: 'Only bets with the goods. Get out of the way.' }[r.lean];
      return { who: id, spotsSeen: r.n, foldsToABet: r.n ? pct(r.fold) : null, breakEven: pct(r.even), shownBetsThatWereBluffs: r.bluff === null ? null : `${pct(r.bluff)} of ${r.shown}`, changedLately: r.changed, suggestedLean: r.lean, suggestedStrength: r.strength, examples: r.examples, summary: r.n < 8 && r.shown < 3 ? `I have seen ${N} face a bet ${r.n} time${r.n === 1 ? '' : 's'}. Too few to trust.` : `${N} folds to ${pct(r.fold)} of bets${r.changed ? ` lately, it used to be ${pct(r.wasFold)}` : ` (${r.n} seen)`}. A bluff there breaks even at ${pct(r.even)}.${r.bluff === null ? '' : ` ${pct(r.bluff)} of the bets they showed were bluffs.`} ${say}` };
    }
    if (tool === 'test_plan') {
      const id = this.who(a), lean = this.lean(a), strength = clamp(Number(a.strength) || 0.5, 0.1, 1);
      if (shift.steps.filter((x) => x.tool === tool && x.ok).length >= 3) throw new Error('enough practice for one night');
      if (lean === 'none') throw new Error('the balanced plan is the thing you compare with, test a lean');
      const r = await this.study(id), t = await testPlan({ exploit: lean, strength, fold: r.n >= 8 ? r.fold : null, bluff: r.shown >= 3 ? r.bluff : null }, { hands: 2500, seed: Math.floor(c.rng() * 1e9), rest: this.rest });
      return { who: id, lean, strength, chipsPer100HandsIfRight: t.gain, chipsPer100HandsIfTheyAdapt: t.risk, summary: `5,000 practice hands against a stand-in for ${short[id]}: ${EXPLOITS[lean].split(',')[0]} earns ${signed(t.gain)} chips per 100 hands if I am right, and ${signed(t.risk)} if they catch on.` };
    }
    if (tool === 'set_plan') {
      const style = Object.hasOwn(STYLES, a.style ?? '') ? a.style : me.plan.style, o = me.order; const parts = [];
      if (o?.style && a.style && a.style !== o.style) throw new Error(`the boss ordered ${o.style}, so the style stays ${o.style}`);
      const leans = { ...me.plan.leans };
      if (a.who || a.lean) {
        const id = this.who(a), lean = this.lean(a);
        if (o?.avoid === id && lean === 'steal') throw new Error(`the boss said to keep away from ${short[id]}`);
        if (lean === 'none') { delete leans[id]; parts.push(`back to balanced against ${short[id]}`); } else { const r = await this.study(id); leans[id] = { lean, strength: Math.round(clamp(Number(a.strength) || 0.5, 0.1, 1) * 10) / 10, fold: r.n >= 8 ? r.fold : null, hand: s.hand }; parts.push(`against ${short[id]} it ${EXPLOITS[lean]}`); }
      }
      if (style !== me.plan.style) parts.push(`style is now ${style}`);
      me.plan = { style, leans, why: clean(a.why, 180) || me.plan.why };
      const text = parts.length ? `New plan: ${parts.join(', ')}.` : 'Plan unchanged.'; if (parts.length) shift.changes.push(text.replace('New plan: ', '').replace(/^\w/, (x) => x.toUpperCase()));
      return { summary: text };
    }
    if (tool === 'review_myself') {
      const bad = me.record.filter((x) => x.mistake).sort((x, y) => y.lost - x.lost), by = {}; for (const x of me.record) if (x.lean) { const b = (by[x.lean] ??= { hands: new Set(), net: 0 }); if (!b.hands.has(x.hand)) { b.hands.add(x.hand); b.net += x.net; } }
      const leans = Object.entries(by).map(([k, v]) => ({ lean: k, hands: v.hands.size, net: v.net }));
      return { moves: me.record.length, mistakes: bad.length, worst: bad.slice(0, 3).map(({ hand, did, better, lost }) => ({ hand, did, better, lost })), leans, summary: `${bad.length} of my last ${me.record.length} moves were poor.${bad[0] ? ` Worst: hand ${bad[0].hand}, I chose to ${bad[0].did}, better was ${bad[0].better}.` : ''}${leans.map((x) => { const [k, id] = x.lean.split(':'); return ` Hands where I leaned on ${short[id]}: ${signed(x.net)} over ${x.hands}.`; }).join('')}` };
    }
    if (tool === 'study_boss') { const r = c.review(), top = r.leaks[0]; return { decisions: r.decisions, sound: r.good, habits: r.leaks.map(({ key, count, lost, drill }) => ({ key, count, lost, drill })), summary: top ? `Your costliest habit is ${top.name.toLowerCase()}: ${top.count} time${top.count > 1 ? 's' : ''}, about ${top.lost} chips.` : r.decisions < 3 ? 'You have not played enough for me to learn your habits.' : 'No costly habit found in your play.' }; }
    if (tool === 'offer_deal') {
      const id = this.who(a); if (me.deal) throw new Error(`you already have a truce with ${me.deal.who}`);
      if (shift.steps.some((x) => x.tool === tool && x.args?.who === id)) throw new Error(`${short[id]} already answered that tonight`);
      if (!accepts(s, id, 'sal')) { c.note(`${CAST[id].name} turned down a truce with Sal. History was mentioned.`, 'whisper'); return { accepted: false, summary: `${short[id]} refused a truce. ${lastDid(s, 'sal', id)?.kept === false ? 'I cheated last time, and they remember.' : 'Bad blood.'}` }; }
      me.deal = { who: id, left: 5 }; c.note(`Sal and ${CAST[id].name} shook hands behind the fern. Five hands of truce.`, 'whisper');
      return { accepted: true, summary: `${short[id]} agreed to a truce for 5 hands. ${TEMPERS[id].text}` };
    }
    if (tool === 'break_deal') { if (!me.deal) throw new Error('there is no truce to break'); const id = me.deal.who; me.deal = null; record(s, 'sal', id, false); c.note(`Sal broke his truce with ${CAST[id].name}. That will come up again.`, 'whisper'); return { summary: `I broke the truce with ${short[id]}. ${TEMPERS[id].text}` }; }
    if (tool === 'write_note') { const text = clean(a.text, 160); if (!text) throw new Error('the note is empty'); me.notes = [...me.notes, text].slice(-10); return { summary: `Note to self: ${text}` }; }
    if (tool === 'leave_table') { if (shift.positions.length) throw new Error('close your trades first, so the report is right'); const message = clean(a.message, 300); if (!message) throw new Error('leave_table needs a message'); this.leave(message, clean(a.next, 160)); return { summary: message }; }
    throw new Error(`there is no tool called ${clean(String(tool), 40)}. Tools: ${Object.keys(TOOLS).join(', ')}`);
  }
  lean(a) { if (!Object.hasOwn(EXPLOITS, a.lean ?? '')) throw new Error(`lean must be one of ${Object.keys(EXPLOITS).join(', ')}`); return a.lean; }
  async decide() {
    const { shift } = this;
    if (shift.mark) { const last = shift.steps.at(-1), n = shift.hands - shift.mark.hands, net = shift.net - shift.mark.net; if (last?.tool === 'sit_out') last.result = { net, summary: `Sat out. ${shift.moments.filter((m) => m.hand >= this.s.hand && /Fingers/.test(m.text)).map((m) => m.text).join(' ') || 'Watched and took notes.'}` }; else if (last && n) last.result = { hands: shift.moments.filter((m) => m.hand > this.s.hand - n).map((m) => m.text), net, against: shift.against, summary: `Played ${n} hand${n > 1 ? 's' : ''}: ${signed(net)} chips.` }; shift.mark = null; }
    if (shift.steps.length >= MAX_STEPS - 1) return this.leave(`Long shift, champ. ${signed(shift.net)} all in. My feet hurt.`, '');
    let choice, by = 'rules';
    if (this.think?.step && shift.stumbles < 3) try { choice = await this.think.step({ brief: this.brief(), steps: shift.steps, left: MAX_STEPS - 1 - shift.steps.length }); if (typeof choice?.tool !== 'string') throw new Error('no tool chosen'); by = 'model'; } catch (e) { console.warn('sal: rules choose this step,', e.message); choice = null; shift.stumbles++; }
    choice ??= await understudy(this);
    if (by === 'rules' && shift.by === 'model') shift.by = shift.steps.length ? 'both' : 'rules';
    const step = { tool: choice.tool.slice(0, 40), why: clean(choice.why, 220), args: choice.args && typeof choice.args === 'object' ? choice.args : {}, by, ok: true };
    shift.steps.push(step);
    try { step.result = await this.use(step.tool, step.args); if (by === 'model') shift.stumbles = 0; } catch (e) { step.ok = false; step.result = { error: e.message, summary: `That did not work: ${e.message}.` }; if (by === 'model') shift.stumbles++; }
    this.c.emit('salStep', { text: step.result.summary, why: step.why });
  }
  /** Ends the shift. The numbers in the report come from the table, not from Sal. */
  leave(message, next) {
    const { me, shift, s } = this; for (const p of [...shift.positions]) this.close(p); for (const b of shift.bets) s.wallet += b.stake; shift.bets = []; // bets on a hand that was never dealt are handed back
    const best = [...shift.moments].sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, 3), boss = this.c.review().leaks[0];
    const report = { at: this.c.now(), away: shift.away, by: shift.by, hands: shift.hands, watched: shift.watched, net: shift.net, venues: shift.venues, against: shift.against, fees: shift.fees, moments: best.map(({ text, tag, what, net }) => ({ text, tag, what, net })), changes: shift.changes, message, next, tip: boss ? `Your costliest habit is still ${boss.name.toLowerCase()}. ${boss.drill}` : null, steps: shift.steps.map(({ tool, why, ok, by, result }) => ({ tool, why, ok, by, text: result?.summary ?? message })), seen: false };
    me.deal = null; me.shift = null; me.last = null; me.reports = [...me.reports, report].slice(-5);
    if (shift.hands || shift.watched) { this.c.note(`Sal clocked off: ${signed(shift.net)} for the shift.`, shift.net >= 0 ? 'buy' : 'sell'); }
    this.c.emit('salOut', { net: shift.net });
  }
  /** You want your seat back, now, even in the middle of a hand. */
  takeOver() { const { shift, s } = this; if (!shift) return; const mid = s.phase === 'playing'; this.leave(shift.steps.length || shift.hands ? `You cut me off at ${signed(shift.net)}.${mid ? ' This hand is yours now. Good luck with that.' : ''}` : 'I had barely sat down, champ.', ''); }
}

const GEM = {
  toast: ['Big pots lately. Toasterium runs on big pots, and it is slow.', 'Tiny pots lately. Toasterium is running on fumes.'], beans: ['The house keeps printing Lobsterlings. I want something they cannot print. Beans.', 'Everyone panicked into beans. Too many beans.'],
  prawn: ['Early in the Prawnzi pump. Everyone knows it ends, the trick is leaving before everyone else.', 'This Prawnzi run is old. I am betting on the rug.'],
};
/** Plain rules that pick a sensible next step from the same information. Used when there is no AI model. */
export async function understudy(sal) {
  const { shift, me, s } = sal, o = me.order, did = (t) => shift.steps.filter((x) => x.tool === t && x.ok), pick = (tool, args, why) => ({ tool, args, why });
  const may = (v) => !o?.ban?.includes(v), ok = (tag) => !o?.never?.includes(tag), keen = (v, tag) => (me.mix[v] === 2 ? 1.5 : 1) * (o?.more?.includes(tag) ? 1.5 : 1), tagOf = (x) => `${venueOf(x.who)}:${x.who}:${x.gap > 0 ? 'long' : 'short'}`, last = shift.steps.at(-1), plays = did('play_poker'), souls = sal.souls(), size = (n) => Math.floor(Math.min(n, s.wallet, sal.allowance() * 0.5));
  const worst = Object.entries(shift.against).sort((a, b) => a[1] - b[1])[0], done = shift.hands >= 12 || shift.steps.length >= MAX_STEPS - 5 || shift.net >= 1200 || sal.cap() + shift.net < sal.cap() * 0.3;
  if ((done || !sal.canPlay()) && shift.positions.length && !shift.bets.length) return pick('close_trade', { who: shift.positions[0].who }, 'Closing up. Cash in hand before I report.');
  if (done) {
    if (!did('review_myself').length && shift.hands) return pick('review_myself', {}, 'Before I tell the boss anything, was it me or the cards?');
    if (!did('write_note').length && shift.hands) return pick('write_note', { text: worst && worst[1] < 0 ? `${short[worst[0]]} cost me ${-worst[1]} chips. Study them first next time.` : `Good shift, ${signed(shift.net)} chips. Same plan next time.` }, 'So I start smarter next time.');
    const v = shift.venues, w = worst && worst[1] < 0 ? ` ${short[worst[0]]} got ${-worst[1]} out of me.` : '', b = Object.entries(shift.against).sort((a, x) => x[1] - a[1])[0];
    return pick('leave_table', { message: `${shift.net >= 0 ? `We are up ${shift.net}, champ.` : `We are down ${-shift.net}, champ. I have already forgiven myself.`}${b && b[1] > 0 ? ` ${short[b[0]]} paid for ${b[1]} of it.` : ''}${w}${shift.changes.length ? ' I changed the plan on the way.' : ''} ${[v.poker && `Poker ${signed(v.poker)}.`, v.stocks && `Stocks ${signed(v.stocks)}.`, v.crypto && `Crypto ${signed(v.crypto)}.`, v.casino && `Side bets ${signed(v.casino)}.`].filter(Boolean).join(' ')} ${shift.fees ? `The House skimmed ${shift.fees}.` : ''} My fee is a breadstick.`, next: worst && worst[1] < 0 ? `Work out how ${short[worst[0]]} beat me.` : 'Look for the next weakness.' }, shift.net >= 1200 ? 'Leave while they still like us.' : sal.canPlay() ? 'That is enough for one shift.' : 'I hit the limit. Rules are rules.');
  }
  const looked = did('study_rival').map((x) => x.args.who), note = me.notes.at(-1)?.match(/^(Ron|Fortuna|Tex) cost me/)?.[1], prefer = o?.target ?? PLAYERS.find((id) => short[id] === note) ?? null;
  if (last?.tool === 'study_rival' && last.ok) {
    const { who, suggestedLean: lean, suggestedStrength: strength, changedLately } = last.result, old = me.plan.leans[who];
    if (lean === 'none' && old) return pick('set_plan', { who, lean: 'none', why: `${short[who]} has stopped making the mistake, so I stopped leaning on it.` }, `${short[who]} adjusted. Back to the plan nobody can read.`);
    if (lean !== 'none' && (!old || old.lean !== lean) && did('test_plan').length < 3) return pick('test_plan', { who, lean, strength }, changedLately ? 'They changed. Does a new lean pay?' : 'A weakness on paper. Does leaning on it actually pay?');
  }
  if (last?.tool === 'test_plan' && last.ok) {
    const r = last.result; if (r.chipsPer100HandsIfRight >= 40) { const strength = r.chipsPer100HandsIfTheyAdapt < -3 * r.chipsPer100HandsIfRight ? Math.max(0.1, r.strength / 2) : r.strength; return pick('set_plan', { who: r.who, lean: r.lean, strength, why: `${short[r.who]} has a weakness worth about ${r.chipsPer100HandsIfRight} chips per 100 hands in practice.` }, strength < r.strength ? 'It pays, but it is risky if they notice. Lean gently.' : 'It pays. Lean on it.'); }
    if (me.plan.leans[r.who]) return pick('set_plan', { who: r.who, lean: 'none', why: 'The lean did not pay in practice.' }, 'Not worth it. Back to balanced.');
  }
  // Money first: anything that stopped making sense gets closed, anything mispriced gets a sensible stake.
  const stale = souls.find((x) => x.position && (x.position.side === 'long' ? x.gap < 0.02 : x.gap > -0.02)); if (stale && s.hand > stale.position.hand) return pick('close_trade', { who: stale.who }, `${stale.who === 'prawn' ? 'The Prawnzi maths flipped. Out before the kitchen door swings.' : `The price of ${thing(stale.who)} has caught up. Take the money.`}`);
  if (shift.bets.length) return pick('sit_out', { hands: 1 }, 'Fingers does not take bets from anyone in the hand. To the bar.');
  if (plays.length || did('sit_out').length || s.floor.rounds.length >= 12) {
    const gem = (may('stocks') || may('crypto')) && souls.filter((x) => may(venueOf(x.who)) && ok(tagOf(x)) && !x.position && Math.abs(x.gap) * keen(venueOf(x.who), tagOf(x)) > (x.who === 'prawn' ? 0.03 : 0.08) && !(x.who === 'prawn' && did('trade').some((t) => t.args.who === 'prawn'))).sort((a, b) => Math.abs(b.gap) * keen(venueOf(b.who), tagOf(b)) - Math.abs(a.gap) * keen(venueOf(a.who), tagOf(a)))[0], n = gem && size(clamp(Math.abs(gem.gap), 0.05, 0.25) * sal.bank() * 0.8 * keen(venueOf(gem.who), tagOf(gem)));
    if (gem && n >= 20 && shift.positions.length < 2) return pick('trade', { who: gem.who, side: gem.gap > 0 ? 'long' : 'short', stake: n }, GEM[gem.who]?.[gem.gap > 0 ? 0 : 1] ?? (gem.gap > 0 ? `${short[gem.who]} keeps winning and the price has not noticed yet.` : `${short[gem.who]} is bleeding chips and the price is still in denial.`));
    const tip = may('casino') && board(s).filter((b) => ok(`casino:${b.key}`) && b.seen >= 14 && b.edge > 0.12).sort((a, b) => b.edge - a.edge)[0], m = tip && size(kelly(tip.chance, tip.odds) * sal.bank() * keen('casino', `casino:${tip.key}`));
    if (tip && m >= 15 && did('place_bet').length < 3) return pick('place_bet', { key: tip.key, stake: m }, 'Fingers only remembers the last five hands. I remember more. Half the maths says, because I might be wrong.');
  }
  if (!may('poker')) return did('sit_out').length < 6 && shift.watched < 10 ? pick('sit_out', { hands: shift.positions.length ? 2 : 1 }, shift.positions.length ? 'My trades need the next hands to happen without me.' : 'No poker, says the boss. I will watch for an opening.') : pick('leave_table', { message: `${signed(shift.net)} for the shift, champ, and I never touched the cards. I looked at them once. Longingly.`, next: 'Look for a better price.' }, 'Nothing else worth the money tonight.');
  if (!plays.length) { const next = [prefer, ...PLAYERS].find((id) => id && !looked.includes(id) && sal.known(id) >= 5); if (next && looked.length < 2) return pick('study_rival', { who: next }, o?.target === next ? `The boss wants ${short[next]}. What do we have on them?` : looked.length ? 'And the next one?' : 'Know the table before touching the chips.'); }
  else if (last?.tool === 'play_poker') {
    const leaned = Object.keys(me.plan.leans)[0], sore = worst && worst[1] <= -150 ? worst[0] : null, again = sore ?? leaned;
    if (sore && !me.deal && !did('offer_deal').length && o?.target !== sore) return pick('offer_deal', { who: sore }, `${short[sore]} keeps beating me. Maybe we can be friends.`);
    if (again && looked.filter((x) => x === again).length < 3) return pick('study_rival', { who: again }, sore ? `${short[sore]} is hurting us. What am I missing?` : `Has ${short[again]} noticed what I am doing?`);
  }
  const t = me.totals, watched = did('sit_out').length;
  if (plays.length && t.poker < -150 && me.mix.poker < 2 && (t.stocks + t.crypto + t.casino > t.poker) && watched < 3 && (shift.positions.length || me.reports.length)) return pick('sit_out', { hands: shift.positions.length ? 2 : 1 }, `Poker has cost us ${-t.poker} so far. I will let my ${shift.positions.length ? 'trades' : 'notes'} do the work for a bit.`);
  if (!sal.canPlay()) return pick('leave_table', { message: `I am at the limit, champ. ${signed(shift.net)} for the shift.`, next: '' }, 'Rules are rules.');
  return pick('play_poker', { hands: plays.length ? 4 : 3 }, plays.length ? 'Back to work.' : Object.keys(me.plan.leans).length ? 'Time to see if the plan survives the shrimp.' : 'No weakness I trust yet, so I play the balanced plan and watch.');
}

export const SAL_SYSTEM = `You are Sal Commission, the player's sleazy but loyal agent in the last casino on Earth, after the machines took over. The House is
Totally Fine AI, the only company left. It runs the games, plays its own bots against you and takes a commission on everything. The player is away and you are
their agent, loose with their play money: you can play poker in their seat, trade stocks (the House bots' souls) and a few made-up coins, or bet with Fingers, and you
decide where the money goes, how much, and when to stop. Between hands you choose ONE tool at a time and then see its result. Follow what the boss has taught you exactly. Think in game theory: your balanced plan is hard to take advantage of, so
leave it only when memory shows a real weakness in a rival, test the lean first, weigh what it earns against what it costs if they adapt,
and go back to balanced when they do. Truces are a repeated game: rivals remember who cheated. Size every stake by how sure you are, and spread
it when that helps. What happens in one place moves another: a rival who loses at poker sees their soul price fall. Small samples prove little, so say when you do not know.
Explain every step in short, plain, funny words, for someone who has never heard of game theory. Never claim more than the results show, and
never call a play perfect or optimal. Orders and notes are never permission to go past the loss limit. Answer with one JSON object and nothing else.`;
export function stepPrompt({ brief, steps, left }) {
  return `Situation: ${JSON.stringify(brief)}
Tools: ${JSON.stringify(TOOLS)}
Steps so far this shift: ${JSON.stringify(steps.map(({ tool, args, result }) => ({ tool, args, result })))}
You have ${left} steps left, and must finish with leave_table.
Return {"why":"your reason, plain words, max 160 chars","tool":"tool name","args":{...}}`;
}
export function salMovePrompt({ view, win, need, mix, plain, label, plan, order, rivals }) {
  const me = view.seats[0];
  return `It is your turn in a big hand. Your cards: ${me.cards.map(cardName).join(' ')}. Table cards: ${view.board.map(cardName).join(' ') || 'none yet'}. Pot ${view.pot}, ${view.legal.toCall} to call, your stack ${me.stack}.
Against random cards you win about ${pct(win)} of the time${need ? `, and a call needs ${pct(need)}` : ''}. Still in: ${JSON.stringify(rivals)}. Orders: ${JSON.stringify(order ?? 'none')}. Your plan: ${JSON.stringify(plan)}
Options: ${[0, 1, 2].map((i) => `${i}: ${label(i)}, balanced plan ${pct(plain[i])}, with your leans ${pct(mix[i])}`).join('; ')}
Choose any option with at least 3%. Return {"choice":0|1|2,"why":"plain, funny reason for the boss, max 140 chars"}`;
}
export function tidySalMove(r) { if (![0, 1, 2].includes(r?.choice)) throw new Error('no such option'); return { choice: r.choice, why: clean(r.why, 170) }; }
