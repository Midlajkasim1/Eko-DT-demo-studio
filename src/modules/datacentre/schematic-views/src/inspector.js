/* The panel on the right: what the selected unit is, what it does now, what it is connected to, all its points. */
import { D, E, T, nameOf, pointsFor, isRack, trace, byType } from './data.js';
import { kW, WORDS, num } from './state.js';
import { range } from './values.js';
import { icon, LAMP } from './symbols.js';
import { UI } from './icons.js';
import { esc, PIC, picOf } from './draw.js';
import { LOST, FROM_BATTERY, scope, steps } from './faults.js';

export const lampEl = (k, cls = '') => `<svg class="lampi ${cls}" data-k="${k}" viewBox="-9 -9 18 18" width="16" height="16" aria-hidden="true"><g class="lamp">${LAMP[k] || LAMP.none}</g></svg>`;
const REL = { in: { power: 'Supplied by', backup: 'Backup supply from', glycol: 'Glycol from', liquid: 'Liquid cooling from', air: 'Air from', standby: 'Standby partner', monitor: 'Reads' }, out: { power: 'Supplies', backup: 'Backs up', glycol: 'Glycol to', liquid: 'Liquid cooling to', air: 'Air to', standby: 'Standby partner', monitor: 'Read by' } };
const SUB = { A: 'feed A', B: 'feed B', mech: 'mechanical supply', house: 'house supply', main: 'main supply', duty: 'duty', standby: 'standby', pair: 'duty and standby', cold: 'cold air', supply: 'supply', voltage: 'voltage reading', room: 'room reading' };
export const relWord = l => SUB[l.sub] || '';
/* in running text: "fan coil walls", but "IT UPS" and "VAV boxes" */
export const low = s => /^[A-Z][a-z]/.test(s || '') ? s[0].toLowerCase() + s.slice(1) : s || '';
/* the kind of a connection and what it carries, without saying the same thing twice */
export const relName = l => { const k = D.net.kinds[l.kind], w = relWord(l); return w && w.toLowerCase() !== k.toLowerCase() ? `${k}, ${w}` : k; };
export const proof = l => l.st === 'ref' ? l.ev.map(v => Array.isArray(v) ? `<code>${esc(v[1])}</code> on ${esc(v[0])}` : esc(v)).join(', ') : l.ev.map(esc).join(' ');
const source = l => proof(l) + (l.note ? '. ' + esc(l.note) : '');
const STAT = { ref: 'EKO reference', drawing: 'From the drawing', design: 'From the design' };

