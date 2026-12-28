// Small helpers shared by every part of the workspace.
import { explain, named } from './terms.js';
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (x, n = 2) => (x === null || x === undefined || !Number.isFinite(+x) ? 'n/a' : (+x).toLocaleString('en-US', { maximumFractionDigits: n }));
export const price = (x) => (x === null || x === undefined ? 'n/a' : `$${(+x).toLocaleString('en-US', { maximumSignificantDigits: Math.abs(x) >= 1000 ? 6 : 4 })}`);
export const pct = (x, n = 2) => (Number.isFinite(x) ? `${x > 0 ? '+' : x < 0 ? '−' : ''}${num(Math.abs(x), n)}%` : 'n/a');
export const day = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
export const clock = (s) => new Date(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const took = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);
export const words = (k) => { const t = String(k).replace(/_/g, ' ').replace(/ pct\b/, ' %').replace(/\bmusd\b/, '($ million)'); return t.charAt(0).toUpperCase() + t.slice(1); };
export const paras = (t) => esc(named(t)).split(/\n+/).filter(Boolean).map((p) => { const li = /^\s*[-*•] +/.test(p); return `<p${li ? ' class="li"' : ''}>${p.replace(/^\s*[-*•] +/, '').replace(/^#+ +/, '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>`; }).map(explain).join('');
/** One piece of an agent's own words, with trading terms explained. */
export const prose = (t) => explain(esc(named(t)));
export const link = (u, t) => (/^https?:\/\//.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t));
export async function post(name, body = {}) {
  let r; try { r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('No signal. The desk can’t be reached.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Something went wrong on the desk.'); return j;
}
