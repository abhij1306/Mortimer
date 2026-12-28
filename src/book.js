// What the owner does: approve, reject and guide. Nothing here can reach an exchange, and no order is ever placed.
const num = (v, what, min = 0) => { const x = Number(v); if (!Number.isFinite(x) || x <= min) throw new Error(`Please enter ${what}`); return x; }, text = (v, n = 500) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const answer = (s, id, what, note) => { const t = s.trades.find((x) => x.id === id); if (!t) throw new Error('That call is no longer here. Please reload the page'); if (t.status !== 'waiting') throw new Error('The price for this call is already fixed, so the answer can’t change'); t.answer = what; t.note = text(note) || null; };
export const ACTIONS = {
  approve(s, { id }) { answer(s, id, 'approved'); },
  reject(s, { id, note }) { answer(s, id, 'rejected', note); },
  undo(s, { id }) { answer(s, id, null); },
  guide(s, { note, today }) { const n = text(note); if (!n) throw new Error('Please write your guidance first'); s.guidance.push({ id: `G${s.next++}`, text: n, on: today }); },
  forget(s, { id }) { const g = [...s.guidance, ...s.lessons].find((x) => x.id === id); if (g) g.off = true; },
  settings(s, { capital, perTrade }) { if (capital !== undefined) s.settings.capital = Math.round(num(capital, 'an account size of at least $500', 499)); if (perTrade !== undefined) { if (![0.005, 0.01, 0.02].includes(+perTrade)) throw new Error('Pick one of the three'); s.settings.perTrade = +perTrade; } },
};
/** Applies one action to a copy, so a refused action changes nothing. */
export function act(state, name, body) { if (!Object.hasOwn(ACTIONS, name)) throw new Error('Unknown action'); const s = structuredClone(state); ACTIONS[name](s, body); return s; }
/** The owner may answer or guide while a meeting runs. Their words and answers win; the meeting's calls, results and lessons are added. */
export function mergeMeeting(latest, after) {
  const s = structuredClone(after); s.settings = latest.settings;
  for (const t of latest.trades) { const x = s.trades.find((y) => y.id === t.id); if (x) { x.answer = t.answer; x.note = t.note; } }
  for (const kind of ['guidance', 'lessons']) for (const g of latest[kind]) { const x = s[kind].find((y) => y.id === g.id && y.text === g.text); if (x) x.off ||= g.off; else { let id = g.id; if (s[kind].some((y) => y.id === id)) id = `${id[0]}${Math.max(s.next, latest.next)}`; s[kind].push({ ...g, id }); s.next = Math.max(s.next, latest.next) + 1; } }
  s.next = Math.max(s.next, latest.next); return s;
}