export function fmt(p, v) {
  if (v == null) return '–'; if (p.k === 'B') return p.s ? p.s[v ? 1 : 0] : v ? 'On' : 'Off'; if (p.k === 'E') return String(v);
  const a = Math.abs(v), d = p.u === 'V' || p.u === 'A' || p.u === 'CFM' || p.u === 'h' || p.u === 'VDC' || a >= 200 ? 0 : a >= 20 && p.u !== '°C' && p.u !== 'kV' ? 1 : a < 1 && a > 0 ? 2 : 1; return v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }) + (p.u ? ' ' + p.u : '');
}
export const where = id => { const e = E(id); return isRack(id) ? `Data hall ${e.hall}, row ${e.rrow}, position ${e.pos}, batch ${e.batch}` : e.ctx ? '' : { RF: 'Roof', GF: 'Ground floor' }[e.fl] || ''; };
const KEYS = {
  RMU: ['Voltage', 'BreakerStatus', 'Source1Sts', 'Source2Sts'], TX: ['PrimaryVoltage', 'SecondaryVoltage', 'WindingTemp'], ATS: ['ActiveSource', 'SourceA_Available', 'SourceB_Available'], GEN: ['AutoMode', 'RunStatus', 'FuelLevel', 'StartBatteryVoltage'], MDB: ['ActivePower', 'Voltage', 'Current', 'IncomerBreakerStatus'], SMDB: ['ActivePower', 'Voltage', 'Current', 'IncomerBreakerStatus'], MCC: ['ActivePower', 'Voltage', 'BreakerStatus'], DB: ['ActivePower', 'Voltage', 'BreakerStatus'],
  UPS: ['OutputPower', 'UPSMode', 'BatteryCharge', 'BatteryRuntime'], UPSC: ['OutputPower', 'UPSMode', 'BatteryCharge', 'BatteryRuntime'], HUPS: ['OutputPower', 'UPSMode', 'BatteryCharge', 'BatteryRuntime'], UDB: ['ActivePower', 'Voltage', 'IncomerBreakerStatus'], UDBC: ['ActivePower', 'Voltage', 'IncomerBreakerStatus'], PDU: ['ActivePower', 'Voltage', 'Current', 'BreakerStatus'],
  CH: ['CoolingOutput', 'CHWSTemp', 'CHWRTemp', 'ChillerCOP'], FCW: ['CoolingOutput', 'SATAvg', 'RATAvg', 'FanSpeed'], CRAH: ['CoolingOutput', 'SATAvg', 'RATAvg', 'FanSpeed'], CDU: ['CoolingOutput', 'TCSSupplyTemp', 'TCSReturnTemp', 'TCSFlow'], RTU: ['CoolingOutput', 'SAT', 'RAT', 'SupplyAirFlow'], VAV: ['ZoneTemp', 'ZoneTempSp', 'AirFlow', 'DamperPos'], FD: ['DamperStatus', 'FireAlarmSignal'], RTH: ['RoomTemp', 'RoomHumidity', 'DewPointTemp'], RACKC: ['InletTempTop', 'InletTempMiddle', 'InletTempBottom', 'OutletTemp'], RACKA: ['InletTempMiddle', 'OutletTemp', 'LiquidCoolingLoad', 'LiquidFlow', 'LiquidSupplyTemp', 'LiquidReturnTemp']
};
const LABEL = { ActivePower: 'Power', OutputPower: 'Output power', UPSMode: 'Mode', BatteryCharge: 'Battery', BatteryRuntime: 'Battery time', IncomerBreakerStatus: 'Incoming breaker', BreakerStatus: 'Breaker', CoolingOutput: 'Cooling', CHWSTemp: 'Glycol out', CHWRTemp: 'Glycol back', ChillerCOP: 'Efficiency (COP)', SATAvg: 'Supply air', RATAvg: 'Return air', FanSpeed: 'Fan speed', TCSSupplyTemp: 'Coolant to racks', TCSReturnTemp: 'Coolant back', TCSFlow: 'Coolant flow', SAT: 'Supply air', RAT: 'Return air', SupplyAirFlow: 'Air flow', ZoneTemp: 'Zone', ZoneTempSp: 'Setpoint', AirFlow: 'Air flow', DamperPos: 'Damper', DamperStatus: 'Damper', FireAlarmSignal: 'Fire signal', RoomTemp: 'Temperature', RoomHumidity: 'Humidity', DewPointTemp: 'Dew point', InletTempTop: 'Inlet, top', InletTempMiddle: 'Inlet, middle', InletTempBottom: 'Inlet, bottom', OutletTemp: 'Outlet', LiquidCoolingLoad: 'Heat to liquid', LiquidFlow: 'Coolant flow', LiquidSupplyTemp: 'Coolant in', LiquidReturnTemp: 'Coolant out', PrimaryVoltage: 'Primary', SecondaryVoltage: 'Secondary', WindingTemp: 'Winding', ActiveSource: 'Active source', SourceA_Available: 'Source A, utility', SourceB_Available: 'Source B, generator', AutoMode: 'Mode', RunStatus: 'Engine', FuelLevel: 'Fuel', StartBatteryVoltage: 'Start battery', Source1Sts: 'Source 1', Source2Sts: 'Source 2' };

