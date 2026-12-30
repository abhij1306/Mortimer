// Monolith reads you. Every choice made in the city becomes one document in Pinecone: ninety numbers for the moment it was made in, one plain sentence, and what the player did.
// Before the next choice Monolith looks for the moments most like this one, by shape and by words at once, and seals a guess. When the guess is wrong, it pays.
import { tax, alarm } from './shift.js'
import { openTwins } from '../twins.js'

export const SLICE = 'souls', TAKE = 9, PRIZE = 25
/** The choices it bets on, and what people can do. */
export const KINDS = { road: ['high', 'low'], meet: ['share', 'rob', 'walk'], buy: ['quarter', 'half', 'all'], again: ['stay', 'leave'] }
export const DID = { road: { high: 'paid for the high road', low: 'took the free road below' }, meet: { share: 'shared with Vulture', rob: 'robbed Vulture', walk: 'walked past Vulture' }, buy: { quarter: 'bought in with a quarter', half: 'bought in with half', all: 'bought in with everything' }, again: { stay: 'sat down at one more table', leave: 'took the money and left' } }
const ALL = Object.entries(KINDS).flatMap(([k, l]) => l.map((c) => [k, c])), soft = Math.tanh, GAME = { market: 'the exchange', jack: 'blackjack', poker: 'poker', wheel: 'roulette', auction: 'the auction' }

