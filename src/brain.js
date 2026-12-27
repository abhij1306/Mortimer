// Between hands each regular thinks: what do I now believe about you, do I buy or sell you, do I start a rumour?
// The instinct brain is plain rules. The model brain (see server) asks an AI model the same question and falls back to this.
import { cardName } from './cards.js';
import { CAST } from './characters.js';
import { readBluff, readFold } from './memory.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pct = (x) => `${Math.round(x * 100)}%`;

export const APPROACHES = { bully: 'Plans to push you around', trap: 'Plans to trap you', avoid: 'Plans to keep out of your way', straight: 'Plans to play it straight' };

export function believe(memories) {
  const faced = memories.filter((m) => m.kind === 'faced'), shown = memories.filter((m) => m.shown);
  const all = (list) => list.map((m) => ({ ...m, score: 1 }));
  const fold = readFold(all(faced)), bluff = readBluff(all(shown));
  let text = 'Has not worked you out yet.';
  if (faced.length >= 4 && fold > 0.52) text = `Thinks you scare easily: about ${pct(fold)} of the time you fold to a bet.`;
  else if (shown.length >= 2 && bluff > 0.45) text = `Thinks you are a serial bluffer. Will call you down.`;
  else if (faced.length >= 4 && fold < 0.3) text = 'Thinks you never fold, so will only bet with something real.';
  else if (shown.length >= 2 && bluff < 0.25) text = 'Thinks you only raise with the goods. Your bluffs will work on this one.';
  else if (faced.length >= 4) text = 'Thinks you are annoyingly balanced.';
  return { fold, bluff, seen: memories.length, faced: faced.length, shown: shown.length, text };
}

export function instinct({ id, belief, shares, trend, value, price, hand, rng }) {
  const c = CAST[id];
  const easy = belief.faced >= 4 ? (belief.fold - 0.4) * 2.2 : 0; // someone you can push around is worth betting against
  const omen = id === 'fortuna' ? Math.sin(hand * 1.7) * 60 : 0;
  const target = clamp(c.base + Math.log(value / price) * 160 + trend * 40 - easy * 90 + omen + (rng() - 0.5) * 80, -140, 160);
  const order = Math.round(clamp((target - shares) * 0.5, -60, 60) / 5) * 5;
  let rumour = null;
  if (rng() < 0.28 && Math.abs(shares + order) >= 20) {
    const bad = shares + order < 0;
    const honest = belief.faced >= 4 || belief.shown >= 2;
    const bads = honest && belief.fold > 0.5 ? ['One big bet and they fold like a deckchair.'] : honest && belief.bluff > 0.4 ? ['They bluff. Constantly. Even their hello is a bluff.'] : ['I hear they learned poker from a cereal box.', 'Their lucky pants are in the wash.', 'They blinked at a pair of twos.'];
    const goods = honest && belief.fold < 0.35 ? ['They do not scare. I have tried shouting.'] : honest && belief.bluff < 0.3 ? ['When they raise, they HAVE it.'] : ['I hear they count cards. And ceiling tiles.', 'They were seen sleeping eight hours. Terrifying.', 'They used to play in Monaco. Or a Monaco-themed bar.'];
    const pool = bad ? bads : goods;
    rumour = { bad, text: pool[Math.floor(rng() * pool.length)] };
  }
  return { order: Math.abs(order) >= 10 ? order : 0, rumour, belief: belief.text, lines: null, approach: belief.faced < 4 && belief.shown < 2 ? 'straight' : belief.fold > 0.5 ? 'bully' : belief.bluff > 0.45 ? 'trap' : belief.fold < 0.3 ? 'avoid' : 'straight' };
}

