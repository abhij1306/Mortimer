import assert from 'node:assert/strict'; import { test } from 'node:test'; import { defaults, loosens } from '../src/settings.js'; import { cron, next, setAlarm } from '../src/alarm.js';
test('the alarm is set in UTC for a time in India, and moves on once it has passed', () => {
  assert.equal(cron('07:00'), '30 1 * * *'); assert.equal(cron('02:15'), '45 20 * * *'); const s = { shift_on: true, shift_at: '07:00' };
  assert.equal(next(s, Date.parse('2026-12-28T01:00:00Z')), '2026-12-28T01:30:00.000Z'); assert.equal(next(s, Date.parse('2026-12-28T06:00:00Z')), '2026-12-29T01:30:00.000Z'); assert.equal(next({ ...s, shift_on: false }), null);
});
test('switching the shift on, moving it and switching it off changes one alarm', async () => {
  const did = []; let there = false; const run = async (a) => { did.push(a.slice(0, 1).concat(a.includes('--cron') ? a[a.indexOf('--cron') + 1] : []).join(' ')); if (a[0] === 'get' && !there) throw new Error('not found'); if (a[0] === 'create') there = true; if (a[0] === 'delete') there = false; };
  await setAlarm({ shift_on: true, shift_at: '07:00' }, 'x', run); await setAlarm({ shift_on: true, shift_at: '08:00' }, 'x', run); await setAlarm({ shift_on: false, shift_at: '08:00' }, 'x', run); await setAlarm({ shift_on: false, shift_at: '08:00' }, 'x', run);
  assert.deepEqual(did, ['get', 'create 30 1 * * *', 'get', 'update 30 2 * * *', 'get', 'delete', 'get']);
});
test('nothing runs by itself until the owner switches it on', async () => {
  assert.equal(defaults().shift_on, false); assert.equal(next(defaults()), null); assert.ok(loosens('shift_on', false, true), 'an agent can only ask for it'); assert.ok(!loosens('shift_on', true, false)); const did = []; await setAlarm(defaults(), 'x', async (a) => { did.push(a[0]); if (a[0] === 'get') throw new Error('not found'); }); assert.deepEqual(did, ['get']);
});
