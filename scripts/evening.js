// Asks the server on this machine to hold the evening meeting. Meant for a scheduled job, so the team works while you sleep.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const data = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const res = await fetch(`http://127.0.0.1:${process.env.PORT || 8080}/evening`, { method: 'POST', headers: { 'x-evening-key': await readFile(path.join(data, 'evening.key'), 'utf8') } });
console.log(res.status, await res.text()); process.exit(res.ok ? 0 : 1);
