import { WASM_PATH } from '@/constants/config'
import type { FacadeWorkerRequest, FacadeWorkerResponse } from '@/workers/facadeShell.worker'

export interface FacadeShellJob {
  done: Promise<{ glb: ArrayBuffer; triangles: number }>
  cancel: () => void
}

/** Converts an IFC to a map shell on a worker. web-ifc is the same build the viewer already loads. */
export function buildFacadeShell(bytes: ArrayBuffer, onProgress: (label: string) => void): FacadeShellJob {
  const worker = new Worker(new URL('../workers/facadeShell.worker.ts', import.meta.url), { type: 'module' })
  const wasmBase = new URL(WASM_PATH, document.baseURI).href
  let settled = false
  let rejectDone: (err: Error) => void = () => {}

  const done = new Promise<{ glb: ArrayBuffer; triangles: number }>((resolve, reject) => {
    rejectDone = reject
    worker.onmessage = (event: MessageEvent<FacadeWorkerResponse>) => {
      const msg = event.data
      if (msg.type === 'progress') onProgress(msg.label)
      else if (msg.type === 'done') {
        settled = true
        worker.terminate()
        resolve({ glb: msg.glb, triangles: msg.triangles })
      } else {
        settled = true
        worker.terminate()
        reject(new Error(msg.message))
      }
    }
    worker.onerror = event => {
      event.preventDefault()
      if (settled) return
      settled = true
      worker.terminate()
      reject(new Error(event.message || 'The shell builder failed to start'))
    }
  })

  const request: FacadeWorkerRequest = { type: 'build', bytes, wasmBase }
  worker.postMessage(request, [bytes])

  return {
    done,
    cancel: () => {
      if (settled) return
      settled = true
      worker.terminate()
      rejectDone(new Error('Cancelled'))
    },
  }
}
