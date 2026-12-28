// Reads a trading rule somebody made up, in plain words, and says it back in full before it is tested. Code only: no model, so it costs nothing.
const W = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, couple: 2, few: 3, half: 0.5 }, UNIT = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const NUM = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|couple|few|half)', PC = '(\\d+(?:\\.\\d+)?)\\s?(?:%|percent|per cent|pc)', DUR = `${NUM}(?:\\s+(?:a|an|of))*[\\s-]*(day|week|month|quarter|year)s?`, n = (x) => W[x] ?? +x, days = (a, u) => Math.max(1, Math.round(n(a) * UNIT[u]));
const DOWN = '(?:falls?|fell|fallen|drops?|dropped|dips?|dipped|loses?|lost|sinks?|crash(?:es|ed)?|plunges?|down|declines?|tanks?)', UP = '(?:rises?|rose|gains?|gained|jumps?|jumped|climbs?|pumps?|pumped|goes up|went up|up|rall(?:y|ies)|adds?|surges?|spikes?)', SUBJ = "(?:bitcoin|btc)(?:'?s)?(?: price)?";
const cond = (measure, len, op, value) => ({ measure, n: len, op, value });

/** What a rule may ask for. Each reads its own words and leaves the rest. Longer readings come first. */
const READS = [
  [`${DOWN}\\s*(?:for |on )?${NUM} (?:days|times) (?:in a row|straight|running)|${NUM} (?:red|down|losing) days(?: in a row| straight)?|${DOWN} ${NUM} straight days|${DOWN} (?:for )?${NUM} days(?= and| then|,| *$)`, (m) => cond('streak', 1, '<', -(n(m.slice(1).find(Boolean)) - 0.5))],
  [`${UP}\\s*(?:for |on )?${NUM} (?:days|times) (?:in a row|straight|running)|${NUM} (?:green|up|winning) days(?: in a row| straight)?|${UP} ${NUM} straight days`, (m) => cond('streak', 1, '>', n(m.slice(1).find(Boolean)) - 0.5)],
  [`${PC} (?:below|under|off|from|down from) (?:its |the |a )?(?:${DUR} |(\\d+)[- ]day |all[- ]time |yearly |year |recent )?(?:high|peak|top)`, (m) => cond('from_high', m[2] ? days(m[2], m[3]) : m[4] ? +m[4] : 365, '<', -m[1])],
  [`(?:new |makes? a |hits? a |breaks? (?:out )?(?:above |to )?(?:its |a )?)*(?:new )?(?:${DUR}|(\\d+)[- ]day|(all[- ]time|yearly|year))[- ]?(?: |-)?high\\b|(?:a |any )?(new high|breaks? ?out|breakout)`, (m) => cond('vs_prior_high', m[1] ? days(m[1], m[2]) : m[3] ? +m[3] : m[4] ? 365 : 20, '>', 0)],
  [`(?:${DUR}|(\\d+)[- ]day|(all[- ]time|yearly|year))[- ]?(?: |-)?low\\b|(?:a |any )?(new low|breaks? ?down)`, (m) => cond('vs_prior_low', m[1] ? days(m[1], m[2]) : m[3] ? +m[3] : m[4] ? 365 : 20, '<', 0)],
  ['golden cross', () => cond('trend_gap', 50, '>', 0)], ['death cross', () => cond('trend_gap', 50, '<', 0)],
  [`(above|over|below|under|beneath) (?:its |the )?(\\d+)[- ]?(?:day|d)?[- ]?(?:moving )?(?:average|avg|ma|sma|dma)`, (m) => cond('close_vs_avg', +m[2], /above|over/.test(m[1]) ? '>' : '<', 0)],
  [`rsi\\s*(?:\\((\\d+)\\)|\\d* )?\\s*(?:is |goes |drops |falls |gets )?(above|over|>|below|under|<)\\s*(\\d+)`, (m) => cond('rsi', m[1] ? +m[1] : 14, /above|over|>/.test(m[2]) ? '>' : '<', +m[3])], ['oversold', () => cond('rsi', 14, '<', 30)], ['overbought', () => cond('rsi', 14, '>', 70)],
  [`(?:volume (?:is |goes |jumps? )?(?:to )?(doubles?|triples?)|(doubles?|triples?|twice|double|triple|${NUM} times|${NUM}x) (?:the |its |in )?(?:usual |normal |average )?volume|volume (?:is |of |at |over |above |hits )*(twice|double|triple|${NUM} times|${NUM}x))`, (m) => { const w = m.slice(1).filter(Boolean).join(' '); return cond('volume_ratio', 20, '>', /trip/.test(w) ? 3 : /doub|twic/.test(w) ? 2 : n(/(\d+(?:\.\d+)?)/.exec(w)?.[1] ?? w.split(' ')[0]) || 2); }],
  [`(?:is |stays |goes |gets |turns )?(calm|quiet|boring|flat)`, () => cond('daily_swing', 30, '<', 2.5)], ['(?:is |gets |turns )?(wild|volatile|rough)', () => cond('daily_swing', 30, '>', 6)],
  [`(?:strongest|best(?: performing)?|top|winners?)(?: coins?)?(?: (?:of|over|in) (?:the )?(?:last |past )?(?:${DUR}|(week|month|year)))?`, (m) => cond('return_rank', m[1] ? days(m[1], m[2]) : m[3] ? UNIT[m[3]] : 30, '>', 80)], [`(?:weakest|worst(?: performing)?|losers?|laggards?)(?: coins?)?(?: (?:of|over|in) (?:the )?(?:last |past )?(?:${DUR}|(week|month|year)))?`, (m) => cond('return_rank', m[1] ? days(m[1], m[2]) : m[3] ? UNIT[m[3]] : 30, '<', 20)],
  [`${DOWN}\\s*(?:by |more than |over |at least |about )*${PC}(?: or more)?(?:\\s*(?:in|over|within|on|during)?\\s*(?:the |a )?(?:last |past |single )?${DUR}|\\s*(today|overnight|weekly|this week|this month))?`, (m) => cond('return', m[2] ? days(m[2], m[3]) : /month/.test(m[4]) ? 30 : /week/.test(m[4]) ? 7 : 1, '<', -m[1])],
  [`${UP}\\s*(?:by |more than |over |at least |about )*${PC}(?: or more)?(?:\\s*(?:in|over|within|on|during)?\\s*(?:the |a )?(?:last |past |single )?${DUR}|\\s*(today|overnight|weekly|this week|this month))?`, (m) => cond('return', m[2] ? days(m[2], m[3]) : /month/.test(m[4]) ? 30 : /week/.test(m[4]) ? 7 : 1, '>', +m[1])],
  [`dips? (?:of|over|above) (?:more than |at least )*${PC}(?: or more)?`, (m) => cond('return', 1, '<', -m[1])],
  [`(?:doubles?|doubled)(?: in (?:a |the last )?${DUR})?`, (m) => cond('return', m[1] ? days(m[1], m[2]) : 30, '>', 100)], [`halves?|halved|loses? half`, () => cond('from_high', 365, '<', -50)],
  [`${DOWN}(?: for| over| in)? (?:the |a )?(?:last |past )?${DUR}`, (m) => cond('return', days(m[1], m[2]), '<', 0)], [`${UP}(?: for| over| in)? (?:the |a )?(?:last |past )?${DUR}`, (m) => cond('return', days(m[1], m[2]), '>', 0)],
  [`(?:${DOWN}|red day|the dip|dips?)\\b`, () => cond('return', 1, '<', -5)], [`(?:${UP}|green day)\\b`, () => cond('return', 1, '>', 5)],
].map(([re, f]) => [new RegExp(`\\b(?:${re})(?!\\w)`), f]);

