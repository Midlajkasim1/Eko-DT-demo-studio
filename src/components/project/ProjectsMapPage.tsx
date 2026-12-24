import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ExportInstructions, ExportNotice, type ExportNoticeState } from '@/components/layout/ExportNotice'
import { ProjectsMap, type MapProject } from '@/components/map/ProjectsMap'
import { exportSize } from '@/lib/lightDistribution'
import { checkProject, checkTogether, type CheckedProject, type ProjectsExportTarget } from '@/lib/multiProjectExport'
import { verifyHandlePermission } from '@/lib/projectDb'
import { getProjectsMapLook, setProjectsMapLook } from '@/lib/studioPrefs'
import { useProjectStore, type RecentProject } from '@/store/useProjectStore'
import type { LngLat, MapLook } from '@/types'

interface ProjectsMapPageProps {
  onOpen: (project: RecentProject) => void
  onExit: () => void
}

type Row = { state: 'checking' } | { state: 'ready'; bytes: number } | { state: 'problem'; message: string }

const without = <T,>(from: Record<string, T>, id: string) => Object.fromEntries(Object.entries(from).filter(([key]) => key !== id))
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err))
const noAccess = (name: string) => `${name}: access to its folder was not allowed. Tick it again and choose Allow.`

export function ProjectsMapPage({ onOpen, onExit }: ProjectsMapPageProps) {
  const recentProjects = useProjectStore(s => s.recentProjects)
  const saveProjectPosition = useProjectStore(s => s.saveProjectPosition)
  const exportProjectsAsZip = useProjectStore(s => s.exportProjectsAsZip)

  const [look, setLook] = useState(getProjectsMapLook)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [placingId, setPlacingId] = useState<string | null>(null)
  const [moved, setMoved] = useState<Record<string, LngLat>>({})
  const [lastMove, setLastMove] = useState<{ id: string; name: string; from: LngLat } | null>(null)
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [checked, setChecked] = useState<{ target: ProjectsExportTarget; projects: CheckedProject[] } | null>(null)
  const [running, setRunning] = useState<{ written: number; total: number; project: string | null } | null>(null)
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
    return position ? [{ id: card.projectId, name: card.name, position, modelCount: card.modelCount }] : []
  }), [projects, moved])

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

  useEffect(() => {
    if (!running) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [running])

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
    if (!(await verifyHandlePermission(project.handle))) {
      setRow(id, null)
      setProblem(noAccess(name))
      return
    }
    const row: Row = await checkProject(project.handle, name)
      .then(({ bytes }) => ({ state: 'ready' as const, bytes }), err => ({ state: 'problem' as const, message: messageOf(err) }))
    setRows(old => (old[id] ? { ...old, [id]: row } : old))
  }

  const startPlacing = async (project: RecentProject) => {
    setProblem(null)
    setSelectedId(null)
    if (await verifyHandlePermission(project.handle)) setPlacingId(project.card.projectId)
    else setProblem(noAccess(project.card.name).replace('Tick it again', 'Try again'))
  }

  const savePosition = async (id: string, position: LngLat) => {
    const project = find(id)
    if (!project) return
    setChecked(null)
    setProblem(null)
    setMoved(old => ({ ...old, [id]: position }))
    try {
      if (!(await verifyHandlePermission(project.handle))) throw new Error('access to its folder was not allowed.')
      await saveProjectPosition(project, position)
      setLastMove(project.card.position ? { id, name: project.card.name, from: project.card.position } : null)
    } catch (err) {
      setProblem(`${project.card.name}: the position was not saved. ${messageOf(err)}`)
    } finally {
      setMoved(old => without(old, id))
    }
  }

  const runExport = async (target: ProjectsExportTarget, ready: CheckedProject[]) => {
    const size = ready.reduce((sum, p) => sum + p.bytes, 0)
    const stop = cancel.current = new AbortController()
    const outcome = await exportProjectsAsZip(ready, {
      target,
      look,
      signal: stop.signal,
      onProgress: (written, project) => setRunning({ written, total: size, project }),
    })
    cancel.current = null
    setRunning(null)
    setChecked(null)
    if (outcome) setNotice({ ...outcome, id: ++noticeSeq.current })
  }

  const startExport = async (target: ProjectsExportTarget) => {
    setProblem(null)
    setNotice(null)
    try {
      const ready: CheckedProject[] = []
      for (const { card, handle } of ticked) {
        if (!(await verifyHandlePermission(handle))) throw new Error(`${noAccess(card.name)} Nothing was exported.`)
        ready.push(await checkProject(handle, card.name))
      }
      checkTogether(ready)
      // The save dialog needs a recent click: after a long check, a second button asks for one
      if (navigator.userActivation?.isActive === false) setChecked({ target, projects: ready })
      else await runExport(target, ready)
    } catch (err) {
      setProblem(messageOf(err))
    }
  }

  const checking = ticked.some(p => rows[p.card.projectId].state === 'checking')

  return (
    <>
      <ProjectsMap
        title="Projects map"
        look={look}
        onLookChange={changeLook}
        projects={pins}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onOpen={id => { const project = find(id); if (project && !running) onOpen(project) }}
        onPlace={placing && !running ? position => { setPlacingId(null); void savePosition(placing.card.projectId, position) } : undefined}
        onMove={running ? undefined : (id, position) => void savePosition(id, position)}
        onBack={running ? undefined : onExit}
      >
        <aside className="map-panel" aria-label="Projects to export">
          <header className="map-panel-head">
            <div>
              <h2 className="map-panel-title">Projects</h2>
              <p className="map-panel-text">
                {placing ? `Click the map where ${placing.card.name} stands. Esc cancels.` : 'Place each project, tick the ones to export. Drag a pin to move it.'}
              </p>
            </div>
          </header>
          <div className="map-panel-body">
            <ul className="projects-panel-list">
              {projects.map(project => {
                const { projectId: id, name, position } = project.card
                const row = rows[id]
                return (
                  <li key={id} className={`projects-row ${selectedId === id || placingId === id ? 'projects-row--selected' : ''}`}>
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
                <p role="status">{running.project ? `Writing ${running.project}` : running.written ? 'Writing the viewer' : 'Preparing'} · {exportSize(running.written)}</p>
                <div className="projects-progress"><div style={{ width: `${Math.min(100, (running.written / Math.max(1, running.total)) * 100)}%` }} /></div>
                <button type="button" className="map-ghost-btn" onClick={() => cancel.current?.abort()}>Cancel export</button>
              </>
            ) : checked ? (
              <button type="button" className="map-cta" onClick={() => void runExport(checked.target, checked.projects)}>Choose where to save</button>
            ) : (
              <>
                <p>The export shows this map in {look.mode.toUpperCase()} only. It and the dashboards start in the {look.theme} theme.</p>
                <button type="button" className="map-cta" disabled={!ticked.length || checking} onClick={() => void startExport('backend')}>
                  Export selected ({ticked.length}){total && !checking ? ` · ${exportSize(total)}` : ''}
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
