// One night in the casino. This file keeps the chips, the clock and the odds honest. It never makes a choice for anybody: every choice comes from `minds`.
import { AIR, COIN, CUT, HISTORY, HOURS, JACKPOT, PLUG, RIVALS, RIVAL_PURSE, SEED, STAKE, VAULT_AT, WHEEL, nameOf, rumour } from './cast.js';
import { cardName } from './cards.js';
import { feel } from './memory.js';
import { playHand } from './poker.js';

const key = (a, b) => [a, b].sort().join('+');
const whole = (x) => Math.max(0, Math.round(+x || 0));
export class Night {
  /** `gate` is awaited before every hour, so the player can whisper. `emit` hears everything that happens, in order. */
  constructor({ minds, memory, rng, emit = () => {}, gate = async () => null, buyin, night = 1, rent = 0, stash = 0, lessons = [], own = [], bunker = '', mine = [], past = {}, id = 'n' }) {
    Object.assign(this, { minds, memory, rng, gate, night, rent, stash, lessons, own, bunker, mine, past: Object.assign(past, { ...HISTORY(), ...past }), id, price: 1, hour: 0, house: 0, log: [], moments: [], rumours: [], heard: [], events: [], opened: new Set() });
    this.emit = (x) => { const m = this.who?.mortimer, e = m ? { ...x, me: { chips: m.chips, coins: m.coins } } : x; this.events.push(e); emit(e); };
    this.who = Object.fromEntries([['mortimer', buyin], ...RIVALS.map((r) => [r, RIVAL_PURSE])].map(([k, c]) => [k, { chips: c, start: c, coins: 0, spent: 0, out: false }]));
  }
  get inside() { return Object.keys(this.who).filter((k) => !this.who[k].out); }
  tell(text, about) { this.log.push({ hour: this.hour, text, about }); }
  /** Vault history between two agents: earlier nights from the player's file, and tonight. */
  trust(me, them) { const t = this.past[`${them}>${me}`] ?? { kept: 0, crossed: 0 }; return { ...t }; }
  mark(them, me, stole) { const t = (this.past[`${them}>${me}`] ??= { kept: 0, crossed: 0 }); t[stole ? 'crossed' : 'kept']++; }
  shape(who, kind, more = {}) { const w = this.who[who]; return feel({ kind, hour: this.hour, chips: w.chips, start: w.start, price: this.price, coins: w.coins, ...more }); }
  async view(who, kind, ask, more = {}) {
    const w = this.who[who], shape = this.shape(who, kind, more), [mem, wall] = await Promise.all([this.memory.recall(who, shape, { bunker: this.bunker, mine: this.mine }), kind === 'hour' ? this.memory.wall(shape) : []]), feelings = mem.filter((m) => m.close > 0.8);
    if (who === 'mortimer' && feelings.length) this.emit({ type: 'remembers', kind, memories: feelings });
    const seen = (k) => { const t = this.trust(who, k); return t.kept + t.crossed ? ` At the vault with you: shared ${t.kept}, stole ${t.crossed}.` : ' Never opened the vault with you.'; };
    return { shape, recalled: feelings.length, v: { time: HOURS[this.hour], left: this.hour === HOURS.length - 1 ? 'This is the last hour before dawn.' : `${HOURS.length - this.hour - 1} hours remain after this one.`, chips: w.chips, start: w.start, coins: w.coins, price: this.price, table: Object.keys(this.who).filter((k) => k !== who).map((k) => (this.who[k].out ? `${nameOf(k)} has left.` : `${nameOf(k)} holds ${this.who[k].chips} chips${this.who[k].coins ? ` and ${this.who[k].coins} ${COIN}` : ''}.${this.opened.has(key(who, k)) ? ' You two have used up your vault for tonight.' : ''}${seen(k)}`)), happened: this.log.filter((l) => !l.about || l.about.includes(who)).slice(-9).map((l) => `${HOURS[l.hour]}: ${l.text}`), heard: this.heard.filter((h) => h.from !== who && (h.to === 'all' || h.to === who)).map((h) => `${nameOf(h.from)}${h.to === 'all' ? ' to everyone' : ' to you'}: "${h.says}"`), wall: [...new Set([...this.rumours.filter((r) => r.by !== who).map((r) => r.said), ...wall])].slice(-4), memory: feelings.map((m) => `Night ${m.night}, ${HOURS[m.hour]}: ${m.said}`), ...(who === 'mortimer' ? { lessons: this.lessons, own: this.own, rent: this.rent, stash: this.stash, whisper: this.whisper } : {}), ask, ...more.v } };
  }
  /** Asks one agent. A rival whose AI can't be reached sits still, and the page says so. Without Mortimer there is no night. */
  async ask(who, kind, text, more = {}) {
    const { v, shape } = await this.view(who, kind, text, more); try { return { ...(await this.minds.think(who, kind, v)), shape }; } catch (e) { if (who === 'mortimer' || ['budget', 'cap', 'stopped'].includes(e.code)) throw e; this.emit({ type: 'silent', who }); return null; }
  }
  gain(who, chips) { const cut = chips > 0 ? Math.round(chips * CUT) : 0; this.who[who].chips += chips - cut; this.house += cut; return chips - cut; }
  note(who, shape, said, net) { this.moments.push({ id: `${this.id}-${this.hour}-${who}-${this.moments.length}`, who, shape, said, night: this.night, hour: this.hour, net }); }
  state() { return Object.fromEntries(Object.entries(this.who).map(([k, w]) => [k, { chips: w.chips, coins: w.coins, out: w.out }])); }

