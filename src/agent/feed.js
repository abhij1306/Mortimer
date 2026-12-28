// What the owner sees, as it happens: messages, each specialist at work, calls and notices. Kept on disk and sent live to every open page.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
const KEEP = 500;
export class Feed {
  constructor(file) { Object.assign(this, { file, items: [], n: 0, watchers: new Set() }); }
  async open() { try { const s = JSON.parse(await readFile(this.file, 'utf8')); this.items = s.items; this.n = s.n; } catch (e) { if (e.code !== 'ENOENT') throw e; } for (const x of this.items) if (x.status === 'working') x.status = 'cut'; return this; }
  add(item) { const x = { id: `F${++this.n}`, at: new Date().toISOString(), ...item }; this.items.push(x); if (this.items.length > KEEP) this.items.splice(0, this.items.length - KEEP); this.tell({ item: x }, x); this.save(); return x; }
  /** Changes an item in place and sends the new version. */
  set(x, change = {}) { Object.assign(x, change); this.tell({ item: x }, x); this.save(); return x; }
  words(x, delta) { x.text = (x.text ?? '') + delta; this.tell({ id: x.id, delta }, x); }
  /** `about` is the item a message concerns, so each watcher can be sent only what it may see. */
  tell(message, about = null) { for (const w of this.watchers) w(message, about); }
  save() { this.timer ??= setTimeout(() => { this.timer = null; this.write().catch((e) => console.error('The feed could not be saved:', e.message)); }, 400); }
  write() { return (this.line = (this.line ?? Promise.resolve()).catch(() => {}).then(async () => { await mkdir(this.file.replace(/\/[^/]*$/, '') || '.', { recursive: true }); await writeFile(`${this.file}.new`, JSON.stringify({ n: this.n, items: this.items })); await rename(`${this.file}.new`, this.file); })); }
}
