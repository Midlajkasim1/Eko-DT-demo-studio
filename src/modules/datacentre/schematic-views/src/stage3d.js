/* The stage of the 3D viewer. It offers the same calls as the stage of the main schematic (show, paint, mark, fit, reveal …),
   so the rest of the program does not know the difference. Metres, z up. A unit is a node, a piece of a route is a line. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { D, T, E, isRack, nameOf } from './data.js';
import { LAMP } from './symbols.js';
import { esc } from './draw.js';
import { material } from './site.js';
import { hex } from './color.js';

const RAD = Math.PI / 180, NEAR = 26, FOV = 34, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const BIG = 26, RANK = ['MDB', 'UTILITY', 'TX', 'GEN', 'CH', 'RACKC', 'RACKA', 'UPS', 'FCW', 'CDU', 'UDB', 'ATS', 'RMU', 'PDU', 'CRAH', 'RTU', 'SMDB', 'MCC', 'HUPS', 'UPSC', 'UDBC', 'DB', 'VAV', 'RTH', 'FD'], WARN = { alt: 1, one: 1, battery: 1, off: 1, alarm: 1, fault: 1, lost: 1, fed: 1 };
/* the tint of a unit in a state that needs attention: a colour of the page and how strong. Racks are small and have no lamp, so they take the colour; a unit without supply looks switched off */
const RACK = { alt: ['warn', .3], one: ['warn', .26], battery: ['warn', .3], fed: ['warn', .1], off: ['crit', .55], alarm: ['crit', .55], fault: ['crit', .7], lost: ['gone', .62] }, UNIT = { fault: ['crit', .2], lost: ['dark', .66] };
/* the direction from the target to the camera; az 0 = in front, minus = from the left */
const away = (az, el) => V(Math.sin(az * RAD) * Math.cos(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD));

