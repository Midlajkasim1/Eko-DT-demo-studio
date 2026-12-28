/* The drawing kit: a scene is a list of zones, lines and nodes; this turns them into SVG.
   Every line carries the numbers of the network links it stands for, so nothing can be drawn that is not in the data. */
import { D, E, T, nameOf, isRack } from './data.js';
import { SYM, LAMP } from './symbols.js';
import { RATIO } from './ratio.js';
import { pathD, arrow, r1 } from './geom.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SIDED = { MDB: 1, UPS: 1, UDB: 1, PDU: 1 };
export const picOf = id => { const e = E(id); return SIDED[e.t] && e.side ? `${e.t}_${e.side}` : e.t === 'HALL' ? (id.endsWith('1') ? 'RACKC' : 'RACKA') + '_nodoor' : e.t === 'RACKC' || e.t === 'RACKA' ? e.t + '_nodoor' : e.t; };
let BASE = ''; export const setBase = b => { BASE = b; };
export const PIC = n => (window.EKO_DCS_PICS && window.EKO_DCS_PICS[n]) || `${BASE}assets/eq/${n}.webp`;
export const ratio = n => RATIO[n] || 1;
const lamp = (x, y, s = 1) => `<g transform="translate(${r1(x)} ${r1(y)}) scale(${s})"><g class="lamp" data-r="l"></g></g>`;
export const lampSvg = k => LAMP[k] || LAMP.none;

/* ---- lines ---- */
const Z = { air: 0, gs: 1, gr: 1, ls: 2, lr: 2, ld: 2, M: 3, X: 4, main: 4, A: 5, B: 5, rd: 6, pair: 6, ai: 3, gl: 1, tl: 2, bus: 6 };
export function linesSvg(lines) {
  const nets = new Map();
  lines.forEach((l, i) => { l.i = i; const k = l.net || 'n' + i; if (!nets.has(k)) nets.set(k, []); nets.get(k).push(l); });
  return [...nets.values()].sort((a, b) => (Z[a[0].st] || 0) - (Z[b[0].st] || 0)).map(net => {
    const st = net[0].st;
    if (st === 'air') return net.map(l => `<g class="ln st-air ly-${l.ly || 'cooling'}" data-l="${l.i}">${ribbon(l)}</g>`).join('');
    const d = net.map(l => pathD(l.arrow === false ? l.pts : trim(l.pts, (l.as || 9) * 1.2), l.r ?? 14)), p = c => `<g>${d.map((q, j) => `<path class="${c} ln" data-l="${net[j].i}" d="${q}"/>`).join('')}</g>`;
    const heads = net.map(l => l.arrow === false ? '' : `<path class="ah ln" data-l="${l.i}" d="${arrow(l.pts, l.as || 9)}"/>`).join('');
    return `<g class="net st-${st} ly-${net[0].ly}${net[0].cls ? ' ' + net[0].cls : ''}">${p('cs')}${p('ou')}${/^(B|gs|gr|ls|lr)$/.test(st) ? p('in') : ''}<g>${heads}</g>${net[0].hit === false ? '' : p('ht')}</g>`;
  }).join('');
}
/* a line stops at the foot of its arrowhead */
const trim = (pts, q) => { const p = pts.slice(), n = p.length, [ax, ay] = p[n - 2], [bx, by] = p[n - 1], l = Math.hypot(bx - ax, by - ay) || 1; if (l > q + 1) p[n - 1] = [bx - (bx - ax) / l * q, by - (by - ay) / l * q]; return p; };
/* moving air is a wide band, not a line */
function ribbon(l) {
  const [[x0, y], [x1]] = l.pts, h = l.h, s = Math.sign(x1 - x0), t = h * .42; let ch = '';
  for (let x = x0 + s * 26; s * (x1 - x) > t + 8; x += s * 58) ch += `M${r1(x)} ${r1(y - t * .7)}l${r1(s * t * .7)} ${r1(t * .7)}l${r1(-s * t * .7)} ${r1(t * .7)}`;
  return `<path class="rb" d="M${r1(x0)} ${r1(y - h / 2)}H${r1(x1 - s * h / 2)}L${r1(x1)} ${r1(y)}L${r1(x1 - s * h / 2)} ${r1(y + h / 2)}H${r1(x0)}z"/><path class="ch" d="${ch}"/>`;
}

