// Reads a trade written in ordinary words. It runs in the page and uses no AI: what it understood is put into the three boxes, where the reader can correct it.
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, couple: 2, few: 3, half: 0.5 }, UNIT = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const NICK = { bitcoin: 'BTC', btc: 'BTC', bitcoins: 'BTC', ether: 'ETH', etherium: 'ETH', eth: 'ETH', doge: 'DOGE', ripple: 'XRP', tron: 'TRX', cardano: 'ADA', solana: 'SOL', binance: 'BNB', shiba: 'SHIB', shib: 'SHIB', luna: 'LUNA', terra: 'LUNA', lunc: 'LUNA', polkadot: 'DOT', cosmos: 'ATOM', near: 'NEAR', trump: 'TRUMP', stellar: 'XLM', hedera: 'HBAR' };
/** Symbols that are also everyday words count only in capitals or right after "buy". */
const WORDS = new Set(['near', 'link', 'pump', 'trump', 'one', 'sun', 'win', 'gas', 'hot', 'home', 'high', 'fun', 'flow', 'mask', 'sand', 'people', 'pay', 'rare', 'sign', 'sky', 'cake', 'time', 'move', 'safe', 'just', 'bat', 'ape', 'arc', 'h', 'nu', 'op', 'near', 'ray', 'arb']);
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), digits = (t) => (NUM[t] ?? +t);
const OTHER = /\b(nifty|sensex|nasdaq|dow jones|s&p|stocks?|shares?|tesla|apple|nvidia|microsoft|amazon|google|gold|silver|oil|forex|euro|dollar|rupee|real estate|house)\b/i, SHORT = /\b(short(ing)?|bet(ting)? against|puts?|will (fall|crash|drop)|goes? down)\b/i;

