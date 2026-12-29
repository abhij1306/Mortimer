// Plays nights through the running casino as its owner and keeps the recordings, for the hours when the day's money is gone.
// Usage: node scripts/tape.mjs [nights] [lesson ...]   Run it beside the server. Whispers in between are left to him.
import { readFile } from 'node:fs/promises';
const [n = 1, ...lessons] = process.argv.slice(2), at = `http://localhost:${process.env.PORT || 8080}`, dir = process.env.DATA || 'data', read = (f) => readFile(`${dir}/${f}`, 'utf8').then((s) => s.trim());
const head = { 'content-type': 'application/json', 'x-owner': await read('owner-code') }; let cookie = `inside=${await read('game-link')}`;
const call = async (name, body) => { const r = await fetch(`${at}/api/${name}`, { method: 'POST', headers: { ...head, cookie }, body: JSON.stringify(body) }), c = r.headers.get('set-cookie')?.match(/me=[0-9a-f]{32}/)?.[0]; if (c) cookie = `inside=${cookie.match(/inside=(\w+)/)[1]}; ${c}`; return r; };
const game = async (body) => { const r = await call('game', body), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
await game({ do: 'home' }); for (const text of lessons) await game({ do: 'teach', text });
for (let i = 0; i < +n; i++) {
  const t = Date.now(), me = await game({ do: 'home' }), r = await call('night', { buyin: me.buyins.filter((b) => b <= 200).at(-1), tape: true }); let rest = '';
  for await (const part of r.body.pipeThrough(new TextDecoderStream())) { rest += part; const lines = rest.split('\n'); rest = lines.pop(); for (const e of lines.filter(Boolean).map((l) => JSON.parse(l))) { if (e.type === 'gate') game({ do: 'nod', text: '' }).catch(() => {}); if (e.type === 'vault_open') console.log(JSON.stringify({ pair: e.pair, keys: e.keys, net: e.net })); if (['end', 'broke'].includes(e.type)) console.log(JSON.stringify(e), `${Math.round((Date.now() - t) / 1000)}s`); if (e.type === 'broke' || e.evicted) process.exit(); } }
}
