import { IfcAPI } from 'web-ifc'
import { SHELL_TYPES, addGeometry, buildShell, createBuckets, roleOf } from '@/lib/facadeGeometry.mjs'
import { removeRanges, scanIfcGeometry, type IfcGeometryScan } from '@/lib/ifcGeometryScan'

export type FacadeWorkerRequest =
  | { type: 'scan'; bytes: ArrayBuffer }
  | { type: 'build'; wasmBase: string; removeRelationIds: number[] }

export type FacadeWorkerResponse =
  | { type: 'report'; report: IfcGeometryScan['report'] }
  | { type: 'progress'; label: string }
  | { type: 'done'; glb: ArrayBuffer; triangles: number }
  | { type: 'error'; message: string }

const scope = self as unknown as Worker
const reply = (msg: FacadeWorkerResponse, transfer: Transferable[] = []) => scope.postMessage(msg, transfer)

let source: Uint8Array | null = null
let scan: IfcGeometryScan | null = null

async function build(wasmBase: string, removeRelationIds: number[]) {
  if (!source || !scan) throw new Error('The IFC file was not read before the shell build')
  const { relationRanges } = scan
  const ranges = removeRelationIds.flatMap(id => {
    const range = relationRanges.get(id)
    return range ? [range] : []
  })
  const bytes = ranges.length ? removeRanges(source, ranges) : source
  source = null
  scan = null

  const api = new IfcAPI()
  let modelID = -1
  try {
    reply({ type: 'progress', label: 'Opening the IFC' })
    await api.Init((file: string) => new URL(file, wasmBase).href, true)
    modelID = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true })
    if (modelID < 0) throw new Error('web-ifc could not open this IFC')

    reply({ type: 'progress', label: 'Reading walls, windows, and roof' })
    const buckets = createBuckets()
    const geometry = new Map<number, { verts: Float32Array; indices: Uint32Array }>()
    api.StreamAllMeshesWithTypes(modelID, SHELL_TYPES, mesh => {
      const typeId = api.GetLineType(modelID, mesh.expressID)
      const placed = mesh.geometries
      for (let i = 0, n = placed.size(); i < n; i++) {
        const item = placed.get(i)
        const role = roleOf(typeId, item.color.w)
        if (!role) continue
        let cached = geometry.get(item.geometryExpressID)
        if (!cached) {
          const raw = api.GetGeometry(modelID, item.geometryExpressID)
          cached = {
            verts: api.GetVertexArray(raw.GetVertexData(), raw.GetVertexDataSize()),
            indices: api.GetIndexArray(raw.GetIndexData(), raw.GetIndexDataSize()),
          }
          raw.delete()
          geometry.set(item.geometryExpressID, cached)
        }
        if (cached.indices.length >= 3) {
          addGeometry(buckets[role], cached.verts, cached.indices, item.flatTransformation, mesh.expressID,
            [item.color.x, item.color.y, item.color.z])
        }
      }
      // FlatMesh is a value object. It has no delete(); web-ifc frees it after this callback.
    })
    geometry.clear()

    reply({ type: 'progress', label: 'Keeping the outside and baking shade' })
    const { glb, triangles } = await buildShell(buckets)
    const copy = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer
    reply({ type: 'done', glb: copy, triangles }, [copy])
  } finally {
    if (modelID >= 0) {
      try { api.CloseModel(modelID) } catch { /* the model may already be closed */ }
    }
    try { api.Dispose() } catch { /* wasm already gone */ }
  }
}

scope.onmessage = async (event: MessageEvent<FacadeWorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'scan') {
      source = new Uint8Array(msg.bytes)
      scan = scanIfcGeometry(source)
      reply({ type: 'report', report: scan.report })
    } else {
      await build(msg.wasmBase, msg.removeRelationIds)
    }
  } catch (err) {
    reply({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
