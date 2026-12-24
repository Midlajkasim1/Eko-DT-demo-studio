import { useEffect, useRef, useState } from 'react'
import { AXES, offsetOf, startBuildingDrag, type DragPart, type Metres } from '@/lib/buildingDrag'
import type { MapEngine } from '@/lib/mapEngine'
import type { MapFacade } from '@/types'

const ARROW = 96
const ARROW_START = 16
const RING = 66
const PAD = 11
const RING_STEPS = 48
/** An arrow pointing at the viewer is too short to grab */
const SHORTEST = 22

type Pixel = [x: number, y: number]
interface Shape {
  axes: { part: 'x' | 'y' | 'z'; from: Pixel; to: Pixel }[]
  ring: string
  pad: string
  center: Pixel
}

const NAMES = { x: 'X', y: 'Y', z: 'Z' }
const pathOf = (points: (Pixel | null)[]) => (points.every(Boolean) ? points.map((p, i) => `${i ? 'L' : 'M'}${p![0].toFixed(1)} ${p![1].toFixed(1)}`).join('') + 'Z' : '')

function shapeNow(engine: MapEngine, id: string, building: MapFacade): Shape | null {
  const view = engine.building(id)
  if (!view) return null
  const at = offsetOf(building)
  const center = view.project(at)
  if (!center) return null
  const { from } = view.ray(...center)
  const distance = Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2])
  const pixel = (2 * distance * Math.tan((engine.map.getVerticalFieldOfView() * Math.PI) / 360)) / engine.map.getCanvas().clientHeight
  const plus = (by: Metres, pixels: number) => view.project(at.map((n, i) => n + by[i] * pixels * pixel) as Metres)
  return {
    axes: (['x', 'y', 'z'] as const).flatMap(part => {
      const [start, to] = [plus(AXES[part], ARROW_START), plus(AXES[part], ARROW)]
      return start && to && Math.hypot(to[0] - center[0], to[1] - center[1]) > SHORTEST ? [{ part, from: start, to }] : []
    }),
    ring: pathOf(Array.from({ length: RING_STEPS }, (_, i) => {
      const angle = (i / RING_STEPS) * Math.PI * 2
      return plus([Math.cos(angle), 0, Math.sin(angle)], RING)
    })),
    pad: pathOf(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => plus([x, 0, y], PAD))),
    center,
  }
}

function readout(part: DragPart, building: MapFacade): string {
  const [east, up, south] = offsetOf(building)
  const metres = (n: number) => `${Number(n.toFixed(1))} m`
  if (part === 'turn') return `${Number((((building.rotation?.[1] ?? 0) * 180) / Math.PI).toFixed(1))}°`
  if (part === 'ground') return `X ${metres(east)} · Y ${metres(south)}`
  return `${NAMES[part]} ${metres({ x: east, y: south, z: up }[part])}`
}

const arrowHead = ({ from, to }: { from: Pixel; to: Pixel }) => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
  const [x, y] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
  return `M${to[0] + x * 11} ${to[1] + y * 11}L${to[0] - y * 6} ${to[1] + x * 6}L${to[0] + y * 6} ${to[1] - x * 6}Z`
}

interface BuildingGizmoProps {
  engine: MapEngine | null
  id: string
  building: MapFacade
  /** Once, when a drag ends */
  onChange: (building: MapFacade) => void
}

