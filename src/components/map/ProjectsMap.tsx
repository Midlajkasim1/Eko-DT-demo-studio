import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/styles/map.css'
import '@/styles/projectsMap.css'
import { EkoWordmark } from '@/components/layout/EkoWordmark'
import { BuildingGizmo } from '@/components/map/BuildingGizmo'
import { MapControls, MapHomeButton } from '@/components/map/MapControls'
import { MapEdgePins } from '@/components/map/MapEdgePins'
import { cityIndexUrl, findCityRegion } from '@/data/regions'
import { useMapEngine } from '@/hooks/useMapEngine'
import { buildingPlace, facadePin } from '@/lib/facadePins'
import { createAssetResolver } from '@/lib/mapAssets'
import { blankMapConfig, withBuiltinRenders } from '@/lib/mapConfig'
import type { MapCityRef } from '@/lib/mapEngine'
import type { LngLat, MapConfig, MapFacade, MapLook } from '@/types'

export interface MapProject {
  id: string
  name: string
  position: LngLat
  modelCount: number
  building?: MapFacade
}

interface ProjectsMapProps {
  title: string
  look: MapLook
  /** Studio only: without it the view and the theme are fixed */
  onLookChange?: (look: MapLook) => void
  projects: MapProject[]
  /** Where to load a building's GLB from; null leaves it out */
  buildingUrl: (hash: string) => Promise<string | null>
  selectedId: string | null
  /** Studio only: the building of the selected project gets handles, and its pin must not cover it */
  liningUp?: { id: string; building: MapFacade; onChange: (building: MapFacade) => void }
  onSelect: (id: string | null) => void
  onOpen: (id: string) => void
  /** Studio only: a click on the map puts the project here */
  onPlace?: (position: LngLat) => void
  onMove?: (id: string, position: LngLat) => void
  /** Studio only: leaves the map */
  onBack?: () => void
  /** Exports with a backend only */
  onSignOut?: () => void
  children?: ReactNode
}

const MAX_ZOOM_2D = 15
const BUILDING_ZOOM = 14
const resolveAsset = createAssetResolver({}, null)
const NONE: MapProject[] = []

/** Every project as a pin on the bundled region map, in 2D and on the 3D city */
export function ProjectsMap({ title, look, onLookChange, projects, buildingUrl, selectedId, liningUp, onSelect, onOpen, onPlace, onMove, onBack, onSignOut, children }: ProjectsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const { mode, theme } = look

  const tags = useMemo(() => projects.map(p => ({ ...p, position: buildingPlace(p.position, p.building) })), [projects])

  const config = useMemo<MapConfig>(() => {
    const blank = blankMapConfig()
    const map = withBuiltinRenders({
      ...blank,
      ...(mode === '2d' ? { maxZoom: MAX_ZOOM_2D } : {}),
      city: {},
      locations: tags.map(p => ({
        id: p.id, name: p.name, position: p.position, modelIds: Array.from({ length: p.modelCount }, () => p.id),
      })),
    })
    // Sharper renders cover only two sites, so the wide one stays under projects anywhere else
    return { ...map, overlays: map.overlays?.map(o => ({ ...o, fadeOut: undefined })) }
  }, [tags, mode])

  const region = findCityRegion(config.camera.center)
  const city = useMemo<MapCityRef | null>(
    () => (region?.city ? { url: cityIndexUrl(region), bounds: region.city.bounds } : null),
    [region],
  )
  const facadePins = useMemo(
    () => projects.flatMap(p => (p.building ? [facadePin(p.id, p.position, p.building, BUILDING_ZOOM)] : [])),
    [projects],
  )
  const options = useMemo(
    () => ({ config, levelId: null, resolveAsset, mode, theme, city, facadePins, resolveFacade: buildingUrl, tagsOnBuildings: true }),
    [config, mode, theme, city, facadePins, buildingUrl],
  )

  const { engine, ready } = useMapEngine(containerRef, options, {
    onSelectLocation: location => {
      if (onPlace) return false
      onSelect(location.id)
    },
    onOpenLocation: location => { if (!onPlace) onOpen(location.id) },
    onMapClick: position => (onPlace ? onPlace(position) : onSelect(null)),
    onLocationMoved: onMove,
  })

  const cityStatus = useSyncExternalStore(
    useCallback((notify: () => void) => engine?.subscribe(notify) ?? (() => {}), [engine]),
    useCallback(() => engine?.getState().city ?? 'off', [engine]),
  )
  const cityNote = cityStatus === 'loading' ? 'Loading the 3D city…'
    : cityStatus === 'error' ? 'The 3D city could not be loaded. The projects still open from the list.' : null

  const movable = !!onMove && !onPlace
  useEffect(() => { engine?.setDraggable(movable) }, [engine, movable])

  useEffect(() => {
    if (!engine || !ready) return
    engine.setSelected(selectedId)
    if (selectedId) void engine.flyToLocation(selectedId)
  }, [engine, ready, selectedId])

  return (
    <div
      className={`map-layer projects-map ${mode === '3d' ? 'map-layer--city' : ''} ${onPlace ? 'projects-map--placing' : ''} ${liningUp ? 'projects-map--lining-up' : ''}`}
      data-theme={theme}
      role="application"
      aria-label={title}
    >
      <div ref={containerRef} className="map-canvas" />
      <header className="map-topbar">
        {onBack && (
          <button type="button" className="map-pill" onClick={onBack}>
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 10H4M9 5l-5 5 5 5" />
            </svg>
            Back to projects
          </button>
        )}
        {!onLookChange && <span className="map-pill projects-logo"><EkoWordmark theme={theme} /></span>}
        <div className="map-crumbs"><span className="map-crumb map-crumb--current">{title}</span></div>
        <div className="map-spacer" />
        {onSignOut && <button type="button" className="map-pill" onClick={onSignOut}>Sign out</button>}
      </header>
      {onLookChange ? (
        <MapControls
          engine={engine}
          mode={city ? mode : null}
          onModeChange={next => onLookChange({ ...look, mode: next })}
          theme={theme}
          onThemeChange={next => onLookChange({ ...look, theme: next })}
          themeIn2d
        />
      ) : (
        <div className="map-controls"><MapHomeButton engine={engine} /></div>
      )}
      {liningUp && mode === '3d' && <BuildingGizmo key={liningUp.id} engine={engine} {...liningUp} />}
      <MapEdgePins engine={engine} places={onPlace ? NONE : tags} />
      {cityNote && <p className="projects-city-note" role="status">{cityNote}</p>}
      {children}
    </div>
  )
}
