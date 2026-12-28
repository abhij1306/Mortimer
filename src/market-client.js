// Talks to the market process. It starts when first needed and leaves after three quiet minutes, so its memory is given back.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export class MarketClient {
  constructor({ dir = 'data', emit = () => {}, idle = 180_000 } = {}) { Object.assign(this, { dir, emit, idle, waiting: new Map(), n: 0, p: null }); }
  start() {
    const p = spawn(process.execPath, ['--max-old-space-size=1300', fileURLToPath(new URL('worker.js', import.meta.url)), this.dir], { stdio: ['pipe', 'pipe', 'inherit'] }); this.p = p;
    createInterface({ input: p.stdout }).on('line', (l) => { const r = JSON.parse(l); if (r.event) return this.emit(r.event); const w = this.waiting.get(r.id); this.waiting.delete(r.id); if (r.error) w?.no(new Error(r.error)); else w?.ok(r.ok); });
    const gone = () => { if (this.p !== p) return; this.p = null; for (const w of this.waiting.values()) w.no(new Error('The market library stopped. Try again.')); this.waiting.clear(); }; p.on('close', gone); p.on('error', gone); p.stdin.on('error', () => {});
  }
  /** `method` is how he picks alike days, as he last learned it. It goes along with every question about them. */
  call(op, args, ms = 600_000) {
    if (this.method && ['ghosts', 'versions', 'better'].includes(op)) args = { ...args, method: this.method };
    if (!this.p) this.start(); clearTimeout(this.quiet); this.quiet = setTimeout(() => { if (!this.waiting.size) this.stop(); }, this.idle); this.quiet.unref?.(); const id = ++this.n;
    return new Promise((ok, no) => { const t = setTimeout(() => { this.waiting.delete(id); no(new Error('The market library took too long')); }, ms); t.unref?.(); this.waiting.set(id, { ok: (x) => { clearTimeout(t); ok(x); }, no: (e) => { clearTimeout(t); no(e); } }); this.p.stdin.write(`${JSON.stringify({ id, op, args })}\n`); });
  }
  stop() { clearTimeout(this.quiet); this.p?.stdin.end(); }
}
