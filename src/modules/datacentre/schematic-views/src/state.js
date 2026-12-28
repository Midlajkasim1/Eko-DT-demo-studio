/* From point values to what the drawing shows. The same code runs on design values and on live EKO points:
   it reads the points, it adds no control logic. k is the state, w its words, on = energised or running.
   What a power failure does to the units behind it is worked out in faults.js, for live and for simulated faults alike. */
import { D, E, T, isRack } from './data.js';
import { diagnose, status, LOST } from './faults.js';

export const num = v => typeof v === 'number' && isFinite(v) ? v : null;
/* EKO-DT: a missing reading is never counted as 0. A unit is a gap in a total when it has no data, or runs without that reading */
export const silent = L => L.length > 0 && L.every(s => s.k === 'none');
const gaps = (L, key) => L.filter(s => s.k === 'none' || key && s.on && s[key] == null).length;
/* null, shown as –, when nobody has a reading */
export const total = (L, key) => gaps(L, key) && !L.some(s => s[key] != null) ? null : L.reduce((a, s) => a + (s[key] || 0), 0);
/* a total with gaps says of how many units it is */
export const part = (L, key) => { const n = L.length - gaps(L, key); return n && n < L.length && (!key || total(L, key) != null) ? `${n} of ${L.length} reporting` : ''; };
export const kW = v => v == null ? '–' : Math.abs(v) >= 1000 ? (v / 1000).toFixed(2) + ' MW' : Math.abs(v) >= 100 ? Math.round(v) + ' kW' : v.toFixed(Math.abs(v) >= 10 ? 0 : 1) + ' kW';
const deg = v => v == null ? '–' : v.toFixed(1) + ' °C', pct = v => v == null ? '–' : Math.round(v) + ' %';
const yes = v => v === true || v === 'On' || v === 'on' || v === 1;

/* state keys: run, standby, alt (running, worth a look), one (one feed), battery, off, alarm, none (no data);
   after a power failure also fault (the origin itself), lost (no supply because of another unit), fed (something before it runs on battery) */
export const WORDS = { run: 'Normal', standby: 'Standby', alt: 'Attention', one: 'On one feed', battery: 'On battery', off: 'Stopped', alarm: 'Alarm', none: 'No data', fault: 'Fault', lost: 'No supply', fed: 'Supplied from battery' };

