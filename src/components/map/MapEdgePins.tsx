import { useEffect, useRef, useState } from 'react'
import { edgePins, type Box, type EdgePin, type EdgePlace } from '@/lib/mapEdgePins'
import type { MapEngine } from '@/lib/mapEngine'

const MARGIN = 14
/** Narrower than this beside the panel, the labels go below it instead */
const MIN_CLEAR = 260
/** From a themed pin's tip to the middle of its label, see projectsMap.css */
const PIN_LIFT = 24

function boxesOf(layer: HTMLElement, selector: string): Box[] {
  const outer = layer.getBoundingClientRect()
  return [...layer.querySelectorAll(`:scope > ${selector}`)].map(found => {
    const inner = found.getBoundingClientRect()
    return { left: inner.left - outer.left, top: inner.top - outer.top, right: inner.right - outer.left, bottom: inner.bottom - outer.top }
  })
}

function pinsNow(engine: MapEngine, layer: HTMLElement, places: EdgePlace[]): EdgePin[] {
  const { map } = engine
  const { clientWidth: width, clientHeight: height } = layer
  if (!width || !height || !places.length) return []
  const panels = boxesOf(layer, '.map-panel')
  const [panel] = panels
  const top = boxesOf(layer, '.map-topbar')[0]?.bottom ?? 0
  const tools = ['.map-controls', '.map-editor'].flatMap(s => boxesOf(layer, s))
  const right = Math.min(width, ...tools.map(box => box.left)) - MARGIN
  const beside = !!panel && right - panel.right >= MIN_CLEAR
  const clear: Box = {
    left: (beside ? panel.right : 0) + MARGIN,
    top: (panel && !beside ? panel.bottom : top) + MARGIN,
    right,
    bottom: height - MARGIN,
  }
  if (clear.bottom - clear.top < 80) return []
  const covers = [...panels, ...tools, ...boxesOf(layer, '.map-topbar > :not(.map-spacer)')]
  const { lng, lat } = map.getCenter()
  const camera = { center: [lng, lat] as [number, number], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), fov: map.getVerticalFieldOfView(), width, height }
  const drawn = places.map(place => ({ ...place, shift: engine.tagShift(place.id) }))
  return edgePins(drawn, camera, { left: 0, top: 0, right: width, bottom: height }, clear, covers, layer.dataset.theme ? PIN_LIFT : 0)
}

/** Pins outside the screen, named on its edge with an arrow towards them; a click flies there */
export function MapEdgePins({ engine, places }: { engine: MapEngine | null; places: EdgePlace[] }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [pins, setPins] = useState<EdgePin[]>([])

  useEffect(() => {
    const layer = hostRef.current?.parentElement
    if (!engine || !layer) return
    let frame = 0
    const update = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        const next = pinsNow(engine, layer, places)
        setPins(old => (old.length || next.length ? next : old))
      })
    }
    const { map } = engine
    map.on('move', update)
    map.on('idle', update)
    const sizes = new ResizeObserver(update)
    sizes.observe(layer)
    const panels = new MutationObserver(update)
    panels.observe(layer, { childList: true })
    update()
    return () => {
      cancelAnimationFrame(frame)
      map.off('move', update)
      map.off('idle', update)
      sizes.disconnect()
      panels.disconnect()
    }
  }, [engine, places])

  return (
    <div ref={hostRef} className="map-edge-pins">
      {pins.map(pin => (
        <button
          key={pin.id}
          type="button"
          className={`map-edge-pin ${Math.abs(pin.angle) < 90 ? 'map-edge-pin--right' : ''}`}
          style={{ left: pin.x - pin.width / 2, top: pin.y, width: pin.width }}
          title={`Show ${pin.name}`}
          aria-label={`${pin.name} is outside the screen. Show it.`}
          onClick={() => void engine?.flyToLocation(pin.id)}
        >
          <svg viewBox="0 0 20 20" width="14" height="14" style={{ transform: `rotate(${pin.angle}deg)` }} aria-hidden="true">
            <path d="M3 10h12M10.5 4.5 16 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{pin.name}</span>
        </button>
      ))}
    </div>
  )
}
