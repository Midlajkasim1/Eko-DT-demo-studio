/* From data/site.js (written by export_viewer.py) to things three.js can draw: geometry, one paint for everything, pictures. */
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const TYPE = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, u4: Uint32Array, f4: Float32Array };
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

/* the numbers are one packed block of text; the browser unpacks it by itself */
async function unpack(text) {
  let b; if (Uint8Array.fromBase64) b = Uint8Array.fromBase64(text); else { const s = atob(text), n = s.length; b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i); }
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('A picture of the model could not be read.')); i.src = src; });

/* on a light page the white supply and the dark base need other colours */
const LIGHT = { 'Line: main': '#22304A', 'Line: backup': '#22304A', 'Line: mech': '#5C6C84', 'Line: house': '#5C6C84', 'Line: read': '#5C6C84', 'Line: pair': '#5C6C84', 'Line: A': '#E08A00', 'Line: B': '#C73A80', 'Line: gr': '#7FA6CF', 'Line: lr': '#5FBFB2', 'Floor text txt': '#22304A', 'Floor text txtA': '#A85F00', 'Floor text txtB': '#A02A68', Base: '#B9C4D4', 'Wall: cut face': '#7A8AA4', 'Yard: concrete': '#A3AFC2', 'Roof: membrane': '#AAB5C6', 'Flow arrow': '#0E1930' };

export async function read(X) {
  const buf = await unpack(X.data), H = X.head, view = ([t, at, n]) => new TYPE[t](buf, at, n), pal = H.pal.map(p => ({ ...p })), [sheet, names] = await Promise.all([picture(X.pics.sheet), picture(X.pics.names)]);
  const tex = (i, a) => { const t = new THREE.Texture(i); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = a; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };

  /* ---- geometry ---- */
  function geo(q) {
    const n = q.n, P = view(q.p), O = view(q.o), M = view(q.m), pos = new Float32Array(n * 3), no = new Int8Array(n * 4), m = new Uint8Array(n * 4), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { pos[3 * i + j] = q.lo[j] + P[3 * i + j] * q.sc; no[4 * i + j] = O[3 * i + j]; } m[4 * i] = M[i]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(m, 4)); if (q.u) g.setAttribute('uv', new THREE.BufferAttribute(view(q.u), 2, true));
    if (q.x) { const x = view(q.x), k = x.length / n, a = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { a[2 * i] = x[k * i]; if (k > 1) a[2 * i + 1] = x[k * i + 1]; } g.setAttribute('aX', new THREE.BufferAttribute(a, 2)); }
    g.setIndex(new THREE.BufferAttribute(view(q.i), 1)); return g;
  }
  /* only the front of a name plate shows its part of the sheet; its edges take the colour of a corner of that part */
  function edges(g) {
    const U = g.attributes.uv.array = Uint16Array.from(g.attributes.uv.array), X = g.attributes.aX.array, I = g.index.array, front = new Map(), rest = [];
    for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2], ar = Math.abs((U[2 * b] - U[2 * a]) * (U[2 * c + 1] - U[2 * a + 1]) - (U[2 * c] - U[2 * a]) * (U[2 * b + 1] - U[2 * a + 1])); if (ar < 1e9) front.has(X[2 * a]) || front.set(X[2 * a], [U[2 * a], U[2 * a + 1]]); else rest.push(a, b, c); }
    for (const q of rest) { const k = front.get(X[2 * q]); if (k) { U[2 * q] = k[0]; U[2 * q + 1] = k[1]; } } return g;
  }
  /* the triangles for which test(first corner) holds, as a geometry that shares the corners */
  function part(g, test) { const I = g.index.array, a = []; for (let i = 0; i < I.length; i += 3) if (test(I[i])) a.push(I[i], I[i + 1], I[i + 2]); if (!a.length) return null; const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(a); return q; }
  const clear = g => { const m = g.attributes.aM.array; return i => pal[m[4 * i]].a < .999; }, solid = g => { const t = clear(g); return i => !t(i); };

  /* ---- a rack for the distance: a box with pictures of the real model on it ---- */
  function lightRack(t) {
    const at = n => { pal.push({ n, c: [.02, .02, .02], r: .5, m: 0, a: 1, pic: n }); return pal.length - 1; }, side = pal.findIndex(p => p.n === 'EKO_Panel'), x = .4, y = .6, z = 2, v = [], no = [], m = [], uv = [], ix = [];
    const face = (p, n, k, u = [[0, 0], [1, 0], [1, 1], [0, 1]]) => { const s = v.length / 3; p.forEach((q, i) => { v.push(...q); no.push(...n.map(c => c * 127), 0); m.push(k, 0, 0, 0); uv.push(...u[i]); }); ix.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    face([[-x, -y, 0], [x, -y, 0], [x, -y, z], [-x, -y, z]], [0, -1, 0], at(t + '_front')); face([[x, y, 0], [-x, y, 0], [-x, y, z], [x, y, z]], [0, 1, 0], at(t + '_back')); face([[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [0, 0, 1], at(t + '_top')); face([[-x, y, 0], [-x, -y, 0], [-x, -y, z], [-x, y, z]], [-1, 0, 0], side); face([[x, -y, 0], [x, y, 0], [x, y, z], [x, -y, z]], [1, 0, 0], side);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(no), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(m), 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(ix); return g;
  }
  /* EKO-DT: every large unit gets a lighter model for the distance too: its surface is at most FAR metres off, its lamps and screens stay as they are, and only
     stage3d.js decides from where on: there FAR is less than half a pixel. The corners stay those of the full model, so both share them */
  const FAR = .01; await MeshoptSimplifier.ready;
  function lighter(g) {
    const O = g.attributes.normal.array, M = g.attributes.aM.array, n = O.length / 4, no = new Float32Array(3 * n), keep = new Uint8Array(n); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) no[3 * i + j] = O[4 * i + j] / 127; const p = pal[M[4 * i]]; keep[i] = p.e || p.scr ? 1 : 0; }
    const [I] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(g.index.array), g.attributes.position.array, 3, no, 3, [.1, .1, .1], keep, 0, FAR, ['ErrorAbsolute']), q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(I, 1)); return q;
  }
  const types = {}; for (const k in H.types) { const g = geo(H.types[k]), o = part(g, solid(g)), c = part(g, clear(g)); types[k] = { solid: o, clear: c, box: H.box[k] }; } for (const k of ['RACKC', 'RACKA']) if (types[k]) types[k].light = lightRack(k); for (const q of Object.values(types)) if (!q.light && q.solid?.index.count > 6000) { q.light = lighter(q.solid); q.off = 2 * FAR; }
  const rg = geo(H.routes), routes = { solid: part(rg, solid(rg)), clear: part(rg, clear(rg)) }, sg = geo(H.supports), sx = sg.attributes.aX.array, supports = H.carry.map((s, i) => [s, part(sg, c => sx[2 * c] === i)]).filter(q => q[1]), bg = geo(H.building), wall = new Set(pal.map((p, i) => /^(Wall|Facade)/.test(p.n) ? i : -1)), bm = bg.attributes.aM.array;

  /* ---- all paints in one small table: colour and opacity; roughness, metal, glow and kind; picture place or tile pattern ---- */
  const W = pal.length, T = new Float32Array(W * 3 * 4), table = new THREE.DataTexture(T, W, 3, THREE.RGBAFormat, THREE.FloatType); table.minFilter = table.magFilter = THREE.NearestFilter;
  /* own: colours that belong to the page (the two feeds), by the name of the paint */
  function paint(light, own = {}) {
    pal.forEach((p, i) => {
      const c = own[p.n] ? lin(own[p.n]) : light && LIGHT[p.n] ? lin(LIGHT[p.n]) : p.c, kind = p.scr ? 1 : p.tile ? 2 : p.pic ? 3 : p.line ? 5 : p.n === 'Name sign' ? 4 : p.n === 'Air' ? 6 : 0, x = p.scr || p.pic ? H.cell[p.scr || p.pic] : p.tile || [0, 0, 1, 1];
      T.set([...c, p.a], i * 4); T.set([p.r, p.m, p.e ? Math.min(p.e, 3) : 0, kind], (W + i) * 4); T.set(x, (2 * W + i) * 4);
    }); table.needsUpdate = true;
  }
  paint(false);
  return { H, pal, table, paint, types, routes, supports, sign: edges(geo(H.sign)), building: { floor: part(bg, i => !wall.has(bm[4 * i])), walls: part(bg, i => wall.has(bm[4 * i])) }, text: geo(H.text), sheet: tex(sheet, 8), names: tex(names, 8) };
}

