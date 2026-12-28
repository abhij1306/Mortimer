// What the alarm runs: ask the desk for today's shift and stay until it is over, so the machine isn't put to sleep halfway.
import { readFile } from 'node:fs/promises';
const root = new URL('..', import.meta.url), code = (await readFile(new URL('data/owner-code', root), 'utf8')).trim(), wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), ask = async (name, body = {}) => { const r = await fetch(`http://localhost:${process.env.PORT || 8080}/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-owner': code }, body: JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
async function shift() { for (let i = 0; ; i++) try { return await ask('shift', { scheduled: true }); } catch (e) { if (i > 11) throw e; await wait(5); } } // the desk may still be waking up
for (let go = 0; go < 2; go++) { // a shift that broke off is still due, so it gets one more chance after a pause
  const r = await shift(); if (r.skipped) { console.log('No shift is due'); break; } do await wait(10); while ((await ask('view')).status.busy); console.log(`Shift ${r.id} is over`); if (!go) await wait(60);
}
