// What a visitor may read: the public shifts, the calls and their results, but none of the owner's own words, even where an agent repeats them.
const words = (t) => String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [], runs = (t) => { const w = words(t); return w.length < 4 ? [w.join(' ')] : w.slice(3).map((_, i) => w.slice(i, i + 4).join(' ')); };
const HINT = /\bguidance\b|standing orders|\b[GLC]\d+'s note|\bG\d+\b|\b(you|owner)(?:'s)? (have |has )?(asked|told|said|wrote|prefers?|wants?|orders?|reason)/i;
export function scrubber(s) {
  const st = s.settings, own = [...s.guidance.map((g) => g.text), ...s.calls.map((c) => c.note), st.mandate, ...Object.values(st.crew_orders), ...st.custom.map((c) => c.orders), ...s.lessons.filter((l) => fromOwner(l, s)).map((l) => l.text)].filter(Boolean).flatMap(runs).filter(Boolean);
  const mine = (t) => { const w = ` ${words(t).join(' ')} `; return HINT.test(t) || own.some((r) => w.includes(` ${r} `)); };
  const walk = (x) => (typeof x === 'string' ? (/^https?:\S+$/.test(x) || !mine(x) ? x : x.split(/(?<=[.!?])\s+/).filter((t) => !mine(t)).join(' ')) : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, k === 'used' ? [] : walk(y)])) : x);
  return walk;
}
export const fromOwner = (l, s) => l.from.some((x) => s.calls.some((c) => c.id === x && c.note));
