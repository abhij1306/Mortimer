// Connects the page to the desk's own server. The owner's code stays in this browser and is sent only to this address.
const KEY = 'owner-code', code = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const call = async (path, body) => { let r; const headers = { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(code() ? { 'x-owner': code() } : {}) }; try { r = await fetch(path, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) }); } catch { throw new Error('The desk can’t be reached. Check your connection and reload.'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Please reload.'); return j; };
export async function connect({ onDesk, onProblem }) {
  let timer = null; const pull = async () => { const d = await call('/api/desk'); onDesk(d); clearTimeout(timer); if (d.live) timer = setTimeout(() => pull().catch((e) => { onProblem(e.message); timer = setTimeout(pull, 10_000); }), 4000); else if (d.problem) onProblem(d.problem); return d; };
  await pull(); document.addEventListener('visibilitychange', () => { if (!document.hidden) pull().catch(() => {}); });
  return {
    act: async (name, body) => { await call('/api/do', { name, body }); await pull(); }, meet: async () => { await call('/api/meet', {}); await pull(); }, ask: async (q) => (await call('/api/ask', { q })).answer, tryRule: (rule) => call('/api/try', { rule }),
    signIn: async (c) => { localStorage.setItem(KEY, c.trim()); if (!(await pull()).owner) { localStorage.removeItem(KEY); throw new Error('That code is not right'); } }, signOut: async () => { localStorage.removeItem(KEY); await pull(); },
  };
}
