// Sends Sal in for everyone who is away. Meant for a Sprites automation, which wakes the Sprite, runs this and lets it sleep again.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const data = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const res = await fetch(`http://127.0.0.1:${process.env.PORT || 8080}/night`, { method: 'POST', headers: { 'x-night-key': await readFile(path.join(data, 'night.key'), 'utf8') } });
console.log(res.status, await res.text());
if (!res.ok) process.exit(1);
