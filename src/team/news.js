import { SYSTEM, str } from './people.js';
const WORTH = [[/ahead of its own forecast|biggest order|debt early|ahead of schedule/i, 0.8], [/below its own forecast|loses a major|hole in its accounts|halts a factory/i, -0.9]];

/** Khabri's own reading: only exchange filings count as facts. */
export function plainReading(items) {
  if (!items) return { mood: 0, say: 'I have no news source tonight, so I know nothing. Please do not mistake that for good news.', tips: 0, facts: 0 };
  const facts = items.filter((n) => n.source === 'Exchange filing'), tips = items.filter((n) => n.source === 'WhatsApp forward');
  let mood = 0; for (const n of facts) for (const [re, w] of WORTH) if (re.test(n.text)) mood += w;
  mood = Math.max(-1, Math.min(1, mood));
  let say = 'Nothing worth your ears this week.';
  if (facts.length) say = `${facts[0].text}. That one is a real filing, and it is ${mood > 0 ? 'good' : mood < 0 ? 'bad' : 'neither here nor there'}.`;
  else if (items.length > tips.length) say = `Only fluff: "${items.find((n) => !tips.includes(n)).text}".`;
  if (tips.length) say += ` There is also a WhatsApp tip telling us what to do. Straight in the bin.`;
  return { mood, say, tips: tips.length, facts: facts.length };
}
export async function readNews(items, ask) {
  const plain = plainReading(items); if (!ask || !items?.length) return plain;
  try {
    const r = await ask(SYSTEM.news, `Headlines about one company, newest first:\n${JSON.stringify(items.slice(0, 8).map((n) => ({ source: n.source, text: n.text.slice(0, 200) })))}\nReturn {"mood": number from -1 (very bad) to 1 (very good), counting only believable facts, "say": "what you tell the trader, max 180 characters"}`);
    if (!Number.isFinite(r?.mood)) throw new Error('no mood');
    let mood = Math.max(-1, Math.min(1, r.mood)); if (!plain.facts) mood = Math.max(-0.5, Math.min(0.5, mood)); // without a filing, it can only nudge
    return { ...plain, mood, say: str(r.say, 200) ?? plain.say };
  } catch (e) { return { ...plain, failed: e.message }; }
}
