import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/styles/map.css'
import { useMapEngine } from '@/hooks/useMapEngine'
import { useMapStore } from '@/store/useMapStore'
import { createAssetResolver, createFacadeResolver } from '@/lib/mapAssets'
import { facadePinsFor } from '@/lib/facadePins'
import { addLocation, updateLocation } from '@/lib/mapDraft'
import {
  childrenOf, findLocation, hasChildren, liveModelIds, mapMode, mapTheme, offersCity, pathTo, starterMapConfig,
  withBuiltinRenders,
} from '@/lib/mapConfig'
import { MapBreadcrumb } from '@/components/map/MapBreadcrumb'
import { MapControls } from '@/components/map/MapControls'
import { MapEdgePins } from '@/components/map/MapEdgePins'
import { MapLocationPanel } from '@/components/map/MapLocationPanel'
import { MapLoadProgress } from '@/components/map/MapLoadProgress'
import { MapEditorPanel } from '@/components/map/MapEditorPanel'
import { cityIndexUrl, findCityRegion } from '@/data/regions'
import type { MapCityRef } from '@/lib/mapEngine'
import type { MapLocation, ProjectMeta } from '@/types'

interface MapViewProps {
  meta: ProjectMeta
  folderHandle: FileSystemDirectoryHandle | null
  adminMode: boolean
  onOpenLocation: (location: MapLocation) => void
  onExit?: () => void
  exitLabel?: string
}