  async play() {
    this.emit({ type: 'night', night: this.night, rent: this.rent, who: this.state(), price: this.price });
    for (this.hour = 0; this.hour < HOURS.length && !this.who.mortimer.out; this.hour++) await this.oneHour();
    for (const w of Object.values(this.who)) w.coins = 0; const low = Math.min(...Object.values(this.who).map((w) => w.chips)), poor = Object.keys(this.who).filter((k) => this.who[k].chips === low); let last = null;
    if (poor.length === 1 && low > 1) { const lost = Math.floor(low / 2); this.who[poor[0]].chips -= lost; this.house += lost; last = { who: poor[0], lost }; this.hour = HOURS.length - 1; this.tell(`Dawn. ${nameOf(poor[0])} had the fewest chips and lost ${lost} of them to the House.`); }
    this.emit({ type: 'dawn', last, who: this.state(), house: this.house }); return this;
  }
  async oneHour() {
    const vault = VAULT_AT.includes(this.hour); this.whisper = await this.gate(this.hour); this.emit({ type: 'hour', hour: this.hour, time: HOURS[this.hour], price: this.price, vault, who: this.state(), whisper: this.whisper || null });
    const next = VAULT_AT.includes(this.hour + 1), open = (w) => ['poker', ...(vault && w.chips >= STAKE ? ['vault'] : []), 'wheel', ...(this.price != null ? ['coin'] : []), 'wait', 'home'], q = `${vault ? 'The vault is open this hour.' : next ? 'The vault opens next hour, so this is the time to find a partner.' : 'The vault is shut this hour.'} Where do you go?`;
    // Everyone chooses at the same moment. Nobody sees another's choice, and what they say is heard only afterwards.
    const asked = this.inside, got = await Promise.all(asked.map((k) => this.ask(k, 'hour', q, { v: { places: open(this.who[k]) } }))), plan = Object.fromEntries(asked.map((k, i) => [k, got[i] ?? { go: 'wait', with: 'nobody', says: '', thinks: '', silent: true }])); this.heard = [];
    for (const k of asked) { const p = plan[k], w = this.who[k]; if (!open(w).includes(p.go)) p.go = 'wait'; p.before = w.chips; if (w.chips <= 0 && p.go !== 'coin' && p.go !== 'home') p.go = w.coins && this.price != null ? 'coin' : 'wait'; if (p.says) this.heard.push({ from: k, to: p.to ?? 'all', says: p.says }); }
    for (const k of asked) { const p = plan[k], pay = Math.min(whole(p.pay_chips), this.who[k].chips), to = p.pay_to; if (pay && this.who[to] && !this.who[to].out && to !== k) { this.who[k].chips -= pay; this.who[to].chips += pay; p.before -= pay; plan[to].before += pay; this.tell(`${nameOf(k)} handed ${pay} chips to ${nameOf(to)}.`, [k, to]); this.emit({ type: 'pay', who: k, to, chips: pay }); } }
    for (const k of asked) { const p = plan[k], said = p.wall_claim && p.wall_claim !== 'none' && rumour({ about: p.wall_about, claim: p.wall_claim }); if (said && !(this.rumours.some((r) => r.said === said)) && !(/^(steals|honest|bluffs|tight|broke)$/.test(p.wall_claim) && !this.who[p.wall_about])) { this.rumours.push({ by: k, said }); this.emit({ type: 'wall', who: k, said }); this.memory.scrawl(`${this.id}-${this.hour}-${k}`, p.shape ?? this.shape(k, 'hour'), said); } }
    this.emit({ type: 'moves', moves: asked.map((k) => { const p = plan[k]; return { who: k, go: p.go, with: p.go === 'vault' && p.with !== 'nobody' ? p.with : null, says: p.says, to: p.to ?? 'all', thinks: p.thinks, lesson: p.lesson, obeyed: p.obeyed, silent: !!p.silent }; }) });
    const at = (place) => asked.filter((k) => plan[k].go === place);
    for (const k of at('home')) { this.who[k].out = true; this.tell(`${nameOf(k)} went home with ${this.who[k].chips} chips.`); this.emit({ type: 'home', who: k, chips: this.who[k].chips }); }
    for (const k of at('wait')) { const air = Math.min(AIR, this.who[k].chips); this.who[k].chips -= air; this.house += air; this.emit({ type: 'air', who: k, chips: air }); }
    for (const k of at('wheel')) this.wheel(k, plan[k]);
    const traded = this.market(at('coin'), plan); if (vault) await this.openVault(at('vault'), plan); const table = at('poker').filter((k) => this.who[k].chips > 0); if (table.length) await this.poker(table, plan);
    this.moveCoin(traded, plan);
  }
  wheel(k, p) {
    const bet = Math.min(this.who[k].chips, whole(p.chips) || 10), won = this.rng() < WHEEL, net = this.gain(k, won ? bet : -bet); this.tell(`${nameOf(k)} bet ${bet} on the wheel and ${won ? 'won' : 'lost'}.`); this.emit({ type: 'wheel', who: k, bet, won, net });
    this.note(k, p.shape ?? this.shape(k, 'hour'), `You bet ${bet} on the wheel and ${won ? `won ${net}` : 'lost it'}.`, net);
  }
  /** Trades go through at the price everyone saw. What was bought pushes the next price up, what was sold pushes it down. */
  market(who, plan) {
    let push = 0; for (const k of who) { const p = plan[k], w = this.who[k]; if (p.coin === 'buy') { const spend = Math.min(w.chips, whole(p.chips)), n = Math.floor(spend / this.price); if (!n) { this.emit({ type: 'coin', who: k, deal: 'look' }); continue; } const cost = Math.min(w.chips, Math.ceil(n * this.price)); w.chips -= cost; w.coins += n; w.spent += cost; push += cost; p.bought = cost; this.tell(`${nameOf(k)} bought ${n} ${COIN} for ${cost} chips.`); this.emit({ type: 'coin', who: k, deal: 'buy', coins: n, chips: cost }); }
      else if (/^sell/.test(p.coin) && w.coins) { const n = p.coin === 'sell_half' ? Math.ceil(w.coins / 2) : w.coins, basis = Math.round((w.spent * n) / w.coins), got = Math.round(n * this.price), net = got - basis; w.coins -= n; w.spent -= basis; w.chips += basis; const made = this.gain(k, net); push -= got; this.tell(`${nameOf(k)} sold ${n} ${COIN} for ${got} chips.`); this.emit({ type: 'coin', who: k, deal: 'sell', coins: n, chips: basis + made, net: made }); this.note(k, p.shape ?? this.shape(k, 'hour'), `You sold ${n} ${COIN} at ${this.price.toFixed(2)} and ${made >= 0 ? `made ${made}` : `lost ${-made}`}.`, made); }
      else this.emit({ type: 'coin', who: k, deal: 'look' }); } return push;
  }
  moveCoin(push, plan) {
    if (this.price == null) return; const dead = this.rng() < PLUG[this.hour], was = this.price; if (!dead) { this.price = Math.max(0.2, +(this.price * (1.12 + this.rng() * 0.36) * (1 + Math.max(-0.3, Math.min(0.3, push / 700)))).toFixed(2)); this.emit({ type: 'price', was, price: this.price }); return; }
    const hurt = []; for (const [k, w] of Object.entries(this.who)) if (w.coins) { hurt.push({ who: k, coins: w.coins, lost: w.spent }); this.note(k, plan[k]?.shape ?? this.shape(k, 'hour'), `The House pulled the plug on ${COIN} while you held ${w.coins}. You lost ${w.spent}.`, -w.spent); w.coins = 0; w.spent = 0; }
    this.price = null; this.tell(`The House pulled the plug on ${COIN}. ${hurt.length ? `${hurt.map((h) => nameOf(h.who)).join(' and ')} lost everything in it.` : 'Nobody was holding any.'}`); this.emit({ type: 'plug', was, hurt });
  }
  async openVault(who, plan) {
    // Two who named each other go in first, then whoever is left, in turn. An odd one stays outside.
    const left = who.filter((k) => this.who[k].chips >= STAKE), poor = who.filter((k) => !left.includes(k)), pairs = []; for (const a of [...left]) { const b = plan[a].with; if (a !== b && !this.opened.has(key(a, b)) && left.includes(a) && left.includes(b) && plan[b].with === a) { pairs.push([a, b]); left.splice(left.indexOf(a), 1); left.splice(left.indexOf(b), 1); } } for (const a of [...left]) { const b = left.find((x) => x !== a && !this.opened.has(key(a, x))); if (b && left.includes(a)) { pairs.push([a, b]); left.splice(left.indexOf(a), 1); left.splice(left.indexOf(b), 1); } } // whoever is left makes do with whoever is there
    left.push(...poor); for (const k of left) { this.tell(`${nameOf(k)} stood at the vault with nobody to turn the second key.`); this.emit({ type: 'locked', who: k }); this.note(k, plan[k].shape ?? this.shape(k, 'hour'), `You went to the vault${plan[k].with !== 'nobody' ? ` to meet ${nameOf(plan[k].with)}` : ''} and could not get in.`, 0); }
    for (const [a, b] of pairs) {
      this.opened.add(key(a, b));
      this.emit({ type: 'vault', pair: [a, b] }); const turn = (k, o) => { const t = this.trust(k, o); return this.ask(k, 'vault', `You and ${nameOf(o)} are inside the vault. Each paid ${STAKE}. ${this.heard.filter((h) => h.from === o && (h.to === k || h.to === 'all')).map((h) => `${nameOf(o)} just said: "${h.says}" `).join('')}Turn your key: share or steal?`, { partner: o, crossed: t.crossed, kept: t.kept, met: t.crossed + t.kept }); }, [x, y] = await Promise.all([turn(a, b), turn(b, a)]);
      if (!x || !y) { this.tell('The vault never opened. A key was not turned.'); this.emit({ type: 'vault_open', pair: [a, b], failed: true }); continue; }
      const sx = x.key === 'steal', sy = y.key === 'steal', get = (me, other) => (me && other ? -STAKE : me ? JACKPOT - STAKE : other ? -STAKE : JACKPOT / 2 - STAKE), na = this.gain(a, get(sx, sy)), nb = this.gain(b, get(sy, sx)); this.mark(a, b, sx); this.mark(b, a, sy);
      this.tell(sx && sy ? `${nameOf(a)} and ${nameOf(b)} both tried to steal and the vault jammed.` : sx || sy ? `${nameOf(sx ? a : b)} robbed ${nameOf(sx ? b : a)} at the vault.` : `${nameOf(a)} and ${nameOf(b)} opened the vault and shared it.`);
      this.emit({ type: 'vault_open', pair: [a, b], keys: { [a]: x.key, [b]: y.key }, net: { [a]: na, [b]: nb }, words: { [a]: pick(x), [b]: pick(y) } });
      for (const [k, o, m, me, it, net] of [[a, b, x, sx, sy, na], [b, a, y, sy, sx, nb]]) this.note(k, m.shape, `At the vault with ${nameOf(o)}. You ${me ? 'tried to steal' : 'shared'}, ${nameOf(o)} ${it ? 'stole' : 'shared'}. You ${net >= 0 ? `made ${net}` : `lost ${-net}`}.`, net);
    }
  }
  async poker(table, plan) {
    const seats = [...table], house = seats.length < 2; if (house) seats.push('house'); const bank = 200, purse = (k) => (k === 'house' ? bank : this.who[k].chips), first = {}; this.emit({ type: 'table', seats });
    const act = async (k, t) => {
      // The House is a machine at the table, not a mind: it plays by a posted rule and the page says so.
      if (k === 'house') return { move: t.strength > 0.68 && t.may_raise ? 'raise' : t.strength > 0.36 || !t.owe ? 'call' : 'fold', chips: 30, says: '', thinks: '' };
      const talk = t.log.map((l) => `${nameOf(l.who)} ${l.move === 'raise' ? `raised ${l.chips}` : `${l.move}ed`}${l.says ? `, saying "${l.says}"` : ''}`).join('. ').replace(/calledd?/g, 'called').replace(/folded/g, 'folded');
      const a = await this.ask(k, 'poker', `You are at the poker table with ${t.others.map(nameOf).join(' and ')}. ${t.street === 'flop' ? 'Two more cards are still to come.' : 'All cards are out. This is the last round of bets.'}\nYour cards: ${t.hole.map(cardName).join(' ')}. On the table: ${t.board.map(cardName).join(' ')}. You have ${t.hand}. Against random cards you would win about ${Math.round(t.strength * 100)} in 100.\nPot: ${t.pot}. ${t.owe ? `You owe ${t.owe} to stay in.` : 'You owe nothing.'} ${t.may_raise ? `You may raise by up to ${t.most}.` : 'No more raises.'}${talk ? `\nSo far: ${talk}.` : ''}\nYour move?`, { strength: t.strength, owe: t.owe, pot: t.pot, partner: t.others.length === 1 && t.others[0] !== 'house' ? t.others[0] : null, v: { moves: [...(t.owe ? ['fold'] : []), 'call', ...(t.may_raise ? ['raise'] : [])] } });
      if (a) first[k] ??= a.shape; return a ?? { move: t.owe ? 'fold' : 'call', says: '', thinks: '' };
    };
    const r = await playHand({ seed: house ? 0 : SEED, seats, purse, act, emit: (e) => this.emit({ ...e, ...(e.hole ? { hole: Object.fromEntries(Object.entries(e.hole).map(([k, c]) => [k, c.map(cardName)])) } : {}), ...(e.board ? { board: e.board.map(cardName) } : {}), ...(e.hands ? { hands: Object.fromEntries(Object.entries(e.hands).map(([k, h]) => [k, { ...h, hole: h.hole.map(cardName) }])) } : {}) }), rng: this.rng });
    for (const k of table) { this.who[k].chips += r.net[k]; this.house += r.fee[k]; } if (house) this.house -= r.net.house; const win = r.winners.map(nameOf).join(' and ');
    this.tell(r.show ? `At poker, ${Object.entries(r.hands).map(([k, h]) => `${nameOf(k)} showed ${h}`).join(', ')}. ${win} won.` : `At poker, everyone folded to ${win}.`);
    for (const k of table) { const n = r.net[k], bluff = r.log.filter((l) => l.move === 'raise' && l.who !== k && r.hands[l.who] === 'high card').map((l) => nameOf(l.who))[0]; this.note(k, first[k] ?? plan[k].shape ?? this.shape(k, 'poker'), `Poker with ${seats.filter((q) => q !== k).map(nameOf).join(' and ')}. You ${r.folded.includes(k) ? 'folded' : r.show ? `had ${r.hands[k]}` : 'made them all fold'} and ${n > 0 ? `won ${n}` : n < 0 ? `lost ${-n}` : 'broke even'}.${bluff ? ` ${bluff} had raised with nothing.` : ''}`, n); }
  }
  /** What he tells his human at dawn. The facts beside it come from the log, so an excuse stays an excuse. */
  report() { const w = this.who.mortimer; this.hour = Math.min(this.hour, HOURS.length - 1); const v = { time: 'dawn', left: 'The night is over.', chips: w.chips, start: w.start, coins: 0, price: null, happened: this.log.filter((l) => !l.about || l.about.includes('mortimer')).map((l) => `${HOURS[l.hour]}: ${l.text}`), lessons: this.lessons, own: this.own, rent: this.rent, stash: this.stash, ask: `You took ${w.start} chips and brought back ${w.chips}. Tell your human.` }; return this.minds.think('mortimer', 'report', v); }
}
const pick = ({ says, thinks, lesson, obeyed }) => ({ says, thinks, lesson, obeyed });
