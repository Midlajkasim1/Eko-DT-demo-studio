import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FacadeShellCancelled, startFacadeShell, type FacadeShellResult } from '@/lib/facadeShell'
import { startGlbShell } from '@/lib/glbShell'
import type { IfcGeometryReport } from '@/lib/ifcGeometryScan'

const HEAVY_TRIANGLES = 300_000

interface ImportState {
  /** What it is doing; null when idle */
  label: string | null
  error: string | null
  note: string | null
  review: { report: IfcGeometryReport; fileName: string } | null
}

const IDLE: ImportState = { label: null, error: null, note: null, review: null }

function describe({ glb, triangles, size: [width, height, depth] }: FacadeShellResult): string {
  const metres = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US'))
  const largest = Math.max(width, height, depth)
  const megabytes = glb.byteLength / 1e6
  return [
    `${metres(width)} × ${metres(depth)} m, ${metres(height)} m high, ${megabytes < 0.1 ? 'under 0.1' : megabytes.toFixed(1)} MB.`,
    largest < 3 || largest > 3000 ? 'That is an unusual size for a building, so check the scale.' : '',
    triangles > HEAVY_TRIANGLES ? `Its ${triangles.toLocaleString('en-US')} triangles can slow the map. A simpler model is better.` : '',
  ].filter(Boolean).join(' ')
}

export interface BuildingImport extends ImportState {
  busy: boolean
  /** Prepares a GLB or IFC file, then hands it to `save` */
  start: (file: File, save: (glb: ArrayBuffer) => Promise<void> | void) => Promise<void>
  /** Answers the IFC cut-out question; null cancels the import */
  decide: (removeRelationIds: number[] | null) => void
  cancel: () => void
  clear: () => void
}

export function useBuildingImport(): BuildingImport {
  const [state, setState] = useState<ImportState>(IDLE)
  const job = useRef<{ cancel(): void } | null>(null)
  const latest = useRef(0)
  const answer = useRef<((decision: number[] | null) => void) | null>(null)

  const decide = useCallback((decision: number[] | null) => {
    const resolve = answer.current
    answer.current = null
    setState(old => ({ ...old, review: null }))
    resolve?.(decision)
  }, [])

  const stop = useCallback(() => {
    latest.current++
    job.current?.cancel()
    job.current = null
    answer.current?.(null)
    answer.current = null
  }, [])

  useEffect(() => stop, [stop])

  const start = useCallback<BuildingImport['start']>(async (file, save) => {
    stop()
    const mine = latest.current
    const live = () => mine === latest.current
    const show = (label: string) => { if (live()) setState({ ...IDLE, label }) }

    const fromIfc = async (bytes: ArrayBuffer) => {
      const ifc = job.current = startFacadeShell(bytes)
      const report = await ifc.report
      let remove: number[] | null = []
      if (report.heavyCutOuts.length && live()) {
        setState({ ...IDLE, label: 'Waiting for your choice', review: { report, fileName: file.name } })
        remove = await new Promise<number[] | null>(resolve => { answer.current = resolve })
      }
      if (!remove || !live()) {
        ifc.cancel()
        throw new FacadeShellCancelled()
      }
      return ifc.build(remove, show)
    }
    const fromGlb = (bytes: ArrayBuffer) => {
      const glb = startGlbShell(bytes, show)
      job.current = glb
      return glb.result
    }

    show('Checking the file')
    try {
      const bytes = await file.arrayBuffer()
      if (!live()) return
      const built = await (/\.glb$/i.test(file.name) ? fromGlb(bytes) : fromIfc(bytes))
      if (!live()) return
      const note = describe(built)
      show('Saving the building')
      await save(built.glb)
      if (live()) setState({ ...IDLE, note })
    } catch (err) {
      if (!live()) return
      setState(err instanceof FacadeShellCancelled ? IDLE : { ...IDLE, error: err instanceof Error ? err.message : String(err) })
    }
  }, [stop])

  const cancel = useCallback(() => { stop(); setState(IDLE) }, [stop])

  return useMemo(
    () => ({ ...state, busy: state.label !== null, start, decide, cancel, clear: cancel }),
    [state, start, decide, cancel],
  )
}
