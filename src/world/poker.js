// Hold'em with real cards. An agent never sees the odds: it deals the rest of the hand out in its head,
// and power buys it more tries. Cheap thinkers guess, rich thinkers know.

// best five of seven as one number; higher wins
export function rank(cards) {
  const count = new Uint8Array(13), suits = [0, 0, 0, 0], size = [0, 0, 0, 0]; let mask = 0
  for (const c of cards) { const v = c >> 2, s = c & 3; count[v]++; suits[s] |= 1 << v; size[s]++; mask |= 1 << v }
  const run = (m) => { for (let hi = 12; hi >= 4; hi--) if (((m >> (hi - 4)) & 31) === 31) return hi; return (m & 0x100f) === 0x100f ? 3 : -1 }
  const top = (m, n) => { let out = 0; for (let v = 12, k = 0; k < n; v--) { if (v < 0) { out *= 13; k++ } else if ((m >> v) & 1) { out = out * 13 + v; k++ } } return out }
  const score = (kind, rest) => kind * 371293 + rest
  const fl = size.findIndex((n) => n >= 5)
  if (fl >= 0) { const s = run(suits[fl]); if (s >= 0) return score(8, s) }
  let four = -1, three = -1, pair = -1, pair2 = -1
  for (let v = 12; v >= 0; v--) {
    if (count[v] === 4) four = v
    else if (count[v] === 3) { if (three < 0) three = v; else if (pair < 0) pair = v }
    else if (count[v] === 2) { if (pair < 0) pair = v; else if (pair2 < 0) pair2 = v }
  }
  if (four >= 0) return score(7, four * 13 + top(mask & ~(1 << four), 1))
  if (three >= 0 && pair >= 0) return score(6, three * 13 + pair)
  if (fl >= 0) return score(5, top(suits[fl], 5))
  const st = run(mask); if (st >= 0) return score(4, st)
  if (three >= 0) return score(3, three * 169 + top(mask & ~(1 << three), 2))
  if (pair >= 0 && pair2 >= 0) return score(2, (pair * 13 + pair2) * 13 + top(mask & ~(1 << pair) & ~(1 << pair2), 1))
  if (pair >= 0) return score(1, pair * 2197 + top(mask & ~(1 << pair), 3))
  return score(0, top(mask, 5))
}

// chance of winning, as far as this agent can tell after `tries` imagined deals
export function guess(hole, board, rivals, tries, roll) {
  const left = []; for (let c = 0; c < 52; c++) if (!hole.includes(c) && !board.includes(c)) left.push(c)
  const need = 5 - board.length; let won = 0
  for (let t = 0; t < tries; t++) {
    const n = need + rivals * 2
    for (let i = 0; i < n; i++) { const j = i + Math.floor(roll() * (left.length - i)); const x = left[i]; left[i] = left[j]; left[j] = x }
    const full = board.concat(left.slice(0, need)), mine = rank(hole.concat(full)); let tie = 1, lost = false
    for (let k = 0; k < rivals && !lost; k++) { const his = rank([left[need + k * 2], left[need + k * 2 + 1], ...full]); if (his > mine) lost = true; else if (his === mine) tie++ }
    if (!lost) won += 1 / tie
  }
  return won / tries
}

// style: tight (what it needs to stay), push (what it needs to bet), bluff (how often it lies), read (does it use what others showed)
export function hand(seats, unit, extra, roll) {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 0; i < seats.length * 2 + 5; i++) { const j = i + Math.floor(roll() * (52 - i)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  const cards = seats.map((_, i) => [deck[i * 2], deck[i * 2 + 1]]), table = deck.slice(seats.length * 2, seats.length * 2 + 5)
  const inn = seats.map((s) => s.stack >= unit), put = seats.map(() => 0), lied = seats.map(() => null)
  const cap = Math.min(...seats.filter((_, i) => inn[i]).map((s) => s.stack)) // nobody can be bet out of money he hasn't got
  let pot = extra, open = 0
  const pay = (i, n) => { seats[i].stack -= n; put[i] += n; pot += n }
  const active = () => inn.filter(Boolean).length
  if (active() < 2) { const i = Math.max(0, inn.indexOf(true)); seats[i].stack += pot; return { pot, best: [i], shown: false } }
  seats.forEach((_, i) => inn[i] && pay(i, unit))
  for (const [street, shown] of [[0, 0], [1, 3], [2, 4], [3, 5]].map(([s, n]) => [s, table.slice(0, n)])) {
    if (active() < 2) break
    open = shown.length
    const bet = unit * (street < 2 ? 2 : 4), seen = seats.map(() => null), owes = seats.map(() => 0)
    let high = 0, raises = 0, bettor = -1, waiting = active(), i = -1
    while (waiting > 0 && active() > 1) {
      i = (i + 1) % seats.length; if (!inn[i]) continue; waiting--
      const s = seats[i], rivals = active() - 1, call = Math.min(high - owes[i], cap - put[i])
      seen[i] ??= guess(cards[i], shown, rivals, Math.round(2 + 60 * s.sharp), roll)
      // facing a bet, the bettor's cards are probably good; a reader knows how probable, for this bettor
      const trust = bettor < 0 || bettor === i ? 0 : s.style.read ? (0.1 + 0.2 * Math.min(1, s.sharp)) * (1.15 - seats[bettor].lies()) : 0.12
      const e = seen[i] - trust * seen[i], fair = 1 / (rivals + 1)
      const room = cap - put[i] - call > 1e-9 && raises < 3
      const lie = room && !raises && street > 0 && e < fair * 0.9 && roll() < s.style.bluff
      if (room && (lie || e > fair + s.style.push)) {
        const n = Math.min(call + bet, cap - put[i]); pay(i, n); owes[i] += n; high = owes[i]; raises++; bettor = i; lied[i] = lie || lied[i] === true
        waiting = active() - 1
      } else if (call > 1e-9 && e < call / (pot + call) + s.style.tight) inn[i] = false
      else if (call > 1e-9) { pay(i, call); owes[i] += call }
    }
  }
  const in_ = seats.map((_, i) => i).filter((i) => inn[i])
  let best = [in_[0]]
  if (in_.length > 1) {
    const r = in_.map((i) => rank(cards[i].concat(table))), m = Math.max(...r); best = in_.filter((_, k) => r[k] === m)
    for (const i of in_) if (lied[i] !== null) seats[i].saw(lied[i]) // cards turned over: everyone learns who was lying
  }
  for (const i of best) seats[i].stack += pot / best.length
  return { pot, best, shown: in_.length > 1, cards, table: table.slice(0, open), inn, lied, put }
}
