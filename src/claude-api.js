// The agents' mind on a Sprite: Claude through the Anthropic connector, and news through the Exa or Tavily connector.
// No key is here. Every call is priced and added up, and the desk stops for the day at a fixed amount.
import Anthropic from '@anthropic-ai/sdk'; import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { discover } from './connectors.js'; import { findNews, newsFrom } from './news.js';
export const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-6', DAY_LIMIT = +(process.env.DAY_LIMIT_USD || 5);
// Dollars per million tokens: read, written to cache, read from cache, answered.
const PRICES = { 'claude-opus-5-6': [4, 5, 0.2, 20], 'claude-sonnet-5-6': [2, 2.5, 0.1, 10] }, dear = PRICES['claude-opus-5-6'];
export const priceOf = (u, model = MODEL) => { const p = PRICES[model] ?? dear; return ((u.input_tokens ?? 0) * p[0] + (u.cache_creation_input_tokens ?? 0) * p[1] + (u.cache_read_input_tokens ?? 0) * p[2] + (u.output_tokens ?? 0) * p[3]) / 1e6; };

/** What was spent today, kept in a file so a restart can't reset it. */
export function purse(file, limit = DAY_LIMIT) {
  const day = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10); let line = Promise.resolve();
  const read = async () => { const none = { day: day(), usd: 0, calls: 0 }; let s; try { s = JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return none; throw e; } return s.day === day() ? s : none; };
  return {
    read,
    async check() { const s = await read(); if (s.usd >= limit) throw Object.assign(new Error(`The team has used today's AI limit of $${limit}. It opens again tomorrow.`), { code: 'budget' }); },
    add: (usd) => (line = line.then(async () => { const s = await read(); s.usd += usd; s.calls++; await mkdir(file.split('/').slice(0, -1).join('/') || '.', { recursive: true }); await writeFile(`${file}.new`, JSON.stringify(s)); await rename(`${file}.new`, file); })),
  };
}
export function claude({ client, news = null, money, model = MODEL, find = findNews }) {
  const used = { model, calls: 0, usd: 0 };
  async function ask(messages) {
    await money.check(); let r;
    // If a safety check declines a request by mistake, another Claude model answers it instead of ending the meeting.
    try { r = await client.beta.messages.stream({ model, max_tokens: 32_000, output_config: { effort: 'high' }, cache_control: { type: 'ephemeral' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', messages }).finalMessage(); } catch (e) {
      if (/spend|billing|credit|usage limit|monthly limit/i.test(e.message)) throw Object.assign(new Error('Your Claude spending cap or credit has run out, so the team stopped. Raise the cap in the Claude Console, or wait until it resets.'), { code: 'cap' });
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new Error('Claude refused the connection. Check the Claude connector on Fly.io.');
      if (e instanceof Anthropic.RateLimitError) throw new Error('Claude is at its limit for this account right now. Try again later.');
      throw new Error(`Claude could not answer: ${String(e.message).slice(0, 200)}`);
    }
    const usd = priceOf(r.usage, model); used.calls++; used.usd = Math.round((used.usd + usd) * 1e4) / 1e4; await money.add(usd);
    if (r.stop_reason === 'refusal') throw new Error('Claude declined to answer this one.'); if (r.stop_reason === 'max_tokens') throw new Error('Claude’s answer was cut off.');
    return r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }
  return { ask, search: news && ((prompt, queries) => find(news, ask, prompt, queries)), used };
}
export async function openClaude(dir = 'data') {
  const c = await discover(), base = c.anthropic ?? c.claude; if (!base) return null;
  return claude({ client: new Anthropic({ baseURL: base, apiKey: 'added-by-the-connector' }), news: newsFrom(c), money: purse(`${dir}/spend.json`) });
}
