import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useMapStore } from '@/store/useMapStore'
import { useProjectStore } from '@/store/useProjectStore'
import { childrenOf, findLocation, mapMode, pathTo, starterMapConfig } from '@/lib/mapConfig'
import { removeLocation, updateLocation, setCamera, setCity, setZoomLimits } from '@/lib/mapDraft'
import { findCityRegion } from '@/data/regions'
import { FacadeShellCancelled, startFacadeShell } from '@/lib/facadeShell'
import { CutOutReviewPanel } from '@/components/upload/CutOutReview'
import type { IfcGeometryReport } from '@/lib/ifcGeometryScan'
import { MapOverlayEditor } from '@/components/map/MapOverlayEditor'
import type { MapEngine } from '@/lib/mapEngine'
import type { MapConfig, MapFacade, MapLocation, MapTheme, ProjectMeta } from '@/types'

const DEG = 180 / Math.PI

function round3(n: number) {
  return Math.round(n * 1000) / 1000
}

function ShellNumber({
  id, label, value, step, onChange,
}: {
  id: string
  label: string
  value: number
  step: number
  onChange: (n: number) => void
}) {
  return (
    <div className="map-field">
      <label className="map-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="map-input map-input-mono"
        type="number"
        step={step}
        value={value}
        onChange={event => {
          const n = Number(event.target.value)
          if (Number.isFinite(n)) onChange(n)
        }}
      />
    </div>
  )
}

function ShellTransform({ facade, onChange }: { facade: MapFacade; onChange: (facade: MapFacade) => void }) {
  const offset = facade.offset ?? [0, 0, 0]
  const rotation = facade.rotation ?? [0, 0, 0]
  const scale = facade.scale?.[0] || 1
  const setOffset = (index: 0 | 1 | 2, n: number) => {
    const next: [number, number, number] = [...offset]
    next[index] = n
    onChange({ ...facade, offset: next })
  }
  return (
    <>
      <div className="map-row">
        <ShellNumber id="map-shell-east" label="East m" value={round3(offset[0])} step={1} onChange={n => setOffset(0, n)} />
        <ShellNumber id="map-shell-height" label="Height m" value={round3(offset[1])} step={0.5} onChange={n => setOffset(1, n)} />
        <ShellNumber id="map-shell-south" label="South m" value={round3(offset[2])} step={1} onChange={n => setOffset(2, n)} />
      </div>
      <div className="map-row">
        <ShellNumber
          id="map-shell-heading"
          label="Heading °"
          value={round3(rotation[1] * DEG)}
          step={1}
          onChange={n => onChange({ ...facade, rotation: [rotation[0], n / DEG, rotation[2]] })}
        />
        <ShellNumber
          id="map-shell-scale"
          label="Scale"
          value={round3(scale)}
          step={0.05}
          onChange={n => { if (n > 0) onChange({ ...facade, scale: [n, n, n] }) }}
        />
      </div>
    </>
  )
}

/** Renders ship with the app per region, so per-project imagery authoring stays out of the way */
const SHOW_RENDER_EDITOR = false

const parseLimit = (value: string) => (value.trim() === '' ? undefined : Number(value))

/** Subscribes on its own so the camera does not re-render the whole panel */
function ZoomReadout({ engine }: { engine: MapEngine | null }) {
  const zoom = useSyncExternalStore(
    useCallback((notify: () => void) => engine?.subscribe(notify) ?? (() => {}), [engine]),
    useCallback(() => engine?.getState().zoom ?? 0, [engine])
  )
  return <p className="map-hint">Now at z{zoom.toFixed(1)}</p>
}

interface TreeNodeProps {
  location: MapLocation
  locations: MapLocation[] | undefined
  depth: number
  levelId: string | null
  selectedId: string | null
  onPick: (location: MapLocation) => void
}

function TreeNode({ location, locations, depth, levelId, selectedId, onPick }: TreeNodeProps) {
  const children = childrenOf(locations, location.id)
  return (
    <>
      <button
        type="button"
        className={`map-list-row ${selectedId === location.id ? 'selected' : ''}`}
        style={{ paddingInlineStart: 8 + depth * 12 }}
        onClick={() => onPick(location)}
      >
        <span className="map-list-row-name">{location.name}</span>
        <span className="map-list-row-meta">
          {levelId === location.id
            ? 'current'
            : children.length
              ? `${children.length} sub`
              : `${location.modelIds?.length ?? 0} mdl`}
        </span>
      </button>
      {children.map(child => (
        <TreeNode
          key={child.id}
          location={child}
          locations={locations}
          depth={depth + 1}
          levelId={levelId}
          selectedId={selectedId}
          onPick={onPick}
        />
      ))}
    </>
  )
}

