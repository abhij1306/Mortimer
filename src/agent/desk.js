// The desk: one ongoing conversation between the owner and Mortimer, who sends specialists to work and puts calls in front of the owner.
// The same agent runs the daily shift and answers a question at midnight. Code holds the limits, the arithmetic, the settings and the record.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { MEASURES } from '../lab.js';
import { ABOUT } from '../forge.js';
import { STRUCTURES } from '../options.js';
import { PROOF, held } from '../risk.js';
import { FIELDS, change, check, complete, defaults, loosens, say } from '../settings.js';
import { Strategies, brief } from '../strategies.js';
import { CREW, HOUSE, SUPPORT, LEAD } from './crew.js';
import { Stopped, clean, runAgent } from './loop.js';

const MODELS = { light: { lead: ['claude-sonnet-5-6', 'low'], crew: ['claude-haiku-5-5', 'medium'] }, normal: { lead: ['claude-sonnet-5-6', 'high'], crew: ['claude-sonnet-5-6', 'medium'] }, deep: { lead: ['claude-opus-5-6', 'high'], crew: ['claude-sonnet-5-6', 'high'] } };
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false }), S = (description, more = {}) => ({ type: 'string', description, ...more }), N = (description) => ({ type: 'number', description }), A = (items, description, maxItems) => ({ type: 'array', items, description, ...(maxItems ? { maxItems } : {}) });
const cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n), utc = () => new Date().toISOString().slice(0, 10);
const LONG = 110_000; // tokens after which Mortimer starts a fresh page with a short recap
export const fresh = () => ({ settings: defaults(), calls: [], guidance: [], lessons: [], positions: {}, pending: [], n: 1 });
const RULE = obj({ idea: S('Why this should work, in one sentence'), conditions: A(obj({ measure: S(`One of ${Object.keys(MEASURES).join(', ')}, or the id of a measuring tool the crew built, like M1`), n: N('Days'), op: S('', { enum: ['>', '<'] }), value: N('Threshold'), of: S('Set to BTC to measure Bitcoin instead of the coin itself', { enum: ['BTC'] }) }, ['measure', 'n', 'op', 'value']), 'All must hold on the same day', 5), stop_pct: N('Sell if it falls this % (3 to 50)'), target_pct: N('Sell if it rises this % (up to 500)'), hold_days: N('Sell after this many days at the latest (2 to 250)') });
const COINS = A(S('Coin symbol, like ETH'), 'Coins', 5);