/** True when the words sound like a rule for many trades, not one trade. */
export const isRule = (text) => /\b(when(?:ever)?|every time|each time|once|after|if)\b/i.test(text) && !/^\s*(should|can|could|would|is it|what if) (i|we|it)?\b.*\b(if|when) (it|the price) (drops?|falls?|loses?)\b/i.test(text) && read(text).rule !== null || /\b(golden cross|breakouts?|oversold|death cross|the dip|dips)\b/i.test(text) && /\bbuy/i.test(text);

export function read(text) {
  let t = ` ${String(text).toLowerCase().replace(/[’']/g, "'").replace(/[–—−]/g, '-').replace(/\s+/g, ' ').trim()} `; const notes = [], rule = { conditions: [], stop_pct: 15, target_pct: 300, hold_days: 30 };
  const take = (re) => { const m = new RegExp(re).exec(t); if (m) t = `${t.slice(0, m.index)} , ${t.slice(m.index + m[0].length)}`; return m; };
  // Ways out first, so "sell if it falls 10%" is never taken for a reason to buy.
  let m = take(`\\b(?:take|cash in|sell|exit|get out|out)?[^,.;]{0,14}\\b(?:profits?|target|gain) (?:at |of |is )?${PC}|\\b(?:sell|cash in|exit|get out|out)\\b[^,.;]{0,26}\\b(?:up|gains?|rises?|makes?)\\b[^,.;%\\d]{0,12}${PC}|\\b(?:sell|cash in|exit) at \\+?${PC} (?:profit|gain|up)`); if (m) rule.target_pct = Math.round(+m.slice(1).find(Boolean));
  m = take(`\\b(?:stop(?:[- ]?loss)?|(?:sell|exit|get out|out|cut)\\b[^,.;%\\d]{0,30}\\b(?:falls?|drops?|loses?|down|below|under|lower|at|loss|if))\\b[^,.;%\\d]{0,20}-?\\s?${PC}(?: (?:down|lower|below|loss|stop))?|${PC} stop(?:[- ]?loss)?`); let stop = m && +m.slice(1).find(Boolean);
  m = take(`\\b(?:and |then |, )?(?:hold|holding|keep|keeping|sell(?:ing)?|exit(?:ing)?|get out|out)\\b[^,.;\\d%]{0,22}?\\b${DUR}(?: later| after)?(?! ?-?(?:high|low|average|avg))`) ?? take(`(?<!(?:fallen|falls?|fell|dropped|down|risen|rises?|up|climbed) )\\bfor ${DUR}(?= *(?:$|,|and|then))`); const held = m ? days(m[1], m[2]) : null; if (/\b(?:sell|exit|out) (?:it )?(?:the )?next day\b/.test(t)) rule.hold_days = 2;
  if (held) rule.hold_days = Math.min(250, Math.max(2, held)); else if (rule.hold_days === 30) notes.push('how long to hold'); if (stop) { rule.stop_pct = Math.min(50, Math.max(3, stop)); } else notes.push('when to get out'); rule.target_pct = Math.min(500, Math.max(rule.stop_pct, rule.target_pct));
  // Reasons to buy. A clause about Bitcoin's own market is kept apart from the coin's.
  for (let k = 0; k < 6 && rule.conditions.length < 4; k++) {
    let best = null; for (const [re, f] of READS) { const x = re.exec(t); if (x) { best = [x, f]; break; } } if (!best) break; const [x, f] = best, before = t.slice(0, x.index), clause = before.split(/,| and | while | but |;|\bwhen(?:ever)?\b|\bif\b|\bafter\b/).at(-1), c = f(x); if (!Number.isFinite(c.value) || !(c.n >= 1)) break;
    if (new RegExp(`\\b${SUBJ}\\b`).test(clause) && !/^\s*buy\b/.test(clause) && c.measure !== 'return_rank') c.of = 'BTC'; c.n = Math.min(730, Math.round(c.n)); if (!rule.conditions.some((q) => q.measure === c.measure && q.of === c.of && q.op === c.op)) rule.conditions.push(c); t = `${before} , ${t.slice(x.index + x[0].length)}`;
  }
  if (!rule.conditions.length) return { rule: null, notes, no: 'When should it buy? Try “when it falls three days in a row” or “at a new 90-day high”.' };
  return { rule, notes, no: null };
}

