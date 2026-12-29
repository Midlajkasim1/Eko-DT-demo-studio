import { D, load, E, T, nameOf, isRack, common, byType, pointsFor } from './data.js';
import { impact } from './engine.js';
import { designPoints, scenario } from './values.js';
import { scope } from './faults.js';
import { readAll, kpis, attention, kW, WORDS } from './state.js';
import { Stage } from './stage.js';
import { marks, curves } from './select.js';
import { unitHtml, groupHtml, lineHtml, cmpHtml, lampEl, where, low, relName, effects } from './inspector.js';
import { Overlay, translator } from './i18n.js';
import { view as nodeView, hurt, live as flows, LY } from './views/common.js';
import { eqFull } from './views/eq_full.js';
import { eqSimple } from './views/eq_simple.js';
import { sldFull } from './views/sld_full.js';
import { sldSimple } from './views/sld_simple.js';
import { batchScene } from './views/batch.js';
import { Eko } from './eko.js';
import { gate } from './gate.js';
import { icon, SYM, LAMP } from './symbols.js';
import { UI } from './icons.js';
import { esc } from './draw.js';
import { hex } from './color.js';
import { bbox } from './geom.js';
import logoDark from './logo-dark.svg';
import logoLight from './logo-light.svg';

/* R: the element that holds the frame (the page itself, or the inside of <eko-dc-schematic>).
   opts: network, base (where assets/ is), routing (own the address bar), gate (sign-in screen), values ('design' | 'host'), theme, drawing, detail, project, server, on(event, detail)
   EKO-DT: the 3D model is a third drawing beside the equipment and the single line, with a stage of its own (stages.model). T3: the model while it is
   the one showing; model: the same as soon as it is loaded */
