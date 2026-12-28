/* Steady-state solver: given what is out of service and the time of day, who has power, how the
   load splits over the A and B feeds, and how the cooling plant answers. Pure functions, no clock.
   Design basis: the final design summary in the asset workbook (21 Dec). */
import { D, E, T, fed, byType, isRack } from './data.js';
import { network, supply, facts } from './faults.js';

export const RATE = { UPS: 1500, PDU: 750, CH: 1440, FCW: 500, CDU: 1000, CRAH: 100, UPSC: 30, HUPS: 1000 };
export const BANDS = { night: { name: 'Night', oat: 10, cop: 5, it: 5000 / 5300 }, day: { name: 'Design day', oat: 17, cop: 4.5, it: 1 }, peak: { name: 'Peak afternoon', oat: 25, cop: 4, it: 5600 / 5300 } };
const EFF = .96, UPSISH = { UPS: 1, UPSC: 1, HUPS: 1 };
const RTU_P = { RTU_108: 45, RTU_139: 53, RTU_156: 35, RTU_192: 7 };        // cooling capacity, used to share the RTU design power

let R = null;
function prep() {                                                            // fixed per-rack spread, zero-sum inside a batch
  R = {}; const groups = {};
  const h = s => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return ((x >>> 0) % 10007) / 10007 - .5; };
  for (const id of D.ids) if (isRack(id)) { const e = E(id); (groups[e.batch] ||= []).push(id); R[id] = { v: h(id) * .16, s: h(id + 'ab') * .05, ph: h(id + 't') * 6.283, ...Object.fromEntries(D.in.get(id).filter(l => l.kind === 'power').map(l => [l.sub, l.i])) }; }
  for (const g of Object.values(groups)) for (const k of ['v', 's']) { const m = g.reduce((a, id) => a + R[id][k], 0) / g.length; g.forEach(id => R[id][k] -= m); }
}

/* ctl: { out:Set, band:'day', t:seconds (small live variation) or null, genReady, battery, chillersOff }
   or { facts }: what faults.js has read from the points, with the units that are out and what still has power */
