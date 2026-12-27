// Tilted Souls: poker, a stock market in one stock (your soul), gossip, a bookie and a broker.
// State is plain JSON. `memory` is Pinecone or a stand-in; `think` is an AI model or plain instinct.
import { cardName, evaluate, equity, secureRandom } from './cards.js';
import { BIG, BUY_IN, STREETS, act, newTable, startHand, viewFor } from './table.js';
import { grade, options } from './odds.js';
import { CAST, CLUES, PLAYERS } from './characters.js';
import { LocalMemory, readBluff, readFold, spotVector } from './memory.js';
import { believe, instinct } from './brain.js';
import { LIMITS, VENUES, lessonsToOrder, newSal, readOrder } from './sal.js';
import { COINS, historyOf, newFloor, positionValue, priceOf, settleCoins, settleFloor } from './floor.js';
import { accepts, keeps, record } from './trust.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const cards = (list) => list.map(cardName).join(' ');
const FLOAT = 1000;
export class Oops extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }

export const LESSONS = {
  panic: { name: 'Panicking', poker: 'You folded when the price to stay in was good.', trade: 'In a market, that is selling a good position because it twitched.', drill: 'Before you fold, compare your chance of winning with the price of the call.' },
  hope: { name: 'Hoping', poker: 'You paid to stay in when the odds said get out.', trade: 'In a market, that is holding a loser because you want to be right.', drill: 'Before you call, name the hands you actually beat.' },
  overcooked: { name: 'Overcooking it', poker: 'You raised with too little behind it.', trade: 'In a market, that is betting big on a hunch.', drill: 'Before you bluff, ask who at the table is likely to fold.' },
  timid: { name: 'Being timid', poker: 'You had the best of it and did not bet.', trade: 'In a market, that is a winning position far too small.', drill: 'When you are well ahead, make them pay to see the next card.' },
  sizing: { name: 'Odd bet sizes', poker: 'Raising was right, but the size was off.', trade: 'In a market, that is the right idea at the wrong size.', drill: 'Try betting between half and all of the pot.' },
};

export function newState() {
  const holder = (cash, shares) => ({ cash, shares });
  return {
    v: 1, hand: 0, phase: 'between', table: newTable(['you', ...PLAYERS]),
    market: { price: 100, value: 100, rating: 0.5, history: [100], open: 100, holders: { chad: holder(9000, 60), granny: holder(12000, 80), ron: holder(6000, 40), fortuna: holder(6000, 0), tex: holder(6000, 0) } },
    wallet: 500, bets: [], offers: [], tape: [], memories: [], decisions: [], agents: Object.fromEntries(PLAYERS.map((id) => [id, { belief: 'Has not worked you out yet.', lines: null, known: false }])),
    pact: null, nextAccuse: 0, stats: { hands: 0, won: 0, showdown: 0, foldPre: 0, up: 0, caught: 0 }, steaming: 0, lastHand: 'No hands yet.', thinker: 0, seen: Date.now(), sal: newSal(), trust: {}, floor: newFloor(), sample: false,
  };
}

export class Casino {
  constructor(state, { memory, think, rng = secureRandom, now = Date.now } = {}) {
    state.sal = { ...newSal(), ...state.sal }; state.trust ??= {}; state.floor ??= newFloor(); // games saved before Sal learned to play
    Object.assign(this, { s: state, rng, now, think });
    this.local = new LocalMemory(state.memories);
    this.memory = memory ?? this.local;
    this.events = [];
  }
  pick(list) { return list[Math.floor(this.rng() * list.length)]; }

