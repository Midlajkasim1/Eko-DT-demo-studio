/* Faults: who still has power and from where, which unit is the origin, and what follows from it.
   One calculation for every drawing. It works on the supply links of the network only (power and backup); readings, air, glycol
   and duty pairs never carry a power failure. Nothing is remembered between two calls: when a fault goes, its consequences go.

     supply()     which source reaches each unit: utility, generator, UPS battery, or none
     facts()      what the points say about each unit, and what supply() makes of it
     diagnose()   from the points of all units, live or simulated: origins, consequences, and the state each unit is really in
     ways()       how a fault reached a unit, and what still supplies it
     scope()      how far the faults reach, in numbers */
import { D, T, isRack } from './data.js';

/* what reaches a unit, the best source last */
export const NONE = 0, BATTERY = 1, GENERATOR = 2, MAINS = 3;
/* what a connection carries: 0 the usual supply (or it stands by), then */
export const LOST = 1, FROM_BATTERY = 2, FROM_GENERATOR = 3, BACKUP_IN_USE = 4;
const STORES = { UPS: 1, UPSC: 1, HUPS: 1 }, NEEDS_NONE = { UTILITY: 1, HALL: 1, LOOP: 1, ROOMS: 1, RTH: 1 };

/* ---------------------------------------------------------------- the supply network
   Built once per network. Links with a missing end, links from a unit to itself and doubles are left out and counted. */
let G = null;
export function network() {
  if (G && G.net === D.net) return G; const ids = [...D.eq.keys()], at = new Map(ids.map((id, i) => [id, i])), ins = ids.map(() => []), outs = ids.map(() => []), links = [], bad = [], seen = new Set(), type = ids.map(T);
  D.links.forEach(l => {
    if (l.kind !== 'power' && l.kind !== 'backup') return; const a = at.get(l.a), b = at.get(l.b), k = [a, b, l.kind, l.sub].join(); if (a == null || b == null || a === b || seen.has(k)) { bad.push(l.i); return; } seen.add(k);
    const e = { i: l.i, a, b, backup: l.kind === 'backup', side: isRack(l.b) && (l.sub === 'A' || l.sub === 'B') ? l.sub : null }; links.push(e); ins[b].push(e); outs[a].push(e);
  });
  /* a unit without any supply link is a source, or a unit that needs none, or a gap in the data. A gap is never called dead */
  const gen = ids.map((_, i) => !ins[i].length && outs[i].length > 0 && outs[i].every(e => e.backup)), open = ids.map((_, i) => !ins[i].length && !gen[i]);
  return G = { net: D.net, ids, at, ins, outs, links, bad, type, gen, open, gaps: ids.filter((id, i) => open[i] && !NEEDS_NONE[type[i]]), store: type.map(t => !!STORES[t]) };
}

/* o.cut      per unit: 0 in order; 2 nothing passes it; 1 nothing passes it either, but it is only its own fault if something arrives
   o.input    per unit: 1 = the unit does not take what arrives (a UPS on battery although its board is on)
   o.feed     connections that are switched off at their end (a feed at the rack)
   o.battery  per unit: can this UPS run on its battery?      o.gen   per unit: can this generator run? false: none can */
export function supply(o = {}) {
  const g = network(), n = g.ids.length, zero = new Uint8Array(n), cut = o.cut || zero, input = o.input || zero, out = new Uint8Array(n), arr = new Uint8Array(n), todo = [], started = new Set(), give = (i, k) => { if (k > out[i]) { out[i] = k; todo.push(i); } };
  /* what a unit gives out can only rise, and only from a source: a ring of units can never keep itself alive, and no unit is visited more than three times */
  const run = () => { while (todo.length) { const a = todo.pop(); for (const e of g.outs[a]) if ((!e.backup || started.has(a)) && !o.feed?.has(e.i) && out[a] > arr[e.b]) { arr[e.b] = out[a]; if (!cut[e.b] && !input[e.b]) give(e.b, out[a]); } } };
  for (let i = 0; i < n; i++) if (g.open[i] && !cut[i]) { arr[i] = MAINS; give(i, MAINS); } run();
  /* a generator starts when the place it backs up has lost its usual supply */
  if (o.gen !== false) for (const e of g.links) if (e.backup && g.gen[e.a] && (o.gen?.[e.a] ?? 1) && !cut[e.a] && arr[e.b] === NONE) { started.add(e.a); arr[e.a] = GENERATOR; give(e.a, GENERATOR); } run();
  for (let i = 0; i < n; i++) if (g.store[i] && !cut[i] && out[i] === NONE && (!o.battery || o.battery[i])) { give(i, BATTERY); run(); }
  return { out, arr, started, onBattery: i => g.store[i] && out[i] === BATTERY && (arr[i] === NONE || !!input[i]) };
}

