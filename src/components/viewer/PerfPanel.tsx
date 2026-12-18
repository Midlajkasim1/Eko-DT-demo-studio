import { useEffect, useRef, useState } from 'react'
import { createFrameMeter, graphicsInfo, reportLines, webgpuGraphicsInfo, type LoadRecord } from '@/lib/perfReadout'
import { WEBGPU } from '@/lib/rendererApi'
import { describeGpuClass, type EnginePref } from '@/lib/rendererChoice'
import { RUNNING, engineForPref, engineState, setEnginePref } from '@/lib/rendererSwitch'
import { isFinishedPhase, useLoadingProgressStore } from '@/store/useLoadingProgressStore'
import type { FragmentsEngine } from '@/lib/fragmentsEngine'

// Loading usually ends before Stats is opened, and the store is cleared then, so the last load is kept here
let lastLoad: LoadRecord | null = null
let recordedSession = 0

useLoadingProgressStore.subscribe(({ startedAt, order, entries }) => {
  if (!order.length || startedAt === recordedSession) return
  if (!order.every(id => entries[id] && isFinishedPhase(entries[id].phase))) return
  recordedSession = startedAt
  lastLoad = { startedAt, totalMs: performance.now() - startedAt, models: order.map(id => entries[id]) }
})

/** Which engine runs and why, first in the readout so a copied report says it */
function engineLines(): string[] {
  const s = engineState()
  return [
    `Engine: ${RUNNING === 'webgpu' ? 'WebGPU' : 'WebGL'} (${s.why})`,
    ...(s.stuck ? [`  ${s.stuck}`] : []),
    `Graphics: ${describeGpuClass(s.gpuClass)}`,
  ]
}

/** Shown with the Stats box. Copy puts the same text on the clipboard. */
export function PerfPanel({ engineRef }: { engineRef: React.MutableRefObject<FragmentsEngine | null> }) {
  const [lines, setLines] = useState<string[]>([])
  const [copied, setCopied] = useState(false)
  const meter = useRef(createFrameMeter())

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    const onFrame = () => meter.current.frame(performance.now())
    engine.world.renderer.onAfterUpdate.add(onFrame)

    const refresh = () => {
      const renderer = engine.world.renderer.three
      const canvas = renderer.domElement
      setLines([...engineLines(), ...reportLines({
        graphics: WEBGPU ? webgpuGraphicsInfo(renderer) : graphicsInfo(renderer.getContext()),
        load: lastLoad,
        fps: meter.current.read(),
        heapBytes: (performance as any).memory?.usedJSHeapSize ?? null,
        screen: `${canvas.width} × ${canvas.height}`,
      })])
    }
    refresh()
    const timer = setInterval(refresh, 1000)

    return () => {
      clearInterval(timer)
      engine.world.renderer.onAfterUpdate.remove(onFrame)
    }
  }, [engineRef])

  const copy = async () => {
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const pickEngine = (pref: EnginePref) => {
    // A different engine means reloading Studio, which closes the open project
    if (engineForPref(pref) !== RUNNING && !window.confirm('Studio reloads to change the graphics engine, and the open project closes. Continue?')) return
    setEnginePref(pref)
  }

  return (
    <div className="perf-panel">
      <label className="perf-engine">
        Graphics engine{' '}
        <select value={engineState().pref} onChange={e => pickEngine(e.target.value as EnginePref)}>
          <option value="auto">Automatic</option>
          <option value="webgl">WebGL</option>
          <option value="webgpu">WebGPU</option>
        </select>
      </label>
      <pre>{lines.join('\n')}</pre>
      <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  )
}
