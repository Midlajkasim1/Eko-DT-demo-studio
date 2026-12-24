import { WASM_PATH } from '@/constants/config'
import type { IfcGeometryReport } from '@/lib/ifcGeometryScan'
import type { FacadeWorkerRequest, FacadeWorkerResponse } from '@/workers/facadeShell.worker'

export interface FacadeShellResult {
  glb: ArrayBuffer
  triangles: number
  /** metres: width, height, depth */
  size: [number, number, number]
}

export class FacadeShellCancelled extends Error {
  constructor() {
    super('Cancelled')
  }
}

export interface FacadeShellJob {
  /** Resolves once the worker has read the file and counted its geometry */
  report: Promise<IfcGeometryReport>
  build(removeRelationIds: number[], onProgress: (label: string) => void): Promise<FacadeShellResult>
  cancel(): void
}

/** Converts an IFC to a map shell on a worker. The file's buffer is transferred to it. */
export function startFacadeShell(bytes: ArrayBuffer): FacadeShellJob {
  const worker = new Worker(new URL('../workers/facadeShell.worker.ts', import.meta.url), { type: 'module' })
  const send = (msg: FacadeWorkerRequest, transfer: Transferable[] = []) => worker.postMessage(msg, transfer)

  let pending: { resolve: (value: unknown) => void; reject: (err: Error) => void } | null = null
  let onProgress: ((label: string) => void) | null = null
  let finished = false

  const settle = (err: Error | null, value?: unknown) => {
    const waiting = pending
    pending = null
    if (err) waiting?.reject(err)
    else waiting?.resolve(value)
  }
  const stop = (err: Error) => {
    if (finished) return
    finished = true
    worker.terminate()
    settle(err)
  }

  worker.onmessage = (event: MessageEvent<FacadeWorkerResponse>) => {
    const msg = event.data
    if (msg.type === 'progress') onProgress?.(msg.label)
    else if (msg.type === 'report') settle(null, msg.report)
    else if (msg.type === 'error') stop(new Error(msg.message))
    else {
      finished = true
      worker.terminate()
      settle(null, { glb: msg.glb, triangles: msg.triangles, size: msg.size })
    }
  }
  worker.onerror = event => {
    event.preventDefault()
    stop(new Error(event.message || 'The building could not be placed.'))
  }

  const request = <T>(msg: FacadeWorkerRequest, transfer?: Transferable[]) =>
    new Promise<T>((resolve, reject) => {
      if (finished) return reject(new FacadeShellCancelled())
      pending = { resolve: resolve as (value: unknown) => void, reject }
      send(msg, transfer)
    })

  return {
    report: request<IfcGeometryReport>({ type: 'scan', bytes }, [bytes]),
    build(removeRelationIds, progress) {
      onProgress = progress
      const wasmBase = new URL(WASM_PATH, document.baseURI).href
      return request<FacadeShellResult>({ type: 'build', wasmBase, removeRelationIds })
    },
    cancel: () => stop(new FacadeShellCancelled()),
  }
}
