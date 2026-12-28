// Asks the running desk to hold its meeting and waits for the end, so a Sprite automation keeps the Sprite awake only as long as needed.
import { readFile } from 'node:fs/promises';
let owner = '';
const code = async () => process.env.OWNER_CODE || (await readFile(`${process.env.DATA || 'data'}/owner-code`, 'utf8')).trim();
const at = `http://localhost:${process.env.PORT || 8080}`, send = async (p, b) => { const h = { 'x-owner': owner }, r = await fetch(at + p, b ? { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: '{}' } : { headers: h }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
for (let n = 0; ; n++) try { await send('/health'); break; } catch (e) { if (n > 30) throw e; await new Promise((r) => setTimeout(r, 1000)); }
owner = await code(); await send('/api/meet', true); let d; do { await new Promise((r) => setTimeout(r, 5000)); d = await send('/api/desk'); } while (d.live);
if (d.problem) { console.error(d.problem); process.exitCode = 1; } else console.log(`Meeting of ${d.meeting.date}: ${d.meeting.plans.length} plans to decide.`);
