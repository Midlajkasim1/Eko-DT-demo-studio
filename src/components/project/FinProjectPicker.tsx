import { useEffect, useState } from 'react'
import {
  FinApiError,
  fetchFinProjects,
  projectIdFromSelection,
  projectLabel,
  savedProjectState,
  type FinProject,
} from '@/lib/finProjects'

interface FinProjectPickerProps {
  id?: string
  /** This Eko-DT project's saved FIN project identifier ('' = none) */
  value: string
  /** FIN session is signed in; the list can only be read through it */
  connected: boolean
  onChange: (projectId: string) => void
}

type Loaded =
  | { attempt: number; state: 'ready'; projects: FinProject[] }
  | { attempt: number; state: 'error'; message: string }

/** FIN Project: a dropdown of the projects FIN reports. It stores the identifier, shows the name,
 *  never picks a project for the user, and keeps manual entry for when the list cannot be loaded. */
export function FinProjectPicker({ id, value, connected, onChange }: FinProjectPickerProps) {
  // `attempt` counts loads (Retry adds one); an answer for an older attempt counts as still loading
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [manual, setManual] = useState(false)

  useEffect(() => {
    if (!connected) return
    let cancelled = false
    fetchFinProjects().then(
      projects => { if (!cancelled) setLoaded({ attempt, state: 'ready', projects }) },
      (e: unknown) => {
        if (cancelled) return
        const message = e instanceof FinApiError ? e.message : 'Unable to load FIN projects.'
        setLoaded({ attempt, state: 'error', message })
      }
    )
    return () => { cancelled = true }
  }, [connected, attempt])

  const load = connected && loaded && loaded.attempt === attempt ? loaded : null

  const manualInput = (
    <input
      id={id}
      type="text"
      value={value}
      placeholder="e.g. marsaAlArab"
      onChange={e => onChange(e.target.value.trim())}
    />
  )

  if (!connected) {
    return (
      <>
        {manualInput}
        <p className="ds-setting-hint">Sign in to FIN to choose from the server’s project list.</p>
      </>
    )
  }

  if (!load) {
    return <p className="ds-setting-hint" role="status">Loading FIN projects…{value ? ` (saved: ${value})` : ''}</p>
  }

  if (load.state === 'error') {
    return (
      <>
        <div className="ds-setting-error" role="alert">
          {load.message}
        </div>
        {manualInput}
        <button type="button" className="ds-setting-link" onClick={() => setAttempt(n => n + 1)}>Retry loading projects</button>
      </>
    )
  }

  const { projects } = load
  const saved = savedProjectState(projects, value)

  if (manual) {
    return (
      <>
        {manualInput}
        <button type="button" className="ds-setting-link" onClick={() => setManual(false)}>
          Choose from the list
        </button>
      </>
    )
  }

  return (
    <>
      <select id={id} value={value} onChange={e => onChange(projectIdFromSelection(projects, e.target.value))}>
        <option value="">{projects.length ? 'Select FIN project' : 'No FIN projects returned'}</option>
        {saved === 'missing' && <option value={value}>{value} (not available on this FIN server)</option>}
        {projects.map(p => <option key={p.id} value={p.id}>{projectLabel(p)}</option>)}
      </select>
      {saved === 'missing' && (
        <div className="ds-setting-error" role="alert">
          FIN did not return {value} for this account. Choose another project or keep the saved identifier.
        </div>
      )}
      {!projects.length && (
        <p className="ds-setting-hint">You can enter a project ID manually.</p>
      )}
      <button type="button" className="ds-setting-link" onClick={() => setManual(true)}>
        Enter project ID manually
      </button>
    </>
  )
}
