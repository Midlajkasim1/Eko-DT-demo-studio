/**
 * Numbers for comparing viewer builds (today's WebGL viewer, a newer three.js, later WebGPU).
 * Plain functions with no imports, so node can test them directly.
 */

/** A longer pause than this means the camera stopped: the viewer only draws when something changes */
const PAUSE_MS = 250
/** Shorter runs are too noisy to quote */
const MIN_RUN_MS = 1000

export interface MovementFps {
  average: number
  /** fps of the slowest single frame in the run */
  slowest: number
  seconds: number
}

/** Feed one timestamp per drawn frame; returns the last run of continuous drawing that lasted long enough */
export function createFrameMeter() {
  let start = 0
  let last = 0
  let frames = 0
  let longest = 0
  let result: MovementFps | null = null

  return {
    frame(now: number): void {
      const gap = now - last
      if (!frames || gap > PAUSE_MS) {
        start = now
        frames = 1
        longest = 0
      } else {
        frames++
        longest = Math.max(longest, gap)
        const span = now - start
        if (span >= MIN_RUN_MS && longest > 0) {
          result = { average: ((frames - 1) * 1000) / span, slowest: 1000 / longest, seconds: span / 1000 }
        }
      }
      last = now
    },
    read: (): MovementFps | null => result,
    reset(): void {
      frames = 0
      result = null
    },
  }
}

export interface LoadRecord {
  startedAt: number
  totalMs: number
  models: { name: string; sizeBytes: number; readMs?: number; parseMs?: number; openStartedAt?: number; finishedAt?: number; phase: string }[]
}

/** Splits the total load time. Models open one at a time, so the four parts add up to the total.
 *  Reading runs alongside them, so it is not a part of its own. */
export function loadBreakdown({ startedAt, totalMs, models }: LoadRecord) {
  const timed = models.filter(m => m.openStartedAt !== undefined && m.finishedAt !== undefined)
  if (!timed.length) return null
  const before = Math.min(...timed.map(m => m.openStartedAt!)) - startedAt
  const busy = timed.reduce((sum, m) => sum + (m.finishedAt! - m.openStartedAt!), 0)
  const opening = timed.reduce((sum, m) => sum + (m.parseMs ?? 0), 0)
  return { before, opening, after: busy - opening, between: totalMs - before - busy }
}

export interface GraphicsInfo {
  api: string
  gpu: string
  software: boolean
}

export function graphicsInfo(gl: any): GraphicsInfo {
  const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  return {
    api: webgl2 ? 'WebGL 2' : 'WebGL',
    gpu,
    software: /swiftshader|llvmpipe|software|basic render/i.test(gpu),
  }
}

/** Same readout for the WebGPU test build. WebGPURenderer can quietly fall back to its own WebGL 2 backend,
 *  so this only says "WebGPU" when the WebGPU backend is the one actually drawing. */
export function webgpuGraphicsInfo(renderer: any): GraphicsInfo {
  const backend = renderer?.backend
  if (!backend?.isWebGPUBackend) {
    const inner = backend?.gl ? graphicsInfo(backend.gl) : null
    return { api: 'WebGPU renderer on its WebGL 2 fallback', gpu: inner?.gpu ?? 'unknown', software: inner?.software ?? false }
  }
  const info = backend.device?.adapterInfo
  const gpu = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' · ') || 'unknown'
  return { api: 'WebGPU', gpu, software: info?.isFallbackAdapter === true || /swiftshader|software/i.test(gpu) }
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`
const megabytes = (bytes: number) => `${(bytes / 1048576).toFixed(0)} MB`

export function reportLines(input: {
  graphics: GraphicsInfo | null
  load: LoadRecord | null
  fps: MovementFps | null
  heapBytes: number | null
  screen: string
}): string[] {
  const { graphics, load, fps, heapBytes, screen } = input
  const lines = [
    graphics ? `${graphics.api} · ${graphics.gpu}` : 'Graphics: not available',
    ...(graphics?.software ? ['WARNING: software rendering, the graphics card is not used'] : []),
    `Drawing size: ${screen}`,
  ]

  if (load) {
    const size = load.models.reduce((sum, m) => sum + m.sizeBytes, 0)
    lines.push(`Load: ${seconds(load.totalMs)} · ${load.models.length} models · ${megabytes(size)}`)
    const parts = loadBreakdown(load)
    if (parts) {
      lines.push(
        `  before the first model opened: ${seconds(parts.before)}`,
        `  opening models: ${seconds(parts.opening)}`,
        `  after opening (measure, camera fit): ${seconds(parts.after)}`,
        `  between models: ${seconds(parts.between)}`,
      )
    }
    for (const m of load.models) {
      lines.push(m.phase === 'done'
        ? `  ${m.name}: read ${seconds(m.readMs ?? 0)}, open ${seconds(m.parseMs ?? 0)}`
        : `  ${m.name}: ${m.phase === 'deferred' ? 'hidden, not loaded' : m.phase}`)
    }
  } else {
    lines.push('Load: open a project to measure')
  }

  lines.push(fps
    ? `FPS while moving: ${fps.average.toFixed(0)} (slowest ${fps.slowest.toFixed(0)}, over ${fps.seconds.toFixed(1)} s)`
    : 'FPS while moving: turn the model for a few seconds')
  // Chrome and Edge only, and the model workers and graphics card are outside it
  lines.push(heapBytes === null ? 'Page memory: not reported by this browser' : `Page memory: ${megabytes(heapBytes)} (main page only)`)
  return lines
}
