/* Single line diagram, simple: the same reading order as the full sheet, equal units drawn once with their number. */
import { D, E, T, byType, link, card, line, view, live, isRack } from './common.js';
import { viaX } from '../geom.js';

export function sldSimple() {
  const nodes = [], lines = [], zones = [], add = n => (nodes.push(n), n), L = (st, pts, links, o) => lines.push(line(st, pts, links, o));
  const between = (A, B, kind = 'power') => { const b = new Set(B), r = []; for (const a of A) for (const l of D.out.get(a)) if (b.has(l.b) && l.kind === kind) r.push(l.i); if (!r.length) throw new Error('no link ' + A[0] + ' > ' + B[0]); return r; };
  const C = [22, 236, 446, 660, 902, 1150, 1392, 1644, 1912], W = [184, 176, 190, 184, 184, 196, 214, 206, 286], H = 58, HT = 74, side = (t, s) => byType(t).filter(id => E(id).side === s), hall = h => D.ids.filter(id => isRack(id) && E(id).hall === h);
  const grp = (key, ids, x, y, w, h, name, o = {}) => add(card(ids[0], x, y, w, h, { key, ids, name, count: ids.length > 1 ? ids.length : 0, brk: 0, ...o }));
  ['Utility', 'Medium voltage', 'Transformer', 'Transfer', 'Main boards', 'UPS, sub-mains', 'Distribution', 'PDUs', 'Racks and loads'].forEach((t, i) => zones.push({ frame: false, label: t, lx: C[i], ly: 46, cls: 'col' }));
  /* ---- IT ---- */
  zones.push({ x: 1118, y: 66, w: 1184, h: 318, cls: 'band', rx: 6 });
  const Y = { A: 128, B: 262 }, xa = 1868, xb = 1884, hy = { 1: 128, 2: 262 };
  for (const s of ['A', 'B']) {
    const y = Y[s], u = side('UPS', s), b = side('UDB', s), p = side('PDU', s), c = s.toLowerCase(), x = s === 'A' ? xa : xb;
    grp('UPS_' + s, u, C[5], y, W[5], HT, 'UPS_' + s, { cls: c, v3: 1 }); grp('UDB_' + s, b, C[6], y, W[6], HT, 'UPS_DB_' + s, { cls: c, brk: 1, v3: 1, ss: 28 }); grp('PDU_' + s, p, C[7], y, W[7], HT, 'PDU_' + s, { cls: c, brk: 1, v3: 1 });
    L(s, [[C[4] + W[4], y], [C[5], y]], between(['MDB_' + s], u), { as: 9 }); L(s, [[C[5] + W[5], y], [C[6] - 8, y]], between(u, b), { as: 9 }); L(s, [[C[6] + W[6], y], [C[7] - 8, y]], between(b, p), { as: 9 });
    const all = between(p, hall(1).concat(hall(2))); L(s, [[C[7] + W[7], y], [x, y]], all, { arrow: false }); L('bus', [[x, 92], [x, 298]], all, { cls: 'b' + c, arrow: false });
    for (const h of [1, 2]) L(s, [[x, hy[h] + (s === 'A' ? -12 : 12)], [C[8], hy[h] + (s === 'A' ? -12 : 12)]], between(p, hall(h)), { as: 8 });
  }
  for (const h of [1, 2]) add(card('DATA_HALL_0' + h, C[8], hy[h], W[8], HT, { v3: 1, ids: ['DATA_HALL_0' + h, ...hall(h)], name: 'Data hall ' + h, ly: 'it' }));
  grp('RTH', byType('RTH'), C[8], 344, W[8], 48, 'Room sensors', { ss: 26, brk: 0 });
  /* ---- mechanical, house and pump supply ---- */
  const rows = [['MCC_01', 'CH', byType('CH'), 'CHILLER', 1], ['MCC_01', 'RTU', byType('RTU'), 'RTU', 0], ['DB_01', 'LIGHTING_ROOF', ['LIGHTING_ROOF'], 'Roof lighting', 0], ['DB_02', 'VAV', byType('VAV'), 'VAV', 0], ['DB_02', 'LIGHTING_GF', ['LIGHTING_GF'], 'Ground floor lighting', 0], ['MCC_02', 'FCW', byType('FCW'), 'FCW', 1], ['MCC_02', 'CRAH', byType('CRAH'), 'CRAH', 1], ['HUPS', 'FD', byType('FD').sort(), 'FD', 0], ['HUPS', 'HOUSE_SERVICES', ['HOUSE_SERVICES'], 'CCTV, access, BMS', 0], ['UDBC', 'CDU', byType('CDU'), 'CDU', 1]];
  const y0 = 454, P = 60, yr = {}, GX = 2248, gl = []; rows.forEach((r, i) => { const y = r[5] = y0 + i * P; (yr[r[0]] ||= []).push(y); grp(r[1], r[2], C[8], y, W[8], 48, r[3], E(r[2][0]).ctx ? { cls: 'ctx', ss: 26 } : { ss: 28 }); });
  zones.push({ x: 1118, y: 412, w: 1184, h: rows.length * P + 20, cls: 'band', rx: 6 });
  const mid = a => (a[0] + a.at(-1)) / 2, dy = Object.fromEntries(Object.entries(yr).map(([k, v]) => [k, mid(v)])), uc = byType('UPSC'), ub = byType('UDBC'), WU = 240, src = { SMDB_01: ['MCC_01', 'DB_01'], SMDB_02: ['DB_02', 'MCC_02'], SMDB_03: ['HUPS'], SMDB_04: ['UPSC'] }, sy = {}, busC = 1130; dy.UPSC = dy.UDBC;
  for (const [s, ds] of Object.entries(src)) {
    sy[s] = mid(ds.map(d => dy[d])); add(card(s, C[5], sy[s], W[5], 50)); L('M', [[busC, sy[s]], [C[5] - 8, sy[s]]], [link('MDB_C', s)], { as: 9 });
    for (const d of ds) { const u = d === 'UPSC'; if (u) grp('UPSC', uc, C[6], dy[d], W[6], 50, 'UPS_CDU', { ss: 28 }); else add(card(d, C[6], dy[d], W[6], 50)); L('M', viaX([C[5] + W[5], sy[s]], 1370, [C[6] - (u || d === 'HUPS' ? 0 : 8), dy[d]]), u ? between([s], uc) : [link(s, d)], { net: s, as: 9, r: 9 }); }
  }
  grp('UDBC', ub, C[7], dy.UDBC, WU, 50, 'UPS_DB_CDU', { brk: 1, ss: 26 }); L('M', [[C[6] + W[6], dy.UDBC], [C[7] - 8, dy.UDBC]], between(uc, ub), { as: 9 });
  L('bus', [[busC, sy.SMDB_01 - 22], [busC, sy.SMDB_04 + 22]], Object.keys(src).map(s => link('MDB_C', s)), { arrow: false });
  for (const r of rows) { const pump = r[0] === 'UDBC', a = pump ? C[7] + WU : C[6] + W[6], lk = between(pump ? ub : [r[0]], r[2]); L('M', pump ? [[a, r[5]], [C[8], r[5]]] : viaX([a, dy[r[0]]], 1632, [C[8], r[5]]), lk, { net: 'f' + r[0], as: 9, r: 9 }); if (r[4]) { const ch = r[1] === 'CH', g = ch ? between(r[2], ['GLYCOL_LOOP'], 'glycol') : between(['GLYCOL_LOOP'], r[2], 'glycol'), q = [[C[8] + W[8], r[5]], [GX, r[5]]]; gl.push(r[5]); L('gl', ch ? q : q.reverse(), g, { as: 10 }); } }
  L('gs', [[GX, gl[0]], [GX, gl.at(-1)]], between(byType('CH'), ['GLYCOL_LOOP'], 'glycol'), { arrow: false }); L('ai', [[C[8] + W[8], rows[1][5]], [C[8] + W[8] + 24, rows[1][5]], [C[8] + W[8] + 24, rows[3][5]], [C[8] + W[8], rows[3][5]]], between(byType('RTU'), byType('VAV'), 'air'), { as: 9, r: 9 });
  /* ---- air and coolant up to the halls ---- */
  const f = byType('FCW'); L('ai', [[C[8] + W[8], rows[5][5] - 14], [GX + 30, rows[5][5] - 14], [GX + 30, hy[1]], [C[8] + W[8], hy[1]]], between(f, hall(1), 'air'), { net: 'air', as: 10, r: 10 }); L('ai', [[C[8] + W[8], rows[5][5] - 14], [GX + 30, rows[5][5] - 14], [GX + 30, hy[2] - 12], [C[8] + W[8], hy[2] - 12]], between(f, hall(2), 'air'), { net: 'air', as: 10, r: 10 }); L('tl', [[C[8] + W[8], rows[9][5] + 14], [GX + 50, rows[9][5] + 14], [GX + 50, hy[2] + 12], [C[8] + W[8], hy[2] + 12]], between(byType('CDU'), hall(2), 'liquid'), { as: 11, r: 10 });
  /* ---- from the utility to the main boards ---- */
  const ym = 195, yc = mid([sy.SMDB_01, sy.SMDB_04]), o = C[3] + W[3];
  add(card('DEWA_SUPPLY', C[0], ym, W[0], H, { ss: 26, fm: 18 })); add(card('RMU_01', C[1], ym, W[1], H, { v2: false })); add(card('MV_TX_01', C[2], ym, W[2], H, { v2: false })); add(card('ATS', C[3], ym, W[3], H, { v2: false })); add(card('Diesel_Gen', C[3], ym + 160, W[3], H, { v2: false })); add(card('MDB_A', C[4], Y.A, W[4], HT, { v3: 1 })); add(card('MDB_B', C[4], Y.B, W[4], HT, { v3: 1 })); add(card('MDB_C', C[4], yc, W[4], H));
  L('main', [[C[0] + W[0], ym], [C[1] - 8, ym]], [link('DEWA_SUPPLY', 'RMU_01')]); L('main', [[C[1] + W[1], ym], [C[2], ym]], [link('RMU_01', 'MV_TX_01')]); L('main', [[C[2] + W[2], ym], [C[3], ym]], [link('MV_TX_01', 'ATS')]); L('X', [[C[3] + 92, ym + 131], [C[3] + 92, ym + 30]], [link('Diesel_Gen', 'ATS')]);
  L('A', viaX([o, ym - 14], 872, [C[4] - 8, Y.A]), [link('ATS', 'MDB_A')]); L('B', viaX([o, ym], 872, [C[4] - 8, Y.B]), [link('ATS', 'MDB_B')]); L('M', viaX([o, ym + 14], 860, [C[4] - 8, yc]), [link('ATS', 'MDB_C')]); L('M', [[C[4] + W[4], yc], [busC, yc]], Object.keys(src).map(s => link('MDB_C', s)), { arrow: false });
  return { id: 'sl-simple', name: 'Single line diagram, simple', nodes, lines, zones, view, live, lod: [0, 0, 9], bounds: { x: 14, y: 14, w: 2302, h: y0 + rows.length * P + 10 }, at: {} };
}
