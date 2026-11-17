import { WASM_PATH } from '@/constants/config'
import type { IfcGeometryReport } from '@/lib/ifcGeometryScan'
import type { IfcWorkerRequest, IfcWorkerResponse } from '@/workers/ifcConversion.worker'

export interface ConversionResult {
  fragBytes: ArrayBuffer
  conversionTimeMs: number
}

export class ConversionCancelled extends Error {
  constructor() {
    super('Conversion cancelled')
  }
}

export interface IfcConversionJob {
  /** Resolves once the worker has read the file and counted its geometry */
  report: Promise<IfcGeometryReport>
  convert(removeRelationIds: number[], onProgress: (progress: number, label: string) => void): Promise<ConversionResult>
  cancel(): void
}

/** The file's buffer is transferred to the worker and is unusable here afterwards */
export function startIfcConversion(bytes: ArrayBuffer): IfcConversionJob {
  const worker = new Worker(new URL('../workers/ifcConversion.worker.ts', import.meta.url), { type: 'module' })
  const send = (msg: IfcWorkerRequest, transfer: Transferable[] = []) => worker.postMessage(msg, transfer)

  let pending: { resolve: (value: unknown) => void; reject: (err: Error) => void } | null = null
  let onProgress: ((progress: number, label: string) => void) | null = null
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

  worker.onmessage = (e: MessageEvent<IfcWorkerResponse>) => {
    const msg = e.data
    if (msg.type === 'progress') onProgress?.(msg.progress, msg.label)
    else if (msg.type === 'report') settle(null, msg.report)
    else if (msg.type === 'error') stop(new Error(msg.message))
    else {
      finished = true
      worker.terminate()
      settle(null, { fragBytes: msg.fragBytes, conversionTimeMs: msg.conversionTimeMs })
    }
  }
  worker.onerror = (e) => {
    e.preventDefault()
    stop(new Error(e.message || 'The conversion worker failed to start'))
  }

  const request = <T>(msg: IfcWorkerRequest, transfer?: Transferable[]) =>
    new Promise<T>((resolve, reject) => {
      if (finished) return reject(new ConversionCancelled())
      pending = { resolve: resolve as (value: unknown) => void, reject }
      send(msg, transfer)
    })

  return {
    report: request<IfcGeometryReport>({ type: 'scan', bytes }, [bytes]),
    convert(removeRelationIds, progress) {
      onProgress = progress
      const wasmPath = new URL(WASM_PATH, document.baseURI).href
      return request<ConversionResult>({ type: 'convert', wasmPath, removeRelationIds })
    },
    cancel: () => stop(new ConversionCancelled()),
  }
}
