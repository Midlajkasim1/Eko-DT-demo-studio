/**
 * Starts Studio with the graphics engine rendererChoice.ts decides on. The two engines are two builds of
 * the app (see rendererApi.ts), served from the same address: a cookie tells the dev server which one to
 * hand out (vite.config.ts, rendererSwitchPlugin), so projects and settings stay shared. Switching means
 * one reload, so the choice is made at start-up.
 */
import { WEBGPU } from './rendererApi'
import {
  classifyGpu, decideEngine, parseFailure,
  type Engine, type EngineDecision, type EngineFailure, type GpuClass,
} from './rendererChoice'

export const RUNNING: Engine = WEBGPU ? 'webgpu' : 'webgl'

/** Held a manual pick in an earlier test version; removed so nothing overrides the automatic choice */
const OLD_PREF_KEY = 'eko.engine.pref'
const FAILURE_KEY = 'eko.engine.failure'
const NOTICE_KEY = 'eko.engine.failureShown'
const SWITCH_KEY = 'eko.engine.switching'
const COOKIE = 'eko-engine'
/** A reload that lands on the wrong build this soon after asking for a switch means the server cannot switch */
const SWITCH_WINDOW_MS = 30000

export interface EngineState extends EngineDecision {
  gpu: string
  gpuClass: GpuClass
  failure: EngineFailure | null
  /** Set when the decision could not be applied: this server only offers the engine that is running */
  stuck: string | null
}

let state: EngineState | null = null

const read = (store: Storage, key: string) => { try { return store.getItem(key) } catch { return null } }
const write = (store: Storage, key: string, value: string | null) => {
  try { if (value === null) store.removeItem(key); else store.setItem(key, value) } catch { /* private mode */ }
}

function setCookie(engine: Engine) {
  document.cookie = `${COOKIE}=${engine}; path=/; max-age=31536000; SameSite=Lax`
}

/** The graphics the browser actually draws with: on a laptop with two, the one Windows gives the browser */
function readGpuName(): string {
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
    if (!gl) return ''
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return name
  } catch {
    return ''
  }
}

function decide(): EngineState {
  write(localStorage, OLD_PREF_KEY, null)
  const failure = parseFailure(read(localStorage, FAILURE_KEY))
  // An expired failure is forgotten, so its notice can show again if WebGPU fails again
  if (!failure) { write(localStorage, FAILURE_KEY, null); write(localStorage, NOTICE_KEY, null) }
  const gpu = readGpuName()
  const gpuClass = classifyGpu(gpu)
  const decision = decideEngine({ gpuClass, failure, hasWebgpu: 'gpu' in navigator })
  return { ...decision, gpu, gpuClass, failure, stuck: null }
}

/** How Studio picked its engine this time, for the Stats panel */
export function engineState(): EngineState {
  return state ??= decide()
}

/** Run before the app loads. Returns true when the page is reloading into the other build. */
export function startEngineChoice(): boolean {
  const s = engineState()
  const asked = (() => {
    try { return JSON.parse(read(sessionStorage, SWITCH_KEY) || 'null') as { to: Engine; at: number } | null } catch { return null }
  })()
  if (s.engine === RUNNING) {
    write(sessionStorage, SWITCH_KEY, null)
    setCookie(RUNNING)
    return false
  }
  if (asked?.to === s.engine && Date.now() - asked.at < SWITCH_WINDOW_MS) {
    // Asked for the other build and got this one again: the server only has this one (a plain static copy,
    // or the WebGPU build failed to start). Stay, and say so in Stats.
    write(sessionStorage, SWITCH_KEY, null)
    setCookie(RUNNING)
    s.stuck = `${s.engine === 'webgpu' ? 'WebGPU' : 'WebGL'} was picked, but this server only offers ${RUNNING === 'webgpu' ? 'WebGPU' : 'WebGL'}`
    return false
  }
  write(sessionStorage, SWITCH_KEY, JSON.stringify({ to: s.engine, at: Date.now() }))
  setCookie(s.engine)
  location.reload()
  return true
}

/** The safety net: WebGPU is missing, would not start, or stopped. Note why and reopen Studio with WebGL. */
export function fallBackToWebgl(reason: string) {
  if (!WEBGPU) return
  console.warn(`Studio: WebGPU ${reason}; reopening with WebGL`)
  write(localStorage, FAILURE_KEY, JSON.stringify({ reason, at: Date.now() } satisfies EngineFailure))
  write(localStorage, NOTICE_KEY, null)
  write(sessionStorage, SWITCH_KEY, JSON.stringify({ to: 'webgl', at: Date.now() }))
  setCookie('webgl')
  location.reload()
}

let notice: string | null | undefined

/** The message for a WebGPU failure, on the first WebGL start after it (the same answer all through that page) */
export function fallbackNotice(): string | null {
  if (notice !== undefined) return notice
  const s = engineState()
  notice = null
  if (RUNNING === 'webgl' && s.failure && !read(localStorage, NOTICE_KEY)) {
    write(localStorage, NOTICE_KEY, '1')
    notice = `WebGPU did not work on this PC (${s.failure.reason}), so Studio opened with WebGL. It tries WebGPU again in a week.`
  }
  return notice
}
