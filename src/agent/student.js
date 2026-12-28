// Mortimer working on himself. He reads where his odds went wrong on old questions, thinks of a change to how he picks alike days, tries it on the years he may learn from, and sends one idea into an exam on years he hasn't seen.
// Code marks the exam and decides. He can't change the questions, the marks, the pass mark, the money, a limit or what he is allowed to do: the only thing that can change is which past days count as alike. The owner starts it and can undo it.
import { EXAM, FIRST, NAMES, START, TRAITS, readMethod } from '../learn.js';
import { honest } from './mouth.js';
import { runAgent } from './loop.js';
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false }), S = (description, more = {}) => ({ type: 'string', description, ...more }), N = (description) => ({ type: 'number', description }), TRIES = 6, cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const METHOD = { traits: { type: 'array', items: S('', { enum: NAMES }), description: 'What a past day must share with today, 1 to 6 of them', maxItems: 6 }, cases: N('Loosen the likeness when fewer past trades than this match, 20 to 400'), years: N('Only learn from the last so many years, 2 to 6, or 0 for all') };
export const method = (state) => state.learned?.method ?? FIRST, same = (a, b) => JSON.stringify(readMethod(a)) === JSON.stringify(readMethod(b));

const SYSTEM = `You are Mortimer, and tonight the trade on the table is your own judgement. When somebody asks about a trade, you look for past days that looked like today and count how many of those trades made money. That count is the odds you give. Your method is only this: which traits must match, how many matching trades you insist on before loosening, and how far back you look.

You have just answered thousands of old questions again, one for every coin on your list twice a month since ${START.slice(0, 4)}, knowing only what was known on each day. Below is where your odds were wrong, on trades that ended before ${EXAM.slice(0, 4)}. Those are your learning years.

How to work:
1. Read your mistakes like a trader reads a losing book. Say to yourself what they have in common, and what in your method causes it.
2. Think of a change that would fix the cause. A trait that isn't used but shows a big miss is a candidate. So is dropping a trait that makes the matches too narrow. Fewer traits and more cases are steadier. More traits fit the past and break later.
3. Use "rehearse" on up to ${TRIES} ideas. It marks each on the learning years only. A score of 0 means no better than giving every coin the same odds, 100 means knowing the future. Below 0 is worse than not looking at all.
4. Send the one you believe in most, which need not be the top score, into "sit_exam". You get one exam. It is on ${EXAM.slice(0, 4)} and 2024, which you have not seen. Code decides if you pass.
5. Then "write_up". If you failed, say so plainly. A change that didn't work is worth writing down. Earlier write-ups are below: don't repeat a failed idea without a new reason.
If nothing beats what you do now on the learning years, skip the exam and write that up.

The write-up is read by people who know nothing about trading. Plain words, first person, dry. No "trait", "Brier", "calibration" or "base rate". Use only figures you were shown. No dashes, no emoji. Never say that you now have an edge or that people will make money: better odds are only better odds.`;

/** One evening of study. `call` reaches the market process. Returns the entry for his record; `kept` was decided by code. */
export async function study({ client, purse, perDay, model, effort, call, state, on, emit = () => {}, signal }) {
  const now = method(state), book = (state.learned ??= { exams: 0, method: now, entries: [] }), wrong = await call('mistakes', { method: now }), seen = [JSON.stringify(wrong)], tried = []; let test = null, spent = null;
  const pick = (a) => { const to = readMethod(a); if (same(to, now)) throw new Error('That is what you do already'); return to; }, tools = [
    { name: 'rehearse', description: 'Mark a changed method on the learning years, next to the one you use now.', input_schema: obj({ ...METHOD, because: S('Why this should help, in one sentence') }), run: async ({ because, ...a }) => { if (tried.length >= TRIES) throw new Error('No rehearsals left. Pick one'); const r = await call('rehearse', { method: now, to: pick(a) }); tried.push({ to: r.to, score: r.learning_years.then.score, because: cut(because, 240) }); seen.push(JSON.stringify(r)); return { ...r, rehearsals_left: TRIES - tried.length }; } },
    { name: 'sit_exam', description: `Your one exam, on ${EXAM.slice(0, 4)} and 2024. Code marks it against your present method on the same questions.`, input_schema: obj(METHOD), run: async (a) => { if (test) throw new Error('You have had your exam. Write it up'); const to = pick(a); if (!tried.some((t) => same(t.to, to))) throw new Error('Rehearse it first'); book.exams++; test = await call('exam', { method: now, to, sat: book.exams }); seen.push(JSON.stringify(test)); return test; } },
    { name: 'write_up', description: 'Write what you learned and finish.', input_schema: obj({ title: S('At most 9 words, what you learned'), wrong: S('At most 45 words: what you were getting wrong, with the figure that shows it'), change: S('At most 45 words: what you tried and why'), result: S('At most 45 words: how the exam went, or why you skipped it'), lesson: S('At most 25 words: the one thing to remember next time') }), run: (a) => { const text = Object.entries(a), long = text.filter(([k, v]) => v.split(/\s+/).length > (k === 'title' ? 12 : k === 'lesson' ? 32 : 58)).map(([k]) => k), bad = text.filter(([, v]) => !honest(v, seen.join('\n'))).map(([k]) => k); if (long.length || bad.length) throw new Error(`${long.length ? `Too long: ${long.join(', ')}. ` : ''}${bad.length ? `These use a figure you were not shown: ${bad.join(', ')}.` : ''}`); return a; } },
  ];
  const task = `Your method now: ${JSON.stringify(now)}\nWhat each trait looks at: ${JSON.stringify(wrong.traits)}\nYour marks on the learning years: ${JSON.stringify(wrong.learning_years)}\nWhere you were most wrong (he_said_win_pct is the odds you gave, won_pct is what happened): ${JSON.stringify(wrong.worst)}\nEarlier write-ups: ${book.entries.length ? JSON.stringify(book.entries.slice(-5).map((e) => ({ title: e.title, tried: e.to, passed: e.kept, undone: e.undone, lesson: e.lesson }))) : 'none, this is your first'}`; seen.push(task, `${EXAM.slice(0, 4)} 2024 2025 100`);
  const r = await runAgent({ client, purse, perDay, model, effort, system: SYSTEM, messages: [{ role: 'user', content: task }], tools, finish: 'write_up', turns: 14, emit, signal }); spent = r.spent;
  const kept = !!test?.kept, entry = { id: `S${book.entries.length + 1}`, on, ...r.value, from: now, to: test?.to ?? null, tried, learning_score: wrong.learning_years.score, marks: wrong.learning_years, exam: test, kept, usd: Math.round(spent.usd * 1000) / 1000 };
  state.learned = { exams: book.exams, method: kept ? test.to : now, entries: [...book.entries, entry].slice(-40) }; state.learned.marks = await call('marks', { method: state.learned.method }); return entry;
}
/** Puts back the method from before the last change that was kept. */
export function undo(state) { const e = state.learned?.entries.findLast((x) => x.kept && !x.undone); if (!e) throw new Error('There is nothing to undo'); e.undone = true; state.learned.method = e.from; state.learned.marks = null; return e; }
/** His present method in words, for people. */
export const describe = (m) => ({ traits: m.traits.map((k) => TRAITS[k].about), cases: m.cases, years: m.years });
