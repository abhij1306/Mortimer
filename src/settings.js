// What the owner can shape. Every number has a floor and a ceiling here, in code, so neither the owner's hurry nor an agent can go past them.
// `loosens` says which direction adds risk: the agents may ask for that, but only the owner's own confirmation applies it.
const num = (label, about, value, min, max, step, unit, loosens) => ({ type: 'number', label, about, value, min, max, step, unit, loosens });
const flag = (label, about, value, loosens) => ({ type: 'flag', label, about, value, loosens });
const pick = (label, about, value, options, loosens) => ({ type: 'pick', label, about, value, options, loosens });
const text = (label, about, value = '', max = 600) => ({ type: 'text', label, about, value, max });
const coins = (label, about) => ({ type: 'coins', label, about, value: [] });

export const FIELDS = {
  mandate: text('Standing orders', 'What you want from this desk, in your own words. Every agent reads it before it works.'),
  account: { ...num('Account size', 'Turns percentages into dollars on your screen. The agents and visitors never see it.', 10_000, 100, 100_000_000, 100, '$'), private: true },
  risk_per_call: num('Risk per call', 'The most one call may lose, costs included.', 1, 0.1, 3, 0.1, '%', 'up'),
  risk_total: num('Risk across the book', 'The most all open calls may lose together at their stops.', 4, 0.5, 12, 0.5, '%', 'up'),
  crash_loss: num('Loss in a crash', 'The most the whole book may lose if Bitcoin falls 25% at once.', 8, 1, 25, 0.5, '%', 'up'),
  per_coin: num('Most in one coin', 'Share of the account.', 10, 1, 30, 1, '%', 'up'),
  invested: num('Most in coins at once', 'Share of the account. Coins fall together.', 40, 5, 100, 5, '%', 'up'),
  open_calls: num('Open calls', 'How many may run at the same time.', 6, 1, 15, 1, '', 'up'),
  calls_per_shift: num('New ideas per run', 'How many it may put in front of you in one day.', 3, 1, 6, 1, '', 'up'),
  proof: pick('Proof needed', 'How much past evidence a chart, futures or on-chain call must have.', 'some', { strong: 'Only strong', some: 'Some or better', weak: 'Weak allowed, at a quarter of the size' }, ['strong', 'some', 'weak']),
  untested: flag('Untested news calls', 'News can’t be tested on the past the same way. Allows news calls at one sixth of the normal risk.', true, true),
  hold_min: num('Shortest hold', '', 3, 1, 120, 1, 'days'),
  hold_max: num('Longest hold', '', 90, 2, 365, 1, 'days'),
  options: flag('Bitcoin options', 'Only positions whose largest loss is known in advance.', true, true),
  options_risk: num('Risk in options', 'The most all open option positions may lose together.', 2, 0.25, 6, 0.25, '%', 'up'),
  sell_options: flag('Positions that collect premium', 'Credit spreads and iron condors. They win often and lose big when they lose, still inside your limits.', true, true),
  only_coins: coins('Only these coins', 'Leave empty for the 40 most traded.'),
  never_coins: coins('Never these coins', ''),
  shift_on: flag('Run every day by itself', 'Off until you switch it on. The machine then wakes at the time you choose, runs the agents and goes back to sleep.', false, true),
  hearings: flag('Hear a visitor’s trade', 'After each run, the crew argues over the trade most visitors asked for, in public. About $0.30.', true),
  shift_at: { type: 'time', label: 'At this time', about: 'India time. New daily prices arrive about 6:30 AM.', value: '07:00' },
  effort: pick('Thinking', 'Light and Normal use smaller Claude models. Deep gives Mortimer the largest one and costs about twice as much.', 'normal', { light: 'Light', normal: 'Normal', deep: 'Deep' }),
  day_budget: num('AI budget a day', 'The desk stops for the day when it is spent.', 4, 0.5, 8, 0.5, '$'),
  visitor_budget: num('AI money for visitors, a day', 'Lets your agents argue over a visitor’s own trade, live. About $0.10 each, inside the daily AI budget. 0 switches it off.', 0, 0, 4, 0.25, '$', 'up'),
};
export const defaults = () => ({ ...Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, structuredClone(f.value)])), crew_off: [], crew_orders: {}, custom: [] });
/** Settings as saved, with anything newer filled in. */
export const complete = (s) => ({ ...defaults(), ...Object.fromEntries(Object.entries(s ?? {}).filter(([k]) => k in defaults())) });

const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Checks one new value and returns it cleaned, or explains what is wrong. */
export function check(key, v) {
  const f = FIELDS[key]; if (!f) throw new Error(`There is no setting called ${key}`);
  if (f.type === 'number') { const x = typeof v === 'string' ? +v.replace(/[$,%\s]/g, '') : +v; if (!Number.isFinite(x) || v === '' || v === null) throw new Error(`${f.label} must be a number`); if (x < f.min || x > f.max) throw new Error(`${f.label} can be ${f.min} to ${f.max}${f.unit === '%' ? '%' : f.unit ? ` ${f.unit}` : ''}`); return x; }
  if (f.type === 'flag') { if (typeof v !== 'boolean') throw new Error(`${f.label} is on or off`); return v; }
  if (f.type === 'pick') { if (!Object.hasOwn(f.options, v)) throw new Error(`${f.label} is one of: ${Object.keys(f.options).join(', ')}`); return v; }
  if (f.type === 'time') { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Error('The time looks like 07:00'); return v; }
  if (f.type === 'coins') { const a = (Array.isArray(v) ? v : String(v ?? '').split(/[\s,]+/)).map((x) => String(x).toUpperCase().replace(/[^A-Z0-9_.]/g, '')).filter(Boolean); if (a.length > 60) throw new Error('Up to 60 coins'); return [...new Set(a)]; }
  return line(v, f.max);
}
/** Would this change let the desk lose more than before? */
export function loosens(key, from, to) {
  const f = FIELDS[key]; if (!f?.loosens && f?.type !== 'coins') return false;
  if (f.type === 'number') return to > from; if (f.type === 'flag') return to === f.loosens && from !== to; if (f.type === 'pick') return f.loosens.indexOf(to) > f.loosens.indexOf(from);
  return key === 'never_coins' ? from.some((c) => !to.includes(c)) : from.length > 0 && (to.length === 0 || to.some((c) => !from.includes(c)));
}
/** Applies one change and returns the new settings. */
export function change(s, key, v) {
  const next = { ...complete(s), [key]: check(key, v) }; if (next.hold_max < next.hold_min) throw new Error('The longest hold is shorter than the shortest hold'); return next;
}
export const say = (key, v) => { const f = FIELDS[key]; return f.type === 'flag' ? (v ? 'on' : 'off') : f.type === 'pick' ? f.options[v] : f.type === 'coins' ? v.join(', ') || 'none' : f.unit === '$' ? `$${v.toLocaleString('en-US')}` : f.unit === '%' ? `${v}%` : `${v}${f.unit ? ` ${f.unit}` : ''}` || 'none'; };
