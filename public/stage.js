// A run on stage: Mortimer plans, his agents dig, they argue, a human decides. Recorded runs play back what really happened, sped up; a live one follows the crew.
import { clock, day, esc, prose } from './dom.js';
import { callCard, describe, opening, VIEW } from './feed.js';
import { form } from './grave.js';
import { jobOf, named } from './terms.js';

const STEPS = ['He plans', 'They dig', 'They argue', 'The verdict'], PLAN = 6000, DIG = 26_000, REST = 2500, CLASH = 11_000, BORING = new Set(['file_report', 'file_verdict', 'file_lessons', 'recall_past', 'desk_record']);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Every exchange a visitor may watch, newest first. */
export function runs(st) {
  const by = new Map(); for (const x of st.items) if (x.talk) { if (!by.has(x.talk)) by.set(x.talk, []); by.get(x.talk).push(x); }
  return [...by].map(([talk, a]) => ({ talk, items: a, crew: a.filter((x) => x.kind === 'run' && x.who !== 'risk' && x.who !== 'review'), head: a.find((x) => ['shift', 'hearing', 'owner'].includes(x.kind)) })).filter((r) => r.head && r.crew.length).reverse();
}
const idea = (r) => r.crew.length > 1 && r.items.some((x) => x.kind === 'call');
/** The run to open with: one that is on right now, else the newest that ended in a trade idea, best if the owner stepped in too, else the newest with several agents. */
export const pick = (st, want) => { const a = runs(st); return a.find((r) => r.talk === want) ?? (st.status.busy ? a.find((r) => r.items.some((x) => x.status === 'working')) : null) ?? [(r) => idea(r) && r.items.some((x) => x.during), idea, (r) => r.crew.length > 1 && r.items.some((x) => x.during)].reduce((got, f) => got ?? a.find(f), undefined) ?? a.find((r) => r.crew.length > 1) ?? a[0]; };

/** Puts one run into the order it is told in, with a time on stage for everything that happened. */
export function script(r, st) {
  const live = st.status.busy && r.items.some((x) => x.status === 'working'), { crew, head } = r, leads = r.items.filter((x) => x.kind === 'lead'), first = leads[0], last = leads.findLast((x) => x.text && x !== first) ?? leads.findLast((x) => x.text), start = Math.min(...crew.map((x) => Date.parse(x.at))), end = Math.max(...crew.map((x) => Date.parse(x.at) + (x.took ?? 1) * 1000)), scale = DIG / Math.max(1, end - start);
  const cast = crew.map((x) => { const from = (Date.parse(x.at) - start) * scale, long = Math.max(3000, (x.took ?? 1) * 1000 * scale), acts = (x.steps ?? []).map((s, i, a) => ({ i, at: from + (s.t !== undefined ? Math.min(0.94, s.t / ((x.took ?? 1) * 1000)) : 0.06 + (0.86 * i) / Math.max(1, a.length)) * long, text: describe(s, st), dull: BORING.has(s.tool) })).filter((s) => !s.dull); return { x, from, to: Math.min(DIG, from + long), acts, notes: x.notes ?? [] }; });
  const cut = r.items.find((x) => x.during), heard = cut && leads.findLast((x) => x.at <= cut.at && x.notes?.length), step = cut && { at: Math.max(4000, (Date.parse(cut.at) - start) * scale), text: cut.text, back: heard?.notes.at(-1).text };
  const called = r.items.find((x) => x.kind === 'call'), call = called && st.calls.find((c) => c.id === called.call), refused = r.items.filter((x) => x.kind === 'refused'), ruling = st.hearings?.find((h) => h.talk === r.talk), warden = r.items.findLast((x) => x.kind === 'run' && x.who === 'risk');
  return { ...r, step, fight: !!(call || ruling || refused.length), live, first, last, cast, call, refused, ruling, warden, head };
}
const ORDER = (s) => (s.head.kind === 'shift' ? 'Find me a trade worth the risk, or tell me there is none.' : s.head.kind === 'hearing' ? `A visitor asks: should I buy ${s.head.name}, hold it up to ${s.head.hold} days and sell if it drops ${s.head.stop}%?` : s.head.text);
const face = (who, name, job) => `<b>${esc(name)}</b><small>${esc(jobOf(who, job))}</small>`;

