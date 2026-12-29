// One agent at work: a Claude model that chooses its own tools, reads what they return, and decides what to do next.
// Nothing is scripted. If the model can't be reached, the agent stops and says so.
import Anthropic from '@anthropic-ai/sdk';
import { priceOf } from './money.js';

export const BETAS = ['server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18'];
export class Stopped extends Error { constructor(m, code = 'model') { super(m); this.code = code; } }
const clip = (x, n = 14_000) => { const s = typeof x === 'string' ? x : JSON.stringify(x); return s.length > n ? `${s.slice(0, n)} ... (cut)` : s; };

/** A small check of what the model sent against the tool's own description, so a cut-off or misspelt call is sent back instead of run. */
export function validate(schema, v, at = 'input') {
  const t = schema.type, bad = (m) => { throw new Error(`${at} ${m}`); };
  if (schema.enum && !schema.enum.includes(v)) bad(`must be one of: ${schema.enum.join(', ')}`);
  if (t === 'object') { if (!v || typeof v !== 'object' || Array.isArray(v)) bad('must be an object'); for (const k of schema.required ?? []) if (v[k] === undefined) bad(`is missing "${k}"`); for (const [k, x] of Object.entries(v)) { const s = schema.properties?.[k]; if (s && x !== null && x !== undefined) validate(s, x, `${at}.${k}`); } }
  else if (t === 'array') { if (!Array.isArray(v)) bad('must be a list'); if (schema.maxItems && v.length > schema.maxItems) bad(`can hold ${schema.maxItems} at most`); v.forEach((x, i) => validate(schema.items ?? {}, x, `${at}[${i}]`)); }
  else if ((t === 'number' || t === 'integer') && !Number.isFinite(v)) bad('must be a number'); else if (t === 'string' && typeof v !== 'string') bad('must be text'); else if (t === 'boolean' && typeof v !== 'boolean') bad('must be true or false');
}

const RETRY = +(process.env.RETRY_MS ?? 3000);
function explain(e) {
  if (e instanceof Stopped || e.code === 'budget') return e; const m = String(e.message ?? e);
  if (/spend|billing|credit balance|usage limit/i.test(m)) { const back = /regain access on (\d{4}-\d\d-\d\d) at (\d\d:\d\d) UTC/.exec(m); return Object.assign(new Stopped(`The Claude account behind this desk has reached its own spending limit, so nobody here can think${back ? ` until ${back[1]}, ${back[2]} UTC` : ''}. The prices, the tests and the graveyard still work.`, 'cap'), { until: back ? `${back[1]}T${back[2]}:00Z` : null }); }
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new Stopped('Claude refused the connection. Check the Anthropic connector on Fly.io.');
  if (e instanceof Anthropic.RateLimitError) return new Stopped('Claude is at its limit for this account right now. Try again in a few minutes.');
  console.error('Claude:', String(e.stack ?? m).slice(0, 900)); return new Stopped('Claude could not answer. The reason is in the log.');
}

/**
 * Runs until the agent is done. `messages` only ever grows, and is handed back so the conversation can continue.
 * `finish` names the tool that ends the run; without it, the run ends when the model stops calling tools.
 * `aside` hands over anything the owner said since the last turn, so a running agent can be corrected without starting again.
 * `emit` receives what really happens, as it happens: words, notes on progress, each tool call and each result.
 */
