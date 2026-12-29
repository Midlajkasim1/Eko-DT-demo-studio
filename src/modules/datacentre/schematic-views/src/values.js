/* Design values for every point, used when the schematic is not connected to EKO.
   Power and cooling come from the design summary (engine.js); every other point sits in the
   middle of the range written next to it in the workbook. Racks vary by a few percent around
   their design load, so that the maps and lists have something to show. */
import { D, E, T, isRack, pointsFor } from './data.js';
import { solve, RATE } from './engine.js';
import { facts } from './faults.js';

const nums = s => (String(s).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []).map(Number);
const RANGE = new WeakMap();   // worked out once for each point of the workbook
export function range(p) { let q = RANGE.get(p); if (q === undefined) { const n = nums(p.d || p.r || ''); q = n.length ? [Math.min(...n.slice(0, 2)), Math.max(...n.slice(0, 2))] : null; RANGE.set(p, q); } return q; }
const h01 = s => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return ((x >>> 0) % 9973) / 9973; };
const amps = (kw, v = 400, pf = .96) => kw * 1000 / (Math.sqrt(3) * v * pf);
const HOURS = { CH: 6120, CDU: 0 };

export function designPoints(st = solve()) {
  const S = st.S, V = {};
  const kids = (id, t) => D.out.get(id).filter(l => l.kind === 'power' && T(l.b) === t).reduce((a, l) => a + S[l.b].p, 0);
  for (const id of D.ids) {
    const e = E(id), t = e.t, s = S[id], v = V[id] = {}, j = h01(id) - .5, on = !!s.on;
    for (const p of pointsFor(id)) {
      const r = range(p), n = p.n;
      if (p.k === 'B') v[n] = /^(EnableCmd|AutoMode|OccupancyMode|SourceA_Available|SourceB_Available|DamperStatus|Source1Sts|FlowProven)$/.test(n) || /BreakerStatus$/.test(n);
      else if (p.k === 'E') v[n] = t === 'ATS' ? 'Source A' : 'Normal';
      else if (r) v[n] = r[0] + (r[1] - r[0]) * (.5 + j * .5);
      else v[n] = null;
    }
    const set = o => { for (const k in o) if (k in v) v[k] = o[k]; };
    if ('RunStatus' in v) set({ RunStatus: on, PumpCmd: on, PumpRunStatus: on, FlowProven: on });
    if ('Voltage' in v && t !== 'RMU') set({ Voltage: 400 + j * 3 });
    if ('AirFlow' in v && !on) v.AirFlow = 0;
    if (t === 'RMU') set({ Source2Sts: false, Voltage: 11 });
    else if (t === 'TX') set({ PrimaryVoltage: 11, SecondaryVoltage: 400, WindingTemp: 81 });
    else if (t === 'GEN') set({ RunStatus: false, GenBreakerStatus: false, ActivePower: 0, Voltage: 0, Frequency: 0, FuelLevel: 94, StartBatteryVoltage: 26.4, CoolantTemp: 40 });
    else if (t === 'MDB') set({ ActivePower: s.p, Current: amps(s.p), Frequency: 50, PowerFactor: .96 });
    else if (t === 'SMDB') {
      set({ ActivePower: s.p, Current: amps(s.p), LightingLoad: id === 'SMDB_01' ? 3.5 : 7, SmallPowerLoad: id === 'SMDB_01' ? 5.5 : 9, LifeSafetyLoad: s.p, CDULoad: s.p });
      if (id === 'SMDB_01') set({ ChillerLoad: kids('MCC_01', 'CH'), RTULoad: kids('MCC_01', 'RTU') }); if (id === 'SMDB_02') set({ FCWLoad: kids('MCC_02', 'FCW'), CRAHLoad: kids('MCC_02', 'CRAH') });
    }
    else if (t === 'MCC') set({ ActivePower: s.p, ChillerLoad: kids(id, 'CH'), RTULoad: kids(id, 'RTU'), FCWLoad: kids(id, 'FCW'), CRAHLoad: kids(id, 'CRAH') });
    else if (t === 'DB') set({ ActivePower: s.p, LightingLoad: id === 'DB_01' ? 3.5 : 7, SmallPowerload: id === 'DB_01' ? 5.5 : 9 });
    else if (t === 'UPS' || t === 'UPSC' || t === 'HUPS') set({ InputPower: s.p, OutputPower: s.pout, UPSLoad: s.load * 100, UPSEfficiency: 96, BatteryCharge: 99, BatteryRuntime: 11, BatteryVoltage: 528, RatedCapacity: RATE[t], InputVoltage: 400, OutputVoltage: 400 });
    else if (t === 'UDB' || t === 'UDBC') set({ ActivePower: s.p });
    else if (t === 'PDU') set({ ActivePower: s.p, Current: amps(s.p), RatedCapacity: RATE.PDU });
    else if (t === 'CH') set({ PumpSpeed: on ? 80 : 0, CHWFlow: on ? 46.4 : 0, CHWSTemp: on ? 8 + j * .3 : 14, CHWRTemp: on ? 13.8 + j * .3 : 14, CHWSTempSp: 8, CHWDeltaT: on ? 5.8 : 0, ChillerCapacity: RATE.CH, ChillerLoad: s.load * 100, CoolingOutput: s.q, ActivePower: s.p, ChillerCOP: on ? s.cop : 0, OperatingHours: 4100 + Math.round(h01(id) * 900) });
    else if (t === 'FCW') set({ CoolingOutput: s.q, ActivePower: s.p, CoolingCapacity: RATE.FCW, FanSpeed: 79 + j * 4, SATSp: 21, SATAvg: 21 + j * .5, RATAvg: 31 + j, CHWTempIn: 8, CHWTempOut: 13, CHWFlow: s.q / 19.05, AirFlow: s.q * 175.6, CHWValveCmd: 75, CHWValvePos: 75.4, ContainmentDP: 4 + j, ContainmentDPSp: 4 });
    else if (t === 'CDU') set(on ? { CoolingOutput: s.q, CDULoad: s.load * 100, ActivePower: s.p, CoolingCapacity: RATE.CDU, Pump1RunStatus: true, Pump2RunStatus: false, TCSSupplyTemp: 24, TCSSupplyTempSp: 24, TCSReturnTemp: 35, TCSFlow: 18.6, FWSSupplyTemp: 8, FWSReturnTemp: 20, FWSFlow: 17.1, ApproachTemp: 16 } : { CoolingOutput: 0, CDULoad: 0, ActivePower: 0, CoolingCapacity: RATE.CDU, Pump1RunStatus: false, Pump2RunStatus: false, PumpSpeed: 0, TCSFlow: 0, TCSDiffPressure: 0, FWSFlow: 0, FWSValvePos: 0, FilterDp: 0, TCSSupplyTempSp: 24 });
    else if (t === 'CRAH') set(on ? { CoolingOutput: s.q, ActivePower: s.p, CoolingCapacity: RATE.CRAH, SATAvg: 16.1, RATAvg: 24, RATSp: 24, CHWTempIn: 8, CHWTempOut: 13, AirFlow: 13200 } : { CoolingOutput: 0, ActivePower: 0, FanSpeed: 0, CHWValveCmd: 0, CHWValvePos: 0, CoolingCapacity: RATE.CRAH });
    else if (t === 'RTU') set({ CoolingOutput: s.q, ActivePower: s.p, CoolingCapacity: { RTU_108: 45, RTU_139: 53, RTU_156: 35, RTU_192: 7 }[id], Com1RunStatus: true, Com2RunStatus: false, SATSp: 13 });
    else if (t === 'VAV') set({ ActivePower: .1, AirFlowMin: 200, AirFlowMax: 800, ZoneTempSp: 23 });
    else if (t === 'RTH') { const a = 22.4 + j * 1.6, rh = 49 + j * 5; set({ RoomTemp: a, RoomHumidity: rh, DewPointTemp: a - (100 - rh) / 5 }); }
    else if (isRack(id)) {
      const ti = 21.6 + h01(id + 'i') * 1.2, ai = t === 'RACKA';
      set({ FeedAAvailable: true, FeedBAvailable: true, PowerA: s.pa, PowerB: s.pb, RackTotalPower: s.p, InletTempBottom: ti - .5, InletTempMiddle: ti, InletTempTop: ti + .8, OutletTemp: ti + (ai ? 9.5 : 10.5) + (s.p / (ai ? 50 : 15) - 1) * 6,
        LiquidCoolingLoad: s.p * D.design.liquid, LiquidFlow: s.p * D.design.liquid / 11 / 3.9 * 60, LiquidSupplyTemp: 24, LiquidReturnTemp: 35 });
    }
    if (st.kpi.normal) continue; upset(id, t, s, v, st, set);
  }
  return V;
}
/* the points of a unit that is out of service (out), has no supply (off) or runs on its battery, the way the logic in EKO writes them */
function upset(id, t, s, v, st, set) {
  const out = s.k === 'out', dead = out || s.k === 'off', S = st.S, zero = (...n) => n.forEach(k => { if (k in v) v[k] = 0; }), least = n => range(pointsFor(id).find(p => p.n === n) || {})?.[0] ?? 0; if (out) set({ AlarmStatus: true });
  if (t === 'RMU') { if (out) set({ TripStatus: true, BreakerStatus: false, Voltage: 0 }); else if (dead) set({ Source1Sts: false, Source2Sts: false, Voltage: 0, AlarmStatus: true }); }
  else if (t === 'TX') { if (dead) set({ PrimaryVoltage: S.RMU_01.on ? 11 : 0, SecondaryVoltage: 0 }); }
  else if (t === 'ATS') { set({ SourceA_Available: st.srcA, SourceB_Available: S.Diesel_Gen.k !== 'out', AlarmStatus: out || S.ATS.src !== 'A' }); if (S.ATS.src === 'B') set({ ActiveSource: 'Source B' }); }
  else if (t === 'GEN') { if (out) set({ AutoMode: false }); else if (s.on) set({ RunStatus: true, GenBreakerStatus: true, ActivePower: S.ATS.p, Voltage: 400, Frequency: 50 }); }
  else if (/^(MDB|SMDB|UDB|UDBC|MCC|DB|PDU)$/.test(t)) { if (dead) zero('Voltage', 'Current', 'Frequency', 'PowerFactor', 'ActivePower', 'LightingLoad', 'SmallPowerLoad', 'SmallPowerload', 'LifeSafetyLoad', 'CDULoad', 'ChillerLoad', 'RTULoad', 'FCWLoad', 'CRAHLoad'); if (out) set({ IncomerBreakerStatus: false, IncomerTripStatus: true, BreakerStatus: false }); }
  else if (t === 'UPS' || t === 'UPSC' || t === 'HUPS') {
    if (dead || s.k === 'battery') { set({ InputVoltage: 0, InputPower: 0, AlarmStatus: true, UPSMode: out ? 'Off' : 'Battery' }); if (dead) zero('OutputVoltage', 'OutputPower', 'UPSLoad'); if (dead && !out) set({ BatteryCharge: 0, BatteryRuntime: 0, BatteryVoltage: least('BatteryVoltage') }); }
  }
  else if (t === 'FCW' || t === 'RTU') { if (!s.on) zero('CoolingOutput', 'ActivePower', 'FanSpeed', 'SupplyFanSpeed', 'AirFlow', 'SupplyAirFlow', 'CHWFlow', 'CHWValveCmd', 'CHWValvePos', 'ContainmentDP', 'DuctStaticPressure'); if (!s.on) set({ Com1RunStatus: false }); }
  else if (t === 'VAV') { if (dead && !S[id].on) zero('ActivePower'); }
  else if (t === 'FD') { if (dead) set({ DamperStatus: false }); }
  else if (isRack(id)) { set({ FeedAAvailable: !!s.fa, FeedBAvailable: !!s.fb }); if (!s.on) set({ OutletTemp: v.InletTempMiddle }); if (!s.liquid) zero('LiquidCoolingLoad', 'LiquidFlow'); }
  if (t === 'CH' && !s.on || t === 'CDU' && !s.on) set({ AlarmStatus: out });
}

