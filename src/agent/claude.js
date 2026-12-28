// Claude through this Sprite's Anthropic connector. The gateway adds the key, so none is ever read or stored here.
import Anthropic from '@anthropic-ai/sdk';
import { discover } from '../connectors.js';
export async function openClaude() { const base = (await discover()).anthropic; if (base) return new Anthropic({ baseURL: base, apiKey: 'held-by-the-gateway', maxRetries: 4 }); if (process.env.ANTHROPIC_API_KEY) return new Anthropic({ maxRetries: 4 }); return null; }
