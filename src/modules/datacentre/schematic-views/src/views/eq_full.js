/* Equipment schematic, every unit: one sheet with all 357 units drawn one by one.
   Side A on the left, side B on the right, the racks between them on their two feeds, cooling from below. */
import { D, E, T, byType, link, pic, line, view, live, isRack } from './common.js';
import { viaX } from '../geom.js';

export const CX = 2350, X0 = CX - 470, X1 = CX + 470, RP = 42, RW = 28, RH = 70, PAIR = 246, STEP = 250, Y1 = 134, Y2 = 1484;
export const rackX = pos => X0 + (pos - 1) * RP + (pos > 10 ? 100 : 0) + (RP - RW) / 2;
const pairTop = (hall, row) => (hall === 1 ? Y1 : Y2) + ((row - 1) >> 1) * STEP;
/* two or three busways run along each row, on the outside of the cold aisle */
const railY = (hall, row, tr) => { const y = pairTop(hall, row); return row % 2 ? y + [6, 14, 22][tr] : y + [224, 232, 240][tr]; };
const split = (hall, row) => hall === 2 || row === 3 || row === 8;                         // rows shared by two batches also carry a passing busway
const track = (hall, row, side, left) => !split(hall, row) ? (row % 2 ? (side === 'A' ? 0 : 2) : (side === 'A' ? 2 : 0)) : side === 'A' ? (left ? 1 : 2) : (left ? 0 : 1);