export function solve(ctl = {}) {
  if (!R) prep();
  const net = network(), f = ctl.facts, out = f ? new Set(net.ids.filter((id, i) => f.own(i) && !f.input[i])) : ctl.out || new Set(), band = BANDS[ctl.band || 'day'], dz = D.design, S = {}, ok = id => !out.has(id);
  const set = (id, o) => (S[id] = Object.assign(S[id] || { p: 0 }, o));
  /* ---- 1. who has power: the same calculation that the drawings use for faults (faults.js) ---- */
  const live = {}, bat = new Set(), cut = new Uint8Array(net.ids.length), gap = new Set(net.gaps); for (const id of out) if (net.at.has(id)) cut[net.at.get(id)] = 2;
  const P = f ? f.P : supply({ cut, battery: ctl.battery === false ? new Uint8Array(cut.length) : null, gen: ctl.genReady !== false }), has = id => live[id], genOn = P.started.size > 0;
  net.ids.forEach((id, i) => { live[id] = P.out[i] > 0 && (!net.open[i] || net.type[i] === 'UTILITY' || gap.has(id)); if (P.onBattery(i)) bat.add(id); }); const srcA = live.MV_TX_01;
  /* ---- 2. racks ---- */
  let itKW = 0, one = 0, none = 0;
  const share = {};                                                          // PDU -> kW
  for (const id of D.ids) {
    if (!isRack(id)) continue;
    const e = E(id), base = (e.t === 'RACKA' ? dz.aiKW : dz.convKW) * band.it, w = ctl.t == null ? 0 : .012 * Math.sin(ctl.t / 41 + R[id].ph);
    const fa = e.refs.find(r => r[0] === 'pduARef')[1], fb = e.refs.find(r => r[0] === 'pduBRef')[1], a = has(fa) && !f?.feed.has(R[id].A), b = has(fb) && !f?.feed.has(R[id].B), up = ok(id) && (a || b), p = up ? base * (1 + R[id].v + w) : 0;
    const pa = !up ? 0 : a && b ? p * (.5 + R[id].s) : a ? p : 0, pb = up ? p - pa : 0;
    share[fa] = (share[fa] || 0) + pa; share[fb] = (share[fb] || 0) + pb; itKW += p;
    if (!up) none++; else if (!(a && b)) one++;
    set(id, { p, pa, pb, fa: a, fb: b, on: up });
  }
  /* ---- 3. cooling ---- */
  const on = id => ok(id) && has(id), heat1 = byType('RACKC').reduce((s, id) => s + S[id].p, 0), heat2 = byType('RACKA').reduce((s, id) => s + S[id].p, 0);
  const conv = byType('FCW').filter(id => E(id).hall === 1), aif = byType('FCW').filter(id => E(id).hall === 2);
  const room = heat1 ? dz.roomHeat : 0, room2 = heat2 ? dz.coolAIF - dz.aiIT * dz.airShare : 0;
  const need1 = heat1 + room, need2 = heat2 * dz.airShare + room2;
  const duty = byType('CH').filter(id => E(id).duty === 'duty'), spare = byType('CH').filter(id => E(id).duty === 'standby');
  const dutyOn = duty.filter(on), chOn = ctl.chillersOff ? [] : dutyOn.concat(dutyOn.length < duty.length ? spare.filter(on).slice(0, duty.length - dutyOn.length) : []);
  const plant = chOn.length > 0; let q1 = 0, q2 = 0, qC = 0, qR = 0;
  const wall = (list, need) => {
    const up = list.filter(on); let q = 0;
    for (const id of list) { const run = up.includes(id), k = run && plant ? Math.min(RATE.FCW, need / up.length) : 0; q += k; set(id, { on: run, q: k, load: k / RATE.FCW, p: run ? (k || need / Math.max(1, up.length)) / 309 * 15 * (list === aif ? 215 / 209 * .5 * 1.44 : 1) : 0 }); }
    return q;
  };
  q1 = wall(conv, need1); q2 = wall(aif, need2);
  if (S[aif[0]].on || S[aif[1]].on) { const u = aif.filter(id => S[id].on); u.forEach(id => S[id].p = dz.aiFan / u.length); }   // one duty fan wall = 15 kW, shared when both run
  const pair = {};
  for (const id of byType('CDU')) (pair[id.slice(0, 5)] ||= []).push(id);
  for (const list of Object.values(pair)) {
    const d = list.find(id => E(id).duty === 'duty'), s = list.find(id => E(id).duty === 'standby'), act = on(d) ? d : on(s) ? s : null;
    const racks = D.out.get(d).filter(l => l.kind === 'liquid').map(l => l.b), need = racks.reduce((k, r) => k + S[r].p, 0) * dz.liquid;
    for (const id of list) { const run = id === act, k = run && plant ? Math.min(RATE.CDU, need) : 0; qC += k; set(id, { on: run, avail: on(id), q: k, load: k / RATE.CDU, p: run ? dz.cduPumps / 2 : 0, serving: run ? racks.length : 0 }); }
    for (const r of racks) Object.assign(S[r], { liquid: act && plant ? act : null, ql: act && plant ? S[r].p * dz.liquid : 0 });
  }
  for (const room of [1, 2, 3]) {
    const d = `CRAH_${room}_01`, s = `CRAH_${room}_02`, act = on(d) ? d : on(s) ? s : null;
    for (const id of [d, s]) { const run = id === act, k = run && plant ? dz.coolCRAH / 3 : 0; qR += k; set(id, { on: run, avail: on(id), q: k, load: k / RATE.CRAH, p: run ? dz.crahFans / 3 : 0 }); }
  }
  const demand = q1 + q2 + qC + qR, each = plant ? demand / chOn.length : 0; let qCh = 0;
  for (const id of byType('CH')) { const run = chOn.includes(id), k = run ? Math.min(RATE.CH, each) : 0; qCh += k; set(id, { on: run, avail: on(id), q: k, load: k / RATE.CH, p: k / band.cop, cop: band.cop }); }
  for (const id of D.ids) if (S[id] && isRack(id)) { const f = E(id).refs.find(r => r[0] === 'fcwRef')[1], u = E(id).t === 'RACKC' ? conv : aif; S[id].air = plant && S[f].on ? f : plant && u.some(x => S[x].on) ? 'hall' : null; }
  /* ---- 4. small loads ---- */
  const rs = Object.values(RTU_P).reduce((a, b) => a + b, 0);
  for (const id of byType('RTU')) { const run = on(id); set(id, { on: run, p: run ? dz.rtus * RTU_P[id] / rs : 0, q: run ? dz.rtus * RTU_P[id] / rs * 2.4 : 0, load: run ? dz.rtus * 2.4 / rs : 0 }); }
  for (const id of byType('VAV')) { const r = E(id).refs.find(x => x[0] === 'rtuRef')[1], run = on(id) && S[r].on; set(id, { on: run, p: run ? .1 : 0 }); }
  for (const id of byType('FD')) set(id, { on: on(id), p: 0, closed: !!(ctl.fire && ctl.fire.has(id)) });
  for (const id of byType('RTH')) set(id, { on: ok(id), p: 0 });
  set('LIGHTING_ROOF', { on: has('LIGHTING_ROOF'), p: has('LIGHTING_ROOF') ? 9 : 0 }); set('LIGHTING_GF', { on: has('LIGHTING_GF'), p: has('LIGHTING_GF') ? 16 : 0 });
  set('HOUSE_SERVICES', { on: has('HOUSE_SERVICES'), p: has('HOUSE_SERVICES') ? dz.other : 0 });
  /* ---- 5. loads roll up to the source ---- */
  const done = {};
  const pin = id => {                                                         // power a unit draws from its feeder
    if (id in done) return done[id]; done[id] = 0;                               // a ring of boards ends here
    const t = T(id), s = S[id] || set(id, {}); let p;
    if (!live[id]) { s.on = s.on || false; if (!isRack(id)) s.p = 0; return done[id] = 0; }
    const own = ['CH', 'FCW', 'CDU', 'CRAH', 'RTU', 'VAV', 'FD', 'RTH', 'GEN'].includes(t);
    if (t === 'PDU') p = share[id] || 0;
    else if (['CH', 'FCW', 'CDU', 'CRAH', 'RTU', 'VAV', 'FD', 'LIGHTING', 'SERVICES'].includes(t)) p = s.p;
    else p = fed(id).reduce((k, l) => k + (t === 'ATS' || T(l.b) !== 'ATS' ? pin(l.b) : (l.kind === 'backup') === genOn ? pin(l.b) : 0), 0);
    if (UPSISH[t]) { s.pout = p; s.bat = bat.has(id); p = s.bat ? 0 : p / EFF; s.load = s.pout / RATE[t]; }
    if (t === 'PDU') s.load = p / RATE.PDU;
    if (t === 'TX') p *= 1 + dz.txLoss / (dz.facility - dz.txLoss);
    Object.assign(s, own ? { p } : { p, on: true }); return done[id] = p;
  };
  for (const id of D.eq.keys()) if (!isRack(id)) pin(id);
  S.ATS.src = !live.ATS ? null : srcA ? 'A' : 'B'; S.Diesel_Gen.on = genOn; if (!genOn) S.Diesel_Gen.p = 0;
  /* ---- 6. state words ---- */
  const over = [], alarms = [];
  for (const id of D.ids) {
    const t = T(id), s = S[id] || set(id, {}); let k = 'run', w = 'Running';
    if (out.has(id)) { k = 'out'; w = 'Out of service'; }
    else if (t === 'HALL') { k = 'run'; w = ''; }
    else if (isRack(id)) {
      if (!s.on) { k = 'off'; w = 'No power'; }
      else if (s.fa && s.fb) { k = 'run'; w = 'On both feeds'; } else { k = 'one'; w = `On feed ${s.fa ? 'A' : 'B'} only`; }
      if (s.on && t === 'RACKA' && !s.liquid) { k = 'hot'; w += ', no liquid cooling'; } else if (s.on && !s.air) { k = 'hot'; w += ', no cold air'; }
    }
    else if (t === 'GEN') { k = genOn ? 'run' : 'standby'; w = genOn ? 'Running' : 'Ready, automatic'; }
    else if (t === 'ATS') { k = s.src ? (s.src === 'A' ? 'run' : 'alt') : 'off'; w = s.src ? (s.src === 'A' ? 'On source A, utility' : 'On source B, generator') : 'No source'; }
    else if (t === 'RTH') w = 'Measuring';
    else if (!live[id]) { k = 'off'; w = 'No supply'; }
    else if (UPSISH[t]) { k = s.bat ? 'battery' : 'run'; w = s.bat ? 'On battery' : 'On mains'; }
    else if (['CH', 'CDU', 'CRAH'].includes(t) && !s.on) { k = 'standby'; w = ctl.chillersOff && t === 'CH' && E(id).duty === 'duty' ? 'Restarting' : 'Standby'; if (w === 'Restarting') k = 'alt'; }
    else if (['CH', 'CDU', 'CRAH'].includes(t) && E(id).duty === 'standby') { k = 'alt'; w = 'Standby unit running'; }
    else if (t === 'FCW' && !plant) { k = 'alt'; w = 'Fans only, glycol warming'; }
    else if (t === 'VAV' && !s.on) { k = 'off'; w = 'No supply air'; }
    else if (t === 'FD') { k = s.closed ? 'alt' : 'run'; w = s.closed ? 'Closed on fire signal' : 'Open'; }
    else if (['RMU', 'TX', 'MDB', 'SMDB', 'MCC', 'DB', 'UDB', 'UDBC', 'PDU'].includes(t)) w = 'Energised';
    if (s.load > 1.0005 && k !== 'out' && k !== 'off') { k = 'over'; w = `Overloaded, ${Math.round(s.load * 100)} %`; over.push(id); }
    s.k = k; s.w = w;
    if (['out', 'over', 'hot'].includes(k) || (k === 'off' && !['VAV', 'RTH'].includes(t))) alarms.push(id);
  }
  for (const [id, e] of D.eq) if (e.ctx) { const s = S[id] || set(id, {}); s.k = out.has(id) ? 'out' : live[id] === false && !['LOOP', 'ROOMS'].includes(e.t) ? 'off' : 'run'; s.w = { out: 'Lost', off: 'No supply', run: 'Available' }[s.k]; }
  Object.assign(S.GLYCOL_LOOP, { k: plant ? 'run' : 'off', w: plant ? `${chOn.length} chillers running` : 'No chiller running', q: demand, on: plant });
  Object.assign(S.SUPPORT_ROOMS, { q: qR, on: qR > 0 }); Object.assign(S.OFFICE_ZONES, { on: byType('VAV').some(id => S[id].on) });
  for (const h of [1, 2]) Object.assign(S['DATA_HALL_0' + h], { p: h === 1 ? heat1 : heat2, on: (h === 1 ? heat1 : heat2) > 0 });
  const facility = srcA ? S.MV_TX_01.p : genOn ? S.ATS.p : 0, required = need1 + need2 + heat2 * dz.liquid + dz.coolCRAH;
  return { S, plant, chOn, genOn, srcA, kpi: { it: itKW, facility, pue: facility && itKW ? facility / itKW : null, cool: demand, required, one, none, alarms: alarms.length, over, onBattery: bat.size, oat: band.oat, band: band.name, normal: !out.size && genOn === false && !bat.size && !f?.feed.size }, alarms };
}

