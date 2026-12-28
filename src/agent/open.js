// Puts the desk together from what this machine has.
import { MarketClient } from '../market-client.js';
import { openRecall } from '../recall.js';
import { openClaude } from './claude.js';
import { Desk } from './desk.js';
import { Feed } from './feed.js';
import { Purse } from './money.js';
import { Web } from '../web.js';
export async function openDesk(dir) {
  const market = new MarketClient({ dir }), purse = new Purse(`${dir}/purse.json`), feed = await new Feed(`${dir}/feed.json`).open(), recall = await openRecall().catch(() => null), client = await openClaude(), web = new Web(`${dir}/searches.json`);
  const desk = await new Desk({ dir, client, purse, market, feed, recall, web: (await web.ready()) ? web : null }).open(); return { desk, feed, purse, market };
}
