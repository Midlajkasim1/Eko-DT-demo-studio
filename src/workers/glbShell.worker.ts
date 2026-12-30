import { buildModelShell } from '@/lib/facadeGeometry.mjs'
import { readGlb } from '@/lib/glbGeometry'

export type GlbWorkerResponse =
  | { type: 'progress'; label: string }
  | { type: 'done'; glb: ArrayBuffer; triangles: number; size: [number, number, number] }
  | { type: 'error'; message: string }

const scope = self as unknown as Worker
const reply = (msg: GlbWorkerResponse, transfer: Transferable[] = []) => scope.postMessage(msg, transfer)

scope.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    const { buckets, triangles: found } = await readGlb(event.data)
    reply({ type: 'progress', label: `Preparing ${found.toLocaleString('en-US')} triangles` })
    const { glb, triangles, size } = await buildModelShell(buckets)
    const copy = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer
    reply({ type: 'done', glb: copy, triangles, size }, [copy])
  } catch (err) {
    reply({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