const span = (d) => (d === 1 ? 'a day' : d === 365 ? 'a year' : d % 30 === 0 && d >= 30 ? `${d === 30 ? 'a month' : `${d / 30} months`}` : d % 7 === 0 && d < 57 ? (d === 7 ? 'a week' : `${d / 7} weeks`) : `${d} days`);
/** One condition, said so that anyone can check he understood. */
export function tell(c) {
  const it = c.of === 'BTC' ? 'Bitcoin' : 'the coin', v = Math.abs(c.value), over = c.op === '>', r = Math.round(v + 0.5);
  switch (c.measure) {
    case 'streak': return `${it} ${over ? 'rises' : 'falls'} ${r} day${r > 1 ? 's' : ''} in a row`; case 'return': return v ? `${it} is ${over ? 'up' : 'down'} more than ${v}% in ${span(c.n)}` : `${it} is ${over ? 'up' : 'down'} over ${span(c.n)}`;
    case 'from_high': return over ? `${it} is within ${v}% of its highest close in ${span(c.n)}` : `${it} is more than ${v}% below its highest close in ${span(c.n)}`; case 'vs_prior_high': return `${it} closes at its highest price in ${span(c.n)}`; case 'vs_prior_low': return `${it} closes at its lowest price in ${span(c.n)}`;
    case 'close_vs_avg': return `${it} is ${over ? 'above' : 'below'} its ${c.n}-day average`; case 'trend_gap': return `${it}’s ${c.n}-day average is ${over ? 'above' : 'below'} its ${4 * c.n}-day average`; case 'rsi': return `${it}’s ${c.n}-day RSI is ${over ? 'above' : 'below'} ${v}`;
    case 'volume_ratio': return `trading is ${over ? 'more' : 'less'} than ${v} times its usual volume`; case 'daily_swing': return `${it} moves ${over ? 'more' : 'less'} than ${v}% on a usual day`; case 'return_rank': return over ? `the coin did better than ${v}% of the others over ${span(c.n)}` : `the coin did worse than ${100 - v}% of the others over ${span(c.n)}`;
    default: return `${c.measure} ${c.op} ${c.value}`;
  }
}
export const sayRule = (r) => `Buy when ${r.conditions.map(tell).join(' and ')}. Hold ${span(r.hold_days)} at most. Sell if it falls ${r.stop_pct}%${r.target_pct < 300 ? ` or rises ${r.target_pct}%` : ''}.`;