/* ---- zones: quiet frames with a title ---- */
export const zonesSvg = zones => zones.map(z => `<g class="zone ${z.cls || ''}"${z.go ? ` data-go="${z.go}"` : ''}>${z.frame === false ? '' : `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="${z.rx ?? 10}"/>`}${z.big ? `<text class="zb" x="${z.bx ?? z.x + z.w / 2}" y="${z.by ?? z.y + z.h / 2}">${z.big}</text>` : ''}${z.label ? `<text class="zt" x="${z.lx ?? z.x + 20}" y="${z.ly ?? z.y + 34}"${z.anchor ? ` text-anchor="${z.anchor}"` : ''}>${esc(z.label)}${z.sub ? `<tspan class="zs" dx="12">${esc(z.sub)}</tspan>` : ''}</text>` : ''}</g>`).join('');

export const capsSvg = caps => (caps || []).map(c => `<text class="cap" x="${r1(c.x)}" y="${r1(c.y)}" dy="${c.dy}em"${c.mid ? ' text-anchor="middle"' : ''}>${esc(c.t)}</text>`).join('');

/* ---- nodes ---- */
/* kinds: pic (picture, text under or beside it), rack (front elevation with its two feeds), sld (flat card with a symbol), cell (small numbered cell), dot (sensor) */
export function nodeSvg(n) {
  const a = `class="n ${n.kind} ly-${n.ly}${n.cls ? ' ' + n.cls : ''}" data-n="${esc(n.key)}"`, ring = `<rect class="ring" x="${r1(n.x - 7)}" y="${r1(n.y - 7)}" width="${r1(n.w + 14)}" height="${r1(n.h + 14)}" rx="${n.rr ?? 12}"/>`, hit = `<rect class="hit" x="${r1(n.x)}" y="${r1(n.y)}" width="${r1(n.w)}" height="${r1(n.h)}"/>`;
  return (NODE[n.kind] || NODE.pic)(n, a, ring, hit);
}
const wrapOpen = (n, a, extra = '') => `<g ${a}${n.kind === 'rack' || n.kind === 'cell' ? '' : ' tabindex="0"'} role="button"${extra}>`;
const NODE = {
  pic(n, a, ring, hit) {
    const { px, py, pw, ph } = n, P = PIC(n.pic), img = (dx, dy, o) => `<image href="${P}" x="${r1(px + dx)}" y="${r1(py + dy)}" width="${r1(pw)}" height="${r1(ph)}"${n.flip ? ` transform="matrix(-1 0 0 1 ${r1(2 * (px + dx) + pw)} 0)"` : ''}${o ? ` opacity="${o}"` : ''}/>`;
    const st = n.stack ? n.stack.map(([dx, dy, o]) => img(dx, dy, o)).join('') : '', below = n.text !== 'right', tx = below ? px + pw / 2 + (n.tdx || 0) : px + pw + 14, ty = below ? py + ph + (n.tdy || 6) : n.cy;
    const anc = below ? ' text-anchor="middle"' : '';
    const txt = below ? `<text class="nm" x="${r1(tx)}" y="${r1(ty)}" dy="1em"${anc}>${esc(n.name)}</text><text class="v1" x="${r1(tx)}" y="${r1(ty)}" dy="2.35em"${anc} data-r="a"></text>${n.v2 === false ? '' : `<text class="v2" x="${r1(tx)}" y="${r1(ty)}" dy="3.6em"${anc} data-r="b"></text>`}`
      : `<text class="nm" x="${r1(tx)}" y="${r1(ty)}" dy="-.42em">${esc(n.name)}</text><text class="v1" x="${r1(tx)}" y="${r1(ty)}" dy="1.2em" data-r="a"></text>${n.v2 === false ? '' : `<text class="v2" x="${r1(tx)}" y="${r1(ty)}" dy="2.45em" data-r="b"></text>`}`;
    return `${wrapOpen(n, a)}${ring}${n.plate ? `<rect class="plate" x="${r1(n.x)}" y="${r1(n.y)}" width="${r1(n.w)}" height="${r1(n.h)}" rx="8"/>` : ''}<ellipse class="fl" cx="${r1(px + pw / 2)}" cy="${r1(py + ph - ph * .05)}" rx="${r1(pw * .56)}" ry="${r1(Math.min(ph * .09, 14))}"/>${st}${img(0, 0)}${lamp(n.lx ?? px + pw * .97, n.ly_ ?? py + 4, n.ls || 1.1)}${n.count ? `<g class="cnt" transform="translate(${r1(px - 6)} ${r1(py + 4)})"><rect x="-20" y="-17" width="${n.count > 9 ? 54 : 44}" height="32" rx="16"/><text x="${n.count > 9 ? 7 : 2}" y="5.5">×${n.count}</text></g>` : ''}${txt}${hit}</g>`;
  },
  rack(n, a, ring, hit) {
    const { x, y, w, h, up } = n, e = E(n.id), ry = up ? y : y + h, s = up ? -1 : 1, ax = x + w * .26, bx = x + w * .74, ya = ry + s * n.ra, yb = ry + s * n.rb;
    return `${wrapOpen(n, a)}<rect class="ring" x="${r1(x - 4)}" y="${r1(y - 4)}" width="${r1(w + 8)}" height="${r1(h + 8)}" rx="4"/><path class="tp a" data-r="fa" d="M${r1(ax)} ${r1(ya)}V${r1(ry)}M${r1(ax - 4)} ${r1(ya - 3)}h8v6h-8z"/><path class="tp b" data-r="fb" d="M${r1(bx)} ${r1(yb)}V${r1(ry)}M${r1(bx - 4)} ${r1(yb - 3)}h8v6h-8z"/><rect class="rk" x="${r1(x - 1)}" y="${r1(y - 1)}" width="${r1(w + 2)}" height="${r1(h + 2)}" rx="1.5"/><image href="${PIC(e.t + (n.below ? '_front' : '_front_s'))}" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" preserveAspectRatio="none"/><rect class="heat" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" data-r="h"/><text class="rn" x="${r1(x + w / 2)}" y="${r1(y + h * .2)}">${String(e.pos).padStart(2, '0')}</text><text class="rv" x="${r1(x + w / 2)}" y="${r1(n.below ? y + h + 18 : y + h * .66)}" data-r="a"></text><text class="rv t" x="${r1(x + w / 2)}" y="${r1(n.below ? y + h + 35 : y + h * .84)}" data-r="b"></text><rect class="hit" x="${r1(x - 3)}" y="${r1(up ? y - n.rb - 4 : y - 3)}" width="${r1(w + 6)}" height="${r1(h + n.rb + 7)}"/></g>`;
  },
  /* single line card: symbol, name, value, state; boards also show their incoming breaker on the left edge */
  sld(n, a, ring, hit) {
    const { x, y, w, h } = n, s = n.ss ?? Math.min(h - 14, 32), ix = x + (n.brk ? 15 : 10), tx = ix + s + (s ? 9 : 0), tw = n.count ? (n.count > 9 ? 44 : 34) : 0, two = h >= 36, yn = y + h / 2 - (n.v3 ? 21 : two ? 9 : 0);   /* v3: value and state on lines of their own */
    return `${wrapOpen(n, a)}${ring}<rect class="cd" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="4"/>${n.brk ? `<g class="bk" transform="translate(${r1(x)} ${r1(y + h / 2)})"><rect x="-8" y="-8" width="16" height="16"/><path d="M-4-4l8 8M4-4l-8 8"/></g>` : ''}${s ? `<svg class="sy" x="${r1(ix)}" y="${r1(y + (h - s) / 2)}" width="${s}" height="${s}" viewBox="0 0 24 24">${SYM[n.t] || ''}</svg>` : ''}${n.count ? `<text class="ct" x="${r1(tx)}" y="${r1(yn)}" dy=".35em">×${n.count}</text>` : ''}<text class="nm" x="${r1(tx + tw)}" y="${r1(yn)}" dy=".35em">${esc(n.name)}</text>${n.v3 ? `<text class="v1" x="${r1(tx)}" y="${r1(y + h / 2 + 2)}" dy=".35em" data-r="a"></text><text class="v1" x="${r1(tx)}" y="${r1(y + h / 2 + 22)}" dy=".35em" data-r="b"></text>` : `<text class="v1" x="${r1(tx)}" y="${r1(y + h / 2 + 10)}" dy=".35em" data-r="${n.v2 === false ? 'a' : 'ab'}"></text>`}${lamp(x + w - 13, y + 13, .95)}${hit}</g>`;
  },
  /* one unit of a load: name over value */
  load(n, a, ring, hit) {
    const { x, y, w, h } = n;
    return `${wrapOpen(n, a)}<rect class="ring" x="${r1(x - 4)}" y="${r1(y - 4)}" width="${r1(w + 8)}" height="${r1(h + 8)}" rx="6"/><rect class="cd" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="3"/><text class="nm" x="${r1(x + 8)}" y="${r1(y + h / 2 - 8)}" dy=".35em">${esc(n.name)}</text><text class="v1" x="${r1(x + 8)}" y="${r1(y + h / 2 + 9)}" dy=".35em" data-r="a"></text>${lamp(x + w - 11, y + h / 2 + 8, .8)}${hit}</g>`;
  },
  /* a pointer to a unit drawn elsewhere on the same sheet */
  tag(n, a) {
    const { x, y, w, h } = n;
    return `${wrapOpen(n, a)}<rect class="ring" x="${r1(x - 3)}" y="${r1(y - 3)}" width="${r1(w + 6)}" height="${r1(h + 6)}" rx="${h / 2 + 3}"/><rect class="tg" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${h / 2}"/><text class="tn" x="${r1(x + w / 2)}" y="${r1(y + h / 2)}" dy=".36em">${esc(n.name)}</text><rect class="hit" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"/></g>`;
  },
  cell(n, a) {
    const { x, y, w, h } = n;
    return `${wrapOpen(n, a)}<rect class="ce" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="2"/><path class="ea" data-r="fa" d="M${r1(x + 1.5)} ${r1(y + 2)}V${r1(y + h - 2)}"/><path class="eb" data-r="fb" d="M${r1(x + w - 1.5)} ${r1(y + 2)}V${r1(y + h - 2)}"/><rect class="heat" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="2" data-r="h"/><text class="cn" x="${r1(x + w / 2)}" y="${r1(y + h / 2)}" dy=".36em">${esc(n.name)}</text><rect class="ring" x="${r1(x - 2)}" y="${r1(y - 2)}" width="${r1(w + 4)}" height="${r1(h + 4)}" rx="3"/><rect class="hit" x="${r1(x - 1)}" y="${r1(y - 1)}" width="${r1(w + 2)}" height="${r1(h + 2)}"/></g>`;
  },
  /* a hall in the simple drawing: every rack is a small mark, half in the colour of feed A, half in the colour of feed B */
  hall(n, a, ring, hit) {
    const { x, y, w, h, racks, cw, chh, gx, gy, ox, oy } = n;
    return `${wrapOpen(n, a)}${ring}<rect class="hf" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="10"/><text class="nm" x="${x + 22}" y="${y + 40}">${esc(n.name)}</text>${lamp(x + w - 24, y + 28, 1.2)}<text class="v1" x="${x + 22}" y="${y + 40}" dy="1.35em" data-r="ab"></text><g class="mini">${racks.map(([id, c, r]) => { const px = x + ox + c * gx + (c > 9 ? 12 : 0), py = y + oy + r * gy + (r >> 1) * 5; return `<path class="ma" d="M${r1(px)} ${r1(py)}h${cw / 2}v${chh}h${-cw / 2}z"/><path class="mb" d="M${r1(px + cw / 2)} ${r1(py)}h${cw / 2}v${chh}h${-cw / 2}z"/>`; }).join('')}</g>${hit}</g>`;
  },
  dot(n, a, ring, hit) {
    const cx = n.x + n.h / 2 + 1, cy = n.y + n.h / 2;
    return `${wrapOpen(n, a)}<rect class="ring" x="${r1(n.x - 3)}" y="${r1(n.y - 3)}" width="${r1(n.w + 6)}" height="${r1(n.h + 6)}" rx="${n.h / 2 + 3}"/><rect class="pl" x="${r1(n.x)}" y="${r1(n.y)}" width="${r1(n.w)}" height="${r1(n.h)}" rx="${n.h / 2}"/><svg class="sy" x="${r1(cx - 9)}" y="${r1(cy - 9)}" width="18" height="18" viewBox="0 0 24 24">${SYM.RTH}</svg><text class="v1" x="${r1(cx + 13)}" y="${r1(cy)}" dy=".35em" data-r="a"></text>${hit}</g>`;
  }
};
export { esc as e_, nameOf, isRack };