/** Thirty numbers for how somebody chooses: each choice over all, after a loss, and after a win. Nothing seen is nothing said. */
function habits(deeds) {
  const part = (list) => ALL.map(([k, c]) => { const of = list.filter((d) => d.k === k); return of.length ? (of.filter((d) => d.c === c).length / of.length - 1 / KINDS[k].length) * soft(of.length / 2) : 0 })
  return [...part(deeds), ...part(deeds.filter((d) => d.w < 0)), ...part(deeds.filter((d) => d.w > 0))]
}
/** Thirty numbers for the moment itself. */
function moment(s, t) {
  const due = tax(s), all = s.rc + s.vault, last = s.felt || {}, w = last.sat ? last.won / last.sat : 0, h = alarm(s), g = ['market', 'jack', 'poker', 'wheel'].map((k) => (last.game === k ? 1 : 0))
  return [soft((all + s.chips - due) / due), soft((all - due) / due), soft(s.chips / due), soft((s.chips - s.stake) / due), soft(s.debt / due), s.debt ? 1 : -0.3, soft(2 * w), w > 0 ? 1 : 0, w < 0 ? 1 : 0, last.sat ? 0 : 1, s.tables / 2 - 1, soft(s.streak / 2), s.heat / 50 - 1, h > 1 ? 1 : 0, h === 3 ? 1 : 0, 1 - 2 * t, t > 0.7 ? 1 : 0, soft((s.caught || 0) / 2), s.gun ? 0.5 : -0.5, soft((s.ammo || 0) / 6), soft(s.kala / 3), s.lent ? 1 : 0, s.missed ? 1 : 0, soft((s.shift - 1) / 3), ...g, s.vault > 0 ? 0.6 : -0.3, s.parcel ? 0.6 : 0]
}
/** Ninety numbers: the moment, tonight's habits, and the habits of every night before. `t` is how much of the night is gone. */
export function shape(s, t = 0) {
  const deeds = s.deeds ?? [], v = [[moment(s, t), 1], [habits(deeds.filter((d) => d.n === s.shift)), 1.6], [habits(deeds.filter((d) => d.n !== s.shift)), 2]].flatMap(([a, k]) => a.map((x) => x * k)), len = Math.hypot(...v) || 1; return v.map((x) => +(x / len).toFixed(4))
}
/** The same moment in one sentence. Pinecone searches these words together with the numbers. */
export function told(s, kind) {
  const gap = s.rc + s.vault + s.chips - tax(s), l = s.felt, about = Math.round(Math.abs(gap) / 50) * 50
  return [`${about < 50 ? 'Level with the tax' : gap < 0 ? `${about} short of the tax` : `${about} above the tax`}`, l ? `${l.won > 0 ? 'just won' : l.won < 0 ? 'just lost' : 'broke even'} at ${GAME[l.game]}` : 'no table yet tonight', s.debt && 'in debt', s.caught && 'already robbed tonight', ['', 'watched', 'flagged', 'hunted'][alarm(s)], s.parcel && 'carrying a parcel', kind === 'meet' && ({ rob: 'robbed Vulture last time', share: 'shared last time' }[(s.known ?? []).at(-1)?.you] ?? 'never met Vulture')].filter(Boolean).join(', ')
}
/** Looks for the moments most like this one and says what the player will do. Null when it has seen nothing like it. */
export async function guess(souls, s, kind, t) {
  const now = shape(s, t), said = told(s, kind)
  const near = (await souls.search(SLICE, { score_by: [{ alias: 'looks', type: 'dense_vector', fields: ['shape'], values: now }, { alias: 'words', type: 'text', fields: ['said'], query: said }], fusion: { type: 'rrf', clauses: { looks: { weight: 2 }, words: { weight: 1 } } }, filter: { kind: { $eq: kind } }, top_k: TAKE, include_fields: ['said', 'chose', 'who'] })).filter((x) => KINDS[kind].includes(x.chose)); if (!near.length) return { shape: now, said, near }
  const votes = {}; near.forEach((x, i) => { votes[x.chose] = (votes[x.chose] || 0) + (x.who === s.tag ? 1.8 : 1) / (i + 4) }); const pick = Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0]
  return { shape: now, said, pick, of: near.length, same: near.filter((x) => x.chose === pick).length, near: near.map((x) => ({ said: x.said, chose: x.chose, you: x.who === s.tag })).filter((x, i, a) => a.findIndex((y) => y.said === x.said && y.chose === x.chose && y.you === x.you) === i) }
}
/** Lays a choice open: from now on Monolith may bet on it. */
export function open(s, ...kinds) { s.open ??= {}; s.reads ??= {}; for (const k of kinds) { s.open[k] = s.asks = (s.asks || 0) + 1; delete s.reads[k] } return kinds }
/** The choice is made. Says what the sealed guess was and settles the bet. The page it leaves behind goes to Pinecone. */
export function made(s, kind, chose, t) {
  const r = s.reads?.[kind], was = s.open?.[kind]; if (!was) return null; delete s.open[kind]; delete s.reads[kind]; const page = { kind, chose, night: s.shift, who: s.tag, shape: r?.shape ?? shape(s, t), said: r?.said ?? told(s, kind) }
  s.deeds = [...(s.deeds ?? []), { n: s.shift, k: kind, c: chose, w: Math.sign(s.felt?.won ?? 0) }].slice(-80); if (!r?.pick) return { page }
  const right = r.pick === chose; s.mind ??= { right: 0, of: 0 }; s.mind.of++; if (right) { s.mind.right++; s.heat = Math.min(100, s.heat + 2) } else s.rc += PRIZE
  return { page, tell: { kind, right, chose: DID[kind][chose], pick: DID[kind][r.pick], same: r.same, of: r.of, paid: right ? 0 : PRIZE, near: [...r.near].sort((a, b) => (b.chose === r.pick) - (a.chose === r.pick)).slice(0, 3).map((x) => ({ said: x.said, did: DID[kind][x.chose], you: x.you })) } }
}
/** What Monolith's own mind gets to read before it speaks. */
export const recalled = (r) => (r?.near?.length ? `YOUR MEMORY, the closest moments you have seen:\n${r.near.slice(0, 5).map((x) => `- ${x.you ? 'This same player' : 'Somebody'}: ${x.said}. Then they ${DID.again[x.chose]}.`).join('\n')}` : '')
/** The way to Pinecone, opened at the first choice. After a failure it is left alone for a minute. */
export function pinecone(find = openTwins) {
  let twins = null, until = 0; const via = (f) => async (...a) => { if (Date.now() < until) return []; try { twins ??= await find({ slow: 5000 }); if (!twins) { until = Date.now() + 60_000; return [] } return await f(twins, ...a) } catch (e) { until = Date.now() + 60_000; throw e } }
  return { search: via((t, ...a) => t.search(...a)), put: via((t, ...a) => t.put(...a)), drop: via((t, ...a) => t.drop(...a)) }
}