/* a rack is what its two feeds say */
function feeds(s) { const [k, w, on] = s.fa && s.fb ? ['run', 'On both feeds', true] : s.fa || s.fb ? ['one', `On feed ${s.fa ? 'A' : 'B'} only`, true] : s.fa == null && s.fb == null ? ['none', 'No feed status', false] : ['off', 'No power', false]; s.k = k; s.w = w; s.on = on; }
export function readUnit(id, v) {
  const e = E(id), t = e.t, s = { k: 'run', w: '', on: true, p: num(v.ActivePower), q: num(v.CoolingOutput), load: null, a: '', b: '' };
  const has = Object.values(v).some(x => x != null);
  if (t === 'HALL') return { ...s, w: '', a: '', b: '' };
  if (!has) return { ...s, k: 'none', w: 'No data', on: false };
  const to = (k, w, on) => { s.k = k; s.w = w; s.on = on; };
  const blind = () => to('none', 'No status', false);   /* EKO-DT: some readings, but not the one that says the state: nothing is assumed */
  const board = (breaker, trip) => {
    if (breaker == null && trip == null && num(v.Voltage) == null) blind();
    else if (yes(trip)) to('alarm', 'Tripped', false);
    else if (breaker === false) to('off', 'Breaker open', false);
    else if (num(v.Voltage) != null && v.Voltage < 50) to('off', 'No supply', false);
    else to('run', 'Energised', true);
    s.a = kW(s.p); s.b = num(v.Voltage) == null ? '' : Math.round(v.Voltage) + ' V';
  };
  const unit = (run, a, b) => {
    if (status(run) == null) to('none', 'No run status', false);
    else if (yes(run)) to(e.duty === 'standby' ? 'alt' : 'run', e.duty === 'standby' ? 'Standby unit running' : 'Running', true);
    else if (e.duty === 'standby') to('standby', 'Standby', false);
    else to('off', v.EnableCmd === false ? 'Disabled' : 'Stopped', false);
    s.a = s.on ? a : s.w; s.b = s.on ? b : '';
  };
  switch (t) {
    case 'RMU': if (yes(v.TripStatus)) to('alarm', 'Tripped', false); else if (v.BreakerStatus === false) to('off', 'Breaker open', false); else to('run', 'Energised', true); s.a = num(v.Voltage) == null ? '–' : v.Voltage.toFixed(1) + ' kV'; s.b = yes(v.Source1Sts) ? 'source 1' : yes(v.Source2Sts) ? 'source 2' : 'no source'; if (v.Source1Sts == null && v.Source2Sts == null) { s.b = ''; if (s.on && v.BreakerStatus == null && num(v.Voltage) == null) blind(); } else if (s.on && !yes(v.Source1Sts) && !yes(v.Source2Sts)) to('off', 'No source', false); break;
    case 'TX': if (num(v.SecondaryVoltage) == null) to('none', 'No voltage reading', false); else to(v.SecondaryVoltage > 50 ? 'run' : 'off', v.SecondaryVoltage > 50 ? 'Energised' : 'No supply', v.SecondaryVoltage > 50); s.a = '11 kV to ' + (num(v.SecondaryVoltage) == null ? '–' : Math.round(v.SecondaryVoltage) + ' V'); s.b = num(v.WindingTemp) == null ? '' : Math.round(v.WindingTemp) + ' °C'; if (yes(v.HighTempAlarm)) to('alarm', 'High temperature', s.on); break;
    case 'ATS': { const src = /B/.test(v.ActiveSource || '') ? 'B' : /A/.test(v.ActiveSource || '') ? 'A' : null, ok = src === 'A' ? v.SourceA_Available !== false : src === 'B' ? (v.SourceB_Available ?? v.SoureB_Available) !== false : false; s.src = ok ? src : null; if (!src) to('none', 'Source not known', false); else to(!ok ? 'off' : src === 'A' ? 'run' : 'alt', !ok ? 'No source' : src === 'A' ? 'On source A, utility' : 'On source B, generator', ok); s.a = !ok ? 'No source' : 'On source ' + src; s.b = !ok ? '' : src === 'A' ? 'utility' : 'generator'; break; }
    case 'GEN': if (v.RunStatus == null || !yes(v.RunStatus) && v.AutoMode == null) blind(); else if (yes(v.RunStatus)) to('alt', 'Running', true); else to(v.AutoMode === false ? 'off' : 'standby', v.AutoMode === false ? 'Not in auto' : 'Ready, in auto', false); s.a = s.on ? kW(s.p) : s.w; s.b = num(v.FuelLevel) == null ? '' : 'fuel ' + pct(v.FuelLevel); break;
    case 'MDB': case 'SMDB': case 'UDB': case 'UDBC': board(v.IncomerBreakerStatus, v.IncomerTripStatus); break;
    case 'MCC': case 'DB': case 'PDU': board(v.BreakerStatus); if (t === 'PDU' && num(v.RatedCapacity)) s.load = s.p / v.RatedCapacity; break;
    case 'UPS': case 'UPSC': case 'HUPS': { const m = String(v.UPSMode || '').toLowerCase(); if (!m) blind(); else if (m === 'battery') to('battery', 'On battery' + (num(v.BatteryRuntime) == null ? '' : `, ${Math.round(v.BatteryRuntime)} min left`), true); else if (m === 'bypass') to('alt', 'On bypass', true); else if (m === 'off') to('off', 'Off', false); else to('run', 'On mains', true); s.p = num(v.OutputPower); s.load = num(v.UPSLoad) == null ? null : v.UPSLoad / 100; s.a = kW(s.p); s.b = s.load == null ? '' : pct(v.UPSLoad) + ' load'; break; }
    case 'CH': s.load = num(v.ChillerLoad) == null ? null : v.ChillerLoad / 100; unit(v.RunStatus, kW(s.q), pct(v.ChillerLoad) + ' load'); break;
    case 'FCW': case 'CRAH': s.load = num(v.CoolingCapacity) ? s.q / v.CoolingCapacity : null; unit(v.RunStatus, kW(s.q), 'supply ' + deg(num(v.SATAvg))); break;
    case 'CDU': s.load = num(v.CDULoad) == null ? null : v.CDULoad / 100; unit(v.RunStatus, kW(s.q), 'supply ' + deg(num(v.TCSSupplyTemp))); break;
    case 'RTU': s.load = num(v.CoolingCapacity) ? s.q / v.CoolingCapacity : null; unit(v.RunStatus, kW(s.q), 'supply ' + deg(num(v.SAT))); break;
    case 'VAV': if (num(v.AirFlow) == null) to('none', 'No air flow reading', false); else to(num(v.AirFlow) > 0 ? 'run' : 'off', num(v.AirFlow) > 0 ? 'Air flowing' : 'No air', num(v.AirFlow) > 0); s.a = deg(num(v.ZoneTemp)); s.b = num(v.AirFlow) == null ? '' : Math.round(v.AirFlow) + ' CFM'; break;
    case 'FD': if (v.DamperStatus == null) blind(); else to(v.DamperStatus === false ? 'alt' : 'run', v.DamperStatus === false ? 'Closed' : 'Open', v.DamperStatus !== false); s.a = s.w; if (yes(v.FireAlarmSignal)) to('alarm', 'Fire signal', s.on); break;
    case 'RTH': to('run', 'Measuring', true); s.a = deg(num(v.RoomTemp)); s.b = num(v.RoomHumidity) == null ? '' : Math.round(v.RoomHumidity) + ' %RH'; break;
    case 'RACKC': case 'RACKA': {
      s.fa = status(v.FeedAAvailable); s.fb = status(v.FeedBAvailable); s.p = num(v.RackTotalPower); s.pa = num(v.PowerA); s.pb = num(v.PowerB); s.ti = num(v.InletTempMiddle);
      feeds(s);
      s.a = kW(s.p); s.b = deg(s.ti); break; }
  }
  if (yes(v.LeakDetectionAlarm)) to('alarm', 'Leak detected', s.on); else if (yes(v.AlarmStatus) && s.k !== 'alarm') to('alarm', 'Alarm', s.on); else if (yes(v.FilterStatus) && s.k === 'run') to('alt', 'Filter dirty', true);
  return s;
}

