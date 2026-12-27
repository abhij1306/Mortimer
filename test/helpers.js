import { RANKS, SUITS } from '../src/cards.js';
export const C = (s) => s.split(' ').map((x) => RANKS.indexOf(x[0]) * 4 + SUITS.indexOf(x[1]));
export const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
