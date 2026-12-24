import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/styles/map.css'
import '@/styles/projectsMap.css'
import { MapControls } from '@/components/map/MapControls'
import { cityIndexUrl, findCityRegion } from '@/data/regions'
import { useMapEngine } from '@/hooks/useMapEngine'
import { createAssetResolver } from '@/lib/mapAssets'
import { blankMapConfig, withBuiltinRenders } from '@/lib/mapConfig'
import type { MapCityRef } from '@/lib/mapEngine'
import type { LngLat, MapConfig, MapMode, MapTheme } from '@/types'

export interface MapProject {
  id: string
  name: string
  position: LngLat
  modelCount: number
}

interface ProjectsMapProps {
  title: string
  projects: MapProject[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpen: (id: string) => void
  /** Studio only: a click on the map puts the project here */
  onPlace?: (position: LngLat) => void
  onMove?: (id: string, position: LngLat) => void
  onExit?: () => void
  exitLabel?: string
  children?: ReactNode
}

const MAX_ZOOM_2D = 15
const resolveAsset = createAssetResolver({}, null)

/** Every project as a pin on the bundled region map, in 2D and on the 3D city */
export function ProjectsMap({ title, projects, selectedId, onSelect, onOpen, onPlace, onMove, onExit, exitLabel, children }: ProjectsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<MapMode>('2d')
  const [theme, setTheme] = useState<MapTheme>('dark')

  const config = useMemo<MapConfig>(() => {
    const blank = blankMapConfig()
    return withBuiltinRenders({
      ...blank,
      ...(mode === '2d' ? { maxZoom: MAX_ZOOM_2D } : {}),
      city: {},
      locations: projects.map(p => ({
        id: p.id, name: p.name, position: p.position, modelIds: Array.from({ length: p.modelCount }, () => p.id),
      })),
    })
  }, [projects, mode])

  const region = findCityRegion(config.camera.center)
  const city = useMemo<MapCityRef | null>(
    () => (region?.city ? { url: cityIndexUrl(region), bounds: region.city.bounds } : null),
    [region],
  )
  const options = useMemo(
    () => ({ config, levelId: null, resolveAsset, mode, theme, city }),
    [config, mode, theme, city],
  )

  const { engine, ready } = useMapEngine(containerRef, options, {
    onSelectLocation: location => { if (!onPlace) onSelect(location.id) },
    onOpenLocation: location => { if (!onPlace) onOpen(location.id) },
    onMapClick: position => (onPlace ? onPlace(position) : onSelect(null)),
    onLocationMoved: onMove,
  })

  const movable = !!onMove && !onPlace
  useEffect(() => { engine?.setDraggable(movable) }, [engine, movable])

  useEffect(() => {
    if (!engine || !ready) return
    engine.setSelected(selectedId)
    if (selectedId) void engine.flyToLocation(selectedId)
  }, [engine, ready, selectedId])

  return (
    <div
      className={`map-layer projects-map ${mode === '3d' ? 'map-layer--city' : ''} ${onPlace ? 'projects-map--placing' : ''}`}
      role="application"
      aria-label={title}
    >
      <div ref={containerRef} className="map-canvas" />
      <header className="map-topbar">
        <div className="map-crumbs"><span className="map-crumb map-crumb--current">{title}</span></div>
        <div className="map-spacer" />
        {onExit && <button type="button" className="map-pill" onClick={onExit}>{exitLabel}</button>}
      </header>
      <MapControls engine={engine} mode={city ? mode : null} onModeChange={setMode} theme={theme} onThemeChange={setTheme} />
      {children}
    </div>
  )
}