/* ---------------------------------------------------------------- what the points of a unit say about the unit itself */
const yes = v => v === true || v === 1 || v === 'On' || v === 'on', no = v => v === false || v === 0 || v === 'Off' || v === 'off', low = (v, x = 50) => typeof v === 'number' && isFinite(v) && v < x, mode = v => String(v.UPSMode || '').toLowerCase();
/* a status that has not come from EKO, or that makes no sense, is neither on nor off */
export const status = v => yes(v) ? true : no(v) ? false : null;
/* cut 2: the unit's own event, a trip or an open breaker. cut 1: no voltage, or an open breaker together with it, which EKO also writes when only the
   supply before the unit is gone (the programs of SMDB, MCC and DB open the breaker point with the voltage, those of the main boards with the alarm
   of the transfer switch). It counts as an own fault only if something still arrives at the unit */
function says(t, v) {
  const dark = low(v.Voltage), board = (trip, open, k) => yes(trip) ? [k, 'Tripped'] : no(open) ? [k, 'Breaker open'] : dark ? [1, 'No voltage'] : null;
  switch (t) {
    case 'RMU': return yes(v.TripStatus) ? [2, 'Tripped'] : no(v.BreakerStatus) ? [2, 'Breaker open'] : low(v.Voltage, 1) ? [1, 'No voltage'] : null;
    case 'TX': return low(v.SecondaryVoltage) ? [1, 'No output'] : null;
    case 'MDB': return board(v.IncomerTripStatus, v.IncomerBreakerStatus, dark && !yes(v.IncomerTripStatus) ? 1 : 2);
    case 'UDB': case 'UDBC': return board(v.IncomerTripStatus, v.IncomerBreakerStatus, 2);
    case 'SMDB': return board(v.IncomerTripStatus, v.IncomerBreakerStatus, 1);
    case 'MCC': case 'DB': return board(null, v.BreakerStatus, 1);
    case 'PDU': return board(null, v.BreakerStatus, 2);
    case 'UPS': case 'UPSC': case 'HUPS': return mode(v) === 'off' ? [v.BatteryCharge > 1 ? 2 : 1, 'Output off'] : low(v.OutputVoltage) ? [1, 'No output'] : null;
    default: return null;
  }
}
const holds = v => !(low(v.BatteryCharge, .05) || low(v.OutputVoltage) || low(v.BatteryRuntime, .05));

/* ---------------------------------------------------------------- the electrical facts
   V: the points as they came from EKO (or the design values); sim: { out: Set of units taken out here, empty: the UPS batteries are used up }.
   The states, the drawings, the figures and the what-if texts all start from here, so they cannot disagree */
