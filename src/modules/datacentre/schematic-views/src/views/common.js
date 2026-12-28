/* Helpers shared by the four drawings. */
import { D, E, T, nameOf, isRack, byType } from '../data.js';
import { kW, flowing, silent, part, total, WORDS } from '../state.js';
import { LOST, FROM_BATTERY } from '../faults.js';
import { picOf, ratio } from '../draw.js';

/* the number of the network link a > b; a drawing that asks for a link that is not in the data stops here */
export function link(a, b, kind) { const l = D.out.get(a)?.find(l => l.b === b && (!kind || l.kind === kind)); if (!l) throw new Error(`No link ${a} > ${b} (${kind || 'any'}) in the data`); return l.i; }
export const LY = { UTILITY: 'electrical', RMU: 'electrical', TX: 'electrical', ATS: 'electrical', GEN: 'electrical', MDB: 'electrical', SMDB: 'electrical', MCC: 'electrical', DB: 'electrical', UPS: 'electrical', UPSC: 'electrical', HUPS: 'electrical', UDB: 'electrical', UDBC: 'electrical', PDU: 'electrical', LIGHTING: 'electrical', SERVICES: 'electrical', RACKC: 'it', RACKA: 'it', HALL: 'it', CH: 'cooling', FCW: 'cooling', CRAH: 'cooling', LOOP: 'cooling', RTU: 'cooling', VAV: 'cooling', ROOMS: 'cooling', CDU: 'liquid', RTH: 'monitor', FD: 'electrical' };
export const STLY = { main: 'electrical', A: 'electrical', B: 'electrical', M: 'electrical', X: 'electrical', gs: 'cooling', gr: 'cooling', air: 'cooling', ls: 'liquid', lr: 'liquid', ld: 'operational', pair: 'operational', rd: 'monitor', ai: 'cooling', gl: 'cooling', tl: 'liquid', bus: 'electrical' };

/* a picture node centred on (cx, cy) with its text below, or beside it */
export function pic(id, cx, cy, w, o = {}) {
  const p = o.pic || picOf(id), pw = w, ph = w / ratio(p), px = cx - pw / 2, py = cy - ph / 2, right = o.text === 'right', tw = o.tw || Math.max(pw, 150), th = o.th ?? 62;
  return { key: o.key || id, ids: o.ids || [id], id, t: T(id), kind: 'pic', ly: o.ly || LY[T(id)], name: o.name || nameOf(id), pic: p, px, py, pw, ph, cx, cy, x: right ? px : cx - Math.max(pw, tw) / 2, y: py, w: right ? pw + 14 + (o.tw || 190) : Math.max(pw, tw), h: right ? ph : ph + 6 + th, ...o };
}
export const line = (st, pts, links, o = {}) => ({ st, pts, links: links.filter(x => x != null), ly: STLY[st], ...o });

/* flat cards for the single line diagram */
const BRK = { MDB: 1, SMDB: 1, UDB: 1, UDBC: 1, MCC: 1, DB: 1, PDU: 1, RMU: 1 };
export const card = (id, x, y, w, h, o = {}) => { const t = T(id), e = E(id); return { key: o.key || id, ids: o.ids || [id], id, t, kind: 'sld', ly: LY[t], name: nameOf(id), x, y: y - h / 2, w, h, brk: BRK[t], cls: e.side ? e.side.toLowerCase() : '', ...o }; };
export const load = (id, x, y, w, h, o = {}) => ({ key: id, ids: [id], id, t: T(id), kind: 'load', ly: LY[T(id)], name: nameOf(id), x, y: y - h / 2, w, h, ...o });
export const tag = (key, id, x, y, w, h, o = {}) => ({ key, ids: [id], id, t: T(id), kind: 'tag', ly: LY[T(id)], name: id, x, y: y - h / 2, w, h, ref: 1, ...o });

