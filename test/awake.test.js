import assert from 'node:assert/strict'; import { test } from 'node:test'; import { Awake } from '../src/awake.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test('back-to-back jobs end up held awake, however slowly the machine answers', async () => {
  const did = []; const a = new Awake({ every: 1e6, run: async ([k]) => { await wait(k === '--release' ? 20 : 1); did.push(k); } }); a.set(true); await a.line; a.set(false); a.set(true); await a.line; assert.equal(did.at(-1), '--for'); a.set(false); await a.line; assert.equal(did.at(-1), '--release');
});
test('the promise is renewed while work goes on, survives a failed try, and stops with the work', async () => {
  let n = 0; const a = new Awake({ every: 5, run: async ([k]) => { if (k === '--for' && ++n === 1) throw Object.assign(new Error('no'), { code: 'ENOENT' }); } }); a.set(true); await wait(60); assert.ok(n >= 3); a.set(false); await a.line; const was = n; await wait(30); assert.equal(n, was);
});