interface MapEditorPanelProps {
  engine: MapEngine | null
  meta: ProjectMeta
  levelId: string | null
}

export function MapEditorPanel({ engine, meta, levelId }: MapEditorPanelProps) {
  const editing = useMapStore(s => s.editing)
  const draft = useMapStore(s => s.draft)
  const editTool = useMapStore(s => s.editTool)
  const selectedId = useMapStore(s => s.selectedId)
  const beginEdit = useMapStore(s => s.beginEdit)
  const endEdit = useMapStore(s => s.endEdit)
  const updateDraft = useMapStore(s => s.updateDraft)
  const setEditTool = useMapStore(s => s.setEditTool)
  const select = useMapStore(s => s.select)
  const enterLevel = useMapStore(s => s.enterLevel)
  const setPath = useMapStore(s => s.setPath)
  const chosenMode = useMapStore(s => s.mode)
  const setTheme = useMapStore(s => s.setTheme)

  const saveMapConfig = useProjectStore(s => s.saveMapConfig)
  const addMapGlb = useProjectStore(s => s.addMapGlb)
  const setDirty = useProjectStore(s => s.setDirty)

  const [open, setOpen] = useState(false)
  const [shellBusy, setShellBusy] = useState(false)
  const [shellLabel, setShellLabel] = useState<string | null>(null)
  const [shellError, setShellError] = useState<string | null>(null)
  const ifcRef = useRef<HTMLInputElement>(null)
  const shellJob = useRef<{ cancel: () => void } | null>(null)
  const shellSeq = useRef(0)
  const [shellReview, setShellReview] = useState<{ report: IfcGeometryReport; fileName: string } | null>(null)
  const resolveShellReview = useRef<((decision: number[] | null) => void) | null>(null)
  const decideShellReview = (decision: number[] | null) => {
    const resolve = resolveShellReview.current
    resolveShellReview.current = null
    setShellReview(null)
    resolve?.(decision)
  }
  useEffect(() => () => {
    shellJob.current?.cancel()
    resolveShellReview.current?.(null)
  }, [])
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const dirtyRef = useRef(false)

  const patchDraft = useCallback((fn: (config: MapConfig) => MapConfig) => {
    updateDraft(fn)
    if (!dirtyRef.current) {
      dirtyRef.current = true
      setDirty(true)
    }
    setSaved(false)
  }, [updateDraft, setDirty])

  const goToLocation = useCallback((location: MapLocation) => {
    setPath(pathTo(draft?.locations, location.parentId ?? null))
    select(location.id)
  }, [draft, setPath, select])

  const start = () => {
    beginEdit(meta.mapConfig ?? starterMapConfig())
    setOpen(true)
  }

  const finish = async () => {
    if (!draft) return
    setSaving(true)
    await saveMapConfig(draft)
    setSaving(false)
    dirtyRef.current = false
    setSaved(true)
    endEdit()
  }

  const discard = () => {
    dirtyRef.current = false
    setDirty(false)
    endEdit()
    setConfirmDelete(null)
  }

  const config = draft
  const currentZoom = () => Math.round((engine?.getState().zoom ?? 12) * 10) / 10
  const zoomLocked =
    config?.minZoom !== undefined && config.minZoom === config.maxZoom

  const toggleZoomLock = (on: boolean) => {
    const zoom = currentZoom()
    patchDraft(d => setZoomLimits(d, on
      ? { minZoom: zoom, maxZoom: zoom }
      : { minZoom: undefined, maxZoom: undefined }))
  }

  const selected = findLocation(config?.locations, selectedId)
  const roots = childrenOf(config?.locations, null)

  const cityAvailable = !!config && !!findCityRegion(config.camera.center)
  const inCity = !!config && mapMode(config, chosenMode) === '3d'
  // Root pins hold models only on the city; on the renders they are the sites you click into
  const holdsModels = !!selected && (selected.parentId != null || !!config?.city)

  const captureView = () => {
    if (!engine) return
    const state = engine.getState()
    const camera = { center: state.center, zoom: state.zoom, bearing: state.bearing, pitch: state.pitch }
    if (inCity) {
      if (selected) patchDraft(d => updateLocation(d, selected.id, { view3d: camera }))
      else patchDraft(d => setCity(d, { ...d.city, camera }))
      return
    }
    if (selected) patchDraft(d => updateLocation(d, selected.id, { view: camera }))
    else patchDraft(d => setCamera(d, camera))
  }

  if (!editing) {
    return (
      <div className="map-editor">
        <button className="map-editor-tab" onClick={start}>Edit map</button>
      </div>
    )
  }

  return (
    <div className={`map-editor ${open ? 'open' : ''}`}>
      <button className="map-editor-tab" onClick={() => setOpen(o => !o)}>
        {open ? 'Hide' : 'Edit map'}
      </button>

      <div className="map-editor-body">
        <div className="map-section-title">All locations</div>

        <div className="map-list">
          <button
            type="button"
            className={`map-list-row ${!selectedId && !levelId ? 'selected' : ''}`}
            onClick={() => {
              setPath([])
              select(null)
            }}
          >
            <span className="map-list-row-name">Main map</span>
            {levelId === null && <span className="map-list-row-meta">current</span>}
          </button>

          {roots.map(location => (
            <TreeNode
              key={location.id}
              location={location}
              locations={config?.locations}
              depth={1}
              levelId={levelId}
              selectedId={selectedId}
              onPick={goToLocation}
            />
          ))}

          {!roots.length && <p className="map-hint">Nothing here yet.</p>}
        </div>

        <button
          className={`map-ghost-btn ${editTool === 'pin' ? 'active' : ''}`}
          onClick={() => setEditTool(editTool === 'pin' ? 'none' : 'pin')}
        >
          {editTool === 'pin' ? 'Click the map to place…' : '+ Add location'}
        </button>

        {selected && config ? (
          <>
            <div className="map-section-title">Location</div>

            <div className="map-field">
              <label className="map-label" htmlFor="map-loc-name">Name</label>
              <input
                id="map-loc-name"
                className="map-input"
                value={selected.name}
                onChange={e => patchDraft(d => updateLocation(d, selected.id, { name: e.target.value }))}
              />
            </div>

            <div className="map-field">
              <label className="map-label" htmlFor="map-loc-desc">Description</label>
              <textarea
                id="map-loc-desc"
                className="map-textarea"
                rows={3}
                value={selected.description ?? ''}
                onChange={e => patchDraft(d => updateLocation(d, selected.id, { description: e.target.value }))}
              />
            </div>

            <div className="map-row">
              <div className="map-field">
                <label className="map-label" htmlFor="map-loc-lon">Longitude</label>
                <input
                  id="map-loc-lon"
                  className="map-input map-input-mono"
                  value={selected.position[0]}
                  onChange={e => {
                    const lon = Number(e.target.value)
                    if (Number.isFinite(lon)) {
                      patchDraft(d => updateLocation(d, selected.id, { position: [lon, selected.position[1]] }))
                    }
                  }}
                />
              </div>
              <div className="map-field">
                <label className="map-label" htmlFor="map-loc-lat">Latitude</label>
                <input
                  id="map-loc-lat"
                  className="map-input map-input-mono"
                  value={selected.position[1]}
                  onChange={e => {
                    const lat = Number(e.target.value)
                    if (Number.isFinite(lat)) {
                      patchDraft(d => updateLocation(d, selected.id, { position: [selected.position[0], lat] }))
                    }
                  }}
                />
              </div>
            </div>

            <button className="map-ghost-btn" onClick={captureView}>
              {inCity ? 'Use current 3D view for this pin' : 'Use current view for this pin'}
            </button>

            {cityAvailable && (
              <>
                <div className="map-section-title">Building shell</div>
                <input
                  ref={ifcRef}
                  type="file"
                  accept=".ifc"
                  hidden
                  onChange={event => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file || !selected) return
                    shellJob.current?.cancel()
                    decideShellReview(null)
                    const seq = ++shellSeq.current
                    const locationId = selected.id
                    setShellBusy(true)
                    setShellError(null)
                    setShellLabel('Checking the IFC')
                    void file.arrayBuffer().then(async bytes => {
                      if (seq !== shellSeq.current) return
                      const job = startFacadeShell(bytes)
                      shellJob.current = job
                      const report = await job.report
                      if (seq !== shellSeq.current) return
                      let remove: number[] = []
                      if (report.heavyCutOuts.length) {
                        setShellLabel('Waiting for your choice')
                        const decision = await new Promise<number[] | null>(resolve => {
                          resolveShellReview.current = resolve
                          setShellReview({ report, fileName: file.name })
                        })
                        if (decision === null) {
                          job.cancel()
                          return
                        }
                        remove = decision
                      }
                      if (seq !== shellSeq.current) return
                      const result = await job.build(remove, label => {
                        if (seq === shellSeq.current) setShellLabel(label)
                      })
                      if (seq !== shellSeq.current) return
                      const asset = await addMapGlb(result.glb)
                      if (seq !== shellSeq.current) return
                      if (!asset) {
                        setShellError('Open a project folder before importing a shell.')
                        return
                      }
                      patchDraft(d => {
                        const current = d.locations?.find(l => l.id === locationId)?.facade
                        return updateLocation(d, locationId, {
                          facade: {
                            hash: asset.hash,
                            ...(current?.offset ? { offset: current.offset } : {}),
                            ...(current?.rotation ? { rotation: current.rotation } : {}),
                            ...(current?.scale ? { scale: current.scale } : {}),
                          },
                        })
                      })
                      setShellLabel(null)
                    }).catch(err => {
                      if (seq !== shellSeq.current) return
                      if (err instanceof FacadeShellCancelled) return
                      setShellError(err instanceof Error ? err.message : String(err))
                      setShellLabel(null)
                    }).finally(() => {
                      if (seq === shellSeq.current) setShellBusy(false)
                    })
                  }}
                />
                <button
                  className="map-ghost-btn"
                  type="button"
                  disabled={shellBusy}
                  onClick={() => ifcRef.current?.click()}
                >
                  {shellBusy ? (shellLabel ?? 'Building the shell') : selected.facade ? 'Replace IFC shell' : 'Import IFC shell'}
                </button>
                {selected.facade && (
                  <>
                    <ShellTransform
                      facade={selected.facade}
                      onChange={facade => patchDraft(d => updateLocation(d, selected.id, { facade }))}
                    />
                    <button
                      className="map-ghost-btn"
                      type="button"
                      onClick={() => patchDraft(d => updateLocation(d, selected.id, { facade: undefined }))}
                    >
                      Remove shell
                    </button>
                  </>
                )}
                {shellReview && (
                  <CutOutReviewPanel
                    report={shellReview.report}
                    fileName={shellReview.fileName}
                    action="build the shell"
                    jobName="shell build"
                    primaryClass="map-ghost-btn"
                    secondaryClass="map-ghost-btn"
                    onDecide={decideShellReview}
                    onCancel={() => decideShellReview(null)}
                  />
                )}
                {shellError && <p className="map-hint">{shellError}</p>}
                <p className="map-hint">
                  Drag this pin to place the shell. East, south, and height are metres from the pin.
                  Heading is degrees. The shell shows on the 3D city when you are close to the pin.
                  Save map keeps the placement.
                </p>
              </>
            )}

            {holdsModels && (
              <>
                <div className="map-section-title">Models ({selected.modelIds?.length ?? 0})</div>
                <div className="map-list">
                  {meta.models.map(model => {
                    const checked = selected.modelIds?.includes(model.modelId) ?? false
                    const alsoIn = (config.locations ?? [])
                      .filter(l => l.id !== selected.id && l.modelIds?.includes(model.modelId))
                      .map(l => l.name)
                    return (
                      <label className="map-list-row" key={model.modelId}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const next = new Set(selected.modelIds ?? [])
                            if (e.target.checked) next.add(model.modelId)
                            else next.delete(model.modelId)
                            patchDraft(d => updateLocation(d, selected.id, { modelIds: [...next] }))
                          }}
                        />
                        <span className="map-list-row-name" title={model.originalFileName}>
                          {model.originalFileName}
                        </span>
                        {!!alsoIn.length && (
                          <span className="map-list-row-meta" title={`also in: ${alsoIn.join(', ')}`}>
                            +{alsoIn.length}
                          </span>
                        )}
                      </label>
                    )
                  })}
                  {!meta.models.length && <p className="map-hint">This project has no models yet.</p>}
                </div>
              </>
            )}

            <p className="map-hint">
              A location with sub-locations becomes a level you click into; one with models opens
              the 3D viewer on a double click{config.city ? ', or on one click on the 3D city' : ''}.
            </p>

            {/* Offered for empty pins too — it is how a first sub-location gets a level to sit in */}
            <div className="map-row">
              {levelId !== selected.id && (
                <button className="map-ghost-btn" onClick={() => enterLevel(selected.id)}>
                  Enter level
                </button>
              )}
              <button className="map-ghost-btn" onClick={() => select(null)}>Back to level</button>
            </div>

            {confirmDelete === selected.id ? (
              <div className="map-row">
                <button
                  className="map-ghost-btn map-danger"
                  onClick={() => {
                    patchDraft(d => removeLocation(d, selected.id))
                    select(null)
                    setConfirmDelete(null)
                  }}
                >
                  Delete + contents
                </button>
                <button className="map-ghost-btn" onClick={() => setConfirmDelete(null)}>Cancel</button>
              </div>
            ) : (
              <button className="map-ghost-btn" onClick={() => setConfirmDelete(selected.id)}>
                Remove location
              </button>
            )}
          </>
        ) : (
          <>
            <div className="map-section-title">Main map</div>
            <button className="map-ghost-btn" onClick={captureView}>
              {inCity ? 'Use current 3D view as start' : 'Use current view as start'}
            </button>

            {cityAvailable && config && (
              <>
                <div className="map-section-title">3D city</div>
                <label className="map-check">
                  <input
                    type="checkbox"
                    checked={!!config.city}
                    onChange={e => patchDraft(d => setCity(d, e.target.checked ? {} : undefined))}
                  />
                  Offer the 3D city
                </label>
                {config.city && (
                  <>
                    <label className="map-check">
                      <input
                        type="checkbox"
                        checked={!!config.city.start}
                        onChange={e => patchDraft(d => setCity(d, { ...d.city, start: e.target.checked }))}
                      />
                      Open the map in 3D
                    </label>
                    <label className="map-label" htmlFor="map-city-theme">Default city theme</label>
                    <select
                      id="map-city-theme"
                      className="map-select"
                      value={config.city.theme ?? 'dark'}
                      onChange={e => {
                        const theme = e.target.value as MapTheme
                        patchDraft(d => setCity(d, { ...d.city, theme }))
                        setTheme(null)
                      }}
                    >
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </select>
                  </>
                )}
                <p className="map-hint">
                  Adds a 2D / 3D switch. On the city, one click on a location with models flies
                  there and opens it. Exports then carry the city model (about 60 MB).
                </p>
              </>
            )}

            {/* <div className="map-section-title">Zoom limits</div>
            <label className="map-check">
              <input type="checkbox" checked={zoomLocked} onChange={e => toggleZoomLock(e.target.checked)} />
              Lock zoom at the current level
            </label>
            <div className="map-row">
              <div className="map-field">
                <label className="map-label" htmlFor="map-zoom-out">Zoom out limit</label>
                <input
                  id="map-zoom-out"
                  className="map-input map-input-mono"
                  type="number" step="0.1" placeholder="auto"
                  value={config?.minZoom ?? ''}
                  onChange={e => patchDraft(d => setZoomLimits(d, { minZoom: parseLimit(e.target.value) }))}
                />
              </div>
              <div className="map-field">
                <label className="map-label" htmlFor="map-zoom-in">Zoom in limit</label>
                <input
                  id="map-zoom-in"
                  className="map-input map-input-mono"
                  type="number" step="0.1" placeholder="18.4"
                  value={config?.maxZoom ?? ''}
                  onChange={e => patchDraft(d => setZoomLimits(d, { maxZoom: parseLimit(e.target.value) }))}
                />
              </div>
            </div>
            <div className="map-row">
              <button className="map-ghost-btn" onClick={() => patchDraft(d => setZoomLimits(d, { minZoom: currentZoom() }))}>
                Set out here
              </button>
              <button className="map-ghost-btn" onClick={() => patchDraft(d => setZoomLimits(d, { maxZoom: currentZoom() }))}>
                Set in here
              </button>
              <button
                className="map-ghost-btn"
                onClick={() => patchDraft(d => setZoomLimits(d, { minZoom: undefined, maxZoom: undefined }))}
              >
                Clear
              </button>
            </div>
            <ZoomReadout engine={engine} /> */}
          </>
        )}

        {SHOW_RENDER_EDITOR && (
          <MapOverlayEditor engine={engine} meta={meta} levelId={levelId} patchDraft={patchDraft} />
        )}

        <div className="map-row map-editor-foot">
          <button className="map-cta" onClick={finish} disabled={saving}>
            {saving ? 'Saving…' : saved ? '✓ Saved' : 'Save map'}
          </button>
          <button className="map-ghost-btn" onClick={discard}>Discard</button>
        </div>
      </div>
    </div>
  )
}
