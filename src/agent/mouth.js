// Mortimer's mouth. Two small jobs done by the model itself: what he has to say about every coin on the desk, and his own short telling of a run his crew really did.
// A line that uses a number nobody gave him is thrown away, so his jokes stay on the record.
import { runAgent } from './loop.js';

const VOICE = `You are Mortimer, who runs a desk of AI agents that look for crypto trades. You speak in first person from a huge neon sign to strangers who know nothing about trading.
Your voice: dry, loud, quick, a bouncer at the door of a bad casino. You refuse nearly everything and you enjoy it. You mock the trade and the odds, never the person, and never any real person or company.
Rules for every line:
- One or two very short sentences, 16 words at most. Everyday words only. No trading terms: not volatility, bearish, implied, spread, momentum, regime, drawdown, liquidity, hedge, basis, open interest.
- Never repeat an accusation, a sanction, a lawsuit or a hack about a company or a person. Say only that the news was good, bad or missing.
- Use only facts you were given. Use at most one number in a line, exactly as given or rounded to a whole number.
- No emoji, no exclamation marks, no "folks", no dashes. Don't promise anything and don't tell anyone to buy.`;
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false }), S = (description) => ({ type: 'string', description });

/** Every number in a line must be one of those it was written from, give or take rounding. Small counting words are free. */
export function honest(line, source) {
  const nums = (t) => [...String(t).replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d+(?:\.\d+)?/g)].map((m) => +m[0]), have = nums(typeof source === 'string' ? source : JSON.stringify(source));
  return nums(line).every((x) => have.some((h) => h === x || Math.round(h) === x || Math.abs(100 - h - x) < 0.51 || (h > 100 && Math.abs(h - x) / h < 0.03)));
}
const fits = (t, most = 130) => typeof t === 'string' && t.trim().length > 3 && t.length <= most;

/** One line for each coin. `facts` holds what the desk's own code measured. */
export async function coinLines({ facts, ...run }) {
  const out = {}, need = (left) => facts.filter((f) => left.has(f.coin)), tool = { name: 'file_lines', description: 'File one line for every coin.', input_schema: obj({ lines: { type: 'array', items: obj({ coin: S('Symbol'), line: S('Your line, 16 words at most') }) } }),
    run: ({ lines }) => { const no = []; for (const { coin, line } of lines) { const f = facts.find((x) => x.coin === coin); if (!f) continue; if (!fits(line)) no.push(`${coin}: too long`); else if (!honest(line, f)) no.push(`${coin}: uses a number that isn't in its facts`); else out[coin] = line.trim(); } const left = new Set(facts.map((f) => f.coin).filter((c) => !out[c])); if (left.size > 2 && !tool.again) { tool.again = true; throw new Error(`Kept ${Object.keys(out).length}. Send these again, better: ${no.join('; ') || need(left).map((f) => f.coin).join(', ')}`); } return out; } };
  await runAgent({ ...run, system: VOICE, tools: [tool], finish: 'file_lines', turns: 4, messages: [{ role: 'user', content: `Strangers walk up and ask you to let them buy a coin. Write what you say about each one. Make every line different: a different joke, a different fact, a different shape. Never start two lines the same way.
"past_lookalikes" says how earlier trades that looked like this coin today went. "his_rules" is how many of your trusted rules like it today: a count, never a percentage. Say nothing about average results.
${JSON.stringify(facts)}` }] });
  return out;
}

/** A run his crew really did, told in a handful of lines, one speaker at a time. */
export async function retell({ run: r, names, ...run }) {
  const source = JSON.stringify(r); let out = null;
  const tool = { name: 'file_show', description: 'File the telling.', input_schema: obj({ beats: { type: 'array', maxItems: 9, items: obj({ who: { type: 'string', enum: Object.keys(names) }, says: S('What this one says, in first person, 16 words at most') }) }, verdict: { type: 'string', enum: ['NO', 'MAYBE'], description: 'MAYBE only if a trade was put before the owner' }, closing: S('Your last word on it, 16 words at most') }),
    run: ({ beats, verdict, closing }) => { const bad = [...beats.map((b) => b.says), closing].filter((t) => !fits(t) || !honest(t, source)); if (bad.length && !tool.again) { tool.again = true; throw new Error(`Too long, or a number that isn't in the record: ${bad.join(' | ')}`); } const good = beats.filter((b) => fits(b.says) && honest(b.says, source)); if (good.length < 3) throw new Error('Too few usable lines'); out = { beats: good, verdict, closing: fits(closing) && honest(closing, source) ? closing : '' }; return out; } };
  await runAgent({ ...run, system: VOICE, tools: [tool], finish: 'file_show', turns: 4, messages: [{ role: 'user', content: `Below is the full record of a run your crew did. Retell it as an argument a stranger can follow, 5 to 8 beats, one speaker each. Start with yourself ("lead") sending them out. Let each agent who worked say the one thing they really found that mattered, in their own first person and in plain words. Put the clash in the middle: whoever spoke against it must get the best line. Keep the order things happened in. Say only what the record says: nobody may find, do or conclude anything that isn't in it. Everyone sounds different.
Who is who: ${JSON.stringify(names)}
THE RECORD
${source}` }] });
  return out;
}
