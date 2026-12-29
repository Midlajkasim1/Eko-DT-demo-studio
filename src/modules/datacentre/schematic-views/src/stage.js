/* The stage: camera, two SVG layers with a flow canvas between them, painting of states, picking. */
import { linesSvg, zonesSvg, nodeSvg, lampSvg, capsSvg } from './draw.js';
import { pathD, bbox, flight } from './geom.js';
import { hex } from './color.js';

const FLOW = { main: [5, 18, 90, 110], A: [3.4, 20, 96, 110], B: [2.6, 20, 96, 110], M: [2.4, 14, 86, 100], X: [3, 14, 60, 90], gs: [4, 34, 110, 60], gr: [3, 34, 110, 60], ls: [3, 20, 70, 70], lr: [3, 20, 70, 70], air: [0, 0, 0, 0], ai: [2, 9, 34, 60], gl: [3, 16, 40, 46], tl: [2.2, 12, 34, 60], bus: [0, 0, 0, 0], bat: [3, 5, 34, 44] };   // width, dash, gap, speed

const wide = {};   // the width of a sign, by its words

export class Stage {
  constructor(el, on) {
    this.el = el; this.on = on; this.cam = { x: 0, y: 0, k: 1 }; this.inset = { l: 0, t: 0, r: 0, b: 0 }; this.flow = true; this.t = 0; this.scene = null; this.S = null; this.hot = null;
    el.innerHTML = '<svg class="lay under" aria-hidden="true"><g class="cam"></g></svg><canvas class="fx" aria-hidden="true"></canvas><svg class="lay over" role="group" aria-label="Schematic"><g class="cam"></g></svg>';
    [this.u, this.o] = el.querySelectorAll('.cam'); this.cv = el.querySelector('canvas'); this.cx = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize(); this.bind(); this.loop();
  }
  resize() {
    const r = this.el.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), was = this.W; if (!r.width) return;   /* hidden or detached for a moment */
     this.W = r.width; this.H = r.height; this.d = d; this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d); this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px'; this.dirty = true;
    if (this.scene && was && this.fitted) this.fit(null, 0); else if (this.scene) this.apply();
  }
  /* ---- scene ---- */
  show(scene) {
    this.scene = scene; this.alive = null; this.nodes = new Map(); this.lines = scene.lines; this.hot = null;
    this.u.innerHTML = zonesSvg(scene.zones) + linesSvg(scene.lines) + '<g class="tmp"></g>'; this.o.innerHTML = scene.nodes.map(nodeSvg).join('') + capsSvg(scene.caps) + '<g class="tmp2"></g><g class="flt"></g>'; this.o.querySelectorAll('.cap').forEach((e, i) => e.style.setProperty('--m', scene.caps[i].m + 'px')); this.g = this.tiny = null;
    const by = new Map(scene.nodes.map(n => [n.key, n]));
    this.o.querySelectorAll('.n').forEach(g => { const n = by.get(g.dataset.n), r = {}; if (n.fm) g.style.setProperty('--fm', n.fm + 'px'); g.querySelectorAll('[data-r]').forEach(x => r[x.dataset.r] = x); this.nodes.set(n.key, { n, g, r, k: null }); });
    this.where = new Map(); for (const n of scene.nodes) for (const id of n.ids) { if (!this.where.has(id)) this.where.set(id, []); this.where.get(id).push(n.key); }
    this.le = scene.lines.map(() => []); this.u.querySelectorAll('.ln').forEach(p => this.le[+p.dataset.l].push(p)); this.p2 = scene.lines.map(l => new Path2D(l.st === 'air' ? `M${l.pts[0]}L${l.pts[1]}` : pathD(l.rev ? [...l.pts].reverse() : l.pts, l.r ?? 14)));
    this.el.dataset.scene = scene.id; this.tmp = this.u.querySelector('.tmp'); this.tmp2 = this.o.querySelector('.tmp2'); this.flt = this.o.querySelector('.flt'); this.harm = null; this.tags = this.at2 = ''; this.told = []; this.bounds = scene.bounds || bbox([...scene.nodes, ...scene.zones.filter(z => z.frame !== false)]);
    if (this.S) this.paint(this.S);
  }
  /* states and values; view(n, S) gives {k, a, b, ab, fa, fb, h} for a node, live(line, S) tells if it carries something */
  paint(S) {
    this.S = S; if (!this.scene) return;
    for (const v of this.nodes.values()) {
      const s = this.scene.view(v.n, S), { r, g } = v;
      if (s.k !== v.k) { g.dataset.k = v.k = s.k; if (r.l) r.l.innerHTML = lampSvg(s.k); }
      for (const f of ['a', 'b', 'ab']) if (r[f] && r[f].textContent !== (s[f] ?? '')) r[f].textContent = s[f] ?? '';
      if (v.n.racks) { const m = v.m || (v.m = [...g.querySelectorAll('.mini path')]); v.n.racks.forEach(([id], i) => { m[2 * i].classList.toggle('no', !S[id].fa); m[2 * i + 1].classList.toggle('no', !S[id].fb); }); }
      if (r.fa) for (const [e, on, f] of [[r.fa, s.fa, 'A'], [r.fb, s.fb, 'B']]) { e.classList.toggle('no', !on); e.classList.toggle('bat', !!on && !!s.weak?.includes(f)); }
      if (r.h) { const c = s.h || ''; if (v.h !== c) { v.h = c; r.h.style.fill = c; r.h.style.opacity = c ? .78 : 0; } }
      if (s.label && v.label !== s.label) { v.label = s.label; g.setAttribute('aria-label', s.label); }
    }
    const was = this.alive || []; this.alive = this.lines.map((l, i) => { const on = this.scene.live(l, S); if (on !== was[i]) this.le[i].forEach(p => { p.classList.toggle('dead', !on); if (on && l.net) p.parentNode.appendChild(p); }); return on; });
    /* a line that a power failure reaches: no supply, supply for some of its connections only, or supply from a battery */
    const old = this.harm || []; this.harm = this.lines.map((l, i) => { const h = this.scene.hurt?.(l, S) || ''; if (h !== (old[i] || '')) this.le[i].forEach(p => { if (old[i]) p.classList.remove(old[i]); if (h) p.classList.add(h); }); return h; });
    this.el.classList.toggle('faulty', !!S.F?.roots.length); this.origins(); this.regroup();
  }
  /* a sign on every origin. It depends on the zoom, because signs keep their size on the screen: far away the signs of units that stand together become
     one with a number; close up, where the text of a unit can be read, a sign that would cover another unit stays away and the unit says it itself */
  origins() {
    for (const v of this.told || []) v.r[v.f].textContent = v.said; this.told = [];
    const z = (this.g || 11.5) / 11.5, all = this.S?.F?.roots.length ? [...this.nodes.values()] : [], L = all.filter(v => v.k === 'fault' && v.n.kind !== 'cell' && v.n.kind !== 'tag'), C = [], G = [], box = (n, m = 0) => [n.x - m, n.y - m, n.x + n.w + m, n.y + n.h + m];
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], mid = c => (c.x0 + c.x1) / 2, at = c => [mid(c) - c.w * z / 2, c.y - 24 * z, mid(c) + c.w * z / 2, c.y], one = v => { const n = v.n, x = n.kind === 'pic' ? n.px + n.pw / 2 : n.x + n.w / 2; return { x0: x, x1: x, y: n.y - 9, w: 80, v: [v] }; };
    const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y: Math.min(a.y, b.y), w: 100, v: a.v.concat(b.v) }), add = c => { for (let i; (i = C.findIndex(q => hit(at(q), at(c)))) >= 0;) c = join(C.splice(i, 1)[0], c); C.push(c); }, read = ({ n }) => n.ids.length === 1 && (n.kind === 'pic' ? this.z >= 1 : this.cam.k >= .62);
    if (L.length <= 40) for (const v of L) { const m = v.n.kind === 'pic' ? 45 : 17, near = G.filter(g => g.some(q => hit(box(q.n, m), box(v.n, m)))); near.forEach(g => G.splice(G.indexOf(g), 1)); G.push([v, ...near.flat()]); }          // origins that stand together
    for (const g of G) {
      const c = g.map(one), cross = c.some((a, i) => c.some((b, j) => j < i && hit(at(a), at(b)))), over = () => c.some(a => all.some(({ n }) => n !== a.v[0].n && hit(at(a), [n.x + 10, n.y, n.x + n.w - 10, n.y + n.h])));
      if (g.every(read) && (cross || over())) for (const v of g) { v.f = v.r.ab ? 'ab' : 'a'; if (v.r[v.f]) { v.said = v.r[v.f].textContent; v.r[v.f].textContent = 'Root cause'; this.told.push(v); } } else if (cross) add(c.reduce(join)); else c.forEach(add);
    }
    const t = C.map(c => `<g class="rq" data-n="${c.v.map(v => v.n.key).join(' ')}" transform="translate(${mid(c)} ${c.y})"><g class="rc"><rect x="-38" y="-23" width="76" height="19" rx="9.5"/><path d="M-4.5-5h9L0 0z"/><text y="-9.4">${c.v.length > 1 ? c.v.length + ' root causes' : 'Root cause'}</text></g></g>`).join('');
    if (t === this.tags) return; this.tags = t; this.flt.innerHTML = t; this.signs(); if (t) requestAnimationFrame(() => this.flt.querySelectorAll('.rc').forEach(g => { const x = g.querySelector('text'), r = g.querySelector('rect'), w = wide[x.textContent] ||= Math.ceil(x.getComputedTextLength()) + 18; if (w > 20) { r.setAttribute('x', -w / 2); r.setAttribute('width', w); } else delete wide[x.textContent]; }));
  }
  signs() { this.flt?.querySelectorAll('.rq').forEach(g => g.classList.toggle('on', g.dataset.n.split(' ').some(k => this.nodes.get(k)?.g.classList.contains('on')))); }
  /* lines that move, grouped by style so that a frame costs one stroke per style */
  regroup() {
    const g = {}, off = this.el.dataset; this.airs = []; this.lines.forEach((l, i) => { if (!this.alive?.[i] || !FLOW[l.st] || l.st === 'bus' || l.still || (this.hot && !this.hot.has(i)) || off['no' + l.ly] === '1') return; if (l.st === 'air') return this.airs.push(l); const st = this.harm?.[i] === 'bat' ? 'bat' : l.st; (g[st] ||= { st, p: new Path2D() }).p.addPath(this.p2[i]); });
    this.groups = Object.values(g); this.dirty = true;
  }
  theme() { const c = getComputedStyle(this.el), q = n => hex(c.getPropertyValue(n)); this.col = { main: q('--f-main'), A: q('--f-a'), B: q('--f-b'), M: q('--f-m'), X: q('--f-x'), gs: q('--f-g'), gr: q('--f-g'), ls: q('--f-t'), lr: q('--f-t'), air: q('--f-air'), ai: q('--f-air'), gl: q('--f-g'), tl: q('--f-t'), bat: q('--wf') }; this.dirty = true; }
  loop() {
    let last = 0; const still = matchMedia('(prefers-reduced-motion: reduce)');
    const step = t => { if (this.gone) return; requestAnimationFrame(step); if (t - last < 30 || document.hidden || !this.W) return; const dt = Math.min(.1, (t - last) / 1000); last = t; const run = this.flow && !still.matches && !this.paused && !this.halt; if (run !== this.was) { this.was = run; this.el.classList.toggle('moving', run); } if (run) this.t += dt; if (run || this.dirty) this.draw(run); };
    requestAnimationFrame(step);
  }
  draw(run) {
    this.dirty = false; const { cx, cam, d } = this; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, this.cv.width, this.cv.height); if (!run || !this.groups || !this.col) return;
    cx.setTransform(cam.k * d, 0, 0, cam.k * d, -cam.x * cam.k * d, -cam.y * cam.k * d); const up = Math.min(2.2, Math.max(1, .55 / cam.k)); cx.lineCap = 'round'; cx.lineJoin = 'round';
    for (const { st, p } of this.groups) {
      const [w, a, b, v] = FLOW[st]; cx.strokeStyle = this.col[st]; cx.setLineDash([a * up, b * up]); cx.lineDashOffset = -this.t * v * up;
      cx.globalAlpha = .9; cx.lineWidth = w * up * .8; cx.stroke(p);
    }
    cx.setLineDash([]); cx.strokeStyle = this.col.air; cx.lineWidth = 3; cx.globalAlpha = .75; cx.beginPath();
    for (const l of this.airs) { const [[x0, y], [x1]] = l.pts, s = Math.sign(x1 - x0), t = l.h * .42, n = Math.abs(x1 - x0) - t - 12; for (let q = (this.t * 34) % 58; q < n; q += 58) { const x = x0 + s * (q + 6); cx.moveTo(x, y - t * .7); cx.lineTo(x + s * t * .7, y); cx.lineTo(x, y + t * .7); } }
    cx.stroke(); cx.globalAlpha = 1;
  }
  /* ---- camera ---- */
  apply() {
    const { cam } = this, m = `matrix(${cam.k} 0 0 ${cam.k} ${-cam.x * cam.k} ${-cam.y * cam.k})`; this.u.setAttribute('transform', m); this.o.setAttribute('transform', m);
    const q = Math.pow(1.07, Math.round(Math.log(cam.k) / Math.log(1.07))), f = +(14 * Math.pow(q, -.6)).toFixed(2), lw = +Math.min(2.2, Math.max(1, .55 / q)).toFixed(2),   /* steps of 7 %, so that a zoom does not restyle every label on every frame */
      z = (this.scene?.lod || [.45, .85, 1.7]).filter(q => cam.k >= q).length;
    /* the whole site on a small screen: below 7.4 px the names of single units give way to group names */
    const g = Math.round(11.5 / q), tiny = !!this.scene?.caps && Math.min(28, f) * cam.k < 7.4; if (g !== this.g) { this.g = g; this.el.style.setProperty('--g', g + 'px'); this.el.style.setProperty('--gs', (g / 11.5).toFixed(3)); } if (tiny !== this.tiny) { this.tiny = tiny; this.el.dataset.tiny = tiny ? '1' : '0'; }
    if (f !== this.f) { this.lw = 0; this.f = f; this.el.style.setProperty('--f', f + 'px'); } if (lw !== this.lw) { this.lw = lw; this.el.style.setProperty('--lw', lw); this.el.style.setProperty('--ls', Math.max(.34, Math.min(1.15, .82 * Math.pow(q, -.55))).toFixed(2)); } if (z !== this.z) { this.z = z; this.el.dataset.z = z; } if (this.S?.F?.roots.length && this.flt && this.at2 !== g + '|' + z) { this.at2 = g + '|' + z; this.origins(); }
    this.dirty = true; if (!this.flow) this.draw(false); this.on.cam?.(cam);
  }
  free() { const i = this.inset; return { x: i.l, y: i.t, w: Math.max(80, this.W - i.l - i.r), h: Math.max(80, this.H - i.t - i.b) }; }
  to(cam, ms = 1) {
    cancelAnimationFrame(this.af); const c = this.cam; cam.k = Math.min(this.kmax(), Math.max(this.kmin(), cam.k));
    if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.cam = cam; this.apply(); return; }
    const A = [c.x + this.W / 2 / c.k, c.y + this.H / 2 / c.k, this.W / c.k], B = [cam.x + this.W / 2 / cam.k, cam.y + this.H / 2 / cam.k, this.W / cam.k], f = flight(A, B), T = Math.min(1300, Math.max(260, f.ms * ms)), t0 = performance.now(), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const go = t => { const u = Math.min(1, (t - t0) / T), [x, y, w] = f.at(ease(u)), k = this.W / w; this.cam = u < 1 ? { k, x: x - w / 2, y: y - this.H / 2 / k } : cam; this.apply(); if (u < 1) this.af = requestAnimationFrame(go); }; this.af = requestAnimationFrame(go);
  }
  viewOf(b, pad = 12, max = 1.6) { const f = this.free(); pad = Math.min(pad, f.w / 6, f.h / 6); const k = Math.min((f.w - 2 * pad) / b.w, (f.h - 2 * pad) / b.h, max); return { k, x: b.x + b.w / 2 - (f.x + f.w / 2) / k, y: b.y + b.h / 2 - (f.y + f.h / 2) / k }; }
  kmin() { return this.bounds ? this.viewOf(this.bounds).k * .8 : .1; }
  kmax() { return 4; }
  fit(b, ms = 1, pad, max) { this.fitted = !b; this.on.fitted?.(!b); this.to(this.viewOf(b || this.bounds, pad, max), ms); }
  zoomAt(px, py, f, ms) { const c = this.cam, k = Math.min(this.kmax(), Math.max(this.kmin(), c.k * f)), wx = c.x + px / c.k, wy = c.y + py / c.k; this.fitted = false; this.to({ k, x: wx - px / k, y: wy - py / k }, ms); }
  /* bring nodes into view without moving more than needed */
  reveal(keys, ms = 1, kWant) {
    const l = keys.map(k => this.nodes.get(k)?.n).filter(Boolean); if (!l.length) return; const b = bbox(l), f = this.free(), c = this.cam, k = kWant ? Math.max(c.k, kWant) : c.k, m = Math.min(60, f.w / 6, f.h / 6);
    const inside = (b.x - c.x) * c.k > f.x + m && (b.x + b.w - c.x) * c.k < f.x + f.w - m && (b.y - c.y) * c.k > f.y + m && (b.y + b.h - c.y) * c.k < f.y + f.h - m; if (inside && k === c.k) return;
    this.fitted = false; if (b.w * k > f.w - m || b.h * k > f.h - m) return this.fit(b, ms, m, k); this.to({ k, x: b.x + b.w / 2 - (f.x + f.w / 2) / k, y: b.y + b.h / 2 - (f.y + f.h / 2) / k }, ms);
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.af); this.ro.disconnect(); this.el.innerHTML = ''; }
  /* ---- pointer ---- */
  bind() {
    const el = this.el, P = new Map(); let drag = null, moved = 0, pinch = null;
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = at(e); if (e.ctrlKey || !e.shiftKey && Math.abs(e.deltaX) < 2) this.zoomAt(x, y, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : e.deltaMode ? .05 : .0016)), 0); else { this.fitted = false; this.to({ ...this.cam, x: this.cam.x + (e.deltaX || e.deltaY) / this.cam.k, y: this.cam.y + (e.shiftKey ? 0 : e.deltaY) / this.cam.k }, 0); } }, { passive: false });
    el.addEventListener('pointerdown', e => { if (e.button > 1) return; cancelAnimationFrame(this.af); P.set(e.pointerId, at(e)); moved = 0; el.focus?.({ preventScroll: true }); if (P.size === 1) drag = { p: at(e), c: { ...this.cam } }; else if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c: { ...this.cam } }; drag = null; } });
    el.addEventListener('pointermove', e => {
      if (!P.has(e.pointerId)) { this.hover(e, at(e)); return; } P.set(e.pointerId, at(e));
      if (pinch && P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = pinch.c, k = Math.min(this.kmax(), Math.max(this.kmin(), c.k * d / pinch.d)); moved = 99; this.fitted = false; this.to({ k, x: c.x + pinch.m[0] / c.k - m[0] / k, y: c.y + pinch.m[1] / c.k - m[1] / k }, 0); return; }
      if (!drag) return; const [x, y] = at(e), dx = x - drag.p[0], dy = y - drag.p[1]; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved < 5) return; if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId); el.classList.add('pan'); this.on.leave?.(); this.fitted = false; this.to({ k: drag.c.k, x: drag.c.x - dx / drag.c.k, y: drag.c.y - dy / drag.c.k }, 0);
    });
    const up = e => { if (!P.delete(e.pointerId)) return; pinch = null; el.classList.remove('pan'); if (drag && moved < 5 && e.type === 'pointerup') this.click(e); drag = null; if (P.size === 1) drag = { p: [...P.values()][0], c: { ...this.cam } }; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('dblclick', e => { const n = this.pick(e); if (n?.key) this.on.open?.(n.key, e); else { const [x, y] = at(e); this.zoomAt(x, y, 1.8, 1); } });
    el.addEventListener('keydown', e => { const g = e.target.closest?.('.n'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.on.pick?.({ key: g.dataset.n }, e); } });
    el.addEventListener('pointerleave', e => { this.on.leave?.(); if (P.has(e.pointerId) && !el.hasPointerCapture(e.pointerId)) { P.delete(e.pointerId); drag = pinch = null; } });
  }
  pick(e) { const g = e.target.closest?.('.n'); if (g) return { key: g.dataset.n }; const l = e.target.closest?.('.ln'); if (l) return { line: +l.dataset.l }; const z = e.target.closest?.('[data-go]'); return z ? { go: z.dataset.go } : null; }
  click(e) { this.on.pick?.(this.pick(e), e); }
  hover(e, p) { const h = this.pick(e), k = h ? JSON.stringify(h) : ''; if (k !== this.hk) { this.hov?.forEach(q => q.classList.remove('hov')); this.hov = h?.line != null ? this.le[h.line] : null; this.hov?.forEach(q => q.classList.add('hov')); } this.on.hover?.(h, p, k !== this.hk); this.hk = k; }
  /* ---- emphasis: sel = selected key, sets of node keys and line numbers; null clears ---- */
  mark(m) {
    const el = this.el; this.hot = m ? m.lines : null; el.classList.toggle('marked', !!m);
    for (const [k, v] of this.nodes) { const c = v.g.classList; c.toggle('sel', !!m && m.sel.has(k)); c.toggle('hit1', !!m && m.near.has(k)); c.toggle('up', !!m && m.up.has(k)); c.toggle('down', !!m && m.down.has(k)); c.toggle('alt', !!m?.alt?.has(k)); c.toggle('on', !!m && (m.sel.has(k) || m.near.has(k) || m.up.has(k) || m.down.has(k) || !!m.alt?.has(k))); c.toggle('bad', !!m?.bad?.has(k)); }
    el.classList.toggle('trace', !!m?.fault); this.signs();
    const has = new Set(); this.le.forEach((ps, i) => { const h = !!m && m.lines.has(i); const w = h && !!m.second?.has(i); ps.forEach(p => { p.classList.toggle('on', h); p.classList.toggle('second', w); if (h) has.add(p.closest('.net')); }); }); this.u.querySelectorAll('.net').forEach(g => g.classList.toggle('has', has.has(g)));
    this.tmp.innerHTML = m?.under || ''; this.tmp2.innerHTML = m?.over || ''; this.regroup();
  }
}
