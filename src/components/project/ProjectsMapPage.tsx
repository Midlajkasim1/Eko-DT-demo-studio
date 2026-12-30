import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ExportInstructions, ExportNotice, type ExportNoticeState } from '@/components/layout/ExportNotice'
import { ProjectsMap, type MapProject } from '@/components/map/ProjectsMap'
import { ProjectBuilding } from '@/components/project/ProjectBuilding'
import type { InstallerStep } from '@/lib/installerStatus'
import { exportSize } from '@/lib/lightDistribution'
import { checkProject, checkTogether, type CheckedProject, type ProjectsExportTarget } from '@/lib/multiProjectExport'
import { positionForBuilding } from '@/lib/facadePins'
import { savedGlbUrl } from '@/lib/mapAssets'
import { hasHandlePermission, verifyHandlePermission } from '@/lib/projectDb'
import { getProjectsMapLook, setProjectsMapLook } from '@/lib/studioPrefs'
import { useProjectStore, type RecentProject } from '@/store/useProjectStore'
import type { LngLat, MapFacade, MapLook } from '@/types'

interface ProjectsMapPageProps {
  onOpen: (project: RecentProject) => void
  onExit: () => void
}

type ExportKind = ProjectsExportTarget | 'installer'

type Row = { state: 'checking' } | { state: 'ready'; bytes: number } | { state: 'problem'; message: string }

/** Number edits are saved together once they pause this long */
const SAVE_AFTER_MS = 500

const without = <T,>(from: Record<string, T>, id: string) => Object.fromEntries(Object.entries(from).filter(([key]) => key !== id))
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err))
const noAccess = (name: string) => `${name}: access to its folder was not allowed. Tick it again and choose Allow.`

