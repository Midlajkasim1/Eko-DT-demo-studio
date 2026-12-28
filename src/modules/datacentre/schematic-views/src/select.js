/* What is lit and what is dimmed for a selection: direct neighbours, everything upstream, everything downstream, or both. */
import { D, E, T, trace, common, isRack } from './data.js';
import { r1 } from './geom.js';
import { ways } from './faults.js';

const COL = { power: '--t2', backup: '--t2', glycol: '--gl', liquid: '--tl', air: '--air', standby: '--t3', monitor: '--t3' };
/* links that the drawing has no line for, drawn as thin curves on request */
export function curves(stage, links) {
  const box = n => n.kind === 'pic' ? [n.cx, n.cy, n.pw / 2, n.ph / 2] : [n.x + n.w / 2, n.y + n.h / 2, n.w / 2, n.h / 2], c = k => { const v = stage.nodes.get(k); return v ? box(v.n) : null; }, done = new Set();
  const others = links.length > 24 ? [] : [...stage.nodes.values()].filter(v => v.n.kind !== 'rack' && v.n.kind !== 'cell').map(v => [v.n.key, ...box(v.n)]);
  return links.map(l => {
    const ka = stage.where.get(l.a)?.[0], kb = stage.where.get(l.b)?.[0], a = c(ka), b = c(kb); if (!a || !b || ka === kb || done.has(ka + kb + l.kind)) return ''; done.add(ka + kb + l.kind);
    const dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy) || 1, f = p => Math.min(1, Math.min(p[2] / Math.abs(dx || 1e-6), p[3] / Math.abs(dy || 1e-6))), x0 = a[0] + dx * f(a), y0 = a[1] + dy * f(a), x1 = b[0] - dx * f(b), y1 = b[1] - dy * f(b);
    const mid = m => [(x0 + x1) / 2 - dy / q * m, (y0 + y1) / 2 + dx / q * m], hits = ([cx, cy]) => { let n = 0; for (const [k, ox, oy, hw, hh] of others) { if (k === ka || k === kb) continue; for (let t = .06; t < 1; t += .06) { const u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1; if (Math.abs(x - ox) < hw && Math.abs(y - oy) < hh) { n++; break; } } } return n; };
    let best = mid(Math.min(90, q * .14)), least = hits(best); for (const m of [-.14, .3, -.3, .5, -.5]) { if (!least) break; const p = mid(m * q), h = hits(p); if (h < least) { best = p; least = h; } }          // bend further when the curve would run over another unit
    return `<path class="cv k-${l.kind}" stroke="var(${COL[l.kind]})" d="M${r1(x0)} ${r1(y0)}Q${r1(best[0])} ${r1(best[1])} ${r1(x1)} ${r1(y1)}"/><circle class="cvd" fill="var(${COL[l.kind]})" cx="${r1(x1)}" cy="${r1(y1)}" r="4"/>`;
  }).join('');
}
/* mode 'fault': from the origin to the unit, everything it touches further down, and the way that still works */
export function marks(stage, a) {
  const sel = new Set(a.sel), near = new Set(), up = new Set(), down = new Set(), lk = new Set(), alt = new Set(), other = new Set(), bad = new Set(), F = stage.S?.F, fault = a.mode === 'fault' && F && !a.cmp && a.line == null && a.sel.some(id => F.u[id]);
  if (a.line != null) { for (const i of stage.lines[a.line].links) { lk.add(i); near.add(D.links[i].a); near.add(D.links[i].b); } }
  else if (a.cmp) { for (const id of [a.cmp.a, a.cmp.b]) { const t = trace(id, 'up', 'power'); t.links.forEach(i => lk.add(i)); t.nodes.forEach(n => up.add(n)); } a.cmp.near.forEach(n => near.add(n)); sel.add(a.cmp.a); sel.add(a.cmp.b); }
  else if (fault) { const w = ways(F, a.sel); for (const s of [w.from, w.to, w.alt]) s.forEach(i => lk.add(i)); w.alt.forEach(i => alt.add(i)); w.via.forEach(n => up.add(n)); w.down.forEach(n => down.add(n)); w.by.forEach(n => other.add(n)); }
  else for (const id of a.sel) {
    if (T(id) === 'HALL') { D.ids.filter(q => isRack(q) && E(q).hall === (id.endsWith('1') ? 1 : 2)).forEach(q => near.add(q)); continue; }
    if (a.mode === 'near' || a.mode === 'fault') for (const l of D.in.get(id).concat(D.out.get(id))) { lk.add(l.i); near.add(l.a === id ? l.b : l.a); }
    for (const [dir, set] of [['up', up], ['down', down]]) if (a.mode === dir || a.mode === 'all') { const t = trace(id, dir, a.fam); t.nodes.forEach(n => set.add(n)); t.links.forEach(i => lk.add(i)); }
  }
  if (a.what?.touched) for (const id of a.what.touched) { bad.add(id); near.add(id); }                       // the single pages still show a what-if as frames only
  const K = s => { const r = new Set(); for (const id of s) (stage.where.get(id) || []).forEach(k => r.add(k)); return r; }, ks = K(sel), lines = new Set(); if (a.key && !ks.has(a.key)) ks.add(a.key);
  const second = new Set(); stage.lines.forEach((l, i) => { if (!l.links.some(j => lk.has(j))) return; lines.add(i); if (alt.size && l.links.every(j => alt.has(j) || !lk.has(j))) second.add(i); }); const drawn = stage.scene.drawn ||= new Set(stage.lines.flatMap(l => l.links));
  const extra = (a.mode === 'near' || a.mode === 'fault' && !fault) && !a.cmp && a.line == null ? [...lk].filter(i => !drawn.has(i)).map(i => D.links[i]) : [];
  const drop = (s, ...o) => { for (const x of o) for (const k of x) s.delete(k); return s; }, kn = drop(K(near), ks), ku = drop(K(up), ks, kn), kd = drop(K(down), ks, kn), ka = drop(K(other), ks, kn, ku, kd);
  return { sel: ks, near: kn, up: ku, down: kd, alt: ka, bad: K(bad), lines, second, fault: !!fault, over: extra.length ? curves(stage, extra.slice(0, 260)) : '', count: { near: near.size, up: up.size, down: down.size } };
}
