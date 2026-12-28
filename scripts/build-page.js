// Packs the desk's page into one HTML file for a private Claude artifact. It holds no prices and no results: those live in the page's own storage.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8'), strip = (s) => s.replace(/^import .*?;\n/gms, '').replace(/^export /gm, ''), wrap = async (p, names) => `const { ${names} } = (() => {\n${strip(await read(p))}\nreturn { ${names} };\n})();\n`;
let js = ''; for (const [p, n] of [['src/lab.js', 'ORDER, SLIP, charges, chart, roundTrip, together'], ['src/plan.js', 'record, settle'], ['src/book.js', 'act'], ['src/team/people.js', 'PEOPLE, WAITING'], ['public/people.js', 'hem, parade, portrait, skyline'], ['public/link.page.js', 'connect']]) js += await wrap(p, n);
js += `(async () => {\n${strip(await read('public/app.js'))}\n})();`; const css = await read('public/style.css');
const html = (await read('public/index.html')).replace('<link rel="stylesheet" href="/style.css">', () => `<style>${css}</style>`).replace('<script type="module" src="/app.js"></script>', () => `<script type="module">\n${js.replace(/<\/script/g, '<\\/script')}\n</script>`);
await mkdir(new URL('../dist/', import.meta.url), { recursive: true }); await writeFile(new URL('../dist/page.html', import.meta.url), html); console.log('dist/page.html', html.length);
