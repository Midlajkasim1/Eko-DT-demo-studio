import { FacadeShellCancelled, type FacadeShellResult } from '@/lib/facadeShell'
import type { GlbWorkerResponse } from '@/workers/glbShell.worker'

export interface GlbShellJob {
  result: Promise<FacadeShellResult>
  cancel(): void
}

/** Prepares a GLB for the map on a worker. The file's buffer is transferred to it. */
export function startGlbShell(bytes: ArrayBuffer, onProgress: (label: string) => void): GlbShellJob {
  const worker = new Worker(new URL('../workers/glbShell.worker.ts', import.meta.url), { type: 'module' })
  let stop: (err: Error) => void = () => {}
  const result = new Promise<FacadeShellResult>((resolve, reject) => {
    stop = err => { worker.terminate(); reject(err) }
    worker.onmessage = (event: MessageEvent<GlbWorkerResponse>) => {
      const msg = event.data
      if (msg.type === 'progress') onProgress(msg.label)
      else if (msg.type === 'error') stop(new Error(msg.message))
      else {
        worker.terminate()
        resolve({ glb: msg.glb, triangles: msg.triangles, size: msg.size })
      }
    }
    worker.onerror = event => {
      event.preventDefault()
      stop(new Error(event.message || 'The building could not be prepared.'))
    }
    worker.postMessage(bytes, [bytes])
  })
  return { result, cancel: () => stop(new FacadeShellCancelled()) }
}