export function facts(V, sim = {}) {
  const g = network(), n = g.ids.length, failed = sim.out || new Set(), cut = new Uint8Array(n), input = new Uint8Array(n), battery = new Uint8Array(n), gen = new Uint8Array(n), word = new Array(n), feed = new Set();
  for (let i = 0; i < n; i++) {
    const id = g.ids[i], t = g.type[i], v = V[id] || {}; battery[i] = !sim.empty && holds(v) ? 1 : 0; if (failed.has(id)) { cut[i] = 2; word[i] = t === 'UTILITY' ? 'Lost' : 'Out of service'; continue; }
    const q = says(t, v); if (q) [cut[i], word[i]] = q; else if (g.store[i] && mode(v) === 'battery') { input[i] = 1; word[i] = battery[i] ? 'On battery although its supply is there' : 'Battery empty, supply not taken'; }
    if (isRack(id)) for (const e of g.ins[i]) if (e.side && no(v[`Feed${e.side}Available`])) feed.add(e.i);
  }
  const ut = g.at.get('DEWA_SUPPLY'), rmu = V.RMU_01 || {}; if (ut != null && !cut[ut] && no(rmu.Source1Sts) && no(rmu.Source2Sts)) { cut[ut] = 2; word[ut] = 'Lost'; }
  /* a transfer switch has no voltage point of its own: when no board behind it has voltage, nothing comes out of it */
  for (let i = 0; i < n; i++) if (g.type[i] === 'ATS' && !cut[i]) { const k = g.outs[i]; if (k.length && k.every(e => cut[e.b] === 1)) { cut[i] = 1; word[i] = 'No output'; } }
  /* a generator: what EKO reads comes first. It gives nothing when it is not in auto, or when it is needed now and does not run. Only a loss that is
     simulated here may start one that stands ready */
  let now = null, idle = null;
  for (let i = 0; i < n; i++) if (g.gen[i] && !cut[i]) {
    const v = V[g.ids[i]] || {}, run = status(v.RunStatus), at = g.outs[i][0].b; if (no(v.AutoMode) && run !== true) { cut[i] = 2; word[i] = 'Not in auto'; continue; }
    if (run === true ? !no(v.GenBreakerStatus) : run == null && /B/.test(V[g.ids[at]]?.ActiveSource || '')) { gen[i] = 1; continue; }
    now ||= failed.size ? facts(V).P : supply({ cut, input, feed, battery, gen }); if (now.arr[at] === NONE) idle = run ? 'open' : 'off'; else if (failed.size) gen[i] = 1;
  }
  const P = supply({ cut, input, feed, battery, gen });
  return { cut, input, feed, battery, gen, word, P, idle, out: failed, own: i => cut[i] === 2 || P.arr[i] > NONE && (cut[i] === 1 || input[i] === 1) };
}

/* ---------------------------------------------------------------- the whole picture
   S: the state of every unit as its points say it (state.js), V: the points, sim: as above, with base: the points before the simulation changed them
   Returns F and corrects in S what follows from a fault. F.u[id] keeps apart what can be true at the same time:
     own      its own fault, in words                           lost, live   supply connections that are gone, that still carry
     battery  1 it runs on its battery, 2 a battery feeds it    gen          the generator feeds it
     one      the only feed a rack has left                     weak         the feeds of a rack that come from a battery
     spare    false: its standby source is gone                 dead         no supply is left
     self     its own fault is only a feed that is off at the rack
     by       [origin, steps from it, feed] for every origin    level        steps from the nearest one: 1 is directly affected */
export function diagnose(S, V, sim = {}) {
  const g = network(), n = g.ids.length, f = facts(sim.base || V, sim), { cut, input, feed, word, P } = f, { out, arr, started } = P, failed = f.out;

  /* ---- what each connection carries ---- */
  const link = new Uint8Array(D.links.length); for (const e of g.links) link[e.i] = e.backup ? started.has(e.a) ? BACKUP_IN_USE : cut[e.a] ? LOST : 0 : feed.has(e.i) || out[e.a] === NONE ? LOST : out[e.a] === BATTERY ? FROM_BATTERY : out[e.a] === GENERATOR ? FROM_GENERATOR : 0;
  /* ---- origins, and from each of them outwards along the connections that do not carry the usual supply ---- */
  const origin = f.own, roots = [], reach = new Map(), by = g.ids.map(() => null), hurt = e => link[e.i] > 0 && link[e.i] !== BACKUP_IN_USE;
  const self = {}; for (const e of g.links) if (feed.has(e.i) && out[e.a] > NONE && !origin(e.b)) (self[e.b] ||= []).push(e.side);
  for (let r = 0; r < n; r++) {
    if (self[r]) roots.push(r); if (!origin(r)) continue; roots.push(r); const steps = new Map([[r, 0]]), line = [r];
    for (let k = 0; k < line.length; k++) { const a = line[k]; if (k && origin(a)) continue; for (const e of g.outs[a]) if (hurt(e)) { if (steps.has(e.b)) { const m = by[e.b]?.at(-1); if (m && m[0] === g.ids[r] && e.side && m[2] !== e.side) m[2] = null; continue; }      /* both feeds of a rack, one origin */
      const d = steps.get(a) + 1; steps.set(e.b, d); line.push(e.b); (by[e.b] ||= []).push([g.ids[r], d, e.side]); } } reach.set(g.ids[r], steps.size);
  }
  const U = {};
  for (let i = 0; i < n; i++) {
    const q = origin(i), m = self[i]; if (!q && !m && !by[i]) continue; const id = g.ids[i], ins = g.ins[i], b = (by[i] || []).sort((x, y) => x[1] - y[1]), on = q && !input[i] ? NONE : out[i];
    const u = U[id] = { own: q ? word[i] : m ? `Feed ${m.sort().join(' and ')} off at the rack` : null, out: failed.has(id), self: !q && !!m, lost: ins.filter(e => link[e.i] === LOST).map(e => e.i), live: ins.filter(e => link[e.i] !== LOST && (!e.backup || started.has(e.a))).map(e => e.i), battery: 0, gen: on === GENERATOR, one: null, weak: [], spare: true, dead: on === NONE, by: b, level: b.length ? b[0][1] : 0 };
    if (!u.dead) u.battery = P.onBattery(i) ? 1 : ins.some(e => link[e.i] === FROM_BATTERY) ? 2 : 0; if (ins.some(e => e.backup && link[e.i] === LOST)) u.spare = false;
    if (isRack(id) && !u.dead) { const f = ins.filter(e => link[e.i] !== LOST); if (f.length === 1 && ins.length > 1) u.one = f[0].side; u.weak = f.filter(e => link[e.i] === FROM_BATTERY).map(e => e.side); }
  }
  const F = { u: U, link, roots: roots.map(i => g.ids[i]).sort((a, b) => (reach.get(b) || 0) - (reach.get(a) || 0)), gen: out.some((k, i) => k === GENERATOR && !g.gen[i]), idle: f.idle, sim: failed.size > 0, empty: !!sim.empty, hot: { air: [], liquid: [], by: [] } };
  words(S, V, F); cooling(S, F); Object.defineProperty(S, 'F', { value: F, configurable: true }); return F;
}