/* what a node shows in a state: one unit, or the sum of a group */
export function unitView(n, S) {
  const s = S[n.id] || { k: 'none' }; return { k: s.k, a: s.a, b: s.b, ab: [s.a, s.b].filter(Boolean).join(', '), fa: s.fa, fb: s.fb, weak: S.F?.u[n.id]?.weak, label: `${nameOf(n.id)}, ${n.t ? D.type[n.t]?.label || '' : ''}, ${s.w || WORDS[s.k] || ''}` };
}
const RANK = { fault: 9, alarm: 8, lost: 7, off: 6, battery: 5, one: 4, fed: 3.5, alt: 3, none: 2, run: 1, standby: 0 }, SAY = { fault: 'out of service', lost: 'without supply', battery: 'on battery', fed: 'from battery' };
export function groupView(n, S) {
  let of; const L = n.ids.map(id => S[id]), sum = k => { of = k; return total(L, k); }, t = n.t, k = L.reduce((a, s) => RANK[s.k] > RANK[a] ? s.k : a, 'standby'), on = L.filter(s => s.on).length, rest = L.filter(s => s.k === 'standby').length, N = L.length;
  if (silent(L)) return { k: 'none', a: '–', b: '', ab: '–', label: `${n.name}, ${WORDS.none}` };
  const avg = f => { const v = L.map(s => s[f]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  let a = '', b = '';
  if (['UPS', 'UDB', 'UDBC', 'UPSC', 'PDU', 'SMDB', 'MCC', 'DB', 'HUPS', 'MDB'].includes(t)) { a = kW(sum('p')); b = t === 'UPS' || t === 'UPSC' ? avg('load') == null ? '' : `${Math.round(avg('load') * 100)} % load` : `${on} of ${N} energised`; }
  else if (t === 'CH' || t === 'CDU' || t === 'CRAH') { a = kW(sum('q')); b = `${on} running` + (rest ? `, ${rest} standby` : ''); }
  else if (t === 'FCW' || t === 'RTU') { a = kW(sum('q')); b = `${on} of ${N} running`; }
  else if (t === 'RACKC' || t === 'RACKA') { a = kW(sum('p')); b = `${L.filter(s => s.fa && s.fb).length} of ${N} on both feeds`; }
  else if (t === 'VAV') { a = `${on} of ${N} supplied`; }
  else if (t === 'FD') { a = `${L.filter(s => s.k === 'run').length} of ${N} open`; }
  else if (t === 'RTH') { const r = L.map(s => parseFloat(s.a)).filter(isFinite); a = r.length ? `${N} sensors, ${(r.reduce((x, y) => x + y, 0) / r.length).toFixed(1)} °C mean` : `${N} sensors`; }
  if (t === 'RACKC' || t === 'RACKA') { const w = L.filter(s => s.k === k), of = w.length === N ? '' : `${w.length} of ${N} `; if (k === 'one' && w.length) { const f = new Set(w.map(s => s.fa ? 'A' : 'B')); b = `${of}on ${f.size === 1 ? `feed ${[...f][0]} only` : 'one feed'}`; } if (k === 'fed') { const f = new Set(n.ids.filter(id => S[id].k === 'fed').map(id => S.F.u[id].weak.join())); b = `${of}${f.size === 1 && [...f][0].length === 1 ? `feed ${[...f][0]} on battery` : 'on battery'}`; } if (k === 'lost') b = `${of}without power`; if (k === 'fault') b = `${w.length} of ${N} with a fault`; if (k === 'alt') { const h = L.filter(s => s.hot).length; if (h) b = `${h === N ? '' : `${h} of ${N} `}without cooling`; } }
  else if (SAY[k] && S.F) { const w = L.filter(s => s.k === k).length, own = k === 'fault' && !L.some(s => s.w === 'Out of service'); b = `${w} of ${N} ${own ? 'with a fault' : SAY[k]}`; if (t === 'VAV' || t === 'FD' || t === 'RTH' || w === N && (k === 'lost' || k === 'fault')) { a = b; b = ''; } }
  if (part(L, of) && (k === 'run' || k === 'standby' || k === 'none' || k === 'alt')) b = part(L, of);
  return { k, a, b, ab: [...new Set([a, b])].filter(Boolean).join(', '), label: `${n.name}, ${WORDS[k]}, ${a}` };
}
export const view = (n, S) => n.ids.length > 1 && n.t !== 'HALL' ? groupView(n, S) : unitView(n, S);
export const live = (l, S) => l.links.length ? l.links.some(i => flowing(D.links[i], S)) : !!l.on?.(S);
/* what a power failure does to a drawn line: '' nothing, 'lost' no supply on any of its connections, 'part' on some of them, 'bat' supply from a battery */
export function hurt(l, S) { const F = S.F; if (!F?.roots.length || !l.links.length) return ''; let lost = 0, bat = 0; for (const i of l.links) if (F.link[i] === LOST) lost++; else if (F.link[i] === FROM_BATTERY) bat++; return lost === l.links.length ? 'lost' : lost ? 'part' : bat ? 'bat' : ''; }
export { D, E, T, nameOf, isRack, byType, kW, ratio };