/* the points as they would read with some units out of service (sim: { out: Set, empty: the UPS batteries are used up }). It starts from what EKO reads
   now, faults included: the design is worked out twice, as it stands and with the simulation, and every point changes in the proportion between the
   two. What the simulation does not touch stays as it is */
let usual = null;
export function scenario(V, sim = {}) {
  usual = usual?.net === D.net ? usual : { net: D.net, V: designPoints() }; const was = solve({ facts: facts(V) }), will = solve({ facts: facts(V, sim) }), A = was.kpi.normal ? usual.V : designPoints(was), B = designPoints(will), R = {}; if (V.host) R.host = true;
  for (const id of D.ids) {
    const a = A[id], b = B[id], v = V[id]; if (!v) { R[id] = {}; continue; } let c = v;
    for (const n in b) { if (b[n] === a[n] || v[n] == null) continue; if (c === v) c = { ...v }; c[n] = v[n] === a[n] ? b[n] : typeof b[n] === 'number' && typeof v[n] === 'number' && a[n] ? v[n] * b[n] / a[n] : b[n]; } R[id] = c;
  }
  if (D.ids.some(id => isRack(id) && (V[id]?.PowerA !== A[id].PowerA || V[id]?.PowerB !== A[id].PowerB))) shift(V, R, will);
  for (const id of D.ids) { const c = R[id], v = V[id]; if (/^(UPS|UPSC|HUPS)$/.test(T(id)) && will.S[id].k === 'battery' && v && c !== v && v.OutputPower > 0 && c.OutputPower > 0 && v.BatteryRuntime > 0) c.BatteryRuntime = v.BatteryRuntime * v.OutputPower / c.OutputPower; }       // twice the load, half the time
  return R;
}
/* on live values the electrical load is moved, not scaled: a rack goes on drawing what it drew, through the feed that is left, and every board before it
   gains or loses exactly that much */