export function eqFull() {
  const nodes = [], lines = [], zones = [], at = {}, add = n => (nodes.push(n), at[n.key] = n), L = (st, pts, links, o) => lines.push(line(st, pts, links, o));
  const R = D.ids.filter(isRack), kids = (id, k = 'power') => D.out.get(id).filter(l => l.kind === k).map(l => l.b);
  /* ---- data halls ---- */
  for (const id of R) {
    const e = E(id), up = e.rrow % 2 === 1, top = pairTop(e.hall, e.rrow), left = e.pos <= 10, edge = up ? top + 30 : top + 216;
    add({ key: id, ids: [id], id, t: e.t, kind: 'rack', ly: 'it', x: rackX(e.pos), y: up ? edge : top + 146, w: RW, h: RH, up, ra: Math.abs(edge - railY(e.hall, e.rrow, track(e.hall, e.rrow, 'A', left))), rb: Math.abs(edge - railY(e.hall, e.rrow, track(e.hall, e.rrow, 'B', left))) });
  }
  zones.push({ x: CX - 536, y: 66, w: 1072, h: Y1 + 4 * STEP + PAIR + 12 - 66, label: 'Data hall 1', sub: '200 conventional racks, 10 rows', cls: 'hall', go: 'DATA_HALL_01' }, { x: CX - 536, y: Y2 - 68, w: 1072, h: PAIR + 80, label: 'Data hall 2', sub: '40 liquid-cooled AI racks, 2 rows', cls: 'hall', go: 'DATA_HALL_02' });
  for (const h of [1, 2]) for (let r = 1; r <= (h === 1 ? 10 : 2); r++) for (const x of [X0 - 30, X1 + 30]) zones.push({ frame: false, label: 'R' + r, lx: x, ly: pairTop(h, r) + (r % 2 ? 72 : 188), anchor: 'middle', cls: 'row' });
  /* ---- the two power chains: main board, UPS, UPS board, PDU, then the busways over the racks ---- */
  const TX = { A1_01: 814, A1_02: 836, A2_01: 814, A2_02: 836, A3_01: 858, A3_02: 880, A4_01: 814, A4_02: 814 }, my = 236 + 3.5 * 222;
  for (const side of ['A', 'B']) {
    const s = side === 'A' ? -1 : 1, X = d => CX + s * d, ids = t => byType(t).filter(id => E(id).side === side), py = {}, uy = {}, flip = side === 'B';
    zones.push({ x: side === 'A' ? CX - 1896 : CX + 920, y: 66, w: 976, h: 1888, cls: 'side ' + side.toLowerCase(), label: 'Side ' + side, sub: side === 'A' ? 'first feed of every rack' : 'second feed of every rack', lx: side === 'A' ? CX - 1870 : CX + 950 });
    ids('PDU').forEach((id, i) => {
      const y = py[id] = 236 + i * 222, rows = {}, tx = X(TX['A' + id.slice(5)]); kids(id).forEach(r => (rows[E(r).rrow] ||= []).push(r)); add(pic(id, X(962), y - 8, 76, { flip, tw: 150, th: 58, fm: 25 }));
      for (const r of Object.keys(rows)) {
        const q = rows[r].sort((a, c) => E(a).pos - E(c).pos), h = E(q[0]).hall, yy = railY(h, +r, track(h, +r, side, split(h, +r) ? E(q[0]).pos <= 10 : true)), end = side === 'A' ? rackX(E(q.at(-1)).pos) + RW * .26 + 6 : rackX(E(q[0]).pos) + RW * .74 - 6;
        L(side, [[X(962), y], [tx, y], [tx, yy], [end, yy]], q.map(c => link(id, c)), { net: 'pdu' + id, arrow: false, r: 12 });
      }
    });
    for (const id of ids('UDB')) { const k = kids(id), y = uy[id] = (py[k[0]] + py[k[1]]) / 2; add(pic(id, X(1180), y - 8, 106, { flip, tw: 196, fm: 27 })); k.forEach(p => L(side, viaX([X(1180), y], X(1072), [X(1006), py[p]]), [link(id, p)], { net: id })); }
    for (const id of ids('UPS')) { const b = kids(id)[0], y = uy[b]; add(pic(id, X(1440), y - 8, 200, { flip })); L(side, [[X(1440), y], [X(1238), y]], [link(id, b)]); L(side, viaX([X(1752), my], X(1590), [X(1546), y]), [link('MDB_' + side, id)], { net: 'mdb' + side }); }
    add(pic('MDB_' + side, X(1742), my - 8, 262, { flip }));
  }
  /* ---- utility, transformer, transfer switch, generator ---- */
  const sx = 150, bus = 408, yc = 2300, ym = 2256;
  add(pic('DEWA_SUPPLY', sx, 218, 130, { pic: 'UTILITY', text: 'right', tw: 170, fm: 25 })); add(pic('RMU_01', sx, 486, 136, { text: 'right', tw: 170 })); add(pic('MV_TX_01', sx, 738, 138, { text: 'right', tw: 170 })); add(pic('ATS', sx, my - 8, 100)); add(pic('Diesel_Gen', sx, 1330, 200));
  L('main', [[sx, 318], [sx, 404]], [link('DEWA_SUPPLY', 'RMU_01')]); L('main', [[sx, 486], [sx, 660]], [link('RMU_01', 'MV_TX_01')]); L('main', [[sx, 738], [sx, my - 104]], [link('MV_TX_01', 'ATS')]); L('X', [[sx - 92, 1290], [sx - 92, my + 20], [sx - 52, my + 20]], [link('Diesel_Gen', 'ATS')]);
  L('A', [[sx, my], [CX - 1876, my]], [link('ATS', 'MDB_A')]); L('B', [[sx, my - 22], [bus, my - 22], [bus, 32], [CX + 1742, 32], [CX + 1742, my - 110]], [link('ATS', 'MDB_B')]); L('M', [[sx, my + 22], [bus, my + 22], [bus, yc], [CX - 1886, yc]], [link('ATS', 'MDB_C')]);
  zones.push({ frame: false, label: 'Utility', lx: 40, ly: 100, cls: 'side n' });
  /* ---- fan walls and sensors; glycol and motor supply climb along both sides ---- */
  const gx = s => [CX + s * 742, CX + s * 760], mx = s => CX + s * 782, hs = 2002, hr = 2028;
  for (const id of byType('FCW')) {
    const racks = kids(id, 'air'), r0 = E(racks[0]), left = r0.pos <= 10, s = left ? -1 : 1, top = pairTop(r0.hall, r0.rrow), y = top + 104, x = CX + s * 630, xe = left ? X0 + 434 : X1 - 434, [xs, xr] = gx(s), g = link('GLYCOL_LOOP', id);
    add(pic(id, x, y, 118, { flip: !left, tw: 140, th: 36, v2: false })); L('air', [[x - s * 66, top + 123], [xe, top + 123]], racks.map(q => link(id, q)), { h: 32, arrow: false });
    L('gs', [[xs, hs], [xs, y - 9], [x + s * 60, y - 9]], [g], { net: 'gs', as: 10 }); L('gr', [[x + s * 60, y + 9], [xr, y + 9], [xr, hr]], [g], { net: 'gr', arrow: false, r: 12 }); L('M', [[1010, 2380], [1540, 2380], [1540, ym + 30], [mx(s), ym + 30], [mx(s), y + 32], [x + s * 60, y + 32]], [link('MCC_02', id)], { net: 'mcc2', as: 8 });
  }
  for (const id of byType('RTH')) { const e = E(D.links.filter(l => l.kind === 'monitor' && (l.a === id || l.b === id)).map(l => l.a === id ? l.b : l.a).find(isRack)), left = e.pos <= 10; add({ key: id, ids: [id], id, t: 'RTH', kind: 'dot', ly: 'monitor', x: left ? CX - 42 : CX + 42 - 76, y: pairTop(e.hall, e.rrow) + (left ? 97 : 125), w: 76, h: 24 }); }
  /* ---- liquid cooling: the CDUs stand below hall 2 and their loops rise through its centre aisle ---- */
  const yt = Y2 + 100, yb = Y2 + 146, cd = { CDU_1_02: -410, CDU_1_01: -160, CDU_2_01: 160, CDU_2_02: 410 }, yq = { 1: 1956, 2: 1974 };
  for (const [id, dx] of Object.entries(cd)) {
    const s = Math.sign(dx), x = CX + dx, y = 1848, racks = kids(id, 'liquid'), rr = r => racks.filter(q => E(q).rrow === r).map(q => link(id, q)), riser = CX + s * 26, xe = s < 0 ? X0 + 8 : X1 - 8, g = link('GLYCOL_LOOP', id), n = id[4];
    add(pic(id, x, y, 88, { text: 'right', tw: 128 }));
    if (E(id).duty === 'duty') for (const [r, ya] of [[1, yt + 5], [2, yb - 5]]) L('ls', [[x - 14, 1780], [x - 14, 1754], [riser, 1754], [riser, ya], [xe, ya]], rr(r), { net: 'ls' + id, arrow: false, r: 8 });
    else L('ld', [[x - 14, 1780], [x - 14, 1754], [CX + s * 160 - 14, 1754]], racks.map(q => link(id, q)), { arrow: false });
    L('gs', [[x - 24, hs], [x - 24, 1928]], [g], { net: 'gs', as: 10 }); L('gr', [[x + 2, 1928], [x + 2, hr]], [g], { net: 'gr', arrow: false }); L('M', [[1262, 2044 + (n - 1) * 84], [1540 + (2 - n) * 20, 2044 + (n - 1) * 84], [1540 + (2 - n) * 20, yq[n]], [x + 30, yq[n]], [x + 30, 1928]], [link('UPS_DB_CDU_0' + n, id)], { net: 'udbc' + n, as: 8, r: 10 });
  }
  L('pair', [[CX - 366, 1896], [CX - 204, 1896]], [link('CDU_1_01', 'CDU_1_02', 'standby')], { arrow: false }); L('pair', [[CX + 204, 1896], [CX + 366, 1896]], [link('CDU_2_01', 'CDU_2_02', 'standby')], { arrow: false });
  /* ---- chillers on the roof, the glycol headers, room air handlers ---- */
  const ch = byType('CH'), xh = i => CX - 600 + i * 240, crx = i => CX + 900 + i * 172, all = ch.map(c => link(c, 'GLYCOL_LOOP'));
  ch.forEach((id, i) => {
    const x = xh(i), g = [link(id, 'GLYCOL_LOOP')]; add(pic(id, x, 2116, 206, { tw: 190, th: 58 })); L('gr', [[x + 60, hr], [x + 60, 2070]], g, { net: 'gr', as: 10 }); L('gs', [[x - 60, 2070], [x - 60, hs]], g, { net: 'gs', as: 10 }); L('M', [[1010, 2212], [1250, 2212], [1250, ym], [x - 96, ym], [x - 96, 2162]], [link('MCC_01', id)], { net: 'mcc1', as: 8 });
    if (i < 5) L('pair', [[x + 96, 2162], [x + 96, 2236], [xh(5) + 96, 2236], [xh(5) + 96, 2162]], [link(id, 'CHILLER_06', 'standby')], { arrow: false, net: 'chs', r: 6 });
  });
  byType('CRAH').forEach((id, i) => { const x = crx(i), g = link('GLYCOL_LOOP', id); add(pic(id, x, 2122, 92, { tw: 140, th: 58, fm: 26 })); L('gs', [[CX + 742, hs], [x - 22, hs], [x - 22, 2064]], [g], { net: 'gs', as: 10 }); L('gr', [[x + 6, 2064], [x + 6, hr], [CX + 760, hr]], [g], { net: 'gr', arrow: false }); L('M', [[1010, 2380], [1540, 2380], [1540, ym + 30], [x - 86, ym + 30], [x - 86, 2132], [x - 48, 2132]], [link('MCC_02', id)], { net: 'mcc2', as: 8, r: 10 }); });
  L('gs', [[CX, hs], [CX - 742, hs]], all, { net: 'gs', arrow: false }); L('gs', [[CX, hs], [CX + 742, hs]], all, { net: 'gs', arrow: false }); L('gr', [[CX - 760, hr], [CX, hr]], all, { net: 'gr', arrow: false }); L('gr', [[CX + 760, hr], [CX, hr]], all, { net: 'gr', arrow: false });
  /* ---- mechanical and house supply ---- */
  const r = i => 2044 + i * 84, bx = 700, X2 = 782, X3 = 1010, X4 = 1262;
  add(pic('MDB_C', CX - 1770, yc, 226));
  const tree = { SMDB_04: { UPS_CDU_01: 0, UPS_CDU_02: 1 }, SMDB_01: { MCC_01: 2, DB_01: 3 }, SMDB_02: { MCC_02: 4, DB_02: 5 }, SMDB_03: { HUPS: 6 } };
  for (const [sm, ch3] of Object.entries(tree)) {
    const ys = Object.values(ch3).map(r), y = ys.reduce((a, b) => a + b, 0) / ys.length; add(pic(sm, X2, y, 56, { text: 'right', tw: 122 })); L('M', viaX([CX - 1770, yc], bx, [X2 - 32, y]), [link('MDB_C', sm)], { net: 'mdbC', as: 8 });
    for (const [id, i] of Object.entries(ch3)) { add(pic(id, X3, r(i), { MCC: 62, DB: 32, HUPS: 48, UPSC: 38 }[T(id)], { text: 'right', tw: 164 })); L('M', viaX([X2, y], 962, [X3 - 34, r(i)]), [link(sm, id)], { net: sm, as: 8 }); }
  }
  for (const n of [1, 2]) { add(pic('UPS_DB_CDU_0' + n, X4, r(n - 1), 38, { text: 'right', tw: 196 })); L('M', [[X3, r(n - 1)], [X4 - 24, r(n - 1)]], [link('UPS_CDU_0' + n, 'UPS_DB_CDU_0' + n)], { as: 8 }); }
  /* ---- offices: rooftop units, their VAV boxes, fire dampers, lighting and house services ---- */
  const ya = r(5), yv = ya + 128; let x = 2360; const ctx = (id, cx, cy, t) => add({ key: id, ids: [id], id, t, kind: 'sld', ly: 'electrical', cls: 'ctx', w3: 1, name: { LIGHTING_ROOF: 'Roof lighting', LIGHTING_GF: 'Ground floor lighting', HOUSE_SERVICES: 'CCTV, access, BMS, NOC' }[id], x: cx, y: cy - 24, w: id === 'HOUSE_SERVICES' ? 326 : 300, h: 48, ss: 26 });
  ctx('LIGHTING_ROOF', 1210, r(3), 'LIGHTING'); L('M', [[X3, r(3)], [1204, r(3)]], [link('DB_01', 'LIGHTING_ROOF')], { as: 8 }); ctx('LIGHTING_GF', 1700, ya - 62, 'LIGHTING'); L('M', [[X3, ya], [1860, ya], [1860, ya - 38]], [link('DB_02', 'LIGHTING_GF')], { net: 'db2', as: 8 });
  for (const id of byType('RTU')) {
    const v = kids(id, 'air'), cols = Math.ceil(v.length / 2), x0 = x + 80, xe = x + 170 + cols * 152; add(pic(id, x0, ya - 14, 150, { tw: 160 })); L('air', [[x0 + 76, ya - 10], [xe - 20, ya - 10]], v.map(q => link(id, q)), { h: 18, arrow: false }); L('M', [[1010, 2212], [1250, 2212], [1250, ym], [x0, ym], [x0, ya - 72]], [link('MCC_01', id)], { net: 'mcc1', as: 8 });
    v.forEach((q, i) => { const vx = x + 246 + (i >> 1) * 152, up = i % 2 === 0; add(pic(q, vx, up ? ya - 86 : ya + 40, 82, { tw: 140, th: 32, v2: false, fm: 20 })); L('M', [[X3, ya], [2262, ya], [2262, yv], [vx - 74, yv], [vx - 74, up ? ya - 86 : ya + 40], [vx - 42, up ? ya - 86 : ya + 40]], [link('DB_02', q)], { net: 'db2', as: 6, r: 6 }); }); x = xe + 46;
  }
  const yf = r(6) - 54;
  byType('FD').sort().forEach((id, i) => { const fx = 1330 + i * 112; add(pic(id, fx, r(6) - 6, 70, { tw: 96, th: 34, v2: false })); L('M', [[X3, r(6)], [1262, r(6)], [1262, yf], [fx, yf], [fx, r(6) - 34]], [link('HUPS', id)], { net: 'hups', as: 6, r: 6 }); });
  ctx('HOUSE_SERVICES', 1880, r(6), 'SERVICES'); L('M', [[X3, r(6)], [1262, r(6)], [1262, yf], [1850, yf], [1850, r(6)], [1874, r(6)]], [link('HUPS', 'HOUSE_SERVICES')], { net: 'hups', as: 8, r: 6 });
  zones.push({ frame: false, label: 'Mechanical and house supply', lx: 440, ly: 1998, cls: 'side n' });
  /* group names, shown when the whole site is on a small screen and the names of single units would be too small to read */
  const caps = [], cap = (key, t, o = {}) => { const n = at[key], right = n.text === 'right'; caps.push({ t, x: (right ? n.px + n.pw + 12 : n.cx) + (o.dx || 0), y: right ? n.cy : n.py + n.ph + 4, dy: right ? (o.under ? .9 : -.3) : 1, mid: !right, m: o.m || 46 }); };
  for (const s of ['A', 'B']) { cap(`PDU_${s}4_02`, 'PDU'); cap(`UPS_DB_${s}_04`, 'UPS_DB'); cap(`UPS_${s}_04`, 'UPS'); } for (const k of ['MDB_A', 'MDB_B', 'MDB_C', 'ATS', 'Diesel_Gen']) cap(k, k); for (const k of ['FCW_05', 'FCW_10', 'FCW_11', 'FCW_12']) cap(k, 'FCW');
  cap('CDU_1_02', 'CDU'); cap('CDU_2_01', 'CDU'); cap('CHILLER_03', 'Chillers', { m: 41 }); cap(byType('CRAH')[2], 'CRAH', { dx: 22 }); for (const id of byType('RTU')) { cap(id, 'RTU'); cap(kids(id, 'air')[1], 'VAV'); } cap('FD_3', 'FD'); for (const k of Object.keys(tree)) cap(k, 'SMDB', { m: 40 });
  cap('UPS_CDU_02', 'UPS_CDU', { under: 1, m: 32 }); cap('UPS_DB_CDU_02', 'UPS_DB_CDU', { under: 1, m: 34 }); for (const k of ['MCC_01', 'MCC_02']) cap(k, 'MCC'); for (const k of ['DB_01', 'DB_02']) cap(k, 'DB'); cap('HUPS', 'HUPS');
  return { id: 'eq-full', name: 'Equipment schematic, every unit', caps, nodes, lines, zones, view, live, lod: [.45, .85, 1.7], bounds: { x: 20, y: 4, w: 4280, h: 2640 }, at };
}
