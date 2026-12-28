/* One batch of racks between its two PDUs: the level between the site and a single rack. */
import { D, E, T, link, pic, line, tag, view, live, ratio } from './common.js';
import { picOf } from '../draw.js';

export function batchScene(b) {
  const nodes = [], lines = [], zones = [], add = n => (nodes.push(n), n), L = (st, pts, links, o) => lines.push(line(st, pts, links, o)), ref = (id, t) => E(id).refs.find(r => r[0] === t)?.[1];
  const R = D.ids.filter(id => E(id).batch === b), rows = [...new Set(R.map(id => E(id).rrow))], ai = T(R[0]) === 'RACKA', hall = E(R[0]).hall, one = rows.length === 1;
  const rw = ai ? 74 : 46, rh = ai ? 198 : 115, rp = ai ? 104 : 60, half = 10 * rp, gap = ai ? 0 : 40, w = ai ? half : 2 * half + gap, pit = 232, x0 = 560, xr = x0 + w, H = Math.max(806, 110 + rows.length * pit), xx = pos => x0 + ((pos - 1) % 10) * rp + (!ai && pos > 10 ? half + gap : 0) + (rp - rw) / 2, up = { A: x0 - 240, B: xr + 240 }, yp = {};
  zones.push({ x: x0 - 116, y: 24, w: w + 232, h: H - 40, label: `Batch ${b}`, sub: `${R.length} ${ai ? 'AI racks' : 'conventional racks'} in data hall ${hall}`, cls: 'hall' });
  const yy = i => ai ? H / 2 - 115 : 142 + i * pit, rail = (i, s) => yy(i) - (s === 'A' ? 40 : 20);
  /* on each side the chain that feeds the batch, from the top: UPS, its board, the PDU; the space between them is shared equally by the two arrows */
  for (const s of ['A', 'B']) {
    const p = ref(R[0], `pdu${s}Ref`), d = ref(p, 'upsDbRef') || D.in.get(p).find(l => l.kind === 'power').a, u = D.in.get(d).find(l => l.kind === 'power').a, chain = [u, d, p], wd = [138, 84, 84], ht = wd.map((q, i) => q / ratio(picOf(chain[i]))), txt = 66, gap = (H - 28 - 3 * txt - ht[0] - ht[1] - ht[2]) / 2;
    let y = 14; chain.forEach((id, i) => { yp[s] = y + ht[i] / 2; add(pic(id, up[s], yp[s], wd[i], { flip: s === 'B' })); y += ht[i] + txt; if (i < 2) L(s, [[up[s], y + 4], [up[s], y + gap - 6]], [link(id, chain[i + 1])], { as: 11 }); y += gap; });
  }
  rows.forEach((r, i) => {
    const q = R.filter(id => E(id).rrow === r).sort((a, c) => E(a).pos - E(c).pos), first = xx(E(q[0]).pos), last = xx(E(q.at(-1)).pos), f = [...new Set(q.map(id => ref(id, 'fcwRef')))];
    q.forEach(id => add({ key: id, ids: [id], id, t: E(id).t, kind: 'rack', ly: 'it', cls: 'big' + (ai ? ' ai' : ''), x: xx(E(id).pos), y: yy(i), w: rw, h: rh, up: true, ra: 40, rb: 20, below: 1 }));
    zones.push({ frame: false, label: 'R' + r, lx: x0 - 34, ly: yy(i) + rh / 2 + 8, anchor: 'middle', cls: 'row' });
    for (const [s, x1, xe] of [['A', x0 - 80, last + rw * .26 + 8], ['B', xr + 80, first + rw * .74 - 8]]) { const p = ref(q[0], `pdu${s}Ref`), xt = x1; L(s, [[up[s], yp[s]], [xt, yp[s]], [xt, rail(i, s)], [xe, rail(i, s)]], q.map(id => link(p, id)), { net: 'p' + s, arrow: false }); }
    f.forEach(t => { const lf = E(D.out.get(t).find(l => l.kind === 'air').b).pos <= 10, on = q.filter(id => ref(id, 'fcwRef') === t), tx = ai ? x0 : xx(E(on[0]).pos) - 4; add(tag(`t:${r}:${t}`, t, tx, yy(i) + rh + 58, 104, 26)); L('ai', [[tx + 108, yy(i) + rh + 58], [xx(E(on.at(-1)).pos) + rw, yy(i) + rh + 58]], on.map(id => link(t, id)), { as: 8 }); });
    if (ai) ['cduDutyRef', 'cduStandbyRef'].forEach((k, j) => { const c = ref(q[0], k), y = yy(i) + rh + 94 + j * 34; add(tag(`t:${r}:${c}`, c, x0, y, 104, 26, { cls: 'lq' })); L(j ? 'ld' : 'tl', [[x0 + 108, y], [last + rw, y]], q.map(id => link(c, id)), { as: 8, arrow: !j }); });
  });
  return { id: 'batch', name: `Batch ${b}`, nodes, lines, zones, view, live, lod: [0, .2, .2], bounds: { x: up.A - 110, y: 0, w: up.B - up.A + 220, h: H }, at: {} };
}
