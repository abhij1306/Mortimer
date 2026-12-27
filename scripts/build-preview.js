// Packs the desk into one HTML file that runs in the browser on plain rules and practice prices, for a look without a server.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
const strip = (s) => s.replace(/^import .*?;\n/gms, '').replace(/^export \{.*?\};\n/gm, '').replace(/^export /gm, '');
const wrap = async (p, names) => `const { ${names} } = (() => {\n${strip(await read(p))}\nreturn { ${names} };\n})();\n`;
let js = '';
for (const [p, names] of [['src/market/tape.js', 'Tape'], ['src/market/practice.js', 'firstDate, practiceTape'], ['src/signals.js', 'PLAYBOOKS, fits, weather'], ['src/broker.js', 'adjustForSplits, newBook, tradeDay, worth'], ['src/risk.js', 'LIMITS, RISK_CHOICES, check, standing'], ['src/memory.js', 'LocalMemory, setupVector, verdict'], ['src/team/people.js', 'SYSTEM, str'], ['src/team/news.js', 'readNews'], ['src/team/risk-aunty.js', 'askAunty'], ['src/team/munimji.js', 'review'], ['src/team/bunty.js', 'Bunty'], ['src/desk.js', 'Desk, newDesk']]) js += await wrap(p, names);
js += `
{
  let s = null, tape; try { s = JSON.parse(localStorage.getItem('woolly-street')); } catch {}
  const fresh = () => newDesk(1 + Math.floor(Math.random() * 1e6), firstDate());
  s ??= fresh(); tape = practiceTape(s.seed);
  window.LOCAL_DESK = async (name, body) => {
    if (name === 'restart') { s = fresh(); tape = practiceTape(s.seed); }
    const d = new Desk(s, tape); if (name === 'next') await d.nextDay(); else if (name === 'answer' || name === 'settings') d[name](body);
    try { localStorage.setItem('woolly-street', JSON.stringify(s)); } catch {}
    return JSON.parse(JSON.stringify({ view: d.shown(), connectors: {} }));
  };
}
`;
js += await wrap('public/people.js', 'band, portrait') + `(async () => {\n${strip(await read('public/app.js'))}\n})();`;
const css = await read('public/style.css');
const html = (await read('public/index.html')).replace('</title>', '</title>\n<meta name="claude:search" content="A practice share-trading desk run by five AI agents in ugly Christmas sweaters: a head trader, a market researcher, a news reader, a risk manager and a reviewer.">')
  .replace('<link rel="stylesheet" href="/style.css">', () => `<style>${css}</style>`).replace('<script type="module" src="/app.js"></script>', () => `<script type="module">\n${js.replace(/<\/script/g, '<\\/script')}\n</script>`);
await mkdir(new URL('../dist/', import.meta.url), { recursive: true }); await writeFile(new URL('../dist/preview.html', import.meta.url), html); console.log('dist/preview.html', html.length);