/* ---- the words and the lamp of every unit that a fault reaches. Lamps: fault = the origin, lost = no supply because of another unit,
   battery, fed = something before it runs on battery, one = one of two supplies is left ---- */
function words(S, V, F) {
  for (const id in F.u) {
    const u = F.u[id], s = S[id]; if (!s) continue; const rack = isRack(id), to = (k, w, on) => { s.k = k; s.w = w; s.on = on; }, min = V[id]?.BatteryRuntime; u.said = s.k === 'alarm' && !/^(Alarm|Tripped)$/.test(s.w) ? s.w : null;      /* a leak or a hot winding stays worth saying */
    if (rack) for (const [f, p, x] of [['fa', 'pa', 'A'], ['fb', 'pb', 'B']]) if (u.lost.some(i => D.links[i].sub === x)) { s[f] = false; s[p] = 0; } else if (s[f] == null) s[f] = true;
    if (u.dead) { u.own && !(u.self && u.by.length) ? to('fault', u.own, false) : to('lost', rack ? 'No power' : 'No supply', false); s.a = s.w; s.b = ''; if (s.p != null) s.p = 0; if (s.q != null) s.q = 0; if (s.load != null) s.load = 0; }
    else if (u.battery === 1) { s.min = typeof min === 'number' && isFinite(min) ? Math.round(min) : null; to('battery', 'On battery' + (s.min == null ? '' : `, ${s.min} min left`), true); }
    else if (u.gen && T(id) === 'ATS') { to('alt', 'On source B, generator', true); s.src = 'B'; s.a = 'On source B'; s.b = 'generator'; }
    else if (s.k !== 'run' && s.k !== 'none' && !(rack && s.k !== 'alarm')) continue;          /* an alarm, a standby unit or a stopped one stays what it is; where its supply comes from is in F */
    else if (rack && u.one) to('one', `On feed ${u.one} only${u.weak.length ? ', from battery' : ''}`, true);
    else if (u.battery === 2) to('fed', rack ? u.weak.length > 1 ? 'Both feeds on battery' : `Feed ${u.weak[0]} on battery` : 'Supplied from battery', true);
    else if (!u.spare && s.k === 'run') to('one', s.w + ', no backup', true);
  }
}
/* ---- cooling is not power: a rack keeps its feeds, but without any fan wall or any coolant pump running it will get warm. Said apart from the rest,
   and only when every one of these units is known to stand still ---- */