/** The two sides of the argument, in the agents' own words. */
function clash(s, st) {
  const side = (k, who, what, text) => `<section class="${k}"><h4>${esc(who)}</h4><strong>${esc(what)}</strong><p>${prose(opening(text, 300))}</p></section>`, name = (id) => st.crew.find((c) => c.id === id)?.name ?? 'An agent';
  if (s.ruling) return `<div class="clash">${side('for', 'For the trade', s.head.name, s.ruling.for)}${side('against', 'Against it', 'What sinks it', s.ruling.against)}</div>`;
  if (s.call) { const other = s.cast.filter((c) => c.x.who !== s.call.by && c.x.report && ['mixed', 'bearish'].includes(c.x.report.view)).slice(0, 2); return `<div class="clash">${side('for', name(s.call.by), `Buy ${s.call.name}`.replace(/^Buy (?=.*(?:spread|condor|straddle|Long))/, ''), s.call.why)}${side('against', 'Warden', { shrink: `Cut it to ${Math.round((s.call.shrunk ?? 0.5) * 100)}%`, refuse: 'Kill it' }[s.warden?.report?.verdict] ?? 'Allowed, with a warning', s.call.objection)}</div>${other.length ? `<ul class="heckle">${other.map((c) => `<li><b>${esc(c.x.name)}</b> ${prose(c.x.report.headline)}</li>`).join('')}</ul>` : ''}`; }
  if (s.refused.length) return `<div class="clash one">${s.refused.slice(0, 2).map((x) => side('against', x.by === 'Your limits' ? 'The owner’s limits' : x.by, `No to ${x.title}`, x.text)).join('')}</div>`;
  const said = s.cast.filter((c) => c.x.report); return `<ul class="heckle big">${said.slice(0, 4).map((c) => `<li><b>${esc(c.x.name)}</b> ${prose(c.x.report.headline)}</li>`).join('')}</ul>`;
}

let on = null; // the run being played: { key, s, t, step, playing }
/** The stage as a visitor finds it. Only what changes while it plays is touched later, by `show`. */
export function stage(st, ui) {
  const r = pick(st, ui.watch); if (!r) return `<section class="stage empty"><h2>Nothing to watch yet</h2><p>The agents have not worked in public so far.</p></section>${ask(st, ui)}`;
  const s = script(r, st), key = r.talk; if (on?.key !== key) on = { key, t: 0, playing: !calm.matches, step: 0 }; on.s = s; on.st = st; const others = runs(st).filter((x) => x.crew.length > 1).slice(0, 6);
  const plan = s.first?.text ? prose(opening(s.first.text, 260)) : `Sends ${s.cast.map((c) => esc(c.x.name)).filter((x, i, a) => a.indexOf(x) === i).join(', ').replace(/, ([^,]+)$/, ' and $1')}.`, looked = (s.first?.steps ?? []).filter((q) => !BORING.has(q.tool));
  return `<section class="stage" id="stage" data-step="0"><header>${s.live ? '<span class="rec live">Live now</span>' : `<span class="rec">Recorded</span><span>${day(s.head.at)}, ${clock(s.head.at)}. A real run, sped up.</span>`}</header>
  <ol class="acts">${STEPS.map((t, i) => `<li><button data-act="${i}">${i === 2 && !s.fight ? 'They report' : t}</button></li>`).join('')}</ol><div class="bar"><i></i></div>
  <div class="scene s0"><p class="order"><b>${s.head.kind === 'hearing' ? 'The question' : s.head.kind === 'shift' ? 'The standing order' : 'The owner asks'}</b>${esc(ORDER(s))}</p><div class="boss"><h3>Mortimer</h3>${looked.length ? `<ul>${looked.map((q) => `<li>${esc(describe(q, st))}</li>`).join('')}</ul>` : ''}<p>${plan}</p></div></div>
  <div class="scene s1">${s.step ? `<div class="cut" id="cut" ${s.live ? '' : 'hidden'}><p class="order"><b>The owner steps in</b>${esc(s.step.text)}</p>${s.step.back ? `<p class="back"><b>Mortimer</b> ${prose(opening(s.step.back, 190))}</p>` : ''}</div>` : ''}<ul class="cast n${Math.min(6, s.cast.length)}">${s.cast.map((c, i) => `<li data-cast="${i}">${`<header>${face(c.x.who, c.x.name, c.x.job)}<i class="lamp"></i></header>`}<p></p><footer></footer></li>`).join('')}</ul></div>
  <div class="scene s2">${clash(s, st)}</div>
  <div class="scene s3">${s.last?.text ? `<div class="boss"><h3>Mortimer</h3><p>${prose(opening(s.last.text.replace(/\*\*/g, ''), s.call || s.ruling ? 330 : 700))}</p></div>` : ''}${s.call ? `<article class="call">${callCard(s.call, st, { brief: true })}</article>` : ''}${s.ruling ? `<p class="ruled r-${esc(s.ruling.ruling)}">${esc(s.ruling.headline)}</p>` : ''}</div>
  <div class="deck">${s.live ? '' : '<button class="yes" data-play>Pause</button>'}<button class="plain" data-read="${esc(key)}">Read every word</button>${others.length > 1 ? `<label>Another run<select data-watch>${others.map((x) => `<option value="${esc(x.talk)}" ${x.talk === key ? 'selected' : ''}>${day(x.head.at).replace(/ \d+$/, '')}, ${clock(x.head.at)}: ${x.head.kind === 'hearing' ? esc(x.head.name) : x.items.some((q) => q.kind === 'call') ? 'one idea' : x.items.some((q) => q.during) ? 'the owner steps in' : 'no trade'}</option>`).join('')}</select></label>` : ''}</div></section>${ask(st, ui)}`;
}
const ask = (st, ui) => `<section class="try"><h2>Bring him a trade of your own</h2>${form(st, ui)}</section>`;

