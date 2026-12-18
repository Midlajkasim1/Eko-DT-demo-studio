// WebGPU test build only (vite --mode webgpu): every `three/examples/jsm/postprocessing/*` import
// resolves here. Those passes are WebGL programs and cannot even load against three's WebGPU
// build, so the effects chain is switched off in this build: each pass constructs into an inert
// object that takes every setting and call and does nothing. The engine draws the scene directly
// under WebGPU (see fragmentsEngine's frame loop), so none of these is ever asked to draw.
// The WebGL build never loads this file.

/** An object that accepts any property, setting or call and does nothing. */
export function inert(): any {
  const store = new Map<PropertyKey, unknown>([
    ['enabled', false],
    ['passes', []],
  ])
  const proxy: any = new Proxy(function inertTarget() {}, {
    get(_target, key) {
      if (store.has(key)) return store.get(key)
      if (key === Symbol.iterator) return function* () {}
      if (key === Symbol.toPrimitive) return () => 0
      // Not a promise: an awaited inert object must not hang
      if (key === 'then') return undefined
      const child = inert()
      store.set(key, child)
      return child
    },
    set(_target, key, value) {
      store.set(key, value)
      return true
    },
    has: () => true,
    apply: () => inert(),
    construct: () => inert(),
  })
  return proxy
}

/** A class whose instances are inert: `new X(...)` and `class Y extends X` both work. */
const inertClass = () =>
  class {
    constructor(..._args: unknown[]) {
      return inert()
    }
  } as unknown as new (...args: any[]) => any

export const Pass = inertClass()
export const FullScreenQuad = inertClass()
export const EffectComposer = inertClass()
export const RenderPass = inertClass()
export const ShaderPass = inertClass()
export const OutputPass = inertClass()
export const SMAAPass = inertClass()
export const SSAOPass = inertClass()
export const GTAOPass = inertClass()
export const SSRPass = inertClass()
export const UnrealBloomPass = inertClass()
export const BokehPass = inertClass()