const btn = (id, S, extra = '') => `<button class="row" data-id="${esc(id)}">${icon(T(id))}<span class="rn1">${esc(nameOf(id))}</span>${extra}${lampEl(S[id]?.k || 'none')}</button>`;
/* the load a unit would take if its partner on the other side were lost */
function spare(id, S, V) {
  const e = E(id), t = e.t; if (!['PDU', 'UPS', 'UDB'].includes(t)) return null; const racks = [...trace(id, 'down', 'power').nodes].filter(isRack), cap = num(V[id]?.RatedCapacity); if (racks.some(r => S[r].p == null)) return null;   /* EKO-DT: no rack readings, no figure */
  const it = racks.reduce((a, r) => a + (S[r].p || 0), 0);
  return { racks: racks.length, it, cap, other: e.side === 'A' ? 'B' : 'A' };
}
export function unitHtml(id, A, S, V, live) {
  const e = E(id), t = e.t, ty = D.type[t] || {}, s = S[id] || { k: 'none' }, pts = pointsFor(id), v = V[id] || {}, by = new Map(pts.map(p => [p.n, p])), ins = D.in.get(id), outs = D.out.get(id), links = [...ins, ...outs];
  const head = `<header><div class="ph">${e.ctx ? icon(t, 'ic big', 44) : `<img src="${PIC(picOf(id))}" alt="">`}</div><div class="ti"><h2>${esc(nameOf(id))}</h2><p>${esc(e.ctx ? e.note : ty.label || '')}${e.side ? `, side ${e.side}` : ''}${e.duty ? `, ${e.duty}` : ''}</p><p class="st" data-k="${s.k}">${lampEl(s.k)}${esc(s.w || WORDS[s.k])}</p></div><button class="ib x" data-act="close" aria-label="Close">${UI.close}</button></header>`;
  const seg = (name, val, o) => `<div class="seg sm" data-seg="${name}" role="group">${o.map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === val}">${l}</button>`).join('')}</div>`;
  const tr = `<div class="tr">${seg('mode', A.mode, [...(S.F?.u[id] ? [['fault', 'Fault']] : []), ['near', 'Direct'], ['up', 'Upstream'], ['down', 'Downstream'], ['all', 'Both']])}${A.mode === 'near' || A.mode === 'fault' ? '' : seg('fam', A.fam, [['all', 'All'], ['power', 'Power'], ['cooling', 'Cooling']])}<p class="sum">${sentence(id, A, S)}</p></div>`;
  const tabs = `<nav class="tabs" role="tablist">${[['overview', 'Overview'], ['links', `Connections <i>${links.length}</i>`], ['points', `Points <i>${pts.length}</i>`]].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${A.tab === k}"${k === 'points' && !pts.length ? ' disabled' : ''}>${l}</button>`).join('')}</nav>`;
  let body = '';
  if (A.tab === 'points' && pts.length) body = `<table class="pts"><thead><tr><th>Point</th><th>Value</th></tr></thead><tbody>${pts.map(p => { const r = range(p); return `<tr><td><b>${esc(p.n)}</b><small>${p.k === 'N' ? 'Number' : p.k === 'B' ? 'Status' : 'Choice'}${p.w ? ', writable' : ''}${p.k === 'E' && p.s ? ': ' + esc(p.s.join(', ')) : ''}</small></td><td>${esc(fmt(p, v[p.n]))}</td></tr>`; }).join('')}</tbody></table>`;
  else if (A.tab === 'links') body = groups(id, ins, 'in', S) + groups(id, outs, 'out', S);
  else {
    const k = (KEYS[t] || []).filter(n => by.has(n)), rack = isRack(id), u = S.F?.u[id];
    body += why(id, S, V); if (A.what) body += what(A.what, S);
    if (rack) body += `<div class="ab"><div class="a${s.fa ? '' : ' no'}"><small>Feed A</small><b>${s.fa ? kW(s.pa) : s.fa == null ? '–' : 'Off'}</b></div><div class="tot"><b>${kW(s.p)}</b></div><div class="b${s.fb ? '' : ' no'}"><small>Feed B</small><b>${s.fb ? kW(s.pb) : s.fb == null ? '–' : 'Off'}</b></div></div>${s.p == null || u?.dead ? '' : `<p class="note">${u?.one ? `Feed ${u.one} carries the full ${kW(s.p)}.` : `If one feed is lost, the other carries the full ${kW(s.p)}.`}</p>`}${s.guess ? '<p class="note">EKO has no feed points for this rack yet, so its two feeds are read from its power and its PDUs.</p>' : ''}`;
    if (k.length) body += `<dl class="kv">${k.map(n => `<div><dt>${LABEL[n] || n}</dt><dd>${esc(fmt(by.get(n), v[n]))}</dd></div>`).join('')}</dl>`;
    if (s.load != null) { const cap = num(v.RatedCapacity) ?? num(v.CoolingCapacity) ?? num(v.ChillerCapacity); body += `<div class="meter"><span data-w="${Math.min(100, s.load * 100).toFixed(1)}"${s.load > 1 ? ' class="ov"' : ''}></span></div><p class="note">${Math.round(s.load * 100)} % of ${cap ? kW(cap) : 'its rating'}.</p>`; }
    const q = u?.dead ? null : spare(id, S, V); if (q && q.racks) body += `<p class="note">If side ${q.other} is lost, it carries all ${q.racks} racks: ${kW(q.it)}${q.cap ? `, ${Math.round(q.it / q.cap * 100)} % of its rating` : ''}.</p>`;
    if (t === 'HALL') { const r = D.ids.filter(x => isRack(x) && E(x).hall === (id.endsWith('1') ? 1 : 2)); body += `<dl class="kv"><div><dt>Racks</dt><dd>${r.length}</dd></div><div><dt>IT load</dt><dd>${kW(s.p)}</dd></div><div><dt>On both feeds</dt><dd>${r.every(x => S[x].k === 'none') ? '–' : r.filter(x => S[x].fa && S[x].fb).length}</dd></div></dl><div class="acts">${[...new Set(r.map(x => E(x).batch))].map(b => `<button data-act="batch" data-b="${b}">Batch ${b}</button>`).join('')}</div>`; }
    if (ty.what) body += `<h3>What it does</h3><p>${esc(ty.what)}</p>`; if (ty.needs?.length) body += `<h3>What it needs to run</h3><ul class="need">${ty.needs.map(x => { const m = met(x, id, S, V); return `<li class="${m == null ? 'inf' : m ? 'yes' : 'no'}">${m == null ? '' : m ? UI.check : UI.close}<span>${esc(x)}</span></li>`; }).join('')}</ul>`;
    const b = rack ? e.batch : t === 'PDU' ? E(outs[0].b).batch : null, sup = [...ins, ...outs].some(l => l.kind !== 'monitor');
    body += `<div class="acts">${rack ? `<button class="pri" data-act="rack3d">Open the rack in 3D</button>` : ''}${b ? `<button data-act="batch" data-b="${b}">Open batch ${b}</button>` : ''}${sup && t !== 'HALL' && !['LOOP', 'ROOMS', 'SERVICES', 'LIGHTING'].includes(t) ? `<button data-act="what">${A.what ? `Restore ${esc(nameOf(id))}` : 'What if this stops?'}</button><button data-act="cmp">Find a common source</button>` : ''}${[['3d', 'Show in the 3D model'], ['eq', 'Show in the schematic'], ['sl', 'Show in the single line']].filter(x => x[0] !== A.draw).map(([v, n]) => `<button data-act="other" data-v="${v}">${n}</button>`).join('')}</div>`;
    if (!e.ctx) body += `<h3>Record</h3><dl class="kv one"><div><dt>Place</dt><dd>${esc(where(id)) || '–'}</dd></div><div><dt>EKO record ID</dt><dd>${e.rid ? `<code>${esc(e.rid)}</code><button class="ib cp" data-act="copy" data-copy="${esc(e.rid)}" aria-label="Copy the record ID">${UI.copy}</button>` : 'Not in the workbook yet'}</dd></div>${e.prog?.length ? `<div><dt>Logic</dt><dd>${e.prog.map(x => `<code>${esc(x)}</code>`).join(' ')}</dd></div>` : ''}</dl>`;
  }
  return head + tr + tabs + `<section class="body" role="tabpanel">${body}</section>`;
}
/* is a running condition met right now? true, false, or null when it only describes how the unit works */
function met(x, id, S, V) {
  const v = V[id] || {}, up = t => D.in.get(id).filter(l => (l.kind === 'power' || l.kind === 'air') && (!t || T(l.a) === t)).map(l => S[l.a]).filter(s => s && s.k !== 'none'), any = a => a.length ? a.some(s => s.on) : null, u = x.match(/\b(MCC_0\d|DB_02|HUPS|RMU_01|MV_TX_01)\b/)?.[1];
  if (/EnableCmd/.test(x)) return v.EnableCmd == null ? null : v.EnableCmd === true; if (/No leak/.test(x)) return v.LeakDetectionAlarm == null ? null : !v.LeakDetectionAlarm; if (/Feed A or feed B/.test(x)) return S[id].fa == null && S[id].fb == null ? null : !!(S[id].fa || S[id].fb);
  if (/Liquid cooling from/.test(x)) return any(D.in.get(id).filter(l => l.kind === 'liquid').map(l => S[l.a])); if (/otherwise|Closes when|read from CHILLER|alarm status/.test(x)) return null; if (/rooftop unit/.test(x)) return any(up('RTU')); if (u) return S[u].k === 'none' ? null : !!S[u].on; if (/CDU UPS output/.test(x)) { const b = D.in.get(id).find(l => l.kind === 'power')?.a, p = b && D.in.get(b).find(l => l.kind === 'power')?.a, q = p && V[p]; return q && q.OutputVoltage != null ? q.OutputVoltage > 390 && q.UPSMode !== 'Off' : null; } return any(up());
}
function sentence(id, A, S) {
  if (A.mode === 'fault' && S.F?.u[id]) {
    const u = S.F.u[id], hit = scope(S.F, [id]).units, r = hit.filter(isRack).length, n = hit.length - r; if (u.own) return hit.length ? `It affects ${[n ? unitsN(n) : '', r ? racksN(r) : ''].filter(Boolean).join(' and ')}.` : 'No other unit loses power.';
    return `${u.level === 1 ? 'Directly' : 'Indirectly'} affected, ${u.level === 1 ? 'one step' : `${u.level} steps`} from the ${u.by.length > 1 ? 'nearest ' : ''}root cause.`;
  }
  const n = (k, f) => { const s = [...trace(id, k, f).nodes].filter(x => !E(x).ctx), r = s.filter(isRack).length, u = s.length - r; return !s.length ? 'nothing' : [u ? `${u} unit${u > 1 ? 's' : ''}` : '', r ? `${r} rack${r > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and '); };
  if (A.mode === 'up') return `It depends on ${n('up', A.fam)}.`; if (A.mode === 'down') return `It supplies ${n('down', A.fam)}.`; if (A.mode === 'all') return `It depends on ${n('up', A.fam)} and supplies ${n('down', A.fam)}.`;
  const d = new Set([...D.in.get(id), ...D.out.get(id)].map(l => l.a === id ? l.b : l.a)); return `${d.size} direct connection${d.size === 1 ? '' : 's'}.`;
}
function groups(id, list, dir, S) {
  const g = {}; for (const l of list) { const k = l.kind + '|' + (l.kind === 'power' && isRack(l.b) && dir === 'out' ? 'racks' : ''); (g[k] ||= []).push(l); } const seen = new Set();
  return Object.entries(g).map(([k, ls]) => { const kind = k.split('|')[0], show = ls.slice(0, 8), more = ls.length - show.length, title = kind === 'glycol' && ls[0].st === 'ref' ? (dir === 'in' ? 'Reads the glycol temperature of' : 'Glycol temperature read by') : REL[dir][kind];
    const item = l => { const o = dir === 'in' ? l.a : l.b; return `<div class="lk"><button class="row" data-id="${esc(o)}"><i class="ls k-${kind} s-${l.sub}"></i>${icon(T(o))}<span class="rn1">${esc(nameOf(o))}</span><span class="su">${relWord(l)}</span>${lampEl(S[o]?.k || 'none')}</button><small class="pf ${l.st}"><b>${STAT[l.st]}</b> ${source(l)}</small></div>`; };
    return `<h3>${title} <i>${ls.length}</i></h3><div class="lks">${show.map(item).join('')}${more > 0 ? `<details><summary>Show ${more} more</summary>${ls.slice(8).map(item).join('')}</details>` : ''}</div>`; }).join('');
}
/* ---------------------------------------------------------------- faults: why a unit, a group or a connection is in its state (worked out in faults.js) */
const racksN = n => `${n} rack${n === 1 ? '' : 's'}`, unitsN = n => `${n} unit${n === 1 ? '' : 's'}`, unitBtn = id => `<button class="u1" data-id="${esc(id)}">${esc(nameOf(id))}</button>`;
const say = (cls, t) => `<span class="${cls}">${t}</span>`, small = t => t ? `<small>${t}</small>` : '', row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;
const origins = (ids, n = 4) => row(ids.length > 1 ? 'Root causes' : 'Root cause', ids.slice(0, n).map(unitBtn).join(', '));
/* racks that get at least one feed from a battery */
const fedBy = (F, ids) => { const w = new Set(ids.map(id => F.u[id].weak.join())); return w.size > 1 ? 'partly on battery' : [...w][0].length > 1 ? 'with both feeds on battery' : `with feed ${[...w][0]} on battery`; };
/* what all faults together do, as [lamp, words]; ids: only to these units */
export function effects(S, ids) {
  const F = S.F, q = scope(F), out = [], only = ids && new Set(ids), add = (k, l, words) => { if (only) l = l.filter(id => only.has(id)); if (l.length) out.push([k, words(l)]); };
  add('lost', q.dead, l => `${racksN(l.length)} without power`); add('lost', q.lost, l => `${unitsN(l.length)} without supply`);
  add('one', q.one.filter(isRack), l => { const f = new Set(l.map(id => F.u[id].one)); return `${racksN(l.length)} on ${f.size === 1 ? `feed ${[...f][0]} only` : 'one feed'}`; });
  add('battery', q.battery, l => { const m = l.map(id => S[id].min).filter(x => x != null), a = Math.min(...m), b = Math.max(...m); return `${l.length} UPS on battery${m.length ? `, ${a === b ? a : `${a} to ${b}`} min left` : ''}`; });
  add('fed', q.fed, l => `${unitsN(l.length)} supplied from battery`); add('fed', q.fedRacks, l => `${racksN(l.length)} ${fedBy(F, l)}`);
  if (!only) {
    if (F.gen) out.push(['alt', 'The generator supplies the site']); if (F.idle) out.push(['alt', F.idle === 'open' ? 'The generator runs, but its breaker is open' : 'The generator is not running']);
    if (q.none.some(id => !F.u[id].spare)) out.push(['one', 'The site has no backup source']);
  }
  add('alt', F.hot.air, l => `${racksN(l.length)} without cold air`); add('alt', F.hot.liquid.filter(id => !F.hot.air.includes(id)), l => `${racksN(l.length)} without liquid cooling`); return out;
}
function why(id, S, V) {
  const F = S.F, u = F?.u[id], s = S[id], rack = isRack(id); if (!u) return s?.hot ? warm(id, S) : ''; const own = !!u.own, L = [];
  L.push(row('Own fault', own ? say('bad', esc(u.own)) + small(u.out ? 'Simulated here' : 'From its points in EKO') : say('ok', 'None'))); if (u.said) L.push(row('Own alarm', say('bad', esc(u.said))));
  if (u.by.length) L.push(row(own ? 'Also affected by' : u.by.length > 1 ? 'Root causes' : 'Root cause', u.by.slice(0, 3).map(([root, , side]) => `<div class="path">${steps(F, id, root, side).map(x => `<button data-id="${esc(x)}">${esc(nameOf(x))}</button>`).join(UI.next)}</div>${rack && side ? small(`Feed ${side}`) : ''}`).join('')));
  const sup = D.in.get(id).filter(l => l.kind === 'power' || l.kind === 'backup' && (F.link[l.i] || u.gen));
  if (sup.length) L.push(row('Supply', sup.map(l => { const k = F.link[l.i]; return `<div>${rack && (l.sub === 'A' || l.sub === 'B') ? `Feed ${l.sub}: ` : ''}${unitBtn(l.a)} ${k === LOST ? say('gone', 'lost') : k === FROM_BATTERY ? say('mid', 'from battery') : k ? say('mid', 'from the generator') : S[l.a]?.k === 'none' ? say('', 'no data') : say('ok', 'normal')}</div>`; }).join('')));
  const from = u.dead ? '' : u.battery === 1 ? 'Its own battery' : u.battery === 2 ? 'UPS batteries before it' : u.gen ? 'The generator' : ''; if (from) L.push(row('Backup', say('mid', from) + small(u.battery === 1 ? esc(s.w.replace(/^On battery,? ?/, '')) : '')));
  if (!own || !u.dead) { const [c, t, more] = left(u, rack); L.push(row('Redundancy', say(c, t) + small(more))); }
  L.push(row('Power now', u.dead ? say('gone', own && !(u.self && u.by.length) ? 'Off' : 'Lost') : say('ok', 'Available')));
  const n = u.out ? '' : still(id, u, V[id] || {}); return `<div class="why"><h3>${lampEl(s.k)}${own ? 'Root cause' : 'Why it is in this state'}</h3><dl>${L.join('')}</dl>${own ? after(id, S) : ''}${n ? `<p class="note">${n}</p>` : ''}</div>${s.hot ? warm(id, S) : ''}`;
}
/* what a unit can still lose */
function left(u, rack) {
  if (u.dead) return ['gone', 'None left']; if (u.one) return ['mid', 'Reduced', `Only feed ${u.one} is left. If it goes too, the rack stops.`]; if (!u.spare) return ['mid', 'Reduced', 'There is no backup source.'];
  if (u.battery) return ['mid', 'At risk', !rack ? 'It stops when the battery is empty.' : u.weak.length > 1 ? 'Both feeds end when the batteries are empty.' : `Feed ${u.weak[0]} ends when the batteries are empty.`]; return u.gen ? ['mid', 'Reduced', 'Only the generator is left.'] : ['ok', 'Not affected'];
}
/* a unit without supply whose own reading has not followed yet. EKO-DT: and one that has no reading at all, so that nobody takes its state for one */
const still = (id, u, v) => { if (pointsFor(id).length && !Object.values(v).some(x => x != null)) return 'It has no readings in EKO. The state shown here follows from the connections.'; const x = num(v.Voltage) ?? num(v.OutputVoltage); return u.dead && !u.own && x > 50 ? `Its points in EKO still read ${Math.round(x)} V. The state shown here follows from the connections.` : ''; };
/* what follows from an origin, step by step: units of one kind and one state on one line */
const LEFT = { lost: ['no supply', 'no power'], battery: ['on battery'], fed: ['supplied from battery', 'part of the supply from battery'], one: ['one supply left', 'one feed left'], gen: ['from the generator'], none: ['running'] };
const leftOf = u => u.dead ? 'lost' : u.battery === 1 ? 'battery' : u.one || !u.spare ? 'one' : u.battery ? 'fed' : u.gen ? 'gen' : 'none';
function after(id, S) {
  const F = S.F, g = {}; let far = 0;
  for (const x in F.u) { const u = F.u[x], b = u.by.find(q => q[0] === id); if (!b || u.own && u.dead && !u.self) continue; const k = leftOf(u); if (k === 'gen' && T(x) !== 'ATS') { far++; continue; } (g[`${String(b[1]).padStart(2, '0')}|${isRack(x) ? 'RACK' : T(x)}|${k}`] ||= []).push(x); }
  const L = Object.entries(g).sort((a, b) => a[0] < b[0] ? -1 : 1); if (!L.length && !far) return ''; const kind = (t, n) => t === 'RACK' ? racksN(n) : `${n} ${low(n === 1 ? D.type[t]?.label : D.type[t]?.plural) || 'loads'}`;
  const item = ([q, ids]) => { const [step, t, k] = q.split('|'), rack = t === 'RACK', w = rack && k === 'fed' ? fedBy(F, ids) : rack && k === 'one' ? `on feed ${[...new Set(ids.map(x => F.u[x].one))].join(' or ')} only` : LEFT[k][rack ? 1 : 0] || LEFT[k][0]; return `<li><i>${+step}</i><span>${ids.length <= 2 ? ids.map(unitBtn).join(', ') : esc(kind(t, ids.length))}${small(w)}</span>${lampEl(k === 'gen' ? 'alt' : k === 'none' ? 'run' : k)}</li>`; };
  return `<ol>${L.slice(0, 9).map(item).join('')}${L.length > 9 ? `<li><i></i><span>and ${L.length - 9} more</span></li>` : ''}${far ? `<li><i></i><span>${far} units${small('supplied by the generator')}</span>${lampEl('run')}</li>` : ''}</ol>`;
}
/* a rack with power, but without cooling */
function warm(id, S) {
  const H = S.F.hot, wet = S[id].hot === 'liquid';
  return `<div class="why"><h3>${lampEl('alt')}${wet ? 'No liquid cooling' : 'No cold air'}</h3><dl>${row('Power now', S.F.u[id]?.dead ? say('gone', 'Lost') : say('ok', 'Available'))}${H.by.length ? origins(H.by) : ''}</dl><p class="note">${wet ? 'No coolant unit of this rack is running.' : 'No fan wall of this hall is cooling.'} The rack still has power, but it will get warm.</p></div>`;
}
function whyGroup(n, S) {
  const F = S.F, hit = n.ids.filter(id => F?.u[id]); if (!hit.length) return ''; const own = hit.filter(id => F.u[id].own), by = [...new Set(hit.flatMap(id => F.u[id].own ? [] : F.u[id].by.map(b => b[0])))], e = effects(S, n.ids);
  return `<div class="why"><h3>${lampEl(own.length ? 'fault' : e[0]?.[0] || 'alt')}${own.length ? own.length === 1 ? 'One of them is a root cause' : `${own.length} of them are root causes` : 'Affected by a fault'}</h3><dl>${own.length ? row('Own fault', own.slice(0, 4).map(unitBtn).join(', ') + (own.length > 4 ? ` and ${own.length - 4} more` : '')) : ''}${by.length ? origins(by) : ''}${e.length ? row('State', e.map(x => `<div>${esc(x[1])}</div>`).join('')) : ''}</dl></div>`;
}
function whyLine(L, S) {
  const F = S.F, gone = F ? L.filter(l => F.link[l.i] === LOST) : [], bat = F ? L.filter(l => F.link[l.i] === FROM_BATTERY) : []; if (!gone.length && !bat.length) return ''; const n = gone.length || bat.length;
  const by = [...new Set([...gone, ...bat].flatMap(l => { const u = F.u[l.a]; return F.link[l.i] === LOST && !u?.dead ? [l.b] : u ? u.own ? [l.a] : u.by.map(b => b[0]) : []; }))];
  return `<div class="why"><h3>${lampEl(gone.length ? 'lost' : 'fed')}${n < L.length ? `${n} of ${L.length} ${gone.length ? 'without supply' : 'supplied from battery'}` : gone.length ? 'No supply' : 'Supplied from battery'}</h3>${by.length ? `<dl>${origins(by)}</dl>` : ''}</div>`;
}
function what(w, S) {
  const n = (ids, one, many) => `${ids.length} ${ids.length === 1 ? one : many || one + 's'}`, chips = ids => `<span class="chips">${ids.slice(0, 6).map(x => `<button data-id="${esc(x)}">${esc(nameOf(x))}</button>`).join('')}${ids.length > 6 ? `<em>and ${ids.length - 6} more</em>` : ''}</span>`;
  const part = (r, t) => { const L = []; if (r.battery > 0) L.push(`${r.battery} UPS run${r.battery > 1 ? '' : 's'} on battery.`); if (r.gen) L.push('The generator takes over through the transfer switch.'); if (r.down.length) L.push(`<b>${n(r.down, 'rack')} lose${r.down.length > 1 ? '' : 's'} power.</b>`); if (r.one.length) L.push(`${n(r.one, 'rack')} run${r.one.length > 1 ? '' : 's'} on one feed.`); if (r.hot.length) L.push(`<b>${n(r.hot, 'rack')} lose${r.hot.length > 1 ? '' : 's'} cooling.</b>`); for (const [k, g] of Object.entries(r.rise.reduce((a, [x, , t]) => { (a[T(x) + '|' + Math.round(t * 100)] ||= []).push(x); return a; }, {}))) L.push(`${chips(g)} go${g.length > 1 ? '' : 'es'} to ${k.split('|')[1]} % of ${g.length > 1 ? 'their' : 'its'} rating.`); if (r.over.length) L.push(`<b>Overloaded:</b> ${chips(r.over)}`); if (r.starts.length) L.push(`Standby starts: ${chips(r.starts)}`); if (r.stops.length) L.push(`Stops: ${chips(r.stops)}`); if (!L.length) L.push(w.many || S.F.u.ATS?.spare !== false || !S.F.u.Diesel_Gen?.out ? 'No rack and no other unit is affected.' : 'No unit loses power, but the site has no backup source.'); return `<h4>${t}</h4><ul>${L.map(x => `<li>${x}</li>`).join('')}</ul>`; };
  return `<div class="what"><h3>If ${esc(w.name)} stop${w.many ? '' : 's'}</h3>${part(w.now, w.later ? 'At once, while the UPS batteries last' : 'At once')}${w.later ? part(w.later, 'After the batteries are empty') : ''}<p class="note">Worked out here from the design loads. Nothing is sent to EKO.</p></div>`;
}
export function groupHtml(n, A, S, V) {
  const t = n.t, ty = D.type[t] || {}, v = A.view(n, S);
  return `<header><div class="ph"><img src="${PIC(picOf(n.id))}" alt=""></div><div class="ti"><h2>${esc(n.name)}</h2><p>${n.ids.length} ${esc(low(ty.plural))}</p><p class="st" data-k="${v.k}">${lampEl(v.k)}${esc(v.ab || WORDS[v.k])}</p></div><button class="ib x" data-act="close" aria-label="Close">${UI.close}</button></header><section class="body">${whyGroup(n, S)}${A.what ? what(A.what, S) : ''}<p>${esc(ty.what || '')}</p><h3>Units <i>${n.ids.length}</i></h3><div class="lks">${n.ids.map(id => btn(id, S, `<span class="su">${esc(S[id].a || '')}</span>`)).join('')}</div><div class="acts"><button class="pri" data-act="expand">Show every unit</button><button data-act="what">${A.what ? 'Restore all of them' : 'What if all of them stop?'}</button></div></section>`;
}
export function lineHtml(l, S) {
  const L = l.links.map(i => D.links[i]), f = L[0], same = new Set(L.map(x => x.a)).size === 1 ? 'a' : new Set(L.map(x => x.b)).size === 1 ? 'b' : null, one = L.length === 1;
  return `<header><div class="ti"><h2>${one ? 'Connection' : `${L.length} connections`}</h2><p>${esc(relName(f))}</p></div><button class="ib x" data-act="close" aria-label="Close">${UI.close}</button></header><section class="body">${whyLine(L, S)}<h3>From</h3><div class="lks">${[...new Set(L.map(x => x.a))].slice(0, 12).map(id => btn(id, S)).join('')}</div><h3>To${same === 'a' && L.length > 1 ? ` <i>${L.length}</i>` : ''}</h3><div class="lks">${[...new Set(L.map(x => x.b))].slice(0, 12).map(id => btn(id, S)).join('')}${new Set(L.map(x => x.b)).size > 12 ? `<p class="note">and ${new Set(L.map(x => x.b)).size - 12} more</p>` : ''}</div><h3>Where it comes from</h3><p class="pf ${f.st}"><b>${STAT[f.st]}</b> ${source(f).replace(/\.$/, '')}${L.length > 2 ? `. The other ${L.length - 1} come from the same kind of source.` : L.length === 2 ? '. The other one comes from the same kind of source.' : ''}</p>${f.down || f.up ? `<h3>Points that pass along it</h3><dl class="kv one">${f.down ? `<div><dt>Downstream</dt><dd>${f.down.map(x => `<code>${esc(x)}</code>`).join(' ')}</dd></div>` : ''}${f.up ? `<div><dt>Upstream</dt><dd>${f.up.map(x => `<code>${esc(x)}</code>`).join(' ')}</dd></div>` : ''}</dl>` : ''}</section>`;
}
export function cmpHtml(c, S) {
  return `<header><div class="ti"><h2>Common source</h2><p>${esc(nameOf(c.a))} and ${esc(nameOf(c.b))}</p></div><button class="ib x" data-act="close" aria-label="Close">${UI.close}</button></header><section class="body"><h3>${c.near.length > 1 ? 'Nearest shared supplies' : 'Nearest shared supply'}</h3>${c.near.length ? `<div class="lks">${c.near.map(id => btn(id, S)).join('')}</div>` : '<p>They share no electrical supply.</p>'}${c.near.length > 1 ? '<p class="note">One on each side: losing one of them still leaves the other feed.</p>' : ''}<h3>Everything they share <i>${c.all.length}</i></h3><div class="lks">${c.all.map(id => btn(id, S)).join('')}</div><div class="acts"><button data-id="${esc(c.a)}">Back to ${esc(nameOf(c.a))}</button></div></section>`;
}