export function ProjectsMapPage({ onOpen, onExit }: ProjectsMapPageProps) {
  const recentProjects = useProjectStore(s => s.recentProjects)
  const saveProjectPosition = useProjectStore(s => s.saveProjectPosition)
  const saveProjectBuilding = useProjectStore(s => s.saveProjectBuilding)
  const exportProjectsAsZip = useProjectStore(s => s.exportProjectsAsZip)
  const exportProjectsAsInstaller = useProjectStore(s => s.exportProjectsAsInstaller)

  const [look, setLook] = useState(getProjectsMapLook)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [placingId, setPlacingId] = useState<string | null>(null)
  const [moved, setMoved] = useState<Record<string, LngLat>>({})
  const [adjusted, setAdjusted] = useState<Record<string, MapFacade>>({})
  const [allowed, setAllowed] = useState<Record<string, true>>({})
  const [buildingId, setBuildingId] = useState<string | null>(null)
  const unsaved = useRef(new Map<string, { project: RecentProject; building: MapFacade }>())
  const saveTimer = useRef<number | undefined>(undefined)
  const [lastMove, setLastMove] = useState<{ id: string; name: string; from: LngLat } | null>(null)
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [checked, setChecked] = useState<{ target: ExportKind; projects: CheckedProject[] } | null>(null)
  const [running, setRunning] = useState<{ written: number; total: number; project: string | null; building?: InstallerStep } | null>(null)
  const [notice, setNotice] = useState<ExportNoticeState | null>(null)
  const [instructions, setInstructions] = useState<string | null>(null)
  const cancel = useRef<AbortController | null>(null)
  const noticeSeq = useRef(0)
  const closeNotice = useCallback(() => setNotice(null), [])
  const closeInstructions = useCallback(() => setInstructions(null), [])

  const projects = useMemo(
    () => [...recentProjects].sort((a, b) => a.card.name.localeCompare(b.card.name)),
    [recentProjects],
  )
  const pins = useMemo<MapProject[]>(() => projects.flatMap(({ card }) => {
    const position = moved[card.projectId] ?? card.position
    if (!position) return []
    return [{ id: card.projectId, name: card.name, position, modelCount: card.modelCount, building: adjusted[card.projectId] ?? card.mapBuilding }]
  }), [projects, moved, adjusted])
  const hidden = projects.filter(({ card }) => card.mapBuilding && !allowed[card.projectId])

  const buildingUrl = useCallback(async (hash: string) => {
    const project = useProjectStore.getState().recentProjects.find(p => p.card.mapBuilding?.hash === hash)
    if (!project || !allowed[project.card.projectId]) return null
    return savedGlbUrl(project.handle, hash).catch(() => {
      setProblem(`${project.card.name}: its building file is missing from the project folder. Import the building again, or remove it.`)
      return null
    })
  }, [allowed])

  useEffect(() => {
    let mounted = true
    for (const { card, handle } of recentProjects) {
      if (!card.mapBuilding) continue
      void hasHandlePermission(handle).then(yes => {
        if (yes && mounted) setAllowed(old => (old[card.projectId] ? old : { ...old, [card.projectId]: true }))
      })
    }
    return () => { mounted = false }
  }, [recentProjects])

  const allow = async ({ card, handle }: RecentProject) => {
    const yes = await verifyHandlePermission(handle)
    if (yes) setAllowed(old => ({ ...old, [card.projectId]: true }))
    return yes
  }

  const saveAdjusted = useCallback(async () => {
    window.clearTimeout(saveTimer.current)
    const waiting = [...unsaved.current]
    unsaved.current.clear()
    for (const [id, { project, building }] of waiting) {
      try {
        await saveProjectBuilding(project, building)
      } catch (err) {
        setProblem(`${project.card.name}: the building's position was not saved. ${messageOf(err)}`)
      } finally {
        if (!unsaved.current.has(id)) setAdjusted(old => without(old, id))
      }
    }
  }, [saveProjectBuilding])

  useEffect(() => () => { void saveAdjusted() }, [saveAdjusted])

  const adjustBuilding = (project: RecentProject, building: MapFacade) => {
    const { projectId: id } = project.card
    setChecked(null)
    setProblem(null)
    setAdjusted(old => ({ ...old, [id]: building }))
    unsaved.current.set(id, { project, building })
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => void saveAdjusted(), SAVE_AFTER_MS)
  }

  const saveBuilding = async (project: RecentProject, building: ArrayBuffer | MapFacade | null) => {
    setChecked(null)
    setProblem(null)
    await saveAdjusted()
    await saveProjectBuilding(project, building)
    if (rows[project.card.projectId]) void readSize(project)
  }

  const toggleBuilding = async (project: RecentProject) => {
    const { projectId: id, name } = project.card
    setProblem(null)
    if (buildingId === id) {
      setBuildingId(null)
      return
    }
    if (!(await allow(project))) {
      setProblem(noAccess(name).replace('Tick it again', 'Try again'))
      return
    }
    setSelectedId(id)
    setBuildingId(id)
  }

  const ticked = projects.filter(p => rows[p.card.projectId])
  const total = ticked.reduce((sum, p) => {
    const row = rows[p.card.projectId]
    return sum + (row.state === 'ready' ? row.bytes : 0)
  }, 0)
  const placing = projects.find(p => p.card.projectId === placingId)
  const find = (id: string) => projects.find(p => p.card.projectId === id)

  useEffect(() => {
    if (!placingId) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlacingId(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placingId])

  const busy = !!running || Object.keys(adjusted).length > 0
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  const changeLook = (next: MapLook) => {
    setLook(next)
    setProjectsMapLook(next)
  }

  const setRow = (id: string, row: Row | null) => setRows(old => (row ? { ...old, [id]: row } : without(old, id)))

  const toggle = async (project: RecentProject) => {
    const { projectId: id, name } = project.card
    setChecked(null)
    setProblem(null)
    if (rows[id]) {
      setRow(id, null)
      return
    }
    setRow(id, { state: 'checking' })
    if (!(await allow(project))) {
      setRow(id, null)
      setProblem(noAccess(name))
      return
    }
    await readSize(project)
  }

  const readSize = async ({ card: { projectId: id, name }, handle }: RecentProject) => {
    const row: Row = await checkProject(handle, name)
      .then(({ bytes }) => ({ state: 'ready' as const, bytes }), err => ({ state: 'problem' as const, message: messageOf(err) }))
    setRows(old => (old[id] ? { ...old, [id]: row } : old))
  }

  const startPlacing = async (project: RecentProject) => {
    setProblem(null)
    setSelectedId(null)
    setBuildingId(null)
    if (await allow(project)) setPlacingId(project.card.projectId)
    else setProblem(noAccess(project.card.name).replace('Tick it again', 'Try again'))
  }

  const savePosition = async (id: string, position: LngLat) => {
    const project = find(id)
    if (!project) return
    setChecked(null)
    setProblem(null)
    setMoved(old => ({ ...old, [id]: position }))
    try {
      if (!(await allow(project))) throw new Error('access to its folder was not allowed.')
      await saveProjectPosition(project, position)
      setLastMove(project.card.position ? { id, name: project.card.name, from: project.card.position } : null)
    } catch (err) {
      setProblem(`${project.card.name}: the position was not saved. ${messageOf(err)}`)
    } finally {
      setMoved(old => without(old, id))
    }
  }

  const runExport = async (target: ExportKind, ready: CheckedProject[]) => {
    const size = ready.reduce((sum, p) => sum + p.bytes, 0)
    const stop = cancel.current = new AbortController()
    const options = { look, signal: stop.signal, onProgress: (written: number, project: string | null) => setRunning({ written, total: size, project }) }
    const outcome = target === 'installer'
      ? await exportProjectsAsInstaller(ready, { ...options, onBuilding: building => setRunning({ written: size, total: size, project: null, building }) })
      : await exportProjectsAsZip(ready, { ...options, target })
    cancel.current = null
    setRunning(null)
    setChecked(null)
    if (outcome) setNotice({ ...outcome, id: ++noticeSeq.current })
  }

  const startExport = async (target: ExportKind) => {
    setProblem(null)
    setNotice(null)
    setBuildingId(null)
    try {
      await saveAdjusted()
      const ready: CheckedProject[] = []
      for (const { card, handle } of ticked) {
        if (!(await allow({ card, handle }))) throw new Error(`${noAccess(card.name)} Nothing was exported.`)
        ready.push(await checkProject(handle, card.name))
      }
      checkTogether(ready)
      // The save dialog needs a recent click: after a long check, a second button asks for one
      if (target !== 'installer' && navigator.userActivation?.isActive === false) setChecked({ target, projects: ready })
      else await runExport(target, ready)
    } catch (err) {
      setProblem(messageOf(err))
    }
  }

  const opened = running || buildingId !== selectedId ? undefined : pins.find(p => p.id === buildingId)
  const liningUp = opened?.building && {
    id: opened.id,
    building: opened.building,
    onChange: (building: MapFacade) => { const project = find(opened.id); if (project) adjustBuilding(project, building) },
  }
  const checking = ticked.some(p => rows[p.card.projectId].state === 'checking')

  return (
    <>
      <ProjectsMap
        title="Projects map"
        look={look}
        onLookChange={changeLook}
        projects={pins}
        buildingUrl={buildingUrl}
        selectedId={selectedId}
        liningUp={liningUp}
        onSelect={setSelectedId}
        onOpen={id => { const project = find(id); if (project && !running) void saveAdjusted().then(() => onOpen(project)) }}
        onPlace={placing && !running ? position => { setPlacingId(null); void savePosition(placing.card.projectId, positionForBuilding(position, placing.card.mapBuilding)) } : undefined}
        onMove={running ? undefined : (id, position) => void savePosition(id, position)}
        onBack={running ? undefined : onExit}
      >
        <aside className="map-panel" aria-label="Projects to export">
          <header className="map-panel-head">
            <div>
              <h2 className="map-panel-title">Projects</h2>
              <p className="map-panel-text">
                {placing ? `Click the map where ${placing.card.name} stands. Esc cancels.` : 'Place your projects and tick the ones to export.'}
              </p>
            </div>
          </header>
          <div className="map-panel-body">
            {hidden.length > 0 && !running && (
              <div className="projects-hidden">
                <p className="map-hint">{hidden.length === 1 ? 'One building is' : `${hidden.length} buildings are`} hidden until you allow access to the project folder{hidden.length === 1 ? '' : 's'}.</p>
                <button type="button" className="map-ghost-btn" onClick={() => void (async () => { for (const project of hidden) await allow(project) })()}>Show buildings</button>
              </div>
            )}
            <ul className="projects-panel-list">
              {projects.map(project => {
                const { projectId: id, name, position } = project.card
                const row = rows[id]
                const building = adjusted[id] ?? project.card.mapBuilding
                const open = buildingId === id && !!position && !running
                return (
                  <li key={id}>
                    <div className={`projects-row ${selectedId === id || placingId === id ? 'projects-row--selected' : ''} ${open ? 'projects-row--open' : ''}`}>
                      <input type="checkbox" checked={!!row} disabled={!!running} aria-label={`Export ${name}`} onChange={() => void toggle(project)} />
                      <button type="button" className="projects-row-main" disabled={!position} aria-pressed={selectedId === id} onClick={() => setSelectedId(id)}>
                        <span className="projects-row-name" title={name}>{name}</span>
                        <span className={`projects-row-note ${row?.state === 'problem' ? 'projects-row-note--problem' : ''}`}>
                          {row?.state === 'problem' ? row.message
                            : [row?.state === 'checking' ? 'Reading size…' : row ? exportSize(row.bytes) : '', position ? '' : 'Not on the map yet'].filter(Boolean).join(' · ') || 'On the map'}
                        </span>
                      </button>
                      <button type="button" className={`map-ghost-btn ${placingId === id ? 'active' : ''}`} disabled={!!running} onClick={() => (placingId === id ? setPlacingId(null) : void startPlacing(project))}>
                        {placingId === id ? 'Cancel' : position ? 'Move' : 'Place'}
                      </button>
                      {position && (
                        <button type="button" className={`map-ghost-btn ${open ? 'active' : ''}`} disabled={!!running} aria-expanded={open} aria-label={`${building ? 'Building of' : 'Add a building for'} ${name}`} onClick={() => void toggleBuilding(project)}>
                          {building ? 'Building' : 'Add building'}
                        </button>
                      )}
                    </div>
                    {open && (
                      <ProjectBuilding
                        project={project}
                        position={moved[id] ?? position}
                        building={building}
                        mode={look.mode}
                        onShow3d={() => changeLook({ ...look, mode: '3d' })}
                        onSave={next => saveBuilding(project, next)}
                        onAdjust={next => adjustBuilding(project, next)}
                        onDone={() => { setBuildingId(null); void saveAdjusted() }}
                      />
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
          <footer className="map-panel-foot projects-panel-foot">
            {lastMove && !running && (
              <p role="status">
                Position of {lastMove.name} saved.{' '}
                <button type="button" className="map-ghost-btn" onClick={() => { const { id, from } = lastMove; void savePosition(id, from).then(() => setLastMove(null)) }}>Undo</button>
              </p>
            )}
            {problem && <p role="alert">{problem}</p>}
            {running ? (
              <>
                <p role="status">
                  {running.building === 'compiling' ? 'Compiling the backend for the installer. The first time takes several minutes.'
                    : running.building ? 'Building the Windows installer. This can take a few minutes.'
                      : `${running.project ? `Packing ${running.project}` : running.written ? 'Finishing the export' : 'Preparing'} · ${exportSize(running.written)}`}
                </p>
                <div className="projects-progress"><div style={{ width: `${Math.min(100, (running.written / Math.max(1, running.total)) * 100)}%` }} /></div>
                <button type="button" className="map-ghost-btn" onClick={() => cancel.current?.abort()}>Cancel export</button>
              </>
            ) : checked ? (
              <button type="button" className="map-cta" onClick={() => void runExport(checked.target, checked.projects)}>Choose where to save</button>
            ) : (
              <>
                <p>The export shows this map in {look.mode.toUpperCase()} only. It and the dashboards start in the {look.theme} theme.</p>
                <button type="button" className="map-cta" disabled={!ticked.length || checking} onClick={() => void startExport('backend')}>
                  Export selected as ZIP ({ticked.length}){total && !checking ? ` · ${exportSize(total)}` : ''}
                </button>
                <button type="button" className="map-ghost-btn" disabled={!ticked.length || checking} title="One Setup.exe with the FIN backend and every ticked project. Needs Inno Setup 6 on this PC." onClick={() => void startExport('installer')}>
                  Export selected as Windows Installer
                </button>
                <button type="button" className="map-ghost-btn" disabled={!ticked.length || checking} onClick={() => void startExport('standalone')}>
                  Export selected as Standalone Viewer
                </button>
              </>
            )}
          </footer>
        </aside>
      </ProjectsMap>
      <ExportNotice notice={notice} onClose={closeNotice} onShowInstructions={() => { if (notice?.kind === 'success') setInstructions(notice.instructions ?? null) }} />
      <ExportInstructions text={instructions} onClose={closeInstructions} />
    </>
  )
}