function cooling(S, F) {
  const of = t => D.ids.filter(id => T(id) === t), off = a => a.length > 0 && a.every(id => S[id] && S[id].k !== 'none' && !S[id].on), ch = off(of('CH')), hall = {}, walls = of('FCW'), H = F.hot, why = new Set(), blame = a => a.forEach(id => { const u = F.u[id]; if (u) (u.own ? [id] : u.by.map(q => q[0])).forEach(r => why.add(r)); });
  for (const id of D.ids) {
    if (!isRack(id) || !S[id].on) continue; const e = D.eq.get(id), k = e.hall, w = hall[k] ||= walls.filter(x => D.eq.get(x).hall === k), cd = D.in.get(id).filter(l => l.kind === 'liquid').map(l => l.a), air = ch || off(w), wet = cd.length > 0 && (ch || off(cd)); if (!air && !wet) continue;
    if (air) { H.air.push(id); blame(ch ? of('CH') : w); } if (wet) { H.liquid.push(id); blame(ch ? of('CH') : cd); } const s = S[id]; s.hot = air ? 'air' : 'liquid'; s.w += wet && !air ? ', no liquid cooling' : ', no cold air'; if (s.k === 'run' || s.k === 'fed') s.k = 'alt';
  } H.by = [...why];
}

/* ---------------------------------------------------------------- questions the panel and the drawings ask */
/* from: the connections and units through which a fault reached this unit; alt: those that still supply it; to: what it touches further down */
export function ways(F, ids) {
  const g = network(), r = { from: new Set(), via: new Set(), alt: new Set(), by: new Set(), to: new Set(), down: new Set() }, hurt = e => F.link[e.i] > 0 && F.link[e.i] !== BACKUP_IN_USE, own = i => !!F.u[g.ids[i]]?.own;
  const walk = (i, dir, ok, links, nodes, stop) => { const todo = [i], seen = new Set(todo); while (todo.length) { const x = todo.pop(); if (x !== i && stop?.(x)) continue; for (const e of dir === 'up' ? g.ins[x] : g.outs[x]) { if (!ok(e, x)) continue; links.add(e.i); const y = dir === 'up' ? e.a : e.b; nodes.add(g.ids[y]); if (!seen.has(y)) { seen.add(y); todo.push(y); } } } };
  /* the healthy way of a unit: only for units that have one supply left of two, not for everything that still runs */
  const healthy = i => { const u = F.u[g.ids[i]]; if (u && !u.dead && u.lost.length) walk(i, 'up', (e, x) => x === i ? u.live.includes(e.i) : F.link[e.i] !== LOST && (!e.backup || F.link[e.i] === BACKUP_IN_USE), r.alt, r.by); };
  for (const id of ids) { const i = g.at.get(id); if (i == null || !F.u[id]) continue; walk(i, 'up', hurt, r.from, r.via, own); walk(i, 'down', hurt, r.to, r.down, own); healthy(i); }
  for (const id of r.down) healthy(g.at.get(id)); r.from.forEach(i => r.alt.delete(i)); r.to.forEach(i => r.alt.delete(i)); return r;
}
/* the steps from an origin to a unit, in order: [origin, …, unit before it] */
export function steps(F, id, root, side) {
  const g = network(), hurt = e => F.link[e.i] > 0 && F.link[e.i] !== BACKUP_IN_USE, end = g.at.get(id), goal = g.at.get(root), from = new Map([[end, null]]), line = [end];
  for (let k = 0; k < line.length; k++) { const x = line[k]; if (x === goal) { const p = []; for (let y = from.get(x) == null ? null : x; y != null && y !== end; y = from.get(y)) p.push(g.ids[y]); return p; } for (const e of g.ins[x]) if (hurt(e) && (x !== end || !side || !e.side || e.side === side) && !from.has(e.a)) { from.set(e.a, x); line.push(e.a); } } return [];
}
/* everything a set of origins touches, sorted by what it means. Without origins: all of it */
export function scope(F, roots) {
  const r = { units: [], direct: [], indirect: [], battery: [], fed: [], fedRacks: [], lost: [], dead: [], one: [], gen: [], none: [] }, only = roots && new Set(roots);
  for (const id in F.u) { const u = F.u[id], b = only ? u.by.filter(q => only.has(q[0])) : u.by; if (u.own && u.dead && !(u.self && b.length)) continue; if (!b.length) { if (!only && u.battery === 1) r.battery.push(id); continue; } const rack = isRack(id); r.units.push(id); (Math.min(...b.map(q => q[1])) === 1 ? r.direct : r.indirect).push(id);
    if (u.dead) (rack ? r.dead : r.lost).push(id); else if (u.battery === 1) r.battery.push(id); else if (u.one) r.one.push(id); else if (u.battery === 2) (rack ? r.fedRacks : r.fed).push(id); else if (u.gen) r.gen.push(id); else r.none.push(id); }
  return r;
}
