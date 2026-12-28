// Holds one real morning meeting on this computer: real NSE prices, real news, a real model. Costs a small part of your Claude allowance.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { claudeCli } from '../src/claude-cli.js'; import { openGemini } from '../src/gemini.js'; import { Meeting, newState } from '../src/meeting.js'; import { Mind } from '../src/mind.js'; import { Market, direct } from '../src/nse.js'; import { fileStore } from '../src/filestore.js'; import { openRecall } from '../src/recall.js'; import { loadLibrary } from '../src/library.js'; import { COMPANIES } from '../src/universe.js';
const file = process.env.STATE || 'data/desk.json', state = await readFile(file, 'utf8').then(JSON.parse, newState), events = [];
const emit = (e) => { events.push(e); if (process.env.LIVE) { console.log(`@@${JSON.stringify({ type: e.type, who: e.who, text: e.text, tool: e.tool, args: e.args, sym: e.sym, done: e.done, of: e.of })}`); return; } if (e.type === 'loading' || e.type === 'spent') return; console.log(`[${e.type}] ${e.who ?? ''} ${e.text ?? e.why ?? JSON.stringify(e.args ?? e.sym ?? e.shares ?? '')}`.slice(0, 400)); };
// The mind: Gemini through this Sprite's connector, or the owner's own Claude Code sign-in on their own computer.
const cli = (process.env.MIND !== 'claude' && await openGemini()) || (process.env.MIND === 'gemini' ? null : claudeCli(process.env.CLAUDE_MODEL || 'sonnet'));
if (!cli) { console.error('No decision was made. There is no Gemini connector on this Sprite yet.'); process.exit(1); }
const mind = new Mind(cli.ask, { search: cli.search, emit });
const market = new Market(direct, { store: fileStore() }), dir = process.env.PRICE_LIBRARY; // a folder with own.json and own.bin; without it, 50 large companies from NSE
const m = new Meeting({ mind, market, recall: await openRecall(), library: dir ? (e) => loadLibrary(dir, market, e) : null, companies: COMPANIES, state, years: +(process.env.YEARS || 5), emit });
const out = process.env.OUT || 'data'; await mkdir(out, { recursive: true });
try { const r = await m.run(); await writeFile(file, JSON.stringify(r.state)); if (cli.used) r.result.models = cli.used; await writeFile(`${out}/last-meeting.json`, JSON.stringify(r.result, null, 1)); console.log('\n' + r.result.summary); for (const p of r.result.plans) console.log(`${p.id} ${p.sym}: ${p.qty} shares up to ₹${p.buy_up_to}, stop ₹${p.stop}, target ₹${p.target}, most to lose ₹${p.max_loss}, proof ${p.grade}`); console.log(`${r.result.ai_calls} AI calls`); }
catch (e) { console.error(`No decision was made. ${e.message}`); process.exitCode = 1; } finally { await writeFile(`${out}/last-events.json`, JSON.stringify(events)); }