export class Stage3D {
  constructor(el, on, o) {
    this.el = el; this.on = on; this.o = o; this.site = o.site; this.inset = { l: 0, t: 0, r: 0, b: 0 }; this.flow = true; this.names = this.walls = true; this.scene = null; this.S = null; this.cam = { k: 1, x: 0, y: 0 }; this.bounds = { x: 0, y: 0, w: 1, h: 1 }; this.tmp2 = {}; this.m = null; this.nodes = new Map(); this.where = new Map(); this.lines = [];
    el.innerHTML = '<canvas class="g3" role="img" aria-label="3D model of the data center"></canvas><div class="labs"></div>'; this.cv = el.firstChild; this.lab = el.lastChild;
    const R = this.R = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, powerPreference: 'high-performance' }), g = R.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), chip = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '';
    this.chip_ = chip; this.soft = !window.EKO_DCS_FULL && /swiftshader|llvmpipe|basic render|software/i.test(chip);   /* no graphics card: no shadows, no moving light, the light racks only */ R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1; R.shadowMap.enabled = !this.soft; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; this.fine = Math.min(devicePixelRatio || 1, 2); this.fast = this.top = this.soft ? .5 : this.fine; this.pr = this.fine; this.stir = 0;   /* pixels per point: standing still, and while something moves */
    this.C = new THREE.PerspectiveCamera(FOV, 1, .1, 500); this.C.up.set(0, 0, 1); this.C.position.set(0, -80, 60); this.world = new THREE.Scene(); this.light();
    const c = this.K = new OrbitControls(this.C, this.cv); c.enableDamping = !this.soft; c.dampingFactor = .16; c.zoomToCursor = true; c.screenSpacePanning = false; c.maxPolarAngle = 88 * RAD; c.minDistance = 1.2; c.maxDistance = 190; c.zoomSpeed = 1.4; c.rotateSpeed = .75;
    c.addEventListener('start', () => { this.af = null; this.moving = true; this.on.leave?.(); }); c.addEventListener('change', () => { this.dirty = true; this.stir = performance.now(); if (this.moving) this.fitted = false; }); c.addEventListener('end', () => { this.moving = false; });
    this.build(); this.bind(); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize(); this.loop();
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); this.cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.world.environment = null; this.env(); this.R.shadowMap.needsUpdate = this.dirty = true; });
  }
  /* ---- light and the fixed things ---- */
  env() { const p = new THREE.PMREMGenerator(this.R); this.world.environment = p.fromScene(new RoomEnvironment(), .04).texture; this.world.environmentIntensity = .5; p.dispose(); }
  light() {
    this.env(); const k = this.key = new THREE.DirectionalLight('#fff4e6', 2.5), f = new THREE.DirectionalLight('#bcd4ff', .7); k.position.set(-34, -30, 62); k.target.position.set(0, 25, 0); f.position.set(40, 30, 40); this.world.add(k, k.target, f);
    k.castShadow = !this.soft; k.shadow.mapSize.set(4096, 4096); k.shadow.bias = -.0004; k.shadow.normalBias = .03; const s = k.shadow.camera; s.left = s.bottom = -44; s.right = s.top = 44; s.near = 5; s.far = 150;
  }
  build() {
    const { site, world } = this, H = site.H, n = H.pieces.length, state = k => { const a = new Uint8Array(k * 4), t = new THREE.DataTexture(a, k, 1); t.minFilter = t.magFilter = THREE.NearestFilter; return [a, t]; };
    const u = this.u = { uPal: { value: site.table }, uSheet: { value: site.sheet }, uNames: { value: site.names }, uGhost: { value: new THREE.Color() }, uOff: { value: new THREE.Color() }, uTime: { value: 0 }, uGlow: { value: .32 }, uSmax: { value: H.routes.smax }, uAll: { value: 1 }, uPass: { value: 0 }, uLost: { value: new THREE.Color() }, uBat: { value: new THREE.Color() }, uPos: { value: new THREE.Color() } }; [this.ps, this.pt] = state(n); [this.ss, this.st] = state(H.sign.ids.length);
    const own = (x, all) => ({ ...u, uState: { value: x }, uAll: all || { value: 1 } }), unitM = material(site, own(null), 'INST'), unitC = material(site, own(null), 'INST', { transparent: true, depthWrite: false }), base = material(site, own(null, u.uAll), ''), wires = material(site, own(this.pt), 'ROUTE'), air = material(site, own(this.pt), 'ROUTE', { transparent: true, depthWrite: false, side: THREE.DoubleSide }), sign = material(site, own(this.st), 'SIGN');
    const add = (g, m, o = {}) => { if (!g) return null; const x = new THREE.Mesh(g, m); x.frustumCulled = false; Object.assign(x, o); (m === base ? this.fixed : world).add(x); return x; }; this.fixed = new THREE.Group(); world.add(this.fixed);
    add(site.building.floor, base, { receiveShadow: true, castShadow: true }); this.wall = add(site.building.walls, base, { receiveShadow: true, castShadow: true }); add(site.text, base); this.sup = site.supports.map(([s, g]) => [s, add(g, base, { receiveShadow: true })]);
    this.wire = [add(site.routes.solid, wires, { receiveShadow: true }), add(site.routes.clear, air, { renderOrder: 5 })]; this.plates = add(site.sign, sign);
    /* units: one model per type, drawn many times */
    this.kinds = {}; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = V(0, 0, 1);
    for (const [name, [t, x, y, z, rot]] of Object.entries(H.units)) { const k = this.kinds[t] ||= { t, L: [], ...site.types[t] }; k.L.push({ name, i: k.L.length, m: M.compose(V(x, y, z), Q.setFromAxisAngle(Z, rot * RAD), V(1, 1, 1)).clone(), at: [x, y, z], rot, box: k.box, t, tint: [0, 0, 0, 0], dim: 1, hide: false }); }
    const inst = (g, m, N, tint, dim, mat) => { const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(g.index); q.setAttribute('iTint', tint); q.setAttribute('iDim', dim); const x = new THREE.InstancedMesh(q, m, N); x.instanceMatrix = mat; x.frustumCulled = false; world.add(x); return x; };
    for (const k of Object.values(this.kinds)) {
      const N = k.L.length, buf = c => { const a = new THREE.InstancedBufferAttribute(new Float32Array(c[0] * c[1]), c[0]); a.setUsage(THREE.DynamicDrawUsage); return a; }; k.a = { tint: buf([4, N]), dim: buf([1, N]), mat: buf([16, N]) };
      if (!k.light) { k.mesh = [inst(k.solid, unitM, N, k.a.tint, k.a.dim, k.a.mat)]; if (k.clear) k.mesh.push(inst(k.clear, unitC, N, k.a.tint, k.a.dim, k.a.mat)); k.mesh[0].castShadow = k.mesh[0].receiveShadow = true; }
      else { const F = Math.min(N, NEAR); k.f = { tint: buf([4, F]), dim: buf([1, F]), mat: buf([16, F]) }; k.mesh = [inst(k.light, unitM, N, k.a.tint, k.a.dim, k.a.mat), ...(k.off && k.clear ? [inst(k.clear, unitC, N, k.a.tint, k.a.dim, k.a.mat)] : [])]; k.mesh[0].castShadow = k.mesh[0].receiveShadow = true; k.full = [inst(k.solid, unitM, F, k.f.tint, k.f.dim, k.f.mat), ...(k.clear ? [inst(k.clear, unitC, F, k.f.tint, k.f.dim, k.f.mat)] : [])]; k.full[0].castShadow = k.full[0].receiveShadow = true; k.full.forEach(x => x.count = 0); k.near = ''; }
    }
    /* frames around selected units: once in front of everything, faint, and once where they are really visible */
    this.box = Object.fromEntries(['near', 'line', 'alt', 'fed', 'lost', 'bat', 'root', 'sel', 'hov'].map(k => { const w = { near: 1.6, line: 1.2, alt: 1.6, fed: 1.3, lost: 1.7, bat: 2.2, root: 3.6, sel: 3, hov: 1.6 }[k], dash = k === 'lost' ? { dashed: true, dashSize: .16, gapSize: .14 } : k === 'fed' ? { dashed: true, dashSize: .34, gapSize: .16 } : {}, mk = o => { const m = new LineMaterial({ linewidth: w, transparent: true, toneMapped: false, ...dash, ...o }), x = new LineSegments2(new LineSegmentsGeometry(), m); x.frustumCulled = false; x.visible = false; x.renderOrder = 9; world.add(x); return x; }; return [k, [mk({ opacity: k === 'sel' || k === 'root' ? .4 : .16, depthTest: false }), mk({ opacity: 1 })]]; }));
    const P = site.building.floor.attributes.position.array; this.solids = [site.building.floor, site.building.walls].filter(Boolean).map(g => [P, g.index.array, g === site.building.walls]);
  }
  /* ---- the scene of the program: nodes and lines ---- */
  show(scene) {
    this.scene = scene; this.lines = scene.lines; this.nodes = new Map(); this.where = new Map(); const at = {}; for (const k of Object.values(this.kinds)) for (const u of k.L) at[u.name] = u;
    for (const n of scene.nodes) { const u = at[n.id]; this.nodes.set(n.key, { n, u, k: null }); this.where.set(n.id, [n.key]); u.node = n; }
    const c = [...this.nodes.values()].flatMap(v => this.corners(v.u)); this.all = [V(1e9, 1e9, 1e9), V(-1e9, -1e9, -1e9)]; c.forEach(p => { this.all[0].min(p); this.all[1].max(p); }); this.K.maxDistance = Math.max(60, this.all[0].distanceTo(this.all[1]) * 3);
    const R = this.site.H.rooms || {}; this.places = ['From above', ...Object.values(R).filter(r => r.max[0] - r.min[0] > 1).map(r => r.name)]; this.segs = []; this.lines.forEach((l, i) => { for (let j = 1; j < l.p.length; j++) this.segs.push([i, l.p[j - 1], l.p[j], Math.max(.05, l.w / 2)]); });
    this.makeLabels(); if (this.S) this.paint(this.S); this.R.shadowMap.needsUpdate = true;
  }
  corners(u, g = 0) { const b = u.box, r = []; for (const x of [b[0] - g, b[3] + g]) for (const y of [b[1] - g, b[4] + g]) for (const z of [b[2] - g / 2, b[5] + g]) r.push(V(x, y, z).applyMatrix4(u.m)); return r; }
  paint(S) {
    this.S = S; if (!this.scene) return;
    for (const v of this.nodes.values()) {
      const s = this.scene.view(v.n, S), w = (isRack(v.n.id) ? RACK : UNIT)[s.k], c = s.h || w && this.col?.[w[0]] || null, u = v.u; v.k = s.k; v.a = s.a; if (c) { const q = new THREE.Color(c); u.tint = [q.r, q.g, q.b, s.h ? .86 : w[1]]; } else u.tint = [0, 0, 0, 0];
      if (v.l && (v.l.k !== s.k || v.l.a !== s.a)) { v.l.k = s.k; v.l.a = s.a; v.l.el.dataset.k = s.k; v.l.el.innerHTML = this.chip(nameOf(v.n.id), s.k, s.a); v.l.w = 0; }
    }
    for (const g of this.groups) if (g.l) { const a = this.scene.view({ ids: g.ids, id: g.ids[0], t: g.t, name: g.name }, S), l = g.l, x = S.F?.roots.length && WARN[a.k] && a.b || a.a; if (l.k !== a.k || l.a !== x) { l.k = a.k; l.a = x; l.el.dataset.k = a.k; l.el.innerHTML = this.chip(g.name, a.k, x, true); l.w = 0; } }
    this.lines.forEach((l, i) => { const h = this.scene.hurt?.(l, S); this.ps[4 * i + 1] = this.scene.live(l, S) ? h === 'bat' ? 170 : 255 : h === 'lost' ? 85 : 0; }); this.el.classList.toggle('faulty', !!S.F?.roots.length); this.regroup();
  }
  /* what is hidden (system filters), what is dimmed (a selection), and the marks on top */
  regroup() {
    if (!this.scene) return; const off = this.el.dataset, no = s => off['no' + s] === '1', m = this.m, was = this.shape;
    this.lines.forEach((l, i) => { this.ps[4 * i] = no(l.ly) ? 0 : 255; const h = !m || m.lines.has(i); this.ps[4 * i + 2] = h ? 255 : 0; this.ps[4 * i + 3] = m && h ? m.fault && m.second.has(i) ? 128 : 255 : 0; }); this.pt.needsUpdate = true;
    const lit = k => !m || m.sel.has(k) || m.near.has(k) || m.up.has(k) || m.down.has(k) || !!m.alt?.has(k); let shape = '';
    for (const k of Object.values(this.kinds)) for (const u of k.L) { const n = u.node; u.hide = !!n && n.ly !== 'monitor' && no(n.ly); u.dim = n ? lit(n.key) ? 1 : 0 : m ? 0 : 1; if (u.hide) shape += u.i + k.t; }
    this.site.H.sign.ids.forEach((id, i) => { const v = this.nodes.get(id); this.ss[4 * i] = !v || v.u.hide || !this.names ? 0 : 255; this.ss[4 * i + 2] = v && lit(id) ? 255 : 0; }); this.st.needsUpdate = true;
    this.sup.forEach(([s, x]) => { if (x) x.visible = !no(s) && !(s === 'monitor' && no('monitor')); }); if (this.wall) this.wall.visible = this.walls; this.u.uAll.value = m ? .3 : 1; if (this.shape !== shape || this.wallWas !== this.walls) { this.shape = shape; this.wallWas = this.walls; this.R.shadowMap.needsUpdate = true; }
    this.fill(true); this.frames(); this.dirty = true;
  }
  /* writes places, tints and dimming of the units; near racks are drawn as the full model, the others as the light one.
     EKO-DT: the other units too (k.off: by how many metres their light model is off, see site.js), the full one from where that would show. With a selection
     only what is lit needs the full one, and it stands first: k.lit of them, all that the second pass of draw() has to go through */
  fill(all) {
    const p = this.C.position, m = this.m, zero = this.zero ||= new THREE.Matrix4().makeScale(0, 0, 0), foc = this.H / 2 / Math.tan(FOV / 2 * RAD) * Math.max(1, devicePixelRatio || 1);
    for (const k of Object.values(this.kinds)) {
      let N = []; if (k.light && !this.soft) N = k.L.filter(u => !u.hide && (!m || u.dim)).map(u => [p.distanceTo(V(u.at[0], u.at[1], u.at[2] + 1)), u.i]).filter(q => q[0] < (k.off ? k.off * foc + Math.max(k.box[3] - k.box[0], k.box[4] - k.box[1]) / 2 : 11)).sort((a, b) => a[0] - b[0]).slice(0, NEAR).map(q => q[1]); const key = N.slice().sort((a, b) => a - b).join(); if (!all && (!k.light || key === k.near)) continue; k.near = key;
      const S = new Set(N), put = (a, i, u, m) => { m.toArray(a.mat.array, 16 * i); a.tint.array.set(u.tint, 4 * i); a.dim.array[i] = u.dim; }, up = a => { a.mat.needsUpdate = a.tint.needsUpdate = a.dim.needsUpdate = true; };
      const lit = m ? k.L.filter(u => u.dim) : []; k.lit = lit.length; (m ? [...lit, ...k.L.filter(u => !u.dim)] : k.L).forEach((u, i) => put(k.a, i, u, u.hide || S.has(u.i) ? zero : u.m)); up(k.a); if (k.full) { N.forEach((i, j) => put(k.f, j, k.L[i], k.L[i].m)); up(k.f); k.full.forEach(x => { x.count = N.length; x.visible = N.length > 0; }); }
    }
  }
  mark(m) { this.m = m; this.el.classList.toggle('marked', !!m); this.regroup(); }
  frames() {
    const m = this.m, E12 = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7], set = (k, keys, col) => { const L = this.box[k], a = []; for (const id of keys) { const v = this.nodes.get(id); if (!v || v.u.hide) continue; const c = this.corners(v.u, k === 'sel' ? .06 : .035); for (const i of E12) a.push(c[i].x, c[i].y, c[i].z); } L.forEach(x => { x.visible = a.length > 0; if (a.length) { x.geometry.dispose(); x.geometry = new LineSegmentsGeometry(); x.geometry.setPositions(a); if (x.material.dashed) x.computeLineDistances(); x.material.color.set(col); } }); };
    /* a state after a fault keeps its frame, with and without a selection; racks show it by their colour. Far fewer frames than units, so the picture stays readable */
    const c = this.col || {}, own = new Set(), lit = k => !m || m.sel.has(k) || m.near.has(k) || m.up.has(k) || m.down.has(k) || !!m.alt?.has(k), st = (box, k, col) => { const L = this.S?.F?.roots.length ? [...this.nodes.values()].filter(v => v.k === k && lit(v.n.key) && !(isRack(v.n.id) && k !== 'fault') && !(m?.sel.has(v.n.key) && k !== 'fault')).map(v => v.n.key) : []; L.forEach(x => own.add(x)); set(box, L, col); };
    st('root', 'fault', c.crit); st('lost', 'lost', c.lost); st('bat', 'battery', c.warn); st('fed', 'fed', c.warn); if (m?.bad?.size) { m.bad.forEach(k => m.sel.has(k) || own.add(k)); set('bat', [...m.bad].filter(k => !m.sel.has(k)), c.warn); } const rest = s => [...s].filter(k => !own.has(k) && !(m.fault && isRack(this.nodes.get(k)?.n.id || k)));
    set('sel', m ? [...m.sel].filter(k => !own.has(k)) : [], c.acc); set('near', m ? rest(m.near) : [], c.t2); set('line', m ? rest([...m.up, ...m.down]) : [], c.t3); set('alt', m?.alt ? rest(m.alt) : [], c.pos);
  }
  theme() {
    const c = getComputedStyle(this.el), q = n => hex(c.getPropertyValue(n), false), light = this.el.closest('[data-theme]')?.dataset.theme === 'light'; this.col = { acc: q('--sel'), warn: q('--wf'), crit: q('--crit'), lost: q('--lost'), gone: '#' + new THREE.Color(q('--lost')).multiplyScalar(light ? .9 : .55).getHexString(), pos: q('--pos'), dark: light ? '#8894A8' : '#131C30', t2: q('--t2'), t3: q('--t3') }; const u = this.u; u.uLost.value.set(this.col.lost); u.uBat.value.set(this.col.warn); u.uPos.value.set(this.col.pos);
    this.site.paint(light, { 'Line: A': q('--a3'), 'Line: B': q('--b3'), 'Floor text txtA': q('--a3'), 'Floor text txtB': q('--b3') }); this.world.background = new THREE.Color(q('--s0')); this.u.uGhost.value.set(light ? '#C3CDDB' : '#10182A'); this.u.uOff.value.set(light ? '#97A3B6' : '#56637A'); this.u.uGlow.value = light ? .16 : .32; this.world.environmentIntensity = light ? .7 : .5; this.key.intensity = light ? 2.2 : 2.5; if (this.scene) this.regroup(); this.dirty = true;
  }
  /* ---- names ---- */
  chip(name, k, v, many) { if (k === 'fault' && !many) v = 'Root cause'; return `<svg class="lampi" data-k="${k}" viewBox="-9 -9 18 18" width="14" height="14"><g class="lamp">${LAMP[k] || LAMP.none}</g></svg><b>${esc(name)}</b>${v ? `<span>${esc(v)}</span>` : ''}`; }
  makeLabels() {
    this.lab.innerHTML = ''; const top = u => V(u.at[0], u.at[1], u.at[2] + u.box[5]), g = {};
    for (const v of this.nodes.values()) { const n = v.n, u = v.u, e = E(n.id); v.top = top(u); v.r = Math.max(u.box[3] - u.box[0], u.box[5] - u.box[2]) / 2; v.l = null; if (!isRack(n.id)) v.l = this.tag('one'); (g[n.t + (e.side || '') + (e.hall || '')] ||= []).push(v); }
    /* equal units that stand together share one name when they are far away */
    this.groups = []; for (const L of Object.values(g)) { const left = new Set(L); while (left.size) { const c = [left.values().next().value]; left.delete(c[0]); for (let i = 0; i < c.length; i++) for (const q of left) if (Math.hypot(q.top.x - c[i].top.x, q.top.y - c[i].top.y) < 8.5) { c.push(q); left.delete(q); } const n = c[0].n, e = E(n.id), ty = D.type[n.t] || {}, at = c.reduce((s, q) => s.add(q.top), V(0, 0, 0)).divideScalar(c.length); this.groups.push({ L: c, ids: c.map(q => q.n.id), t: n.t, at, r: c[0].r, rank: (RANK.indexOf(n.t) + 1 || 40) - Math.min(.9, c.length / 100), rack: isRack(n.id), ctx: !!e.ctx, name: isRack(n.id) ? `Data hall ${e.hall}` : ty.plural + (e.side ? `, side ${e.side}` : ''), l: c.length > 1 ? this.tag('grp') : null }); } }
    this.groups.sort((a, b) => a.rank - b.rank);
  }
  tag(cls) { return { el: this.lab.appendChild(Object.assign(document.createElement('div'), { className: 'lb3 ' + cls })), w: 0 }; }
  labels() {
    const { W, H, C, m } = this, few = m && m.sel.size <= 6, f = this.free(), foc = H / 2 / Math.tan(FOV / 2 * RAD), p = V(0, 0, 0), put = [], F = [f.x + 4, f.y + 4, f.x + f.w - 4, f.y + f.h - 4], used = new Set();
    const at = (q, r) => { p.copy(q).applyMatrix4(C.matrixWorldInverse); const z = -p.z; if (z < .3) return null; p.copy(q).project(C); const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H; return x < F[0] || x > F[2] || y < F[1] || y > F[3] ? null : [x, y, r * foc / z]; };
    const fits = (a, l, force) => { if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; } const x = a[0] - l.w / 2, y = a[1] - l.h - 9, r = [x, y, x + l.w, y + l.h]; return !force && (r[0] < F[0] || r[1] < F[1] || r[2] > F[2] || r[3] > F[3] || put.some(q => r[0] < q[2] + 5 && r[2] > q[0] - 5 && r[1] < q[3] + 4 && r[3] > q[1] - 4)) ? null : r; };
    const set = (l, r, sel) => { put.push(r); used.add(l); const t = `translate(${Math.round(r[0])}px,${Math.round(r[1])}px)`; if (l.at !== t) l.el.style.transform = l.at = t; if (l.sel !== sel) { l.sel = sel; l.el.classList.toggle('sel', !!sel); } };
    const one = (v, sel) => { const a = !v.u.hide && at(v.top, v.r); if (!a) return; if (!v.l) { v.l = this.tag('one'); v.l.el.dataset.k = v.l.k = v.k; v.l.el.innerHTML = this.chip(nameOf(v.n.id), v.k, v.l.a = v.a); } const r = fits(a, v.l, sel); if (r) set(v.l, r, sel); return !!r; };
    if (m) { const get = s => [...s].map(k => this.nodes.get(k)).filter(Boolean), up = this.names ? [...(m.near.size < 40 ? get(m.near) : []), ...get(m.up), ...get(m.down), ...get(m.alt || [])].filter(v => !isRack(v.n.id) || m.near.has(v.n.key)) : []; if (m.fault) [...get(m.up), ...get(m.down)].forEach(v => { if (v.k === 'fault') one(v, true); }); get(m.sel).forEach(v => { if (few || this.names) one(v, few); }); up.forEach(v => one(v)); }
    else if (this.names) {
      /* first what needs attention: origins always, then what they do to others; single racks only when they are few */
      const W = [...this.nodes.values()].filter(v => WARN[v.k] && v.k !== 'alt'), few2 = W.filter(v => isRack(v.n.id)).length <= 12; for (const v of W) if (v.k === 'fault') one(v, true); for (const v of W) if (v.k !== 'fault' && (few2 || !isRack(v.n.id))) { const a = at(v.top, v.r); if (a && a[2] > 4) one(v); }
      for (const g of this.groups) {
        const a = at(g.at, g.r), c = g.L.map(v => [v, v.u.hide ? null : at(v.top, v.r)]).filter(q => q[1]), big = c.length ? c.reduce((s, q) => s + q[1][2], 0) / c.length : 0; if (g.L[0].u.hide || !g.rack && !c.length) continue;
        if (!g.rack && big > (g.ctx ? BIG * 1.4 : g.l ? BIG : 8)) { const see = c.filter(q => this.seen(q[0].top, q[0].n.key)), n = put.length, had = new Set(used), got = see.filter(q => used.has(q[0].l) || one(q[0])).length; if (!g.l || got >= see.length * .7) continue; put.length = n; g.L.forEach(v => had.has(v.l) || used.delete(v.l)); }
        if (g.l && a && big < 90 && !(/^(RTH|FD|VAV)$/.test(g.t) && big < 12)) { const r = fits(a, g.l); if (r) set(g.l, r); }
      }
    }
    for (const l of this.shown || []) if (!used.has(l)) l.el.classList.remove('on'); for (const l of used) l.el.classList.add('on'); this.shown = used;
  }
  /* is this point in sight, or does another unit or a wall stand in front of it? */
  seen(p, key) { const o = this.C.position, d = p.clone().sub(o), l = d.length() - .25; d.normalize(); for (const [k, { u }] of this.nodes) { if (k === key || u.hide) continue; const t = obb(o, d, u); if (t > 0 && t < l - 1) return false; } for (const [P, I, wall] of this.solids) { if (wall && !this.walls) continue; for (let i = 0; i < I.length; i += 3) { const t = tri(o, d, P, I[i], I[i + 1], I[i + 2]); if (t > 0 && t < l) return false; } } return true; }
  /* how many of six points of a unit can be seen from a place; units, walls and lines can stand in the way */
  sight(o, u) {
    const b = u.box, w = b[3] - b[0], h = b[5] - b[2], front = o.clone().sub(V(...u.at)).applyAxisAngle(V(0, 0, 1), -u.rot * RAD).y < 0, y = front ? b[1] : b[4]; let n = 0;
    for (const [x, z] of [[.5, .5], [.2, .8], [.8, .8], [.2, .3], [.8, .3], [.5, .95]]) {
      const d = V(b[0] + w * x, y, b[2] + h * z).applyMatrix4(u.m).sub(o), l = d.length(); d.normalize(); let free = true;
      for (const { u: q } of this.nodes.values()) if (q !== u && !q.hide) { const t = obb(o, d, q); if (t >= 0 && t < l - .05) { free = false; break; } } if (!free) continue;
      for (const [i, p, q, r] of this.segs) if (this.ps[4 * i]) { const [t, e] = near(o, d, p, q); if (e < r && t > 0 && t < l - .2) { free = false; break; } } if (!free) continue;
      for (const [P, I, wall] of this.solids) { if (wall && !this.walls) continue; for (let i = 0; i < I.length; i += 3) { const t = tri(o, d, P, I[i], I[i + 1], I[i + 2]); if (t > 0 && t < l - .05) { free = false; break; } } } if (free) n++;
    } return n;
  }
  /* ---- camera ---- */
  resize() { const r = this.el.getBoundingClientRect(); if (!r.width) return; const was = this.W; if (was !== r.width || this.H !== r.height) this.vain = this.again = this.rest = 0; this.W = r.width; this.H = r.height; this.pixels(this.pr); this.C.aspect = r.width / r.height; this.shift(); this.dirty = true; if (this.scene && was && this.fitted) this.fit(null, 0); }
  pixels(k) { this.pr = k; this.R.setPixelRatio(k); this.R.setSize(this.W, this.H, false); this.dirty = true; }
  /* the middle of the picture is the middle of the part that the panels leave free */
  shift() { const f = this.free(), { W, H } = this, k = [W, H, f.x, f.y, f.w, f.h].join(); if (k === this.sh) return; this.sh = k; this.C.setViewOffset(W, H, W / 2 - (f.x + f.w / 2), H / 2 - (f.y + f.h / 2), W, H); this.dirty = true; }
  free() { const i = this.inset; return { x: i.l, y: i.t, w: Math.max(80, this.W - i.l - i.r), h: Math.max(80, this.H - i.t - i.b) }; }
  now() { const t = this.K.target, d = this.C.position.clone().sub(t), l = d.length(); return { t: t.clone(), d: l, az: Math.atan2(d.x, -d.y) / RAD, el: Math.asin(clamp(d.z / l, -1, 1)) / RAD }; }
  set(v) { this.K.target.copy(v.t); this.C.position.copy(v.t).addScaledVector(away(v.az, v.el), v.d); this.K.update(); this.dirty = true; }
  /* the view that shows all points as large as possible from one side */
  frame(pts, az, el, pad = .05, least = 0) {
    const f = this.free(), k = Math.tan(FOV / 2 * RAD) * (1 - 2 * pad), tx = k * f.w / this.H, ty = k * f.h / this.H, A = away(az, el), Rt = V(Math.cos(az * RAD), Math.sin(az * RAD), 0), U = A.clone().cross(Rt), c = pts.reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(pts.length), q = V(0, 0, 0); let d = 1;
    for (let i = 0; i < 7; i++) { d = least; for (const p of pts) { q.subVectors(p, c); d = Math.max(d, q.dot(A) + Math.max(Math.abs(q.dot(Rt)) / tx, Math.abs(q.dot(U)) / ty)); } let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { q.subVectors(p, c); const z = d - q.dot(A), x = q.dot(Rt) / z, y = q.dot(U) / z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } c.addScaledVector(Rt, (x0 + x1) / 2 * d).addScaledVector(U, (y0 + y1) / 2 * d); }
    /* turn around a point on the way to the floor, not in the air behind it */
    return { t: c, d, az, el };
  }
  go(v, ms = 1) {
    this.moving = false; v.d = clamp(v.d, this.K.minDistance, this.K.maxDistance); if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches || this.soft && ms !== 2) { this.af = null; this.set(v); this.on.cam?.(this.cam); return; }
    const a = this.now(), turn = ((v.az - a.az) % 360 + 540) % 360 - 180, far = a.t.distanceTo(v.t), hop = Math.min(.9, far / (a.d + v.d) * .7), ln = Math.abs(Math.log(v.d / a.d)); this.af = { a, v, turn, hop, t0: performance.now(), T: clamp(260 + 420 * ln + 700 * Math.min(1.2, far / (a.d + v.d)) + 4 * Math.abs(turn), 280, 1500) };
  }
  advance(t) { const { a, v, turn, hop, t0, T: n } = this.af, u = clamp((t - t0) / n, 0, 1), s = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; this.set({ t: a.t.clone().lerp(v.t, s), az: a.az + turn * s, el: a.el + (v.el - a.el) * s, d: Math.exp(Math.log(a.d) + Math.log(v.d / a.d) * s) * (1 + hop * Math.sin(Math.PI * s)) }); if (u >= 1) this.af = null; this.on.cam?.(this.cam); }
  boxOf(a, b) { const r = []; for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) r.push(V(x, y, z)); return r; }
  viewOf() { return { k: 1, x: 0, y: 0 }; }
  to() {}
  fit(b, ms = 1) { if (b || !this.all) return; this.shift(); this.fitted = true; const c = [...this.nodes.values()].flatMap(v => this.corners(v.u)); this.go([-50, -38, -24].map(az => this.frame(c, az, 40, .03)).sort((a, b) => a.d - b.d)[0], ms); }   /* the side that fills this window best */
  goTo(name, ms = 1) {
    this.shift(); this.fitted = false; if (name === 'From above') return this.go([0, 90].map(az => this.frame(this.boxOf(...this.all), az, 87.9, .04)).sort((a, b) => a.d - b.d)[0], ms); const r = Object.values(this.site.H.rooms || {}).find(q => q.name === name || q.name.startsWith(name)); if (!r) return this.fit(null, ms);
    const a = V(...r.min), b = V(...r.max); b.z = Math.min(b.z, a.z + 2.6); this.go(this.frame(this.boxOf(a, b), a.x + b.x < -20 ? 24 : a.x + b.x > 20 ? -24 : -18, 47, .04), ms);
  }
  /* fly to units; close = as near as it is useful to look at one unit */
  reveal(keys, ms = 1, close) {
    let L = [...new Set(keys)].map(k => this.nodes.get(k)?.u).filter(Boolean); if (!L.length) for (const k of keys) if (D.eq.has(k)) L.push(...[...D.in.get(k), ...D.out.get(k)].map(l => this.nodes.get(l.a === k ? l.b : l.a)?.u).filter(Boolean)); if (!L.length) return; this.shift(); this.fitted = false;
    const pts = L.flatMap(u => this.corners(u)), one = L.length === 1, n = this.now(); if (!one) return this.go(this.frame(pts, clamp(n.az, -180, 180), clamp(n.el, 36, 62), .08, 9), ms); const u = L[0], s = u.at[0] > 0 ? -1 : 1, rack = isRack(u.node.id); let best = null;
    /* the side from which most of it is in sight: first its front, a little from the side */
    for (const el of [rack ? 34 : 30, 44, 60]) for (const a of [26, -26, 52, -52, 154, -154]) { const v = this.frame(pts, u.rot + a * s, el, .1); v.d = close ? Math.max(v.d * 1.15, 1.8) : Math.max(v.d * 2.3, rack ? 8 : 6.5); const n = this.sight(v.t.clone().addScaledVector(away(v.az, v.el), v.d), u) - Math.abs(a) / 400 - el / 200; if (!best || n > best.n) best = Object.assign(v, { n }); if (n > 5.6) return this.go(v, ms); }
    this.go(best, ms);
  }
  pan(x, y) { const v = this.now(), a = v.az * RAD, s = v.d * .14; this.fitted = false; this.af = null; v.t.x += (Math.cos(a) * x + Math.sin(a) * y) * s; v.t.y += (Math.sin(a) * x - Math.cos(a) * y) * s; this.set(v); this.on.cam?.(this.cam); }
  zoomAt(px, py, f, ms) { const v = this.now(), h = this.hit(px, py)?.at || v.t; this.fitted = false; v.d = clamp(v.d / f, this.K.minDistance, this.K.maxDistance); v.t.sub(h).divideScalar(f).add(h); this.go(v, ms); }
  /* ---- drawing ---- */
  /* a computer that cannot keep up gets fewer pixels while something moves, not fewer units; standing still the picture is sharp.
     EKO-DT: it gets them back when it can keep up again, and fewer only where that makes it faster: a chip that spends its time on corners would only show a coarse
     picture. So every step down is checked, twice in vain and it stays sharp, and every lower setting is tried against the next higher one after 3 seconds, then ever
     more rarely. Judged every 12 pictures by the middle one of their times: a single stall says nothing */
  pace(gap) {
    const g = this.gaps ||= []; if (g.push(gap) < 12) return; const a = g.sort((x, y) => x - y)[6], q = this.trial, t = performance.now(), slow = a > 46, to = (v, up) => { this.trial = { a, up, from: this.fast }; this.fast = v; }; this.gaps = this.trial = null;
    if (q?.up && slow && q.a < a * .85) { this.fast = q.from; this.again = t + (this.rest = Math.min(6e5, (this.rest || 5e3) * 2)); }
    else if (q && !q.up && a > q.a * .85) { this.fast = q.from; this.vain++; }
    else if (this.fast < this.top && t >= this.again) to(Math.min(this.top, this.fast / .75), true);
    else if (slow && this.fast > .4 && this.vain < 2) { to(Math.max(.4, this.fast * .75)); this.again = Math.max(this.again, t + 3000); }
  }
  loop() {
    let last = 0, was = 0, drew = false; const still = matchMedia('(prefers-reduced-motion: reduce)');
    const step = t => {
      if (this.gone) return; requestAnimationFrame(step); if (document.hidden || !this.W || this.paused || this.hold || this.lost || !this.scene) { drew = false; return; } this.shift(); if (this.af) this.advance(t); else this.K.update();
      const run = this.flow && !still.matches && !this.halt && !this.soft, now = performance.now(), want = run || this.af || now - this.stir < 280 ? this.fast : this.fine, gap = t - was; was = t; if (!run && this.u.uTime.value) { this.u.uTime.value = 0; this.dirty = true; }
      if (drew && gap < 3000) this.pace(gap); if (want !== this.pr) this.pixels(want);
      const full = this.dirty; drew = full || run && t - last > 32; if (!drew) return; if (run) this.u.uTime.value += this.u.uTime.value ? Math.min(.1, (t - last) / 1000) : .002; last = t; this.draw(full);
    }; requestAnimationFrame(step);
  }
  draw(names = true) {
    this.dirty = false; const C = this.C, d = C.position.distanceTo(this.K.target), a = Math.max(.06, d * .012); if (Math.abs(a / C.near - 1) > .15) { C.near = a; C.far = d + 260; C.updateProjectionMatrix(); } C.updateMatrixWorld(); this.fill(false); const R = this.R, u = this.u.uPass, B = Object.values(this.box).flat(), was = B.map(x => x.visible);
    /* with a selection, what is lit is drawn after and over the rest: nothing stands in front of the path */
    if (this.m) { const K = Object.values(this.kinds), full = on => K.forEach(k => k.full?.forEach(x => { x.visible = on && x.count > 0; })), some = all => K.forEach(k => k.mesh.forEach(x => { x.count = all ? k.L.length : k.lit; }));
      R.autoClear = false; R.clear(); u.value = 1; B.forEach(x => { x.visible = false; }); full(R.shadowMap.needsUpdate); R.render(this.world, C); R.clearDepth(); u.value = 2; full(true); some(false); this.fixed.visible = false; B.forEach((x, i) => { x.visible = was[i]; }); const g = this.world.background; this.world.background = null; R.render(this.world, C); this.world.background = g; this.fixed.visible = true; some(true); u.value = 0; R.autoClear = true; } else R.render(this.world, C);
    if (names) this.labels();
  }
  destroy() { this.gone = true; removeEventListener('pointerup', this.upper); this.ro.disconnect(); this.K.dispose(); this.R.dispose(); this.R.forceContextLoss(); this.el.innerHTML = ''; }
  /* ---- pointer ---- */
  bind() {
    const c = this.cv, at = e => { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let down = null, far = 0, due = 0, last = 0;
    c.addEventListener('pointerdown', e => { down = e.isPrimary ? at(e) : null; far = 0; this.el.focus?.({ preventScroll: true }); this.el.classList.add('pan'); }); addEventListener('pointerup', this.upper = () => this.el.classList.remove('pan'));
    c.addEventListener('pointermove', e => { const p = at(e); if (down) { far = Math.max(far, Math.hypot(p[0] - down[0], p[1] - down[1])); if (e.buttons) return; } if (e.pointerType === 'touch' || due) return; due = requestAnimationFrame(() => { due = 0; this.hover(p); }); });
    c.addEventListener('pointerup', e => { if (down && far < 6 && e.button === 0) { const h = this.hit(...at(e)); this.on.pick?.(h && (h.key ? { key: h.key } : h.line != null ? { line: h.line } : null), e); } down = null; });
    c.addEventListener('dblclick', e => { const h = this.hit(...at(e)); if (h?.key) this.on.open?.(h.key, e); else this.zoomAt(...at(e), 1.8, 1); }); c.addEventListener('pointerleave', () => { this.over(null); this.on.leave?.(); }); c.addEventListener('contextmenu', e => e.preventDefault());
  }
  hover(p) { const h = this.hit(...p), k = h?.key || (h?.line != null ? 'l' + h.line : ''), fresh = k !== this.hk; if (fresh) { this.over(h?.key || null); this.cv.style.cursor = k ? 'pointer' : ''; } this.hk = k; this.on.hover?.(h?.key ? { key: h.key } : h?.line != null ? { line: h.line } : null, p, fresh); }
  over(key) { if (key === this.hot) return; this.hot = key; const a = [], v = key && this.nodes.get(key); if (v && !this.m?.sel.has(key)) { const c = this.corners(v.u, .035); for (const i of [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7]) a.push(c[i].x, c[i].y, c[i].z); } this.box.hov.forEach((x, i) => { x.visible = a.length > 0 && !!i; if (x.visible) { x.geometry.dispose(); x.geometry = new LineSegmentsGeometry(); x.geometry.setPositions(a); x.material.color.set(this.col.t2); } }); this.dirty = true; }
  /* what is under a point of the picture: a unit, a line, or only the building; { key | line, at } */
  hit(px, py) {
    if (!this.scene) return null; const C = this.C, o = C.position, d = V(px / this.W * 2 - 1, 1 - py / this.H * 2, .5).unproject(C).sub(o).normalize(), out = { t: 1e9 }, per = 2 * Math.tan(FOV / 2 * RAD) / this.H;
    for (const [P, I, wall] of this.solids) { if (wall && !this.walls) continue; for (let i = 0; i < I.length; i += 3) { const t = tri(o, d, P, I[i], I[i + 1], I[i + 2]); if (t > 0 && t < out.t) out.t = t; } }
    const m = this.m, lit = k => m.sel.has(k) || m.near.has(k) || m.up.has(k) || m.down.has(k) || !!m.alt?.has(k);
    /* the lit path is drawn over everything, so it is also found first */
    for (const first of m ? [true, false] : [false]) {
      const end = first ? 1e9 : out.t; let unit = null, tu = end + .02, line = null, tl = end + .05;
      for (const [key, { u }] of this.nodes) { if (u.hide || first && !lit(key)) continue; const t = obb(o, d, u); if (t > 0 && t < tu) { tu = t; unit = key; } }
      for (const [i, a, b, r] of this.segs) { if (!this.ps[4 * i] || m && !m.lines.has(i)) continue; const [t, q] = near(o, d, a, b); if (t > 0 && t - r < Math.min(tl, tu + .12) && q < r + Math.max(0, 3.2 * per * t - r * .4)) { tl = t - r; line = i; } }
      if (line == null && !unit && first) continue; const t = line != null ? tl : unit ? tu : out.t; return t > 9e8 ? null : { ...(line != null ? { line } : unit ? { key: unit } : {}), at: o.clone().addScaledVector(d, t) };
    }
  }
}
/* ray against a triangle, a turned box, a segment (distance along the ray, distance beside it) */
function tri(o, d, P, a, b, c) { const ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2], e1x = P[3 * b] - ax, e1y = P[3 * b + 1] - ay, e1z = P[3 * b + 2] - az, e2x = P[3 * c] - ax, e2y = P[3 * c + 1] - ay, e2z = P[3 * c + 2] - az, px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) return -1; const tx = o.x - ax, ty = o.y - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) return -1; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) / det; return v < 0 || u + v > 1 ? -1 : (e2x * qx + e2y * qy + e2z * qz) / det; }
function obb(o, d, u) { const a = -u.rot * RAD, c = Math.cos(a), s = Math.sin(a), x = o.x - u.at[0], y = o.y - u.at[1], O = [x * c - y * s, x * s + y * c, o.z - u.at[2]], Q = [d.x * c - d.y * s, d.x * s + d.y * c, d.z], b = u.box; let t0 = 0, t1 = 1e9; for (let i = 0; i < 3; i++) { if (Math.abs(Q[i]) < 1e-9) { if (O[i] < b[i] || O[i] > b[i + 3]) return -1; continue; } let p = (b[i] - O[i]) / Q[i], q = (b[i + 3] - O[i]) / Q[i]; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return -1; } return t0; }
function near(o, d, a, b) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = o.x - a[0], wy = o.y - a[1], wz = o.z - a[2], A = ux * ux + uy * uy + uz * uz, B = ux * d.x + uy * d.y + uz * d.z, Dd = ux * wx + uy * wy + uz * wz, Ew = d.x * wx + d.y * wy + d.z * wz, den = A - B * B; let s = den > 1e-9 * A ? clamp((Dd - B * Ew) / den, 0, 1) : 0; const t = B * s - Ew, x = wx + d.x * t - ux * s, y = wy + d.y * t - uy * s, z = wz + d.z * t - uz * s; return [t, Math.sqrt(x * x + y * y + z * z)]; }