const starts = [0, PLAN, PLAN + DIG + REST, PLAN + DIG + REST + CLASH], END = starts[3];
/** Draws one moment. */
export function show(light) {
  const el = document.getElementById('stage'); if (!el || !on) return; const { s, st } = on, stepNow = s.live ? (s.items.some((x) => x.who === 'risk') ? 2 : s.cast.length ? 1 : 0) : starts.findLastIndex((x) => on.t >= x); el.dataset.step = stepNow; el.querySelectorAll('[data-act]').forEach((b, i) => { b.classList.toggle('on', i === stepNow); b.classList.toggle('past', i < stepNow); if (i === stepNow) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  el.querySelector('.bar i').style.width = `${s.live ? 100 : Math.min(100, (100 * on.t) / END)}%`; const t = on.t - PLAN, busy = {}, cut = document.getElementById('cut'); if (cut && !s.live) cut.hidden = t < s.step.at;
  s.cast.forEach((c, i) => {
    const li = el.querySelector(`[data-cast="${i}"]`), done = s.live ? c.x.status !== 'working' : t >= c.to, began = s.live || t >= c.from, act = s.live ? c.acts.at(-1) : c.acts.findLast((a) => t >= a.at), note = act ? c.notes.findLast((n) => n.at <= act.i) : c.notes[0], state = done ? 'done' : began ? 'on' : '';
    const text = done ? named(c.x.report?.headline ?? 'Stopped before finishing.') : began ? named(opening(note?.text ?? 'Reading the order', 130)) : 'Waiting', foot = done ? `${VIEW[c.x.report?.view] ?? ''}` : began && act ? act.text : ''; if (began && !done) busy[c.x.who] = foot || 'Working';
    if (li.key === state + text + foot) return; li.key = state + text + foot; li.className = `${state} v-${done ? c.x.report?.view ?? 'none' : 'none'}`; li.querySelector('p').textContent = text; li.querySelector('footer').textContent = foot;
  });
  if (stepNow === 2 && !s.live && s.fight) busy.risk = 'Arguing against it'; const b = el.querySelector('[data-play]'); if (b) b.textContent = on.t >= END ? 'Watch again' : on.playing ? 'Pause' : 'Play'; light(on.t >= END && !s.live ? {} : busy, on.t < END && on.playing);
}
let last = 0;
/** Keeps the run moving while it is on screen. */
export function roll(light) {
  const tick = (now) => { requestAnimationFrame(tick); const gap = now - last; if (gap < 120) return; last = now; if (document.hidden || !on?.playing || on.s.live || on.t >= END || !document.getElementById('stage')) return; on.t = Math.min(END, on.t + Math.min(gap, 400)); show(light); }; requestAnimationFrame(tick);
}
export const jump = (i) => { if (on) { on.t = starts[i] + (i === 1 && !on.playing ? DIG : 0); if (i === 3) on.playing = false; } };
export const toggle = () => { if (!on) return; if (on.t >= END) { on.t = 0; on.playing = true; } else on.playing = !on.playing; };
