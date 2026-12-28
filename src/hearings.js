// Visitors can ask the crew to hear a trade. They never cause an AI request themselves: asks are counted, and the desk hears the most wanted one after its daily shift.
// An ask holds a coin and two numbers and no words, so nobody can slip an instruction to the agents.
export const HOLDS = [7, 14, 30, 60, 90, 180], STOPS = [5, 8, 10, 15, 20, 25, 30, 40];
const DAYS = 21, MOST = 300, key = (a) => `${a.coin}-${a.hold}-${a.stop}`;
/** Adds one ask. `who` is a fingerprint kept in memory for the day only, so one person counts once per trade. */
export function ask(state, a, who, seen, today) {
  const coin = String(a.coin ?? '').toUpperCase(), hold = +a.hold, stop = +a.stop; if (!(state.coins ?? []).some(([c]) => c === coin)) throw new Error('The desk does not follow that coin'); if (!HOLDS.includes(hold) || !STOPS.includes(stop)) throw new Error('Pick a holding time and a way out from the list');
  const k = key({ coin, hold, stop }), asks = (state.asks ??= {}), mark = `${today} ${who} ${k}`; if (seen.has(mark)) return asks[k]?.n ?? 0; if ([...seen].filter((m) => m.startsWith(`${today} ${who} `)).length >= 5) throw new Error('Five trades a day is enough for anyone'); if (seen.size > 20_000) seen.clear();
  for (const [x, v] of Object.entries(asks)) if ((Date.parse(today) - Date.parse(v.on)) / 86_400_000 > DAYS) delete asks[x]; if (!asks[k] && Object.keys(asks).length >= MOST) throw new Error('The docket is full. Ask again tomorrow'); seen.add(mark); const x = (asks[k] ??= { coin, hold, stop, n: 0, on: today }); x.n++; x.on = today; return x.n;
}
/** The trade most people want heard. Coins heard in the last week wait their turn. */
export function wanted(state, today) { const late = new Set((state.hearings ?? []).filter((h) => (Date.parse(today) - Date.parse(h.on)) / 86_400_000 < 7).map((h) => h.coin)); return Object.values(state.asks ?? {}).filter((a) => !late.has(a.coin) && (state.coins ?? []).some(([c]) => c === a.coin)).sort((a, b) => b.n - a.n || (a.on < b.on ? -1 : 1))[0] ?? null; }
/** The docket as the page shows it. */
export const docket = (state) => Object.values(state.asks ?? {}).sort((a, b) => b.n - a.n).slice(0, 40).map(({ coin, hold, stop, n }) => ({ coin, hold, stop, n }));
export const drop = (state, coin) => { for (const [k, a] of Object.entries(state.asks ?? {})) if (a.coin === coin) delete state.asks[k]; };