/* the whole picture, context nodes and halls included. sim: units taken out of service here, see faults.js; S.F holds the diagnosis */
export function readAll(V, sim) {
  const S = {}, sum = (ids, k) => total(ids.map(id => S[id]), k);
  for (const id of D.ids) S[id] = readUnit(id, V[id] || {});
  /* a rack without its own feed points in EKO: a feed is there when it carries power, or else when the PDU of that side is on */
  for (const id of D.ids) { const s = S[id]; if (!isRack(id) || s.p == null && s.pa == null && s.ti == null || s.fa != null && s.fb != null) continue; for (const [f, p, side] of [['fa', 'pa', 'A'], ['fb', 'pb', 'B']]) if (s[f] == null) { const u = D.in.get(id).find(l => l.kind === 'power' && l.sub === side)?.a; s[f] = s[p] > .05 ? true : !u || S[u].k === 'none' ? null : S[u].on; s.guess = true; } feeds(s); }
  const F = diagnose(S, V, sim);
  for (const h of [1, 2]) { const r = D.ids.filter(id => isRack(id) && E(id).hall === h), bad = r.filter(id => S[id].k !== 'run' && S[id].k !== 'none').length, [k, w] = hall(r.map(id => S[id]), bad); Object.assign(S['DATA_HALL_0' + h], { p: sum(r, 'p'), k, w, a: kW(sum(r, 'p')), b: part(r.map(id => S[id]), 'p') || r.length + ' racks' }); }
  const ch = D.ids.filter(id => T(id) === 'CH'), run = ch.filter(id => S[id].on).length;
  const C = (k, w, on, a = '', b = '') => ({ k, w, on, a, b }), gone = (id, f) => F.u[id]?.own ? C('fault', F.u[id].own, false, '–') : F.u[id]?.dead ? C('lost', 'No supply', false, '–') : C(S[f].k, S[f].w, false, '–');
  S.DEWA_SUPPLY = F.u.DEWA_SUPPLY ? C('fault', F.u.DEWA_SUPPLY.own, false, F.u.DEWA_SUPPLY.own) : S.RMU_01.k === 'none' ? C('none', 'No data', false) : C('run', 'Available', true, '11 kV');
  /* EKO-DT: "none of them runs" is only said when all of them have a state */
  const none = (t, word, a) => { const L = D.ids.filter(id => T(id) === t).map(id => S[id]); return silent(L) ? C('none', 'No data', false, a) : L.some(s => s.k === 'none') ? C('none', 'No status', false, a) : C('off', word, false, a); };
  S.GLYCOL_LOOP = run ? C('run', `${run} of ${ch.length} chillers running`, true, kW(sum(ch, 'q')), `${run} running`) : none('CH', 'No chiller running', '–'); S.GLYCOL_LOOP.q = sum(ch, 'q');
  for (const [id, f] of [['LIGHTING_ROOF', 'DB_01'], ['LIGHTING_GF', 'DB_02']]) { const v = V[f] || {}, p = num(v.LightingLoad) == null && num(v.SmallPowerload) == null ? null : (num(v.LightingLoad) || 0) + (num(v.SmallPowerload) || 0); S[id] = S[f].on && !F.u[id]?.own ? C('run', 'Supplied', true, kW(p)) : gone(id, f); S[id].p = S[id].on ? p : 0; }
  S.HOUSE_SERVICES = S.HUPS.on && !F.u.HOUSE_SERVICES?.own ? C(...(F.u.HOUSE_SERVICES?.battery ? ['fed', 'Supplied from battery'] : ['run', 'Supplied']), true, kW(S.HUPS.p)) : gone('HOUSE_SERVICES', 'HUPS'); S.HOUSE_SERVICES.p = S.HOUSE_SERVICES.on ? S.HUPS.p : S.HUPS.p && 0;
  const any = t => D.ids.some(id => T(id) === t && S[id].on);
  S.SUPPORT_ROOMS = any('CRAH') ? C('run', 'Cooled', true) : none('CRAH', 'No cooling'); S.OFFICE_ZONES = any('VAV') ? C('run', 'Cooled', true) : none('VAV', 'No air');
  return S;
}
/* what a hall says about its racks: the most serious thing, and how many it concerns */
function hall(L, bad) {
  const n = k => L.filter(s => s.k === k).length, both = L.length === n('one') ? 'All' : n('one'), side = [...new Set(L.filter(s => s.k === 'one').map(s => s.fa ? 'A' : 'B'))], dead = n('lost') + n('fault') + n('off'), hot = L.filter(s => s.hot).length;
  if (silent(L)) return ['none', 'No data']; if (!bad) return ['run', part(L) || 'All racks on both feeds']; const r = q => q === 'All' || q > 1 ? `${q} racks` : `${q} rack`; if (dead) return ['lost', dead === L.length ? 'No power' : `${r(dead)} without power`];
  if (hot) return ['alt', `${r(hot === L.length ? 'All' : hot)} without cooling`]; if (n('one')) return ['one', `${r(both)} on ${side.length === 1 ? `feed ${side[0]} only` : 'one feed'}`]; if (n('fed')) return ['fed', `${r(n('fed') === L.length ? 'All' : n('fed'))} supplied from battery`]; return ['alt', `${bad} racks need attention`];
}
/* units worth a look, the most serious first; the halls only group racks and do not count */
const RANK = ['fault', 'alarm', 'lost', 'off', 'battery', 'one', 'alt'];   /* not 'fed': these units work as usual, the battery to look after is the one before them */
export const attention = S => D.ids.filter(id => T(id) !== 'HALL' && RANK.includes(S[id].k)).sort((a, b) => RANK.indexOf(S[a].k) - RANK.indexOf(S[b].k));
export function kpis(S) {
  const r = D.ids.filter(isRack), racks = r.map(id => S[id]), none = silent(racks), it = total(racks, 'p'), mdb = ['MDB_A', 'MDB_B', 'MDB_C'].map(id => S[id].p), fac = mdb.some(x => x == null) ? null : mdb.reduce((a, b) => a + b, 0);
  return { it, facility: fac, of: part(racks, 'p'), pue: fac && it && !part(racks, 'p') && !D.ids.some(id => S[id].k === 'battery') ? fac / it : null,   /* on battery the main boards do not see the whole load */
    cool: S.GLYCOL_LOOP.q, coolOf: part(D.ids.filter(id => T(id) === 'CH').map(id => S[id]), 'q'), both: none ? null : r.filter(id => S[id].fa && S[id].fb).length, racks: racks.filter(s => s.k !== 'none').length || r.length, attention: silent(D.ids.map(id => S[id])) ? null : attention(S).length };
}
/* does this connection carry something right now? */
export function flowing(l, S) {
  const a = S[l.a], b = S[l.b]; if (!a || !b || S.F?.link[l.i] === LOST) return false;
  switch (l.kind) {
    case 'power': if (b.k === 'fault' && !isRack(l.b)) return false; if (T(l.b) === 'ATS') return S.ATS.src === 'A'; if (isRack(l.b)) return !!(l.sub === 'A' ? b.fa : b.fb); return a.on && b.k !== 'none' && !(T(l.b) === 'VAV' ? false : b.w === 'Tripped' || b.w === 'Breaker open' || b.w === 'No supply');
    case 'backup': return S.ATS.src === 'B';
    case 'glycol': return l.a === 'GLYCOL_LOOP' ? a.on && b.on : a.on;
    case 'liquid': return a.on && b.on;
    case 'air': return a.on;
    default: return false;
  }
}
