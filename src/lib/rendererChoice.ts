/**
 * Which graphics engine Studio starts with: today's WebGL viewer or the WebGPU version. Always automatic,
 * there is no setting for it. The rules only;
 * rendererSwitch.ts applies them in the browser. Plain functions with no imports, so node can test them.
 */

export type Engine = 'webgl' | 'webgpu'
/** A separate graphics card (NVIDIA, AMD Radeon RX, Intel Arc A/B), built-in graphics, or none at all */
export type GpuClass = 'separate' | 'built-in' | 'software' | 'unknown'

/** Automatic picks WebGPU on a separate graphics card only once this is true. It stays false until the
 *  WebGPU version has its effects (colour grading, soft shadows, ink lines) and a re-test shows it turns
 *  at least as smoothly as WebGL: until then it would give those PCs a flatter picture for no gain. */
export const AUTO_USES_WEBGPU = readFlag()

/** Off unless the server is started with VITE_AUTO_WEBGPU=1 (for testing the rule before it is switched on) */
function readFlag(): boolean {
  // Written out in full so Vite fills it in; plain node (the unit tests) has no import.meta.env
  return import.meta.env?.VITE_AUTO_WEBGPU === '1'
}

/** After this long, a PC where WebGPU failed tries it again (the driver may have been updated) */
export const FAILURE_EXPIRES_MS = 7 * 24 * 60 * 60 * 1000

export interface EngineFailure {
  reason: string
  at: number
}

export interface EngineDecision {
  engine: Engine
  why: string
}

/** Sorts the graphics name a browser reports (WebGL's unmasked renderer, e.g.
 *  "ANGLE (NVIDIA, NVIDIA RTX 2000 Ada Generation Laptop GPU ... Direct3D11 ...)") */
export function classifyGpu(name: string | null | undefined): GpuClass {
  const n = String(name ?? '').toLowerCase()
  if (!n.trim()) return 'unknown'
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(n)) return 'software'
  if (/tegra/.test(n)) return 'built-in'
  if (/nvidia|geforce|quadro|rtx|gtx/.test(n)) return 'separate'
  if (/intel/.test(n)) {
    // Intel Arc A- and B-series cards carry a model number; Core Ultra's built-in graphics is also named Arc, without one
    return /arc(\(tm\))?\s+(pro\s+)?[ab]\d{2,3}/.test(n) ? 'separate' : 'built-in'
  }
  if (/radeon|amd|\bati\b/.test(n)) {
    if (/\brx\s?\d{3,4}|radeon pro|firepro|\br9\s|\br7\s/.test(n)) return 'separate'
    if (/radeon(\(tm\))?\s+(graphics|vega)|vega \d+ graphics|radeon(\(tm\))?\s+\d{3}m\b/.test(n)) return 'built-in'
    return 'unknown'
  }
  if (/apple|adreno|mali|powervr|qualcomm/.test(n)) return 'built-in'
  return 'unknown'
}

const GPU_WORDS: Record<GpuClass, string> = {
  separate: 'separate graphics card',
  'built-in': 'built-in graphics',
  software: 'no graphics card in use (software drawing)',
  unknown: 'graphics not recognised',
}

export function describeGpuClass(gpuClass: GpuClass): string {
  return GPU_WORDS[gpuClass]
}

export function decideEngine(input: {
  gpuClass: GpuClass
  /** The browser offers WebGPU at all (navigator.gpu) */
  hasWebgpu: boolean
  /** WebGPU already failed on this PC (an expired failure is passed as null) */
  failure: EngineFailure | null
  autoUsesWebgpu?: boolean
}): EngineDecision {
  const { gpuClass, hasWebgpu, failure } = input
  const autoUsesWebgpu = input.autoUsesWebgpu ?? AUTO_USES_WEBGPU
  if (!hasWebgpu) return { engine: 'webgl', why: 'this browser has no WebGPU' }
  if (failure) return { engine: 'webgl', why: `WebGPU did not work on this PC: ${failure.reason}` }
  if (!autoUsesWebgpu) return { engine: 'webgl', why: `automatic: WebGL for now (${describeGpuClass(gpuClass)})` }
  return gpuClass === 'separate'
    ? { engine: 'webgpu', why: `automatic: ${describeGpuClass(gpuClass)}` }
    : { engine: 'webgl', why: `automatic: ${describeGpuClass(gpuClass)}` }
}

/** A stored failure, or null when there is none, it cannot be read, or it has expired */
export function parseFailure(value: string | null | undefined, now = Date.now()): EngineFailure | null {
  if (!value) return null
  try {
    const f = JSON.parse(value)
    if (typeof f?.reason !== 'string' || typeof f?.at !== 'number') return null
    return now - f.at < FAILURE_EXPIRES_MS ? { reason: f.reason, at: f.at } : null
  } catch {
    return null
  }
}
