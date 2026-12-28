// Brings the market library up to date and says what is in it:  node scripts/load.mjs
import { MarketClient } from '../src/market-client.js';
const m = new MarketClient({ dir: process.env.DATA || 'data' }); console.log(JSON.stringify(await m.call('load', { fresh: true }), null, 1)); m.stop();
