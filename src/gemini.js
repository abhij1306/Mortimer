// A free stand-in for Claude as the agents' mind: Google's Gemini models through a Sprites connector. Used only when there is no Anthropic connector.
// Each free Gemini model has its own small daily limit, so when one is used up the next takes over. It is always a real model or no meeting.
import { discover, post } from './connectors.js'; import { findNews, newsFrom } from './news.js';
export const MODELS = (process.env.GEMINI_MODELS || 'gemini-helium,gemini-4-hydrogen,gemini-3.8-flash,gemini-3.6-flash').split(',');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Turns "limit reached" into: wait this long, or done for the day. */
export function limitOf(text) { const daily = /PerDay|per day|daily/i.test(text), s = /retry(?:Delay"?:\s*"| in )([\d.]+)s/i.exec(text)?.[1]; return { daily, ms: Math.min(65_000, Math.ceil((s ? +s : 30) * 1000) + 1000) }; }
export function gemini({ base, news = null, models = MODELS, call = post, pause = wait } = {}) {
  const spent = new Set(), rest = {}, falls = {}, used = {}; let turn = 0;
  async function ask(messages) {
    const body = { contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { responseMimeType: 'application/json' } };
    for (let n = 0; n < 40; n++) {
      const open = models.filter((m) => !spent.has(m)); if (!open.length) throw Object.assign(new Error('The free AI allowance for today is used up. It starts again around 1:30 PM India time.'), { code: 'quota' });
      const ready = open.filter((m) => (rest[m] ?? 0) <= Date.now()); if (!ready.length) { const next = open.reduce((a, b) => (rest[a] <= rest[b] ? a : b)); await pause(Math.max(500, Math.min(65_000, rest[next] - Date.now()))); rest[next] = 0; continue; }
      const model = ready[turn++ % ready.length];
      try {
        const r = await call(`${base}/v1beta/models/${model}:generateContent`, body, { ms: 90_000 }), c = r.candidates?.[0], text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
        if (!text) throw new Error(`${model} sent no answer (${c?.finishReason ?? r.promptFeedback?.blockReason ?? 'no reason given'})`); used[model] = (used[model] ?? 0) + 1; falls[model] = 0; return text;
      } catch (e) {
        used.failed = (used.failed ?? 0) + 1; // failed tries can count against the daily limit too, so a meeting reports them
        if (e.status === 429) { const l = limitOf(e.message); if (l.daily) spent.add(model); else rest[model] = Date.now() + l.ms; } else if (e.status === 404 || e.status === 403) { spent.add(model); if (spent.size === models.length) throw e; } else if (e.status >= 500 || ['TimeoutError', 'AbortError'].includes(e.name)) { falls[model] = (falls[model] ?? 0) + 1; rest[model] = Date.now() + (e.status ? 30_000 : 120_000) * Math.min(5, falls[model]); } else throw e; // a slow or busy model rests longer each time, so the team leans on the ones that answer
      }
    }
    throw new Error('The AI models are too busy right now.');
  }
  return { ask, search: news && ((prompt, queries) => findNews(news, ask, prompt, queries, call)), used };
}
export async function openGemini() { const c = await discover(); return c.gemini ? gemini({ base: c.gemini, news: newsFrom(c) }) : null; }