export function createApp(R, opts = {}) {
  opts = { base: '', ...opts }; let T3 = null, model = null, gone = false; const stages = {}, off = [], bind = (t, e, f) => { t.addEventListener(e, f); off.push(() => t.removeEventListener(e, f)); }, $ = (s, r = R) => r.querySelector(s), $$ = (s, r = R) => [...r.querySelectorAll(s)];


const keyOf = k => 'eko.dc.v2.' + k, mem = { get(k, d) { try { return JSON.parse(localStorage.getItem(keyOf(k))) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(keyOf(k), JSON.stringify(v)); } catch { /* private window */ } } };
const A = { draw: 'eq', flat: 'eq', detail: mem.get('detail', 'full'), batch: null, sel: [], key: null, group: null, line: null, want: [], mode: 'near', fam: 'all', tab: 'overview', cmp: null, pick: false, what: null, fail: new Set(), empty: false, heat: '', off: new Set(mem.get('off', ['monitor'])), live: false, view: nodeView };
/* V: the points as they came. W: the same with the units that are out of service in a simulation (A.fail). S: what the drawing shows */
let S, V, W, stage, eko; const cache = {};
const BUILD = { 'eq-full': eqFull, 'eq-simple': eqSimple, 'sl-full': sldFull, 'sl-simple': sldSimple };

/* ---------------------------------------------------------------- drawing and level */
const sceneId = () => T3 ? '3d' : A.batch ? 'batch-' + A.batch : `${A.flat}-${A.detail}`;
function sceneOf(id) { return cache[id] ||= T3 ? heated(T3.scene()) : id.startsWith('batch') ? heated(batchScene(+id.slice(6))) : heated(BUILD[id]()); }
/* racks can be coloured by power or by inlet temperature */
const RAMP = ['#2C6FBF', '#2FA39A', '#8DBF4A', '#F0B429', '#E8663D', '#C62F4B'];
function ramp(x) { const p = Math.max(0, Math.min(.9999, x)) * (RAMP.length - 1), i = Math.floor(p), f = p - i, c = [i, i + 1].map(j => [1, 3, 5].map(q => parseInt(RAMP[j].slice(q, q + 2), 16))); return `rgb(${[0, 1, 2].map(q => Math.round(c[0][q] + (c[1][q] - c[0][q]) * f)).join(',')})`; }
const HEAT = { power: { name: 'Rack power', of: (s, id) => s.p == null ? null : s.p / (T(id) === 'RACKA' ? 60 : 20), lo: '0', hi: '20 kW, AI racks 60 kW' }, temp: { name: 'Rack inlet temperature', of: s => s.ti == null ? null : (s.ti - 18) / 10, lo: '18 °C', hi: '28 °C' } };
function heated(sc) { const v = sc.view; sc.view = (n, st) => { const r = v(n, st); if (A.heat && isRack(n.id) && n.ids.length === 1) { const x = HEAT[A.heat].of(st[n.id], n.id); r.h = x == null ? '' : ramp(x); } return r; }; sc.hurt = hurt; return sc; }
/* the connection of this drawing that carries most of the wanted ones */
function sameLine(want) { let best = null, most = 0; stage.lines.forEach((l, i) => { const n = l.links.filter(x => want.has(x)).length, q = n / (want.size + l.links.length - n); if (q > most) { most = q; best = i; } }); return best; }
/* a selected connection keeps its links, also where another drawing bundles them differently */
function lit() { if (A.line == null) return stage; stage.scene.drawn ||= new Set(stage.lines.flatMap(l => l.links)); return Object.create(stage, { lines: { value: stage.lines.map((l, i) => i === A.line ? { ...l, links: A.want } : l) } }); }
/* the pictures of what is selected */
function shown() { const at = (ids, n) => ids.flatMap(x => (stage.where.get(x) || []).slice(0, n)); if (A.cmp) { const m = marks(stage, A); return [...new Set([...m.sel, ...m.near, ...m.up, ...m.down])]; } return A.line != null ? at([...new Set(A.want.flatMap(i => [D.links[i].a, D.links[i].b]))], 1) : at(A.sel); }
function leaveRack() { if ($('#rack').hidden) return; if (window.EKO_DCS_RACK?.live) window.EKO_DCS_RACK.close(); $('#rack').hidden = true; }
/* what is selected, in one word */
const picked = () => A.cmp ? 'c' + A.cmp.a + A.cmp.b : A.line != null ? 'l' + A.line : A.sel.join();
/* the names of the 3D model are measured again: a hidden or translated name had another width */
function names() { if (!T3) return; for (const v of [...stage.nodes.values(), ...stage.groups || []]) if (v.l) v.l.w = 0; stage.dirty = true; }
/* the stage of the drawing that is wanted; the other one rests as it is. True when it changed. The model takes over only where it has a size to measure
   its view by: when it is ready while the page is left or hidden, late() brings it in as soon as the page is back */
function swap() {
  const m = A.draw === '3d' && (T3 || R.clientWidth) ? model : null, was = stage; $('#stage3').hidden = A.draw !== '3d'; R.classList.toggle('three', A.draw === '3d'); R.classList.toggle('loading', A.draw === '3d' && !m); stage = m ? stages.model : stages.flat; if (stage === was) return false;
  $('#tip').hidden = was.paused = was.el.hidden = true; was.el.classList.remove('asking', 'whatif'); T3 = m; stage.el.hidden = stage.paused = false; stage.flow = was.flow; stage.halt = was.halt; stage.S = S; stage.el.classList.toggle('asking', A.pick); stage.resize(); stage.theme(); names(); legend(true); return true;
}
/* the 3D model is loaded the first time it is asked for, its program and then the model itself. Until then its place says so */
async function getModel(o) {
  getModel.o = o; if (getModel.on) return; getModel.on = true; const el = $('#stage3'), say = h => { el.innerHTML = `<div id="wait" role="status">${h}</div>`; }; say('<p>Loading the 3D model…</p>');
  try {
    window.EKO_DCS_PARTS = { D, T, E, isRack, nameOf, esc, hex, LAMP, LY, view: nodeView, live: flows }; if (!window.EKO_DCS_MODEL) await script('assets/model3d.js'); if (!window.EKO_3D) await script('data/site.js'); const m = await window.EKO_DCS_MODEL(); if (gone) return;
    const st = stages.model = new m.Stage(el, on, m); st.names = mem.get('names', true); st.walls = mem.get('walls', true); st.paused = true; model = m;
  } catch (e) { if (!gone) say(`<p>The 3D model could not start here.</p><p>${esc(e.message)}</p><div class="acts"><button data-act="model">Try again</button></div>`); } finally { getModel.on = false; }
  late();
}
const late = () => { if (model && !T3 && A.draw === '3d' && R.clientWidth) show(getModel.o); };
function show(o = {}) {
  if (A.draw !== '3d') A.flat = A.draw; else if (!model) getModel(o);
  const want = A.line != null ? new Set(A.want) : null, other = swap(), id = sceneId(), first = stage.at === undefined, fresh = stage.scene?.id !== id || !!o.force;
  if (fresh || other) { stage.el.classList.remove('in'); if (fresh) { const sc = sceneOf(id); sc.id = id; insets(); stage.show(sc); mini.base = null; } else stage.paint(S); void stage.el.offsetWidth; stage.el.classList.add('in'); if (want) A.line = sameLine(want); }
  A.key = A.group && stage.scene.nodes.find(n => n.ids.length === A.group.ids.length && n.ids.every(x => A.group.ids.includes(x)))?.key || null;
  const none = !picked(), back = other && !first && !fresh && (none || stage.at === picked()); if (none && !$('#insp').hidden) insp(false); insets(); filters(); mark();
  /* back from the other stage with nothing new selected: it stands as it was left */
  if (o.near && T3) stage.reveal(o.near, 1); else if (back) { if (stage.fitted) stage.fit(null, 0); } else if (o.go) zoomTo(o.go, first ? 0 : 1); else { const k = shown(); if (k.length && k.length < 40 && !o.fit) { if (!T3 || first) stage.fit(null, 0); stage.reveal(k, 1, Math.min(.9, stage.viewOf(stage.bounds).k * 2.2)); } else stage.fit(null, o.ms ?? 0); }
  $$('#segDraw button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === A.draw)); $$('#segDetail button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === A.detail)); crumb(); hash(); panel(); if (other) mini.draw();
}
/* another drawing. The 3D model shows the racks of the batch that was open */
function draw(x) { const b = T3 ? null : A.batch; leaveRack(); A.batch = null; A.draw = x; show(x === '3d' && b && !picked() ? { near: D.ids.filter(q => isRack(q) && E(q).batch === b) } : {}); }
const wide = () => R.clientWidth > 640;
function insets() {
  const l = $('#legend'), i = $('#insp'), c = $('#corner'), f = $('#flt'), q = stage.inset = wide() ? { l: l.classList.contains('shut') ? 0 : l.offsetWidth + 14, r: i.hidden ? 50 : i.offsetWidth + (!T3 && A.detail === 'simple' ? 50 : 0), t: 46, b: A.heat ? 66 : A.batch && !f.hidden ? 44 : 0 } : { l: 0, t: 44, r: 0, b: i.hidden ? 0 : Math.min(R.clientHeight * .46, i.offsetHeight) };
  $('#crumb').style.maxWidth = f.style.maxWidth = wide() && !i.hidden ? R.clientWidth - 28 - i.offsetWidth + 'px' : ''; if (!f.hidden) { f.classList.remove('two'); if (f.offsetHeight > 62) f.classList.add('two'); q.t += f.offsetHeight + 8; } if ($('#note')) q.t += $('#note').offsetHeight + 8;   /* the units under it can be picked too */
  $('.frame').style.setProperty('--fl', f.hidden ? '0px' : f.offsetHeight + 8 + 'px'); $('.frame').style.setProperty('--pw', wide() && !i.hidden ? (lang === 'ar' ? -1 : 1) * i.offsetWidth + 'px' : '0px');
  if (lang === 'ar') [q.l, q.r] = [q.r, q.l || (wide() ? 120 : 0)];   /* the folded panel then sits over the lower right corner, where units stand */ c.style.insetInlineEnd = (wide() && !i.hidden ? i.offsetWidth + 14 : 14) + 'px'; row(); figures();
}

/* ---------------------------------------------------------------- places and path */
const PLACES = { 'eq-full': [['Utility', 20, 10, 420, 1560], ['Side A', 430, 40, 1040, 1940], ['Data hall 1', 1560, 40, 1580, 1370], ['Data hall 2', 1560, 1390, 1580, 380], ['Side B', 3230, 20, 1040, 1960], ['Liquid cooling', 1560, 1400, 1580, 640], ['Cooling plant', 1560, 1730, 2720, 560], ['Mechanical supply', 420, 1950, 1700, 680], ['Offices', 2300, 2230, 1990, 420]], 'sl-full': [['Utility', 20, 60, 1170, 900], ['IT power', 1180, 60, 1770, 870], ['Data hall 1', 1780, 60, 1170, 440], ['Data hall 2', 1780, 480, 1170, 440], ['Mechanical supply', 1180, 910, 1400, 670]] };
const MORE = `<button data-c="more" aria-haspopup="true" aria-expanded="false" hidden>More ${UI.down}</button>`;
function zoomTo(name, ms = 1) { if (T3) return stage.goTo(name, ms); const p = (PLACES[stage.scene.id] || []).find(q => q[0] === name); if (p) stage.fit({ x: p[1], y: p[2], w: p[3], h: p[4] }, ms, 14); }
/* the row over the drawing stays one line. Short of room its buttons stand closer together, and the places that still do not fit are listed behind "More" */
function row() {
  const c = $('#crumb'), m = $('[data-c=more]', c), fit = $('[data-c=fit]', c), cur = fit?.classList.contains('cur'), B = $$('button:not([data-c=more])', c), L = m ? B.slice(1) : $$('span,b', c), over = () => c.scrollWidth - c.clientWidth;
  overlay2?.seen(overlay2.mo.takeRecords());   /* its words in the other language first: they are longer */
  [...B, ...L].forEach(e => { e.hidden = false; }); if (m) m.hidden = true; c.style.removeProperty('--p'); c.classList.remove('near'); fit?.classList.add('cur');   /* the bold text is the widest */
  if (over() > 0) c.style.setProperty('--p', Math.max(6, 10 - Math.ceil(over() / 2 / B.length)) + 'px'); if (over() > 0) c.classList.add('near'); if (m && over() > 0) m.hidden = false; while (over() > 0 && L.length) L.pop().hidden = true;
  fit?.classList.toggle('cur', cur); if (!$('#places').hidden) places(!!m && !m.hidden);
}
/* the figures under the drawing stand on one line; short of room each name goes over its figure. In a very small place Cooling, PUE and Main boards leave,
   in that order: a number that is cut off could be read as another one */
function figures() {
  const b = $('#bar'), F = [...b.children], over = () => b.scrollWidth > b.clientWidth; overlay2?.seen(overlay2.mo.takeRecords()); b.classList.remove('two'); F.forEach(e => { e.hidden = false; });
  if (over()) b.classList.add('two'); for (const i of [-3, -4, -5]) if (over()) F.at(i).hidden = true;
}
function places(open) {
  const p = $('#places'), m = $('#crumb [data-c=more]'), list = open ? $$('#crumb [data-p]').filter(b => b.hidden).map(b => b.dataset.p) : []; m?.setAttribute('aria-expanded', !!open); if (!open) { p.hidden = true; return; }
  if (p.hidden || p.children.length !== list.length) p.innerHTML = list.map(n => `<button data-p="${esc(n)}">${esc(n)}</button>`).join(''); p.hidden = false; overlay2?.seen(overlay2.mo.takeRecords());
  const r = m.getBoundingClientRect(), f = $('.frame').getBoundingClientRect(); p.style.top = r.bottom - f.top + 5 + 'px'; p.style.left = Math.max(8, Math.min(f.width - p.offsetWidth - 8, (lang === 'ar' ? r.left : r.right - p.offsetWidth) - f.left)) + 'px';
}
function crumb() { path(); row(); }
function path() {
  const c = $('#crumb'), sel = A.sel.length === 1 ? A.sel[0] : null;
  if (T3) { c.innerHTML = `<button data-c="fit"${stage.fitted ? ' class="cur"' : ''}>Whole site</button>${stage.places.map(p => `<button data-p="${esc(p)}">${esc(p)}</button>`).join('')}${MORE}`; return; }
  if (A.batch) { const h = A.batch < 5 ? 1 : 2; c.innerHTML = `<button data-c="site">${UI.back} Whole site</button><span>Data hall ${h}</span><div class="bt">${(h === 1 ? [1, 2, 3, 4] : [5, 6, 7, 8]).map(b => `<button data-b="${b}" aria-pressed="${b === A.batch}">Batch ${b}</button>`).join('')}</div>${sel && isRack(sel) ? `<b>${esc(sel)}</b>` : ''}`; return; }
  if (A.detail === 'simple') { c.innerHTML = '<p>One picture for each group of equal units. Double-click a group to see every unit.</p>'; return; }
  c.innerHTML = `<button data-c="fit" class="cur">Whole site</button>${(PLACES[sceneId()] || []).map(p => `<button data-p="${p[0]}">${p[0]}</button>`).join('')}${MORE}`;
}
function hash() { if (!opts.routing) return; const h = '#' + (T3 ? A.sel.length === 1 ? A.sel[0] : '' : A.batch ? `batch/${A.batch}` : `${A.draw === 'eq' ? 'equipment' : 'single-line'}/${A.detail === 'full' ? 'every-unit' : 'simple'}`) + (!T3 && A.sel.length === 1 ? '/' + A.sel[0] : ''); if (location.hash !== h) history[hash.once ? 'pushState' : 'replaceState'](null, '', h); hash.once = true; }
function route() { const [a, b, c] = decodeURIComponent(location.hash.slice(1)).split('/'); A.group = null; if (T3) { const x = c || a; A.sel = x && D.eq.has(x) ? [x] : []; A.line = A.cmp = null; return; } if (a === 'batch' && +b >= 1 && +b <= 8) A.batch = +b; else { A.batch = null; if (a === 'single-line' || a === 'equipment') A.draw = a === 'equipment' ? 'eq' : 'sl'; if (b === 'simple' || b === 'every-unit') A.detail = b === 'simple' ? 'simple' : 'full'; } A.sel = c && D.eq.has(c) ? [c] : []; A.line = A.cmp = null; }

/* ---------------------------------------------------------------- selection */
let told = '';
const DRAWING = { '3d': '3d', eq: 'equipment', sl: 'single-line' }, drawOf = n => Object.keys(DRAWING).find(k => DRAWING[k] === n) || 'eq';
function tell() { const id = A.sel.length === 1 ? A.sel[0] : null, k = [id, A.sel.length, A.draw, A.detail, A.batch].join(); if (k === told) return; told = k; opts.on?.('change', { id, type: id ? T(id) : null, recordId: id ? E(id).rid || null : null, ids: A.sel.slice(), drawing: DRAWING[A.draw], detail: A.detail === 'full' ? 'every-unit' : 'simple', batch: A.batch }); }
function mark() { tell(); A.what = result(); const on = A.sel.length || A.line != null || A.cmp; const m = on ? marks(lit(), A) : null; stage.mark(m); stage.at = picked(); stage.el.classList.toggle('whatif', !!A.what); overlay(); }
/* a unit that a fault reaches opens with the fault, every other one with its direct connections */
function aim() { const hit = A.sel.some(id => S.F.u[id]); if (hit && A.mode === 'near') A.mode = 'fault'; else if (!hit && A.mode === 'fault') A.mode = 'near'; }
function pickId(id, o = {}) {
  if (A.pick && A.sel.length === 1 && id !== A.sel[0]) { const c = common(A.sel[0], id); A.pick = false; A.cmp = { a: A.sel[0], b: id, ...c }; A.line = null; note(); after(); const m = marks(stage, A); return stage.reveal([...new Set([...m.sel, ...m.near, ...m.up, ...m.down])]); }
  A.cmp = A.line = A.key = A.group = null; A.pick = false; note(); if (A.sel[0] !== id || A.sel.length !== 1) { A.sel = [id]; aim(); if (A.tab === 'points' && !pointsFor(id).length) A.tab = 'overview'; } after(o);
}
function after(o = {}) {
  insp(true); if (o.reveal && T3) stage.reveal(T(A.sel[0]) === 'HALL' ? racksOf(A.sel[0]) : A.sel, 1); else if (o.reveal) { let k = A.sel.flatMap(x => stage.where.get(x) || []); if (!k.length && A.batch) { A.batch = null; return show(); } if (T(A.sel[0]) === 'HALL' && !k.length) zoomTo(nameOf(A.sel[0]) === 'DATA_HALL_01' ? 'Data hall 1' : 'Data hall 2'); else if (k.length) stage.reveal([k[0]], 1, isRack(A.sel[0]) ? Math.max(1.1, stage.cam.k) : Math.min(.95, stage.viewOf(stage.bounds).k * 2)); }
  mark(); crumb(); hash();
}
const racksOf = hall => D.ids.filter(q => isRack(q) && E(q).hall === (hall.endsWith('1') ? 1 : 2));
function clear() { A.sel = []; A.key = A.group = A.line = A.cmp = null; A.pick = false; note(); insp(false); mark(); crumb(); hash(); }
/* on narrower screens the systems panel folds away while the details are open */
function fold(open) { const l = $('#legend'); if (open && R.clientWidth < 1760 && wide() && !l.classList.contains('shut')) { fold.on = true; l.classList.add('shut'); } else if (!open && fold.on) { fold.on = false; l.classList.remove('shut'); } }
function insp(open) { if (opts.panel === false) open = false; const i = $('#insp'); if (i.hidden === open) { i.hidden = !open; fold(open); insets(); if (stage.fitted && wide()) stage.fit(null, 1); else if (open) keep(); } if (open) panel(); }
/* the selected unit stays in view when the details open over it or the window gets smaller */
function keep(ms) { if (T3) return; const k = A.key ? [A.key] : A.sel.flatMap(x => (stage.where.get(x) || []).slice(0, 1)); if (k.some(covered)) stage.reveal(k, ms); }
function covered(k) { const n = stage.nodes.get(k)?.n, f = stage.free(), c = stage.cam, x = n && (n.x - c.x) * c.k, y = n && (n.y - c.y) * c.k; return !!n && (x < f.x || y < f.y || x + n.w * c.k > f.x + f.w || y + n.h * c.k > f.y + f.h); }
function panel() {
  const i = $('#insp'); if (i.hidden) return; A.what = result(); const y = panel.y ?? ($('.body', i)?.scrollTop || 0), key = [A.sel, A.key, A.line, A.tab, !!A.cmp].join();
  const g = A.group; i.innerHTML = A.cmp ? cmpHtml(A.cmp, S) : A.line != null ? lineHtml({ links: A.want }, S) : g && g.ids.length > 1 && g.t !== 'HALL' && A.sel.length > 1 ? groupHtml(g, A, S, W) : A.sel.length === 1 ? unitHtml(A.sel[0], A, S, W, A.live) : '';
  i.querySelectorAll('[data-w]').forEach(e => { e.style.width = e.dataset.w + '%'; }); if (panel.key === key) { const b = $('.body', i); if (b) b.scrollTop = y; } panel.key = key;
}
/* "What if this stops?" takes the selected units out of service here, only in the drawing: from then on everything shows the simulation, until they are restored */
function whatIf() { const out = !result(); A.sel.forEach(id => A.fail[out ? 'add' : 'delete'](id)); if (out) { A.tab = 'overview'; A.mode = 'fault'; } again(true); if (out) around(); }
function restore(ids) { if (ids) ids.forEach(id => A.fail.delete(id)); else A.fail.clear(); again(); }
function again(top) { refresh({ units: true, top }); }
/* the selected units and what the fault touches, all in view */
function around() { const m = marks(stage, A), k = [...new Set([...m.sel, ...m.up, ...m.down])]; if (k.length > 1) stage.reveal(k); }
/* what the selected units do when they stop, while they are out of service here; worked out once for each state */
function result() {
  const s = A.sel; if (!s.length || !s.every(id => A.fail.has(id))) return null; const k = [s, [...A.fail], A.empty, S.F.roots].join('|');
  if (result.k !== k) { result.k = k; result.r = { ...impact(s, { V, empty: A.empty, out: new Set([...A.fail].filter(id => !s.includes(id))) }), many: s.length > 1, name: s.length > 1 ? A.group?.name || `${s.length} units` : nameOf(s[0]) }; } return result.r;
}
/* the clipboard API only exists on https and localhost; an on-premises address such as http://eko-server needs the older way */
function copyText(t) { if (navigator.clipboard && isSecureContext) return navigator.clipboard.writeText(t); const a = Object.assign(document.createElement('textarea'), { value: t }); a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
function note(t) { const n = $('#note'); if (!t) stage.el.classList.remove('asking'); if (!t && !n) return; if (t) (n || $('.frame').appendChild(Object.assign(document.createElement('div'), { id: 'note' }))).innerHTML = t; else n.remove(); insets(); if (stage.fitted) stage.fit(null, 1); }

const on = {
  pick(h, e) {
    if (!h) return A.pick ? null : A.sel.length || A.line != null || A.cmp ? clear() : null;
    if (h.go) return pickId(h.go); if (h.line != null) { if (A.pick) return; const l = stage.lines[h.line]; if (!l.links.length) return; A.sel = []; A.cmp = A.key = A.group = null; A.line = h.line; A.want = l.links; insp(true); mark(); hash(); return; }
    const n = stage.nodes.get(h.key).n; if (n.ids.length > 1 && n.t !== 'HALL') { if (A.pick) return pickId(n.ids[0]); A.cmp = A.line = null; A.sel = n.ids.slice(); A.key = h.key; A.group = n; A.tab = 'overview'; aim(); insp(true); mark(); hash(); } else pickId(n.id);
  },
  open(key) { const n = stage.nodes.get(key).n; if (T3) return isRack(n.id) ? rack3d(n.id) : stage.reveal([key], 1, true); if (n.ids.length > 1 && n.t !== 'HALL') return expand(n); const id = n.id, t = T(id); if (isRack(id)) return A.batch ? rack3d(id) : goBatch(E(id).batch, id); if (t === 'PDU') return goBatch(E(D.out.get(id)[0].b).batch, id); if (t === 'HALL') { A.detail = 'full'; A.batch = null; A.sel = [id]; return show({ go: 'Data hall ' + id.slice(-1) }); } stage.reveal([key], 1, Math.max(stage.cam.k * 1.6, 1)); },
  hover(h, p, fresh) { tip(h, p, fresh); }, leave() { $('#tip').hidden = true; }, cam() { mini.draw(); const f = $('#crumb [data-c=fit]'); if (f && f.classList.contains('cur') !== !!stage?.fitted) f.classList.toggle('cur', !!stage?.fitted); }
};
function expand(n) { A.detail = 'full'; mem.set('detail', 'full'); A.batch = null; const ids = n.ids; A.sel = ids.length === 1 ? ids : []; A.key = A.group = A.line = null; show(); if (!A.sel.length) insp(false); const k = ids.flatMap(x => (stage.where.get(x) || []).slice(0, 1)); stage.fit(null, 0); stage.fit(bbox(k.map(q => stage.nodes.get(q).n)), 1, 80, 1.1); }
function goBatch(b, id) { if (T3) { const r = D.ids.filter(q => isRack(q) && E(q).batch === b); A.line = A.cmp = A.group = null; if (!id) { A.sel = r; insp(false); } mark(); hash(); return stage.reveal(r, 1); } A.batch = b; A.sel = id ? [id] : []; A.line = A.cmp = A.group = null; if (!id) insp(false); show({ fit: true }); if (id) insp(true); }
async function rack3d(id) { const el = $('#rack'); el.hidden = false; el.innerHTML = '<div class="load">Loading the rack model…</div>'; try { if (!window.EKO_DCS_RACK) await script('assets/rack3d.js'); if (el.hidden) return; window.EKO_DCS_RACK.open(el, { base: opts.base, id, type: T(id), S: () => S[id], V: () => W[id] || {}, refs: E(id).refs, where: where(id), dark: R.dataset.theme !== 'light', close: () => { el.hidden = true; el.innerHTML = ''; stage.paused = false; }, icons: UI, unit: x => { pickId(x, { reveal: true }); } }); stage.paused = true; } catch (e) { el.innerHTML = `<div class="load">The 3D rack could not start here. ${esc(e.message)}<button data-act="r3close">Close</button></div>`; } }
const script = src => new Promise((ok, no) => { if (INLINE && window.EKO_DCS_INLINE?.[src]) { (0, eval)(window.EKO_DCS_INLINE[src]()); return ok(); } const s = document.createElement('script'); s.src = opts.base + src; s.onload = ok; s.onerror = () => no(new Error(`The file ${src} is missing.`)); document.head.append(s); });

/* ---------------------------------------------------------------- hover, legend, filters */
function tip(h, [x, y], fresh) {
  const t = $('#tip'); if (!h || h.go || stage.el.classList.contains('pan')) { t.hidden = true; return; }
  if (fresh || t.hidden) { if (h.key) { const n = stage.nodes.get(h.key).n, v = stage.scene.view(n, S); t.innerHTML = `<b>${esc(n.ids.length > 1 ? n.name : nameOf(n.id))}</b><span data-k="${v.k}">${lampEl(v.k)}${esc(n.ids.length > 1 ? WORDS[v.k] : S[n.id].w || WORDS[v.k])}</span><small>${esc([v.a, v.b].filter(Boolean).join(', '))}</small>${blame(n.ids)}`; } else { const L = stage.lines[h.line].links.map(i => D.links[i]), u = k => { const s = [...new Set(L.map(l => l[k]))]; return s.length === 1 ? nameOf(s[0]) : `${s.length} ${low(D.type[T(s[0])]?.plural || 'Units')}`; }; if (!L.length) { t.hidden = true; return; } t.innerHTML = `<b>${esc(u('a'))} to ${esc(u('b'))}</b><small>${esc(relName(L[0]))}</small>`; } t.hidden = false; }
  const r = t.getBoundingClientRect(), o = stage.el.getBoundingClientRect(), f = $('.frame').getBoundingClientRect(); t.style.left = Math.min(o.left - f.left + x + 16, f.width - r.width - 10) + 'px'; t.style.top = Math.min(o.top - f.top + y + 18, f.height - r.height - 10) + 'px';
}
/* which fault a unit suffers from */
function blame(ids) { const r = [...new Set(ids.flatMap(id => { const u = S.F.u[id]; return u && !(u.own && u.dead) ? u.by.map(b => b[0]) : []; }))]; return r.length ? `<em>${r.length === 1 ? `Root cause: ${esc(nameOf(r[0]))}` : `Root causes: ${esc(r.slice(0, 3).map(nameOf).join(', '))}`}</em>` : ''; }
const SYS = [['electrical', 'Electrical distribution', [['A', 'Feed A'], ['B', 'Feed B'], ['M', 'Mechanical supply'], ['X', 'Backup']]], ['cooling', 'Mechanical cooling', [['gs', 'Glycol out'], ['gr', 'Glycol back'], ['air', 'Air']]], ['liquid', 'Liquid cooling', [['ls', 'Coolant to AI racks']]], ['it', 'IT equipment', []], ['operational', 'Operational dependencies', [['pair', 'Duty and standby'], ['ld', 'Standby path']]], ['monitor', 'Monitoring relationships', [['rd', 'Reading']]]];
const STATES = [['run', 'Normal'], ['standby', 'Standby'], ['alt', 'Attention'], ['one', 'One feed'], ['battery', 'On battery'], ['off', 'Stopped'], ['alarm', 'Alarm'], ['none', 'No data'], ['fault', 'Root cause'], ['lost', 'No supply'], ['fed', 'From battery']], AFTER = [['lost', 'No supply'], ['bat', 'Battery supply'], ['second', 'Remaining path']];
function legend(keep) {
  const l = $('#legend'); if (!keep) l.classList.toggle('shut', mem.get('legend', R.clientWidth < 1700));
  l.innerHTML = `<button class="lh" data-act="legend" aria-expanded="${!l.classList.contains('shut')}">${UI.layers}<span>Systems and lines</span></button><div class="lb">${(T3?.legend || SYS).map(([k, n, ls]) => `<div class="sy1"><label><input type="checkbox" data-sys="${k}" ${A.off.has(k) ? '' : 'checked'}><span class="sw"></span>${n}</label>${ls.map(([s, t]) => `<div class="lr">${sample(s)}<span>${t}</span></div>`).join('')}</div>`).join('')}${S.F.roots.length ? `<div class="sy1"><b>After a fault</b>${AFTER.map(([s, t]) => `<div class="lr">${sample(s)}<span>${t}</span></div>`).join('')}</div>` : ''}<div class="sts"><h4>Status</h4>${STATES.map(([k, t]) => `<div class="lr" data-k="${k}">${lampEl(k)}<span>${t}</span></div>`).join('')}</div></div>`;
}
const sample = s => T3 ? T3.sample(s) : AFTER.some(x => x[0] === s) ? `<svg class="smp trace" viewBox="0 0 46 14"><g class="net st-A"><path class="cs ${s}" d="M3 7h40"/><path class="ou ${s}" d="M3 7h40"/></g></svg>` : s === 'air' ? '<svg class="smp" viewBox="0 0 46 14"><path class="rb" d="M0 1h38l7 6-7 6H0z"/><path class="ch" d="M10 3l5 4-5 4M24 3l5 4-5 4"/></svg>' : `<svg class="smp" viewBox="0 0 46 14"><g class="net st-${s}"><path class="ou" d="M3 7h40"/>${/^(B|gs|gr|ls)$/.test(s) ? '<path class="in" d="M3 7h40"/>' : ''}</g></svg>`;
function filters() { for (const [k] of SYS) stage.el.dataset['no' + k] = A.off.has(k) ? '1' : ''; stage.regroup?.(); overlay(); }
/* readings are drawn only when asked for: they would double the number of lines */
function overlay() { if (!stage.scene || T3) return; const on = !A.off.has('monitor') && !A.sel.length && A.line == null && !A.cmp; const L = on ? D.links.filter(l => l.kind === 'monitor' || l.kind === 'glycol' && l.st === 'ref') : []; if (on) stage.tmp2.innerHTML = curves(stage, L); else if (!A.sel.length && A.line == null && !A.cmp) stage.tmp2.innerHTML = ''; }

/* ---------------------------------------------------------------- figures, map */
function bar() {
  const k = kpis(S), f = [['IT load', kW(k.it), 'Sum of the 240 racks', k.of], ['Main boards', kW(k.facility), 'MDB_A, MDB_B and MDB_C together, after the transformer'], ['PUE', k.pue ? k.pue.toFixed(2) : '–', 'Main boards divided by IT load'], ['Cooling', kW(k.cool), 'Sum of the chillers', k.coolOf], ['Racks on both feeds', k.both == null ? '–' : `${k.both} of ${k.racks}`, 'Feed A and feed B available']];
  $('#bar').innerHTML = (A.fail.size ? '<div class="sc" title="Worked out here from the units that are out of service in this simulation"><span>Scenario result</span></div>' : '') + f.map(([n, v, t, of]) => `<div title="${t}"><span>${n}</span><b>${v}</b>${of ? `<small>${of}</small>` : ''}</div>`).join('') + `<button id="att" class="${k.attention ? 'on' : ''}" ${k.attention ? '' : 'disabled'}><span>Needs attention</span><b>${k.attention ?? '–'}</b></button>`; figures();
}
const mini = {
  draw() {
    const c = $('#mini'), sc = stage.scene; if (!sc || T3) return; const all = stage.cam.k <= stage.viewOf(stage.bounds, 12).k * 1.12; if (all !== this.off) { this.off = all; c.classList.toggle('off', all); } if (all || c.offsetParent === null) return; const b = stage.bounds, d = 2, W = c.width = 220 * d, H = c.height = 132 * d, k = Math.min((W - 12) / b.w, (H - 12) / b.h), ox = (W - b.w * k) / 2 - b.x * k, oy = (H - b.h * k) / 2 - b.y * k, g = c.getContext('2d'); this.t = { k: k / d, ox: ox / d, oy: oy / d };
    if (!this.base || this.id !== sc.id + R.dataset.theme) { this.id = sc.id + R.dataset.theme; const o = this.base = document.createElement('canvas'); o.width = W; o.height = H; const q = o.getContext('2d'), cs = getComputedStyle(R), v = n => cs.getPropertyValue(n).trim(); q.setTransform(k, 0, 0, k, ox, oy); q.strokeStyle = v('--bd2'); q.lineWidth = 1.5 / k; for (const z of sc.zones) if (z.frame !== false && z.h) q.strokeRect(z.x, z.y, z.w, z.h); for (const l of stage.lines) if (/^(A|B|main|bus|gs|M)$/.test(l.st)) { q.strokeStyle = v({ A: '--a', B: '--b', gs: '--gl', M: '--m' }[l.cls === 'ba' ? 'A' : l.cls === 'bb' ? 'B' : l.st] || '--t3'); q.globalAlpha = .7; q.lineWidth = 1.6 / k; q.beginPath(); l.pts.forEach((p, i) => i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1])); q.stroke(); } q.globalAlpha = 1; q.fillStyle = v('--t2'); for (const n of sc.nodes) if (n.kind !== 'tag') q.fillRect(n.x + n.w * .12, n.y, n.w * .76, n.kind === 'pic' ? n.ph || n.h : n.h); }
    g.drawImage(this.base, 0, 0); const f = stage.free(), m = stage.cam, x = (m.x + f.x / m.k) * k + ox, y = (m.y + f.y / m.k) * k + oy, w = f.w / m.k * k, h = f.h / m.k * k; g.strokeStyle = getComputedStyle(R).getPropertyValue('--acc'); g.lineWidth = 3; g.fillStyle = 'rgba(41,168,223,.14)'; const l = Math.max(2, x), u = Math.max(2, y), rw = Math.min(W - 2, x + w) - l, rh = Math.min(H - 2, y + h) - u; if (rw > 0 && rh > 0) { g.fillRect(l, u, rw, rh); g.strokeRect(l, u, rw, rh); }
  },
  to(e) { const r = $('#mini').getBoundingClientRect(), t = this.t, wx = (e.clientX - r.left - t.ox) / t.k, wy = (e.clientY - r.top - t.oy) / t.k, f = stage.free(), k = stage.cam.k; stage.fitted = false; stage.to({ k, x: wx - (f.x + f.w / 2) / k, y: wy - (f.y + f.h / 2) / k }, 0); }
};

/* ---------------------------------------------------------------- search */
const find = {
  list: null, i: 0,
  open() { $('#find').hidden = false; const q = $('#q'); q.value = ''; q.focus(); this.run(''); }, close() { $('#find').hidden = true; stage.el.focus({ preventScroll: true }); },
  run(q) {
    this.list ||= [...D.eq.keys()].map(id => { const e = E(id), ty = D.type[e.t] || {}; return { id, n: nameOf(id).toLowerCase().replace(/[_-]+/g, ' '), h: [id, nameOf(id), ty.label, ty.plural, overlay2?.tr(ty.label || ''), e.rid, e.side ? 'side ' + e.side : '', e.duty, where(id)].filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g, ' ') }; });
    const w = q.toLowerCase().replace(/[_-]+/g, ' ').trim(), t = w.split(/\s+/).filter(Boolean); let r;
    if (!t.length) { r = ['UPS_A_01', 'PDU_A1_01', 'CHILLER_01', 'CDU_1_01', 'FCW_01', 'RACK-DH1-R1-01', 'RACK-DH2-R1-01', 'MDB_C'].map(id => ({ id })); $('#hits').dataset.t = 'Examples'; } else { const part = (x, k) => /^\d+$/.test(k) ? x.n.split(' ').some(q => /^\d+$/.test(q) && +q === +k) : x.n.includes(k), no = t.filter(k => /^\d+$/.test(k)), order = x => { const q = x.n.split(' '); let i = 0; return t.every(k => { while (i < q.length && !(/^\d+$/.test(k) && /^\d+$/.test(q[i]) ? +q[i] === +k : q[i].includes(k))) i++; return i++ < q.length; }); };   /* "chiller 3" means CHILLER_03, before any record ID with a 3 in it */
      r = this.list.filter(x => t.every(k => x.h.includes(k) || part(x, k))).map(x => ({ id: x.id, s: (x.n === w ? 0 : x.n.startsWith(w) ? 1 : order(x) ? 1.4 : t.every(k => part(x, k)) ? 1.6 : x.n.includes(w) ? 2 : no.length && no.every(k => part(x, k)) ? 2.6 : 4) + (isRack(x.id) ? .5 : 0) })).sort((a, b) => a.s - b.s || a.id.localeCompare(b.id, 'en', { numeric: true })); $('#hits').dataset.t = r.length ? `${r.length} found` : 'Nothing found'; }
    this.r = r.slice(0, 40); this.i = 0; this.draw();
  },
  draw() { $('#hits').innerHTML = `<small>${$('#hits').dataset.t}</small>` + this.r.map((x, i) => `<button role="option" aria-selected="${i === this.i}" data-hit="${esc(x.id)}">${icon(T(x.id))}<b>${esc(nameOf(x.id))}</b><span>${esc(D.type[T(x.id)]?.label || E(x.id).note || '')}</span><em>${esc(where(x.id))}</em>${lampEl(S[x.id]?.k || 'none')}</button>`).join('') + (this.r.length ? '' : '<p>Try a name such as UPS_A_01, a type such as chiller, or part of a record ID.</p>'); $('#hits [aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); },
  move(d) { this.i = (this.i + d + this.r.length) % Math.max(1, this.r.length); this.draw(); }, go(id) { id ||= this.r[this.i]?.id; if (!id) return; this.close(); if (A.batch && !stage.where.has(id)) { A.batch = null; A.sel = [id]; A.line = A.cmp = A.group = null; aim(); show(); insp(true); } else pickId(id, { reveal: true }); }
};

/* ---------------------------------------------------------------- menu, connection, theme */
function theme(t) { R.dataset.theme = t; mem.set('theme', t); $('.logo').innerHTML = t === 'light' ? logoLight : logoDark; $('#btnTheme').innerHTML = t === 'light' ? UI.moon : UI.sun; stage?.theme(); if (stage?.scene) { mini.base = null; mini.draw(); } }
function menu(open) {
  const m = $('#menu'); if (!open) { m.hidden = true; return; }
  m.innerHTML = `<h4>Colour the racks by</h4><div class="seg sm" data-heat>${[['', 'Off'], ['power', 'Power'], ['temp', 'Temperature']].map(([k, n]) => `<button data-v="${k}" aria-pressed="${A.heat === k}">${n}</button>`).join('')}</div><label><input type="checkbox" id="mFlow" ${stage.flow ? 'checked' : ''}><span class="sw"></span>Moving flows</label>${T3 ? `<label><input type="checkbox" id="mNames" ${stage.names ? 'checked' : ''}><span class="sw"></span>Names and values</label><label><input type="checkbox" id="mWalls" ${stage.walls ? 'checked' : ''}><span class="sw"></span>Walls</label>` : ''}<hr>${opts.values === 'host' || opts.only ? '' : `<button data-m="eko">${A.live ? 'Connection to EKO' : 'Connect to EKO'}</button>`}<button data-m="full">Full screen</button>${opts.routing ? `<button data-m="lang" lang="${lang === 'ar' ? 'en' : 'ar'}">${lang === 'ar' ? 'English' : 'العربية'}</button>` : ''}<button data-m="keys">Keyboard shortcuts</button><button data-m="about">About this drawing</button>${opts.gate ? '<hr><button data-m="out">Sign out</button>' : ''}`;
  m.hidden = false; const r = $('#btnMore').getBoundingClientRect(), f = $('.frame').getBoundingClientRect(); m.style.insetInlineEnd = Math.max(8, lang === 'ar' ? r.left - f.left : f.right - r.right) + 'px'; m.style.top = r.bottom - f.top + 8 + 'px';
}
function heatKey() { let h = $('#heat'); if (!A.heat) return h?.remove(); h ||= $('.frame').appendChild(Object.assign(document.createElement('div'), { id: 'heat' })); const q = HEAT[A.heat]; h.innerHTML = `<b>${q.name}</b><i></i><span>${q.lo}</span><span>${q.hi}</span>`; $('i', h).style.background = `linear-gradient(90deg,${RAMP.join(',')})`; }
function dialog(html) { const d = $('#dlg'); d.innerHTML = `<div class="box" role="dialog" aria-modal="true">${html}</div>`; d.hidden = false; $('input,button', d)?.focus(); }
function connectBox(msg = '') {
  const file = location.protocol === 'file:', c = mem.get('eko', { base: file ? 'http://localhost:8080' : location.origin, proj: '' }), r = eko?.report;
  dialog(`<h2>${A.live ? 'Connected to EKO' : 'Connect to EKO'}</h2>${A.live ? `<p>${r.equip} of ${r.equipAll} units and ${r.points.toLocaleString('en-US')} of ${r.pointsAll.toLocaleString('en-US')} points matched by name.${eko.watch ? ' Changes arrive every few seconds.' : ' EKO did not accept a watch, so all points are read again every 15 seconds.'}</p>${r.missingEquip.length ? `<details><summary>${r.missingEquip.length} unit${r.missingEquip.length > 1 ? 's' : ''} not found in EKO</summary><p class="mis">${r.missingEquip.map(esc).join(', ')}</p></details>` : ''}${r.missingPoints.length ? `<details><summary>${r.missingPoints.length} points not found</summary><p class="mis">${r.missingPoints.slice(0, 200).map(esc).join(', ')}</p></details>` : ''}<div class="acts"><button data-act="design">Go back to design values</button><button class="pri" data-act="dclose">Close</button></div>`
    : `<p>Every value and status then comes from your EKO points. The schematic only reads; it never writes.</p>${file ? '<p class="warn">This copy is opened from a folder, and browsers do not let such a page read a server. Install the EKO extension from the <b>EKO Extension</b> folder and open the schematic from the EKO menu; it then connects by itself.</p>' : ''}<label>Server<input id="ekBase" value="${esc(c.base)}" spellcheck="false"></label><label>Project<input id="ekProj" value="${esc(c.proj)}" placeholder="for example dataCenter" spellcheck="false"></label><p class="msg" id="ekMsg">${esc(msg)}</p><div class="acts"><button data-act="dclose">Cancel</button><button class="pri" data-act="connect">Connect</button></div>`}`);
}
async function connect(cfg, quiet) {
  const m = t => { const e = $('#ekMsg'); if (e) e.textContent = t; }; m('Connecting…'); source('Connecting…', 'wait');
  try { eko ||= new Eko({ data: v => { if (!A.live) return; V = v; refresh(); fresh(); }, lost: () => { if (A.live) lost(); } }); A.live = true; const r = await eko.connect(cfg); mem.set('eko', cfg); $('#dlg').hidden = true; V = eko.V; refresh(); fresh(); if (r.missingEquip.length || r.missingPoints.length) console.info('EKO: not found', r.missingEquip, r.missingPoints); }
  catch (e) { A.live = false; eko?.close(); design(); const t = /Failed to fetch|NetworkError/.test(e.message) ? 'The browser could not reach that server from this page.' : e.message; if ($('#ekMsg')) m(t); else if (!quiet) connectBox(t); }
}
/* another language is laid over the page (i18n.js); English needs none of this */
let lang = 'en', overlay2 = null;
async function setLang(l) {
  l = /^ar/i.test(l || '') ? 'ar' : 'en'; setLang.want = l; if (l === lang) return; if (l === 'ar' && !window.EKO_DCS_AR) try { await script('assets/lang/ar.js'); } catch (e) { return console.warn('EKO schematic: ' + e.message + ' The interface stays in English.'); }
  if (setLang.want !== l || lang === l) return; overlay2?.off(); overlay2 = null; lang = l; R.dataset.lang = l; if (l === 'ar') { overlay2 = new Overlay(R, translator(window.EKO_DCS_AR, id => D.eq.has(id))); overlay2.on(); }
  find.list = null; if (opts.routing) mem.set('lang', l); insets(); if (stage.fitted) stage.fit(null, 0); else if (A.sel.length) stage.reveal(A.sel.flatMap(x => stage.where.get(x) || []), 0); names(); mini.draw(); opts.on?.('language', { language: l });
}
/* a lost connection must never look live: the flows stop and the drawing says how old its values are */
let last = null; const hms = d => d.toLocaleTimeString('en-GB');
function fresh(at) { last = at || new Date(); stage.halt = false; $('#lost')?.remove(); source(`${opts.values === 'host' ? 'Live' : 'Live from EKO'}, ${hms(last)}`, 'live'); }
function lost() { stage.halt = true; stage.dirty = true; source('Connection lost', 'bad'); const n = $('#lost') || $('.frame').appendChild(Object.assign(document.createElement('div'), { id: 'lost' })); n.setAttribute('role', 'alert'); n.innerHTML = `<b>Connection to EKO lost</b><span>${last ? `These are the values of ${hms(last)}.` : 'No values received yet.'}${opts.values === 'host' ? '' : ' Trying again every few seconds.'}</span>`; }
function design() { stage.halt = false; $('#lost')?.remove(); A.live = false; eko?.close(); V = designPoints(); refresh(); source('Design values', ''); }
function source(t, c) { const b = $('#btnSrc'); b.className = 'src ' + c; $('span', b).textContent = t; }
function values() { const sim = { out: A.fail, empty: A.fail.size > 0 && A.empty, base: V }; W = A.fail.size ? scenario(V, sim) : V; S = readAll(W, sim); }
/* o.units: the simulation changed. The marks, the key and the map follow only when the faults changed: new readings come every few seconds */
let sign = [[], 0, 0, 0, false, false].join();
function refresh(o = {}) {
  values(); if (o.units && A.empty && !stores()) { A.empty = false; values(); } panel.y = o.top ? 0 : $('#insp .body')?.scrollTop || 0;
  const F = S.F, k = [F.roots, Object.keys(F.u).length, F.link.reduce((a, x, i) => a + x * (i + 1), 0), F.hot.air.length + F.hot.liquid.length, F.sim, F.empty].join(), other = k !== sign; sign = k;
  if (o.units || other) aim(); if (F.roots.length || other) faults(); stage.paint(S); bar(); if (other) { legend(true); mini.base = null; mini.draw(); } if (other || o.units) mark(); if (!$('#insp').hidden) panel(); panel.y = null;
}
/* does the simulation leave a UPS on its battery? only then the batteries can be charged or empty */
const stores = () => Object.entries(S.F.u).some(([id, u]) => /^(UPS|UPSC|HUPS)$/.test(T(id)) && !u.own && (u.battery === 1 || u.dead));
/* the bar that says what happened: the root causes, what follows from them, and the way back out of a simulation */
function faults() {
  const b = $('#flt'), r = S.F.roots, sim = A.fail.size > 0, on = sim || r.some(id => T(id) !== 'GEN' && !isRack(id)), h = b.hidden ? 0 : b.offsetHeight; b.hidden = !on;
  if (on) {
    /* more than four, in a narrow window more than two: those of one kind and one side together */
    const sets = r.length > (R.clientWidth > 1100 ? 4 : 2) ? Object.values(r.reduce((a, id) => { const e = E(id); (a[e.t + (e.side || '') + (A.fail.has(id) ? 1 : 0)] ||= []).push(id); return a; }, {})) : r.map(id => [id]), name = q => q.length === 1 ? nameOf(q[0]) : `${q.length} ${low(D.type[T(q[0])].plural)}${E(q[0]).side ? `, side ${E(q[0]).side}` : ''}`;
    const html = `<div class="hd"><i>${sim ? 'Simulation' : 'Fault'}</i>${r.length > 1 ? 'Root causes' : 'Root cause'}</div>${sets.slice(0, 5).map(q => `<span class="rt"><button data-root="${esc(q.join())}">${lampEl('fault')}${esc(name(q))}</button>${q.every(id => A.fail.has(id)) ? `<button data-back="${esc(q.join())}" aria-label="Restore" title="Restore">${UI.close}</button>` : ''}</span>`).join('')}${sets.length > 5 ? `<span>and ${sets.length - 5} more</span>` : ''}<div class="ef">${effects(S).map(([k, t]) => `<span data-k="${k}">${lampEl(k)}${esc(t)}</span>`).join('') || '<span>No other unit loses power.</span>'}</div>${sim ? `<div class="cl">${stores() ? `UPS batteries<div class="seg sm" data-bat role="group" aria-label="UPS batteries"><button data-v="0" aria-pressed="${!A.empty}">Charged</button><button data-v="1" aria-pressed="${A.empty}">Empty</button></div>` : ''}<button data-act="all">${r.length > 1 ? 'Restore all' : 'Restore'}</button></div>` : ''}`;
    if (html !== faults.html) b.innerHTML = faults.html = html;
  }
  insets(); if (h !== (on ? b.offsetHeight : 0) && stage.fitted) stage.fit(null, 1);
}

/* ---------------------------------------------------------------- start */
/* EKO-DT: the page around the drawing takes it out and puts it back when it draws itself again, and a browser then scrolls it to the top: where it was scrolled to */
const scrolled = new WeakMap();
const KEYS = new Set(['/', '+', '=', '-', '0', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 's', 'e', 'escape']);
function events() {
  $('#segDraw').onclick = e => { const b = e.target.closest('button'); if (b) draw(b.dataset.v); };
  $('#segDetail').onclick = e => { const b = e.target.closest('button'); if (!b) return; leaveRack(); A.batch = null; A.detail = b.dataset.v; mem.set('detail', A.detail); if (A.sel.length > 1) { A.sel = []; A.group = null; insp(false); } show(); };
  $('#btnFind').onclick = () => find.open(); $('#btnSrc').onclick = () => opts.values === 'host' || opts.only ? 0 : connectBox(); $('#btnTheme').onclick = () => theme(R.dataset.theme === 'light' ? 'dark' : 'light'); $('#btnMore').onclick = e => { e.stopPropagation(); menu($('#menu').hidden); };
  $('#q').oninput = e => find.run(e.target.value); $('#q').onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); find.move(1); } if (e.key === 'ArrowUp') { e.preventDefault(); find.move(-1); } if (e.key === 'Enter') find.go(); };
  $('#hits').onclick = e => { const b = e.target.closest('[data-hit]'); if (b) find.go(b.dataset.hit); };
  $('#crumb').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c === 'more') return places($('#places').hidden); if (b.dataset.p) zoomTo(b.dataset.p); else if (b.dataset.b) { A.sel = []; goBatch(+b.dataset.b); } else if (b.dataset.c === 'site') { A.batch = null; show(); } else stage.fit(null, 1); };
  $('#legend').onclick = e => { if (e.target.closest('[data-act=legend]')) { const s = $('#legend').classList.toggle('shut'); fold.on = false; mem.set('legend', s); e.target.closest('button').setAttribute('aria-expanded', !s); insets(); if (stage.fitted) stage.fit(null, 1); } };
  $('#legend').onchange = e => { const k = e.target.dataset.sys; if (!k) return; A.off[e.target.checked ? 'delete' : 'add'](k); mem.set('off', [...A.off]); filters(); };
  $('.zoom').onclick = e => { const z = e.target.closest('button')?.dataset.z, f = stage.free(); if (z === 'fit') stage.fit(null, 1); else if (z) stage.zoomAt(f.x + f.w / 2, f.y + f.h / 2, z === 'in' ? 1.5 : 1 / 1.5, 1); };
  let md = false; $('#mini').onpointerdown = e => { md = true; $('#mini').setPointerCapture(e.pointerId); mini.to(e); }; $('#mini').onpointermove = e => md && mini.to(e); $('#mini').onpointerup = () => md = false;
  $('#bar').onclick = e => { if (e.target.closest('#att')) { const l = attention(S); if (l.length) pickId(l[(l.indexOf(A.sel[0]) + 1) % l.length], { reveal: true }); } };
  R.addEventListener('scroll', e => scrolled.set(e.target, e.target.scrollTop), true);
  $('#flt').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'all') return restore(); if (b.dataset.back) return restore(b.dataset.back.split(',')); if (b.closest('[data-bat]')) { A.empty = b.dataset.v === '1'; return again(); }
    const ids = b.dataset.root.split(','); A.mode = 'fault'; if (ids.length === 1) pickId(ids[0]); else { A.cmp = A.line = A.key = null; A.sel = ids; A.group = { ids, id: ids[0], t: T(ids[0]), name: b.textContent.trim() }; A.tab = 'overview'; insp(true); mark(); hash(); } around();
  };
  $('#insp').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.id) return pickId(b.dataset.id, { reveal: true }); if (b.dataset.tab) { A.tab = b.dataset.tab; return panel(); } const sg = b.closest('[data-seg]'); if (sg) { A[sg.dataset.seg] = b.dataset.v; panel(); return mark(); }
    switch (b.dataset.act) { case 'close': return clear(); case 'what': return whatIf(); case 'cmp': A.pick = true; stage.el.classList.add('asking'); return note(`Select a second unit to compare with <b>${esc(nameOf(A.sel[0]))}</b>. <button data-act="nocmp">Cancel</button>`); case 'other': return opts.only ? opts.on?.('other', { id: A.sel.length === 1 ? A.sel[0] : null, drawing: DRAWING[b.dataset.v] }) : draw(b.dataset.v); case 'batch': return goBatch(+b.dataset.b, A.sel.length === 1 && isRack(A.sel[0]) && E(A.sel[0]).batch === +b.dataset.b || T(A.sel[0]) === 'PDU' ? A.sel[0] : null); case 'rack3d': return rack3d(A.sel[0]); case 'expand': return expand(A.group); case 'copy': copyText(b.dataset.copy); b.classList.add('ok'); b.innerHTML = UI.check; setTimeout(() => { b.classList.remove('ok'); b.innerHTML = UI.copy; }, 1200); }
  };
  R.addEventListener('click', e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'nocmp') { A.pick = false; note(); } if (a === 'dclose' || e.target.id === 'dlg') $('#dlg').hidden = true; if (a === 'design') { design(); $('#dlg').hidden = true; } if (a === 'connect') connect({ base: $('#ekBase').value.trim().replace(/\/+$/, ''), proj: $('#ekProj').value.trim(), every: 5 }); if (a === 'r3close') { $('#rack').hidden = true; } if (a === 'model') getModel({}); if (e.target.id === 'find') find.close(); if (!e.target.closest('#menu,#btnMore')) menu(false); if (!e.target.closest('#places,[data-c=more]')) places(false); });
  $('#places').onclick = e => { const b = e.target.closest('button'); if (b) { places(false); zoomTo(b.dataset.p); } }; if (document.fonts) bind(document.fonts, 'loadingdone', insets);
  $('#menu').onclick = e => { const b = e.target.closest('button'), k = b?.dataset.m; if (b?.closest('[data-heat]')) { e.stopPropagation(); A.heat = b.dataset.v; stage.paint(S); heatKey(); insets(); if (stage.fitted) stage.fit(null, 1); return menu(true); } if (!k) return; menu(false); if (k === 'eko') connectBox(); if (k === 'full') document.fullscreenElement ? document.exitFullscreen() : R.requestFullscreen?.(); if (k === 'lang') setLang(lang === 'ar' ? 'en' : 'ar'); if (k === 'out') gate.out(R); if (k === 'keys') dialog(`<h2>Keyboard shortcuts</h2><dl class="keys">${[['Ctrl K or /', 'Find equipment'], ...(T3 ? T3.keys : [...(opts.only ? [] : [['S', 'Equipment schematic or single line']]), ['E', 'Simple or every unit']]), ['+ and -', 'Zoom'], ['0', 'Show everything'], ['Arrow keys', 'Move'], ...(opts.routing ? [['T', 'Dark or light']] : []), ['Esc', 'Clear the selection']].map(([a, c]) => `<div><dt>${a}</dt><dd>${c}</dd></div>`).join('')}</dl><div class="acts"><button class="pri" data-act="dclose">Close</button></div>`); if (k === 'about') about(); };
  $('#menu').onchange = e => { if (e.target.id === 'mFlow') { stage.flow = e.target.checked; mem.set('flow', stage.flow); stage.dirty = true; } if (e.target.id === 'mNames' || e.target.id === 'mWalls') { const k = e.target.id === 'mNames' ? 'names' : 'walls'; stage[k] = e.target.checked; mem.set(k, stage[k]); stage.regroup(); } };
  /* the whole window listens when the schematic is the page; inside another page only while it has the focus */
  bind(opts.routing ? window : R, 'keydown', e => {
    /* typing here must not set off the shortcuts of the page around it; keys the drawing uses stay in the drawing */
    if (!opts.routing && (e.target.matches?.('input,textarea,select') || KEYS.has(e.key.toLowerCase()) || (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) e.stopPropagation(); if (gate.shown) return; const k = e.key, typing = e.target instanceof Element && e.target.matches('input,textarea,select'); if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'k') { e.preventDefault(); return $('#find').hidden ? find.open() : find.close(); }
    if (k === 'Escape') { if (!$('#rack').hidden) return window.EKO_DCS_RACK?.close?.(); if (!$('#find').hidden) return find.close(); if (!$('#dlg').hidden) return $('#dlg').hidden = true; if (!$('#menu').hidden) return menu(false); if (!$('#places').hidden) { places(false); return $('#crumb [data-c=more]').focus(); } if (A.pick) { A.pick = false; return note(); } if (A.sel.length || A.line != null || A.cmp) return clear(); if (A.batch) { A.batch = null; return show(); } return stage.fit(null, 1); }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || !$('#rack').hidden || !$('#dlg').hidden) return; const f = stage.free(), pan = (x, y) => { e.preventDefault(); if (T3) return stage.pan(x, y); stage.fitted = false; stage.to({ ...stage.cam, x: stage.cam.x + x * f.w * .16 / stage.cam.k, y: stage.cam.y + y * f.h * .16 / stage.cam.k }, 0); };
    if (k === '/') { e.preventDefault(); find.open(); } else if (k === '+' || k === '=') stage.zoomAt(f.x + f.w / 2, f.y + f.h / 2, 1.35, 1); else if (k === '-') stage.zoomAt(f.x + f.w / 2, f.y + f.h / 2, 1 / 1.35, 1); else if (k === '0') stage.fit(null, 1); else if (k === 'ArrowLeft') pan(-1, 0); else if (k === 'ArrowRight') pan(1, 0); else if (k === 'ArrowUp') pan(0, -1); else if (k === 'ArrowDown') pan(0, 1); else if (opts.routing && (k === 't' || k === 'T')) $('#btnTheme').click(); else if (T3) return; else if (!opts.only && (k === 's' || k === 'S')) draw(A.draw === 'eq' ? 'sl' : 'eq'); else if (k === 'e' || k === 'E') $(`#segDetail [data-v=${A.detail === 'full' ? 'simple' : 'full'}]`).click();
  });
  if (opts.routing) bind(window, 'popstate', () => { route(); show(); insp(!!A.sel.length); }); let rt; const ro = new ResizeObserver(() => { late(); clearTimeout(rt); rt = setTimeout(() => { insets(); if (stage.fitted) stage.fit(null, 0); else keep(0); mini.draw(); }, 120); }); ro.observe(R); off.push(() => ro.disconnect());
}
function about() { const m = D.net.meta, c = {}; D.links.forEach(l => c[l.st] = (c[l.st] || 0) + 1); dialog(`<h2>About this drawing</h2><p>${m.equipment} units, ${m.points.toLocaleString('en-US')} points and ${D.links.length.toLocaleString('en-US')} connections, read from the equipment workbook and the data flow drawings.</p><dl class="kv one"><div><dt>EKO references</dt><dd>${(c.ref || 0).toLocaleString('en-US')}</dd></div><div><dt>From the drawing only</dt><dd>${c.drawing || 0}</dd></div><div><dt>From the design only</dt><dd>${c.design || 0}</dd></div></dl><p>${T3 ? T3.about : 'Positions are schematic: they show what is connected to what, not where it stands in the building.'}</p><div class="acts"><button class="pri" data-act="dclose">Close</button></div>`); }