export class Desk {
  constructor({ dir = 'data', client, purse, market, feed, recall = null }) { Object.assign(this, { dir, client, purse, market, feed, recall, queue: [], busy: null, state: fresh(), talk: { messages: [], size: 0, seen: '' }, searched: {} }); this.book = new Strategies(`${dir}/strategies.json`, market); }
  async open() {
    const get = (f, none) => readFile(`${this.dir}/${f}`, 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return none; throw e; });
    this.state = { ...fresh(), ...(await get('state.json', {})) }; this.state.settings = complete(this.state.settings); this.talk = await get('talk.json', this.talk); await this.book.open(); return this;
  }
  async keep() { const put = async (f, x) => { await mkdir(this.dir, { recursive: true }); await writeFile(`${this.dir}/${f}.new`, JSON.stringify(x), { mode: 0o600 }); await rename(`${this.dir}/${f}.new`, `${this.dir}/${f}`); }; return (this.line = (this.line ?? Promise.resolve()).catch(() => {}).then(async () => { await put('state.json', this.state); await put('talk.json', this.talk); })); }
  id(k) { return `${k}${this.state.n++}`; }
  get st() { return this.state.settings; }
  crew() { const own = Object.fromEntries((this.st.custom ?? []).map((c) => [c.id, { ...c, prompt: `You are a specialist the owner hired. Your job: ${c.job}. The owner's instructions: ${c.orders}`, custom: true }])), all = { ...CREW, ...own }; if (!this.st.options) delete all.options; return Object.fromEntries(Object.entries(all).filter(([k]) => !this.st.crew_off.includes(k))); }

  // ---- what the owner can do ----
  /** Queues a message for Mortimer. Replies arrive through the feed. */
  say(text, { shift = false } = {}) {
    const t = cut(text, 4000); if (!t) throw new Error('Say something first'); if (this.queue.length >= 5) throw new Error('Five messages are already waiting'); const talk = `X${Date.now()}`;
    const item = this.feed.add(shift ? { kind: 'shift', talk, public: true, text: 'Daily shift' } : { kind: 'owner', talk, text: t }); this.queue.push({ text: t, talk, shift, item }); this.run(); return item.id;
  }
  stop() { this.queue.length = 0; this.busy?.stop.abort(); return !!this.busy; }
  async run() {
    if (this.busy) return; const job = this.queue.shift(); if (!job) return; this.busy = { ...job, stop: new AbortController() }; this.tellStatus();
    const before = { n: this.talk.messages.length, seen: this.talk.seen };
    try { await this.ready(job); if (job.shift) await this.review(job); await this.lead(job); } catch (e) {
      this.talk.messages.length = before.n; this.talk.seen = before.seen; // an unfinished exchange can't be continued, so it is taken back out of Mortimer's memory
      for (const x of this.feed.items) if (x.talk === job.talk && x.status === 'working') this.feed.set(x, { status: e.code === 'stopped' ? 'stopped' : 'failed' });
      if (!(e instanceof Stopped) && e.code !== 'budget') console.error(e); this.notice(job, e.code === 'stopped' ? 'Stopped. Nothing was decided.' : `The work stopped before it was finished. ${e.message}`, 'bad');
    }
    await this.keep(); this.busy = null; this.tellStatus(); this.run();
  }
  tellStatus() { this.feed.tell({ status: this.status() }); }
  status() { return { busy: !!this.busy, shift: !!this.busy?.shift, waiting: this.queue.length }; }
  notice(job, text, tone = 'plain') { return this.feed.add({ kind: 'notice', talk: job?.talk, public: !!job?.shift, text, tone }); }

  answer(id, what, note = '') {
    const c = this.state.calls.find((x) => x.id === id); if (!c) throw new Error('That call is gone'); if (c.status !== 'waiting') throw new Error('That call has already started, so your answer is fixed'); if (!['approved', 'rejected', null].includes(what)) throw new Error('Approve, reject or undo');
    c.answer = what; c.note = what === 'rejected' ? cut(note, 500) || null : null; this.changed(c); return this.keep();
  }
  changed(c) { for (const x of this.feed.items) if (x.call === c.id) this.feed.tell({ item: x }, x); this.feed.tell({ refresh: true }); }
  set(key, value, by = 'owner') {
    const from = this.st[key], next = change(this.st, key, value), to = next[key]; if (JSON.stringify(from) === JSON.stringify(to)) return { same: true };
    this.state.settings = next; this.feed.tell({ refresh: true }); return { key, label: FIELDS[key].label, from: say(key, from), to: say(key, to), by };
  }
  setCrew({ id, on, orders }) { if (!CREW[id] && !this.st.custom.some((c) => c.id === id)) throw new Error('There is no such specialist'); if (on !== undefined) this.st.crew_off = on ? this.st.crew_off.filter((x) => x !== id) : [...new Set([...this.st.crew_off, id])]; if (orders !== undefined) this.st.crew_orders = { ...this.st.crew_orders, [id]: cut(orders, 500) }; this.feed.tell({ refresh: true }); }
  hire({ name, job, orders, tools = [], search = false }) {
    if (this.st.custom.length >= 4) throw new Error('Four hired specialists is the most'); const n = cut(name, 24), j = cut(job, 60), o = cut(orders, 800); if (!n || !j || !o) throw new Error('A specialist needs a name, a job and instructions'); const allowed = Object.keys(this.instruments({})); for (const t of tools) if (!allowed.includes(t)) throw new Error(`There is no instrument called ${t}`);
    const c = { id: `own${this.state.n++}`, name: n, job: j, does: j, orders: o, tools: [...new Set(tools)], search: !!search }; this.st.custom.push(c); this.feed.tell({ refresh: true }); return c;
  }
  fire(id) { this.st.custom = this.st.custom.filter((c) => c.id !== id); this.feed.tell({ refresh: true }); }
  confirm(id, yes) { const p = this.state.pending.find((x) => x.id === id); if (!p) throw new Error('That request is gone'); this.state.pending = this.state.pending.filter((x) => x !== p); const item = this.feed.items.find((x) => x.pending === id); if (yes) this.set(p.key, p.value); if (item) this.feed.set(item, { status: yes ? 'done' : 'declined' }); return this.keep(); }
  guide(text) { const t = cut(text, 500); if (!t) throw new Error('Write the guidance first'); const g = { id: this.id('G'), text: t, on: utc() }; this.state.guidance.push(g); this.feed.tell({ refresh: true }); return g; }
  forget(id) { for (const x of [...this.state.guidance, ...this.state.lessons]) if (x.id === id) x.off = true; this.feed.tell({ refresh: true }); return this.keep(); }
  share(talk, on) { for (const x of this.feed.items) if (x.talk === talk) this.feed.set(x, { public: !!on }); }

  // ---- getting ready ----
  async ready(job) {
    const day = utc(); if (this.day === day && this.market_status) return; const item = this.feed.add({ kind: 'notice', talk: job.talk, public: !!job.shift, text: 'Fetching the newest prices, futures, blockchain and volatility figures', status: 'working' });
    const s = await this.market.call('load', { fresh: true }), old = (Date.parse(day) - Date.parse(s.as_of)) / 86_400_000; if (old > 3) throw new Stopped(`The newest prices are from ${s.as_of}. That is too old to work with.`);
    this.market_status = s; this.state.coins = s.coins; this.day = day; await this.score(); await this.book.renew(s.as_of, day);
    const down = Object.keys(s.faults); this.feed.set(item, { status: 'done', text: `Market data is in, up to the close of ${s.as_of}.${down.length ? ` These sources did not answer, so older figures are used: ${down.join(', ')}.` : ''}` }); await this.keep();
  }
  async score() { const r = await this.market.call('follow', { calls: this.state.calls }); for (const c of r.calls) Object.assign(this.state.calls.find((x) => x.id === c.id), c); this.feed.tell({ refresh: true }); return r.news; }
  /** Coroner examines calls that ended since last time. Every lesson has to name the calls it comes from. */
  async review(job) {
    const done = this.state.calls.filter((c) => c.status === 'closed' && !c.examined), said = this.state.calls.filter((c) => c.answer === 'rejected' && c.note && !c.heard), ids = new Set([...done, ...said].map((c) => c.id)); if (!ids.size) return;
    const lessons = { name: 'file_lessons', description: 'File the lessons and finish.', input_schema: obj({ headline: S('One sentence'), lessons: A(obj({ text: S('A lesson the desk can act on'), from: A(S('Call id'), 'Calls it comes from'), sure: S('', { enum: ['low', 'medium', 'high'] }), replaces: S('Id of an older lesson this one replaces') }, ['text', 'from', 'sure']), '', 4) }), run: (a) => { for (const l of a.lessons) if (!l.from.length || !l.from.every((x) => ids.has(x))) throw new Error(`"from" must name calls among ${[...ids].join(', ')}`); for (const l of a.lessons) { const o = this.state.lessons.find((x) => x.id === l.replaces); if (o) o.off = true; this.state.lessons.push({ id: this.id('L'), text: cut(l.text, 300), from: l.from, sure: l.sure, on: utc() }); } return { headline: cut(a.headline, 200), report: a.lessons.map((l) => l.text).join(' ') }; } };
    const show = ({ curve, book_after, legs, ...c }) => c; await this.work(job, 'review', SUPPORT.review, `Calls that ended: ${JSON.stringify(done.map(show))}\nCalls the owner rejected, with their reason: ${JSON.stringify(said.map((c) => ({ id: c.id, coin: c.coin, why: c.why, owners_reason: c.note })))}\nLessons on file: ${JSON.stringify(this.state.lessons.filter((l) => !l.off))}`, [lessons], { finish: 'file_lessons', shown: 'Examine the calls that ended.' });
    for (const c of done) c.examined = true; for (const c of said) c.heard = true;
  }

  // ---- instruments ----
  instruments({ by = 'lead', job } = {}) {
    const m = (op, a) => this.market.call(op, a), today = () => utc();
    return {
      market_regime: { description: "What kind of market it is now, what followed that kind before, breadth, and the strongest and weakest coins. From real closing prices.", input_schema: obj({}), run: () => m('regime') },
      scan_coins: { description: `Rank the coins the desk follows today by one measure. Measures: ${Object.entries(MEASURES).filter(([k]) => k !== 'return_rank').map(([k, v]) => `${k}: ${v[0]}`).join('; ')}.`, input_schema: obj({ measure: S('', { enum: Object.keys(MEASURES).filter((k) => k !== 'return_rank') }), n: N('Days'), top: N('How many, up to 20'), order: S('', { enum: ['high', 'low'] }) }), run: (a) => m('scan', a) },
      coin_chart: { description: 'Facts about the charts of up to 5 coins: trend, averages, highs and lows, volatility, volume, and how each moves with Bitcoin.', input_schema: obj({ coins: COINS }), run: (a) => m('chart', a) },
      futures_positions: { description: 'Funding, open interest, and how long the crowd and the biggest traders are, for up to 5 coins. Each figure carries its date.', input_schema: obj({ coins: COINS }), run: (a) => m('futures', a) },
      onchain_activity: { description: 'From the blockchains, for up to 5 coins: whether the average holder is in profit, growth in active addresses, and coins moving on or off exchanges.', input_schema: obj({ coins: COINS }), run: (a) => m('chain', a) },
      strategy_book: { description: 'Every rule this desk has tested, with its grade, results and the coins that meet it today. Look here before testing.', input_schema: obj({ school: S('Only rules of one school', { enum: ['technical', 'positioning', 'onchain', 'all'] }) }), run: async ({ school }) => { const a = this.book.all.filter((t) => school === 'all' || t.by === school); return { rules_tested_in_90_days: this.book.tries(today()), rules: a.map(brief), tools_the_crew_built: this.book.tools.map(({ id, name, what, by }) => ({ id, name, what, by })) }; } },
      test_strategy: { description: 'Test a buying rule on every coin that was among the 40 most traded on each day since 2017, including coins that later collapsed, on real daily candles after 1% of costs. Compared with ordinary buying of the same coins. Grades: strong, some, weak, against, too few. Returns an id like T12 and the coins that meet the rule today. Every new rule raises the bar for the next.', input_schema: RULE, run: async ({ idea, ...r }) => brief(await this.book.add(r, { idea: cut(idea, 200), by, today: today() })) },
      build_measure: { description: `Build a measuring tool of your own when the ready-made measures can't say what you mean. You write one small JavaScript function (b, i, btc) => number, and this machine runs it over every day of every coin since 2017 in a sealed box with no network. It gets each day with nothing after it, so it can't see the future. You get back an id like M1, how its past values spread (use that to pick a threshold) and what it says today. Then use the id as "measure" in test_strategy, where it is judged as strictly as any other rule. ${ABOUT}`, input_schema: obj({ name: S('Short plain name, at most 40 characters'), what: S('What it measures and what a high value means, in one sentence'), code: S('The function, at most 4000 characters') }), run: async ({ name, what, code }) => { const { first, ...t } = await this.book.build({ name: cut(name, 40), what: cut(what, 240), code: code.trim().replace(/;$/, ''), by, today: today() }); this.feed.tell({ refresh: true }); return { id: t.id, name: t.name, what: t.what, code: t.code, ...first, for_agent: { id: t.id, name: t.name, ...first } }; } },
      graveyard: { description: 'Buying a coin today with a given stop and longest holding time: what really became of every past trade that looked the same on its first day (trend, fall from its high, daily swing, Bitcoin\'s trend), coins that later collapsed included. A base rate, not a tested edge: it can bury an idea, never prove one.', input_schema: obj({ coin: S('Symbol'), stop_pct: N('3 to 50'), hold_days: N('2 to 180') }), run: async ({ coin, stop_pct, hold_days }) => { const { paths, stops_by_day, ...r } = await m('ghosts', { coin, stop: stop_pct, hold: hold_days }); return r; } },
      after_events: { description: 'What a coin really did 1, 7 and 30 days after given past dates, next to Bitcoin. Use dates a source states.', input_schema: obj({ events: A(obj({ coin: S('Symbol'), date: S('yyyy-mm-dd') }), 'Past events of one kind', 25) }), run: (a) => m('after', a) },
      option_volatility: { description: "Bitcoin option volatility by time to expiry, with skew, next to how much Bitcoin really moved, and where it stands against its own past.", input_schema: obj({}), run: async () => { const { history, ...v } = await m('volatility'); return { ...v, history, for_agent: v }; } },
      price_option_position: { description: `Build one Bitcoin options position with a known largest loss and see its estimated cost, break-evens, sensitivities, how it did over every past day on record, and its id (like O7). Structures: ${Object.entries(STRUCTURES).map(([k, v]) => `${k} (${v.view})`).join(', ')}. Deltas run from 0.05 (far away, unlikely) to 0.7.`, input_schema: obj({ structure: S('', { enum: Object.keys(STRUCTURES) }), days: N('Days to expiry, 7 to 90'), near_delta: N('Delta of the strike nearest the price, for example 0.5 or 0.25'), far_delta: N('Delta of the protecting or capping strike, smaller than near_delta') }), run: async (spec) => { const p = await m('structure', spec), test = await m('testOptions', { spec }), id = this.id('O'); this.state.positions[id] = { ...p, spec, test, on: today() }; const all = Object.keys(this.state.positions); for (const k of all.slice(0, Math.max(0, all.length - 60))) delete this.state.positions[k]; const { curve, ...rest } = p; return { id, ...p, record: test, for_agent: { id, ...rest, record: test } }; } },
      test_option_position: { description: 'How a structure did only on past days when option volatility was dear or cheap against what Bitcoin had really done over 30 days (implied minus real, in points). For judging whether today is a good day for it.', input_schema: obj({ structure: S('', { enum: Object.keys(STRUCTURES) }), days: N('Days to expiry'), near_delta: N(''), far_delta: N(''), min_premium: N('Only days when implied minus real was at least this'), max_premium: N('Only days when it was at most this') }, ['structure', 'days', 'near_delta', 'far_delta']), run: ({ min_premium, max_premium, ...spec }) => m('testOptions', { spec, when: { min_premium, max_premium } }) },
    };
  }
  recallTool() { return { recall_past: { description: 'Search what this desk found, proposed, refused and learned on earlier days, by meaning.', input_schema: obj({ question: S('What to look for') }), run: async ({ question }) => { if (!this.recall) throw new Error('The long memory is not connected'); const r = await this.recall.find(cut(question, 300)); return r.length ? r : 'Nothing like that on file.'; } } }; }
  search(max) { return { type: 'web_search_20260318', name: 'web_search', max_uses: max, allowed_callers: ['direct'] }; }

  /** Runs one agent and shows its work, step by step, in the feed. */
  async work(job, who, person, task, tools, { finish, server = [], shown = task, model, turns = 9 } = {}) {
    const item = this.feed.add({ kind: 'run', talk: job.talk, public: !!job.shift, who, name: person.name, job: person.job, task: cut(shown, 700), status: 'working', steps: [], notes: [] }), [mdl, effort] = model ?? MODELS[this.st.effort].crew, began = Date.now();
    const orders = this.st.crew_orders[who], system = `${HOUSE}\n\nYou are ${person.name}. ${person.prompt}${this.st.mandate ? `\n\nThe owner's standing orders for the desk: ${this.st.mandate}` : ''}${orders ? `\nThe owner's orders for you: ${orders}` : ''}\n\nSay in one short sentence what you are about to check before you use your instruments. Finish with ${finish}.`;
    try {
      const r = await runAgent({ client: this.client, purse: this.purse, perDay: this.st.day_budget, model: mdl, effort, system, messages: [{ role: 'user', content: `${this.context()}\n\nYOUR TASK\n${task}` }], tools, server, finish, turns, signal: this.busy.stop.signal, emit: (e) => this.step(item, e) });
      this.feed.set(item, { status: 'done', report: r.value, took: Math.round((Date.now() - began) / 1000) }); return r.value;
    } catch (e) { this.feed.set(item, { status: e.code === 'stopped' ? 'stopped' : 'failed', error: e.message, took: Math.round((Date.now() - began) / 1000) }); throw e; }
  }
  step(item, e) {
    if (e.type === 'tool') item.steps.push({ id: e.id, tool: e.tool, args: e.args, state: 'working' }); else if (e.type === 'result') { const s = item.steps.find((x) => x.id === e.id); if (!s) return; s.state = e.error ? 'failed' : 'done'; if (e.error) s.error = e.error; else { const { for_agent, ...d } = e.data && typeof e.data === 'object' && !Array.isArray(e.data) ? e.data : { value: e.data }; s.data = JSON.stringify(d).length < 40_000 ? d : { note: 'Too large to keep' }; } } else if (e.type === 'note') item.notes.push({ at: item.steps.length, text: e.text }); else if (e.type === 'turn' && e.more && e.text) item.notes.push({ at: item.steps.length, text: e.text }); else return;
    this.feed.set(item);
  }

  /** Facts every agent starts from. */
  context() {
    const s = this.state, open = held(s.calls), st = this.st;
    return `THE DESK TODAY\nDate: ${utc()} (UTC). Prices are daily closes up to the end of ${this.market_status.as_of}. Newest figures: ${JSON.stringify(this.market_status.newest)}.
Limits set by the owner: risk per call ${st.risk_per_call}%, whole book ${st.risk_total}%, one coin ${st.per_coin}%, coins at once ${st.invested}%, proof needed "${st.proof}", hold ${st.hold_min} to ${st.hold_max} days, options ${st.options ? `on${st.sell_options ? '' : ', but none that collect premium'}` : 'off'}, untested news calls ${st.untested ? 'allowed, very small' : 'off'}${st.only_coins.length ? `, only these coins: ${st.only_coins.join(', ')}` : ''}${st.never_coins.length ? `, never: ${st.never_coins.join(', ')}` : ''}.
Crew working today: ${Object.entries(this.crew()).map(([k, c]) => `${k} = ${c.name}, ${c.job}: ${c.does}`).join('; ')}.
Open calls: ${open.length ? open.map((c) => `${c.id} ${c.name} (${c.coin}) by ${this.nameOf(c.by)}, ${c.status}, ${c.kind === 'option' ? `largest loss ${c.risk_pct}% of the account` : `${c.size_pct}% of the account, stop ${c.stop}, target ${c.target}`}, now ${c.now_pct ?? 0}%`).join('; ') : 'none'}.
Owner's guidance: ${s.guidance.filter((g) => !g.off).map((g) => `[${g.id}] ${g.text}`).join(' | ') || 'none yet'}.
Lessons: ${s.lessons.filter((l) => !l.off).map((l) => `[${l.id}] ${l.text}`).join(' | ') || 'none yet'}.`;
  }
  nameOf(who) { return this.crew()[who]?.name ?? { ...CREW, ...SUPPORT }[who]?.name ?? 'Mortimer'; }

  // ---- specialists ----
  async specialist(job, { who, task, coins = [] }) {
    const person = Object.hasOwn(this.crew(), who) ? this.crew()[who] : null; if (!person) throw new Error(`${who} is not on the crew. Working today: ${Object.keys(this.crew()).join(', ')}`); const kit = { ...this.instruments({ by: who, job }), ...this.recallTool() }, names = [...person.tools, ...(this.recall ? ['recall_past'] : [])], tools = names.map((n) => ({ name: n, ...kit[n] })), found = new Map();
    const report = { name: 'file_report', description: 'File your report and finish.', input_schema: obj({ headline: S('Your finding in one sentence, at most 140 characters'), view: S('What it means for buyers now', { enum: ['bullish', 'bearish', 'neutral', 'mixed'] }), report: S('At most 110 words: what decides it, the two or three figures that matter, what failed, and how sure you are. Leave out what changes nothing'), ideas: A(obj({ title: S('Short name'), coin: S('Symbol'), ref: S('Id of the test (T..) or option position (O..) behind it. Leave out for a news idea'), why: S('The logic'), wrong_if: S('What would prove it wrong'), odds: N('Chance in % that it makes money after costs') }, ['title', 'coin', 'why', 'wrong_if', 'odds']), 'Only ideas you would defend. Often empty.', 4), sources: A(obj({ url: S('Exact address'), fact: S('What it states, in one sentence'), date: S('yyyy-mm-dd or unknown'), coin: S('Symbol, or MARKET') }), 'Web pages behind your claims', 12), missing: S('What you could not check') }, ['headline', 'view', 'report', 'ideas']),
      run: (a, { sources }) => {
        if (a.report.length > 1000 && !found.has('long')) { found.set('long', 1); throw new Error(`Your report has ${a.report.split(/\s+/).length} words. Cut it to 110 and file it again`); }
        for (const i of a.ideas) { if (i.ref?.startsWith('T')) { const t = this.book.get(i.ref); if (!t) throw new Error(`There is no test ${i.ref}`); if (!t.matches_now?.includes(i.coin)) throw new Error(`${i.coin} does not meet ${i.ref} today`); } else if (i.ref && !this.state.positions[i.ref]) throw new Error(`There is no option position ${i.ref}`); }
        const real = (a.sources ?? []).filter((s) => sources.has(clean(s.url))), dropped = (a.sources ?? []).length - real.length; if (person.search && dropped && !found.has('warned')) { found.set('warned', 1); throw new Error(`${dropped} of your sources are not pages the search returned. Use exact addresses from the results, or drop the claim`); } if (person.search) for (const c of [...coins, ...real.map((s) => s.coin)]) (this.searched[String(c).toUpperCase()] = { on: utc(), sources: real.filter((s) => s.coin === c || s.coin === 'MARKET') });
        return { ...a, sources: real, ...(dropped ? { dropped_sources: dropped } : {}) };
      } };
    return this.work(job, who, person, `${task}${coins.length ? `\nCoins to look at: ${coins.join(', ')}` : ''}`, [...tools, report], { finish: 'file_report', server: person.search ? [this.search(5)] : [], shown: task });
  }

  async propose(job, a) {
    if (!Object.hasOwn(this.crew(), a.specialist)) throw new Error('"specialist" must be an id from the crew list');
    const c = String(a.coin ?? 'BTC').toUpperCase(), day = utc(), fresh_ = this.state.calls.filter((x) => x.made_on === day && x.answer === null && x.status === 'waiting'), others = this.state.calls.filter((x) => !fresh_.includes(x)), known = new Set([...this.state.guidance, ...this.state.lessons].filter((x) => !x.off).map((x) => x.id)); for (const u of a.used ?? []) if (!known.has(u)) throw new Error(`${u} is not guidance or a lesson`);
    const news = Object.hasOwn(this.crew(), 'news'); if (news && this.searched[c]?.on !== day) throw new Error(`${this.nameOf('news')} has not checked the news on ${c} today. Send them first`);
    let base, ceiling, evidence; const cap = (x, what) => { if (a.odds > x) throw new Error(`${what}, so ${a.odds}% is too hopeful. ${Math.floor(x)}% is the most you can claim`); };
    if (a.ref?.startsWith('O')) { const p = this.state.positions[a.ref]; if (!p || p.on !== day) throw new Error(`There is no option position ${a.ref} from today`); const g = p.test.grade; if (g === 'against') { this.refused(job, c, p.name, `This position lost money over the record since 2023, after costs (${p.test.average_result_pct_of_risk}% of the risk on average).`); return { accepted: false, by: 'limits', reason: 'It lost money over the whole record after costs' }; } ceiling = Math.min(p.test.won_pct ?? 50, p.past_odds_pct ?? 50) + 10; cap(ceiling, `This position made money on ${p.test.won_pct}% of past days, and Bitcoin's real moves would have paid it ${p.past_odds_pct}% of the time`); base = { kind: 'option', position: p, test: { ...p.test, grade: ['some', 'strong'].includes(g) ? 'some' : 'thin' } }; evidence = { grade: g, record: p.test }; }
    else if (a.ref) { const t = this.book.get(a.ref); if (!t) throw new Error(`There is no test ${a.ref}`); if (t.won_pct != null) cap(t.won_pct + 10, `Only ${t.won_pct}% of past trades under ${a.ref} made money`); base = { kind: 'coin', coin: c, test: t }; evidence = brief(t); }
    else { const n = a.news; if (!n) throw new Error('Give "ref" for a tested idea, or "news" for one that rests on news'); if (!this.searched[c]?.sources.some((s) => clean(s.url) === clean(n.url))) throw new Error('"news.url" must be a page Vulture found today for this coin'); cap(55, 'A news idea has no test behind it'); if (!(n.stop_pct >= 3 && n.stop_pct <= 40) || !(n.target_pct >= n.stop_pct && n.target_pct <= 200)) throw new Error('stop_pct is 3 to 40, and target_pct is at least that'); base = { kind: 'coin', coin: c, test: { grade: 'untested', rule: { stop_pct: n.stop_pct, target_pct: n.target_pct, hold_days: Math.round(n.hold_days) } } }; evidence = { grade: 'untested', news: n }; }
    const ask = (trim = 1) => this.market.call('plan', { ...base, settings: this.st, calls: others, fresh: fresh_, trim }), first = await ask(); if (!first.ok) { this.refused(job, c, a.title, first.why); return { accepted: false, by: "the owner's limits", reason: first.why }; }
    const { curve, ...plain } = first, idea = { title: cut(a.title, 80), why: cut(a.why, 700), wrong_if: cut(a.wrong_if, 400), odds: Math.round(a.odds) };
    const verdict = { name: 'file_verdict', description: 'File your verdict and finish.', input_schema: obj({ headline: S('Your verdict in one sentence'), verdict: S('', { enum: ['approve', 'shrink', 'refuse'] }), keep: N('Share of the size to keep if you shrink it, 0.1 to 0.9'), objection: S('The strongest case against it, 2 to 4 sentences'), watch: S('The one thing to watch once it runs') }, ['headline', 'verdict', 'objection', 'watch']), run: (v) => ({ ...v, report: v.objection }) }, kit = this.instruments({ by: 'risk' });
    const v = await this.work(job, 'risk', SUPPORT.risk, `A call by ${this.nameOf(a.specialist)}, put forward by Mortimer: ${JSON.stringify(idea)}\nWorked out in code: ${JSON.stringify(plain)}\nEvidence: ${JSON.stringify(evidence)}\nNews found on it: ${JSON.stringify(this.searched[c]?.sources ?? 'news desk is off')}\nRecord of the desk: ${JSON.stringify(await this.market.call('record', { calls: this.state.calls }))}`, [{ name: 'coin_chart', ...kit.coin_chart }, { name: 'graveyard', ...kit.graveyard }, { name: 'market_regime', ...kit.market_regime }, verdict], { finish: 'file_verdict', shown: `Argue against: ${idea.title}`, turns: 4 });
    if (v.verdict === 'refuse') { this.refused(job, c, idea.title, v.objection, 'Warden'); return { accepted: false, by: 'Warden', reason: v.objection }; }
    const keep = v.verdict === 'shrink' ? Math.max(0.1, Math.min(0.9, v.keep ?? 0.5)) : 1, plan = keep < 1 ? await ask(keep) : first; if (!plan.ok) { this.refused(job, c, idea.title, plan.why); return { accepted: false, by: "the owner's limits", reason: plan.why }; }
    const { ok, ...nums } = plan, call = { id: this.id('C'), by: a.specialist, ...nums, ...idea, ref: a.ref ?? null, evidence, objection: v.objection, watch: v.watch, shrunk: keep < 1 ? keep : null, sources: this.searched[c]?.sources ?? [], used: a.used ?? [], made_on: day, answer: null, note: null, status: 'waiting' };
    this.state.calls.push(call); this.feed.add({ kind: 'call', talk: job.talk, public: !!job.shift, call: call.id }); await this.keep(); this.feed.tell({ refresh: true }); const { curve: _, ...told } = nums; return { accepted: true, id: call.id, warden: v, plan: told };
  }
  refused(job, coin, title, why, by = 'Your limits') { this.feed.add({ kind: 'refused', talk: job.talk, public: !!job.shift, coin, title: cut(title, 80), text: why, by }); }

  // ---- Mortimer ----
  async lead(job) {
    const kit = { ...this.instruments({ by: 'lead' }), ...this.recallTool() }, own = ['market_regime', 'coin_chart', 'graveyard', 'strategy_book', 'recall_past'].map((n) => ({ name: n, ...kit[n] }));
    const tools = [
      { name: 'send_specialists', description: `Send one or more specialists to work at the same time, and get their reports. The crew list in the latest DESK TODAY note says who is working and what each one does.`, input_schema: obj({ assignments: A(obj({ who: S('Id from the crew list'), task: S('What exactly to find out'), coins: A(S('Symbol'), 'Coins to look at, if you know them', 8) }, ['who', 'task']), '', 7) }), run: async ({ assignments }) => { const r = await Promise.allSettled(assignments.map((a) => this.specialist(job, a))); const bad = r.find((x) => x.status === 'rejected' && ['budget', 'cap', 'stopped'].includes(x.reason.code)); if (bad) throw bad.reason; return r.map((x, i) => (x.status === 'fulfilled' ? { from: assignments[i].who, ...x.value } : { from: assignments[i].who, failed: x.reason.message })); } },
      { name: 'propose_call', description: "Put one call through the owner's limits and Warden. If it survives, the owner sees it with approve and reject buttons. The news desk must have checked the coin today.", input_schema: obj({ specialist: S('Id of the specialist whose idea it is'), title: S('Short name for the call'), coin: S('Symbol'), ref: S('Test id (T..) or option position id (O..)'), news: obj({ url: S('Page Vulture found today'), stop_pct: N(''), target_pct: N(''), hold_days: N('') }), odds: N('Honest chance in % that it makes money after costs'), why: S('The logic, for the owner, 2 to 4 sentences'), wrong_if: S('What would prove it wrong'), used: A(S('Id'), 'Guidance or lessons that shaped it') }, ['specialist', 'title', 'coin', 'odds', 'why', 'wrong_if']), run: (a) => (this.proposing = (this.proposing ?? Promise.resolve()).catch(() => {}).then(() => this.propose(job, a))) },
      { name: 'desk_record', description: 'All calls with results, the record of each specialist, and how the whole book behaves in shocks.', input_schema: obj({}), run: async () => ({ record: await this.market.call('record', { calls: this.state.calls }), book: await this.market.call('book', { calls: this.state.calls, settings: this.st }), calls: this.state.calls.slice(-25).map(({ curve, book_after, evidence, sources, legs, ...c }) => c) }) },
      ...[ // only the owner's own words can lead to these
        { name: 'change_setting', description: `Change one of the owner's settings because they asked. If it adds risk it waits for their confirmation. Settings: ${Object.entries(FIELDS).filter(([, f]) => !f.private).map(([k, f]) => `${k} (${f.label}${f.type === 'number' ? `, ${f.min} to ${f.max}` : f.type === 'pick' ? `: ${Object.keys(f.options).join('/')}` : f.type === 'flag' ? ', true/false' : f.type === 'coins' ? ', list of symbols' : ''})`).join('; ')}.`, input_schema: obj({ setting: S('', { enum: Object.keys(FIELDS).filter((k) => !FIELDS[k].private) }), value: { description: 'New value' } }), run: ({ setting, value }) => this.asked(job, setting, value) },
        { name: 'set_specialist', description: 'Switch a specialist on or off, or give it lasting orders, because the owner asked.', input_schema: obj({ who: S('Id from the crew list'), on: { type: 'boolean' }, orders: S('Lasting orders for this specialist') }, ['who']), run: ({ who, on, orders }) => { this.setCrew({ id: who, on, orders }); this.notice(job, `${{ ...CREW }[who]?.name ?? who}: ${[on === undefined ? null : on ? 'switched on' : 'switched off', orders === undefined ? null : 'new orders saved'].filter(Boolean).join(', ')}.`); return 'done, from the next task on'; } },
        { name: 'hire_specialist', description: `Create a new specialist the owner asked for. Instruments it may get: ${Object.keys(this.instruments()).join(', ')}.`, input_schema: obj({ name: S('One short name in the style of the crew'), job: S('Job in a few words'), orders: S('How it should work'), tools: A(S('Instrument'), ''), web_search: { type: 'boolean' } }), run: (a) => { const c = this.hire({ ...a, search: a.web_search }); this.notice(job, `${c.name} joins the crew: ${c.job}.`); return { hired: c.id, note: 'Available from the owner\'s next message' }; } },
        { name: 'remember_guidance', description: 'Save a lasting preference the owner just stated, in their words. Not for one-off questions.', input_schema: obj({ text: S('The preference') }), run: ({ text }) => { const g = this.guide(text); this.notice(job, `Kept as guidance: ${g.text}`); return g; } }].map((t) => ({ ...t, run: (a) => { if (job.shift) throw new Error('Only the owner can lead to this, and nobody is talking to you during a shift'); return t.run(a); } })),
      ...own];
    const task = job.shift ? `[DAILY SHIFT] Nobody is asking a question. Run the desk for today: read the market, look at what is open, send every specialist on the crew who could add something, options included if there is an options desk, weigh their reports against each other, and put forward the calls you would defend, or none. Visitors can read this shift, so never repeat or hint at the owner's guidance, orders or reasons. End with what you decided and why, in at most 110 words, and name anyone you left out.` : `[OWNER] ${job.text}`;
    // Claude's thinking is bound to the exact instructions and tools it was made with. If a new version changes them, Mortimer starts a fresh page with a recap.
    const shape = createHash('sha256').update(JSON.stringify([LEAD, tools.map((t) => [t.name, t.description, t.input_schema])])).digest('hex');
    if (this.talk.size > LONG || (this.talk.shape && this.talk.shape !== shape)) { const last = this.feed.items.filter((x) => ['owner', 'lead'].includes(x.kind) && x.text).slice(-8, -1).map((x) => `${x.kind === 'owner' ? 'Owner' : 'You'}: ${x.text}`); this.talk = { messages: [], size: 0, seen: '', recap: last.join('\n').slice(-6000) }; } this.talk.shape = shape;
    const now = this.context(), about = now === this.talk.seen ? '' : `${now}\n\n`, recap = this.talk.recap ? `EARLIER, IN SHORT\n${this.talk.recap}\n\n` : ''; this.talk.seen = now; delete this.talk.recap; this.talk.messages.push({ role: 'user', content: `${recap}${about}${this.st.mandate && about ? `The owner's standing orders: ${this.st.mandate}\n\n` : ''}${task}` });
    let item = null; const mine = () => (item ??= this.feed.add({ kind: 'lead', talk: job.talk, public: !!job.shift, text: '', steps: [], notes: [], status: 'working' })), [model, effort] = MODELS[this.st.effort].lead, SHOWN = new Set(own.map((t) => t.name).concat('desk_record')); mine();
    const r = await runAgent({ client: this.client, purse: this.purse, perDay: this.st.day_budget, model, effort, system: LEAD, messages: this.talk.messages, tools, turns: job.shift ? 16 : 12, signal: this.busy.stop.signal, emit: (e) => {
      if (e.type === 'words') this.feed.words(mine(), e.delta); else if (e.type === 'turn') { if (item) this.feed.set(item, { text: e.text || item.text }); if (e.more && item && !item.steps.length && !item.text) return; if (!e.more && item) { this.feed.set(item, { status: 'done' }); } }
      else if (e.type === 'tool') { if (SHOWN.has(e.tool)) this.step(mine(), e); else if (item) { this.feed.set(item, { status: 'done' }); item = null; } } else if (e.type === 'result') { if (item) this.step(item, e); } else if (e.type === 'note') this.step(mine(), e);
    } });
    for (const x of this.feed.items) if (x.talk === job.talk && x.kind === 'lead') { if (!x.text && !x.steps.length && !x.notes.length) { this.feed.items = this.feed.items.filter((y) => y !== x); this.feed.tell({ gone: x.id }, x); } else if (x.status === 'working') this.feed.set(x, { status: 'done' }); }
    this.talk.size = JSON.stringify(this.talk.messages).length / 3.5; if (this.recall) this.remember(job, r.text).catch((e) => console.error('Long memory:', e.message));
  }
  asked(job, key, value) {
    const to = check(key, value), from = this.st[key]; if (JSON.stringify(from) === JSON.stringify(to)) return 'It is already set to that'; const text = `${FIELDS[key].label}: ${say(key, from)} to ${say(key, to)}`;
    if (loosens(key, from, to)) { change(this.st, key, value); const id = this.id('S'); this.state.pending.push({ id, key, value: to }); this.feed.add({ kind: 'setting', talk: job.talk, text, pending: id, status: 'waiting' }); return 'This adds risk, so it waits for the owner to confirm it on the card'; }
    this.set(key, value, 'lead'); this.feed.add({ kind: 'setting', talk: job.talk, text, status: 'done' }); return 'done';
  }
  /** After a shift, the findings go into the long memory in words, so later work can search them by meaning. */
  async remember(job, text) {
    if (!job.shift) return; const on = utc(), items = this.feed.items.filter((x) => x.talk === job.talk), out = [{ id: `${on}-shift`, kind: 'shift', on, text }]; for (const x of items) if (x.kind === 'run' && x.report?.report) out.push({ id: `${on}-${x.id}`, kind: x.job, on, text: `${x.report.headline} ${x.report.report}` }); else if (x.kind === 'refused') out.push({ id: `${on}-${x.id}`, kind: 'refused', on, text: `${x.title}: ${x.text}` });
    await this.recall.save(out.filter((x) => x.text));
  }
}
export { PROOF };
