/**
 * Which graphics engine Studio starts with: today's WebGL viewer or the WebGPU version. The rules only;
 * rendererSwitch.ts applies them in the browser. Plain functions with no imports, so node can test them.
 */

export type Engine = 'webgl' | 'webgpu'
/** What the person picked in Stats. Automatic follows the rules below. */
export type EnginePref = 'auto' | Engine
/** A separate graphics card (NVIDIA, AMD Radeon RX, Intel Arc A/B), built-in graphics, or none at all */
export type GpuClass = 'separate' | 'built-in' | 'software' | 'unknown'

/** Automatic picks WebGPU on a separate graphics card only once this is true. It stays false until the
 *  WebGPU version has its effects (colour grading, soft shadows, ink lines) and a re-test shows it turns
 *  at least as smoothly as WebGL: until then it would give those PCs a flatter picture for no gain. */
export const AUTO_USES_WEBGPU = false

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
  pref: EnginePref
  gpuClass: GpuClass
  /** The browser offers WebGPU at all (navigator.gpu) */
  hasWebgpu: boolean
  /** WebGPU already failed on this PC; kept until someone picks an engine again */
  failure: EngineFailure | null
  autoUsesWebgpu?: boolean
}): EngineDecision {
  const { pref, gpuClass, hasWebgpu, failure } = input
  const autoUsesWebgpu = input.autoUsesWebgpu ?? AUTO_USES_WEBGPU
  if (pref === 'webgl') return { engine: 'webgl', why: 'set to WebGL' }
  if (!hasWebgpu) return { engine: 'webgl', why: 'this browser has no WebGPU' }
  if (failure) return { engine: 'webgl', why: `WebGPU did not work on this PC: ${failure.reason}` }
  if (pref === 'webgpu') return { engine: 'webgpu', why: 'set to WebGPU' }
  if (!autoUsesWebgpu) return { engine: 'webgl', why: `automatic: WebGL for now (${describeGpuClass(gpuClass)})` }
  return gpuClass === 'separate'
    ? { engine: 'webgpu', why: `automatic: ${describeGpuClass(gpuClass)}` }
    : { engine: 'webgl', why: `automatic: ${describeGpuClass(gpuClass)}` }
}

export function parsePref(value: string | null | undefined): EnginePref {
  return value === 'webgl' || value === 'webgpu' ? value : 'auto'
}

export function parseFailure(value: string | null | undefined): EngineFailure | null {
  if (!value) return null
  try {
    const f = JSON.parse(value)
    return typeof f?.reason === 'string' && typeof f?.at === 'number' ? { reason: f.reason, at: f.at } : null
  } catch {
    return null
  }
}
