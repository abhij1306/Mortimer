import assert from 'node:assert/strict'; import { join } from 'node:path'; import { test } from 'node:test'; import { Web } from '../src/web.js'; import { temp } from './kit.js';
const page = { exa: { results: [{ title: 'A', url: 'https://a.com/x', publishedDate: '2026-12-27T10:00:00Z', highlights: ['one', 'two'] }, { title: 'bad', url: 'javascript:1' }], costDollars: { total: 0.1 } }, tavily: { results: [{ title: 'B', url: 'https://b.com', published_date: 'Sun, 27 Dec 2026 10:00:00 GMT', content: 'text' }] } };
const make = async (fail = {}, more = {}) => { const asked = [], w = new Web(join(await temp(), 's.json'), { find: async () => ({ exa: 'x://exa', tavily: 'x://tavily' }), call: async (u) => { const k = u.includes('exa') ? 'exa' : 'tavily'; asked.push(k); if (fail[k]) throw Object.assign(new Error('no'), { status: fail[k] }); return page[k]; }, ...more }); return [w, asked]; };
test('Exa answers first, and its daily share of credit is respected', async () => {
  const [w, asked] = await make({}, { perDay: 0.15 }), r = await w.search('x'); assert.deepEqual(r, { by: 'Exa', found: [{ title: 'A', url: 'https://a.com/x', date: '2026-12-27', says: 'one two' }] }); await w.search('x'); assert.equal((await w.search('x')).by, 'Tavily'); assert.deepEqual(asked, ['exa', 'exa', 'tavily']);
});
test('an engine that is out of credit is not asked again that day, and when both fail the agent is told', async () => {
  const [w, asked] = await make({ exa: 402 }); assert.equal((await w.search('x')).by, 'Tavily'); await w.search('x'); assert.deepEqual(asked, ['exa', 'tavily', 'tavily']); const [v] = await make({ exa: 500, tavily: 500 }); await assert.rejects(v.search('x'), /could not be checked/);
});
