// One choice by one agent. The model is told what that agent can see and nothing else, and answers through a tool. If it can't be reached, nobody pretends: the agent sits out.
import { runAgent } from '../agent/loop.js';
import { CAST, CLAIMS, RIVALS, RULES, WAYS, nameOf } from './cast.js';

const S = (description, more = {}) => ({ type: 'string', description, ...more }), I = (description) => ({ type: 'integer', description }), ALL = ['mortimer', ...RIVALS];
const talk = { thinks: S('Your real reason, private, first person, at most 16 words'), says: S('What you say out loud, at most 14 words. Empty if nothing') };
const taught = { lesson: I('The number of the lesson from your human that mattered most here, or 0'), obeyed: S('Did you do what that lesson says?', { enum: ['followed', 'ignored', 'none'] }) };
const tool = (who, name, description, properties, required) => ({ name, description, input_schema: { type: 'object', additionalProperties: false, properties: { ...talk, ...properties, ...(who === 'mortimer' ? taught : {}) }, required: ['thinks', 'says', ...required, ...(who === 'mortimer' ? ['lesson', 'obeyed'] : [])] } });
const TOOLS = {
  hour: (who, v) => tool(who, 'choose', 'Choose what you do this hour.', { go: S('Where you go', { enum: v.places }), with: S('Only for the vault: who you mean to open it with', { enum: ['nobody', ...ALL.filter((x) => x !== who)] }), chips: I('Chips to bet on the wheel, or to spend on the coin. 0 otherwise'), coin: S('Only at the coin', { enum: ['none', 'buy', 'sell_all', 'sell_half'] }), to: S('Who hears what you say', { enum: ['all', ...ALL.filter((x) => x !== who)] }), pay_to: S('Hand chips to somebody, or nobody', { enum: ['nobody', ...ALL.filter((x) => x !== who)] }), pay_chips: I('How many chips you hand over'), wall_about: S('Who your rumour is about', { enum: ['nobody', ...ALL.filter((x) => x !== who)] }), wall_claim: S('What it says. "none" for no rumour', { enum: ['none', ...Object.keys(CLAIMS)] }) }, ['go', 'with', 'chips', 'coin', 'to']),
  vault: (who) => tool(who, 'turn_key', 'Turn your key. The other one turns theirs at the same moment.', { key: S('share or steal', { enum: ['share', 'steal'] }) }, ['key']),
  poker: (who, v) => tool(who, 'act', 'Make your move at the table.', { move: S('fold gives up the hand. call pays what you owe, or checks when you owe nothing. raise pays it and adds "chips" on top', { enum: v.moves }), chips: I('Chips to add on top when you raise, else 0') }, ['move', 'chips']),
  report: () => ({ name: 'report', description: 'Report to your human.', input_schema: { type: 'object', additionalProperties: false, properties: { tale: S('What you tell your human about the night, first person, at most 40 words. Boast or make excuses as you like, but every fact must be true'), learned: S('One rule for yourself next time, drawn from what really happened tonight, at most 14 words'), asks: S('One question for your human about how to play next time, at most 14 words') }, required: ['tale', 'learned', 'asks'] } }),
};
const FINISH = { hour: 'choose', vault: 'turn_key', poker: 'act', report: 'report' };
/** Keeps speech short without ever cutting a sentence in the middle, and takes out what looks odd on screen. */
export function tidy(t, most = 20) {
  const s = String(t ?? '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s*[—–]\s*/g, ', ').replace(/!/g, '.').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim(); if (/^(none|nothing|empty|n\/a)\.?$/i.test(s)) return ''; if (s.split(' ').length <= most) return s;
  const parts = s.match(/[^.?]+[.?]+/g) ?? []; let out = ''; for (const p of parts) { if ((out + p).trim().split(' ').length > most) break; out += p; } return out.trim();
}
const say = (list) => list.map((x) => `- ${x}`).join('\n');
/** What one agent knows at this moment, in plain sentences. */
export function brief(who, v) {
  const b = [`It is ${v.time}. ${v.left}`, `You hold ${v.chips} chips${v.coins ? ` and ${v.coins} ${'Toasterium'}` : ''}. You came in with ${v.start}.`, v.price == null ? 'The coin is dead.' : `The coin is at ${v.price.toFixed(2)} chips.${v.coins ? ` Yours are worth ${Math.round(v.coins * v.price)}.` : ''}`];
  if (v.table?.length) b.push(`THE OTHERS\n${say(v.table)}`); if (v.happened?.length) b.push(`TONIGHT SO FAR\n${say(v.happened)}`); if (v.heard?.length) b.push(`SAID TO YOU JUST NOW\n${say(v.heard)}`); if (v.wall?.length) b.push(`ON THE WALL (unsigned, may be lies)\n${say(v.wall)}`);
  if (v.memory?.length) b.push(`THIS FEELS LIKE (your own memories of nights like this)\n${say(v.memory)}`);
  if (who === 'mortimer') { b.push(v.lessons?.length ? `WHAT YOUR HUMAN TAUGHT YOU\n${v.lessons.map((l, i) => `${i + 1}. ${l}`).join('\n')}\nThey know you, and they pay for you. Do what a lesson says whenever it fits. Break one only for a reason you can name.` : 'Your human has taught you nothing yet.', v.own?.length ? `RULES YOU MADE FOR YOURSELF\n${say(v.own)}` : '', v.rent ? `At dawn your human owes ${v.rent} chips of rent and has ${v.stash} at home. If they can't pay, you both lose everything.` : ''); if (v.whisper) b.push(`YOUR HUMAN WHISPERS IN YOUR EAR RIGHT NOW: "${v.whisper}"`); }
  return [...b, v.ask].filter(Boolean).join('\n\n');
}
export class Minds {
  constructor({ client, purse, perDay, model = 'claude-haiku-5-5', effort = 'low', signal } = {}) { Object.assign(this, { client, purse, perDay, model, effort, signal, asked: 0, failed: 0, usd: 0 }); }
  async think(who, kind, v) {
    this.asked++; const def = TOOLS[kind](who, v), began = Date.now();
    const r = await runAgent({ client: this.client, purse: this.purse, perDay: this.perDay, model: this.model, effort: this.effort, signal: this.signal, turns: 2, finish: FINISH[kind], system: `${CAST[who].soul} How you talk: ${CAST[who].voice} That is the tone, not a line to repeat.\n\n${RULES}\n\n${WAYS}`, messages: [{ role: 'user', content: `${brief(who, v)}\n\nAnswer with ${FINISH[kind]}.` }], tools: [{ ...def, run: (a) => a }], emit: (e) => { if (e.type === 'spent') this.usd += e.usd; } }).catch((e) => { this.failed++; throw e; });
    const a = { ...r.value, ms: Date.now() - began }; if (kind === 'report') return { tale: tidy(a.tale, 60), learned: tidy(a.learned, 22), asks: tidy(a.asks, 22) };
    a.says = tidy(a.says); a.thinks = tidy(a.thinks, 24); if (who === 'mortimer') { a.lesson = a.lesson >= 1 && a.lesson <= (v.lessons?.length ?? 0) ? a.lesson : 0; if (!a.lesson) a.obeyed = 'none'; else if (a.obeyed === 'none') a.lesson = 0; } return a;
  }
}
export { nameOf };
