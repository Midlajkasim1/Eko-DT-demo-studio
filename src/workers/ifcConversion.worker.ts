import * as FRAGS from '@thatopen/fragments'
import { IFCDISTRIBUTIONCIRCUIT, IFCDISTRIBUTIONSYSTEM, IFCRELASSIGNSTOGROUP, IFCSYSTEM } from 'web-ifc'
import { removeRanges, scanIfcGeometry, type IfcGeometryScan } from '@/lib/ifcGeometryScan'

export type IfcWorkerRequest =
  | { type: 'scan'; bytes: ArrayBuffer }
  | { type: 'convert'; wasmPath: string; removeRelationIds: number[] }

export type IfcWorkerResponse =
  | { type: 'report'; report: IfcGeometryScan['report'] }
  | { type: 'progress'; progress: number; label: string }
  | { type: 'done'; fragBytes: ArrayBuffer; conversionTimeMs: number }
  | { type: 'error'; message: string }

const scope = self as unknown as Worker
const reply = (msg: IfcWorkerResponse, transfer: Transferable[] = []) => scope.postMessage(msg, transfer)

const STAGE_LABELS: Record<FRAGS.ProgressData['process'], string> = {
  geometries: 'Converting geometry',
  attributes: 'Reading properties',
  relations: 'Reading relations',
  conversion: 'Writing .frag',
}

let source: Uint8Array | null = null
let scan: IfcGeometryScan | null = null

async function convert(wasmPath: string, removeRelationIds: number[]) {
  if (!source || !scan) throw new Error('The IFC file was not read before conversion')
  const { relationRanges } = scan
  const ranges = removeRelationIds.flatMap(id => {
    const range = relationRanges.get(id)
    return range ? [range] : []
  })
  const bytes = ranges.length ? removeRanges(source, ranges) : source
  source = null
  scan = null

  const importer = new FRAGS.IfcImporter()
  importer.wasm = { absolute: true, path: wasmPath }
  importer.includeMepConnectivity = true
  for (const system of [IFCSYSTEM, IFCDISTRIBUTIONSYSTEM, IFCDISTRIBUTIONCIRCUIT]) importer.classes.abstract.add(system)
  importer.relations.set(IFCRELASSIGNSTOGROUP, { forRelating: 'IsGroupedBy', forRelated: 'HasAssignments' })
  importer.parseOnce = true
  const start = performance.now()
  let lastPct = -1
  const result = await importer.process({
    bytes,
    progressCallback: (progress: number, data: FRAGS.ProgressData) => {
      const pct = Math.floor(progress * 100)
      if (pct === lastPct) return
      lastPct = pct
      reply({ type: 'progress', progress, label: STAGE_LABELS[data?.process] ?? '' })
    },
  })
  const fragBytes = result.slice().buffer as ArrayBuffer
  reply({ type: 'done', fragBytes, conversionTimeMs: performance.now() - start }, [fragBytes])
}

scope.onmessage = async (e: MessageEvent<IfcWorkerRequest>) => {
  const msg = e.data
  try {
    if (msg.type === 'scan') {
      source = new Uint8Array(msg.bytes)
      scan = scanIfcGeometry(source)
      reply({ type: 'report', report: scan.report })
    } else {
      await convert(msg.wasmPath, msg.removeRelationIds)
    }
  } catch (err) {
    reply({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
