// What the alarm runs: ask the desk for today's shift and stay until it is over, so the machine isn't put to sleep halfway.
import { readFile } from 'node:fs/promises';
const root = new URL('..', import.meta.url), code = (await readFile(new URL('data/owner-code', root), 'utf8')).trim(), wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), ask = async (name, body = {}) => { const r = await fetch(`http://localhost:${process.env.PORT || 8080}/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-owner': code }, body: JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
let r; for (let i = 0; !r; i++) try { r = await ask('shift', { scheduled: true }); } catch (e) { if (i > 11) throw e; await wait(5); } // the desk may still be waking up
if (r.skipped) console.log('No shift is due'); else { do await wait(10); while ((await ask('view')).status.busy); console.log(`Shift ${r.id} is over`); }
