// Trading words, explained where they appear. Point at, tap or tab to an underlined word or a question mark.
const TERMS = [
  ['calls?(?! options?| spread)', 'A trade idea put to the owner, to approve or reject.'],
  ['stop(?:ped out)?(?! using)', 'A price below what you paid, chosen in advance. If it is reached you sell, so a loss stays small.'],
  ['base rate', 'How often trades like this worked out in the past, before looking at anything special about this one.'],
  ['(?:50|100|200)-day average(?: price)?', 'The average price over that many days. Being below it usually means the price has been falling.'],
  ['downtrend', 'A market that has mostly been falling for months.'],
  ['uptrend', 'A market that has mostly been rising for months.'],
  ['ordinary buying', 'Buying the same coins on the same days without any rule. A rule has to beat this to be worth anything.'],
  ['open interest', 'The total size of futures bets still open. A big rise means more borrowed money in the market.'],
  ['funding(?: rates?| data)?', 'A small regular fee between people betting on a rise and people betting on a fall. It shows which side is crowded.'],
  ['futures', 'Bets on a coin’s later price, usually with borrowed money.'],
  ['shorts|short sellers?', 'People who make money if the price falls.'],
  ['longs', 'People who make money if the price rises.'],
  ['volatility', 'How much the price swings. High means big moves, up or down.'],
  ['correlation', 'How closely two prices move together. 1 is lockstep, 0 is no link.'],
  ['(?:token )?unlocks?', 'A date when coins that were locked away can be sold, which often pushes the price down.'],
  ['staking', 'Locking coins up to help run a blockchain, for a reward.'],
  ['ETFs?', 'A fund you can buy on the stock market that holds the coin for you.'],
  ['(?:put )?credit spreads?|put spreads?', 'Two options at once: you are paid now, and lose a known amount if the price goes the wrong way.'],
  ['iron condors?', 'Four options that pay if the price stays inside a range. The largest loss is known.'],
  ['(?<=\\b(?:a|the|long|short|bear|bitcoin) )puts?|puts?(?= options?| position)', 'An option that gains when the price falls.'],
  ['options?(?= trade| position| prices?|\\b)', 'A contract that pays depending on where the price is on a set day.'],
  ['premium', 'The price paid for an option.'],
  ['on-chain', 'Read from the blockchain itself, where every transfer is public.'],
  ['holder profit', 'Whether the average owner of the coin is sitting on a gain or a loss.'],
  ['breakouts?', 'The price rising above its highest point of recent weeks.'],
  ['mainnet', 'The real, live version of a blockchain, as opposed to a test copy.'],
  ['drawdown', 'How far the price has fallen from its highest point.'],
].map(([re, say]) => [new RegExp(`(^|[^\\w&;-])(${re})(?![\\w-])`, 'i'), say]);
const rules = new Map();
/** Tells this module what the numbered rules are called, so a reader never meets a bare "T8". */
export const learn = (list) => { for (const r of list) { const n = r.idea.split(':')[0]; rules.set(r.id, n.length <= 48 && !/T\d/.test(n) ? n.charAt(0).toLowerCase() + n.slice(1) : `rule ${r.id}`); } };
/** An agent's words with rule numbers turned into names. */
export const named = (t) => String(t ?? '').replace(/\b(rules?|test) (?=T\d+\b)/gi, (m, w) => (/^rules$/i.test(w) ? m : '')).replace(/\b(T\d+) \(([^)]*)\)/g, (m, id, says) => (rules.has(id) && says.toLowerCase() === rules.get(id) ? says : m)).replace(/ \((T\d+)\)/g, (m, id) => (rules.has(id) ? '' : m)).replace(/\bT\d+\b/g, (id) => rules.get(id) ?? id).replace(/^[a-z]/, (c) => c.toUpperCase());
/** Takes text that is already safe HTML. Marks the first use of each term, never inside a tag, at most five in one piece. */
export function explain(html) {
  const parts = html.split(/(<[^>]*>)/), found = [];
  for (const [re, say] of TERMS) {
    if (found.length >= 5) break; let inside = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; if (/^<(a|button)\b/.test(p)) inside++; else if (/^<\/(a|button)>/.test(p)) inside--; if (p[0] === '<' || inside || !re.test(p)) continue;
      parts[i] = p.replace(re, (_, before, word) => `${before}\u0001${found.push(`<span class="term" role="button" tabindex="0" data-tip="${say}" aria-label="${word}: ${say}">${word}</span>`) - 1}\u0002`); break;
    }
  }
  return parts.join('').replace(/\u0001(\d+)\u0002/g, (_, i) => found[i]);
}
/** A question mark that holds background nobody needs at first sight. `text` is plain. */
export const hint = (text) => { const t = String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); return t ? `<button type="button" class="hint" data-tip="${t}" aria-label="${t}">?</button>` : ''; };
export function watchHints() {
  const box = document.getElementById('hint'); let on = null;
  const hide = () => { box.hidden = true; on = null; }, show = (el) => { on = el; box.textContent = el.dataset.tip; box.hidden = false; const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight; box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; box.style.top = `${r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8}px`; }, at = (e) => e.target.closest?.('[data-tip]');
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const el = at(e); if (el) show(el); else if (on && on !== document.activeElement) hide(); });
  document.addEventListener('focusin', (e) => { const el = at(e); if (el) show(el); else hide(); });
  document.addEventListener('click', (e) => { const el = at(e); if (!el) return hide(); e.preventDefault(); show(el); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); }); document.addEventListener('scroll', hide, true);
}
const JOBS = { lead: 'Leads', regime: 'Whole market', technical: 'Price charts', options: 'Bitcoin options', news: 'News', positioning: 'Futures', onchain: 'Blockchain', risk: 'Risk', review: 'Past mistakes' };
export const jobOf = (id, own) => JOBS[id] ?? own;
const NAMES = { close_vs_avg: 'Price against its average', return: 'Price change', from_high: 'Distance below its high', rsi: 'RSI, a speed gauge', volume_ratio: 'Trading volume against normal', daily_swing: 'Usual daily move', band_squeeze: 'How quiet the price is', vs_prior_high: 'Above its old high', vs_prior_low: 'Below its old low', range_place: 'Place in its range', true_range: 'Daily high to low', trend_gap: 'Fast average against slow', market_buying: 'Share of eager buyers', funding: 'Fee paid by futures buyers', open_interest: 'Change in open futures bets', crowd_longs: 'How bullish the crowd is', whale_longs: 'How bullish big traders are', holder_profit: 'Average owner’s profit', holder_profit_place: 'Owner profit against its past', address_growth: 'Growth in active wallets', exchange_coins: 'Coins waiting on exchanges', return_rank: 'Rank among all coins' };
export const measureName = (k) => NAMES[k];