const num = (x, d) => x.toLocaleString('en-US', { maximumFractionDigits: d });
/** How a test ends: the word on the wall, his remark, and whether it is worth another look. */
export function ruling(r) {
  const n = num(r.trades, 0), s = r.trial?.since, beaten = !(s?.trades >= 30) || s.avg_net_pct <= 0 || s.beats_bitcoin_by_pct <= 0;
  if (r.grade === 'too few') return ['NO.', 'no', r.trades ? `It happened ${n === '1' ? 'once' : `${n} times`} in nine years. That is an anecdote, not a rule.` : 'That has never happened. Not once. I looked.']; if (r.avg_net_pct <= 0) return ['NO.', 'no', `You found a way to lose ${num(Math.abs(r.avg_net_pct), 1)}% a trade. It works every time I check.`]; if (r.grade === 'against') return ['NAH.', 'nah', 'It made money. So did buying any coin at all on those days. More of it.'];
  if (r.grade === 'weak') return ['LUCK.', 'nah', beaten && s?.trades >= 30 ? 'It worked until 2025. You brought me a photo of somebody who used to be rich.' : 'It made money the way a stopped clock tells time.']; if (beaten) return ['TOO LATE.', 'nah', 'It was good once. Then other people had the same idea.'];
  return r.grade === 'strong' ? ['RESPECT.', 'maybe', 'I can’t kill it. I tried. Bet small and tell nobody.'] : ['MAYBE.', 'maybe', 'Annoying. It nearly holds up.'];
}
