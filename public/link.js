// Connects the page to the desk's own server on the Sprite.
const call = async (path, body) => { let r; try { r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('The desk can’t be reached. Check your connection and reload.'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Please reload.'); return j; };
export async function connect({ onState, onMeeting, onLive, onProblem }) {
  const d = await call('/api/desk'); onState(d.state); onMeeting(d.meeting); if (d.live) onLive(d.live);
  let timer = null; const follow = () => { clearTimeout(timer); timer = setTimeout(async () => { try { const n = await call('/api/desk'); if (n.live) { onLive(n.live); follow(); } else { onState(n.state); onMeeting(n.meeting); if (n.problem) onProblem(n.problem); } } catch (e) { onProblem(e.message); follow(); } }, 3000); }; if (d.live) follow();
  document.addEventListener('visibilitychange', async () => { if (document.hidden) return; try { const n = await call('/api/desk'); onState(n.state); if (n.live) { onLive(n.live); follow(); } else onMeeting(n.meeting); } catch { /* the next tap will say so */ } });
  return {
    change: async (_, name, body) => (await call('/api/do', { name, body: { ...body, plan: body?.plan?.id } })).state,
    meet: d.mind ? async () => { onLive((await call('/api/meet', {})).live); follow(); } : null,
    ask: d.mind ? async (q) => (await call('/api/ask', { q })).answer : null, askNote: d.free ? 'Each question uses a little of Google’s free daily AI allowance.' : `AI used today: $${d.spent.usd.toFixed(2)} of a $${d.spent.limit} daily limit.`,
  };
}