export function MapView({ meta, folderHandle, adminMode, onOpenLocation, onExit, exitLabel }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  const path = useMapStore(s => s.path)
  const selectedId = useMapStore(s => s.selectedId)
  const phase = useMapStore(s => s.phase)
  const editing = useMapStore(s => s.editing)
  const draft = useMapStore(s => s.draft)
  const editTool = useMapStore(s => s.editTool)
  const select = useMapStore(s => s.select)
  const enterLevel = useMapStore(s => s.enterLevel)
  const setPath = useMapStore(s => s.setPath)

  const updateDraft = useMapStore(s => s.updateDraft)
  const setEditTool = useMapStore(s => s.setEditTool)
  const chosenMode = useMapStore(s => s.mode)
  const setMode = useMapStore(s => s.setMode)
  const chosenTheme = useMapStore(s => s.theme)
  const setTheme = useMapStore(s => s.setTheme)

  // A project being given its first map has nothing saved yet, so the starter config renders
  const config = useMemo(
    () => withBuiltinRenders((editing && draft) || meta.mapConfig || starterMapConfig()),
    [editing, draft, meta.mapConfig]
  )
  const locations = config.locations
  const levelId = path.length ? path[path.length - 1] : null
  const resolveAsset = useMemo(
    () => createAssetResolver(meta, folderHandle),
    [meta, folderHandle]
  )
  const resolveFacade = useMemo(
    () => createFacadeResolver(meta, folderHandle),
    [meta, folderHandle]
  )
  const facadePins = useMemo(
    () => facadePinsFor(config, levelId),
    [config, levelId]
  )

  const cityRegion = findCityRegion(config.camera.center)
  const city = useMemo<MapCityRef | null>(
    () => (cityRegion?.city ? { url: cityIndexUrl(cityRegion), bounds: cityRegion.city.bounds } : null),
    [cityRegion]
  )
  const cityOffered = offersCity(config)
  const mode = mapMode(config, chosenMode)
  const exportTheme = window.EKO_PROJECTS?.theme
  const theme = mapTheme(config, chosenTheme ?? exportTheme ?? null)
  const modeRef = useRef(mode)

  const engineOptions = useMemo(
    () => ({ config, levelId, resolveAsset, resolveFacade, facadePins, mode, theme, city }),
    [config, levelId, resolveAsset, resolveFacade, facadePins, mode, theme, city]
  )

  /** On the city, a click on a site flies there and opens it on landing */
  const openOnArrival = useRef<string | null>(null)
  // Clicking the pin that is already selected must fly again, e.g. after a drag cut the last flight short
  const [flightRequest, setFlightRequest] = useState(0)

  const handleSelect = useCallback((location: MapLocation) => {
    const opens = modeRef.current === '3d' && !useMapStore.getState().editing &&
      !hasChildren(locations, location.id) && liveModelIds(meta, location).length > 0
    openOnArrival.current = opens ? location.id : null
    select(location.id)
    setFlightRequest(n => n + 1)
  }, [select, locations, meta])

  const handleEnter = useCallback((location: MapLocation) => {
    if (hasChildren(locations, location.id)) enterLevel(location.id)
  }, [locations, enterLevel])

  /** Models win the double click; a pin with none falls back to going in, so it always does something */
  const handleOpen = useCallback((location: MapLocation) => {
    openOnArrival.current = null
    if (liveModelIds(meta, location).length) onOpenLocation(location)
    else if (hasChildren(locations, location.id)) enterLevel(location.id)
  }, [locations, meta, enterLevel, onOpenLocation])

  const handleMapClick = useCallback((lngLat: [number, number]) => {
    if (editTool === 'pin') {
      updateDraft(d => addLocation(d, lngLat, levelId))
      setEditTool('none')
      return
    }
    openOnArrival.current = null
    select(null)
  }, [editTool, levelId, select, updateDraft, setEditTool])

  const handleMoved = useCallback((id: string, lngLat: [number, number]) => {
    updateDraft(d => updateLocation(d, id, { position: lngLat }))
  }, [updateDraft])

  const { engine } = useMapEngine(containerRef, engineOptions, {
    onSelectLocation: handleSelect,
    onEnterLocation: handleEnter,
    onOpenLocation: handleOpen,
    onMapClick: handleMapClick,
    onLocationMoved: handleMoved,
  })

  useEffect(() => {
    engine?.setDraggable(editing && editTool === 'none')
  }, [engine, editing, editTool])

  useEffect(() => {
    engine?.setSelected(selectedId)
  }, [engine, selectedId])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as never as { __mapEngineForTest?: unknown }).__mapEngineForTest = engine?.map
  }, [engine])

  const openRef = useRef({ onOpenLocation, locations })
  useEffect(() => {
    modeRef.current = mode
    openRef.current = { onOpenLocation, locations }
  })

  // A level frames itself. On the renders the main map is the only one that flies, because inside
  // a level the render already fills the screen; on the city every level does.
  const selectedEntersLevel = !!selectedId && hasChildren(locations, selectedId)
  useEffect(() => {
    if (!engine || !selectedId || selectedEntersLevel) return
    if (levelId !== null && modeRef.current !== '3d') return
    let cancelled = false
    void engine.flyToLocation(selectedId).then(arrived => {
      if (cancelled || openOnArrival.current !== selectedId) return
      openOnArrival.current = null
      if (!arrived) return
      const location = findLocation(openRef.current.locations, selectedId)
      if (location) openRef.current.onOpenLocation(location)
    })
    return () => { cancelled = true }
    // `locations` is deliberately not a dependency: renaming a pin would re-fly the camera
  }, [engine, selectedId, levelId, selectedEntersLevel, flightRequest])

  const selected = findLocation(locations, selectedId)
  const canExplore = !!selected && liveModelIds(meta, selected).length > 0

  const trail = useMemo(
    () => pathTo(locations, levelId).map(id => findLocation(locations, id)).filter(Boolean) as MapLocation[],
    [locations, levelId]
  )

  const handleGoTo = useCallback((id: string | null) => {
    setPath(id ? pathTo(locations, id) : [])
  }, [setPath, locations])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (useMapStore.getState().editTool !== 'none') {
        useMapStore.getState().setEditTool('none')
        return
      }
      if (useMapStore.getState().selectedId) {
        openOnArrival.current = null
        select(null)
        return
      }
      // Escape never leaves the map — stepping up a level is as far as it goes
      if (useMapStore.getState().path.length) useMapStore.getState().exitLevel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [select])

  const levelLocations = childrenOf(locations, levelId)
  const edgePlaces = useMemo(
    () => (editing ? [] : childrenOf(locations, levelId).filter(l => (l.kind ?? 'pin') === 'pin')),
    [editing, locations, levelId]
  )

  return (
    <div
      className={`map-layer ${phase === 'leaving' ? 'map-layer--leaving' : ''} ${mode === '3d' ? 'map-layer--city' : ''}`}
      data-theme={exportTheme && theme}
      role="application"
      aria-label="Project location map"
    >
      <div ref={containerRef} className="map-canvas" />

      <header className="map-topbar">
        <MapBreadcrumb projectName={meta.name} trail={trail} onGoTo={handleGoTo} />
        <div className="map-spacer" />
        {onExit && <button className="map-pill" onClick={onExit}>{exitLabel}</button>}
      </header>

      <MapControls
        engine={engine}
        mode={cityOffered ? mode : null}
        onModeChange={setMode}
        theme={theme}
        onThemeChange={setTheme}
      />

      <MapEdgePins engine={engine} places={edgePlaces} />

      {selected && (
        <MapLocationPanel
          location={selected}
          childCount={childrenOf(locations, selected.id).length}
          canExplore={canExplore}
          busy={phase === 'loading'}
          onExplore={() => onOpenLocation(selected)}
          onClose={() => select(null)}
        />
      )}

      {adminMode && <MapEditorPanel engine={engine} meta={meta} levelId={levelId} />}

      {levelLocations.length === 0 && !editing && (
        <div className="map-empty">
          <p>No locations at this level{adminMode ? ' — open Edit map to add one.' : '.'}</p>
        </div>
      )}

      <MapLoadProgress branded={!adminMode} />
    </div>
  )
}
