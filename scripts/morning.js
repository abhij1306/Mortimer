// Asks the running desk to hold its meeting and waits for the end, so a Sprite automation keeps the Sprite awake only as long as needed.
const at = `http://localhost:${process.env.PORT || 8080}`, send = async (p, b) => { const r = await fetch(at + p, b ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' } : {}), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
for (let n = 0; ; n++) try { await send('/health'); break; } catch (e) { if (n > 30) throw e; await new Promise((r) => setTimeout(r, 1000)); }
await send('/api/meet', true); let d; do { await new Promise((r) => setTimeout(r, 5000)); d = await send('/api/desk'); } while (d.live);
if (d.problem) { console.error(d.problem); process.exitCode = 1; } else console.log(`Meeting of ${d.meeting.date}: ${d.meeting.plans.length} trades to decide.`);