/* kW carried by a link in a solved state (power, or heat for cooling links); null for readings */
export function flow(l, st) {
  const S = st.S, a = S[l.a], b = S[l.b];
  if (l.kind === 'monitor' || l.kind === 'standby') return null;
  if (l.kind === 'backup') return st.genOn ? S.ATS.p : 0;
  if (l.kind === 'power') {
    if (isRack(l.b)) return l.sub === 'A' ? b.pa : b.pb;
    if (T(l.b) === 'ATS') return st.srcA ? b.p : 0;
    return a.on && a.k !== 'out' && a.k !== 'off' ? b.p : 0;
  }
  if (l.kind === 'glycol') return l.st === 'ref' ? null : (l.a === 'GLYCOL_LOOP' ? b.q : a.q) || 0;
  if (l.kind === 'liquid') return b.liquid === l.a ? b.ql : 0;
  if (l.kind === 'air') return isRack(l.b) ? (b.air === l.a ? b.p * (T(l.b) === 'RACKA' ? D.design.airShare : 1) : 0) : T(l.a) === 'RTU' ? (b.on ? a.q / fed4(l.a) : 0) : (a.q || 0);
  return 0;
}
const fed4 = id => D.out.get(id).filter(l => l.kind === 'air').length || 1;

/* what changes when one unit stops, compared with the current state: at once, and after the UPS batteries are empty.
   ctl: { V, out, empty }: the points now, what else is out of service here, whether the batteries are used up already. Without V: the design as it is */
