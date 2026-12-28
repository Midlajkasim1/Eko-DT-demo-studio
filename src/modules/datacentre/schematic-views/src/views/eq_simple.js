/* Equipment schematic, simple: the same arrangement as the full sheet, one picture for every group of equal units. */
import { D, E, T, byType, link, pic, line, view, live, isRack, ratio } from './common.js';
import { picOf } from '../draw.js';
import { viaX } from '../geom.js';

const CX = 1290;
export function eqSimple() {
  const nodes = [], lines = [], zones = [], at = {}, add = n => (nodes.push(n), at[n.key] = n), L = (st, pts, links, o) => lines.push(line(st, pts, links, o));
  /* every link between two sets of units, taken from the data */
  const between = (A, B, kind = 'power') => { const b = new Set(B), r = []; for (const a of A) for (const l of D.out.get(a)) if (b.has(l.b) && l.kind === kind) r.push(l.i); if (!r.length) throw new Error('no link ' + A[0] + ' > ' + B[0]); return r; };
  const grp = (key, ids, cx, cy, w, o = {}) => { const n = ids.length, d = n > 1 ? Math.min(n, 3) - 1 : 0, k = o.dx ?? 13, u = add(pic(ids[0], cx, cy, w, { key, ids, name: o.name, count: n > 1 ? n : 0, stack: d ? Array.from({ length: d }, (_, i) => [(d - i) * k, -(d - i) * (o.dy ?? 10), .55 + .2 * i]) : null, lx: cx + w / 2 + d * k + 4, ly_: cy - w / ratio(picOf(ids[0])) / 2 - d * (o.dy ?? 10) + 2, tw: o.tw || 190, th: 70, ...o })); const e = d * (o.dy ?? 10); u.y -= e; u.h += e; u.w = Math.max(u.w, u.px + u.pw + d * k - u.x); return u; };
  const side = (t, s) => byType(t).filter(id => E(id).side === s), pick = (t, f) => byType(t).filter(f);
  /* ---- halls ---- */
  const racks = h => D.ids.filter(id => isRack(id) && E(id).hall === h).map(id => [id, E(id).pos - 1, E(id).rrow - 1]);
  const hall = (h, y, hh, o) => add({ key: 'DATA_HALL_0' + h, ids: ['DATA_HALL_0' + h, ...racks(h).map(r => r[0])], id: 'DATA_HALL_0' + h, t: 'HALL', kind: 'hall', ly: 'it', name: 'Data hall ' + h, x: CX - 200, y, w: 400, h: hh, racks: racks(h), ...o });
  hall(1, 84, 400, { cw: 11, chh: 20, gx: 16.6, gy: 25, ox: 30, oy: 96 }); hall(2, 532, 236, { cw: 11, chh: 44, gx: 16.6, gy: 54, ox: 30, oy: 100 });
  add({ key: 'RTH', ids: byType('RTH'), id: 'RTH_DH1_01', t: 'RTH', kind: 'dot', ly: 'monitor', name: 'Room sensors', x: CX - 112, y: 494, w: 224, h: 28 });
  /* ---- side A and side B ---- */
  const my = 226;
  for (const s of ['A', 'B']) {
    const d = s === 'A' ? -1 : 1, X = q => CX + d * q, flip = s === 'B', ups = side('UPS', s), udb = side('UDB', s), pdu = side('PDU', s), mdb = 'MDB_' + s, r1 = racks(1).map(r => r[0]), r2 = racks(2).map(r => r[0]);
    zones.push({ x: s === 'A' ? CX - 1056 : CX + 268, y: 62, w: 788, h: 318, cls: 'side ' + s.toLowerCase(), label: 'Side ' + s, sub: s === 'A' ? 'first feed of every rack' : 'second feed of every rack', lx: s === 'A' ? CX - 1036 : CX + 288, ly: 104 });
    grp('PDU_' + s, pdu, X(346), my, 80, { name: 'PDU, side ' + s, flip, tw: 150 }); grp('UDB_' + s, udb, X(528), my, 100, { name: 'UPS_DB, side ' + s, flip, tw: 176 }); grp('UPS_' + s, ups, X(722), my, 148, { name: 'UPS, side ' + s, flip }); add(pic(mdb, X(946), my, 186, { flip }));
    L(s, [[X(946), my], [X(816), my]], between([mdb], ups)); L(s, [[X(724), my], [X(590), my]], between(ups, udb)); L(s, [[X(528), my], [X(398), my]], between(udb, pdu)); L(s, [[X(346), my], [X(206), my]], between(pdu, r1), { net: 'pdu' + s }); L(s, [[X(346), my], [X(236), my], [X(236), 610], [X(206), 610]], between(pdu, r2), { net: 'pdu' + s });
    /* fan walls: five along each side of hall 1, one at each end of hall 2 */
    const f1 = pick('FCW', id => E(id).hall === 1 && (E(D.out.get(id).find(l => l.kind === 'air').b).pos <= 10) === (s === 'A')), f2 = pick('FCW', id => E(id).hall === 2 && (E(D.out.get(id).find(l => l.kind === 'air').b).pos <= 10) === (s === 'A'));
    grp('FCW1_' + s, f1, X(346), 452, 98, { name: s === 'A' ? 'FCW_01 to 05' : 'FCW_06 to 10', flip: flip, tw: 150, v2: false, th: 46 }); add(pic(f2[0], X(346), 672, 98, { flip, tw: 150, v2: false, th: 46 }));
    L('air', [[X(288), 440], [X(206), 440]], between(f1, r1, 'air'), { h: 26, arrow: false }); L('air', [[X(290), 684], [X(206), 684]], between(f2, r2, 'air'), { h: 26, arrow: false });
    for (const [f, y] of [[f1, 452], [f2, 672]]) { const g = between(['GLYCOL_LOOP'], f, 'glycol'); L('gs', [[X(452), 964], [X(452), y - 10], [X(400), y - 10]], g, { net: 'gs', as: 10 }); L('gr', [[X(400), y + 12], [X(474), y + 12], [X(474), 990]], g, { net: 'gr', arrow: false }); }
  }
  /* ---- utility and transfer ---- */
  const sx = 110, bus = 212, yc = 1004;
  zones.push({ frame: false, label: 'Utility', lx: 28, ly: 60, cls: 'side n' });
  add(pic('DEWA_SUPPLY', sx, 134, 78, { pic: 'UTILITY', tw: 150 })); add(pic('RMU_01', sx, 352, 92, { tw: 150 })); add(pic('MV_TX_01', sx, 572, 92, { tw: 150 })); add(pic('ATS', sx, 792, 66, { tw: 150 })); add(pic('Diesel_Gen', sx, 1060, 132, { tw: 150 }));
  L('main', [[sx, 262], [sx, 292]], [link('DEWA_SUPPLY', 'RMU_01')]); L('main', [[sx, 486], [sx, 514]], [link('RMU_01', 'MV_TX_01')]); L('main', [[sx, 704], [sx, 730]], [link('MV_TX_01', 'ATS')]); L('X', [[sx - 66, 1010], [sx - 66, 792], [sx - 36, 792]], [link('Diesel_Gen', 'ATS')]);
  L('A', [[sx, 774], [bus, 774], [bus, my], [CX - 1040, my]], [link('ATS', 'MDB_A')]); L('B', [[sx, 792], [bus + 20, 792], [bus + 20, 34], [CX + 946, 34], [CX + 946, my - 78]], [link('ATS', 'MDB_B')]); L('M', [[sx, 810], [bus, 810], [bus, yc], [CX - 1062, yc]], [link('ATS', 'MDB_C')]);
  /* ---- liquid cooling, chillers, room air handlers ---- */
  const hs = 964, hr = 990, ch = byType('CH');
  for (const n of [1, 2]) { const s = n === 1 ? -1 : 1, ids = pick('CDU', id => id[4] === String(n)), x = CX + (n === 1 ? -166 : 76), rk = D.ids.filter(id => T(id) === 'RACKA' && (E(id).pos <= 10) === (n === 1)), g = between(['GLYCOL_LOOP'], ids, 'glycol'); grp('CDU_' + n, ids, x, 862, 64, { name: `CDU_${n}_01, 02`, text: 'right', tw: 110, fm: 23 }); L('ls', [[x - 8, 806], [x - 8, 774]], between(ids, rk, 'liquid')); L('gs', [[x - 18, hs], [x - 18, 922]], g, { net: 'gs', as: 9 }); L('gr', [[x + 10, 922], [x + 10, hr]], g, { net: 'gr', arrow: false }); }
  grp('CH', ch, CX, 1080, 236, { name: 'CHILLER_01 to 06', dx: 20, dy: 10, tw: 240 }); const all = between(ch, ['GLYCOL_LOOP'], 'glycol');
  L('gs', [[CX - 70, 1036], [CX - 70, hs]], all, { net: 'gs', as: 10 }); L('gr', [[CX + 50, hr], [CX + 50, 1020]], all, { net: 'gr', as: 10 }); for (const s of [-1, 1]) { L('gs', [[CX, hs], [CX + s * 452, hs]], all, { net: 'gs', arrow: false }); L('gr', [[CX + s * 474, hr], [CX, hr]], all, { net: 'gr', arrow: false }); }
  const cr = byType('CRAH'), gcr = between(['GLYCOL_LOOP'], cr, 'glycol'), rtu = byType('RTU'), vav = byType('VAV'), mcc = byType('MCC'), db = byType('DB'), xr = CX + 610;
  grp('CRAH', cr, xr, 1086, 88, { name: 'CRAH', tw: 150 }); L('gs', [[CX + 452, hs], [xr - 20, hs], [xr - 20, 1024]], gcr, { net: 'gs', as: 10 }); L('gr', [[xr + 8, 1024], [xr + 8, hr], [CX + 474, hr]], gcr, { net: 'gr', arrow: false });
  /* ---- mechanical and house supply ---- */
  const sm = byType('SMDB'), xs = CX - 880, x3 = CX - 752, x4 = CX - 570, yy = [866, 962, 1052, 1142], uc = byType('UPSC'), ub = byType('UDBC'), fd = byType('FD').sort(), yl = 1236;
  zones.push({ frame: false, label: 'Mechanical supply', lx: 236, ly: 808, cls: 'side n' });
  add(pic('MDB_C', CX - 1000, yc, 116)); grp('SMDB', sm, xs, yc, 58, { name: 'SMDB', tw: 110, lx: xs + 50 }); L('M', [[CX - 1000, yc], [xs - 36, yc]], between(['MDB_C'], sm));
  const L3 = (key, ids, y, w, name) => { grp(key, ids, x3, y, w, { name, text: 'right', tw: 112, dx: 8, dy: 6, fm: 23 }); L('M', viaX([xs, yc], xs + 74, [x3 - w / 2 - 6, y]), between(sm, ids), { net: 'smdb', as: 8 }); };
  L3('UPSC', uc, yy[0], 34, 'UPS_CDU'); L3('MCC', mcc, yy[1], 54, 'MCC'); L3('DB', db, yy[2], 28, 'DB'); L3('HUPS', ['HUPS'], yy[3], 42, 'HUPS');
  grp('UDBC', ub, x4, yy[0], 34, { name: 'UPS_DB_CDU', tw: 136, dx: 8, dy: 6, v2: false, th: 44, fm: 21 }); L('M', [[x3, yy[0]], [x4 - 24, yy[0]]], between(uc, ub), { as: 8 }); for (const n of [1, 2]) { const x = CX + (n === 1 ? -166 : 76); L('M', [[x4, yy[0]], [CX - 330, yy[0]], [CX - 330, 938], [x + 26, 938], [x + 26, 922]], between(['UPS_DB_CDU_0' + n], pick('CDU', id => id[4] === String(n))), { net: 'udbc', as: 8, r: 10 }); }
  const xv = CX + 850, xt = CX + 742;
  return finish();
  function finish() {
    const ym = yl - 8; add; grp('RTU', rtu, CX + 806, 1086, 124, { name: 'RTU', tw: 150 }); grp('VAV', vav, CX + 1000, 1086, 92, { name: 'VAV', tw: 130, v2: false, dy: 8 }); L('air', [[CX + 880, 1086], [CX + 942, 1086]], between(rtu, vav, 'air'), { h: 20, arrow: false });
    L('M', [[x3, yy[1]], [CX - 420, yy[1]], [CX - 420, ym], [CX - 132, ym], [CX - 132, 1152]], between(mcc, ch), { net: 'mcc', as: 8 }); for (const [ids, x, y] of [[cr, xr - 84, 1152], [rtu, CX + 806 - 86, 1134]]) L('M', [[x3, yy[1]], [CX - 420, yy[1]], [CX - 420, ym], [x, ym], [x, y]], between(mcc, ids), { net: 'mcc', as: 8 });
    for (const s of ['A', 'B']) { const x = CX + (s === 'A' ? -1 : 1) * 496, w = CX + (s === 'A' ? -1 : 1) * 400; for (const [k, y] of [['FCW1_' + s, 452], [s === 'A' ? 'FCW_11' : 'FCW_12', 672]]) L('M', [[x3, yy[1]], [CX - 420, yy[1]], [CX - 420, ym], [x, ym], [x, y + 34], [w, y + 34]], between(mcc, at[k].ids), { net: 'mcc', as: 8 }); }
    L('M', [[x3, yy[2]], [CX - 442, yy[2]], [CX - 442, yl + 14], [CX + 896, yl + 14], [CX + 896, 1112], [CX + 944, 1112]], between(db, vav), { net: 'db', as: 8 }); grp('FD', fd, x4, yy[3], 54, { name: 'FD_1 to 5', fm: 23, tw: 110, v2: false, dx: 8, dy: 6, th: 44 }); L('M', [[x3, yy[3]], [x4 - 32, yy[3]]], between(['HUPS'], fd), { as: 8 });
    return { id: 'eq-simple', name: 'Equipment schematic, simple', nodes, lines, zones, view, live, lod: [0, .5, 9], bounds: { x: 10, y: 14, w: 2370, h: 1250 }, at };
  }
}