/** Handles on a building in 3D: drag it, one of its axes, or the ring that turns it. The number fields do the same without a pointer. */
export function BuildingGizmo({ engine, id, building, onChange }: BuildingGizmoProps) {
  const [shape, setShape] = useState<Shape | null>(null)
  const [dragging, setDragging] = useState<{ part: DragPart; text: string } | null>(null)
  const live = useRef(building)
  const saved = useRef({ building, onChange })
  const begin = useRef<(event: PointerEvent, part: DragPart, height?: number) => void>(() => {})

  useEffect(() => {
    saved.current = { building, onChange }
    live.current = building
  }, [building, onChange])

  useEffect(() => {
    if (!engine) return
    const { map } = engine
    const container = map.getContainer()
    const update = () => setShape(shapeNow(engine, id, live.current))
    map.on('render', update)
    update()

    let finish: ((keep: boolean) => void) | null = null
    let swallowClick = false
    const rayAt = (event: PointerEvent) => {
      const box = container.getBoundingClientRect()
      return engine.building(id)?.ray(event.clientX - box.left, event.clientY - box.top)
    }

    begin.current = (event, part, height) => {
      const first = rayAt(event)
      if (!first || finish || event.button !== 0 || event.ctrlKey) return
      event.preventDefault()
      const { building: before } = saved.current
      const follow = startBuildingDrag(part, before, first, height)
      const show = (next: MapFacade) => {
        live.current = next
        engine.building(id)?.move(next)
      }
      const onMove = (e: PointerEvent) => {
        if (e.pointerId !== event.pointerId) return
        const ray = rayAt(e)
        const next = ray && follow(ray, e.shiftKey)
        if (!next) return
        show(next)
        setDragging({ part, text: readout(part, next) })
      }
      const onUp = (e: PointerEvent) => { if (e.pointerId === event.pointerId) finish?.(e.type === 'pointerup') }
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish?.(false) }
      finish = keep => {
        finish = null
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        window.removeEventListener('keydown', onKey)
        setDragging(null)
        const after = live.current
        if (after === before) return
        swallowClick = true
        window.setTimeout(() => { swallowClick = false })
        if (keep) saved.current.onChange(after)
        else show(before)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
      window.addEventListener('keydown', onKey)
    }

    const onDown = (event: PointerEvent) => {
      if (event.target !== map.getCanvas()) return
      const box = container.getBoundingClientRect()
      const grabbed = engine.building(id)?.grab(event.clientX - box.left, event.clientY - box.top)
      if (grabbed) begin.current(event, 'ground', grabbed[1])
    }
    const hold = (event: Event) => { if (finish || (event.type === 'click' && swallowClick)) event.stopPropagation() }
    container.addEventListener('pointerdown', onDown, true)
    for (const type of ['mousedown', 'touchstart', 'click']) container.addEventListener(type, hold, true)
    return () => {
      finish?.(false)
      map.off('render', update)
      container.removeEventListener('pointerdown', onDown, true)
      for (const type of ['mousedown', 'touchstart', 'click']) container.removeEventListener(type, hold, true)
    }
  }, [engine, id])

  if (!shape) return null
  const grab = (part: DragPart) => ({
    className: `building-gizmo-part building-gizmo-part--${part} ${dragging?.part === part ? 'active' : ''}`,
    'data-part': part,
  })
  return (
    <svg
      className={`building-gizmo ${dragging ? 'building-gizmo--dragging' : ''}`}
      aria-hidden="true"
      onPointerDown={event => {
        const part = (event.target as Element).closest('[data-part]')?.getAttribute('data-part')
        if (part) begin.current(event.nativeEvent, part as DragPart)
      }}
    >
      <g {...grab('turn')}>
        <path className="building-gizmo-hit" d={shape.ring} />
        <path className="building-gizmo-halo" d={shape.ring} />
        <path className="building-gizmo-line" d={shape.ring} />
      </g>
      <g {...grab('ground')}>
        <path className="building-gizmo-hit" d={shape.pad} />
        <path className="building-gizmo-fill" d={shape.pad} />
      </g>
      {shape.axes.map(axis => {
        const line = `M${axis.from.join(' ')}L${axis.to.join(' ')}`
        const [x, y] = [axis.to[0] - shape.center[0], axis.to[1] - shape.center[1]]
        const beyond = 1 + 24 / (Math.hypot(x, y) || 1)
        return (
          <g key={axis.part} {...grab(axis.part)}>
            <path className="building-gizmo-hit" d={line} />
            <path className="building-gizmo-halo" d={line} />
            <path className="building-gizmo-line" d={line} />
            <path className="building-gizmo-fill" d={arrowHead(axis)} />
            <text x={shape.center[0] + x * beyond} y={shape.center[1] + y * beyond}>{NAMES[axis.part]}</text>
          </g>
        )
      })}
      {dragging && <text className="building-gizmo-readout" x={shape.center[0]} y={shape.center[1] + 40}>{dragging.text}</text>}
    </svg>
  )
}
