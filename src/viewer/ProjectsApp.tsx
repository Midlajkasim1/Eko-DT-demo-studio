import { useCallback, useEffect, useState } from 'react'
import { ProjectsMap } from '@/components/map/ProjectsMap'
import { buildingFile } from '@/lib/facadePins'
import type { ExportedProject } from '@/lib/multiProjectExport'
import { checkSession, projectAccess, signOutHere, type SessionStatus } from '@/viewer/finSession'
import { projectsExport, projectsListed } from '@/viewer/projectsExport'
import { SignInOverlay } from '@/viewer/SignInOverlay'

// A standalone export has no backend to sign in to: each browser reads FIN itself
const standalone = projectsExport?.kind === 'files'
const look = { mode: projectsExport?.mode ?? '2d', theme: projectsExport?.theme ?? 'dark' }
const buildingUrl = async (hash: string) => `./${buildingFile(hash)}`

/** The first page of an export with several projects: pick one on the map or in the list */
export default function ProjectsApp() {
  const [projects, setProjects] = useState<ExportedProject[]>([])
  const [listProblem, setListProblem] = useState(false)
  const [session, setSession] = useState<SessionStatus | null>(null)
  const [signedIn, setSignedIn] = useState(standalone)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const [refused, setRefused] = useState<Record<string, string>>({})
  const [tries, setTries] = useState(0)

  useEffect(() => { projectsListed.then(setProjects, () => setListProblem(true)) }, [])

  useEffect(() => {
    if (standalone) return
    let mounted = true
    checkSession().then(found => {
      if (!mounted) return
      setSession(found)
      setSignedIn(found.authenticated)
    })
    return () => { mounted = false }
  }, [tries])

  const open = useCallback(async (id: string) => {
    setSelectedId(id)
    setOpening(id)
    const problem = standalone ? null : await projectAccess(id)
    if (!problem) {
      projectsExport?.open(id)
      return
    }
    setRefused(old => ({ ...old, [id]: problem }))
    setOpening(null)
  }, [])

  const signOut = async () => {
    await signOutHere()
    setRefused({})
    setSignedIn(false)
  }

  const notice = !session ? undefined
    : !session.reachable ? 'The server did not answer. Check that it is running, then retry.'
      : session.error ? 'Your sign-in could not be checked (server or network error). Retry, or sign in again.' : undefined

  return (
    <div className="app-layout">
      <div className="app-body">
        <main className="app-main">
          <ProjectsMap title="All projects" look={look} projects={projects} buildingUrl={buildingUrl} selectedId={selectedId} onSelect={setSelectedId} onOpen={id => void open(id)} onSignOut={standalone ? undefined : () => void signOut()}>
            <aside className="map-panel" aria-label="Projects">
              <header className="map-panel-head">
                <h2 className="map-panel-title">Projects</h2>
              </header>
              <div className="map-panel-body">
                {listProblem && <p className="map-panel-text" role="alert">The project list could not be read. Reload the page.</p>}
                <ul className="projects-panel-list">
                  {projects.map(p => (
                    <li key={p.id} className={`projects-row ${selectedId === p.id ? 'projects-row--selected' : ''}`}>
                      <button type="button" className="projects-row-main" aria-pressed={selectedId === p.id} onClick={() => setSelectedId(p.id)}>
                        <span className="projects-row-name" title={p.name}>{p.name}</span>
                        {refused[p.id]
                          ? <span className="projects-row-note projects-row-note--problem" role="alert">{refused[p.id]}</span>
                          : <span className="projects-row-note">{p.modelCount} model{p.modelCount === 1 ? '' : 's'}</span>}
                      </button>
                      <button type="button" className="map-ghost-btn" disabled={opening !== null} onClick={() => void open(p.id)}>
                        {opening === p.id ? 'Opening…' : 'Open'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </ProjectsMap>

          {!signedIn && (
            <SignInOverlay
              ready={session !== null}
              displayName={session?.displayName}
              serverUrl={session?.serverUrl}
              notice={notice}
              onRetry={notice ? () => setTries(n => n + 1) : undefined}
              onSuccess={() => setSignedIn(true)}
            />
          )}
        </main>
      </div>
    </div>
  )
}