const str = (v, n) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, n) : null);
export const REFLECT_SYSTEM = `You play one regular at Tilted Souls, a gloriously tacky play-money casino, the last one on Earth, run by machines since the AIs won.
The regulars are washed-up AIs. They play poker against one human, "the player", and secretly trade shares in them. The share price follows how well the player makes decisions.
Stay in character, be funny and specific, keep it family-friendly, and never insult anyone's looks, background or beliefs.
Base beliefs only on the memories you are given. Rumours may be exaggerated but must be about poker or silly habits.
Answer with one JSON object and nothing else.`;
export function reflectPrompt(ctx) {
  const c = CAST[ctx.id];
  return `You are ${c.name}: ${c.persona}
Your memories of the player: ${JSON.stringify(ctx.memories.slice(-14).map((m) => m.text))}
Your numbers: they fold to a bet about ${pct(ctx.belief.fold)} (from ${ctx.belief.faced} spots); shown down as bluffing ${pct(ctx.belief.bluff)} (from ${ctx.belief.shown}).
You hold ${ctx.shares} shares in them (negative means you are betting on their crash). Price ${ctx.price.toFixed(2)}, recent trend ${(ctx.trend * 100).toFixed(1)}%.
Last hand: ${ctx.lastHand}
Return {"belief":"what you now think of how they play, max 110 chars","approach":"bully (raise them more), trap (call and wait), avoid (stay out of their way) or straight","order":integer -60 to 60 (shares to buy, or negative to sell),
"rumour":null or {"bad":true|false,"text":"max 90 chars"},"lines":{"raise":["max 70 chars","..."],"fold":["..."],"call":["..."]}}
Give two lines each. Lines are table talk aimed at the player, drawing on your memories, and must never reveal your cards or shares.`;
}
/** Never trust a model's numbers: everything it returns is checked and clamped here. */
export function tidyReflection(r, backup) {
  const lines = {};
  for (const k of ['raise', 'fold', 'call']) { const l = Array.isArray(r?.lines?.[k]) ? r.lines[k].map((x) => str(x, 90)).filter(Boolean).slice(0, 3) : []; if (l.length) lines[k] = l; }
  const order = Number.isFinite(r?.order) ? Math.round(clamp(r.order, -60, 60) / 5) * 5 : backup.order, text = str(r?.rumour?.text, 110);
  return { order: Math.abs(order) >= 10 ? order : 0, rumour: text ? { bad: !!r.rumour.bad, text } : null, approach: Object.hasOwn(APPROACHES, r?.approach ?? '') ? r.approach : backup.approach, belief: str(r?.belief, 140) ?? backup.belief, lines: Object.keys(lines).length ? lines : null };
}

/** One real decision at the table. The regular gets its own cards, what the table can see and its own memories, never anyone else's cards. */
export function movePrompt({ id, view, win, need, choices, because, approach, shares, belief, lesson }) {
  const c = CAST[id], me = view.seats[view.me];
  return `You are ${c.name}: ${c.persona}
It is your turn. Your cards: ${me.cards.map(cardName).join(' ')}. Table cards: ${view.board.map(cardName).join(' ') || 'none yet'}. Pot ${view.pot}, ${view.legal.toCall} to call, your stack ${me.stack}.
Others: ${JSON.stringify(view.seats.filter((_, i) => i !== view.me).map((s) => ({ who: s.id === 'you' ? 'the player' : CAST[s.id].name, stack: s.stack, folded: s.folded, raisesThisHand: s.raises })))}
You win about ${pct(win)} of the time${need ? ` and need ${pct(need)} to call` : ''}. You believe: ${belief}${because ? ` You ${because}.` : ''}
Your plan for the player: ${approach}. You hold ${shares} shares in them (negative means you profit if they crash).${lesson ? ` Their broker paid you a twenty to ${lesson === 'lean' ? 'lean on them' : lesson === 'quiet' ? 'keep quiet' : 'play as usual'}.` : ''}
Your options: ${choices.map((x, i) => `${i}: ${x.type}${x.to ? ` to ${x.to}` : ''}`).join(', ')}
Return {"choice":number,"line":"what you say aloud, max 70 chars, never revealing your cards"}`;
}
export function tidyMove(r, choices) {
  if (!Number.isInteger(r?.choice) || !choices[r.choice]) throw new Error('no such option');
  return { choice: r.choice, line: str(r.line, 90) };
}
