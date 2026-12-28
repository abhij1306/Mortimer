// Mortimer's answer to a trade somebody brings him. Written by code from past prices and his own rules: no model, so it costs nothing and can't make anything up.
const x100 = (a, b) => Math.round((100 * a) / b), s = (v, n = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(n)}%`, money = (x) => `$${x >= 1000 ? Math.round(x).toLocaleString('en-US') : x >= 1 ? x.toFixed(2) : +x.toPrecision(3)}`, short = (idea) => { const t = idea.split(':')[0]; return t.length > 60 ? '' : t; };
const span = (n) => (n % 30 === 0 && n >= 60 ? `${n / 30} months` : `${n} days`), many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** One condition of a rule in plain words, with where the coin stands today. Null when it can't be said plainly. */
export function gap({ measure, n, op, value, of }, now, top) {
  if (of || !Number.isFinite(now)) return null; const v = Math.abs(value), key = measure + op;
  return { 'vs_prior_high>': top && `closes above ${money(top)}, its highest price in ${span(n)}`, 'from_high>': top && `closes above ${money(top * (1 - v / 100))}, within ${v}% of its ${n}-day high`, 'volume_ratio>': `trades ${v === 2 ? 'twice' : `${v} times`} its usual volume in a day, now ${now.toFixed(1)} times`, 'daily_swing<': `calms down to moves under ${v}% a day over ${span(n)}, now ${now.toFixed(1)}%`, 'return_rank>': `beats ${v}% of large coins over ${span(n)}, now ${Math.round(now)}%` }[key] || null;
}

/** `r` is what the graveyard found, `kept` and `out` the rules he trusts and the ones he threw away, each with `fits` when the coin meets it today. */
export function why(r, { kept = [], out = [] } = {}) {
  const against = [], good = [], change = [], n = r.past, hit = x100(r.stopped, n), btc = r.coin === 'BTC', meets = r.listed ? kept.filter((k) => k.fits) : [], bad = out.filter((k) => k.fits && k.average_pct < 0).sort((a, b) => a.average_pct - b.average_pct), worst = bad.find((k) => short(k.idea)) ?? bad[0];
  if (!r.listed) against.push(`${r.name} isn’t among the 40 most traded coins. His risk officer refuses it before the odds are even read.`);
  if (hit >= 30) against.push(`Your ${r.stop}% exit was hit in ${hit} of 100 trades, usually by day ${r.stop_day}.${r.came_back >= 10 ? ` ${x100(r.came_back, r.stopped)} of 100 of those were back in profit by the last day.` : ''}${r.daily_pct ? ` ${r.name} moves ${r.daily_pct.toFixed(1)}% on an ordinary day.` : ''}`);
  if (!btc && Number.isFinite(r.bitcoin_same_days_pct)) { if (r.average_pct <= r.bitcoin_same_days_pct) against.push(`Bitcoin did better on the same days: ${s(r.bitcoin_same_days_pct)} a trade against ${s(r.average_pct)}.`); else if (r.average_pct > 0) good.push(`The average beat Bitcoin on the same days: ${s(r.average_pct)} a trade against ${s(r.bitcoin_same_days_pct)}.`); }
  if (r.listed && kept.length) {
    for (const k of meets.slice(0, 2)) good.push(`It meets a rule he kept, ${short(k.idea) ? `“${short(k.idea)}”` : 'one he wrote himself'}.${k.since ? ` Since 2025 those trades made ${s(k.since.avg_net_pct)} on average, Bitcoin ${s(k.since.bitcoin_pct)}.` : ''}`);
    if (!meets.length) against.push(`None of the ${kept.length} rules he kept would buy it today.${bad.length ? ` ${many(bad.length, 'rule', 'rules')} he threw out would. ${short(worst.idea) ? `“${short(worst.idea)}”` : bad.length > 1 ? 'The worst' : 'It'} lost ${Math.abs(worst.average_pct).toFixed(1)}% a trade.` : ''}`);
    // A rule that only adds a condition to another one is no easier to meet, so it isn't worth a line of its own.
    if (!meets.length) for (const k of kept) { if (kept.some((o) => o !== k && o.needs.length < k.needs.length && o.needs.every((a) => k.needs.some((b) => a.measure === b.measure && a.n === b.n && a.value === b.value && !b.of)))) continue; const miss = k.needs.filter((c) => !c.ok).map((c) => gap(c, c.now, c.top)); if (miss.length && miss.every(Boolean)) change.push(`${r.name} ${miss.join(', and ')}.`); }
  }
  if (r.collapsed >= 3) against.push(`${r.collapsed} coins that looked like this fell 90% or more within a year.`);
  if (r.won_pct >= 50) good.push(`${r.won_pct} of 100 trades like this made money.`);
  // Alike days say one thing and a rule he trusts says another: that is a split, and he says so.
  const split = r.verdict === 'doubtful' && meets.some((k) => k.grade === 'strong');
  const signs = []; if (!r.listed) signs.push({ big: 'Too small', text: 'Not one of the 40 most traded coins. He won’t touch it.' });
  if (meets.length) signs.push({ big: `${meets.length} of ${kept.length}`, text: `of his rules like${meets.length === 1 ? 's' : ''} it today.`, good: true }); if (hit >= 30) signs.push({ big: `${hit} in 100`, text: `fell ${r.stop}% and got sold at a loss. Usually by day ${r.stop_day}.` });
  if (!btc && Number.isFinite(r.bitcoin_same_days_pct)) signs.push(r.average_pct <= r.bitcoin_same_days_pct ? { big: s(r.average_pct), text: `is the average result. Bitcoin on the same days: ${s(r.bitcoin_same_days_pct)}.` } : { big: s(r.average_pct), text: `on average, against ${s(r.bitcoin_same_days_pct)} for Bitcoin on the same days.`, good: r.average_pct > 0 });
  if (r.listed && kept.length && !meets.length) signs.push({ big: `0 of ${kept.length}`, text: 'of his rules would buy it today.' }); if (r.collapsed >= 3) signs.push({ big: `${r.collapsed} coins`, text: 'looked just like this, then lost 90%.' });
  return { ...(split ? { split } : {}), signs: signs.slice(0, 4), against: against.slice(0, 4), good, change: change.slice(0, 3) };
}
