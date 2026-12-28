// Keeps downloaded prices on this computer until the next day, so NSE isn't asked twice. The folder is never committed.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export function fileStore(dir = '.cache') {
  const day = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10), at = (k) => `${dir}/${day()}-${createHash('sha1').update(k).digest('hex').slice(0, 16)}.json`;
  return { get: (k) => readFile(at(k), 'utf8').then(JSON.parse, () => null), set: async (k, v) => { await mkdir(dir, { recursive: true }); await writeFile(at(k), JSON.stringify(v)); } };
}