/* ---- the one paint: a standard material that reads the table. use: INST (many equal units), ROUTE (lines), SIGN (name plates) ----
   EKO-DT: the table is read for each pixel instead of each corner. There are 1.5 million corners' worth of triangles in a picture, and on a chip without
   a memory of its own that reading took most of the time; the picture is the same. */
export function material(site, uni, use = '', o = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, ...o }); m.defines = { ...m.defines, ...(use ? { [use]: '' } : {}) }; m.customProgramCacheKey = () => 'eko' + use + (o.transparent ? 't' : '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aM; flat varying float vK; varying vec2 vU; varying vec3 vW; flat varying float vD; uniform float uPass;
      #ifdef INST
        attribute vec4 iTint; attribute float iDim; flat varying vec4 vT;
      #endif
      #if defined(ROUTE) || defined(SIGN)
        attribute vec2 aX; uniform highp sampler2D uState; flat varying vec4 vP; varying float vS;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vK = aM.x; vU = vec2(0.); vD = 1.;
      #if defined(INST) || defined(SIGN)
        vU = uv;
      #endif
      #ifdef INST
        vT = iTint; vD = iDim;
      #endif
      #if defined(ROUTE) || defined(SIGN)
        vP = texelFetch(uState, ivec2(int(aX.x + .5), 0), 0); vS = aX.y; vD = vP.z; if (vP.x < .5) transformed = vec3(0., 0., -50.);
      #endif
      #if defined(INST) || defined(ROUTE) || defined(SIGN)
        if ((uPass > .5 && uPass < 1.5 && vD > .5) || (uPass > 1.5 && vD < .5)) transformed = vec3(0., 0., -50.);
      #endif`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 w4 = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        w4 = instanceMatrix * w4;
      #endif
      vW = (modelMatrix * w4).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying float vK; varying vec2 vU; varying vec3 vW; flat varying float vD; uniform highp sampler2D uPal; uniform sampler2D uSheet; uniform sampler2D uNames; uniform vec3 uGhost; uniform vec3 uOff; uniform float uTime; uniform float uGlow; uniform float uSmax; uniform float uAll; uniform float uSigns; uniform vec3 uLost; uniform vec3 uBat; uniform vec3 uPos;
      #ifdef INST
        flat varying vec4 vT;
      #endif
      #if defined(ROUTE) || defined(SIGN)
        flat varying vec4 vP; varying float vS;
      #endif
      vec3 ekoGlow;
      float ekoGrid(vec2 p, float gap) { vec2 f = abs(fract(p) - .5), w = fwidth(p) + 1e-5; vec2 d = smoothstep(.5 - gap - w, .5 - gap + w * .2, f); return max(d.x, d.y) * clamp(1.4 - max(w.x, w.y) * 1.8, 0., 1.); }`).replace('#include <color_fragment>', `
      int pk = int(vK + .5); vec4 vA = texelFetch(uPal, ivec2(pk, 0), 0), vB = texelFetch(uPal, ivec2(pk, 1), 0), vC = texelFetch(uPal, ivec2(pk, 2), 0); vec2 at = vC.xy + vU * vC.zw;
      float kind = vB.w; diffuseColor = vA; ekoGlow = vA.rgb * vB.z;
      if (kind > .5 && kind < 1.5) { diffuseColor.rgb = vec3(.01); ekoGlow = texture2D(uSheet, at).rgb * 1.15; }
      else if (kind > 1.5 && kind < 2.5) { float g = ekoGrid(vW.xy / vC.x, vC.y / vC.x); diffuseColor.rgb *= 1. - g * vC.z; if (vC.w > .5) { vec2 q = vW.xy / .06; float f = clamp(1.2 - max(fwidth(q.x), fwidth(q.y)) * 1.5, 0., 1.); diffuseColor.rgb *= 1. - .78 * f * (1. - smoothstep(.24, .36, length(fract(q) - .5))) - .2 * (1. - f); } }
      else if (kind > 2.5 && kind < 3.5) { vec3 p = texture2D(uSheet, at).rgb; diffuseColor.rgb = p * .42; ekoGlow = p * .5; }
      #ifdef SIGN
        { vec3 p = texture2D(uNames, vU).rgb; diffuseColor.rgb = p * .55; ekoGlow = p * .5; }
      #endif
      #ifdef INST
        /* the colour of a state steps back when you come close, so that the unit itself stays visible; the colours of a heat map (stronger than .8) do not */
        float tint = vT.a < .8 ? vT.a * mix(.45, 1., smoothstep(9., 42., distance(vW, cameraPosition))) : vT.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, vT.rgb * .6, tint); ekoGlow = mix(ekoGlow, vT.rgb * .55, tint);
      #endif
      #ifdef ROUTE
        /* a route: 0 carries nothing, 1/3 its supply is lost (rose marks with gaps, nothing moves), 2/3 from a battery (yellow marks move along), 1 as usual;
           half lit (vP.w) = the way that still works after a fault: green marks */
        if (kind > 4.5) {
          float run = step(.5, vP.y), lost = step(.2, vP.y) * (1. - run), bat = run * (1. - step(.8, vP.y)), alt = step(.3, vP.w) * (1. - step(.8, vP.w)), m = vS / 65535. * uSmax, x = fract((m - uTime * 1.7) / 3.4), gap = step(.64, fract(m / .8));
          vec3 c = mix(uOff, vA.rgb, run); c = mix(c, mix(uOff * .34, uLost * .8, gap), lost); c = mix(c, uBat, bat * step(.6, fract((m - uTime * .9) / 1.5))); c = mix(c, uPos, alt * step(.7, fract(m / 1.5)));
          diffuseColor.rgb = c; ekoGlow = c * uGlow * mix(.25, 1., max(run, lost * gap)) * (1. + run * (1. - bat) * step(.001, uTime) * 3.4 * pow(x, 5.)); if (vP.w > .3) ekoGlow *= 1.35; if (kind > 5.5) { diffuseColor.a = mix(.3, .62, run); }
        }
      #endif`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vB.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vB.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = ekoGlow;')
      .replace('#include <opaque_fragment>', `float lit = min(vD, uAll);
      outgoingLight = mix(uGhost + outgoingLight * .015, outgoingLight, lit); diffuseColor.a *= mix(.35, 1., lit);
      #include <opaque_fragment>`);
  };
  return m;
}
