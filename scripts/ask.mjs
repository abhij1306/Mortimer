// Talk to the desk from a terminal:  node scripts/ask.mjs "What is Bitcoin doing?"   or   node scripts/ask.mjs --shift
import { openDesk } from '../src/agent/open.js';
const text = process.argv.slice(2).join(' '), { desk, feed, purse, market } = await openDesk(process.env.DATA || 'data'), shown = {}, before = (await purse.read()).usd;
const quiet = (key, v) => (['curve', 'book_after', 'sources', 'evidence'].includes(key) ? undefined : v);
feed.watchers.add((m) => {
  const x = m.item; if (!x) return; const k = JSON.stringify([x.status, x.steps?.map((s) => s.state)]); if (shown[x.id] === k) return; shown[x.id] = k; const s = x.steps?.at(-1), t = new Date().toISOString().slice(11, 19);
  if (x.kind === 'run') console.log(t, x.name, x.status, x.status === 'working' ? (s ? `${s.tool} ${s.state} ${JSON.stringify(s.args).slice(0, 220)} ${s.error ?? ''}` : `TASK ${x.task}`) : `${x.took}s ${x.error ?? ''} ${JSON.stringify(x.report ?? null)}`);
  else console.log(t, x.kind, x.status ?? '', x.text ?? '', x.call ? JSON.stringify(desk.state.calls.find((c) => c.id === x.call), quiet) : '');
});
if (text === '--shift') desk.say('Daily shift', { shift: true }); else desk.say(text);
await new Promise((ok) => { const w = setInterval(() => { if (!desk.status().busy) { clearInterval(w); ok(); } }, 200); });
await desk.keep(); await feed.write(); console.log(`Spent $${((await purse.read()).usd - before).toFixed(3)}`); market.stop();
