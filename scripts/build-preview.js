// Packs the whole casino into one HTML file that runs in the browser with stand-ins, for a look without a server.
// The real thing keeps the deck on the server; here it is in the page, so it is a preview and not the entry.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
const strip = (s) => s.replace(/^import .*?;\n/gms, '').replace(/^export /gm, '');
const wrap = async (p, names) => `const { ${names} } = (() => {\n${strip(await read(p))}\nreturn { ${names} };\n})();\n`;
let js = '';
js += await wrap('src/cards.js', 'cardName, evaluate, equity, secureRandom, handName, shuffledDeck');
js += await wrap('src/table.js', 'BIG, BUY_IN, STREETS, act, newTable, startHand, viewFor');
js += await wrap('src/odds.js', 'grade, options');
js += await wrap('src/characters.js', 'CAST, CLUES, PLAYERS');
js += await wrap('src/memory.js', 'LocalMemory, readBluff, readFold, spotVector');
js += await wrap('src/brain.js', 'believe, instinct');
js += await wrap('src/blueprint.js', 'BLUEPRINT');
js += await wrap('src/theory.js', 'EXPLOITS, blueprint, bucketOf, choose, facingOf, spotKey, testPlan, tilt');
js += await wrap('src/trust.js', 'TEMPERS, accepts, keeps, lastDid, record');
js += await wrap('src/floor.js', 'COINS, FEE, MARKETS, board, hits, historyOf, kelly, newFloor, positionValue, priceOf, rugRisk, settleCoins, settleFloor, worthOf');
js += await wrap('src/sal.js', 'LIMITS, Sal, VENUES, lessonsToOrder, newSal, readOrder');
js += await wrap('src/casino.js', 'Casino, newState');
js += `
{
  let saved = null; try { saved = JSON.parse(localStorage.getItem('tiltedsouls-agent')); } catch {}
  const c = new Casino(saved ?? newState());
  window.LOCAL_CASINO = async (name, b = {}) => {
    if (name === 'review') return c.review();
    if (name === 'state') {
      const away = Date.now() - c.s.seen, { sal } = c.s; await c.overnight();
      if (sal.auto && c.s.hand >= 3 && away > 600000) { const x = new Sal(c); x.start({ away: true }); for (let n = 0; sal.shift && n < 500; n++) await x.step(); c.drain(); } // nothing runs while this page is closed, so he works his shift now
    } else await { deal: () => c.deal(), play: () => c.play(b), hint: () => c.hint(), bet: () => c.bet(b), accuse: () => c.accuse(b.id), sample: () => c.loadSample(), create: () => c.create(b), teach: () => c.teach(b), salIn: () => new Sal(c).start(), salOut: () => new Sal(c).takeOver(), salStep: async () => { const x = new Sal(c); do await x.step(); while (b.hurry && c.s.sal.shift); } }[name]();
    c.s.seen = Date.now(); try { localStorage.setItem('tiltedsouls-agent', JSON.stringify(c.s)); } catch {}
    return JSON.parse(JSON.stringify({ events: c.drain(), view: c.shown(), connectors: {} }));
  };
}
`;
js += await wrap('public/portraits.js', 'FLAMINGO, SKYLINE, portrait') + `(() => {\n${strip(await read('public/app.js'))}\n})();`;
const ABOUT = 'A playable preview of a gloriously tacky play-money casino at the end of the world. You create an agent, teach it, and it hustles for you at poker, stocks, made-up crypto and side bets against the House and its bots. Neon signs, leopard print, pink felt and flamingos.';
const html = (await read('public/index.html'))
  .replace('</title>', `</title>\n<meta name="claude:search" content="${ABOUT}">`)
  .replace('<link rel="stylesheet" href="/style.css">', () => '<style>' + 'STYLE' + '</style>').replace('STYLE', '\u0000').split('\u0000').join(await read('public/style.css'))
  .replace('<script type="module" src="/app.js"></script>', () => `<script type="module">\n${js.replace(/<\/script/g, '<\\/script')}\n</script>`);
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(new URL('../dist/preview.html', import.meta.url), html);
console.log('dist/preview.html', html.length);
