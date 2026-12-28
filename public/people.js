// Knitting. Every picture on the page is made of little V-shaped stitches or drawn by hand here.
const stitch = (x, y, s, c) => `<path d="M${x} ${y}l${s / 2} ${s * 0.55}l${s / 2} ${-s * 0.55}v${s * 0.62}l${-s / 2} ${s * 0.55}l${-s / 2} ${-s * 0.55}z" fill="${c}"/>`;
/** Turns rows of letters into stitches. A space is left empty. */
export function knit(rows, colours, s = 6, x0 = 0, y0 = 0) { let out = ''; rows.forEach((row, y) => [...row].forEach((k, x) => { if (colours[k]) out += stitch(x0 + x * s, y0 + y * s * 0.8, s, colours[k]); })); return out; }

const MOTIF = {
  trader: [['.........', '.g.....g.', '.gg...gg.', '..ggggg..', '..grgrg..', '...ggg...', '....g....'], { '.': '#c8102e', g: '#ffd23f', r: '#1b1b1b' }],
  research: [['.......gg', '......gg.', '..g..gg..', '.ggggg...', '.g.gg....', 'g........', '.........'], { '.': '#0b6e4f', g: '#ffffff' }],
  news: [['wkwkwkwkw', 'kkkkkkkkk', 'wwkwwwkww', 'kkkkkkkkk', 'wkwwkwwkw', 'kkkkkkkkk', 'wwwkwkwww'], { w: '#2b2b2b', k: '#efe7d2' }],
  risk: [['.........', 'g..g.ppp.', 'gg.g.p.p.', 'g.gg.p.p.', 'g..g.p.p.', 'g..g.ppp.', '.........'], { '.': '#6a1b9a', g: '#7dff6b', p: '#ff7ad1' }],
  market: [['..y.y.y..', '...yyy...', '.yyyyyyy.', '...yyy...', '..y.y.y..', 'wwwww....', '..wwwwwww'], { '.': '#1479c9', y: '#ffe14d', w: '#ffffff' }],
  options: [['oo.....pp', '.oo...pp.', '..oo.pp..', '...oxp...', '..pp.oo..', '.pp...oo.', 'pp.....oo'], { '.': '#3b1a6e', o: '#ff8c1a', p: '#21e6c1', x: '#ffffff' }],
  intraday: [['....yy...', '...yy....', '..yyyyy..', '....yy...', '...yy....', '..yy.....', '..y......'], { '.': '#e0157a', y: '#fff04d' }],
  review: [['.........', '.........', '.yyy.yyy.', '.y.y.y.y.', '.yyy.yyy.', '.........', '.........'], { '.': '#7a4a21', y: '#d9a55b' }],
};
const SKIN = { market: '#c68a5e', options: '#9a6238', intraday: '#d79c6c', trader: '#c98a5b', research: '#8d5a35', news: '#dba577', risk: '#b97a4c', review: '#a56a40' };
const FACE = {
  market: '<path d="M25 40q-3-27 25-27t25 27q4 16-3 22q1-24-6-31q-16 5-31-1q-8 8-6 32q-8-6-4-22z" fill="#5b2d18"/><path d="M22 20q28-26 56 0l-6 4q-22-14-44 0z" fill="#ffe14d" stroke="#d98200"/><circle cx="41" cy="41" r="2.8"/><circle cx="59" cy="41" r="2.8"/><path d="M34 36q6-5 12-1M54 35q6-4 12 1" stroke="#40210f" stroke-width="2" fill="none"/><path d="M41 53q9 9 18 0z" fill="#fff" stroke="#8d1232" stroke-width="2"/><circle cx="26" cy="50" r="4" fill="#ffd23f"/><circle cx="74" cy="50" r="4" fill="#ffd23f"/>',
  options: '<path d="M25 31q2-20 25-20t25 20l-4 1q-21-8-42 0z" fill="#d9d9d9"/><path d="M29 38h19v9h-19zM52 38h19v9h-19z" fill="#ff8c1a" fill-opacity=".85" stroke="#222" stroke-width="2"/><path d="M48 41h4" stroke="#222" stroke-width="2"/><path d="M34 53q8-6 16 0q8-6 16 0q6 4 8-2q-2 11-15 6q-9 3-18 0q-13 5-15-6q2 6 8 2z" fill="#d9d9d9"/>',
  intraday: '<path d="M27 30l4-20l8 9l6-13l8 12l9-11l3 13l9-4l-2 16q-22-11-45-2z" fill="#1b1b1b"/><path d="M26 30h48v6h-48z" fill="#fff04d"/><circle cx="40" cy="43" r="6.5" fill="#fff" stroke="#222"/><circle cx="60" cy="43" r="6.5" fill="#fff" stroke="#222"/><circle cx="42" cy="43" r="2.2"/><circle cx="62" cy="43" r="2.2"/><path d="M39 55h22v5h-22z" fill="#fff" stroke="#222"/><path d="M44 55v5M50 55v5M56 55v5" stroke="#222"/>',
  trader: '<path d="M27 34q0-22 23-22t23 22q-6-12-23-12t-23 12z" fill="#1a1a1a"/><path d="M39 50q6-5 11 0q5-5 11 0q-3 6-11 3q-8 3-11-3z" fill="#1a1a1a"/><rect x="31" y="34" width="17" height="10" rx="4" fill="#111"/><rect x="52" y="34" width="17" height="10" rx="4" fill="#111"/><path d="M48 37h4" stroke="#111" stroke-width="2"/><path d="M42 57q8 6 16 0" stroke="#fff" stroke-width="3" fill="none"/>',
  research: '<path d="M26 32q-4-14 8-17q14-10 30 0q14 4 9 17q-3-8-9-8h-29q-6 0-9 8z" fill="#e8e8e8"/><circle cx="40" cy="39" r="8" fill="#fff" stroke="#c8102e" stroke-width="3"/><circle cx="60" cy="39" r="8" fill="#fff" stroke="#c8102e" stroke-width="3"/><circle cx="41" cy="40" r="2.5"/><circle cx="59" cy="38" r="2.5"/><path d="M44 57h12" stroke="#40210f" stroke-width="2.5"/>',
  news: '<path d="M24 31h52l-6-15h-40z" fill="#395b8a"/><rect x="21" y="29" width="58" height="5" rx="2" fill="#27405f"/><circle cx="41" cy="41" r="3"/><circle cx="59" cy="41" r="3"/><path d="M36 35l9 1M64 33l-9 3" stroke="#40210f" stroke-width="2"/><ellipse cx="50" cy="56" rx="6" ry="4.5" fill="#5b1a1a"/><rect x="60" y="17" width="13" height="8" fill="#fff" transform="rotate(12 66 21)"/>',
  risk: '<circle cx="50" cy="9" r="9" fill="#2a2a2a"/><path d="M26 38q-2-24 24-24t24 24q-5-15-24-15t-24 15z" fill="#2a2a2a"/><path d="M50 14v9" stroke="#ddd" stroke-width="2"/><path d="M33 39q7-6 14 0q-7 6-14 0zM53 39q7-6 14 0q-7 6-14 0z" fill="#fff" stroke="#7a0f4c" stroke-width="2.5"/><circle cx="40" cy="39" r="2.2"/><circle cx="60" cy="39" r="2.2"/><circle cx="50" cy="29" r="2.4" fill="#c8102e"/><path d="M43 57q7-5 14 0" stroke="#7a0f1c" stroke-width="3" fill="none"/>',
  review: '<path d="M26 27q24-20 48 0l-3 4h-42z" fill="#f4f0e4" stroke="#c9c0a5"/><path d="M36 40h9M55 40h9" stroke="#222" stroke-width="2.5"/><path d="M33 47h14v-5h-14zM53 47h14v-5h-14zM47 44h6" fill="none" stroke="#b8860b" stroke-width="2"/><path d="M36 53q14-7 28 0q-3 9-14 5q-11 4-14-5z" fill="#eee"/>',
};
export function portrait(who, size = 74) {
  const [rows, colours] = MOTIF[who], body = colours['.'] ?? colours.k;
  return `<svg class="face f-${who}" viewBox="0 0 100 112" width="${size}" height="${Math.round(size * 1.12)}" aria-hidden="true"><path d="M8 112q0-40 26-45h32q26 5 26 45z" fill="${body}" stroke="#0004"/>${knit(rows, colours, 6.4, 21.5, 72)}<path d="M36 66h28v7q-14 6-28 0z" fill="#fff" stroke="#0003"/><path d="M39 67v6M44 67v8M50 67v8M56 67v8M61 67v6" stroke="${body}" stroke-width="1.5"/><ellipse cx="50" cy="42" rx="24" ry="26" fill="${SKIN[who]}"/><circle cx="26" cy="43" r="4" fill="${SKIN[who]}"/><circle cx="74" cy="43" r="4" fill="${SKIN[who]}"/>${FACE[who]}</svg>`;
}
/** A fair-isle band: bulls, trees and rupee signs. */
export function band(width = 84) {
  const bull = ['.w...w.', '.wwwww.', '..www..', '..www..', '...w...'], tree = ['...w...', '..www..', '.wwwww.', '...y...', '...y...'], rupee = ['.yyyyy.', '....y..', '.yyyyy.', '..yy...', '....yy.'];
  const rows = Array.from({ length: 5 }, (_, i) => { let r = ''; while (r.length < width) r += bull[i] + tree[i] + rupee[i]; return r.slice(0, width); }), dots = 'gr'.repeat(width).slice(0, width), plain = '.'.repeat(width);
  return `<svg viewBox="0 0 ${width * 6} 50" preserveAspectRatio="xMidYMid slice" class="band" aria-hidden="true">${knit([dots, plain, ...rows, plain, dots], { '.': '#b3122a', w: '#fff', y: '#ffd23f', g: '#0b7a4b', r: '#fff' }, 6)}</svg>`;
}

const BULL = ['r......r..........', 'rr....rr..........', '.wwwwww...........', '.wkwwkwwwwwwwwww.w', '.wwwwwwgrgrgrgwww.', '..wrrw.rgrgrgrww..', '...ww..grgrgrgww..', '.......ww....ww...', '.......kk....kk...'];
/** Bulls in Christmas jumpers, walking to work. */
export const parade = (n = 5) => Array.from({ length: n }, (_, i) => `<svg viewBox="0 0 110 48" width="82" height="36" style="--i:${i}">${knit(BULL, { w: ['#fff', '#d98b4a', '#e8e0ff', '#ffc2dd', '#c9a27c'][i % 5], k: '#1b1b1b', r: '#ff2d55', g: '#19c37d' }, 6)}</svg>`).join('');
/** The hem of someone's sweater, for the top edge of their report. */
export const hem = (who) => { const [rows, c] = MOTIF[who]; return `<svg class="hem" viewBox="0 0 540 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${knit(rows.map((r) => (r + r[0] ).repeat(10)), c, 6)}</svg>`; };
