// Mortimer sets its own alarm on the Sprite. The machine sleeps for free between shifts, Fly.io wakes it at the hour the owner chose, and it goes back to sleep when the shift is over.
import { execFile } from 'node:child_process';
const NAME = 'daily-shift', INDIA = 330, cli = (args) => new Promise((ok, no) => execFile('sprite-env', ['automation', ...args], { timeout: 20_000 }, (e, out, err) => (e ? no(new Error(e.code === 'ENOENT' ? 'This machine has no alarm clock, so the shift has to be started by hand' : (err || out || e.message).trim().slice(0, 200))) : ok(out))));
/** The owner's time is India time, and the alarm runs on UTC. */
export const cron = (at) => { const [h, m] = at.split(':').map(Number), t = (h * 60 + m - INDIA + 1440) % 1440; return `${t % 60} ${Math.floor(t / 60)} * * *`; };
/** When the next shift is due, or null if it is off. */
export const next = ({ shift_on, shift_at }, now = Date.now()) => { if (!shift_on) return null; const [m, h] = cron(shift_at).split(' ').map(Number), t = new Date(now); t.setUTCHours(h, m, 0, 0); if (t <= now) t.setUTCDate(t.getUTCDate() + 1); return t.toISOString(); };
export async function setAlarm({ shift_on, shift_at }, script, run = cli) {
  const have = await run(['get', NAME]).then(() => true, (e) => { if (/no alarm clock/.test(e.message)) throw e; return false; }); if (!shift_on) { if (have) await run(['delete', NAME]); return; }
  await run([have ? 'update' : 'create', NAME, '--cron', cron(shift_at), '--exec', '--after', 'sleep_if_woken', '--timeout', '1500', '--', process.execPath, script]);
}