  // ---- what the player's screen may show
  view() {
    const { s } = this, m = s.market, v = viewFor(s.table, 0);
    const canAccuse = s.phase === 'between' && s.hand > 0 && s.hand >= s.nextAccuse;
    return {
      hand: s.hand, phase: s.phase, table: v, price: m.price, open: m.open, history: m.history.slice(-60), wallet: s.wallet, stats: s.stats, sample: s.sample, sal: this.salView(),
      tape: s.tape.slice(-14), offers: s.phase === 'between' ? s.offers : [], bets: s.bets.map(({ label, side, stake, odds, left }) => ({ label, side, stake, odds, left })),
      holders: Object.entries(m.holders).map(([id, h]) => ({ id, name: CAST[id].name, job: CAST[id].job, shares: PLAYERS.includes(id) && !s.agents[id].known ? null : h.shares })),
      beliefs: PLAYERS.map((id) => ({ id, name: CAST[id].name, text: s.agents[id].belief, seen: this.local.all(id).length, last: this.local.all(id).at(-1)?.text ?? null })),
      canAccuse, accuseIn: Math.max(0, s.nextAccuse - s.hand),
    };
  }
  salView() {
    const { s } = this, { sal } = s, { shift } = sal;
    return {
      souls: PLAYERS.map((id) => ({ id, name: CAST[id].name, price: priceOf(s, id), history: historyOf(s, id).slice(-24) })), coins: Object.entries(COINS).map(([id, c]) => ({ id, ...c, price: priceOf(s, id), history: historyOf(s, id).slice(-24) })),
      name: sal.name, hue: sal.hue, made: sal.made, buyin: sal.buyin, borrowed: sal.borrowed, bankroll: this.bankroll(), profit: this.bankroll() - sal.buyin - sal.borrowed, taken: sal.taken, history: sal.history.slice(-60), mix: sal.mix, style: sal.style, lessons: sal.lessons.map(({ id, text, heard }) => ({ id, text, heard })),
      on: !!shift, limit: sal.limit, auto: sal.auto, plan: sal.plan, deal: sal.deal && { who: sal.deal.who, left: sal.deal.left }, notes: sal.notes.slice(-3), last: sal.last, reports: sal.reports.slice(-4),
      shift: shift && { hands: shift.hands, watched: shift.watched, canLose: s.sal.limit, net: shift.net, venues: shift.venues, positions: shift.positions, bets: shift.bets, by: shift.by, away: shift.away, steps: shift.steps.map(({ tool, why, ok, by, result }) => ({ tool, why, ok, by, text: result?.summary ?? '' })) },
    };
  }
  /** What the whole operation is worth right now, and how that compares with what went in. */
  bankroll() { const { s } = this, k = s.sal.shift; return s.wallet + s.table.seats[0].stack + (s.phase === 'playing' ? s.table.seats[0].total ?? 0 : 0) + (s.sal.pocket ?? 0) + (k ? k.positions.reduce((n, p) => n + positionValue(p, priceOf(s, p.who)), 0) + k.bets.reduce((n, b) => n + b.stake, 0) : 0); }
  tally() { const h = this.s.sal.history, b = this.bankroll(); if (h.at(-1) !== b) h.push(b); if (h.length > 120) h.shift(); }
  /** Players name their agent. Everything the casino says uses that name. */
  named(x) { const full = this.s.sal.name; return JSON.parse(JSON.stringify(x).replaceAll('Sal Commission', full).replace(/\bSal\b/g, full.split(' ')[0])); }
  create({ name, hue, buyin, mix, style }) {
    const { s } = this, { sal } = s;
    if (sal.made) throw new Oops('You already have an agent. It is right there, sweating.', 409);
    const n = String(name ?? '').replace(/[^\p{L}\p{N} '.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Sal Commission', b = Math.round(clamp(Number(buyin) || 1500, 500, 5000) / 100) * 100;
    Object.assign(sal, { name: n, hue: [0, 1, 2, 3].includes(hue) ? hue : 0, made: true, buyin: b, history: [b] });
    s.table.seats[0].stack = Math.min(BUY_IN, Math.round(b * 0.6)); s.wallet = b - s.table.seats[0].stack;
    this.teach({ mix, style }); this.note(`${n} signed on for you with 🦞${b}. The House wishes you luck, and has made its own arrangements.`);
  }
  emit(type, data = {}) { this.events.push({ ...data, type, view: this.view() }); }
  drain() { const e = this.events; this.events = []; return this.named(e); }
  shown() { return this.named(this.view()); }
  note(text, kind = 'news') { this.s.tape.push({ text, kind, hand: this.s.hand }); if (this.s.tape.length > 40) this.s.tape.shift(); }

  // ---- the market
  setPrice(p) { const m = this.s.market; m.price = clamp(Math.round(p * 100) / 100, 1, 99999); m.history.push(m.price); if (m.history.length > 240) m.history.shift(); }
  trade(id, qty, why = '') {
    const m = this.s.market, h = m.holders[id];
    let q = Math.round(qty);
    if (q > 0) q = Math.min(q, Math.floor(h.cash / m.price), 200 - h.shares);
    else q = Math.max(q, -160 - h.shares);
    if (!q || Math.sign(q) !== Math.sign(qty)) return 0;
    h.shares += q; h.cash -= q * m.price;
    this.setPrice(m.price * Math.exp((q / FLOAT) * 0.5));
    const verb = q > 0 ? 'bought' : 'sold', secret = PLAYERS.includes(id);
    if (secret) {
      const honest = this.rng() < 0.75, blamed = honest ? id : this.pick(PLAYERS.filter((x) => x !== id)); // one clue in four is planted
      this.note(`Somebody ${verb} ${Math.abs(q)} shares of your soul. Curious: ${this.pick(CLUES[blamed])}.`, q > 0 ? 'buy' : 'sell');
    } else this.note(`${CAST[id].name} ${verb} ${Math.abs(q)} shares${why ? `: "${why}"` : '.'}`, q > 0 ? 'buy' : 'sell');
    this.emit('trade', { who: secret ? null : id, qty: q, text: this.s.tape.at(-1).text });
    return q;
  }

  // ---- poker
  async deal() {
    const { s } = this;
    if (s.sal.shift) throw new Oops('Sal is in your seat. Take it back first.', 409);
    if (s.phase !== 'between') throw new Oops('There is already a hand going!', 409);
    await this.start(false);
  }
  /** `bySal`: the hand is played by your agent, so it is never counted as your play. */
  async start(bySal, sitOut = false) {
    const { s } = this;
    s.hand++; s.phase = 'playing'; s.offers = [];
    s.market.open = s.market.price;
    s.current = { log: [], score: [], foldPre: false, byYou: !bySal, seen: [], bets: 1 };
    startHand(s.table, this.rng, sitOut ? [0] : []); s.current.out = sitOut;
    this.emit('deal', { out: sitOut });
    await this.run();
  }
  async play(action) {
    const { s } = this;
    if (s.sal.shift) throw new Oops('Sal is in your seat. Take it back first.', 409);
    if (s.phase !== 'playing' || s.table.toAct !== 0) throw new Oops('It is not your turn, sugar.', 409);
    const view = viewFor(s.table, 0), l = view.legal;
    if (!['fold', 'call', 'raise'].includes(action?.type)) throw new Oops('The dealer did not catch that.');
    const move = { type: action.type };
    if (move.type === 'fold' && !l.toCall) throw new Oops('Checking is free. Even Tex knows that.');
    if (move.type === 'raise') {
      if (!l.canRaise) throw new Oops('You can only call or fold here.');
      if (!Number.isFinite(action.to)) throw new Oops('Raise to how much?');
      move.to = clamp(Math.round(action.to), l.minTo, l.maxTo);
    }
    await this.move(move);
  }
  async move(move, bySal = false, why = null) {
    const { s } = this, view = viewFor(s.table, 0), l = view.legal;
    const spot = this.spot(view);
    const witnesses = s.table.seats.filter((x) => x.id !== 'you' && !x.folded).map((x) => x.id); // only regulars still in the hand remember it
    s.current.log.push({ ...spot, did: move.type, witnesses, board: view.board, raised: move.type === 'raise', bySal });
    if (!bySal) {
      const g = grade(view, move, this.rng);
      s.current.byYou = true;
      s.current.score.push(g);
      s.decisions.push({ hand: s.hand, street: STREETS[view.street], cards: cards(view.seats[0].cards), board: cards(view.board), did: this.describe(move, l), better: this.describe(g.best, l), win: g.win, need: g.need, lost: g.lost, score: g.score, weight: g.weight, mistake: g.mistake, steaming: s.steaming > 0 });
      if (s.decisions.length > 120) s.decisions.shift();
      if (move.type === 'fold' && view.street === 0) s.current.foldPre = true;
    }
    const alone = view.seats.filter((x, i) => i && !x.folded).length === 1, done = this.act(move);
    this.emit('action', { ...done, did: done.type, name: bySal ? 'Sal' : 'You', bySal, why });
    if (bySal) { const d = s.sal.deal; if (d && move.type === 'raise' && alone && s.table.seats.some((x) => x.id === d.who && !x.folded)) { record(s, 'sal', d.who, false); s.sal.deal = null; } return this.run(); }
    // Traders react to what everyone can see. The auditor's verdict waits until the hand is over, or the price would leak your cards.
    if (move.type === 'raise' && this.rng() < 0.6) this.trade('chad', 10 + Math.round(this.rng() * 15), this.pick(['CONFIDENCE! I love it!', 'Number go up, bro.', 'That is a power raise.']));
    if (move.type === 'fold' && view.street > 0 && this.rng() < 0.6) this.trade('chad', -10 - Math.round(this.rng() * 12), this.pick(['Weak hands! Literally!', 'I am OUT.', 'Bro folded.']));
    await this.run();
  }
  act(move) { const { table, current } = this.s, street = table.street, done = act(table, move); if (table.street !== street) current.bets = 0; else if (done.type === 'raise') current.bets++; return done; }
  /** Sal whispers the odds, for a fee. He sees only what you see. */
  hint() {
    const { s } = this;
    if (s.sal.shift || s.phase !== 'playing' || s.table.toAct !== 0) throw new Oops('Sal only whispers when it is your turn.', 409);
    if (s.wallet < 10) throw new Oops('Sal does not work for free. Or for that.', 409);
    s.wallet -= 10;
    const o = options(viewFor(s.table, 0), this.rng, { trials: 700 }), pct = (x) => `${Math.round(x * 100)}%`;
    const text = o.need ? `You win this about ${pct(o.win)} of the time. To call, you only need ${pct(o.need)}. ${o.win > o.need + 0.04 ? 'The price is right, champ.' : o.win < o.need - 0.04 ? 'Too rich for this, champ.' : 'Coin flip, champ.'}` : `You win this about ${pct(o.win)} of the time, and looking is free.`;
    this.emit('sal', { text: `${text} That is 🦞10.` });
  }
  describe(a, l) { return a.type === 'raise' ? `raise to ${a.to}` : a.type === 'fold' ? 'fold' : l.toCall ? `call ${l.toCall}` : 'check'; }
  spot(view, facing = view.legal.toCall > 0, ratio = view.legal.toCall / Math.max(1, view.pot)) {
    const you = view.seats[0], n = view.seats.length;
    const d = { street: view.street, facing, ratio, pot: view.pot, opponents: view.seats.filter((x, i) => i && !x.folded).length, raises: you.raises, position: ((0 - view.button + n - 1) % n) / (n - 1), stack: you.stack, steaming: this.s.steaming > 0, board: view.board };
    return { kind: facing ? 'faced' : 'free', street: view.street, ratio, vector: spotVector(d) };
  }

  /** One regular's decision, made from its own view, its own memories of you, and its secret stake in you. */
  async decide(i) {
    const { s } = this, view = viewFor(s.table, i), me = view.seats[i], c = CAST[me.id], you = view.seats[0];
    const loose = {}, foldiness = {}, file = `${me.id}${s.sal.shift ? '@sal' : ''}`; // they keep a separate file on Sal
    const deal = s.sal.shift && s.sal.deal?.who === me.id ? s.sal.deal : null, honest = deal && keeps(s, me.id, 'sal', { left: deal.left, prize: view.pot });
    let because = null;
    if (!you.folded) {
      if (!you.allIn) {
        const like = await this.recall(file, this.spot(view, true, 0.4).vector, 'faced');
        const fold = readFold(like);
        foldiness.you = clamp((fold / 0.38) * c.bully, 0.4, 2.3);
        if (like.length >= 4 && fold > 0.5) because = `remembers you folding in ${like.filter((m) => m.did === 'fold').length} of ${like.length} spots like this`;
      }
      if (you.raises) {
        const like = await this.recall(file, this.spot(view, false, 0).vector, 'raised');
        const bluff = readBluff(like);
        loose.you = clamp((1 + (bluff - 0.3) * 3) * c.loose, 0.5, 2.6);
        if (like.some((m) => m.shown === 'bluff') && bluff > 0.4) because = 'remembers catching you bluffing';
      }
    }
    const o = options(view, this.rng, { loose, foldiness, trials: 160 }), scale = Math.max(view.pot, 40);
    const pact = s.pact?.members.includes(me.id) ? 1.6 : 1;
    const stake = clamp((s.market.holders[me.id].shares / 100) * pact, -1.5, 1.5); // owns you: goes easy. Shorted you: comes after you.
    const versus = !you.folded, onlyYou = view.seats.every((x, j) => j === 0 || j === i || x.folded);
    const appeal = (x) => {
      let v = x.ev / scale + (this.rng() - 0.5) * 2 * c.noise;
      if (x.type === 'raise') { v += c.aggression - me.raises * 0.25 + (versus && foldiness.you ? (foldiness.you - 1) * 0.07 : 0) - (versus ? stake * 0.1 : 0); if (x.to === view.legal.maxTo) v -= 0.12; if (deal && onlyYou) v += honest ? -0.6 : 0.1; }
      if (x.type === 'fold' && versus && onlyYou) v += stake * 0.1;
      return v;
    };
    const best = o.options.map((x) => [appeal(x), x]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
    return { move: best.type === 'raise' ? { type: 'raise', to: best.to } : { type: best.type }, because: best.type === 'raise' && versus ? because : best.type === 'call' && you.raises ? because : null };
  }
  async recall(agent, vector, kind, k = 12) {
    try { return await this.memory.recall(agent, vector, { kind, k }); } catch (e) { console.warn('memory: using the local copy,', e.message); return this.local.recall(agent, vector, { kind, k }); }
  }
  async run() {
    const t = this.s.table;
    let street = t.street;
    while (!t.over && t.toAct !== 0) {
      const i = t.toAct, id = t.seats[i].id, { move, because } = await this.decide(i);
      const before = viewFor(t, i), done = this.act(move), bank = done.type === 'check' ? 'call' : done.type;
      this.watch(id, before, done);
      if (because && this.s.agents[id]) this.s.agents[id].why = because;
      const chatty = done.type === 'raise' || this.rng() < 0.4;
      this.emit('action', { ...done, did: done.type, name: CAST[id].name, because, line: chatty && done.type !== 'check' ? this.pick(this.s.agents[id].lines?.[bank] ?? CAST[id][bank]) : null });
      if (!t.over && t.street !== street) { street = t.street; this.emit('street', { street }); }
    }
    if (t.over) await this.finish();
  }

  /** Sal stands behind you and takes notes on everyone, whether or not he is playing. He sees only what the table sees. */
  watch(id, view, done) {
    const { s } = this, me = view.seats[view.me], toCall = view.legal.toCall, facing = toCall > 0 && (view.street > 0 || s.current.bets > 1), n = view.seats.filter((x) => !x.folded).length - 1;
    if (facing || done.type === 'raise') s.current.seen.push({ id, did: done.type, price: facing ? toCall / view.pot : null, street: view.street, board: view.board, vector: spotVector({ street: view.street, facing, ratio: toCall / Math.max(1, view.pot), pot: view.pot, opponents: n, raises: me.raises, position: 0.5, stack: me.stack, steaming: false, board: view.board }) });
    const d = s.sal.deal;
    if (s.sal.shift && d?.who === id && done.type === 'raise' && n === 1 && !view.seats[0].folded) { s.sal.deal = null; record(s, id, 'sal', false); this.note(`${CAST[id].name} broke the truce with Sal. Sal is writing it down.`, 'whisper'); this.emit('pact', { text: s.tape.at(-1).text }); }
  }

  // ---- after the hand: memories, audit, trades, scheming, bets
  /** The House takes 4% of every pot that saw a flop, at most 40. It has a yacht to run, and no sea. */
  rake() {
    const t = this.s.table, r = t.result, cut = t.board.length ? Math.min(40, Math.floor(r.pot * 0.04)) : 0; r.rake = {};
    for (const [id, won] of Object.entries(r.won)) { const x = Math.floor((cut * won) / r.pot); r.rake[id] = x; r.net[id] -= x; t.seats.find((q) => q.id === id).stack -= x; }
    if (r.rake.you && !this.s.sal.shift) this.s.sal.taken += r.rake.you;
  }
  async finish() {
    this.rake();
    const { s } = this, t = s.table, r = t.result, view = viewFor(t, 0), you = t.seats[0];
    s.phase = 'settling';
    const names = Object.entries(r.won).sort((a, b) => b[1] - a[1]).map(([id]) => (id === 'you' ? 'You' : CAST[id].name));
    const top = Object.entries(r.won).sort((a, b) => b[1] - a[1])[0][0];
    s.lastHand = `${names.join(' and ')} won ${r.pot}${r.hands[top] ? ` with ${r.hands[top]}` : ', nobody showed'}. The player ${s.current.out ? 'sat out' : you.folded ? 'folded' : r.net.you > 0 ? `won ${r.net.you}` : r.net.you < 0 ? `lost ${-r.net.you}` : 'broke even'}.`;
    this.emit('result', { winners: Object.keys(r.won), pot: r.pot, hand: r.hands[top] ?? null, showdown: r.showdown, net: r.net.you, line: top === 'you' ? null : { who: top, text: this.pick(CAST[top].win) } });

    settleFloor(s, { result: r, allIn: t.seats.some((x) => x.allIn), out: !!s.current.out }, this.rng, (text, kind) => this.note(text, kind));
    this.tally();
    const caught = await this.remember(view);
    const before = s.market.price;
    if (!s.current.byYou) { this.rebuy(); this.coins(); s.phase = 'between'; this.makeOffers(); s.current = null; this.emit('ready'); return; } // Sal's hands are not your play: no audit, no trades, no bets settled
    this.audit();
    await this.scheme();
    s.steaming = r.net.you <= -250 ? 3 : Math.max(0, s.steaming - 1);
    const st = s.stats, rec = { won: r.net.you > 0, showdown: r.showdown && !you.folded, foldPre: s.current.foldPre, up: s.market.price > before, caught };
    st.hands++; for (const k of ['won', 'showdown', 'foldPre', 'up', 'caught']) if (rec[k]) st[k]++;
    this.settleBets(rec);
    this.rebuy();
    this.coins();
    s.phase = 'between';
    this.makeOffers();
    s.current = null;
    this.emit('ready');
  }
  /** Each regular stores only hands it was still in, and learns whether you had it only if the cards were turned over. */
  async remember(view) {
    const { s } = this, shownCards = view.over && view.result.showdown && !s.table.seats[0].folded ? view.seats[0].cards : null;
    let caught = false;
    const records = [];
    s.current.log.forEach((d, n) => {
      let shown = null;
      if (d.raised && shownCards) { shown = equity(shownCards, d.board, [0.6], this.rng, 200) < 0.42 ? 'bluff' : 'value'; if (shown === 'bluff' && !d.bySal) caught = true; }
      const where = ['before the flop', 'on the flop', 'on the turn', 'on the river'][d.street];
      const text = `Hand ${s.hand}, ${where}: ${d.kind === 'faced' ? `facing a bet of ${Math.round(d.ratio * 100)}% of the pot, ` : ''}${d.bySal ? 'Sal' : 'the player'} ${{ fold: 'folded', call: d.kind === 'faced' ? 'called' : 'checked', raise: 'raised' }[d.did]}${shown === 'bluff' ? ' with nothing much. It was a bluff!' : shown === 'value' ? ' and really had it' : ''}.`;
      for (const agent of d.witnesses) {
        const base = { agent: d.bySal ? `${agent}@sal` : agent, hand: s.hand, did: d.did, shown, text, source: 'seen', vector: d.vector };
        if (d.kind === 'faced') records.push({ ...base, id: `${s.hand}-${n}-${agent}-f`, kind: 'faced' });
        if (d.raised) records.push({ ...base, id: `${s.hand}-${n}-${agent}-r`, kind: 'raised' });
      }
    });
    s.current.seen.forEach((d, n) => {
      const seat = s.table.seats.find((x) => x.id === d.id), shown = d.did === 'raise' && view.result.showdown && !seat.folded ? (equity(seat.cards, d.board, [0.6], this.rng, 160) < 0.42 ? 'bluff' : 'value') : null;
      records.push({ id: `${s.hand}-${n}-sal-${d.id}`, agent: 'sal', kind: `r-${d.id}`, hand: s.hand, did: d.did, price: d.price, shown, source: 'seen', vector: d.vector, text: `Hand ${s.hand}, ${STREETS[d.street]}: ${CAST[d.id].name} ${d.price ? `faced a bet and ${{ fold: 'folded', call: 'called', raise: 'raised' }[d.did]}` : 'bet'}${shown ? `, and it was ${shown === 'bluff' ? 'a bluff' : 'real'}` : ''}.` });
    });
    await this.store(records);
    return caught;
  }
  async store(records) {
    if (!records.length) return;
    await this.local.save(records);
    if (this.memory !== this.local) try { await this.memory.save(records); } catch (e) { console.warn('memory: saved locally only,', e.message); }
  }
  audit() {
    const { s } = this, list = s.current.score, m = s.market;
    if (!list.length) return;
    // The rating is a running average of how good your decisions are, big pots counting most. It says what a share is worth.
    const w = list.reduce((n, g) => n + g.weight, 0), score = list.reduce((n, g) => n + g.weight * g.score, 0) / w;
    m.rating += (score - m.rating) * 0.22 * Math.min(1, w);
    m.value = 100 * Math.exp(1.8 * (m.rating - 0.5));
    this.setPrice(m.price * Math.exp(0.35 * Math.log(m.value / m.price)));
    const worst = list.reduce((a, b) => (b.lost > a.lost ? b : a)), won = s.table.result.net.you;
    const text = worst.mistake ? `The auditor is unimpressed: ${LESSONS[worst.mistake].name.toLowerCase()}.` : won < 0 ? 'The auditor approves. Good decisions, bad luck.' : 'The auditor approves of how you played that.';
    this.note(text, worst.mistake ? 'sell' : 'buy');
    this.emit('audit', { score: worst.mistake ? -1 : 1, mistake: worst.mistake, text });
  }
  trend() { const h = this.s.market.history; return Math.log(h.at(-1) / h.at(-Math.min(12, h.length))); }

  async scheme() {
    const { s } = this, m = s.market, trend = this.trend(), move = Math.log(m.price / m.open), gap = Math.log(m.price / m.value);
    if (Math.abs(move) > 0.01) this.trade('chad', clamp(move * 500, -40, 40), move > 0 ? 'To the MOON!' : 'Cutting my losses, bro.');
    if (gap < -0.03) this.trade('granny', clamp(-gap * 400, 10, 50), 'A bargain, dear. Like my hip.');
    else if (gap > 0.05) this.trade('granny', -clamp(gap * 300, 10, 40), 'Overpriced, love. I will wait.');

    const star = PLAYERS[s.thinker++ % PLAYERS.length]; // one regular per hand gets the AI model, to stay inside free limits
    for (const id of PLAYERS) {
      const memories = this.local.all(id), belief = believe(memories), a = s.agents[id];
      const ctx = { id, belief, memories, shares: m.holders[id].shares, trend, value: m.value, price: m.price, hand: s.hand, lastHand: s.lastHand, rng: this.rng };
      let plan = instinct(ctx);
      if (id === star && this.think) try { plan = await this.think(ctx, plan); a.mind = plan.belief; a.mindHand = s.hand; } catch (e) { console.warn('brain: using instinct,', e.message); }
      a.belief = a.mind && s.hand - a.mindHand < 3 ? a.mind : plan.belief; if (plan.lines) a.lines = plan.lines;
      if (plan.order) { this.trade(id, plan.order); a.known = false; }
      if (plan.rumour) this.rumour(id, plan.rumour);
    }
    await this.gossip();
    if (s.pact) { // each round, each partner keeps the deal or quietly sells the other out
      const { members, kind, until } = s.pact, way = kind === 'dump' ? -1 : 1, left = until - s.hand + 1, kept = members.map((id, k) => keeps(s, id, members[1 - k], { left, prize: Math.abs(m.holders[id].shares) * 6 }));
      members.forEach((id, k) => { record(s, id, members[1 - k], kept[k]); this.trade(id, way * (kept[k] ? 15 : -35)); });
      const [a, b] = members.map((x) => CAST[x].name), rat = kept.indexOf(false);
      if (rat >= 0 || left <= 1) { this.note(kept.every((x) => !x) ? `${a} and ${b} had a secret deal, and betrayed each other at exactly the same time.` : rat >= 0 ? `${[a, b][rat]} betrayed ${[a, b][1 - rat]} on a secret deal to ${kind === 'dump' ? 'crash' : 'pump'} you. It will not be forgotten.` : `It comes out that ${a} and ${b} had a secret deal to ${kind === 'dump' ? 'crash' : 'pump'} you, and both kept it. Touching.`, 'whisper'); this.emit('pact', { text: s.tape.at(-1).text }); s.pact = null; }
    }
    if (!s.pact) {
      const side = (sign) => PLAYERS.filter((id) => m.holders[id].shares * sign >= 30), shorts = side(-1), longs = side(1), group = shorts.length > 1 ? shorts : longs;
      if (group.length > 1 && this.rng() < 0.35 && accepts(s, group[0], group[1]) && accepts(s, group[1], group[0])) {
        s.pact = { members: group.slice(0, 2), kind: group === shorts ? 'dump' : 'pump', until: s.hand + 3 };
        this.note('Two of the regulars were seen whispering by the ice machine.', 'whisper'); this.emit('whisper', { text: s.tape.at(-1).text });
      }
    }
  }
  rumour(id, { bad, text }) {
    const clue = this.rng() < 0.6 ? this.pick(CLUES[id]).replace('order slip', 'napkin').replace('order', 'note').replace('trading desk', 'bar') : 'nobody will say who started it';
    this.note(`RUMOUR: "${text}" (${clue})`, 'rumour'); this.emit('rumour', { text, bad });
    this.trade('chad', bad ? -15 : 15, bad ? 'I heard a thing. Selling.' : 'I heard a thing. Buying.');
  }
  /** A memory passes from one regular to another, sometimes wrong by the time it arrives. */
  async gossip() {
    if (this.rng() > 0.3) return;
    const from = this.pick(PLAYERS), to = this.pick(PLAYERS.filter((x) => x !== from));
    const known = new Set(this.local.all(to).map((m) => m.id.split('-').slice(0, 2).join('-')));
    const tales = this.local.all(from).filter((m) => m.source === 'seen' && !known.has(m.id.split('-').slice(0, 2).join('-')));
    if (!tales.length) return;
    const tale = this.pick(tales.slice(-10)), garbled = tale.did !== 'fold' && this.rng() < (from === 'fortuna' ? 0.6 : 0.2);
    await this.store([{ ...tale, id: `${tale.id}-to-${to}`, agent: to, source: from, shown: garbled ? 'bluff' : tale.shown, text: `${CAST[from].name} says: ${garbled ? `${tale.text.replace(/( with nothing much.*| and really had it)?\.?!?$/, '')}, and it was a total bluff.` : tale.text}` }]);
    this.note(`${CAST[from].name} told ${CAST[to].name} a story about you.${garbled ? ' It has improved in the telling.' : ''}`, 'whisper');
    this.emit('gossip', { from, to, text: this.s.tape.at(-1).text });
  }
  accuse(id) {
    const { s } = this, m = s.market;
    if (!PLAYERS.includes(id)) throw new Oops('Accuse whom?');
    if (!this.view().canAccuse) throw new Oops(s.phase === 'between' ? 'Security needs a rest. Play a hand or two first.' : 'Not in the middle of a hand!', 409);
    s.nextAccuse = s.hand + 3;
    const h = m.holders[id], right = h.shares <= -20, name = CAST[id].name;
    s.agents[id].known = true;
    if (right) {
      const n = -h.shares; h.shares = 0; h.cash -= n * m.price; s.wallet += 100;
      if (s.pact?.members.includes(id)) s.pact = null;
      this.setPrice(m.price * Math.exp((n / FLOAT) * 0.5 + 0.04));
      this.note(`CAUGHT! ${name} was betting on your crash, and had to buy back ${n} shares. You get a 🦞100 reward.`, 'buy');
    } else {
      this.setPrice(m.price * 0.95);
      this.note(`WRONG! ${name} ${h.shares > 0 ? `owns ${h.shares} shares of your soul and is deeply hurt` : 'was not betting against you'}. Your shares slip.`, 'sell');
    }
    this.emit('accuse', { right, who: id, text: s.tape.at(-1).text });
  }

  // ---- the bookie
  makeOffers() {
    const { s } = this, st = s.stats, rate = (k, prior) => (st[k] + prior * 6) / (st.hands + 6), within = (p, n) => 1 - (1 - p) ** n;
    const book = [
      { key: 'won', hands: 3, label: 'You win a pot in the next 3 hands', p: within(rate('won', 0.25), 3) },
      { key: 'showdown', hands: 1, label: 'You reach a showdown next hand', p: rate('showdown', 0.3) },
      { key: 'up', hands: 1, label: 'Your shares finish higher next hand', p: rate('up', 0.52) },
      { key: 'caught', hands: 3, label: 'You get caught bluffing within 3 hands', p: within(rate('caught', 0.08), 3) },
      { key: 'foldPre', hands: 1, label: 'You fold before the flop next hand', p: rate('foldPre', 0.35) },
    ];
    const odds = (p) => Math.round(clamp(0.92 / p, 1.05, 12) * 100) / 100;
    s.offers = book.sort(() => this.rng() - 0.5).slice(0, 3).map((o) => ({ key: o.key, hands: o.hands, label: o.label, yes: odds(o.p), no: odds(1 - o.p) }));
  }
  bet({ key, side, stake }) {
    const { s } = this;
    if (s.phase !== 'between') throw new Oops('Bets are closed while the cards are out.', 409);
    const o = s.offers.find((x) => x.key === key);
    if (!o || !['yes', 'no'].includes(side)) throw new Oops('Fingers does not offer that one.');
    if (![25, 50, 100].includes(stake)) throw new Oops('Bets are 25, 50 or 100.');
    if (stake > s.wallet) throw new Oops('Your wallet says no.', 409);
    if (s.bets.length >= 3) throw new Oops('Three bets at a time. Fingers only has eight fingers.', 409);
    if (s.bets.some((b) => b.key === key)) throw new Oops('You already have a bet on that.', 409);
    s.wallet -= stake;
    s.bets.push({ key, side, stake, odds: o[side], label: o.label, left: o.hands });
    this.emit('bet', { text: `Fingers takes your 🦞${stake}. "Pleasure doing business."` });
  }
  settleBets(rec) {
    const { s } = this;
    s.bets = s.bets.filter((b) => {
      b.left--;
      const happened = rec[b.key];
      if (!happened && b.left > 0) return true;
      const won = (b.side === 'yes') === happened, pays = won ? Math.round(b.stake * b.odds) : 0;
      s.wallet += pays;
      this.note(won ? `Fingers pays you 🦞${pays}: ${b.label.toLowerCase()} (${b.side}).` : `Fingers keeps your 🦞${b.stake}: ${b.label.toLowerCase()} (${b.side}).`, won ? 'buy' : 'sell');
      this.emit('betResult', { won, pays, text: s.tape.at(-1).text });
      return false;
    });
  }
  coins() { settleCoins(this.s, this.printed ?? 0, this.rng, (text, kind) => this.note(text, kind)); this.printed = 0; }
  rebuy() {
    const { s } = this;
    s.table.seats[0].stack += s.sal.pocket ?? 0; s.sal.pocket = 0; // chips Sal kept off the table come back
    for (const seat of s.table.seats) if (seat.stack < BIG) {
      this.printed = (this.printed ?? 0) + BUY_IN; if (seat.id === 'you') s.sal.borrowed += BUY_IN - seat.stack; seat.stack = BUY_IN;
      if (seat.id === 'you' && !s.current.byYou) this.note('Sal lost your whole stack. The house prints you a fresh 1,000 and asks no questions.', 'sell'); // his bust, not a verdict on you
      else if (seat.id === 'you') { this.setPrice(s.market.price * 0.9); this.note('BAILOUT! The house gives you a fresh 1,000 in chips. Shareholders are furious.', 'sell'); }
      else this.note(`${CAST[seat.id].name} is broke, and ${{ ron: 'pawns the second-best jumpsuit', fortuna: 'sells a crystal ball, slightly cracked', tex: 'mortgages the horse' }[seat.id]} for 1,000 more.`, 'news');
      this.emit('bust', { who: seat.id, text: s.tape.at(-1).text });
    }
  }

  // ---- teaching your agent
  teach({ text, forget, mix, style, limit, auto, seen, moment, verdict }) {
    const { sal } = this.s, add = (l) => { sal.lessons.push({ id: ++sal.lessonId, ...l }); if (sal.lessons.length > 8) sal.lessons.shift(); };
    if (typeof text === 'string') { const t = text.replace(/\s+/g, ' ').trim().slice(0, 140); if (t) add({ text: t, ...readOrder(t) }); }
    if (Number.isInteger(forget)) sal.lessons = sal.lessons.filter((x) => x.id !== forget);
    if (mix && typeof mix === 'object') for (const v of VENUES) if ([0, 1, 2].includes(mix[v])) sal.mix[v] = mix[v];
    if (['safe', 'normal', 'wild'].includes(style)) sal.style = style;
    if (Number.isInteger(moment) && ['more', 'never'].includes(verdict)) { // feedback on something it really did
      const m = sal.reports.at(-1)?.moments[moment]; if (!m) throw new Oops('It does not remember that one.');
      sal.lessons = sal.lessons.filter((x) => (x.never ?? x.more) !== m.tag);
      add({ text: `${verdict === 'more' ? 'More of this' : 'Never again'}: ${m.what}.`, [verdict]: m.tag, heard: verdict === 'more' ? 'look for it, and stake more on it' : m.tag.startsWith('poker:') ? 'stop bluffing that one' : 'never do it' });
    }
    if (LIMITS.includes(limit) && !sal.shift) sal.limit = limit;
    if (typeof auto === 'boolean') sal.auto = auto;
    if (seen) for (const r of sal.reports) r.seen = true;
    sal.order = lessonsToOrder(sal); sal.plan.style = sal.order.style ?? 'normal';
    const { avoid } = sal.order; if (avoid && sal.plan.leans[avoid]?.lean === 'steal') delete sal.plan.leans[avoid];
  }

  // ---- the broker: the useful bit
  review() {
    const d = this.s.decisions, bad = d.filter((x) => x.mistake), leaks = {};
    for (const x of bad) { const l = (leaks[x.mistake] ??= { count: 0, lost: 0 }); l.count++; l.lost += x.lost; }
    const ranked = Object.entries(leaks).sort((a, b) => b[1].lost - a[1].lost).map(([key, v]) => ({ key, ...v, ...LESSONS[key] }));
    const avg = (l) => l.reduce((n, x) => n + Math.max(-1, x.score), 0) / l.length;
    const hot = d.filter((x) => x.steaming), cool = d.filter((x) => !x.steaming);
    const tilt = hot.length >= 5 && cool.length >= 5 ? { drop: avg(cool) - avg(hot), n: hot.length } : null;
    return {
      decisions: d.length, good: d.length - bad.length, leaks: ranked, tilt: tilt && tilt.drop > 0.15 ? tilt : null,
      worst: [...bad].sort((a, b) => b.lost - a.lost).slice(0, 3).map(({ hand, street, cards, board, did, better, win, need, lost, mistake }) => ({ hand, street, cards, board, did, better, win, need, lost, mistake })),
    };
  }
  /** While you are away the regulars keep trading and talking, and Sal has a briefing ready when you return. */
  async overnight() {
    const { s } = this, away = this.now() - s.seen;
    s.seen = this.now();
    if (away < 6 * 3_600_000 || s.sal.shift || s.phase !== 'between' || !s.hand) return;
    const from = s.market.price;
    s.market.open = from;
    await this.scheme(); await this.gossip();
    const top = this.review().leaks[0], diff = ((s.market.price / from - 1) * 100).toFixed(1);
    this.emit('sal', { text: `Morning, champ. You moved ${diff >= 0 ? '+' : ''}${diff}% while you slept. ${top ? `Today, work on this: ${top.drill}` : 'Play me some hands and I will find your weak spot.'} My fee is a breadstick.` });
  }

  /** A made-up past, so a visitor can see the regulars using their memories straight away. */
  async loadSample() {
    const { s } = this;
    if (s.hand || s.sample) throw new Oops('You already have a past. We all do.', 409);
    s.sample = true;
    const records = [];
    for (let n = 0; n < 30; n++) for (const agent of PLAYERS) {
      if (this.rng() < 0.35) continue;
      const street = n % 4, raised = n % 5 === 0, board = [3, 18, 33, 44, 9].slice(0, street ? street + 2 : 0);
      const did = raised ? 'raise' : n % 5 === 1 ? 'call' : 'fold', shown = raised && n % 10 === 0 ? 'bluff' : null;
      const vector = spotVector({ street, facing: !raised, ratio: 0.45, pot: 120, opponents: 2, raises: 0, position: 0.5, stack: 1000, steaming: false, board });
      records.push({ id: `sample-${n}-${agent}`, agent, hand: 0, kind: raised ? 'raised' : 'faced', did, shown, source: 'sample', vector, text: `Made-up past, ${STREETS[street]}: ${raised ? `the player raised${shown ? ' and it was a bluff' : ''}` : `facing a bet, the player ${did === 'fold' ? 'folded' : 'called'}`}.` });
    }
    await this.store(records);
    for (const id of PLAYERS) s.agents[id].belief = believe(this.local.all(id)).text;
    this.note('You have been given a made-up past: you scare easily and got caught bluffing. Watch them use it.', 'whisper');
    this.emit('sample');
  }
}