export async function runAgent({ client, purse, perDay, model, effort = 'medium', system, messages, tools = [], server = [], finish = null, turns = 12, emit = () => {}, aside = () => null, signal }) {
  const defs = tools.map(({ name, description, input_schema }) => ({ name, description, input_schema })), byName = new Map(tools.map((t) => [t.name, t])), sources = new Map(), spent = { usd: 0, calls: 0, model }; let text = '', slips = 0;
  for (let turn = 1; ; turn++) {
    if (signal?.aborted) throw new Stopped('Stopped by the owner.', 'stopped'); await purse.check(perDay); let r; const late = turn >= turns;
    for (let go = 1; !r; go++) try {
      const s = client.beta.messages.stream({ model, max_tokens: 16_000, system, messages, ...(defs.length || server.length ? { tools: [...server, ...defs] } : {}), ...(late && !finish ? { tool_choice: { type: 'none' } } : {}), output_config: { effort }, thinking: { type: 'adaptive', ...(/haiku/.test(model) ? {} : { display: 'updates' }) }, cache_control: { type: 'ephemeral' }, betas: BETAS, ...(/haiku/.test(model) ? {} : { fallbacks: 'default' }) }, { signal });
      s.on('text', (d) => emit({ type: 'words', delta: d })); r = await s.finalMessage();
    } catch (e) { if (signal?.aborted) throw new Stopped('Stopped by the owner.', 'stopped'); if (go > 1 || e instanceof Anthropic.APIError && !(e instanceof Anthropic.APIConnectionError)) throw explain(e); console.error('Claude, trying once more:', e.message); await new Promise((ok) => setTimeout(ok, RETRY)); } // a line that dropped halfway is asked again; an answer that says no is not
    const usd = priceOf(r.usage, model); spent.usd += usd; spent.calls++; await purse.add(usd); emit({ type: 'spent', usd });
    if (r.stop_reason === 'refusal') throw new Stopped(`Claude declined to answer this one.${r.stop_details?.category ? ` (${r.stop_details.category})` : ''}`); if (r.stop_reason === 'max_tokens') throw new Stopped('The answer was cut off for being too long.');
    messages.push({ role: 'assistant', content: r.content });
    for (const b of r.content) {
      if (b.type === 'thinking' && b.thinking?.trim()) emit({ type: 'note', text: b.thinking.trim() });
      if (b.type === 'server_tool_use' && b.name === 'web_search') emit({ type: 'tool', id: b.id, tool: 'web_search', args: b.input });
      if (b.type === 'web_search_tool_result') { const found = Array.isArray(b.content) ? b.content.map((x) => ({ title: x.title, url: x.url, age: x.page_age })) : []; for (const x of found) sources.set(clean(x.url), x); emit({ type: 'result', id: b.tool_use_id, data: { found } }); }
    }
    text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim(); const calls = r.content.filter((b) => b.type === 'tool_use'); emit({ type: 'turn', text, more: calls.length > 0 });
    if (r.stop_reason === 'pause_turn') continue;
    if (!calls.length) { const said = late ? null : aside(); if (said && !finish) { messages.push({ role: 'user', content: said }); continue; } if (!finish) return { text, messages, sources, spent }; if (++slips > 2) throw new Stopped('The agent never filed its report.'); messages.push({ role: 'user', content: `File it with ${finish} now.` }); continue; }
    let done = null; const out = await Promise.all(calls.map(async (c) => {
      emit({ type: 'tool', id: c.id, tool: c.name, args: c.input }); const t = byName.get(c.name);
      try { if (!t) throw new Error(`There is no tool called ${c.name}`); validate(t.input_schema, c.input); const x = await t.run(c.input, { id: c.id, sources }); if (c.name === finish) done = { value: x }; emit({ type: 'result', id: c.id, data: x }); return { type: 'tool_result', tool_use_id: c.id, content: clip(x?.for_agent ?? x ?? 'done') }; }
      catch (e) { if (['budget', 'cap', 'stopped'].includes(e.code)) throw e; emit({ type: 'result', id: c.id, error: e.message }); return { type: 'tool_result', tool_use_id: c.id, content: `Error: ${e.message}`, is_error: true }; }
    }));
    const left = turns - turn, hint = finish && left <= 2 ? [{ type: 'text', text: `You have ${Math.max(0, left)} turns left. File what you have with ${finish}.` }] : []; const said = done ? null : aside(); messages.push({ role: 'user', content: [...out, ...(said ? [{ type: 'text', text: said }] : []), ...hint] });
    if (done) return { value: done.value, text, messages, sources, spent }; if (finish && left < 0) throw new Stopped('The agent ran out of turns before filing its report.');
  }
}
export const clean = (u) => String(u ?? '').replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
