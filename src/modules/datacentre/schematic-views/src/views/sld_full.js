/* Single line diagram, every unit. Read from left to right: utility, transformer, transfer switch, main boards,
   UPS, distribution, PDUs, racks. Feed A and feed B of a batch arrive side by side; loads sit below, with the glycol loop on their right. */
import { D, E, T, byType, link, card, load, tag, line, view, live, isRack } from './common.js';
import { viaX } from '../geom.js';

export function sldFull() {
  const nodes = [], lines = [], zones = [], add = n => (nodes.push(n), n), L = (st, pts, links, o) => lines.push(line(st, pts, links, o)), kids = (id, k = 'power') => D.out.get(id).filter(l => l.kind === k).map(l => l.b);
  const C = [18, 240, 484, 726, 984, 1262, 1508, 1796, 2072], W = [184, 186, 196, 196, 190, 212, 230, 196], H = 54, BP = 101, MG = 12, y0 = 96, by = b => y0 + (b - 1) * BP + ((b - 1) >> 1) * MG;
  ['Utility', 'Medium voltage', 'Transformer', 'Transfer', 'Main boards', 'UPS, sub-mains', 'Distribution', 'PDUs and loads', 'Racks', 'Cooled by', 'Room sensor'].forEach((t, i) => zones.push({ frame: false, label: t, lx: i === 10 ? 2776 : i === 9 ? 2592 : C[i], ly: 52, cls: 'col' }));
  /* ---- IT: four UPS pairs, eight batches ---- */
  const BA = 1206, BB = 1230, uy = {}, itEnd = by(8) + BP;
  zones.push({ x: 1188, y: 72, w: 1764, h: itEnd - 74, cls: 'band', rx: 6 });
  for (const n of [1, 2, 3, 4]) {
    const b1 = 2 * n - 1, m = by(b1), hh = 2 * BP, bat = [b1, b1 + 1];
    for (const s of ['A', 'B']) {
      const u = `UPS_${s}_0${n}`, d = kids(u)[0], y = uy[u] = m + hh * (s === 'A' ? .25 : .75) - 4, bx = s === 'A' ? BA : BB, tx = s === 'A' ? 1750 : 1768;
      add(card(u, C[5], y, W[5], H)); add(card(d, C[6], y, W[6], H)); L(s, [[bx, y], [C[5], y]], [link('MDB_' + s, u)], { as: 8 }); L(s, [[C[5] + W[5], y], [C[6] - 8, y]], [link(u, d)], { as: 8 });
      for (const p of kids(d)) { const b = E(kids(p)[0]).batch, py = by(b) + (s === 'A' ? 22 : 69); add(card(p, C[7], py, W[7], 42, { ss: 24 })); L(s, viaX([C[6] + W[6], y], tx, [C[7] - 8, py]), [link(d, p)], { net: d, as: 8, r: 9 }); }
    }
    for (const b of bat) {
      const top = by(b), R = D.ids.filter(id => E(id).batch === b), rows = [...new Set(R.map(id => E(id).rrow))], ai = T(R[0]) === 'RACKA', rh = ai ? 44 : 27, pit = 30, y1 = ai ? top + 45 : top + 45 - (rows.length - 1) * pit / 2, xa = 2012, xb = 2028, cx = pos => 2072 + (pos - 1) * 23.4 + (pos > 10 ? 10 : 0), hall = E(R[0]).hall;
      const A = E(R[0]).refs.find(q => q[0] === 'pduARef')[1], B = E(R[0]).refs.find(q => q[0] === 'pduBRef')[1];
      rows.forEach((r, i) => {
        const y = y1 + i * pit, list = R.filter(id => E(id).rrow === r).sort((p, q) => E(p).pos - E(q).pos), first = cx(E(list[0]).pos), k = i;
        zones.push({ frame: false, label: 'R' + r, lx: 2063, ly: y + 5, anchor: 'end', cls: 'rl' });
        list.forEach(id => { const e = E(id), n1 = add({ key: id, ids: [id], id, t: e.t, kind: 'cell', ly: 'it', name: String(e.pos).padStart(2, '0'), x: cx(ai ? (e.pos - 1) % 10 + 1 : e.pos) * 1, y: y - rh / 2, w: ai ? 21.4 : 21.4, h: rh }); if (ai) { n1.x = 2072 + ((e.pos - 1) % 10) * 47.8 + ((e.pos - 1) % 10 > 4 ? 10 : 0); n1.w = 44; } });
        const f = [...new Set(list.map(id => E(id).refs.find(q => q[0] === 'fcwRef')[1]))], cd = ai ? ['cduDutyRef', 'cduStandbyRef'].map(t => E(list[0]).refs.find(q => q[0] === t)[1]) : [];
        const tags = ai ? [cd[0], cd[1], f[0]] : f, xe = Math.max(...list.map(id => nodes.find(q => q.key === id)).map(q => q.x + q.w)), tw = 78;
        if (ai) { tags.forEach((t, j) => { const ty = y - 24 + (j < 2 ? j * 24 : 0) + (j === 2 ? 48 : 0), lq = j < 2, on = list.map(q => link(t, q)); add(tag(`t:${b}:${r}:${t}`, t, 2592, ty, 100, 21, { cls: lq ? 'lq' : '' })); L(lq ? (j ? 'ld' : 'tl') : 'ai', [[2590, ty], [xe + 5, ty * .62 + y * .38]], on, { as: 6, r: 0, arrow: j !== 1 }); }); }
        else tags.forEach((t, j) => { const lf = E(kids(t, 'air')[0]).pos <= 10, x = 2592 + (tags.length === 1 ? (lf ? 0 : 1) : j) * (tw + 6); add(tag(`t:${b}:${r}:${t}`, t, x, y, tw, 21)); if (j === tags.length - 1 || tags.length === 1) L('ai', [[x - 2 - j * (tags.length > 1 ? tw + 6 : 0), y], [xe + 5, y]], list.map(q => link(E(q).refs.find(z => z[0] === 'fcwRef')[1], q)), { as: 6 }); });
      });
      /* the hall sensor each half row reads */
      rows.forEach((r, i) => { const list = R.filter(id => E(id).rrow === r); [...new Set(list.map(id => E(id).refs.find(q => q[0] === 'rthSensorRef')[1]))].forEach((t, j) => { if (nodes.some(q => q.key === t)) return; add({ key: t, ids: [t], id: t, t: 'RTH', kind: 'dot', ly: 'monitor', x: 2776 + j * 84, y: y1 + i * pit - 12, w: 78, h: 24 }); }); });
      const ys = rows.map((r, i) => y1 + i * pit), t0 = Math.min(ys[0] - rh / 2, top + 22), t1 = Math.max(ys.at(-1) + rh / 2, top + 69);
      L('A', [[C[7] + W[7], top + 22], [xa, top + 22]], R.map(q => link(A, q)), { arrow: false }); L('B', [[C[7] + W[7], top + 69], [xb, top + 69]], R.map(q => link(B, q)), { arrow: false });
      L('bus', [[xa, t0], [xa, t1]], R.map(q => link(A, q)), { cls: 'ba', arrow: false }); L('bus', [[xb, t0], [xb, t1]], R.map(q => link(B, q)), { cls: 'bb', arrow: false });
    }
  }
  for (const h of [1, 2]) zones.push({ x: 2038, y: h === 1 ? 78 : by(5) - 6, w: 526, h: h === 1 ? by(5) - 90 : itEnd - by(5) + 2, cls: 'hallf', go: 'DATA_HALL_0' + h, rx: 6 });
  L('bus', [[BA, uy.UPS_A_01 - 24], [BA, uy.UPS_A_04 + 24]], [1, 2, 3, 4].map(n => link('MDB_A', 'UPS_A_0' + n)), { cls: 'ba', arrow: false }); L('bus', [[BB, uy.UPS_B_01 - 24], [BB, uy.UPS_B_04 + 24]], [1, 2, 3, 4].map(n => link('MDB_B', 'UPS_B_0' + n)), { cls: 'bb', arrow: false });
  /* ---- mechanical and house loads ---- */
  /* each rooftop unit stands over its own VAV boxes */
  const vv = byType('RTU').map(r => kids(r, 'air')), span = [201.4, 201.4, 201.4, 98.4], rx = j => j * 206;
  const cw = 114.6, g = 5.6, vw = 99, vg = 4, X = C[7] + 12, X2 = 2056, GX = 2564, WU = 230, rowsC = [
    ['DB_01', ['LIGHTING_ROOF'], 0], ['MCC_01', byType('CH'), 1], ['MCC_01', byType('RTU'), 0], ['DB_02', vv.flatMap(v => v.slice(0, Math.ceil(v.length / 2))), 0], ['DB_02', vv.flatMap(v => v.slice(-Math.floor(v.length / 2))), 0], ['DB_02', ['LIGHTING_GF'], 0],
    ['MCC_02', byType('FCW').slice(0, 6), 1], ['MCC_02', byType('FCW').slice(6), 1], ['MCC_02', byType('CRAH'), 1], ['HUPS', byType('FD').sort(), 0], ['UPS_DB_CDU_01', ['CDU_1_01', 'CDU_1_02'], 1], ['UPS_DB_CDU_02', ['CDU_2_01', 'CDU_2_02'], 1]];
  let y = itEnd + 64; const yr = {}; zones.push({ x: 1188, y: itEnd + 18, w: 1764, h: 0, cls: 'band', rx: 6 }); const bandC = zones.at(-1), gl = [];
  rowsC.forEach(([src, ids, gly], i) => {
    const w = ids.length === 7 ? vw : cw, k = ids.length === 7 ? vg : g, ph = gly ? 53 : 47, cy = y; y += ph; (yr[src] ||= []).push(cy);
    if (E(ids[0]).ctx) { add(card(ids[0], X, cy, 268, 40, { ss: 22, name: { LIGHTING_ROOF: 'Roof lighting', LIGHTING_GF: 'Ground floor lighting' }[ids[0]], cls: 'ctx' })); rowsC[i].push(cy); return; }
    ids.forEach((id, j) => add(T(id) === 'RTU' ? load(id, X + rx(j), cy, span[j], 37) : load(id, (src.startsWith('UPS_DB') ? X2 : X) + j * (w + k), cy, w, 37, ids.length === 7 ? { fm: 14 } : {}))); rowsC[i].push(cy);
    if (src === 'HUPS') { add(card('HOUSE_SERVICES', X + 5 * (cw + g), cy, 142, 37, { ss: 0, fm: 15, name: 'House services', cls: 'ctx' })); }
    if (gly) { const yb = cy + 24, x0 = (src.startsWith('UPS_DB') ? X2 : X) + w / 2; gl.push([ids, yb, x0, w + k]); }
  });
  const src = { SMDB_01: ['DB_01', 'MCC_01'], SMDB_02: ['DB_02', 'MCC_02'], SMDB_03: ['HUPS'], SMDB_04: ['UPS_CDU_01', 'UPS_CDU_02'] }, mid = a => (a[0] + a.at(-1)) / 2, dy = { MCC_01: mid(yr.MCC_01), DB_01: yr.DB_01[0], DB_02: mid(yr.DB_02), MCC_02: mid(yr.MCC_02), HUPS: yr.HUPS[0], UPS_CDU_01: yr.UPS_DB_CDU_01[0], UPS_CDU_02: yr.UPS_DB_CDU_02[0] }, sy = {}, busC = 1218;
  for (const [s, ds] of Object.entries(src)) {
    sy[s] = mid(ds.map(d => dy[d])); add(card(s, C[5], sy[s], W[5], ds.length === 1 ? 44 : H)); L('M', [[busC, sy[s]], [C[5] - 8, sy[s]]], [link('MDB_C', s)], { as: 8 });
    ds.forEach(d => { const u = /^UPSC|HUPS$/.test(E(d).t); add(card(d, C[6], dy[d], W[6], 44, { ss: 26 })); L('M', viaX([C[5] + W[5], sy[s]], 1488, [C[6] - (u ? 0 : 8), dy[d]]), [link(s, d)], { net: s, as: 8, r: 8 }); });
  }
  L('bus', [[busC, sy.SMDB_01 - 22], [busC, sy.SMDB_04 + 22]], Object.keys(src).map(s => link('MDB_C', s)), { arrow: false });
  /* feeders to the loads: power runs along the top of each row, glycol along the bottom */
  rowsC.forEach(([s, ids, gly, cy], i) => {
    const cdu = s.startsWith('UPS_DB_CDU'), x0 = cdu ? 1530 + 0 : C[6] + W[6], tx = 1762, w = ids.length === 7 ? vw : cw, k = ids.length === 7 ? vg : g, yy = cy - 24;
    if (cdu) add(card(s, C[7], cy, WU, 44, { ss: 26, fm: 17.5 }));
    if (E(ids[0]).ctx) return L('M', viaX([x0, dy[s]], tx, [X - 2, cy]), [link(s, ids[0])], { net: 'f' + s, as: 7, r: 8 });
    ids.forEach((id, j) => { const cx = T(id) === 'RTU' ? X + rx(j) + span[j] / 2 : (cdu ? X2 : X) + j * (w + k) + w / 2; L('M', cdu ? [[C[7] + WU, cy], [X2 - 18, cy], [X2 - 18, yy], [cx, yy], [cx, cy - 19]] : [[x0, dy[s]], [tx, dy[s]], [tx, yy], [cx, yy], [cx, cy - 19]], [link(s, id)], { net: 'f' + s, as: 5, r: 6 }); });
    if (s === 'HUPS') L('M', [[x0, dy[s]], [tx, dy[s]], [tx, yy], [X + 5 * (cw + g) + 60, yy], [X + 5 * (cw + g) + 60, cy - 18]], [link('HUPS', 'HOUSE_SERVICES')], { net: 'f' + s, as: 5, r: 6 });
  });
  for (const n of [1, 2]) L('M', [[C[6] + W[6], dy['UPS_CDU_0' + n]], [C[7] - 8, dy['UPS_CDU_0' + n]]], [link('UPS_CDU_0' + n, 'UPS_DB_CDU_0' + n)], { as: 8 });
  const gt = gl[0][1], ge = gl.at(-1)[1];
  for (const [ids, yb, x0, p] of gl) ids.forEach((id, j) => { const x = x0 + j * p, ch = T(id) === 'CH', lk = ch ? link(id, 'GLYCOL_LOOP') : link('GLYCOL_LOOP', id); L('gl', ch ? [[x, yb - 5], [x, yb], [GX, yb]] : [[GX, yb], [x, yb], [x, yb - 5]], [lk], { net: 'gl' + ids[0], arrow: !ch, as: 5, r: 4 }); });
  L('gs', [[GX, gt], [GX, ge]], byType('CH').map(c => link(c, 'GLYCOL_LOOP')), { arrow: false });
  add({ ...card('GLYCOL_LOOP', GX + 16, gt + 6, 214, 50, { ss: 26 }), name: 'Glycol loop' });
  const ry = rowsC[2][3], v2 = rowsC[4][3]; byType('RTU').forEach((r, j) => { zones.push({ x: X + rx(j) - 5, y: ry - 21, w: span[j] + 10, h: v2 - ry + 42, cls: 'duct', rx: 6 }); L('ai', [[X + rx(j) + span[j] - 16, ry + 19], [X + rx(j) + span[j] - 16, ry + 33]], vv[j].map(v => link(r, v)), { as: 6 }); });
  bandC.h = y - itEnd - 18;
  /* ---- from the utility to the main boards ---- */
  const ya = mid([uy.UPS_A_01, uy.UPS_A_04]), yb = ya + 98, ym = ya + 49, yc = mid([sy.SMDB_01, sy.SMDB_04]);
  add(card('DEWA_SUPPLY', C[0], ym, W[0], H, { fm: 16.5 })); add(card('RMU_01', C[1], ym, W[1], H)); add(card('MV_TX_01', C[2], ym, W[2], H, { v2: false })); add(card('ATS', C[3], ym, W[3], H, { v2: false })); add(card('Diesel_Gen', C[3], ym + 170, W[3], H, { v2: false })); add(card('MDB_A', C[4], ya, W[4], H)); add(card('MDB_B', C[4], yb, W[4], H)); add(card('MDB_C', C[4], yc, W[4], H));
  L('main', [[C[0] + W[0], ym], [C[1] - 8, ym]], [link('DEWA_SUPPLY', 'RMU_01')]); L('main', [[C[1] + W[1], ym], [C[2], ym]], [link('RMU_01', 'MV_TX_01')]); L('main', [[C[2] + W[2], ym], [C[3], ym]], [link('MV_TX_01', 'ATS')]); L('X', [[C[3] + W[3] / 2, ym + 143], [C[3] + W[3] / 2, ym + 28]], [link('Diesel_Gen', 'ATS')]);
  const o = C[3] + W[3]; L('A', viaX([o, ym - 14], 950, [C[4] - 8, ya]), [link('ATS', 'MDB_A')]); L('B', viaX([o, ym], 950, [C[4] - 8, yb]), [link('ATS', 'MDB_B')]); L('M', viaX([o, ym + 14], 938, [C[4] - 8, yc]), [link('ATS', 'MDB_C')]);
  L('A', [[C[4] + W[4], ya], [BA, ya]], [1, 2, 3, 4].map(n => link('MDB_A', 'UPS_A_0' + n)), { arrow: false }); L('B', [[C[4] + W[4], yb], [BB, yb]], [1, 2, 3, 4].map(n => link('MDB_B', 'UPS_B_0' + n)), { arrow: false }); L('M', [[C[4] + W[4], yc], [busC, yc]], Object.keys(src).map(s => link('MDB_C', s)), { arrow: false });
  return { id: 'sl-full', name: 'Single line diagram, every unit', nodes, lines, zones, view, live, lod: [.36, .8, 1.7], bounds: { x: 14, y: 14, w: 2950, h: y + 6 }, at: {} };
}