export function impact(ids, ctl = {}) {
  ids = [].concat(ids); const others = ctl.out || new Set(), o = new Set([...others, ...ids]), run = (out, empty) => ctl.V ? solve({ facts: facts(ctl.V, { out, empty }) }) : solve({ ...ctl, t: null, out, battery: empty ? false : ctl.battery });
  const diff = (s, base) => {
    const r = { down: [], one: [], hot: [], over: [], starts: [], stops: [], rise: [], gen: s.genOn && !base.genOn, battery: s.kpi.onBattery - base.kpi.onBattery, state: s };
    for (const x of D.ids) {
      if (ids.includes(x)) continue; if (s.S[x].load - (base.S[x].load || 0) > .05 && s.S[x].on !== false && base.S[x].load > 0) r.rise.push([x, base.S[x].load, s.S[x].load]); const p = base.S[x].k, q = s.S[x].k; if (p === q) continue;
      if (isRack(x)) { if (q === 'off') r.down.push(x); else if (q === 'one') r.one.push(x); else if (q === 'hot') r.hot.push(x); }
      else if (q === 'over') r.over.push(x); else if (p === 'standby' && (q === 'alt' || q === 'run')) r.starts.push(x); else if (q === 'off') r.stops.push(x);
    }
    return r;
  };
  const base = run(others, ctl.empty), next = run(o, ctl.empty);                 // each compared with the same moment without these units
  return { now: diff(next, base), later: !ctl.empty && next.kpi.onBattery > 0 ? diff(run(o, true), others.size ? run(others, true) : base) : null };
}