/* values from the page around the schematic: { "UPS_A_01": { "OutputPower": 750 }, … }, keyed by equipment name or by record ID */
let rids = null, due = 0, read = null;
function setValues(o, at) {   /* EKO-DT: at, when the values were read */
  read = at ? new Date(at) : null;
  if (opts.values !== 'host' || !V.host) { V = { host: true }; opts.values = 'host'; A.live = false; eko?.close(); } rids ||= new Map(D.ids.filter(id => E(id).rid).map(id => [E(id).rid.replace(/^@/, ''), id])); let miss = 0;
  for (const k in o) { const id = D.eq.has(k) ? k : rids.get(k.replace(/^@/, '')); if (!id) { miss++; continue; } Object.assign(V[id] ||= {}, o[k]); }
  if (!due) due = requestAnimationFrame(() => { due = 0; refresh(); fresh(read); }); return miss;
}

  /* ---------------------------------------------------------------- start */
  load(opts.network); W = V = designPoints(); S = readAll(V); $('#segDraw [data-v=eq]').innerHTML = `${UI.eq}<span>Equipment <em>schematic</em></span>`; $('#segDraw [data-v=sl]').innerHTML = `${UI.sl}<span>Single line <em>diagram</em></span>`; $('#btnFind').innerHTML = `${UI.search}<span>Find equipment</span><kbd>Ctrl K</kbd>`; $('#btnMore').innerHTML = UI.more; $('.palette label span').innerHTML = UI.search; $('[data-z=in]').innerHTML = UI.plus; $('[data-z=out]').innerHTML = UI.minus; $('[data-z=fit]').innerHTML = UI.fit;
  if (opts.only) { opts.drawing = opts.only; R.classList.add('only'); }   /* EKO-DT: a page of one drawing: no switch to the other one, no connection of its own */
  if (opts.drawing) A.draw = drawOf(opts.drawing); if (opts.detail) A.detail = opts.detail === 'simple' ? 'simple' : 'full'; else if (R.clientWidth < 1000 && mem.get('detail', null) == null) A.detail = 'simple';   /* a narrow box starts simple */ R.classList.toggle('embed', !opts.routing);
  /* opened from the EKO menu: the project is in the address (…#proj=name), or in the address of the page around it */
  let START = null; if (opts.routing) { START = location.hash.match(/proj=([\w-]+)/)?.[1] || null; if (START) history.replaceState(null, '', '#'); }
  stage = stages.flat = new Stage($('#stage'), on); theme(opts.theme || mem.get('theme', 'dark')); stage.flow = mem.get('flow', true); legend(); events(); source(opts.values === 'host' ? 'Waiting for values' : 'Design values', opts.values === 'host' ? 'wait' : ''); if (opts.values === 'host') { V = { host: true }; values(); } stage.S = S; bar(); if (opts.routing) route(); show(); if (A.sel.length) insp(true); mini.draw();
  const near = () => { for (const f of [() => parent.location.href, () => top.location.href, () => document.referrer]) try { const m = f().match(/\/(?:finMobile|finStack|finUi|ui|proj|api)\/([A-Za-z]\w*)/); if (m) return m[1]; } catch { /* another origin */ } return null; }, pod = /\/pod\//.test(location.pathname);
  const enter = () => { if (opts.project) return connect({ base: opts.server || location.origin, proj: opts.project, every: 5 }); if (!opts.routing) return; const proj = START || near() || mem.get('eko', {}).proj; if (location.protocol !== 'file:' && (pod || START)) proj ? connect({ base: location.origin, proj, every: 5 }) : connectBox('Which project holds this data center?'); };
  const l0 = opts.lang || (opts.routing && mem.get('lang', 'en')); if (l0) setLang(l0);
  if (opts.gate && !pod) gate.start(R, enter); else enter();

  return {
    A, get stage() { return stage; }, D, get S() { return S; }, get V() { return V; }, get W() { return W; }, get faults() { return S.F; }, fail(ids) { [].concat(ids).forEach(id => D.eq.has(id) && A.fail.add(id)); again(); }, restore(ids) { restore(ids && [].concat(ids)); }, batteries(empty) { A.empty = !!empty; again(); }, scope: ids => scope(S.F, ids), show, pickId, clear, goBatch, connect, design, refresh, find, theme, lang: setLang, setValues, zoomTo, designValues: designPoints, ready: true,
    select(id) { if (!id) return clear(); if (!D.eq.has(id)) { rids ||= new Map(D.ids.filter(q => E(q).rid).map(q => [E(q).rid.replace(/^@/, ''), q])); id = rids.get(String(id).replace(/^@/, '')); } if (id) pickId(id, { reveal: true }); return !!id; },
    view(v) { if (v.batch != null) return goBatch(v.batch); if (v.detail) A.detail = v.detail === 'simple' ? 'simple' : 'full'; if (v.only) opts.only = v.only; const x = v.only || !opts.only && v.drawing; if (x) return draw(drawOf(x)); A.batch = null; show(); },
    connection(ok, at) { ok ? fresh(at && new Date(at)) : lost(); },
    pause(p) { stage.paused = !!p; stage.dirty = true; if (p) places(false); else late(); if (!p) $$('#insp .body,#legend').forEach(e => { if (scrolled.get(e)) e.scrollTop = scrolled.get(e); }); }, destroy() { overlay2?.mo.disconnect(); eko?.close(); off.forEach(f => f()); gone = true; Object.values(stages).forEach(s => s.destroy()); window.EKO_DCS_RACK?.live && window.EKO_DCS_RACK.close(); }
  };
}