export function read(text, coins, now) {
  const raw = String(text).trim(), t = ` ${raw.toLowerCase().replace(/[’']/g, '').replace(/[–—]/g, '-')} `, out = { coin: null, hold: null, stop: null, notes: [] };
  // The exit: "sell if it drops 10%", "stop at 8", "10% down", "get out at -15%". A gain to sell at is a different thing.
  const pc = '-?\\s?(\\d{1,2}(?:\\.\\d+)?)\\s?(?:%|percent|per cent|pc)', falls = new RegExp(`(?:stop(?:[- ]?loss)?|drops?|falls?|loses?|lose|dips?|sinks?|down|below|risk(?:ing)?)[^\\d%.,;]{0,22}${pc}|${pc}\\s*(?:stop|down|drop|fall|loss|below|under|dip|lower)|(?:out|sell|exit) (?:at|if)[^\\d%]{0,12}-\\s?(\\d{1,2})\\s?%|stop(?:[- ]?loss)? (?:at |of )?(\\d{1,2})\\b(?!\\s*(?:day|week|month))`).exec(t); if (falls) out.stop = +falls.slice(1).find((x) => x !== undefined);
  if (new RegExp(`(?:rises?|gains?|goes up|up|profits?|target|makes?)[^\\d%.,;]{0,18}${pc}|${pc}\\s*(?:up|profit|gain|higher)`).test(t)) out.notes.push('He tests the way out if it falls, not a price to cash in at.');
  else if (out.stop === null) { const m = new RegExp(`(?:out|sell|exit) (?:it )?at ${pc}`).exec(t); if (m) { out.stop = +m[1]; out.notes.push(`He took ${+m[1]}% as a fall, not a gain.`); } }
  const time = /\b(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|half|couple|few)(?:\s+(?:an?|of))*[\s-]*(day|week|month|quarter|year)s?\b/.exec(t); if (time) out.hold = Math.round(digits(time[1]) * UNIT[time[2]]);
  else if (/\b(tonight|overnight|today only|day ?trade|scalp|intraday)\b/.test(t)) out.hold = 1; else if (/\b(long[- ]?term|forever|hodl|for years|decade)\b/.test(t)) out.hold = 9999; else if (/\b(til+|until) (next|the end of the) week|\bnext week\b/.test(t)) out.hold = 7; else if (/\bnext month\b/.test(t)) out.hold = 30;
  if (out.hold !== null && out.hold < 2) { out.hold = 2; out.notes.push('Two days is the shortest he can test with daily prices.'); } if (out.hold > 180) { out.hold = 180; out.notes.push('Half a year is the longest he tests.'); }
  if (out.stop !== null) { const n = Math.round(out.stop); out.stop = Math.min(50, Math.max(3, n)); if (out.stop !== n) out.notes.push(`Exits run from 3% to 50%, so he used ${out.stop}%.`); }
  if (/\b(\d+x|leverage|margin|futures)\b/.test(t)) out.notes.push('Borrowed money is left out. It only makes a losing trade lose faster.');
  // The coin: full names first, longest first, then symbols.
  const list = [...coins].sort((a, b) => b[1].length - a[1].length), named = list.find(([, n]) => n.length > 3 && !WORDS.has(n.toLowerCase()) && new RegExp(`\\b${esc(n.toLowerCase())}\\b`).test(t)); out.coin = named?.[0] ?? null;
  if (!out.coin) for (const m of raw.matchAll(/[A-Za-z0-9]+/g)) { const w = m[0], low = w.toLowerCase(), after = /\b(buy|buying|bought|get|hold|holding|grab|into|some|about|purchase|on|in)\s+(some |more |the |a little )?\$?$/i.test(raw.slice(0, m.index)), plain = !WORDS.has(low) || (w === w.toUpperCase() && w.length > 1 && raw !== raw.toUpperCase()) || after || raw.toLowerCase() === low; if (!plain) continue; const hit = list.find(([c]) => c.toLowerCase() === low && c.length > 1)?.[0] ?? NICK[low]; if (hit) { out.coin = hit; break; } }
  if (/\b(options?|puts|calls|straddles?|condors?)\b/i.test(raw) && !OTHER.test(raw)) return { ...out, no: 'He has scored every kind of Bitcoin option bet already. Look under “His track record”.' };
  if (SHORT.test(raw.replace(/\b(if|when|once|should|in case)\b.*$/i, '').replace(/\bput(ting)? (money|some|it|\$?\d+|my)/gi, '').replace(/\bshort[- ](term|time|while)\b/gi, ''))) return { ...out, no: 'He only buys. He can’t test a bet that a price falls.' };
  if (!out.coin) {
    const m = /\b(?:buy|buying|get|hold|into|about|purchase|on)\s+(?:some |more |the |a little |\$?\d[\d,.]*k? (?:of |worth of )?)?\$?([A-Za-z0-9][\w-]*(?: [A-Za-z0-9][\w-]*)?)/i.exec(raw), cut = m?.[1].split(/\s+/).filter((w, i, a) => !a.slice(0, i + 1).some((q) => /^(for|and|at|with|if|now|today|tomorrow|sell|or|then|this|it|coin|token|crypto|please|until|till)$/i.test(q))).join(' ');
    if (OTHER.test(raw)) return { ...out, no: 'He only knows crypto. Name a coin.' }; const one = /^[$]?([A-Za-z0-9]{2,12})\??$/.exec(raw)?.[1], said = cut || one; if (said) out.coin = said; else return { ...out, no: 'Which coin? Try “Should I buy Dogecoin for two months?”' };
  }
  const said = []; if (out.hold === null) { out.hold = now.hold; said.push('how long'); } if (out.stop === null) { out.stop = now.stop; said.push('when you’d get out'); } if (said.length) out.notes.unshift(`You didn’t say ${said.join(' or ')}, so that part is assumed.`); return out;
}
/** Is this only a trade: a coin, a length, an exit, and nothing else to think about? */
export function simple(text, coins, now) {
  if (/should i (hold|keep)/i.test(text)) return false; const r = read(text, coins, now); if (r.no || !r.coin || !coins.some(([c]) => c === r.coin)) return false; const nm = coins.find(([c]) => c === r.coin)[1], nick = Object.keys(NICK).filter((k) => NICK[k] === r.coin);
  const left = String(text).toLowerCase().replace(/[’']/g, '').replace(new RegExp(`\\b(${[nm, r.coin, ...nick].map((x) => esc(x.toLowerCase())).join('|')})\\b`, 'g'), ' ').replace(/(?:sell|out|exit|stop|get out)[^.?!]{0,30}?-?\d{1,2}\s?(?:%|percent)/g, ' ').replace(/\b(\w+)(?: (?:a|an|of))?[\s-]+(day|week|month|quarter|year)s?\b/g, ' ').replace(/[^a-z0-9$]+/g, ' ').trim();
  return left.split(' ').filter(Boolean).every((w) => /^(should|shall|can|could|i|we|buy|buying|get|some|a|an|the|and|for|to|hold|it|now|rn|today|is|want|wanna|gonna|please|if|drops?|falls?|thinking|of|about|coin)$/.test(w));
}
