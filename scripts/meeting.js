// Holds one real meeting on this computer: real crypto prices, real news, a real model.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { claudeCli } from '../src/claude-cli.js'; import { openClaude } from '../src/claude-api.js'; import { openGemini } from '../src/gemini.js'; import { refresh, toBars } from '../src/coins.js'; import { Meeting, newState } from '../src/meeting.js'; import { Mind } from '../src/mind.js'; import { openRecall } from '../src/recall.js';
const out = process.env.OUT || 'data', file = process.env.STATE || `${out}/desk.json`, prices = process.env.PRICES || `${out}/prices.json`, state = await readFile(file, 'utf8').then(JSON.parse, newState), events = [];
const emit = (e) => { events.push(e); if (process.env.LIVE) { console.log(`@@${JSON.stringify({ type: e.type, who: e.who, text: e.text, tool: e.tool, args: e.args, sym: e.sym, done: e.done, of: e.of })}`); return; } if (e.type === 'loading' || e.type === 'spent') return; console.log(`[${e.type}] ${e.who ?? ''} ${e.text ?? e.why ?? JSON.stringify(e.args ?? e.sym ?? e.coins ?? '')}`.slice(0, 400)); };
// The mind: a model through this Sprite's connectors, or the owner's own Claude Code sign-in on their own computer.
const ai = (process.env.MIND !== 'cli' && (await openClaude(process.env.OUT) ?? await openGemini())) || (process.env.MIND === 'sprite' ? null : claudeCli(process.env.CLI_MODEL || 'sonnet'));
if (!ai) { console.error('No decision was made. There is no AI connector on this Sprite yet.'); process.exit(1); }
await mkdir(out, { recursive: true });
const m = new Meeting({ mind: new Mind(ai.ask, { search: ai.search, emit }), coins: async (e) => toBars(await refresh(prices, { emit: e })), recall: await openRecall(), state, emit });
try {
  const { result, state: after } = await m.run(); if (ai.used) result.mind = ai.used; await writeFile(file, JSON.stringify(after)); await writeFile(`${out}/last-meeting.json`, JSON.stringify(result, null, 1)); console.log(`\n${result.summary}`);
  for (const p of result.plans) console.log(`${p.id} ${p.sym}: $${p.value} up to $${p.buy_up_to}, stop $${p.stop}, target $${p.target}, most to lose $${p.max_loss}, proof ${p.grade}`); console.log(`${result.ai_calls} AI calls`);
} catch (e) { console.error(`No decision was made. ${e.message}`); process.exitCode = 1; } finally { if (ai.tokens) await writeFile(`${out}/last-tokens.json`, JSON.stringify(ai.tokens)); await writeFile(`${out}/last-events.json`, JSON.stringify(events)); }
