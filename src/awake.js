// The Sprite pauses about half a minute after the last visitor leaves, even in the middle of a shift. While the crew works it is held awake by a short promise that is renewed every minute.
// If this program dies, the promise runs out by itself and the machine sleeps, so a crash can't run up a bill.
import { execFile } from 'node:child_process';
const HOLD = '3m', EVERY = 60_000, cli = (args) => new Promise((ok, no) => execFile('sprite-env', ['keep-awake', ...args], { timeout: 15_000 }, (e) => (e ? no(e) : ok())));
export class Awake {
  constructor({ run = cli, every = EVERY } = {}) { Object.assign(this, { run, every, on: false, line: Promise.resolve(), timer: null }); }
  /** One command at a time and always the latest wish, so a late "let go" can't undo the next job's "hold". */
  send() { return (this.line = this.line.then(() => this.run(this.on ? ['--for', HOLD] : ['--release'])).catch((e) => { if (e.code !== 'ENOENT') console.error('Staying awake:', e.message); })); }
  set(on) { if (this.on === on) return this.line; this.on = on; clearInterval(this.timer); if (on) { this.timer = setInterval(() => this.send(), this.every); this.timer.unref(); } return this.send(); }
}
