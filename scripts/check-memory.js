// Checks the Pinecone memory for real: saves two notes, finds the right one by meaning, then removes them. Needs PINECONE_API_KEY.
import { Recall } from '../src/recall.js'; const key = process.env.PINECONE_API_KEY; if (!key) { console.error('PINECONE_API_KEY is not set here'); process.exit(1); }
const m = new Recall({ key, space: 'check' }), on = '2026-01-01'; await m.save([{ id: 'a', kind: 'check', on, text: 'Buying shares after a sharp fall failed because charges ate the gain.' }, { id: 'b', kind: 'check', on, text: 'The owner does not want new trades just before expiry.' }]);
let hit; for (let n = 0; n < 15 && !(hit = await m.find('what about purchasing dips?', 1)).length; n++) await new Promise((r) => setTimeout(r, 2000));
console.log(hit?.[0]?.text?.startsWith('Buying shares after') ? 'Memory works: found the right note by meaning' : `Memory failed: ${JSON.stringify(hit)}`); await m.send(`${await m.open()}/vectors/delete`, { deleteAll: true, namespace: 'check' });