function shift(V, R, st) {
  const S = st.S, gain = {}, num = v => typeof v === 'number' && isFinite(v) ? v : null, before = (id, sub) => D.in.get(id).find(l => l.kind === 'power' && (!sub || l.sub === sub))?.a, add = (id, d) => { if (id) gain[id] = (gain[id] || 0) + d; };
  const put = (id, o) => { const v = V[id] || {}; for (const k in o) if (num(v[k]) != null) { if (R[id] === v) R[id] = { ...v }; R[id][k] = o[k]; } }, on = id => S[id].k !== 'off' && S[id].k !== 'out', list = t => D.ids.filter(id => T(id) === t);
  for (const id of D.ids) if (isRack(id)) { const v = V[id] || {}, s = S[id], a = num(v.PowerA) || 0, b = num(v.PowerB) || 0, x = !s.on ? 0 : s.fa && s.fb ? a : s.fa ? a + b : 0, y = !s.on ? 0 : s.fa && s.fb ? b : s.fb ? a + b : 0; put(id, { PowerA: x, PowerB: y, RackTotalPower: s.on ? v.RackTotalPower : 0 }); add(before(id, 'A'), x - a); add(before(id, 'B'), y - b); }
  const board = id => { const v = V[id] || {}, p = num(v.ActivePower), d = gain[id] || 0, q = on(id) ? Math.max(0, (p || 0) + d) : 0; put(id, { ActivePower: q, Current: p > 0 ? v.Current * q / p : amps(q) }); return p == null ? d : q - p; };
  for (const t of ['PDU', 'UDB']) for (const id of list(t)) add(before(id), board(id));
  for (const id of list('UPS')) {
    const v = V[id] || {}, p = num(v.OutputPower), i = num(v.InputPower), d = gain[id] || 0, q = on(id) ? Math.max(0, (p || 0) + d) : 0, x = on(id) && !S[id].bat ? q / (p > 0 && i > 0 ? p / i : .96) : 0;
    put(id, { OutputPower: q, UPSLoad: p > 0 ? v.UPSLoad * q / p : q / (num(v.RatedCapacity) || RATE.UPS) * 100, InputPower: x }); add(before(id), i == null ? d / .96 : x - i);
  }
  let site = 0; for (const id of list('MDB')) { if (id in gain) board(id); site += num(R[id]?.ActivePower) || 0; } if (st.genOn) for (const id of list('GEN')) put(id, { ActivePower: site });
}
